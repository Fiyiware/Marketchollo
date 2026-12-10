// URL opaca de imagen: /api/img/<token>. El token lleva dentro, cifrada, la
// imagen de origen ('dropea/product/1/2' o la URL del CDN de un proveedor),
// así que el cliente no ve de dónde sale ni puede pedir otra cosa: solo el
// servidor sabe crear un token válido.
//
// AES-256-GCM con el IV sacado de un HMAC de la clave: el mismo origen da
// siempre el mismo token (la caché del navegador y de la CDN funcionan) y
// cualquier token manipulado se rechaza.
import { createCipheriv, createDecipheriv, createHash, createHmac } from 'node:crypto';

let claves: { cifrar: Buffer; iv: Buffer; base: string } | null = null;

function llaves() {
  const base = process.env.IMAGENES_CLAVE_URL?.trim() || process.env.JWT_SECRET?.trim() || 'solo-para-desarrollo-local';
  if (!claves || claves.base !== base) {
    claves = {
      base,
      cifrar: createHash('sha256').update(`imagenes:cifrar:${base}`).digest(),
      iv: createHash('sha256').update(`imagenes:iv:${base}`).digest(),
    };
  }
  return claves;
}

export function cerrar(origen: string): string {
  const k = llaves();
  const iv = createHmac('sha256', k.iv).update(origen).digest().subarray(0, 12);
  const c = createCipheriv('aes-256-gcm', k.cifrar, iv);
  const cuerpo = Buffer.concat([c.update(origen, 'utf8'), c.final()]);
  return Buffer.concat([iv, cuerpo, c.getAuthTag()]).toString('base64url');
}

/** El origen dentro del token, o null si no es un token nuestro. */
export function abrir(token: string): string | null {
  if (!/^[A-Za-z0-9_-]{40,1400}$/.test(token)) return null;
  const b = Buffer.from(token, 'base64url');
  if (b.length < 12 + 1 + 16) return null;
  try {
    const k = llaves();
    const d = createDecipheriv('aes-256-gcm', k.cifrar, b.subarray(0, 12));
    d.setAuthTag(b.subarray(b.length - 16));
    return Buffer.concat([d.update(b.subarray(12, b.length - 16)), d.final()]).toString('utf8');
  } catch {
    return null;
  }
}
