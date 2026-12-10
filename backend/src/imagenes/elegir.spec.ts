import { imagenesVisibles, imagenPrincipal, rotasDeProducto } from './elegir';

const a = '/api/imagenes/dropea/product/1/10';
const b = '/api/imagenes/dropea/product/1/11';
const c = 'https://cdn.ejemplo.com/c.jpg';

describe('elegir la imagen que se ve', () => {
  it('la principal es la primera que no está rota', () => {
    expect(imagenPrincipal({ imagenes: [a, b, c], imagenesRotas: [a] })).toBe(b);
    expect(imagenPrincipal({ imagenes: [a, b], imagenesRotas: [] })).toBe(a);
  });

  it('sin ninguna que funcione, null (placeholder de la marca)', () => {
    expect(imagenPrincipal({ imagenes: [a], imagenesRotas: [a] })).toBeNull();
    expect(imagenPrincipal({ imagenes: [] })).toBeNull();
    expect(imagenPrincipal({ imagenes: ['javascript:alert(1)'] })).toBeNull();
  });

  it('la galería salta las rotas y respeta el orden', () => {
    expect(imagenesVisibles({ imagenes: [a, b, c], imagenesRotas: [b] })).toEqual([a, c]);
  });

  it('marca las rotas de un producto según los orígenes rotos', () => {
    expect(rotasDeProducto([a, b], new Set(['dropea/product/1/10']))).toEqual({ imagenesRotas: [a], conImagen: true });
    expect(rotasDeProducto([a], new Set(['dropea/product/1/10']))).toEqual({ imagenesRotas: [a], conImagen: false });
    expect(rotasDeProducto([], new Set())).toEqual({ imagenesRotas: [], conImagen: false });
  });
});
