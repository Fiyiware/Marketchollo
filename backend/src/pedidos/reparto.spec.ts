import { LineaRepartible, repartirPorProveedor } from './reparto';

const linea = (proveedorId: string, subproveedor: string | null, n = 1): LineaRepartible => ({
  productoId: `p${n}`,
  proveedorId,
  subproveedor,
  refProveedor: `r${n}`,
  cantidad: 1,
  precioUnidadCent: 990,
  costeUnidadCent: 400,
  pesoGramos: 300,
});

describe('repartirPorProveedor', () => {
  it('un solo proveedor y almacén: un sub-pedido', () => {
    expect(repartirPorProveedor([linea('dropea', 'a', 1), linea('dropea', 'a', 2)])).toHaveLength(1);
  });

  it('separa por proveedor y por almacén interno de Dropea', () => {
    const grupos = repartirPorProveedor([
      linea('dropea', 'a', 1),
      linea('dropea', 'b', 2),
      linea('bigbuy', null, 3),
      linea('dropea', 'a', 4),
    ]);
    expect(grupos.map((g) => `${g.proveedorId}/${g.subproveedor}/${g.lineas.length}`)).toEqual([
      'dropea/a/2',
      'dropea/b/1',
      'bigbuy/null/1',
    ]);
  });

  it('no pasa de 10 productos por pedido de Dropea', () => {
    const muchas = Array.from({ length: 23 }, (_, i) => linea('dropea', 'a', i));
    const grupos = repartirPorProveedor(muchas);
    expect(grupos.map((g) => g.lineas.length)).toEqual([10, 10, 3]);
  });

  it('BigBuy no tiene ese límite', () => {
    expect(repartirPorProveedor(Array.from({ length: 15 }, (_, i) => linea('bigbuy', null, i)))).toHaveLength(1);
  });
});
