import { clasificar, esArchivo, hostDePeticion, redireccionPrevia, rutaEstatica } from './web';

describe('rutaEstatica', () => {
  it('reescribe las pantallas con parámetro', () => {
    expect(rutaEstatica('/producto/07d0af2e-b8cb-417c-8dbe-8e2d07032972')).toBe('/producto/[id].html');
    expect(rutaEstatica('/producto/lampara-led-07d0af2e')).toBe('/producto/[id].html');
    expect(rutaEstatica('/categoria/hogar')).toBe('/categoria/[id].html');
    expect(rutaEstatica('/pedido/abc/')).toBe('/pedido/[id].html');
  });
  it('no toca la API ni las pantallas fijas', () => {
    expect(rutaEstatica('/api/productos/abc')).toBeNull();
    expect(rutaEstatica('/carrito')).toBeNull();
    expect(rutaEstatica('/')).toBeNull();
  });
});

describe('clasificar', () => {
  it('páginas públicas, privadas y no encontradas', () => {
    expect(clasificar('/')).toEqual({ tipo: 'portada' });
    expect(clasificar('/categoria/hogar-cocina')).toEqual({ tipo: 'categoria', id: 'hogar-cocina' });
    expect(clasificar('/producto/lampara-led-07d0af2e')).toEqual({ tipo: 'producto', valor: 'lampara-led-07d0af2e' });
    expect(clasificar('/carrito')).toMatchObject({ tipo: 'privada', clave: 'carrito' });
    expect(clasificar('/combinar')).toMatchObject({ tipo: 'privada', clave: 'combinar', plantilla: 'combinar.html' });
    expect(clasificar('/pedido/abc')).toMatchObject({ tipo: 'privada', clave: 'pedido', sinReferrer: true });
    expect(clasificar('/_sitemap')).toEqual({ tipo: 'no-encontrada' });
    expect(clasificar('/lo-que-sea')).toEqual({ tipo: 'no-encontrada' });
    expect(clasificar('/producto/%E0%A4%A')).toEqual({ tipo: 'no-encontrada' });
  });
  it('archivos frente a páginas', () => {
    expect(esArchivo('/favicon.ico')).toBe(true);
    expect(esArchivo('/_expo/static/js/web/entry-abc.js')).toBe(true);
    expect(esArchivo('/og-default.png')).toBe(true);
    expect(esArchivo('/producto/lampara-led-07d0af2e')).toBe(false);
    expect(esArchivo('/index.html')).toBe(false);
  });
});

describe('redireccionPrevia', () => {
  it('www → sin www, conservando ruta y query', () => {
    expect(redireccionPrevia('www.marketchollo.com', '/categoria/hogar', '?utm_source=ig')).toBe('https://marketchollo.com/categoria/hogar?utm_source=ig');
  });
  it('/index.html, barra final, .html y mayúsculas', () => {
    expect(redireccionPrevia('marketchollo.com', '/index.html', '')).toBe('/');
    expect(redireccionPrevia('marketchollo.com', '/categoria/hogar/', '?a=1')).toBe('/categoria/hogar?a=1');
    expect(redireccionPrevia('marketchollo.com', '/carrito.html', '')).toBe('/carrito');
    expect(redireccionPrevia('marketchollo.com', '/Categoria/Hogar', '')).toBe('/categoria/hogar');
  });
  it('lo que ya está bien no se toca (y el enlace del pedido no se pasa a minúsculas)', () => {
    expect(redireccionPrevia('marketchollo.com', '/', '')).toBeNull();
    expect(redireccionPrevia('marketchollo.com', '/producto/lampara-led-07d0af2e', '')).toBeNull();
    expect(redireccionPrevia('marketchollo.com', '/pedido/AbC', '?t=XyZ')).toBeNull();
    expect(redireccionPrevia('marketchollo.com', '/producto/[id].html', '')).toBeNull();
  });
  it('host detrás del proxy', () => {
    expect(hostDePeticion({ headers: { 'x-forwarded-host': 'WWW.marketchollo.com', host: 'x' } } as any)).toBe('www.marketchollo.com');
    expect(hostDePeticion({ headers: { host: 'localhost:3000' } } as any)).toBe('localhost');
  });
});
