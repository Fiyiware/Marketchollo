// Regla de marca: el cliente nunca ve a nuestros proveedores. Para él todos
// los productos, envíos y paquetes son de Marketchollo. Aquí están las piezas
// que lo garantizan en todo lo que sale hacia el cliente (API pública, app,
// Stripe, correos y seguimiento).

/** Nombres de proveedores y palabras del oficio que no deben llegar al cliente. */
export const PROVEEDORES = /\b(?:dropea(?:\.com)?|big\s?-?buy(?:\.eu|\.com)?|dropship\w*|drop\s?shipping|aliexpress|cj\s?dropshipping|autods)\b/gi;

/** ¿El texto menciona a algún proveedor? */
export function mencionaProveedor(texto: string | null | undefined): boolean {
  if (!texto) return false;
  PROVEEDORES.lastIndex = 0;
  const si = PROVEEDORES.test(texto);
  PROVEEDORES.lastIndex = 0;
  return si;
}

/**
 * Quita los nombres de proveedor de un texto corto (nombre de producto,
 * opción): "Lámpara LED - Dropea" → "Lámpara LED". Deja el resto intacto.
 */
export function sinProveedor(texto: string): string {
  if (!mencionaProveedor(texto)) return texto;
  return texto
    .replace(PROVEEDORES, ' ')
    .replace(/\(\s*\)|\[\s*\]/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s\-–—|·:,]+|[\s\-–—|·:,]+$/g, '')
    .trim();
}

/**
 * Cómo se llama un envío ante el cliente. Uno solo: "Envío". Varios (el pedido
 * sale de almacenes distintos): "Envío (paquete 1)", "Envío (paquete 2)".
 */
export function etiquetaEnvio(indice: number, total: number): string {
  return total > 1 ? `Envío (paquete ${indice + 1})` : 'Envío';
}

/** Dominios de proveedor: su enlace de seguimiento no se enseña al cliente. */
const HOST_DE_PROVEEDOR = /(^|\.)(dropea\.com|bigbuy\.eu|bigbuy\.com)$|dropea|bigbuy/i;

/**
 * Enlace de seguimiento que puede ver el cliente: solo https y solo de la
 * transportista. Si apunta a un proveedor (o no es una URL válida), null.
 */
export function urlSeguimientoPublica(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (HOST_DE_PROVEEDOR.test(u.hostname)) return null;
    if (mencionaProveedor(decodeURIComponent(u.pathname + u.search))) return null;
    return u.toString();
  } catch {
    return null;
  }
}
