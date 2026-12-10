import { claveDeUrlPublica, imagenesParaTienda, rutaMediaDropea, rutaValida } from './rutas';

describe('imágenes de Dropea', () => {
  const real = 'https://es.public-api.dropea.com/api/media/file/product/48211/90233';

  it('pasa la URL con token a la nuestra', () => {
    expect(rutaMediaDropea(real)).toBe('product/48211/90233');
    expect(imagenesParaTienda([real])).toEqual(['/api/imagenes/dropea/product/48211/90233']);
    expect(claveDeUrlPublica('/api/imagenes/dropea/product/48211/90233')).toBe('dropea/product/48211/90233');
  });

  it('solo acepta hosts de Dropea y rutas limpias', () => {
    expect(rutaMediaDropea('https://evil.com/api/media/file/product/1/2')).toBeNull();
    expect(rutaMediaDropea('https://dropea.com.evil.com/api/media/file/product/1/2')).toBeNull();
    expect(rutaMediaDropea('https://es.public-api.dropea.com/api/media/file/product/../../admin')).toBeNull();
    expect(rutaMediaDropea('https://es.public-api.dropea.com/otra/cosa')).toBeNull();
    expect(rutaValida(['product', '1', 'x%2F'])).toBe(false);
    expect(rutaValida(['product'])).toBe(false);
  });

  it('las públicas de otros sitios se quedan; las repetidas y las raras se van', () => {
    expect(
      imagenesParaTienda([real, real, 'https://cdn.bigbuy.eu/a.jpg', 'javascript:alert(1)', 'https://otro.com/api/media/file/x/y']),
    ).toEqual(['/api/imagenes/dropea/product/48211/90233', 'https://cdn.bigbuy.eu/a.jpg']);
  });
});
