import { rutaEstatica } from './web';

describe('rutaEstatica', () => {
  it('reescribe las pantallas con parámetro', () => {
    expect(rutaEstatica('/producto/07d0af2e-b8cb-417c-8dbe-8e2d07032972')).toBe('/producto/[id].html');
    expect(rutaEstatica('/categoria/hogar')).toBe('/categoria/[id].html');
    expect(rutaEstatica('/pedido/abc/')).toBe('/pedido/[id].html');
  });
  it('no toca la API ni las pantallas fijas', () => {
    expect(rutaEstatica('/api/productos/abc')).toBeNull();
    expect(rutaEstatica('/carrito')).toBeNull();
    expect(rutaEstatica('/')).toBeNull();
  });
});
