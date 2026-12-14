// Métodos de pago. Desde el 14/12/2026 solo tarjeta (Stripe): el pago contra
// reembolso («Paga al recibir») se retiró por decisión de Luiggi.
//
// Los pedidos antiguos pagados al recibir siguen en la base de datos con
// metodoPago 'contra_reembolso' y se muestran como antes (página del pedido,
// /admin), pero ya no se puede crear ninguno nuevo.

export type MetodoPago = 'tarjeta';

/** Pedidos antiguos que se pagaban al repartidor (solo para mostrarlos). */
export const PAGO_AL_RECIBIR_ANTIGUO = 'contra_reembolso';

/** ¿Hay tarjeta? Con Stripe, sí. Sin Stripe, solo el pago simulado en desarrollo (nunca en producción). */
export function tarjetaDisponible(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(env.STRIPE_SECRET_KEY?.trim()) || env.NODE_ENV !== 'production';
}
