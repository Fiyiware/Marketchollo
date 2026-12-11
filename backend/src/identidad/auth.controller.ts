import { Body, Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService, JwtPayload } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RecuperarDto, RestablecerDto } from './dto/recuperar.dto';
import { RegistroDto } from './dto/registro.dto';
import { JwtAuthGuard } from './jwt-auth.guard';
import { UsuarioActual } from './usuario-actual.decorator';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  // Límite estricto contra fuerza bruta: 10 intentos por minuto.
  @Post('registro')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  registro(@Body() dto: RegistroDto) {
    return this.auth.registro(dto);
  }

  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto);
  }

  // Recuperar la contraseña: 5 por minuto (cada uno puede mandar un correo)
  @Post('recuperar')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  recuperar(@Body() dto: RecuperarDto) {
    return this.auth.recuperar(dto);
  }

  @Post('restablecer')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  restablecer(@Body() dto: RestablecerDto) {
    return this.auth.restablecer(dto);
  }

  @Get('yo')
  @UseGuards(JwtAuthGuard)
  yo(@UsuarioActual() usuario: JwtPayload) {
    return this.auth.perfil(usuario.sub);
  }
}
