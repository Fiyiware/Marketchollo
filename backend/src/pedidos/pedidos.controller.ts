import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { JwtPayload } from '../identidad/auth.service';
import { JwtAuthGuard } from '../identidad/jwt-auth.guard';
import { UsuarioActual } from '../identidad/usuario-actual.decorator';
import { CrearPedidoDto } from './dto/crear-pedido.dto';
import { PedidosService } from './pedidos.service';

// Para pedir hace falta cuenta (para poder seguir el pedido y devolverlo).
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
