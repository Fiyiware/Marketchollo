import { configAlmacen } from './almacen';
import { CacheBytes, Limitador } from './limitador';

describe('cupo de peticiones', () => {
  it('deja N por minuto y va rellenando', () => {
    let t = 0;
    const l = new Limitador(30, () => t);
    for (let i = 0; i < 30; i++) expect(l.intentar()).toBe(true);
    expect(l.intentar()).toBe(false);
    expect(l.espera()).toBe(2000);
    t += 2000;
    expect(l.intentar()).toBe(true);
    expect(l.intentar()).toBe(false);
  });
});

describe('caché en memoria', () => {
  it('no pasa del tope y saca lo más viejo', () => {
    const c = new CacheBytes<{ bytes: number }>(100);
    c.set('a', { bytes: 20 });
    c.set('b', { bytes: 20 });
    c.get('a'); // a se usa: b pasa a ser la más vieja
    c.set('c', { bytes: 20 });
    c.set('d', { bytes: 20 });
    c.set('e', { bytes: 25 });
    expect(c.bytes).toBeLessThanOrEqual(100);
    expect(c.get('b')).toBeUndefined();
    expect(c.get('a')).toBeDefined();
    c.set('enorme', { bytes: 60 });
    expect(c.get('enorme')).toBeUndefined();
  });
});

describe('configuración del bucket', () => {
  it('acepta los nombres de Railway o los nuestros, y sin todo no hay bucket', () => {
    expect(configAlmacen({})).toBeNull();
    expect(configAlmacen({ BUCKET: 'b', ENDPOINT: 'https://s3', ACCESS_KEY_ID: 'k' })).toBeNull();
    expect(
      configAlmacen({ IMAGENES_BUCKET: 'b', ENDPOINT: 'https://s3', ACCESS_KEY_ID: 'k', SECRET_ACCESS_KEY: 's' }),
    ).toEqual({ bucket: 'b', endpoint: 'https://s3', region: 'auto', accessKeyId: 'k', secretAccessKey: 's' });
  });
});
