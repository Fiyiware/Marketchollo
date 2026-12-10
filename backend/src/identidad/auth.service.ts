// Cuentas de cliente: alta, entrada y perfil. Sesión con JWT en la cabecera
// Authorization (igual en la web y en la app).
import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { RegistroDto } from './dto/registro.dto';

export interface JwtPayload {
  sub: string;
  email: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async registro(dto: RegistroDto) {
    const email = dto.email.toLowerCase().trim();
    if (await this.prisma.usuario.findUnique({ where: { email } })) {
      throw new ConflictException('Ya existe una cuenta con este email.');
    }
    const usuario = await this.prisma.usuario.create({
      data: {
        email,
        passwordHash: await bcrypt.hash(dto.password, 12),
        nombre: dto.nombre.trim(),
        telefono: dto.telefono?.trim() || null,
      },
    });
    return this.sesion(usuario);
  }

  async login(dto: LoginDto) {
    const email = dto.email.toLowerCase().trim();
    const usuario = await this.prisma.usuario.findUnique({ where: { email } });
    // Mismo mensaje exista o no la cuenta: no se regala qué emails están dados de alta.
    if (!usuario || !(await bcrypt.compare(dto.password, usuario.passwordHash))) {
      throw new UnauthorizedException('Email o contraseña incorrectos.');
    }
    return this.sesion(usuario);
  }

  async perfil(usuarioId: string) {
    const u = await this.prisma.usuario.findUnique({ where: { id: usuarioId } });
    if (!u) throw new UnauthorizedException('Sesión caducada o no válida.');
    return { id: u.id, email: u.email, nombre: u.nombre, telefono: u.telefono };
  }

  private async sesion(u: { id: string; email: string; nombre: string; telefono: string | null }) {
    const payload: JwtPayload = { sub: u.id, email: u.email };
    return {
      accessToken: await this.jwt.signAsync(payload),
      usuario: { id: u.id, email: u.email, nombre: u.nombre, telefono: u.telefono },
    };
  }
}
