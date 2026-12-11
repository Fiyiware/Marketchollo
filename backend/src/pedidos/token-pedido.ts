// Enlace al pedido sin iniciar sesión: /pedido/MC-000123?t=<token>.
//
// El token es una firma HMAC-SHA256 de `pedido:<id>:<tokenVersion>`. Solo lo
// tiene quien recibe nuestros correos. Subir Pedido.tokenVersion invalida
// todos los enlaces que se mandaron de ese pedido.
//
// Secreto: PEDIDO_TOKEN_SECRET si existe; si no, una clave derivada de
// JWT_SECRET (separación de dominio: un token de pedido nunca vale como otra
// cosa ni al revés). El secreto no se escribe nunca en el log.
import { createHmac, timingSafeEqual } from 'crypto';
import { urlPublica } from '../common/url-publica';

const LONGITUD = 32;

function secreto(): Buffer {
  const propio = process.env.PEDIDO_TOKEN_SECRET?.trim();
  if (propio) return Buffer.from(propio);
  const base = process.env.JWT_SECRET?.trim() || 'solo-para-desarrollo-local-no-usar-en-produccion';
  return createHmac('sha256', base).update('marketchollo:pedido-token').digest();
}

export function firmarTokenPedido(pedidoId: string, version = 0): string {
  return createHmac('sha256', secreto()).update(`pedido:${pedidoId}:${version}`).digest('base64url').slice(0, LONGITUD);
}

/** ¿El token vale para este pedido y su versión actual? En tiempo constante. */
export function tokenPedidoValido(pedidoId: string, version: number, token: unknown): boolean {
  if (typeof token !== 'string' || token.length !== LONGITUD) return false;
  const esperado = Buffer.from(firmarTokenPedido(pedidoId, version));
  const recibido = Buffer.from(token);
  return recibido.length === esperado.length && timingSafeEqual(recibido, esperado);
}

/** Enlace público al pedido, para los correos. */
export function urlPedido(p: { id: string; numero: string; tokenVersion?: number | null }): string {
  return `${urlPublica()}/pedido/${p.numero}?t=${firmarTokenPedido(p.id, p.tokenVersion ?? 0)}`;
}
