// Página «enlace en la bio» (/redes): en Instagram y TikTok los enlaces del
// texto de un post no se pueden pinchar; el de la bio, sí. Esta página enseña
// los productos de los últimos posts y lleva a su ficha.
//
// Todos sus enlaces llevan utm_source (instagram / tiktok, según ?from= o de
// dónde viene la visita) y utm_medium=bio, para ver en /admin → Rendimiento
// cuántos pedidos traen las redes.
//
// Funciones puras (sin base de datos).

export type RedSocial = 'instagram' | 'tiktok';

/** utm_source cuando no se sabe de qué red viene (enlace copiado, otra app...). */
export const ORIGEN_DESCONOCIDO = 'redes';
export const MEDIO_BIO = 'bio';
// Productos que enseña la página como mucho
export const MAX_REDES = 30;

const ALIAS: Record<string, RedSocial> = {
  instagram: 'instagram',
  ig: 'instagram',
  insta: 'instagram',
  tiktok: 'tiktok',
  tt: 'tiktok',
  tik_tok: 'tiktok',
  'tik-tok': 'tiktok',
};

/**
 * De qué red viene la visita:
 *  1. `?from=` del enlace de la bio (instagram, ig, tiktok, tt...): manda siempre.
 *  2. El referer de la página (l.instagram.com, www.tiktok.com...).
 *  3. El navegador de dentro de la app (Instagram y TikTok se anuncian en el user-agent).
 * Si nada lo dice: 'redes'.
 */
export function redDeOrigen(d: { from?: string | null; referer?: string | null; userAgent?: string | null }): RedSocial | typeof ORIGEN_DESCONOCIDO {
  const from = d.from?.trim().toLowerCase();
  if (from && ALIAS[from]) return ALIAS[from];
  const host = hostDe(d.referer);
  if (host) {
    if (host === 'instagram.com' || host.endsWith('.instagram.com')) return 'instagram';
    if (host === 'tiktok.com' || host.endsWith('.tiktok.com')) return 'tiktok';
  }
  const ua = d.userAgent ?? '';
  if (/\bInstagram\b/.test(ua)) return 'instagram';
  if (/musical_ly|BytedanceWebview|\bTikTok\b|trill_/i.test(ua)) return 'tiktok';
  return ORIGEN_DESCONOCIDO;
}

function hostDe(url?: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

export interface UtmEnlace {
  source: string;
  medium: string;
  campaign?: string | null;
  content?: string | null;
}

/** "/producto/x" + UTM → "/producto/x?utm_source=instagram&utm_medium=bio&utm_content=x". */
export function enlaceConUtm(ruta: string, u: UtmEnlace): string {
  const p = new URLSearchParams();
  p.set('utm_source', u.source);
  p.set('utm_medium', u.medium);
  if (u.campaign) p.set('utm_campaign', u.campaign);
  if (u.content) p.set('utm_content', u.content);
  return `${ruta}?${p.toString()}`;
}

/**
 * Lo que se escribe en el panel para añadir un producto: el slug, el UUID o
 * el enlace entero de la ficha (https://marketchollo.com/producto/slug?utm=...).
 * Devuelve el slug o UUID, o null si no parece ninguno.
 */
export function slugDeEntrada(texto: string): string | null {
  let t = (texto ?? '').trim();
  if (!t) return null;
  const m = t.match(/\/producto\/([^/?#\s]+)/i);
  if (m) t = m[1];
  else if (/[/?#\s]/.test(t)) return null;
  try {
    t = decodeURIComponent(t);
  } catch {
    return null;
  }
  return t.length > 0 && t.length <= 200 ? t : null;
}

/**
 * La lista nueva tras añadir un producto: arriba (el post de hoy, por
 * defecto) o al final. Si ya estaba, se mueve. Llena (MAX_REDES): añadido
 * arriba, se cae el último (el post más antiguo); añadido al final, null
 * (hay que quitar uno antes).
 */
export function listaTrasAnadir(lista: string[], id: string, posicion: 'principio' | 'final' = 'principio'): { lista: string[]; caidos: string[] } | null {
  const sin = lista.filter((x) => x !== id);
  if (posicion === 'final') return sin.length >= MAX_REDES ? null : { lista: [...sin, id], caidos: [] };
  const nueva = [id, ...sin];
  return { lista: nueva.slice(0, MAX_REDES), caidos: nueva.slice(MAX_REDES) };
}
