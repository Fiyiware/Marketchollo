// «Ver todos los que combinan con este paquete» (carrito/combinan.ts)
import { costeEnvioDropea, pesoTotal } from '../proveedores/envios';
import { ContextoCarrito, ProductoParaCarrito, REGLAS_GRATIS_POR_DEFECTO } from './calculo';
import { productosQueCombinan } from './combinan';

const producto = (id: string, extra: Partial<ProductoParaCarrito> = {}): ProductoParaCarrito => ({
  id,
  nombre: `Producto ${id}`,
  opcion: null,
  imagen: null,
  categoriaId: 'hogar',
  categoriaColor: '#fff',
  proveedorId: 'dropea',
  subproveedor: '36',
  refProveedor: `ref-${id}`,
  pvpCent: 1990,
  costeCent: 900,
  pesoGramos: 300,
  ivaProveedorPct: null,
  stock: 50,
  activo: true,
  plazoMinDias: 1,
  plazoMaxDias: 3,
  ...extra,
});

const ctx: ContextoCarrito = {
  envios: new Map([
    ['dropea', { nombre: 'Dropea', envioCent: 599, envioGratisDesdeCent: 5900 }],
    ['bigbuy', { nombre: 'BigBuy', envioCent: 599, envioGratisDesdeCent: 5900 }],
  ]),
  ivaDeducible: false,
  reglasGratis: REGLAS_GRATIS_POR_DEFECTO,
  costeEnvioPaquete: (_p, lineas) => costeEnvioDropea(pesoTotal(lineas)),
};

const mapa = (...ps: ProductoParaCarrito[]) => new Map(ps.map((p) => [p.id, p]));
const ids = (r: ReturnType<typeof productosQueCombinan>) => r!.combinan.map((c) => c.productoId);

// En el carrito: 39,80 € del proveedor interno 36 (faltan ~19,20 € para 59 €)
const a = producto('a');
const b = producto('b');
const enCarrito = mapa(a, b);
const lineas = [
  { productoId: 'a', cantidad: 1 },
  { productoId: 'b', cantidad: 1 },
];

describe('productos que combinan con un paquete', () => {
  it('null si el ancla no está en el carrito', () => {
    expect(productosQueCombinan(lineas, enCarrito, ctx, 'zz', [producto('c')])).toBeNull();
  });

  it('solo los del mismo proveedor interno y sin los que ya están en el carrito', () => {
    const r = productosQueCombinan(lineas, enCarrito, ctx, 'a', [
      producto('c'),
      producto('otro-owner', { subproveedor: '38' }),
      producto('otro-proveedor', { proveedorId: 'bigbuy', subproveedor: null }),
      { ...b },
      producto('agotado', { stock: 0 }),
      producto('inactivo', { activo: false }),
    ]);
    expect(ids(r)).toEqual(['c']);
  });

  it('nunca pasa de 5 kg en total', () => {
    const r = productosQueCombinan(lineas, enCarrito, ctx, 'a', [
      producto('ligero', { pesoGramos: 4400 }),
      producto('pesado', { pesoGramos: 4401 }),
    ]);
    expect(ids(r)).toEqual(['ligero']);
  });

  it('descarta los que impedirían el envío gratis (por debajo del PVP mínimo)', () => {
    const r = productosQueCombinan(lineas, enCarrito, ctx, 'a', [producto('barato', { pvpCent: 590, costeCent: 200 }), producto('c')]);
    expect(ids(r)).toEqual(['c']);
  });

  it('descarta los que no dejan margen para regalar el envío', () => {
    const r = productosQueCombinan(lineas, enCarrito, ctx, 'a', [
      producto('sin-margen', { pvpCent: 9990, costeCent: 9500 }),
      producto('c'),
    ]);
    expect(ids(r)).toEqual(['c']);
  });

  it('primero los que completan lo que falta (el más barato que llega), luego los que se quedan más cerca', () => {
    const r = productosQueCombinan(lineas, enCarrito, ctx, 'a', [
      producto('poco', { pvpCent: 990, costeCent: 400 }),
      producto('llega-caro', { pvpCent: 4990, costeCent: 2200 }),
      producto('casi', { pvpCent: 1590, costeCent: 700 }),
      producto('llega-justo', { pvpCent: 1990, costeCent: 900 }),
    ]);
    expect(ids(r)).toEqual(['llega-justo', 'llega-caro', 'casi', 'poco']);
    const [justo, caro, casi, poco] = r!.combinan;
    expect(justo.consigueEnvioGratis).toBe(true);
    expect(caro.consigueEnvioGratis).toBe(true);
    expect(justo.faltaDespuesCent).toBe(0);
    expect(casi.consigueEnvioGratis).toBe(false);
    expect(casi.faltaDespuesCent).toBeGreaterThan(0);
    expect(poco.faltaDespuesCent).toBeGreaterThan(casi.faltaDespuesCent);
  });

  it('lo que falta después sale del mismo cálculo que el carrito (no de restar el precio)', () => {
    const r = productosQueCombinan(lineas, enCarrito, ctx, 'a', [producto('casi', { pvpCent: 1590, costeCent: 700 })]);
    const antes = r!.resumen.envios[r!.paquete];
    expect(antes.faltaParaEnvioGratisCent).toBeGreaterThan(0);
    expect(r!.combinan[0].faltaDespuesCent).toBeLessThan(antes.faltaParaEnvioGratisCent);
  });

  it('con varios paquetes, solo los del paquete del ancla; los demás no cambian', () => {
    const x = producto('x', { proveedorId: 'bigbuy', subproveedor: null });
    const r = productosQueCombinan([...lineas, { productoId: 'x', cantidad: 1 }], mapa(a, b, x), ctx, 'x', [
      producto('c'),
      producto('y', { proveedorId: 'bigbuy', subproveedor: null }),
    ]);
    expect(r!.paquete).toBe(1);
    expect(ids(r)).toEqual(['y']);
  });

  it('si el paquete ya es gratis, enseña los que lo mantienen gratis', () => {
    const caro = producto('caro', { pvpCent: 6990, costeCent: 3000 });
    const r = productosQueCombinan([{ productoId: 'caro', cantidad: 1 }], mapa(caro), ctx, 'caro', [producto('c')]);
    expect(r!.resumen.envios[0].gratis).toBe(true);
    expect(r!.combinan).toEqual([{ productoId: 'c', faltaDespuesCent: 0, consigueEnvioGratis: true }]);
  });

  it('sin hueco si añadirlo abriría otro paquete (máximo de productos distintos)', () => {
    const diez = Array.from({ length: 10 }, (_, i) => producto(`p${i}`, { pvpCent: 990, costeCent: 400, pesoGramos: 100 }));
    const r = productosQueCombinan(
      diez.map((p) => ({ productoId: p.id, cantidad: 1 })),
      mapa(...diez),
      ctx,
      'p0',
      [producto('c')],
    );
    expect(r!.combinan).toEqual([]);
    expect(r!.motivo).toBeTruthy();
  });

  it('un paquete de más de 5 kg no tiene ninguno y dice por qué', () => {
    const pesado = producto('pesado', { pesoGramos: 6000, pvpCent: 4990, costeCent: 2000 });
    const r = productosQueCombinan([{ productoId: 'pesado', cantidad: 1 }], mapa(pesado), ctx, 'pesado', [producto('c')]);
    expect(r!.combinan).toEqual([]);
    expect(r!.motivo).toContain('5 kg');
  });
});
