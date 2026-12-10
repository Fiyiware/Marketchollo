// Imágenes de Dropea: la API las da como
//   https://es.public-api.dropea.com/api/media/file/product/{product_id}/{media_id}
// y piden el token. No podemos enseñar esa URL al cliente (no tiene el token
// y el token no puede salir del servidor), así que la tienda usa la nuestra:
//   /api/imagenes/dropea/product/{product_id}/{media_id}
// y el servidor la sirve desde el bucket (o la pide a Dropea la primera vez).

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

/** Lo que guardamos en el producto y ve la tienda. */
export function urlPublicaDropea(ruta: string): string {
  return `${PREFIJO_PUBLICO}dropea/${ruta}`;
}

/** Clave del bucket a partir de la URL pública ('dropea/product/1/2'), o null si no es nuestra. */
export function claveDeUrlPublica(url: string): string | null {
  return url.startsWith(PREFIJO_PUBLICO) ? url.slice(PREFIJO_PUBLICO.length) : null;
}

/**
 * Lista de imágenes para guardar en el producto: las de Dropea pasan a
 * nuestra URL; las públicas de otros sitios (https) se quedan como están.
 */
export function imagenesParaTienda(urls: string[]): string[] {
  const salida = urls.map((u) => {
    const r = rutaMediaDropea(u);
    if (r) return urlPublicaDropea(r);
    return /^https?:\/\//i.test(u) && !/\/api\/media\//.test(u) ? u : null;
  });
  return [...new Set(salida.filter((u): u is string => !!u))];
}
