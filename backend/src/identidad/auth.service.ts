// Cuentas de cliente: alta, entrada, perfil y recuperar la contraseña. Sesión
// con JWT en la cabecera Authorization (igual en la web y en la app).
import { BadRequestException, ConflictException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { urlPublica } from '../common/url-publica';
import { CorreoService } from '../notificaciones/correo.service';
import { correoRecuperarClave } from '../notificaciones/plantillas';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { RecuperarDto, RestablecerDto } from './dto/recuperar.dto';
import { RegistroDto } from './dto/registro.dto';
import { crearTokenRecuperar, leerTokenRecuperar, MINUTOS_RECUPERAR, tokenRecuperarValido } from './token-recuperar';

/** Misma respuesta exista o no la cuenta. */
export const RESPUESTA_RECUPERAR = 'Si hay una cuenta con ese email, te hemos mandado un enlace para elegir una contraseña nueva. Mira también en correo no deseado.';
const ENLACE_NO_VALIDO = 'El enlace no es válido o ha caducado. Pide uno nuevo.';

export interface JwtPayload {
  sub: string;
  email: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly correo: CorreoService,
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

  /**
   * "He olvidado mi contraseña": si la cuenta existe, se le manda un enlace
   * que caduca en 30 minutos. La respuesta es la misma exista o no, y el
   * correo sale sin esperar, para que el tiempo de respuesta tampoco lo diga.
   */
  async recuperar(dto: RecuperarDto) {
    const email = dto.email.toLowerCase().trim();
    const u = await this.prisma.usuario.findUnique({ where: { email } });
    if (u) {
      const c = correoRecuperarClave({
        nombre: u.nombre,
        url: `${urlPublica()}/restablecer?t=${encodeURIComponent(crearTokenRecuperar(u))}`,
        minutos: MINUTOS_RECUPERAR,
      });
      void this.correo.enviar(u.email, c.asunto, c.html).catch((e) => this.logger.error(`Recuperar clave: ${(e as Error).message}`));
    }
    return { ok: true, mensaje: RESPUESTA_RECUPERAR };
  }

  /** Pone la contraseña nueva con el token del correo y deja la sesión abierta. */
  async restablecer(dto: RestablecerDto) {
    const t = leerTokenRecuperar(dto.token);
    if (!t) throw new BadRequestException(ENLACE_NO_VALIDO);
    const u = await this.prisma.usuario.findUnique({ where: { id: t.usuarioId } });
    if (!u || !tokenRecuperarValido(t, u)) throw new BadRequestException(ENLACE_NO_VALIDO);
    // Condicionado al hash de antes: dos clics a la vez con el mismo enlace,
    // solo uno cambia la contraseña.
    const { count } = await this.prisma.usuario.updateMany({
      where: { id: u.id, passwordHash: u.passwordHash },
      data: { passwordHash: await bcrypt.hash(dto.password, 12) },
    });
    if (count === 0) throw new BadRequestException(ENLACE_NO_VALIDO);
    return this.sesion(u);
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
