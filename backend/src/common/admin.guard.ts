// Acceso al panel de administración: cabecera `x-admin-token` igual a
// ADMIN_TOKEN. Sin ADMIN_TOKEN configurado, el panel está cerrado (nunca
// abierto por defecto). La comparación es de tiempo constante.
import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { timingSafeEqual } from 'crypto';
import type { Request } from 'express';

export function tokenAdminValido(recibido: string | undefined, esperado: string | undefined): boolean {
  if (!recibido || !esperado) return false;
  const a = Buffer.from(recibido);
  const b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b);
}

@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    const token = req.headers['x-admin-token'];
    if (!tokenAdminValido(Array.isArray(token) ? token[0] : token, process.env.ADMIN_TOKEN?.trim())) {
      throw new UnauthorizedException('Token de administración no válido.');
    }
    return true;
  }
}
