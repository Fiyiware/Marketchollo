// Tamaños que servimos de cada imagen, hechos con sharp:
//  - 'grande' (ficha y galería): máx. 1600 px de lado.
//  - 'mini'   (tarjetas, carrito, panel): máx. 600 px, para que pese < 200 KB.
//
// Todo sale en WebP (lo leen todos los navegadores y móviles actuales). Un
// GIF animado se queda en su primer fotograma: así la "Tira LED" de 35,8 MB
// tiene foto. Si sharp no la entiende (vídeo, formato raro), es una imagen
// rota: se marca y la tienda usa la siguiente de la galería.
// Sin esModuleInterop: como con Stripe, import = require (un default import falla en ejecución)
import sharp = require('sharp');

// Sin la caché de libvips: cada imagen se procesa una vez y luego va al bucket,
// así que guardarla en memoria solo sube el consumo.
sharp.cache(false);

/**
 * Cuántas imágenes procesa sharp a la vez (IMAGENES_SHARP_A_LA_VEZ, por
 * defecto 2). Con originales de hasta 60 MB, sin este límite una ráfaga de
 * visitas o la copia al bucket podían juntar varias en memoria a la vez.
 */
export class Semaforo {
  private libres: number;
  private readonly cola: (() => void)[] = [];
  constructor(max: number) {
    this.libres = Math.max(1, Math.floor(max) || 1);
  }
  get ocupados() {
    return this.cola.length;
  }
  async con<T>(fn: () => Promise<T>): Promise<T> {
    if (this.libres > 0) this.libres--;
    else await new Promise<void>((r) => this.cola.push(r));
    try {
      return await fn();
    } finally {
      const siguiente = this.cola.shift();
      if (siguiente) siguiente();
      else this.libres++;
    }
  }
}

export const turnoSharp = new Semaforo(Number(process.env.IMAGENES_SHARP_A_LA_VEZ) || 2);

export type Variante = 'grande' | 'mini';

export const LADO: Record<Variante, number> = { grande: 1600, mini: 600 };
const CALIDAD: Record<Variante, number> = { grande: 82, mini: 76 };

export interface Procesada {
  cuerpo: Buffer;
  tipo: string;
}

/** 'mini' si se pide ?v=m; si no, 'grande'. */
export function varianteDe(v: unknown): Variante {
  return v === 'm' || v === 'mini' ? 'mini' : 'grande';
}

/** Convierte el original en la variante pedida. Lanza si no es una imagen que sharp sepa leer. */
export async function procesar(original: Buffer, variante: Variante): Promise<Procesada> {
  const lado = LADO[variante];
  const cuerpo = await sharp(original, {
    // Solo el primer fotograma de un GIF/WebP animado
    animated: false,
    // Imágenes gigantes (p. ej. 20.000 × 20.000) se rechazan en vez de agotar la memoria
    limitInputPixels: 100_000_000,
    failOn: 'error',
  })
    .rotate() // respeta la orientación EXIF de las fotos de móvil
    .resize({ width: lado, height: lado, fit: 'inside', withoutEnlargement: true })
    // Fondo blanco para las transparencias (la tarjeta es blanca)
    .flatten({ background: '#ffffff' })
    .webp({ quality: CALIDAD[variante], effort: 4 })
    .toBuffer();
  return { cuerpo, tipo: 'image/webp' };
}

/**
 * Las dos variantes de una vez (al copiar al bucket). Ocupan un solo turno
 * de sharp y van una detrás de otra, para no doblar la memoria.
 */
export function procesarAmbas(original: Buffer): Promise<Record<Variante, Procesada>> {
  return turnoSharp.con(async () => {
    const grande = await procesar(original, 'grande');
    const mini = await procesar(original, 'mini');
    return { grande, mini };
  });
}
