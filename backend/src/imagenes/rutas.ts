// Imágenes de Dropea: la API las da como
//   https://es.public-api.dropea.com/api/media/file/product/{product_id}/{media_id}
// y piden el token. En el producto guardamos la ruta interna
//   /api/imagenes/dropea/product/{product_id}/{media_id}
// pero al cliente le llega siempre una URL opaca, /api/img/<token> (token.ts),
// sin el nombre del proveedor. El servidor la sirve desde el bucket (o la
// pide al proveedor la primera vez).

import { createHash } from 'node:crypto';
import { cerrar } from './token';

const HOST_DROPEA = /(^|\.)dropea\.com$/i;
// Cada trozo: letras, números, guion, guion bajo y punto (sin "..").
const TROZO = /^[A-Za-z0-9_-][A-Za-z0-9_.-]{0,99}$/;

export const PREFIJO_PUBLICO = '/api/imagenes/';

/** 'product/123/456' si es una URL de medios de Dropea; si no, null. */
export function rutaMediaDropea(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (!HOST_DROPEA.test(u.hostname)) return null;
  const m = u.pathname.match(/^\/api\/media\/file\/(.+)$/);
  if (!m) return null;
  const trozos = m[1].split('/').filter(Boolean);
  return rutaValida(trozos) ? trozos.join('/') : null;
}

/** Solo rutas de 2 a 4 trozos sin nada raro: así nunca se pide a Dropea algo que no sea una imagen. */
export function rutaValida(trozos: string[]): boolean {
  return trozos.length >= 2 && trozos.length <= 4 && trozos.every((t) => TROZO.test(t) && !t.includes('..'));
}

/** Lo que guardamos en el producto (uso interno: el cliente nunca la ve, ver `imagenParaCliente`). */
export function urlPublicaDropea(ruta: string): string {
  return `${PREFIJO_PUBLICO}dropea/${ruta}`;
}

/**
 * El origen de una imagen guardada en el producto: 'dropea/product/1/2' para
 * las de Dropea, la propia URL https para las de un CDN público (BigBuy...).
 * null si no es una imagen que sepamos servir.
 */
export function origenDeGuardada(url: string): string | null {
  if (url.startsWith(PREFIJO_PUBLICO)) {
    const clave = url.slice(PREFIJO_PUBLICO.length);
    return clave.startsWith('dropea/') && rutaValida(clave.split('/').slice(1)) ? clave : null;
  }
  return /^https:\/\/[^/\s]+\/\S+$/i.test(url) ? url : null;
}

/** Igual que `origenDeGuardada` (nombre anterior). */
export const claveDeUrlPublica = origenDeGuardada;

/** Clave en el bucket: un hash, sin el nombre del proveedor (el cliente la ve en la URL firmada). */
export function claveBucket(origen: string): string {
  return `img/${createHash('sha256').update(origen).digest('hex').slice(0, 40)}`;
}

/**
 * La URL que ve el cliente: /api/img/<token> (grande, para la ficha) o
 * /api/img/<token>?v=m (miniatura de 600 px, para tarjetas y carrito). Ni el
 * proveedor ni su ruta aparecen (regla de marca). null si no es servible.
 */
export function imagenParaCliente(guardada: string | null | undefined, mini = false): string | null {
  if (!guardada) return null;
  const origen = origenDeGuardada(guardada);
  return origen ? `/api/img/${cerrar(origen)}${mini ? '?v=m' : ''}` : null;
}

export function imagenesParaCliente(guardadas: string[], mini = false): string[] {
  return guardadas.map((g) => imagenParaCliente(g, mini)).filter((u): u is string => !!u);
}

/**
 * Lista de imágenes para guardar en el producto: las de Dropea pasan a
 * nuestra ruta interna; las públicas de otros sitios (https) se quedan como
 * están (al cliente le llegan igualmente por /api/img/).
 */
export function imagenesParaTienda(urls: string[]): string[] {
  const salida = urls.map((u) => {
    const r = rutaMediaDropea(u);
    if (r) return urlPublicaDropea(r);
    return /^https:\/\//i.test(u) && !/\/api\/media\//.test(u) ? u : null;
  });
  return [...new Set(salida.filter((u): u is string => !!u))];
}
