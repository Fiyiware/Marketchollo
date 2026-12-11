// El pedido sin iniciar sesión, con el enlace firmado de los correos:
// GET /api/pedidos/publico/MC-000123?t=<token>. Ver pedidos/token-pedido.ts.
import { Controller, Get, Header, Param, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { PedidosService } from './pedidos.service';

@Controller('pedidos/publico')
export class PedidoPublicoController {
  constructor(private readonly pedidos: PedidosService) {}

  @Get(':numero')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Header('Cache-Control', 'no-store')
  @Header('Referrer-Policy', 'no-referrer')
  @Header('X-Robots-Tag', 'noindex')
  ver(@Param('numero') numero: string, @Query('t') token?: string) {
    return this.pedidos.publico(numero, token);
  }
}
