// Pedidos simulados para el modo 'ejemplo': no sale nada hacia ningún
// proveedor. Se guardan en memoria del proceso; al reiniciar se olvidan, pero
// su estado ya quedó copiado en la base de datos.
import { randomUUID } from 'crypto';
import { EstadoPedidoProveedor, ResultadoPedidoProveedor } from '../adaptador';

const PEDIDOS = new Map<string, { creado: number }>();

export function crearPedidoSimulado(prefijo: string): ResultadoPedidoProveedor {
  const ref = `${prefijo}-SIM-${randomUUID().slice(0, 8)}`;
  PEDIDOS.set(ref, { creado: Date.now() });
  return { refProveedor: ref, estadoProveedor: 'SIMULADO', confirmado: true };
}

/** El pedido simulado "avanza" con el tiempo, para ver el seguimiento. */
export function estadoSimulado(ref: string): EstadoPedidoProveedor {
  const p = PEDIDOS.get(ref);
  const minutos = p ? (Date.now() - p.creado) / 60_000 : 0;
  if (minutos > 10) {
    return {
      estado: 'en_transito',
      estadoProveedor: 'SIMULADO_EN_REPARTO',
      seguimiento: `SIM${ref.slice(-6).toUpperCase()}`,
      urlSeguimiento: 'https://www.tip-sa.com/',
    };
  }
  return { estado: 'confirmado', estadoProveedor: 'SIMULADO' };
}
