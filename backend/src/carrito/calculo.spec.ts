import { calcularCarrito, carritoPublico, ProductoParaCarrito } from './calculo';

const producto = (id: string, extra: Partial<ProductoParaCarrito> = {}): ProductoParaCarrito => ({
  id,
  nombre: `Producto ${id}`,
  opcion: null,
  imagen: null,
  categoriaId: 'hogar',
  categoriaColor: '#fff',
  proveedorId: 'dropea',
  subproveedor: 'a',
  refProveedor: `ref-${id}`,
  pvpCent: 990,
  costeCent: 400,
  pesoGramos: 300,
  stock: 50,
  activo: true,
  plazoMinDias: 1,
  plazoMaxDias: 3,
  ...extra,
});

const regla = { envioCent: 399, envioGratisDesdeCent: 2900 };
const mapa = (...ps: ProductoParaCarrito[]) => new Map(ps.map((p) => [p.id, p]));

describe('calcularCarrito', () => {
  it('cobra envío por debajo del mínimo y dice cuánto falta', () => {
    const r = calcularCarrito([{ productoId: 'a', cantidad: 2 }], mapa(producto('a')), regla);
    expect(r.subtotalCent).toBe(1980);
    expect(r.envioCent).toBe(399);
    expect(r.totalCent).toBe(2379);
    expect(r.faltaParaEnvioGratisCent).toBe(920);
  });

  it('envío gratis desde el mínimo', () => {
    const r = calcularCarrito([{ productoId: 'a', cantidad: 3 }], mapa(producto('a')), regla);
    expect(r.subtotalCent).toBe(2970);
    expect(r.envioCent).toBe(0);
  });

  it('usa el precio de la base de datos, junta líneas repetidas y respeta el stock', () => {
    const r = calcularCarrito(
      [
        { productoId: 'a', cantidad: 2 },
        { productoId: 'a', cantidad: 2 },
      ],
      mapa(producto('a', { stock: 3 })),
      regla,
    );
    expect(r.lineas).toHaveLength(1);
    expect(r.lineas[0].cantidad).toBe(3);
    expect(r.avisos[0]).toMatch(/solo podemos enviarte 3/);
  });

  it('quita lo agotado o desaparecido', () => {
    const r = calcularCarrito(
      [
        { productoId: 'a', cantidad: 1 },
        { productoId: 'b', cantidad: 1 },
      ],
      mapa(producto('a', { stock: 0 })),
      regla,
    );
    expect(r.lineas).toHaveLength(0);
    expect(r.envioCent).toBe(0);
    expect(r.avisos).toHaveLength(2);
  });

  it('cuenta los paquetes y no enseña coste ni proveedor', () => {
    const r = calcularCarrito(
      [
        { productoId: 'a', cantidad: 1 },
        { productoId: 'b', cantidad: 1 },
      ],
      mapa(producto('a'), producto('b', { proveedorId: 'bigbuy', subproveedor: null, plazoMaxDias: 4 })),
      regla,
    );
    const publico = carritoPublico(r);
    expect(publico.paquetes).toBe(2);
    expect(publico.plazo).toEqual({ min: 1, max: 4 });
    expect(JSON.stringify(publico)).not.toMatch(/coste|proveedor|bigbuy|dropea/i);
  });
});
