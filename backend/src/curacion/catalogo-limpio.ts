// El catálogo que se limpia solo (12/12/2026): duplicados por la foto y por
// el nombre, pocas fotos, foto principal con mucho texto y un corrector
// ortográfico básico. Casi todo solo MARCA "para revisar" en /admin; lo
// evidente (la misma foto con el mismo producto, más caro) además se oculta
// (curacion/ocultar.ts). Funciones puras: las usan la sincronización
// (revisarOcultos) y el panel de rendimiento. Nunca se borra nada.
import { HUELLA_MISMA_FOTO } from '../imagenes/limpieza';
import { normalizar } from '../proveedores/categorias';

/** Por encima de esto la foto principal tiene "mucho texto" (letras en chino, ficha técnica). */
export const TEXTO_FOTO_PRINCIPAL_MAX = 0.15;
/** Menos fotos que esto: "para revisar". */
export const FOTOS_MINIMAS = 3;

export interface FichaParaDuplicados {
  /** Grupo o id: una entrada por producto (las variantes juntas). */
  clave: string;
  nombre: string;
  pvpCent: number;
  /** Huella de la foto principal (Imagen.huella), si ya está medida. */
  huella: string | null;
}

export interface ResultadoDuplicados {
  /** Avisos "para revisar" por clave. */
  marcas: Map<string, string[]>;
  /** Claves que se ocultan: el mismo producto que otra ficha más barata. */
  ocultar: Map<string, string>;
}

const PALABRAS_VACIAS = new Set(['con', 'para', 'por', 'los', 'las', 'del', 'una', 'uno', 'unos', 'unas', 'que', 'sin', 'pack', 'set', 'kit']);

/** Palabras con significado del nombre, sin tildes ni signos. */
export function palabras(nombre: string): Set<string> {
  return new Set(
    normalizar(nombre)
      .replace(/[^a-z0-9ñ]+/g, ' ')
      .split(' ')
      .filter((w) => w.length >= 3 && !PALABRAS_VACIAS.has(w)),
  );
}

/** Parecido de dos nombres (0..1): palabras en común sobre palabras en total. */
export function parecido(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let comunes = 0;
  for (const w of a) if (b.has(w)) comunes++;
  return comunes / (a.size + b.size - comunes);
}

/** A partir de aquí dos nombres son "casi iguales". */
export const NOMBRE_CASI_IGUAL = 0.75;
/** Con la misma foto, basta con que se parezcan esto para ser el mismo producto. */
export const NOMBRE_MISMO_PRODUCTO = 0.5;

const bits = (h: string) => [parseInt(h.slice(0, 8), 16) >>> 0, parseInt(h.slice(8, 16), 16) >>> 0];
const unos = (x: number) => {
  x = x - ((x >>> 1) & 0x55555555);
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
};

export function analizarDuplicados(fichas: FichaParaDuplicados[]): ResultadoDuplicados {
  const marcas = new Map<string, string[]>();
  const marcar = (k: string, m: string) => {
    const l = marcas.get(k) ?? [];
    if (!l.includes(m) && l.length < 3) l.push(m);
    marcas.set(k, l);
  };
  const datos = fichas.map((f) => ({ ...f, p: palabras(f.nombre), h: f.huella && /^[0-9a-f]{16}$/.test(f.huella) ? bits(f.huella) : null }));
  // Grupos de "mismo producto" (misma foto y nombre parecido), por unión
  const padre = datos.map((_, i) => i);
  const raiz = (i: number): number => (padre[i] === i ? i : (padre[i] = raiz(padre[i])));
  for (let i = 0; i < datos.length; i++) {
    const a = datos[i];
    for (let j = i + 1; j < datos.length; j++) {
      const b = datos[j];
      const mismaFoto = !!a.h && !!b.h && unos(a.h[0] ^ b.h[0]) + unos(a.h[1] ^ b.h[1]) <= HUELLA_MISMA_FOTO;
      const s = mismaFoto || a.pvpCent !== b.pvpCent ? parecido(a.p, b.p) : 0;
      if (mismaFoto) {
        marcar(a.clave, `Posible duplicado: misma foto que «${b.nombre}»`);
        marcar(b.clave, `Posible duplicado: misma foto que «${a.nombre}»`);
        if (s >= NOMBRE_MISMO_PRODUCTO) padre[raiz(j)] = raiz(i);
      } else if (s >= NOMBRE_CASI_IGUAL && a.pvpCent !== b.pvpCent) {
        marcar(a.clave, `Nombre casi igual a «${b.nombre}» con otro precio`);
        marcar(b.clave, `Nombre casi igual a «${a.nombre}» con otro precio`);
      }
    }
  }
  // En cada grupo se queda a la vista el más barato; el resto se oculta
  const grupos = new Map<number, typeof datos>();
  datos.forEach((d, i) => grupos.set(raiz(i), [...(grupos.get(raiz(i)) ?? []), d]));
  const ocultar = new Map<string, string>();
  for (const g of grupos.values()) {
    if (g.length < 2) continue;
    const [queda, ...resto] = [...g].sort((x, y) => x.pvpCent - y.pvpCent || x.clave.localeCompare(y.clave));
    for (const d of resto) ocultar.set(d.clave, `Duplicado de «${queda.nombre}» (misma foto), que cuesta menos`);
  }
  return { marcas, ocultar };
}

// Faltas frecuentes en las fichas de los proveedores (sin tildes: el texto se
// normaliza antes). Corrector BÁSICO: solo marca, no corrige.
const FALTAS: [RegExp, string][] = [
  [/\bafliador(es)?\b/, 'afilador'],
  [/\bafilacuchillo\b/, 'afilacuchillos'],
  [/\bpar adulto\b/, 'para adulto'],
  [/\binalanbric[oa]s?\b/, 'inalámbrico'],
  [/\bcocian\b/, 'cocina'],
  [/\brecargabel?\b/, 'recargable'],
  [/\bimpermeabel\b/, 'impermeable'],
  [/\bacero inoxidabel\b/, 'acero inoxidable'],
  [/\bmasajeadr\b/, 'masajeador'],
  [/\bsilicon\b/, 'silicona'],
  [/\bled's\b/, 'LED'],
];

/** Posibles faltas en el nombre y la descripción (como mucho 3), listas para enseñar. */
export function faltasDeOrtografia(nombre: string, descripcion = ''): string[] {
  const texto = normalizar(`${nombre} ${descripcion}`);
  const salida: string[] = [];
  for (const [re, bien] of FALTAS) {
    const m = texto.match(re);
    if (m && salida.length < 3) salida.push(`«${m[0]}» (¿${bien}?)`);
  }
  // Palabra repetida seguida ("para para"), tres letras iguales ("cocinaaa")
  const repetida = texto.match(/\b([a-zñ]{3,})\s+\1\b/);
  if (repetida && salida.length < 3) salida.push(`«${repetida[0]}» (palabra repetida)`);
  const estirada = texto.match(/\b\w*([a-zñ])\1\1\w*\b/);
  if (estirada && salida.length < 3) salida.push(`«${estirada[0]}» (letras repetidas)`);
  return salida;
}

/** Avisos de fotos: pocas fotos y foto principal con mucho texto. */
export function motivosFotos(fotosVisibles: number, textoPrincipal: number | null | undefined): string[] {
  const m: string[] = [];
  if (fotosVisibles < FOTOS_MINIMAS) m.push(`Pocas fotos (${fotosVisibles}): mejor 3 o más`);
  if (textoPrincipal != null && textoPrincipal > TEXTO_FOTO_PRINCIPAL_MAX) {
    m.push('Foto principal con mucho texto (letras en chino o ficha técnica)');
  }
  return m;
}
