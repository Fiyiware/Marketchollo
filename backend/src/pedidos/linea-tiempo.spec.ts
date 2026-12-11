import { lineaDeTiempo } from './linea-tiempo';

const f = (d: string) => new Date(`2026-12-${d}T10:00:00Z`);

describe('línea de tiempo del pedido', () => {
  it('con tarjeta: recibido → pagado → en preparación → enviado → entregado', () => {
    const l = lineaDeTiempo({ estado: 'enviado', metodoPago: 'tarjeta', createdAt: f('01'), pagadoEn: f('01'), subpedidos: [{ avisoEnviadoEn: f('03') }, { avisoEnviadoEn: null }] });
    expect(l.map((p) => p.clave)).toEqual(['recibido', 'pagado', 'en_preparacion', 'enviado', 'entregado']);
    expect(l.map((p) => p.hecho)).toEqual([true, true, true, true, false]);
    expect(l[3].fecha).toEqual(f('03'));
    expect(l[4].fecha).toBeNull();
  });

  it('pago al recibir: sin "Pagado"', () => {
    const l = lineaDeTiempo({ estado: 'en_preparacion', metodoPago: 'contra_reembolso', createdAt: f('01'), pagadoEn: null, subpedidos: [] });
    expect(l.map((p) => p.clave)).toEqual(['recibido', 'en_preparacion', 'enviado', 'entregado']);
    expect(l.map((p) => p.hecho)).toEqual([true, true, false, false]);
  });

  it('entregado lleva su fecha', () => {
    const l = lineaDeTiempo({ estado: 'entregado', metodoPago: 'tarjeta', createdAt: f('01'), pagadoEn: f('01'), avisoEntregadoEn: f('05'), subpedidos: [{ avisoEnviadoEn: f('03') }] });
    expect(l.every((p) => p.hecho)).toBe(true);
    expect(l[4].fecha).toEqual(f('05'));
  });
});
