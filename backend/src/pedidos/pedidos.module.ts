import { Module } from '@nestjs/common';
import { CarritoModule } from '../carrito/carrito.module';
import { DropeaWebhookController } from './dropea-webhook.controller';
import { PedidosController } from './pedidos.controller';
import { PedidosService } from './pedidos.service';

@Module({
  imports: [CarritoModule],
  controllers: [PedidosController, DropeaWebhookController],
  providers: [PedidosService],
  exports: [PedidosService],
})
export class PedidosModule {}
