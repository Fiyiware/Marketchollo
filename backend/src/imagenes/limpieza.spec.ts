// Sin esModuleInterop: import = require (como en procesar.ts)
import sharp = require('sharp');
import { aspecto, medirTexto, textoEnGris, textoMaximo } from './limpieza';

/** Foto "de producto": un degradado redondo sobre fondo blanco. */
function foto(): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600">
    <defs><radialGradient id="g" cx="40%" cy="35%" r="60%"><stop offset="0" stop-color="#f6c38b"/><stop offset="1" stop-color="#8a3b12"/></radialGradient></defs>
    <rect width="600" height="600" fill="#ffffff"/><circle cx="300" cy="300" r="200" fill="url(#g)"/></svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

/** "Infografía": renglones de trazos finos como letras (sin depender de fuentes). */
function infografia(): Promise<Buffer> {
  let trazos = '';
  for (let fila = 0; fila < 16; fila++) {
    for (let letra = 0; letra < 40; letra++) {
      const x = 20 + letra * 14;
      const y = 20 + fila * 36;
      trazos += `<rect x="${x}" y="${y}" width="3" height="18" fill="#111"/><rect x="${x}" y="${y + (letra % 3) * 7}" width="10" height="3" fill="#111"/>`;
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="#ffffff"/>${trazos}</svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

describe('medirTexto', () => {
  it('una foto de producto sobre fondo liso es limpia', async () => {
    const t = await medirTexto(await foto());
    expect(t).toBeLessThan(0.04);
    expect(aspecto(t)).toBe('limpia');
  });

  it('renglones de letras cuentan como infografía', async () => {
    const t = await medirTexto(await infografia());
    expect(t).toBeGreaterThan(0.2);
    expect(aspecto(t)).toBe('infografia');
  });

  it('una imagen vacía no tiene texto', () => {
    expect(textoEnGris(new Uint8Array(64 * 64).fill(255), 64, 64)).toBe(0);
  });
});

describe('aspecto y textoMaximo', () => {
  it('sin medir si no hay dato', () => {
    expect(aspecto(null)).toBe('sin_medir');
    expect(aspecto(undefined)).toBe('sin_medir');
  });
  it('umbral 0,07 por defecto y configurable', () => {
    expect(textoMaximo({} as NodeJS.ProcessEnv)).toBe(0.07);
    expect(textoMaximo({ IMAGENES_TEXTO_MAX: '0.1' } as NodeJS.ProcessEnv)).toBe(0.1);
    expect(textoMaximo({ IMAGENES_TEXTO_MAX: '5' } as NodeJS.ProcessEnv)).toBe(0.07);
  });
});
