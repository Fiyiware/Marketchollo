import { estadoDelPedido } from './estados';

describe('estadoDelPedido', () => {
  it('sin pagar no avanza', () => {
    expect(estadoDelPedido('pendiente_pago', ['confirmado'])).toBe('pendiente_pago');
  });
  it('pagado y aún sin mandar a proveedores', () => {
    expect(estadoDelPedido('pagado', ['pendiente', 'pendiente'])).toBe('pagado');
  });
  it('en preparación en cuanto un proveedor lo tiene (aunque otro falle)', () => {
    expect(estadoDelPedido('pagado', ['confirmado', 'error'])).toBe('en_preparacion');
  });
  it('enviado si algún paquete va de camino', () => {
    expect(estadoDelPedido('en_preparacion', ['en_transito', 'confirmado'])).toBe('enviado');
  });
  it('entregado solo cuando llega todo lo no cancelado', () => {
    expect(estadoDelPedido('enviado', ['entregado', 'en_transito'])).toBe('enviado');
    expect(estadoDelPedido('enviado', ['entregado', 'cancelado'])).toBe('entregado');
  });
  it('todo cancelado', () => {
    expect(estadoDelPedido('pagado', ['cancelado', 'cancelado'])).toBe('cancelado');
  });
});
