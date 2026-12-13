// Origen de las visitas y los pedidos: los parámetros UTM de la URL por la que
// entró el cliente (utm_source, utm_medium, utm_campaign, utm_content).
//
// Sirve para saber cuántos pedidos llegan del enlace de la bio de Instagram o
// TikTok (/redes) y, más adelante, de los anuncios de pago. Solo el origen:
// nada que identifique a la persona.
//
// Funciones puras, sin base de datos.

export interface Utm {
  utmSource: string;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmContent: string | null;
}

export const MAX_UTM = 100;

/** Nombre con el que se enseñan los pedidos sin UTM en el panel. */
export const SIN_ORIGEN = '(directo)';

/**
 * Un valor UTM limpio: en minúsculas, sin espacios a los lados, los espacios
 * de dentro como "_" y solo letras, números, ".", "_" y "-" (también letras
 * con tilde). Vacío o que no es texto: null. Como mucho 100 caracteres.
 */
export function limpiarValorUtm(valor: unknown): string | null {
  if (typeof valor !== 'string') return null;
  const limpio = valor
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9._\-áéíóúüñç]/g, '')
    .slice(0, MAX_UTM);
  return limpio || null;
}

/**
 * Los cuatro UTM limpios. Sin utm_source no hay origen (null): un utm_medium
 * suelto no dice de dónde viene nadie.
 */
export function normalizarUtm(o: { utmSource?: unknown; utmMedium?: unknown; utmCampaign?: unknown; utmContent?: unknown } | null | undefined): Utm | null {
  if (!o) return null;
  const utmSource = limpiarValorUtm(o.utmSource);
  if (!utmSource) return null;
  return {
    utmSource,
    utmMedium: limpiarValorUtm(o.utmMedium),
    utmCampaign: limpiarValorUtm(o.utmCampaign),
    utmContent: limpiarValorUtm(o.utmContent),
  };
}

/** Lo que se guarda en el pedido: los cuatro campos, null si no hay origen. */
export function utmParaPedido(o: Parameters<typeof normalizarUtm>[0]): { utmSource: string | null; utmMedium: string | null; utmCampaign: string | null; utmContent: string | null } {
  const u = normalizarUtm(o);
  return u ?? { utmSource: null, utmMedium: null, utmCampaign: null, utmContent: null };
}

/** La ruta de una visita, sin query ni fragmento, de una página de la web. null si no vale. */
export function rutaDeVisita(ruta: unknown): string | null {
  if (typeof ruta !== 'string') return null;
  const sola = ruta.split(/[?#]/)[0].trim();
  if (!sola.startsWith('/') || sola.startsWith('//') || sola.startsWith('/api')) return null;
  return sola.slice(0, 200);
}

// ---------- Panel: pedidos por origen ----------

export interface CuentaVisitas {
  utmSource: string;
  utmMedium: string | null;
  visitas: number;
}

export interface CuentaPedidos {
  utmSource: string | null;
  utmMedium: string | null;
  pedidos: number;
  importeCent: number;
}

export interface FilaOrigen {
  origen: string; // utm_source o "(directo)"
  medio: string | null;
  visitas: number;
  pedidos: number;
  importeCent: number;
  // Pedidos / visitas (null sin visitas apuntadas, como los directos)
  conversion: number | null;
}

/**
 * Junta visitas y pedidos por (origen, medio). Ordenado por pedidos, luego
 * por visitas; los directos, al final.
 */
export function filasPorOrigen(visitas: CuentaVisitas[], pedidos: CuentaPedidos[]): FilaOrigen[] {
  const clave = (s: string | null, m: string | null) => `${s ?? ''}\u0000${m ?? ''}`;
  const filas = new Map<string, FilaOrigen>();
  const fila = (s: string | null, m: string | null) => {
    const k = clave(s, m);
    let f = filas.get(k);
    if (!f) {
      f = { origen: s ?? SIN_ORIGEN, medio: s ? m : null, visitas: 0, pedidos: 0, importeCent: 0, conversion: null };
      filas.set(k, f);
    }
    return f;
  };
  for (const v of visitas) fila(v.utmSource, v.utmMedium).visitas += v.visitas;
  for (const p of pedidos) {
    const f = fila(p.utmSource, p.utmSource ? p.utmMedium : null);
    f.pedidos += p.pedidos;
    f.importeCent += p.importeCent;
  }
  for (const f of filas.values()) f.conversion = f.visitas > 0 ? Math.round((f.pedidos / f.visitas) * 1000) / 1000 : null;
  return [...filas.values()].sort(
    (a, b) => Number(a.origen === SIN_ORIGEN) - Number(b.origen === SIN_ORIGEN) || b.pedidos - a.pedidos || b.visitas - a.visitas || a.origen.localeCompare(b.origen),
  );
}

/** Estados que cuentan como pedido de verdad (ni sin pagar ni cancelados). */
export const ESTADOS_SIN_CONTAR = ['pendiente_pago', 'cancelado'];
