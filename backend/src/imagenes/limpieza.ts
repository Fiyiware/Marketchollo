// ¿Es una foto limpia de producto o una infografía del proveedor (ficha
// técnica, textos en chino, banner con letras)? Sirve para elegir la foto de
// cada categoría. Heurística simple sobre la imagen en grises a 320 px,
// troceada en celdas de 16×16:
//   una celda "parece texto" si casi toda es de un tono (el fondo), tiene
//   algo de un tono muy distinto (las letras) y eso distinto son trazos
//   finos (muchos bordes fuertes para lo poco que ocupa). El contorno de un
//   producto o la textura de una foto no cumplen las tres cosas.
// `texto` es la parte de celdas que parecen texto. Con fotos de prueba: fotos
// limpias ≤ 0,04; infografías y fichas ≥ 0,10; un producto con cotas ≈ 0,065.
// Se mide una vez al copiar la imagen al bucket (y las ya copiadas, poco a
// poco) y se guarda en Imagen.texto. Tests en limpieza.spec.ts.
// Sin esModuleInterop: import = require (como en procesar.ts)
import sharp = require('sharp');

const LADO = 320;
const CELDA = 16;

/** Parte (0..1) de la imagen con aspecto de texto. Lanza si sharp no la lee. */
export async function medirTexto(imagen: Buffer): Promise<number> {
  const { data, info } = await sharp(imagen, { animated: false, limitInputPixels: 100_000_000 })
    .flatten({ background: '#ffffff' })
    .resize({ width: LADO, height: LADO, fit: 'inside' })
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return textoEnGris(data, info.width, info.height);
}

/** Lo mismo sobre píxeles grises ya leídos (un byte por píxel). */
export function textoEnGris(p: Uint8Array, ancho: number, alto: number): number {
  let celdas = 0;
  let conTexto = 0;
  const hist = new Array<number>(32);
  const n = CELDA * CELDA;
  for (let cy = 0; cy + CELDA <= alto; cy += CELDA) {
    for (let cx = 0; cx + CELDA <= ancho; cx += CELDA) {
      celdas++;
      hist.fill(0);
      for (let y = cy; y < cy + CELDA; y++) for (let x = cx; x < cx + CELDA; x++) hist[p[y * ancho + x] >> 3]++;
      // Tono de fondo de la celda: el más repetido
      const moda = hist.indexOf(Math.max(...hist)) * 8 + 4;
      let cerca = 0;
      let lejos = 0;
      let bordes = 0;
      for (let y = cy; y < cy + CELDA; y++) {
        for (let x = cx; x < cx + CELDA; x++) {
          const v = p[y * ancho + x];
          const d = Math.abs(v - moda);
          if (d <= 16) cerca++;
          else if (d >= 70) lejos++;
          if (x + 1 < cx + CELDA && Math.abs(v - p[y * ancho + x + 1]) >= 50) bordes++;
        }
      }
      if (cerca / n >= 0.5 && lejos / n >= 0.06 && bordes / n >= 0.06 && bordes >= 0.35 * lejos) conTexto++;
    }
  }
  return celdas ? conTexto / celdas : 0;
}

/** Por encima de esto no cuenta como foto limpia (IMAGENES_TEXTO_MAX, 0..1; por defecto 0,07). */
export function textoMaximo(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env.IMAGENES_TEXTO_MAX);
  return Number.isFinite(n) && n > 0 && n <= 1 ? n : 0.07;
}

export type Aspecto = 'limpia' | 'infografia' | 'sin_medir';

/** Clasifica una imagen por su medida (null o undefined: aún sin medir). */
export function aspecto(texto: number | null | undefined, max = textoMaximo()): Aspecto {
  if (texto == null) return 'sin_medir';
  return texto <= max ? 'limpia' : 'infografia';
}

/**
 * Huella de la imagen (dHash): se reduce a 9×8 en grises y cada bit dice si un
 * píxel es más claro que el de su derecha. La misma foto, aunque cambie de
 * tamaño, de compresión o de nombre, da la misma huella o casi (≤ 4 bits).
 */
export async function huellaImagen(imagen: Buffer): Promise<string> {
  const { data } = await sharp(imagen, { animated: false, limitInputPixels: 100_000_000 })
    .flatten({ background: '#ffffff' })
    .resize(9, 8, { fit: 'fill' })
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return huellaDeGris(data);
}

/** dHash sobre 9×8 píxeles grises ya leídos: 16 caracteres hexadecimales. */
export function huellaDeGris(p: Uint8Array): string {
  let bits = 0n;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) bits = (bits << 1n) | (p[y * 9 + x] > p[y * 9 + x + 1] ? 1n : 0n);
  }
  return bits.toString(16).padStart(16, '0');
}

/** Bits distintos entre dos huellas (0 = idénticas; 64 = opuestas). */
export function distanciaHuellas(a: string, b: string): number {
  let x = BigInt(`0x${a}`) ^ BigInt(`0x${b}`);
  let n = 0;
  while (x) {
    n += Number(x & 1n);
    x >>= 1n;
  }
  return n;
}

/** Hasta aquí, dos fotos se consideran la misma. */
export const HUELLA_MISMA_FOTO = 4;
