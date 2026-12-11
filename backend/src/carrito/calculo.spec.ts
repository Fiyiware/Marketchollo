import { beneficioPedido } from '../pedidos/margen';
import { costeEnvioBigBuy, costeEnvioDropea, pesoTotal } from '../proveedores/envios';
import { ajusteParaMargen, beneficioCarrito, calcularCarrito, carritoPublico, ContextoCarrito, ProductoParaCarrito } from './calculo';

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

// Mínimo de 29 € para Dropea (el de antes del 11/12/2026): estos tests miran
// el mecanismo. Las reglas nuevas (49 €, peso, 2 € / 15 %) en envios-escenarios.spec.ts
const ctx = (ivaDeducible = false): ContextoCarrito => ({
  envios: new Map([
    ['dropea', { nombre: 'Dropea', envioCent: 599, envioGratisDesdeCent: 2900 }],
    ['bigbuy', { nombre: 'BigBuy', envioCent: 599, envioGratisDesdeCent: 4900 }],
  ]),
  ivaDeducible,
  costeEnvioPaquete: (proveedorId, lineas) =>
    (proveedorId === 'bigbuy' ? costeEnvioBigBuy : costeEnvioDropea)(pesoTotal(lineas)),
});
// Lo mínimo que se cobra de envío: lo que nos cuesta, con IVA (sin ser autónomo) y Stripe
const minimoEnvio = (coste: number) => Math.ceil((coste * 1.21) / 0.985);
const mapa = (...ps: ProductoParaCarrito[]) => new Map(ps.map((p) => [p.id, p]));

describe('calcularCarrito', () => {
  it('cobra el envío del proveedor por debajo de su mínimo y dice cuánto falta', () => {
    const r = calcularCarrito([{ productoId: 'a', cantidad: 2 }], mapa(producto('a')), ctx());
    expect(r.subtotalCent).toBe(1980);
    // La tarifa es 5,99 €, pero el paquete nos cuesta más: se cobra lo que cuesta
    const envio = Math.max(599, minimoEnvio(costeEnvioDropea(600)));
    expect(r.envioCent).toBe(envio);
    expect(r.totalCent).toBe(1980 + envio);
    expect(r.envios[0]).toMatchObject({ nombre: 'Dropea', faltaParaEnvioGratisCent: 920, ajusteMargenCent: 0 });
  });

  it('6 unidades: total = 6 × precio, envío gratis y el paquete pesa las 6', () => {
    const r = calcularCarrito([{ productoId: 'a', cantidad: 6 }], mapa(producto('a')), ctx());
    expect(r.lineas[0]).toMatchObject({ cantidad: 6, precioUnidadCent: 990, totalCent: 5940 });
    expect(r.subtotalCent).toBe(5940);
    expect(r.envioCent).toBe(0);
    expect(r.totalCent).toBe(5940);
    expect(r.paquetes[0].costeEnvioEstimadoCent).toBe(costeEnvioDropea(6 * 300));
    expect(beneficioCarrito(r, false)).toBeGreaterThan(0);
  });

  it('envío gratis desde el mínimo del proveedor', () => {
    const r = calcularCarrito([{ productoId: 'a', cantidad: 3 }], mapa(producto('a')), ctx());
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
      ctx(),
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
      ctx(),
    );
    expect(r.lineas).toHaveLength(0);
    expect(r.envioCent).toBe(0);
    expect(r.avisos).toHaveLength(2);
  });

  it('el envío gratis de un proveedor no cuenta lo de otro', () => {
    // 25 € de Dropea + 30 € de BigBuy = 55 €, pero ninguno llega a su mínimo
    const r = calcularCarrito(
      [
        { productoId: 'd', cantidad: 1 },
        { productoId: 'b', cantidad: 1 },
      ],
      mapa(
        producto('d', { pvpCent: 2500, costeCent: 1200 }),
        producto('b', { proveedorId: 'bigbuy', subproveedor: null, pvpCent: 3000, costeCent: 1400 }),
      ),
      ctx(),
    );
    const dropea = Math.max(599, minimoEnvio(costeEnvioDropea(300)));
    const bigbuy = Math.max(599, minimoEnvio(costeEnvioBigBuy(300)));
    expect(r.envios.map((e) => [e.nombre, e.envioCent])).toEqual([
      ['Dropea', dropea],
      ['BigBuy', bigbuy],
    ]);
    expect(r.envioCent).toBe(dropea + bigbuy);
  });

  it('enseña el nombre del envío pero no el coste ni las referencias del proveedor', () => {
    const r = calcularCarrito(
      [
        { productoId: 'a', cantidad: 1 },
        { productoId: 'b', cantidad: 1 },
      ],
      mapa(producto('a'), producto('b', { proveedorId: 'bigbuy', subproveedor: null, plazoMaxDias: 4 })),
      ctx(),
    );
    const publico = carritoPublico(r);
    expect(publico.paquetes).toBe(2);
    expect(publico.plazo).toEqual({ min: 1, max: 4 });
    // Regla de marca: el cliente no ve el nombre del proveedor
    expect(publico.envios.map((e) => e.nombre)).toEqual(['Envío (paquete 1)', 'Envío (paquete 2)']);
    expect(JSON.stringify(publico)).not.toMatch(/coste|refProveedor|ref-|ajuste|dropea|bigbuy|proveedor/i);
  });
});

describe('margen nunca negativo', () => {
  // El caso que salió en la primera prueba: con un envío gratis por pedido,
  // pagábamos dos envíos y el cliente ninguno: −0,88 €.
  const auriculares = producto('auriculares', { pvpCent: 690, costeCent: 415, pesoGramos: 200, subproveedor: 'almacen-1' });
  const comedero = producto('comedero', { proveedorId: 'bigbuy', subproveedor: null, pvpCent: 4290, costeCent: 2590, pesoGramos: 2200 });
  const pedido = [
    { productoId: 'auriculares', cantidad: 1 },
    { productoId: 'comedero', cantidad: 1 },
  ];

  it('con la regla vieja (un envío gratis para todo el pedido) se perdía dinero', () => {
    const subs = [
      { costeProductosCent: 415, costeEnvioEstimadoCent: costeEnvioDropea(200), costeRealCent: null, estado: 'pendiente' },
      { costeProductosCent: 2590, costeEnvioEstimadoCent: costeEnvioBigBuy(2200), costeRealCent: null, estado: 'pendiente' },
    ];
    expect(beneficioPedido(690 + 4290, subs, false).beneficioCent).toBeLessThan(0);
  });

  it('auriculares + comedero: cada proveedor cobra su envío y el beneficio no baja de 0', () => {
    for (const ivaDeducible of [false, true]) {
      const r = calcularCarrito(pedido, mapa(auriculares, comedero), ctx(ivaDeducible));
      const [dropea, bigbuy] = r.envios;
      expect(dropea.nombre).toBe('Dropea');
      expect(bigbuy.nombre).toBe('BigBuy');
      // Ninguno llega a su mínimo de envío gratis
      expect(dropea.envioCent).toBeGreaterThanOrEqual(599);
      expect(bigbuy.envioCent).toBeGreaterThanOrEqual(599);
      expect(beneficioCarrito(r, ivaDeducible)).toBeGreaterThanOrEqual(0);
      // Y cada parte por separado tampoco pierde
      for (const e of r.envios) {
        const suyos = r.paquetes.filter((p) => p.proveedorId === e.proveedorId);
        expect(ajusteParaMargen(e.subtotalCent + e.envioCent, suyos, ivaDeducible)).toBe(0);
      }
    }
  });

  it('auriculares solos: el cliente paga al menos lo que nos cuesta el envío', () => {
    const r = calcularCarrito([{ productoId: 'auriculares', cantidad: 1 }], mapa(auriculares), ctx(false));
    expect(r.envios[0].envioCent).toBeGreaterThanOrEqual(minimoEnvio(costeEnvioDropea(200)));
    expect(beneficioCarrito(r, false)).toBeGreaterThanOrEqual(0);
  });

  it('envío gratis alcanzado pero el margen no lo cubre: se cobra el envío', () => {
    // 30 € > 29 €, pero con coste 24 € (29,04 € con IVA) el margen no paga el paquete
    const justo = producto('justo', { pvpCent: 3000, costeCent: 2400 });
    const r = calcularCarrito([{ productoId: 'justo', cantidad: 1 }], mapa(justo), ctx(false));
    expect(r.envios[0].envioCent).toBeGreaterThanOrEqual(minimoEnvio(costeEnvioDropea(300)));
    expect(r.avisos.join(' ')).toContain('no es gratis');
    expect(beneficioCarrito(r, false)).toBeGreaterThanOrEqual(0);
  });

  it('nunca se cobra de envío menos de lo que nos cuesta', () => {
    // El comedero (2,2 kg) nos cuesta más de 5,99 € de envío con IVA
    const r = calcularCarrito([{ productoId: 'comedero', cantidad: 1 }], mapa(comedero), ctx(false));
    const coste = r.paquetes[0].costeEnvioEstimadoCent * 1.21;
    expect(r.envios[0].envioCent).toBeGreaterThanOrEqual(Math.ceil(coste));
  });

  it('envío gratis cuando se llega al mínimo y el margen lo cubre', () => {
    const r = calcularCarrito([{ productoId: 'a', cantidad: 3 }], mapa(producto('a')), ctx(false));
    expect(r.envioCent).toBe(0);
    expect(beneficioCarrito(r, false)).toBeGreaterThanOrEqual(0);
  });
});

describe('envío por paquete (un proveedor de Dropea + fulfillment = un paquete)', () => {
  it('dos paquetes de Dropea: cada uno con su envío y su mínimo para el gratis', () => {
    // 30 € del almacén A (llega al mínimo de 29 €) y 10 € del almacén B (no llega)
    const a = producto('a', { subproveedor: 'owner1', pvpCent: 3000, costeCent: 1500 });
    const b = producto('b', { subproveedor: 'owner2', pvpCent: 1000, costeCent: 500 });
    const r = calcularCarrito(
      [
        { productoId: 'a', cantidad: 1 },
        { productoId: 'b', cantidad: 1 },
      ],
      mapa(a, b),
      ctx(),
    );
    expect(r.paquetes).toHaveLength(2);
    expect(r.envios).toHaveLength(2);
    expect(r.envios[0]).toMatchObject({ paquete: 0, envioCent: 0, faltaParaEnvioGratisCent: 0 });
    expect(r.envios[1].envioCent).toBeGreaterThanOrEqual(599);
    expect(r.envios[1].faltaParaEnvioGratisCent).toBe(1900);
    // Antes se sumaban los 40 € de Dropea y salía gratis todo, pagando dos envíos
    expect(r.envioCent).toBeGreaterThan(0);
    expect(beneficioCarrito(r, false)).toBeGreaterThanOrEqual(0);
  });

  it('cada paquete por separado nunca deja margen negativo', () => {
    const caro = producto('c', { subproveedor: 'owner1', pvpCent: 3000, costeCent: 2300, pesoGramos: 4000 });
    const r = calcularCarrito([{ productoId: 'c', cantidad: 1 }], mapa(caro), ctx());
    const suyo = { ...r.paquetes[0], costeRealCent: null, estado: 'pendiente' };
    expect(beneficioPedido(r.envios[0].subtotalCent + r.envios[0].envioCent, [suyo], false).beneficioCent).toBeGreaterThanOrEqual(0);
  });

  it('el cliente ve en qué paquete va cada línea y productos para añadir al mismo envío', () => {
    const a = producto('a', { subproveedor: 'owner1' });
    const b = producto('b', { subproveedor: 'owner2' });
    const r = calcularCarrito(
      [
        { productoId: 'a', cantidad: 1 },
        { productoId: 'b', cantidad: 1 },
      ],
      mapa(a, b),
      ctx(),
    );
    const publico = carritoPublico(r, undefined, [[{ id: 'x' }], []]);
    expect(publico.lineas.map((l) => l.paquete)).toEqual([0, 1]);
    expect(publico.envios[0].sugerencias).toEqual([{ id: 'x' }]);
    expect(JSON.stringify(publico)).not.toMatch(/owner|dropea|bigbuy|proveedor/i);
  });
});
