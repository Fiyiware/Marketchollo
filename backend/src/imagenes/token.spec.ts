import { abrir, cerrar } from './token';
import { claveBucket, imagenParaCliente, imagenesParaCliente } from './rutas';

describe('URL opaca de imagen', () => {
  it('ida y vuelta, siempre el mismo token', () => {
    const t = cerrar('dropea/product/1/2');
    expect(t).toBe(cerrar('dropea/product/1/2'));
    expect(abrir(t)).toBe('dropea/product/1/2');
  });

  it('rechaza tokens manipulados o inventados', () => {
    const t = cerrar('dropea/product/1/2');
    const otro = (t[5] === 'A' ? 'B' : 'A');
    expect(abrir(t.slice(0, 5) + otro + t.slice(6))).toBeNull();
    expect(abrir('x'.repeat(60))).toBeNull();
    expect(abrir('../../etc/passwd')).toBeNull();
  });

  it('el cliente no ve al proveedor ni en la URL ni en la clave del bucket', () => {
    const urls = imagenesParaCliente([
      '/api/imagenes/dropea/product/48211/90233',
      'https://cdn.bigbuy.eu/images/a.jpg',
      'javascript:alert(1)',
    ]);
    expect(urls).toHaveLength(2);
    for (const u of urls) {
      expect(u).toMatch(/^\/api\/img\/[A-Za-z0-9_-]+$/);
      expect(u).not.toMatch(/dropea|bigbuy/i);
    }
    expect(abrir(urls[1].slice('/api/img/'.length))).toBe('https://cdn.bigbuy.eu/images/a.jpg');
    expect(claveBucket('dropea/product/1/2')).toMatch(/^img\/[0-9a-f]{40}$/);
    expect(imagenParaCliente(null)).toBeNull();
  });
});
