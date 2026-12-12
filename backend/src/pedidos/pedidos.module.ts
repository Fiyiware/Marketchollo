import { Module } from '@nestjs/common';
import { CarritoModule } from '../carrito/carrito.module';
import { CuracionModule } from '../curacion/curacion.module';
import { DropeaWebhookController } from './dropea-webhook.controller';
import { PedidoPublicoController } from './pedido-publico.controller';
import { PedidosController, PedidosInvitadoController } from './pedidos.controller';
import { PedidosService } from './pedidos.service';

@Module({
  imports: [CarritoModule, CuracionModule],
  // El público antes que el de sesión: /pedidos/publico/:numero no es /pedidos/:id
  controllers: [PedidoPublicoController, PedidosInvitadoController, PedidosController, DropeaWebhookController],
  providers: [PedidosService],
  exports: [PedidosService],
})
export class PedidosModule {}
