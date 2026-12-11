// Qué correo toca mandar de un paquete (sub-pedido), según cómo está AHORA y
// lo que ya se mandó. Sin mirar la transición: así un aviso perdido (cron y
// webhook se cruzan, el paquete salta de 'confirmado' a 'entregado', el
// número de seguimiento llega tarde...) se manda en la siguiente pasada, y
// las columnas aviso*En impiden repetirlo.

export interface EstadoAvisoPaquete {
  estado: string;
  seguimiento: string | null;
  avisoEnviadoEn: Date | null;
  avisoSeguimientoEn: Date | null;
}

/**
 *  - 'enviado': "Tu pedido va de camino" (lleva el número si ya lo hay).
 *  - 'seguimiento': "Ya tienes el seguimiento" (el primero salió sin número).
 *  - null: nada.
 */
export type AvisoPaquete = 'enviado' | 'seguimiento' | null;

const SIN_AVISO = new Set(['pendiente', 'error', 'cancelado']);

export function avisoPendiente(s: EstadoAvisoPaquete): AvisoPaquete {
  if (SIN_AVISO.has(s.estado)) return null;
  const conNumero = Boolean(s.seguimiento?.trim());
  if (!s.avisoEnviadoEn) {
    // En camino, entregado sin haberlo visto en camino, o con número de
    // seguimiento aunque el proveedor aún no diga "en tránsito".
    return s.estado === 'en_transito' || s.estado === 'entregado' || conNumero ? 'enviado' : null;
  }
  return !s.avisoSeguimientoEn && conNumero ? 'seguimiento' : null;
}
