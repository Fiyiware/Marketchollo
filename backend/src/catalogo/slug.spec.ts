import { esUuid, id8DeSlug, slugDeProducto, slugTexto } from './slug';

describe('slug de producto', () => {
  const id = 'c4040a7d-0ba5-48a1-aaa5-0402e1bf997b';

  it('minúsculas, sin tildes ni símbolos, con los 8 primeros del id', () => {
    expect(slugDeProducto('51 en 1 Juego de Destornillador de Precisión Portátil', id)).toBe(
      '51-en-1-juego-de-destornillador-de-precision-portatil-c4040a7d',
    );
    expect(slugDeProducto('Señal TV ¡Antena! (Interior) – 4K', id)).toBe('senal-tv-antena-interior-4k-c4040a7d');
  });

  it('corta los nombres largos por palabra', () => {
    const largo = 'Lámpara '.repeat(20);
    const s = slugTexto(largo);
    expect(s.length).toBeLessThanOrEqual(70);
    expect(s.endsWith('-')).toBe(false);
    expect(s.split('-').every((p) => p === 'lampara')).toBe(true);
  });

  it('sin nombre útil: "producto"', () => {
    expect(slugDeProducto('🔥🔥', id)).toBe('producto-c4040a7d');
  });

  it('reconoce UUID y saca el sufijo', () => {
    expect(esUuid(id)).toBe(true);
    expect(esUuid('lampara-c4040a7d')).toBe(false);
    expect(id8DeSlug('lampara-led-C4040A7D')).toBe('c4040a7d');
    expect(id8DeSlug('lampara-led')).toBeNull();
  });
});
