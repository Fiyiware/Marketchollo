// Títulos, descripciones y etiquetas <head> de cada página de la web.
// Funciones puras (sin base de datos): reciben los datos y devuelven texto.
//
// Reglas de contenido: nunca el nombre de un proveedor (los nombres llegan ya
// pasados por nombreParaCliente), sin urgencia falsa, solo envíos a la
// península, y con los valores reales de la tienda (plazo de devolución,
// envío gratis, formas de pago), nunca números fijos.
//
// Los títulos se repiten en la app (movil/src/lib/seo.ts) para que
// document.title no cambie al navegar: si cambias uno, cambia el otro.

export const MARCA = 'Marketchollo';
export const MAX_TITULO = 60;
export const MAX_DESCRIPCION = 155;

/** Lo que la tienda dice de sí misma (sale de /api/tienda). */
export interface DatosTienda {
  plazoDevolucionDias: number;
  envioGratisDesdeCent: number | null;
  tarjeta: boolean;
  contraReembolso: boolean;
}

/** Corta por palabra sin pasar de `max` y sin dejar puntuación colgando. */
export function recortar(texto: string, max: number): string {
  const t = texto.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const corte = t.slice(0, max + 1);
  const ultimo = corte.lastIndexOf(' ');
  let r = (ultimo > max * 0.5 ? corte.slice(0, ultimo) : t.slice(0, max)).replace(/[\s,;:·|\-–—(]+$/, '').trim();
  // Sin dejar colgando "con", "de", "para"...: "Reloj deportivo con" → "Reloj deportivo"
  for (;;) {
    const sin = r.replace(COLGANTES, '').replace(/[\s,;:·|\-–—(]+$/, '').trim();
    if (sin === r || !sin) break;
    r = sin;
  }
  return r;
}

const COLGANTES = /\s+(?:a|al|con|de|del|e|el|en|la|las|lo|los|o|para|por|sin|su|sus|u|un|una|y|y\/o|x)$/i;

/** 990 → "9,90 €" */
export function euros(cent: number): string {
  const [ent, dec] = (cent / 100).toFixed(2).split('.');
  return `${ent.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${dec} €`;
}

/** Plazo de entrega en texto: 1–3 días → "24-72 h"; más largo, en días. */
export function plazoTexto(min = 1, max = 3): string {
  return max <= 3 ? `${Math.max(1, min) * 24}-${max * 24} h` : `${min}-${max} días`;
}

/** "tarjeta o contrarreembolso", según lo que de verdad se puede usar. */
function pagos(t: { tarjeta: boolean; contraReembolso: boolean }, inicio: boolean): string | null {
  if (t.tarjeta && t.contraReembolso) return `${inicio ? 'Paga' : 'paga'} con tarjeta o contrarreembolso`;
  if (t.tarjeta) return `${inicio ? 'Pago' : 'pago'} seguro con tarjeta`;
  if (t.contraReembolso) return `${inicio ? 'Paga' : 'paga'} contrarreembolso al recibirlo`;
  return null;
}

/** Pago en corto, para cuando la frase larga no cabe: "Tarjeta o contrarreembolso." */
function pagosCorto(t: { tarjeta: boolean; contraReembolso: boolean }): string | null {
  if (t.tarjeta && t.contraReembolso) return 'Tarjeta o contrarreembolso.';
  if (t.tarjeta) return 'Pago con tarjeta.';
  if (t.contraReembolso) return 'Pago contrarreembolso.';
  return null;
}

// Envío gratis honesto (12/12/2026): en buscadores no se anuncia ningún
// "desde 49 €", porque con el margen general ese mínimo casi nunca se
// cumple. Solo lo dice el carrito, con el umbral real de cada paquete.
function gratis(_t: DatosTienda): string | null {
  return null;
}

/**
 * La primera combinación que cabe en 155: cada frase tiene variantes de la más
 * completa a la más corta, y se prueban en orden. Si ninguna cabe, `unir`.
 */
function ajustar(variantes: (string | null)[][]): string {
  const opciones = variantes.map((v) => (v.length ? v : [null]));
  const probarCon = (ops: (string | null)[][]) => {
    const probar = (i: number, hasta: (string | null)[]): string | null => {
      if (i === ops.length) {
        const texto = hasta.filter(Boolean).join(' ');
        return texto.length <= MAX_DESCRIPCION ? texto : null;
      }
      for (const o of ops[i]) {
        const r = probar(i + 1, [...hasta, o]);
        if (r) return r;
      }
      return null;
    };
    return probar(0, []);
  };
  // Primero sin quitar ninguna frase (null = quitarla); si no cabe, quitando
  const sinQuitar = opciones.map((v) => (v.some(Boolean) ? v.filter(Boolean) : v));
  return probarCon(sinQuitar) ?? probarCon(opciones) ?? unir(opciones.map((v) => v[0]));
}

/** "Devolución en 14 días." */
function cierre(t: DatosTienda): string {
  const g = gratis(t);
  return `Devolución en ${t.plazoDevolucionDias} días${g ? ` y ${g}` : ''}.`;
}

/** Une frases y recorta a 155 quitando primero las del final que no caben. */
function unir(frases: (string | null)[], max = MAX_DESCRIPCION): string {
  const lista = frases.filter((f): f is string => !!f);
  let texto = lista.join(' ');
  while (texto.length > max && lista.length > 1) {
    lista.pop();
    texto = lista.join(' ');
  }
  return recortar(texto, max);
}

/** "{nombre}{sufijo}" con el nombre recortado para que el total quepa en 60. */
function conSufijo(nombre: string, sufijo: string): string {
  const cabe = MAX_TITULO - sufijo.length;
  return `${recortar(nombre, cabe)}${sufijo}`;
}

// ---------- Plantillas por página ----------

export interface Textos {
  titulo: string;
  descripcion: string;
}

export function textosPortada(t: DatosTienda): Textos {
  const p = pagos(t, true);
  return {
    titulo: `${MARCA} | Chollos online con envío en 24-72 h`,
    descripcion: ajustar([
      ['Chollos de electrónica, hogar, moda y belleza con envío en 24-72 h.', 'Chollos online con envío en 24-72 h.'],
      [p ? `${p}.` : null, pagosCorto(t), null],
      [cierre(t)],
    ]),
  };
}

export function textosCategoria(t: DatosTienda, nombre: string, padre?: string | null): Textos {
  let titulo: string;
  if (padre) {
    const largo = `${nombre} baratos y chollos | ${MARCA}`;
    titulo = largo.length <= MAX_TITULO ? largo : conSufijo(nombre, ` | ${padre} | ${MARCA}`);
    if (titulo.length > MAX_TITULO) titulo = conSufijo(nombre, ` | ${MARCA}`);
  } else {
    titulo = conSufijo(nombre, `: chollos online | ${MARCA}`);
  }
  const p = pagos(t, true);
  return {
    titulo,
    descripcion: ajustar([
      [
        `Chollos de ${nombre.toLocaleLowerCase('es')} con envío en 24-72 h a la península.`,
        `Chollos de ${nombre.toLocaleLowerCase('es')} con envío en 24-72 h.`,
        `Chollos de ${nombre.toLocaleLowerCase('es')}.`,
      ],
      // Si no cabe nada, sin la frase de pago antes que sin la devolución
      [p ? `${p}.` : null, pagosCorto(t), null],
      [cierre(t)],
    ]),
  };
}

export interface DatosProductoSeo {
  nombre: string;
  precioCent: number;
  plazoMin: number;
  plazoMax: number;
  // Se puede pagar al recibir ESTE producto
  pagoAlRecibir: boolean;
  envioGratisDesdeCent: number | null;
  // Texto plano de la descripción (ya limpio), para empezar la meta con una frase real
  descripcionPlana?: string;
}

export function textosProducto(t: DatosTienda, p: DatosProductoSeo): Textos {
  const precio = euros(p.precioCent);
  const titulo = conSufijo(p.nombre, ` por ${precio} | ${MARCA}`);
  const pago =
    t.tarjeta && p.pagoAlRecibir ? 'pago con tarjeta o contrarreembolso' : t.tarjeta ? 'pago con tarjeta' : p.pagoAlRecibir ? 'pago contrarreembolso' : null;
  const servicios = `Envío en ${plazoTexto(p.plazoMin, p.plazoMax)} a la península${pago ? `, ${pago}` : ''} y devolución en ${t.plazoDevolucionDias} días.`;
  const g = gratis({ ...t, envioGratisDesdeCent: p.envioGratisDesdeCent });
  // El nombre se recorta para que quepan el precio y lo que importa (envío, pago, devolución)
  const resto = ` por ${precio}. ${servicios}`;
  const nombre = recortar(p.nombre, Math.max(20, MAX_DESCRIPCION - resto.length));
  const base = [`${nombre}${resto}`, g ? `${g[0].toUpperCase()}${g.slice(1)}.` : null];
  const descripcion = unir(base);
  // Una frase real de la descripción delante, si cabe entera
  const frase = primeraFrase(p.descripcionPlana);
  const conFrase = frase ? `${frase} ${descripcion}` : '';
  return { titulo, descripcion: frase && conFrase.length <= MAX_DESCRIPCION ? conFrase : descripcion };
}

/** Primera frase de la descripción (≥ 25 caracteres) si es corta; si no, null. */
export function primeraFrase(texto?: string): string | null {
  if (!texto) return null;
  const m = texto.replace(/\s+/g, ' ').trim().match(/^(.{25,110}?[.!])(\s|$)/);
  return m ? m[1] : null;
}

export function textosDevoluciones(t: DatosTienda): Textos {
  return {
    titulo: `Devoluciones en ${t.plazoDevolucionDias} días y garantía de 3 años | ${MARCA}`,
    descripcion: `Tienes ${t.plazoDevolucionDias} días para devolver tu pedido sin dar explicaciones y 3 años de garantía legal si sale defectuoso. Cómo devolverlo y cuándo cobras.`,
  };
}

export function textosCategorias(t: DatosTienda): Textos {
  return {
    titulo: `Todas las categorías | ${MARCA}`,
    descripcion: recortar(
      `Electrónica, hogar, moda, belleza y más: elige tu categoría y encuentra chollos con envío en 24-72 h a la península y devolución en ${t.plazoDevolucionDias} días.`,
      MAX_DESCRIPCION,
    ),
  };
}

/**
 * Colección de temporada (/navidad). El título es el nombre de la fase en
 * curso; sin fechas, sin cuenta atrás y sin prometer que llega antes de nada.
 * El mismo título en movil/src/lib/seo.ts → titulos.coleccion.
 */
export function textosColeccion(t: DatosTienda, nombre: string, sub: string): Textos {
  const resumen = sub.replace(/[.\s]+$/, '').toLocaleLowerCase('es');
  // Aquí cuenta más qué hay (el "sub") que las formas de pago
  return {
    titulo: conSufijo(nombre, ` | ${MARCA}`),
    descripcion: ajustar([
      [`${nombre}: ${resumen}, con envío en 24-72 h a la península.`, `${nombre}: ${resumen}.`, `${nombre}.`],
      [cierre(t)],
    ]),
  };
}

/**
 * «Enlace en la bio» (/redes): la página a la que lleva el enlace de
 * Instagram y TikTok. Sin envío gratis, sin descuentos y sin prisas: qué es y
 * qué se encuentra. El mismo título en movil/src/lib/seo.ts → titulos.redes.
 */
export const TITULO_REDES = `Los productos de nuestros vídeos | ${MARCA}`;

export function textosRedes(t: DatosTienda): Textos {
  return {
    titulo: TITULO_REDES,
    descripcion: recortar(
      `Los productos que salen en nuestros vídeos de Instagram y TikTok, con su precio y el enlace a cada uno. Envío en 24-72 h a la península y devolución en ${t.plazoDevolucionDias} días.`,
      MAX_DESCRIPCION,
    ),
  };
}

export function textosBuscar(t: DatosTienda): Textos {
  return { titulo: `Buscar chollos | ${MARCA}`, descripcion: textosPortada(t).descripcion };
}

/** Páginas privadas (sin indexar): título propio, sin descripción de chollos. */
export const TITULOS_PRIVADOS: Record<string, string> = {
  carrito: `Carrito | ${MARCA}`,
  checkout: `Finalizar compra | ${MARCA}`,
  cuenta: `Mi cuenta | ${MARCA}`,
  admin: `Panel | ${MARCA}`,
  pedido: `Tu pedido | ${MARCA}`,
  recuperar: `Recuperar contraseña | ${MARCA}`,
  restablecer: `Nueva contraseña | ${MARCA}`,
  'no-encontrada': `Página no encontrada | ${MARCA}`,
};

// ---------- <head> ----------

export function escaparHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** JSON para <script type="application/ld+json">: no puede cerrar la etiqueta ni romper el JS. */
export function jsonEnScript(datos: unknown): string {
  return JSON.stringify(datos)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export const ROBOTS_INDEXAR = 'index,follow,max-image-preview:large,max-snippet:-1';
export const ROBOTS_NO_INDEXAR = 'noindex,nofollow';

export interface Meta {
  titulo: string;
  descripcion?: string;
  robots: string;
  // URL absoluta canónica (solo en páginas indexables)
  canonical?: string;
  ogTipo?: 'website' | 'product';
  imagen?: string;
  imagenAlt?: string;
  jsonLd?: unknown[];
  // <meta name="referrer" content="no-referrer"> (enlace firmado del pedido)
  sinReferrer?: boolean;
}

/** Iconos: los mismos en todas las páginas (movil/public). */
const ICONOS = [
  '<link rel="icon" href="/favicon.ico" sizes="any">',
  '<link rel="icon" href="/favicon-48.png" sizes="48x48" type="image/png">',
  '<link rel="icon" href="/icon-192.png" sizes="192x192" type="image/png">',
  '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
].join('');

export function etiquetasHead(m: Meta): string {
  const a = escaparHtml;
  const partes = [`<title>${a(m.titulo)}</title>`];
  if (m.descripcion) partes.push(`<meta name="description" content="${a(m.descripcion)}">`);
  partes.push(`<meta name="robots" content="${a(m.robots)}">`);
  if (m.sinReferrer) partes.push('<meta name="referrer" content="no-referrer">');
  if (m.canonical) {
    partes.push(`<link rel="canonical" href="${a(m.canonical)}">`);
    partes.push(
      `<meta property="og:site_name" content="${MARCA}">`,
      '<meta property="og:locale" content="es_ES">',
      `<meta property="og:type" content="${m.ogTipo ?? 'website'}">`,
      `<meta property="og:title" content="${a(m.titulo)}">`,
      ...(m.descripcion ? [`<meta property="og:description" content="${a(m.descripcion)}">`] : []),
      `<meta property="og:url" content="${a(m.canonical)}">`,
      ...(m.imagen
        ? [`<meta property="og:image" content="${a(m.imagen)}">`, `<meta property="og:image:alt" content="${a(m.imagenAlt ?? m.titulo)}">`]
        : []),
      '<meta name="twitter:card" content="summary_large_image">',
      `<meta name="twitter:title" content="${a(m.titulo)}">`,
      ...(m.descripcion ? [`<meta name="twitter:description" content="${a(m.descripcion)}">`] : []),
      ...(m.imagen ? [`<meta name="twitter:image" content="${a(m.imagen)}">`] : []),
    );
  }
  partes.push(ICONOS);
  for (const bloque of m.jsonLd ?? []) partes.push(`<script type="application/ld+json">${jsonEnScript(bloque)}</script>`);
  return partes.join('');
}

/**
 * Mete las etiquetas en el HTML del export de Expo: quita antes el <title>
 * vacío que pone el Helmet de expo-router (`<title data-rh="true"></title>`,
 * por el que Google decía "Sin título"), el título y la descripción fijos de
 * +html.tsx y los iconos, y pone las nuestras al final del <head>.
 */
export function componerHtml(plantilla: string, m: Meta): string {
  const limpio = plantilla
    .replace(/<title[^>]*>[\s\S]*?<\/title>/gi, '')
    .replace(/<meta\s+name="(?:description|robots|referrer)"[^>]*>/gi, '')
    .replace(/<link\s+rel="(?:icon|shortcut icon|apple-touch-icon|canonical)"[^>]*>/gi, '');
  const i = limpio.search(/<\/head>/i);
  const head = etiquetasHead(m);
  return i < 0 ? head + limpio : limpio.slice(0, i) + head + limpio.slice(i);
}
