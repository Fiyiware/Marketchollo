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

/** Las dos variantes de una vez (al copiar al bucket). */
export async function procesarAmbas(original: Buffer): Promise<Record<Variante, Procesada>> {
  const [grande, mini] = await Promise.all([procesar(original, 'grande'), procesar(original, 'mini')]);
  return { grande, mini };
}
