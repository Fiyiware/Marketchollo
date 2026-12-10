// Avisos de Dropea (webhooks): cambios de estado de pedidos e incidencias.
//
// Hay que contestar 2xx en menos de 5 s: si falla 3 veces seguidas, Dropea
// desactiva la suscripción. Por eso se comprueba la firma, se apunta el
// evento y se contesta; el trabajo (preguntar el estado) va sin esperar.
// El cuerpo del aviso no se usa como verdad: se vuelve a preguntar a la API.
import { Controller, Headers, HttpCode, Logger, Post, RawBodyRequest, Req, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { CuracionService } from '../curacion/curacion.service';
import { PrismaService } from '../prisma/prisma.service';
import { firmaDropeaValidaAlguna } from '../proveedores/dropea/firma';
import { PedidosService } from './pedidos.service';

@Controller('webhooks/dropea')
export class DropeaWebhookController {
  private readonly logger = new Logger(DropeaWebhookController.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly pedidos: PedidosService,
    private readonly curacion: CuracionService,
  ) {}

  @Post()
  @HttpCode(200)
  async recibir(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-dropea-signature') firma?: string,
    @Headers('x-dropea-event-id') eventoId?: string,
    @Headers('x-dropea-topic') tema?: string,
  ) {
    const cuerpo = req.rawBody ?? Buffer.alloc(0);
    if (!firmaDropeaValidaAlguna(cuerpo, firma, process.env.DROPEA_WEBHOOK_SECRET)) {
      throw new UnauthorizedException('Firma no válida.');
    }
    if (eventoId) {
      const nuevo = await this.prisma.eventoWebhook
        .create({ data: { id: `dropea:${eventoId}`, origen: 'dropea' } })
        .then(() => true)
        .catch(() => false); // ya visto
      if (!nuevo) return { ok: true, repetido: true };
    }
    if (tema?.startsWith('order.')) {
      // VERIFICAR con la spec dónde viene el id del pedido en el cuerpo.
      const datos = (req.body ?? {}) as { data?: { id?: unknown; order_id?: unknown }; order_id?: unknown; id?: unknown };
      const ref = datos.data?.id ?? datos.data?.order_id ?? datos.order_id ?? datos.id;
      if (ref !== undefined) {
        void this.pedidos
          .actualizarPorRefProveedor('dropea', String(ref))
          .catch((e) => this.logger.error(`Webhook Dropea ${eventoId}: ${(e as Error).message}`));
      }
    } else if (tema?.startsWith('issue.')) {
      // Cuenta para el panel de rendimiento (incidencias y devoluciones por producto)
      this.logger.warn(`Incidencia en Dropea (${tema}): revisar en su panel`);
      void this.curacion
        .incidenciaDropea(tema, req.body)
        .catch((e) => this.logger.error(`Incidencia Dropea ${eventoId}: ${(e as Error).message}`));
    }
    return { ok: true };
  }
}
