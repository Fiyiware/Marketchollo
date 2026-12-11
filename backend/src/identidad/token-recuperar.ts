// Enlace para recuperar la contraseña: /restablecer?t=<token>.
//
// Sin tabla: el token es <id del usuario>.<caduca en, segundos>.<firma> y la
// firma (HMAC-SHA256) incluye el hash de la contraseña ACTUAL. Así:
//  - caduca solo (30 minutos);
//  - vale una sola vez: al cambiar la contraseña cambia el hash y la firma ya
//    no casa; también deja de valer si el cliente cambia la contraseña por
//    otro lado;
//  - con otro secreto (separación de dominio de JWT_SECRET), no sirve como
//    token de sesión ni de pedido.
import { createHmac, timingSafeEqual } from 'crypto';

export const MINUTOS_RECUPERAR = 30;

function secreto(): Buffer {
  const base = process.env.JWT_SECRET?.trim() || 'solo-para-desarrollo-local-no-usar-en-produccion';
  return createHmac('sha256', base).update('marketchollo:recuperar-clave').digest();
}

function firma(usuarioId: string, caduca: number, passwordHash: string): string {
  return createHmac('sha256', secreto()).update(`recuperar:${usuarioId}:${caduca}:${passwordHash}`).digest('base64url');
}

export function crearTokenRecuperar(u: { id: string; passwordHash: string }, ahora = Date.now()): string {
  const caduca = Math.floor(ahora / 1000) + MINUTOS_RECUPERAR * 60;
  return `${Buffer.from(u.id).toString('base64url')}.${caduca}.${firma(u.id, caduca, u.passwordHash)}`;
}

/** Saca el id del usuario y la caducidad (sin comprobar la firma todavía). */
export function leerTokenRecuperar(token: unknown): { usuarioId: string; caduca: number; firma: string } | null {
  if (typeof token !== 'string' || token.length > 300) return null;
  const partes = token.split('.');
  if (partes.length !== 3 || !/^\d{9,11}$/.test(partes[1])) return null;
  const usuarioId = Buffer.from(partes[0], 'base64url').toString('utf8');
  if (!/^[0-9a-f-]{36}$/i.test(usuarioId)) return null;
  return { usuarioId, caduca: Number(partes[1]), firma: partes[2] };
}

/** ¿El token vale para este usuario, con su contraseña de ahora, y no ha caducado? */
export function tokenRecuperarValido(
  t: { usuarioId: string; caduca: number; firma: string },
  u: { id: string; passwordHash: string },
  ahora = Date.now(),
): boolean {
  if (t.usuarioId !== u.id || t.caduca * 1000 < ahora) return false;
  const esperada = Buffer.from(firma(u.id, t.caduca, u.passwordHash));
  const recibida = Buffer.from(t.firma);
  return recibida.length === esperada.length && timingSafeEqual(recibida, esperada);
}
