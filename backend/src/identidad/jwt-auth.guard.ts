import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { JwtPayload } from './auth.service';

function leerToken(req: Request): string | undefined {
  const h = req.headers.authorization;
  return h?.startsWith('Bearer ') ? h.slice(7) : undefined;
}

/** Exige sesión. Deja el usuario en `req.usuario`. */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request & { usuario?: JwtPayload }>();
    const token = leerToken(req);
    if (!token) throw new UnauthorizedException('Falta el token de sesión.');
    try {
      req.usuario = await this.jwt.verifyAsync<JwtPayload>(token);
    } catch {
      throw new UnauthorizedException('Sesión caducada o no válida.');
    }
    return true;
  }
}

/** Sesión opcional: si hay token válido rellena `req.usuario`; si no, sigue. */
@Injectable()
export class JwtOpcionalGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request & { usuario?: JwtPayload }>();
    const token = leerToken(req);
    if (token) req.usuario = await this.jwt.verifyAsync<JwtPayload>(token).catch(() => undefined);
    return true;
  }
}
