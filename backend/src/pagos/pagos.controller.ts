import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  RawBodyRequest,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsIn, IsOptional, IsString, Length } from 'class-validator';
import type { Request } from 'express';
import { JwtPayload } from '../identidad/auth.service';
import { JwtAuthGuard } from '../identidad/jwt-auth.guard';
import { UsuarioActual } from '../identidad/usuario-actual.decorator';
import { Origen, PagosService } from './pagos.service';

class PagarDto {
  @IsOptional()
  @IsIn(['web', 'app'])
  origen?: Origen;
}

/** Pagar un pedido sin cuenta: el token del enlace hace de llave. */
class PagarInvitadoDto extends PagarDto {
  @IsString() @Length(32, 32) t!: string;
}

@Controller('pagos')
export class PagosController {
  constructor(private readonly pagos: PagosService) {}

  @Post('pedido/:id')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  pagar(@UsuarioActual() u: JwtPayload, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PagarDto) {
    return this.pagos.crearCheckout(u.sub, id, dto.origen ?? 'web');
  }

  @Post('pedido-invitado/:numero')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async pagarInvitado(@Param('numero') numero: string, @Body() dto: PagarInvitadoDto) {
    const id = await this.pagos.idConToken(numero, dto.t);
    return this.pagos.crearCheckout(null, id, dto.origen ?? 'web');
  }

  @Post('webhook')
  @HttpCode(200)
  webhook(@Req() req: RawBodyRequest<Request>, @Headers('stripe-signature') firma?: string) {
    return this.pagos.webhook(req.rawBody ?? Buffer.alloc(0), firma);
  }

  // Vuelta de Stripe: a la ficha del pedido en la web, o a la app por su
  // esquema (marketchollo://), que cierra el navegador del móvil.
  @Get('vuelta')
  @Header('content-type', 'text/html; charset=utf-8')
  async vuelta(@Query('estado') estado?: string, @Query('pedido') pedido?: string, @Query('origen') origen?: string) {
    const ok = estado === 'ok';
    const id = /^[0-9a-f-]{36}$/i.test(pedido ?? '') ? pedido! : '';
    // Sin cuenta, al enlace firmado del pedido (con cuenta, a /pedido/<id>)
    const ruta = ok ? `${await this.pagos.rutaPedido(id)}pago=ok` : `carrito?pago=cancelado`;
    const destino = origen === 'app' ? `marketchollo://${ruta}` : `/${ruta}`;
    const titulo = ok ? 'Pago recibido' : 'Pago cancelado';
    return `<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="refresh" content="0;url=${destino}"><title>${titulo}</title></head>
<body style="margin:0;font-family:system-ui,sans-serif;background:#ffd60a;color:#141414">
<div style="max-width:420px;margin:15vh auto;padding:24px 20px;text-align:center">
<h1 style="font-size:26px">${titulo}</h1>
<p>${ok ? 'Gracias. Estamos preparando tu pedido.' : 'No se ha cobrado nada.'}</p>
<a href="${destino}" style="display:inline-block;margin-top:16px;padding:14px 22px;background:#141414;color:#fff;border-radius:10px;text-decoration:none;font-weight:700">Volver a Marketchollo</a>
</div></body></html>`;
  }
}
