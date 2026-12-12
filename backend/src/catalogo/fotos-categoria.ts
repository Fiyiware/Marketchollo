// La foto de cada categoría (pantalla Categorías y fila de la portada).
//  1. Si el admin ha fijado una a mano (Categoria.fotoManual), esa.
//  2. Si no, la primera foto LIMPIA recorriendo los más vendidos de la
//     categoría (en tienda y con stock) y, de cada uno, sus primeras
//     imágenes que se ven: se saltan las que parecen infografía o llevan
//     mucho texto (Imagen.texto, ver imagenes/limpieza.ts).
//  3. Si ninguna está medida aún, la primera sin medir (como antes: la
//     principal del más vendido). Si todas parecen infografía: el icono.
// Empates de ventas: por id, así que la misma base de datos da siempre la
// misma foto.
//
// Se guarda en memoria un rato (FOTOS_CATEGORIA_MIN, 6 h por defecto) para
// que no cambie en cada carga ni cueste una consulta por categoría cada vez
// que alguien abre la portada. El token de /api/img/ es fijo para cada
// imagen, así que el navegador y la CDN también la cachean.
import { imagenesParaCliente, imagenParaCliente, origenDeGuardada } from '../imagenes/rutas';
import { imagenesVisibles } from '../imagenes/elegir';
import { Aspecto, aspecto, textoMaximo } from '../imagenes/limpieza';

// Cuántos más vendidos se miran por categoría y cuántas imágenes de cada uno
export const PRODUCTOS_POR_CATEGORIA = 12;
export const IMAGENES_POR_PRODUCTO = 4;

export interface FotoCategoria {
  // Miniatura (?v=m) de la imagen principal; null: se queda el icono
  imagen: string | null;
  // Las dos siguientes, por si la principal no carga en el dispositivo
  alternativas: string[];
}

export const SIN_FOTO: FotoCategoria = { imagen: null, alternativas: [] };

export interface ProductoCandidato {
  id: string;
  nombre: string;
  imagenes: string[];
  imagenesRotas?: string[] | null;
}

export interface Candidata {
  productoId: string;
  nombre: string;
  // Posición en Producto.imagenes (para fijarla a mano)
  indice: number;
  guardada: string;
  texto: number | null;
  aspecto: Aspecto;
}

/**
 * Las imágenes que pueden ser foto de la categoría, en orden: por producto
 * (de más a menos vendido) y, dentro de cada uno, en el orden de su galería.
 * `texto`: la medida de cada origen (si falta, sin medir).
 */
export function candidatas(productos: ProductoCandidato[], texto: Map<string, number | null>, max = textoMaximo()): Candidata[] {
  const salida: Candidata[] = [];
  for (const p of productos) {
    const visibles = new Set(imagenesVisibles(p));
    let n = 0;
    p.imagenes.forEach((g, indice) => {
      if (!visibles.has(g) || n >= IMAGENES_POR_PRODUCTO) return;
      n++;
      const t = texto.get(origenDeGuardada(g) ?? '') ?? null;
      salida.push({ productoId: p.id, nombre: p.nombre, indice, guardada: g, texto: t, aspecto: aspecto(t, max) });
    });
  }
  return salida;
}

/** La elegida: la primera limpia; si no hay ninguna medida como limpia, la primera sin medir; si no, ninguna. */
export function elegirCandidata(lista: Candidata[]): Candidata | null {
  return lista.find((c) => c.aspecto === 'limpia') ?? lista.find((c) => c.aspecto === 'sin_medir') ?? null;
}

/**
 * La foto que se enseña: la fijada a mano o la elegida. Las alternativas (por
 * si no carga en el dispositivo) son las siguientes que también valdrían.
 */
export function fotoDeCategoria(manual: string | null | undefined, lista: Candidata[]): FotoCategoria {
  const elegida = elegirCandidata(lista);
  const validas = lista.filter((c) => c.aspecto !== 'infografia').map((c) => c.guardada);
  const enOrden = elegida ? [elegida.guardada, ...validas.filter((g) => g !== elegida.guardada)] : [];
  const manualVale = manual && origenDeGuardada(manual) ? manual : null;
  const todas = [...new Set(manualVale ? [manualVale, ...enOrden] : enOrden)];
  const urls = imagenesParaCliente(todas, true);
  return urls.length ? { imagen: urls[0], alternativas: urls.slice(1, 3) } : SIN_FOTO;
}

/** Minutos que se guarda la elección (mínimo 1, máximo una semana). */
export function minutosCache(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env.FOTOS_CATEGORIA_MIN);
  return Number.isFinite(n) && n >= 1 ? Math.min(n, 7 * 24 * 60) : 6 * 60;
}

/**
 * Caché de un único valor con caducidad. Si dos peticiones llegan a la vez
 * con la caché vacía, comparten la misma consulta. Si la consulta falla no se
 * guarda nada (la siguiente vuelve a intentarlo).
 */
export class CacheUnica<T> {
  private valor: { datos: T; hasta: number } | null = null;
  private enCurso: Promise<T> | null = null;

  constructor(
    private readonly duracionMs: () => number,
    private readonly ahora: () => number = Date.now,
  ) {}

  obtener(cargar: () => Promise<T>): Promise<T> {
    if (this.valor && this.ahora() < this.valor.hasta) return Promise.resolve(this.valor.datos);
    if (!this.enCurso) {
      this.enCurso = cargar()
        .then((datos) => {
          this.valor = { datos, hasta: this.ahora() + this.duracionMs() };
          return datos;
        })
        .finally(() => (this.enCurso = null));
    }
    return this.enCurso;
  }

  /** Olvida lo guardado (p. ej. tras cambiar la categoría de un producto a mano). */
  vaciar() {
    this.valor = null;
  }
}
