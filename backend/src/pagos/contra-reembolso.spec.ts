import { esPagoDePrueba } from './pagos.service';
import { calcularCarrito, ContextoCarrito, ProductoParaCarrito } from '../carrito/calculo';
import { textoPagoAlRecibir, correoPedidoConfirmado } from '../notificaciones/plantillas';
import { costeEnvioBigBuy, costeEnvioDropea, pesoTotal } from '../proveedores/envios';
import { cobrosPorPaquete, esTotalBajoCoste, evaluarReembolso, lineasParaCobrar, repartir, tarjetaDisponible } from './contra-reembolso';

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
  pvpCent: 1390,
  costeCent: 700,
  pesoGramos: 300,
  stock: 50,
  activo: true,
  plazoMinDias: 1,
  plazoMaxDias: 3,
  ...extra,
});
const ctx: ContextoCarrito = {
  envios: new Map([
    ['dropea', { nombre: 'Dropea', envioCent: 599, envioGratisDesdeCent: 2900 }],
    ['bigbuy', { nombre: 'BigBuy', envioCent: 599, envioGratisDesdeCent: 4900 }],
  ]),
  ivaDeducible: false,
  costeEnvioPaquete: (proveedorId, lineas) => (proveedorId === 'bigbuy' ? costeEnvioBigBuy : costeEnvioDropea)(pesoTotal(lineas)),
};
const carrito = (lineas: { id: string; cantidad: number }[], ...ps: ProductoParaCarrito[]) =>
  calcularCarrito(
    lineas.map((l) => ({ productoId: l.id, cantidad: l.cantidad })),
    new Map(ps.map((p) => [p.id, p])),
    ctx,
  );
const reglas = { activo: true, recargoCent: 0, maxCent: 15000, ivaDeducible: false };

describe('contra reembolso', () => {
  it('reparte importes sin perder céntimos', () => {
    expect(repartir(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(repartir(599, [1390, 2490]).reduce((a, b) => a + b)).toBe(599);
    expect(repartir(5, [0, 0])).toEqual([3, 2]);
  });

  it('disponible para un carrito normal, con el recargo como línea aparte', () => {
    const r = carrito([{ id: 'a', cantidad: 1 }], producto('a'));
    const e = evaluarReembolso(r, { ...reglas, recargoCent: 150 });
    expect(e.disponible).toBe(true);
    expect(e.recargoCent).toBe(150);
    expect(e.totalCent).toBe(r.totalCent + 150);
    expect(e.cobros.reduce((a, b) => a + b)).toBe(e.totalCent);
  });

  it('se puede desactivar', () => {
    const r = carrito([{ id: 'a', cantidad: 1 }], producto('a'));
    expect(evaluarReembolso(r, { ...reglas, activo: false })).toMatchObject({ disponible: false });
  });

  it('respeta el importe máximo', () => {
    const r = carrito([{ id: 'a', cantidad: 10 }], producto('a', { pvpCent: 1990, costeCent: 1000 }));
    const e = evaluarReembolso(r, { ...reglas, maxCent: 15000 });
    expect(e.disponible).toBe(false);
    expect(e.motivo).toMatch(/hasta 150,00/);
  });

  it('respeta el pedido mínimo (total con envío) y dice cuánto falta', () => {
    // 13,90 € + 5,99 € de envío = 19,89 € < 24,90 €
    const r = carrito([{ id: 'a', cantidad: 1 }], producto('a'));
    const e = evaluarReembolso(r, { ...reglas, minCent: 2490 });
    expect(e.disponible).toBe(false);
    expect(e.motivo).toMatch(/^Puedes pagar al recibir en pedidos desde 24,90\s€\. Te faltan \d+,\d{2}\s€\.$/);
    expect(e.motivo).not.toMatch(/dropea|bigbuy|proveedor/i);
    // Dos unidades: 27,80 € + envío, ya llega
    const r2 = carrito([{ id: 'a', cantidad: 2 }], producto('a'));
    expect(evaluarReembolso(r2, { ...reglas, minCent: 2490 }).disponible).toBe(true);
    // 0 = sin mínimo
    expect(evaluarReembolso(r, { ...reglas, minCent: 0 }).disponible).toBe(true);
    // Justo en el mínimo, sí
    expect(evaluarReembolso(r, { ...reglas, minCent: r.totalCent }).disponible).toBe(true);
  });

  it('no se ofrece con productos que no lo admiten, y lo explica sin nombrar al proveedor', () => {
    const r = carrito(
      [
        { id: 'a', cantidad: 1 },
        { id: 'b', cantidad: 1 },
      ],
      producto('a'),
      producto('b', { proveedorId: 'bigbuy', nombre: 'Taladro' }),
    );
    const e = evaluarReembolso(r, reglas);
    expect(e.disponible).toBe(false);
    expect(e.motivo).toContain('«Taladro» no se puede pagar al recibir');
    expect(e.motivo).not.toMatch(/bigbuy|dropea|proveedor/i);
  });

  it('valida antes lo que rechazaría el proveedor (ORDER_TOTAL_BELOW_COST)', () => {
    // El cálculo del carrito ya sube el envío de cada paquete para no perder
    // dinero; aun así, si un paquete no cubriera su coste (p. ej. un envío
    // gratis mal configurado), el pago al recibir no se ofrece.
    const bueno = carrito([{ id: 'a', cantidad: 1 }], producto('a', { pvpCent: 990, costeCent: 700 }));
    const r = {
      ...bueno,
      envios: bueno.envios.map((e) => ({ ...e, envioCent: 0 })),
      envioCent: 0,
      totalCent: bueno.subtotalCent,
    };
    const e = evaluarReembolso(r, reglas);
    expect(e.disponible).toBe(false);
    expect(e.motivo).toMatch(/importe mínimo/);
    expect(esTotalBajoCoste('Error 400 en /dropshipper/orders: {"code":"ORDER_TOTAL_BELOW_COST"}')).toBe(true);
  });

  it('cada paquete cobra sus productos y su parte del envío y del recargo', () => {
    const r = carrito(
      [
        { id: 'a', cantidad: 1 },
        { id: 'b', cantidad: 2 },
      ],
      producto('a', { subproveedor: 'x' }),
      producto('b', { subproveedor: 'y', pvpCent: 990, costeCent: 400 }),
    );
    expect(r.paquetes).toHaveLength(2);
    const cobros = cobrosPorPaquete(r, 100);
    expect(cobros.reduce((a, b) => a + b)).toBe(r.totalCent + 100);
    expect(cobros[0]).toBeGreaterThan(1390);
    expect(cobros[1]).toBeGreaterThan(1980);
  });

  it('los precios enviados al proveedor suman exactamente lo que cobra el repartidor', () => {
    const lineas = [
      { refProveedor: 'v1', cantidad: 3, precioUnidadCent: 990 },
      { refProveedor: 'v2', cantidad: 2, precioUnidadCent: 1390 },
    ];
    for (const cobro of [5750, 5751, 5752, 6333, 7000]) {
      const r = lineasParaCobrar(lineas, cobro);
      expect(r.faltaCent).toBe(0);
      expect(r.lineas.reduce((s, l) => s + l.precioUnidadCent * l.cantidad, 0)).toBe(cobro);
      expect(r.lineas.every((l) => l.cantidad > 0)).toBe(true);
    }
    // Con una línea de 1 unidad, el resto va ahí sin partir líneas
    const una = lineasParaCobrar([{ refProveedor: 'v1', cantidad: 3, precioUnidadCent: 990 }, { refProveedor: 'v2', cantidad: 1, precioUnidadCent: 500 }], 4071);
    expect(una.lineas).toHaveLength(2);
    expect(una.lineas.reduce((s, l) => s + l.precioUnidadCent * l.cantidad, 0)).toBe(4071);
    expect(() => lineasParaCobrar(lineas, 100)).toThrow();
  });

  it('el pago simulado nunca está en producción', () => {
    expect(tarjetaDisponible({ NODE_ENV: 'production' })).toBe(false);
    expect(tarjetaDisponible({ NODE_ENV: 'production', STRIPE_SECRET_KEY: 'sk_x' })).toBe(true);
    expect(tarjetaDisponible({ NODE_ENV: 'development' })).toBe(true);
  });

  it('correo: «Pagarás X € al repartidor»', () => {
    expect(textoPagoAlRecibir({ totalCent: 1989, porPaquete: [1989] })).toMatch(/^Pagarás 19,89\s€ al repartidor cuando recibas tu pedido\.$/);
    expect(textoPagoAlRecibir({ totalCent: 3000, porPaquete: [1000, 2000] })).toMatch(/en total: 10,00\s€ con el primer paquete y 20,00\s€ con el segundo paquete\./);
    const c = correoPedidoConfirmado({
      numero: 'MC-000009',
      nombre: 'Ana',
      lineas: [{ nombre: 'Lámpara', opcion: null, cantidad: 1, totalCent: 1390 }],
      envios: [{ envioCent: 599 }],
      recargoPagoCent: 100,
      totalCent: 2089,
      paquetes: 1,
      pagoAlRecibir: { totalCent: 2089, porPaquete: [2089] },
      urlPedido: 'https://marketchollo.com/pedido/MC-000001?t=x',
      fecha: new Date('2026-12-11T10:00:00Z'),
      metodoPago: 'contra_reembolso',
      direccion: { nombre: 'Ana', apellidos: 'P', direccion: 'Calle 1', codigoPostal: '28013', ciudad: 'Madrid', provincia: 'Madrid' },
    });
    expect(c.html).toMatch(/Pagarás 20,89\s€ al repartidor/);
    expect(c.html).toContain('Pago al recibir');
    expect(c.html).not.toContain('recibido el pago');
  });
});


describe('pagos de prueba de Stripe', () => {
  it('livemode=false o clave sk_test_ → prueba (no se manda a proveedores)', () => {
    expect(esPagoDePrueba({ livemode: false }, {})).toBe(true);
    expect(esPagoDePrueba({ livemode: true, data: { object: { livemode: false } } }, {})).toBe(true);
    expect(esPagoDePrueba({ livemode: true }, { STRIPE_SECRET_KEY: 'sk_test_123' })).toBe(true);
    expect(esPagoDePrueba({ livemode: true, data: { object: { livemode: true } } }, { STRIPE_SECRET_KEY: 'sk_live_123' })).toBe(false);
  });
});
