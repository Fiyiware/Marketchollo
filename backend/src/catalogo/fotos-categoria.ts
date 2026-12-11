// La foto de cada categoría (pantalla Categorías y fila de la portada): la
// imagen principal del producto más vendido de la categoría que esté en la
// tienda, con stock y con alguna foto que se vea. Empates: por id, así que
// la misma base de datos da siempre la misma foto.
//
// Se guarda en memoria un rato (FOTOS_CATEGORIA_MIN, 6 h por defecto) para
// que no cambie en cada carga ni cueste una consulta por categoría cada vez
// que alguien abre la portada. El token de /api/img/ es fijo para cada
// imagen, así que el navegador y la CDN también la cachean.
import { imagenesParaCliente, imagenParaCliente } from '../imagenes/rutas';
import { imagenesVisibles } from '../imagenes/elegir';

export interface FotoCategoria {
  // Miniatura (?v=m) de la imagen principal; null: se queda el icono
  imagen: string | null;
  // Las dos siguientes, por si la principal no carga en el dispositivo
  alternativas: string[];
}

export const SIN_FOTO: FotoCategoria = { imagen: null, alternativas: [] };

/** La foto que se enseña para un producto elegido (o sin foto si no queda ninguna que se vea). */
export function fotoDeProducto(p: { imagenes: string[]; imagenesRotas?: string[] | null } | null | undefined): FotoCategoria {
  if (!p) return SIN_FOTO;
  const visibles = imagenesVisibles(p);
  const imagen = imagenParaCliente(visibles[0], true);
  return imagen ? { imagen, alternativas: imagenesParaCliente(visibles.slice(1, 3), true) } : SIN_FOTO;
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
