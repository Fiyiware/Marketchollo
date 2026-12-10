import { categoriaFinal } from './sincronizacion.service';

describe('categoría que guarda la sincronización', () => {
  const auto = { nombre: 'Sartén antiadherente', categoriaId: 'hogar', subcategoriaId: 'hogar-cocina', categoriaDudosa: true, categoriaProveedor: 'Hogar y cocina' };

  it('sin manual, la automática', () => {
    expect(categoriaFinal(auto, null)).toEqual({ categoriaId: 'hogar', subcategoriaId: 'hogar-cocina', categoriaDudosa: true, categoriaProveedor: 'Hogar y cocina' });
  });

  it('la manual del admin manda y no se pisa', () => {
    expect(categoriaFinal(auto, { categoriaManualId: 'deporte', subcategoriaManualId: 'deporte-camping' })).toMatchObject({
      categoriaId: 'deporte', subcategoriaId: 'deporte-camping', categoriaDudosa: false,
    });
  });

  it('una categoría que no existe va a Otros, y una subcategoría de otra categoría se ignora', () => {
    expect(categoriaFinal({ ...auto, categoriaId: 'inventada' }, null).categoriaId).toBe('otros');
    expect(categoriaFinal({ ...auto, subcategoriaId: 'moda-calzado' }, null).subcategoriaId).toBeNull();
  });
});
