import { Body, Controller, Get, Header, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { JwtPayload } from '../identidad/auth.service';
import { JwtAuthGuard } from '../identidad/jwt-auth.guard';
import { UsuarioActual } from '../identidad/usuario-actual.decorator';
import { CrearPedidoDto, CrearPedidoInvitadoDto } from './dto/crear-pedido.dto';
import { PedidosService } from './pedidos.service';

/**
 * Compra sin cuenta (12/12/2026): correo y teléfono bastan. El pedido se sigue
 * y se devuelve con el enlace firmado que va en los correos (token-pedido.ts).
 * Va antes que el controlador con sesión para que "invitado" no se tome por un id.
 */
@Controller('pedidos/invitado')
export class PedidosInvitadoController {
  constructor(private readonly pedidos: PedidosService) {}

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Header('Cache-Control', 'no-store')
  crear(@Body() dto: CrearPedidoInvitadoDto) {
    const { email, ...resto } = dto;
    return this.pedidos.crear(null, resto as CrearPedidoDto, email);
  }
}

// Con cuenta (opcional): los pedidos quedan en "Mis pedidos".
@Controller('pedidos')
@UseGuards(JwtAuthGuard)
export class PedidosController {
  constructor(private readonly pedidos: PedidosService) {}

  @Post()
  crear(@UsuarioActual() u: JwtPayload, @Body() dto: CrearPedidoDto) {
    return this.pedidos.crear(u.sub, dto);
  }

  @Get()
  mios(@UsuarioActual() u: JwtPayload) {
    return this.pedidos.misPedidos(u.sub);
  }

  @Get(':id')
  detalle(@UsuarioActual() u: JwtPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.pedidos.detalle(u.sub, id);
  }
}
