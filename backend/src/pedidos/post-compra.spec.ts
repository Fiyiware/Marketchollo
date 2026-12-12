// Después de la compra: avisos de envío sin duplicados, correo de entregado y
// pedido por enlace firmado. Con una base de datos en memoria (bd-falsa-spec).
import { NotFoundException } from '@nestjs/common';
import { mencionaProveedor } from '../common/marca';
import { avisoPendiente } from './avisos';
import { bdFalsa } from './bd-falsa-spec';
import { PedidosService } from './pedidos.service';
import { firmarTokenPedido } from './token-pedido';

type Correo = { para: string; asunto: string; html: string };

function montar(opciones: { subs?: Record<string, unknown>[]; pedido?: Record<string, unknown>; estadoProveedor?: jest.Mock; correoFalla?: boolean } = {}) {
  const pedido = {
    id: 'ped-1',
    numero: 18,
    email: 'cliente@ejemplo.test',
    nombre: 'Ana',
    estado: 'en_preparacion',
    metodoPago: 'tarjeta',
    prueba: false,
    tokenVersion: 0,
    avisoEntregadoEn: null,
    pagadoEn: new Date('2026-12-10T10:00:00Z'),
    createdAt: new Date('2026-12-10T09:59:00Z'),
    envios: [],
    subtotalCent: 2000,
    envioCent: 599,
    recargoPagoCent: 0,
    totalCent: 2599,
    direccion: 'Calle Mayor 1',
    codigoPostal: '28013',
    ciudad: 'Madrid',
    provincia: 'Madrid',
    ...opciones.pedido,
  };
  const subs = (opciones.subs ?? [{}]).map((s, i) => ({
    id: `sub-${i + 1}`,
    pedidoId: 'ped-1',
    proveedorId: 'dropea',
    refProveedor: `R${i + 1}`,
    estado: 'confirmado',
    seguimiento: null,
    urlSeguimiento: null,
    costeRealCent: null,
    cobroReembolsoCent: null,
    avisoEnviadoEn: null,
    avisoSeguimientoEn: null,
    lineas: [{ productoId: 'x', nombre: 'Lámpara LED - Dropea', opcion: null, cantidad: 1, precioUnidadCent: 2000 }],
    ...s,
  }));
  const bd = bdFalsa({ pedidos: [pedido], subpedidos: subs });
  const correos: Correo[] = [];
  const correo = {
    enviar: jest.fn(async (para: string, asunto: string, html: string) => {
      if (opciones.correoFalla) return false;
      correos.push({ para, asunto, html });
      return true;
    }),
  };
  const estadoPedido = opciones.estadoProveedor ?? jest.fn();
  const proveedores = { de: () => ({ estadoPedido }) };
  const ajustes = { leer: async () => ({ plazoDevolucionDias: 14 }) };
  const servicio = new PedidosService(bd as never, {} as never, proveedores as never, correo as never, {} as never, ajustes as never);
  return { servicio, correos, subs, pedido, estadoPedido, correo };
}

describe('qué aviso toca (pedidos/avisos.ts)', () => {
  const base = { estado: 'confirmado', seguimiento: null, avisoEnviadoEn: null, avisoSeguimientoEn: null };
  it('reglas', () => {
    expect(avisoPendiente(base)).toBeNull();
    expect(avisoPendiente({ ...base, estado: 'en_transito' })).toBe('enviado');
    expect(avisoPendiente({ ...base, estado: 'entregado' })).toBe('enviado');
    expect(avisoPendiente({ ...base, seguimiento: 'ABC' })).toBe('enviado');
    expect(avisoPendiente({ ...base, estado: 'en_transito', avisoEnviadoEn: new Date() })).toBeNull();
    expect(avisoPendiente({ ...base, estado: 'en_transito', seguimiento: 'ABC', avisoEnviadoEn: new Date() })).toBe('seguimiento');
    expect(avisoPendiente({ ...base, estado: 'en_transito', seguimiento: 'ABC', avisoEnviadoEn: new Date(), avisoSeguimientoEn: new Date() })).toBeNull();
    expect(avisoPendiente({ ...base, estado: 'cancelado', seguimiento: 'ABC' })).toBeNull();
  });
});

describe('correo de envío fiable', () => {
  it('(a) confirmado → en tránsito manda "va de camino" una sola vez', async () => {
    const estado = jest.fn().mockResolvedValue({ estado: 'en_transito', estadoProveedor: 'shipped', seguimiento: 'PK123', urlSeguimiento: 'https://www.correos.es/x?n=PK123' });
    const { servicio, correos, subs } = montar({ estadoProveedor: estado });
    await servicio.actualizarDesdeProveedor(subs[0] as never);
    await servicio.actualizarDesdeProveedor(subs[0] as never);
    expect(correos.map((c) => c.asunto)).toEqual(['Tu pedido MC-000018 va de camino']);
    expect(correos[0].html).toContain('PK123');
    expect(correos[0].html).toContain('Correos');
    expect(correos[0].html).toContain(`/pedido/MC-000018?t=${firmarTokenPedido('ped-1', 0)}`);
    expect(subs[0].avisoEnviadoEn).toBeInstanceOf(Date);
    expect(subs[0].avisoSeguimientoEn).toBeInstanceOf(Date);
  });

  it('(b) el seguimiento llega después: manda "ya tienes el seguimiento" una vez', async () => {
    const estado = jest
      .fn()
      .mockResolvedValueOnce({ estado: 'en_transito', estadoProveedor: 'shipped', seguimiento: null, urlSeguimiento: null })
      .mockResolvedValue({ estado: 'en_transito', estadoProveedor: 'shipped', seguimiento: 'PK9', urlSeguimiento: null });
    const { servicio, correos, subs } = montar({ estadoProveedor: estado });
    await servicio.actualizarDesdeProveedor(subs[0] as never);
    await servicio.actualizarDesdeProveedor(subs[0] as never);
    await servicio.actualizarDesdeProveedor(subs[0] as never);
    expect(correos.map((c) => c.asunto)).toEqual([
      'Tu pedido MC-000018 va de camino',
      'Ya tienes el seguimiento de tu pedido MC-000018',
    ]);
    expect(correos[0].html).toContain('Te mandaremos el número de seguimiento');
    expect(correos[1].html).toContain('PK9');
  });

  it('(c) confirmado → entregado sin pasar por tránsito: aviso de envío y de entregado', async () => {
    const estado = jest.fn().mockResolvedValue({ estado: 'entregado', estadoProveedor: 'delivered', seguimiento: null, urlSeguimiento: null });
    const { servicio, correos, subs, pedido } = montar({ estadoProveedor: estado });
    await servicio.actualizarDesdeProveedor(subs[0] as never);
    await servicio.actualizarDesdeProveedor(subs[0] as never);
    expect(correos.map((c) => c.asunto)).toEqual([
      'Tu pedido MC-000018 va de camino',
      'Tu pedido MC-000018 ha sido entregado',
    ]);
    expect(pedido.estado).toBe('entregado');
    expect(correos[1].html).toContain('14 días');
  });

  it('(d) webhook y cron a la vez no duplican el correo', async () => {
    const estado = jest.fn().mockResolvedValue({ estado: 'en_transito', estadoProveedor: 'shipped', seguimiento: 'PK1', urlSeguimiento: null });
    const { servicio, correos, subs } = montar({ estadoProveedor: estado });
    await Promise.all([
      servicio.actualizarDesdeProveedor({ ...subs[0] } as never),
      servicio.actualizarDesdeProveedor({ ...subs[0] } as never),
      servicio.avisarPaquete('sub-1'),
    ]);
    expect(correos).toHaveLength(1);
  });

  it('varios paquetes: "paquete N de M"', async () => {
    const { servicio, correos } = montar({ subs: [{}, { estado: 'en_transito' }] });
    await servicio.avisarPaquete('sub-2');
    expect(correos[0].html).toContain('El paquete 2 de 2');
  });

  it('si el correo no sale, se libera para reintentarlo', async () => {
    const { servicio, subs } = montar({ subs: [{ estado: 'en_transito', seguimiento: 'X' }], correoFalla: true });
    await servicio.avisarPaquete('sub-1');
    expect(subs[0].avisoEnviadoEn).toBeNull();
    expect(subs[0].avisoSeguimientoEn).toBeNull();
  });

  it('el enlace de un proveedor no sale en el correo', async () => {
    const { servicio, correos } = montar({ subs: [{ estado: 'en_transito', seguimiento: 'X', urlSeguimiento: 'https://track.dropea.com/X' }] });
    await servicio.avisarPaquete('sub-1');
    expect(mencionaProveedor(correos[0].html)).toBe(false);
    expect(correos[0].html).not.toMatch(/dropea|bigbuy/i);
  });

  it('pedidos de prueba no mandan avisos', async () => {
    const { servicio, correos } = montar({ subs: [{ estado: 'en_transito' }], pedido: { prueba: true } });
    await servicio.avisarPaquete('sub-1');
    expect(correos).toHaveLength(0);
  });
});

describe('pedido por enlace firmado (sin sesión)', () => {
  const token = () => firmarTokenPedido('ped-1', 0);

  it('token válido: la vista con línea de tiempo y sin proveedores', async () => {
    const { servicio } = montar({ subs: [{ estado: 'en_transito', seguimiento: 'PK1', urlSeguimiento: 'https://track.dropea.com/PK1' }] });
    const v = await servicio.publico('MC-000018', token());
    expect(v.numero).toBe('MC-000018');
    expect(v.lineaTiempo.map((p) => p.clave)).toEqual(['recibido', 'pagado', 'en_preparacion', 'enviado', 'entregado']);
    expect(v.paquetes[0].urlSeguimiento).toBeNull();
    const json = JSON.stringify(v);
    expect(json).not.toMatch(/dropea|bigbuy/i);
    expect(json).not.toContain('cliente@ejemplo.test');
    expect(json).not.toContain('refProveedor');
  });

  it('token malo, número que no existe o formato raro: el mismo 404', async () => {
    const { servicio } = montar();
    const intentos = [
      servicio.publico('MC-000018', 'x'.repeat(32)),
      servicio.publico('MC-000019', token()),
      servicio.publico('MC-18', token()),
      servicio.publico('MC-000018', undefined),
    ];
    for (const i of intentos) await expect(i).rejects.toEqual(new NotFoundException('No encontramos ese pedido.'));
  });

  it('subir tokenVersion invalida el enlace', async () => {
    const { servicio } = montar({ pedido: { tokenVersion: 1 } });
    await expect(servicio.publico('MC-000018', token())).rejects.toBeInstanceOf(NotFoundException);
  });

  it('sin pagar se ve con el token (quien compra sin cuenta vuelve de Stripe antes del aviso), y sin él no', async () => {
    const { servicio } = montar({ pedido: { estado: 'pendiente_pago' } });
    await expect(servicio.publico('MC-000018', token())).resolves.toMatchObject({ numero: 'MC-000018', estado: 'pendiente_pago' });
    await expect(servicio.publico('MC-000018', 'x'.repeat(32))).rejects.toEqual(new NotFoundException('No encontramos ese pedido.'));
  });

  it('pagar sin cuenta: el id solo sale con el token bueno', async () => {
    const { servicio } = montar();
    await expect(servicio.idConToken('MC-000018', token())).resolves.toBe('ped-1');
    await expect(servicio.idConToken('MC-000018', 'x'.repeat(32))).rejects.toBeInstanceOf(NotFoundException);
    await expect(servicio.idConToken('MC-000019', token())).rejects.toBeInstanceOf(NotFoundException);
  });
});
