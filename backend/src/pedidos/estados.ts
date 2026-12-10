// Estado del pedido que ve el cliente, a partir del de sus sub-pedidos.
//
// El cliente ve UN pedido. Si un paquete ya está en camino y otro no, el
// pedido está "enviado" (parcialmente; el detalle lo dice paquete a paquete).

export type EstadoPedido =
  | 'pendiente_pago'
  | 'pagado'
  | 'en_preparacion'
  | 'enviado'
  | 'entregado'
  | 'cancelado'
  | 'incidencia';

export type EstadoSubPedido =
  | 'pendiente'
  | 'enviado_a_proveedor'
  | 'confirmado'
  | 'en_transito'
  | 'entregado'
  | 'cancelado'
  | 'error';

export function estadoDelPedido(actual: EstadoPedido, subs: EstadoSubPedido[]): EstadoPedido {
  if (actual === 'pendiente_pago' || actual === 'cancelado') return actual;
  if (!subs.length) return actual;
  const vivos = subs.filter((s) => s !== 'cancelado');
  if (!vivos.length) return 'cancelado';
  // Un error en un paquete no se le enseña como error al cliente mientras lo
  // reintentamos: para él sigue "en preparación". El panel sí lo marca.
  if (vivos.every((s) => s === 'entregado')) return 'entregado';
  if (vivos.some((s) => s === 'en_transito' || s === 'entregado')) return 'enviado';
  if (vivos.some((s) => s !== 'pendiente')) return 'en_preparacion';
  return 'pagado';
}

export const TEXTO_ESTADO: Record<EstadoPedido, string> = {
  pendiente_pago: 'Pendiente de pago',
  pagado: 'Pagado',
  en_preparacion: 'En preparación',
  enviado: 'Enviado',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
  incidencia: 'Con incidencia',
};
