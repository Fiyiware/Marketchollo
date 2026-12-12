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
