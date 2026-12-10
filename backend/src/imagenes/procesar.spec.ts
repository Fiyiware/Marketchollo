import sharp = require('sharp');
import { procesar, procesarAmbas, varianteDe } from './procesar';

describe('miniaturas con sharp', () => {
  it('reduce una foto grande a 1600 y 600 px, en WebP', async () => {
    const original = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: '#ffd60a' } }).jpeg().toBuffer();
    const { grande, mini } = await procesarAmbas(original);
    expect(grande.tipo).toBe('image/webp');
    expect((await sharp(grande.cuerpo).metadata()).width).toBe(1600);
    const m = await sharp(mini.cuerpo).metadata();
    expect([m.width, m.height]).toEqual([600, 400]);
    expect(mini.cuerpo.length).toBeLessThan(200 * 1024);
  });

  it('no agranda las pequeñas', async () => {
    const original = await sharp({ create: { width: 300, height: 300, channels: 3, background: '#000' } }).png().toBuffer();
    expect((await sharp((await procesar(original, 'grande')).cuerpo).metadata()).width).toBe(300);
  });

  it('de un GIF animado saca el primer fotograma (la Tira LED)', async () => {
    // GIF animado de 2 fotogramas de 1200 × 900
    const f1 = await sharp({ create: { width: 1200, height: 900, channels: 3, background: '#e8261c' } }).png().toBuffer();
    const f2 = await sharp({ create: { width: 1200, height: 900, channels: 3, background: '#141414' } }).png().toBuffer();
    const gif = await sharp([f1, f2], { join: { animated: true } }).gif().toBuffer();
    expect((await sharp(gif).metadata()).pages).toBe(2);
    const mini = await procesar(gif, 'mini');
    const meta = await sharp(mini.cuerpo).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.pages ?? 1).toBe(1);
    expect([meta.width, meta.height]).toEqual([600, 450]);
  });

  it('lo que no es una imagen falla (se marca como rota)', async () => {
    await expect(procesar(Buffer.from('<html>no soy una imagen</html>'), 'mini')).rejects.toThrow();
  });

  it('?v=m es la miniatura; lo demás, la grande', () => {
    expect(varianteDe('m')).toBe('mini');
    expect(varianteDe(undefined)).toBe('grande');
    expect(varianteDe(['m'])).toBe('grande');
  });
});
