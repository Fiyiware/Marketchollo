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
 * Marcas de vendedores dentro de Dropea que salen en el nombre del producto
 * ("Antena TV Green Lyca GL70888"). Tampoco las ve el cliente: el producto es
 * de Marketchollo. Con su código de modelo (GL + números) detrás.
 */
export const MARCAS_VENDEDOR = /\bgreen\s?-?lyca\b(?:\s+gl\s?-?\d{3,}\w*)?|\bgl\d{4,}\w*\b/gi;

/** ¿El nombre lleva la marca de un vendedor? (para marcarlo en el panel) */
export function llevaMarcaVendedor(texto: string | null | undefined): boolean {
  if (!texto) return false;
  MARCAS_VENDEDOR.lastIndex = 0;
  const si = MARCAS_VENDEDOR.test(texto);
  MARCAS_VENDEDOR.lastIndex = 0;
  return si;
}

// Siglas que se quedan en mayúsculas al pasar un nombre "EN MAYÚSCULAS" a normal
const SIGLAS = new Set(['LED', 'USB', 'TV', 'RGB', 'HD', 'UHD', 'GPS', 'IPL', 'TDT', 'SD', 'PC', 'LCD', 'UV', 'VR', 'XL', 'XXL', 'TWS', 'HDMI', 'WIFI', 'EVA', 'ABS', 'PVC', 'SPF', 'IP', 'CC', 'ML', 'MAX', 'PRO', 'II', 'III', 'IV']);

/**
 * El nombre que ve el cliente: sin proveedor, sin marca de vendedor, sin
 * coletillas técnicas ("(ID: 11913, SKU: CAJA…)"), sin emojis y, si viene todo
 * en mayúsculas, en minúsculas con la primera en mayúscula.
 * El original se guarda aparte (Producto.nombreProveedor) para el panel.
 */
export function nombreParaCliente(nombre: string): string {
  let t = sinProveedor(nombre ?? '');
  MARCAS_VENDEDOR.lastIndex = 0;
  t = t
    .replace(MARCAS_VENDEDOR, ' ')
    .replace(/[([]\s*(?:id|sku|ref|ean)\s*:[^)\]]*[)\]]/gi, ' ')
    .replace(/\p{Extended_Pictographic}|\u200d|\ufe0f/gu, ' ')
    .replace(/\(\s*\)|\[\s*\]/g, ' ')
    .replace(/\s+([,.;:])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s\-–—|·:,]+|[\s\-–—|·:,]+$/g, '')
    .trim();
  const letras = t.replace(/[^\p{L}]/gu, '');
  const mayus = letras.replace(/[^\p{Lu}]/gu, '');
  if (letras.length >= 6 && mayus.length / letras.length > 0.8) {
    t = t
      .split(' ')
      .map((p) => (SIGLAS.has(p.replace(/[^\p{L}]/gu, '').toUpperCase()) || /\d/.test(p) ? p : p.toLowerCase()))
      .join(' ');
    t = t.charAt(0).toUpperCase() + t.slice(1);
  }
  return t || sinProveedor(nombre ?? '').trim();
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
