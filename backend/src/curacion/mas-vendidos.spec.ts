import { masVendidos, sumarPorGrupo } from './mas-vendidos';

describe('más vendidos', () => {
  it('los N primeros de cada categoría con el mínimo de unidades', () => {
    const top = masVendidos(
      [
        { clave: 'a', categoriaId: 'hogar', unidades: 40 },
        { clave: 'b', categoriaId: 'hogar', unidades: 12 },
        { clave: 'c', categoriaId: 'hogar', unidades: 9 },
        { clave: 'd', categoriaId: 'hogar', unidades: 8 },
        { clave: 'e', categoriaId: 'mascotas', unidades: 4 }, // no llega al mínimo
        { clave: 'f', categoriaId: 'moda', unidades: 5 },
      ],
      5,
      3,
    );
    expect([...top].sort()).toEqual(['a', 'b', 'c', 'f']);
  });

  it('las variantes de un producto suman juntas', () => {
    const v = sumarPorGrupo([
      { cantidad: 2, producto: { id: '1', grupo: 'camiseta', categoriaId: 'moda' } },
      { cantidad: 3, producto: { id: '2', grupo: 'camiseta', categoriaId: 'moda' } },
      { cantidad: 1, producto: { id: '3', grupo: null, categoriaId: 'hogar' } },
    ]);
    expect(v).toEqual([
      { clave: 'camiseta', categoriaId: 'moda', unidades: 5 },
      { clave: '3', categoriaId: 'hogar', unidades: 1 },
    ]);
    expect(masVendidos(v, 5, 3).has('camiseta')).toBe(true);
  });

  it('con top 0 no hay distintivos', () => {
    expect(masVendidos([{ clave: 'a', categoriaId: 'x', unidades: 99 }], 5, 0).size).toBe(0);
  });
});
