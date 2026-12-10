import { Module } from '@nestjs/common';
import { CarritoModule } from '../carrito/carrito.module';
import { CuracionModule } from '../curacion/curacion.module';
import { DropeaWebhookController } from './dropea-webhook.controller';
import { PedidosController } from './pedidos.controller';
import { PedidosService } from './pedidos.service';

@Module({
  imports: [CarritoModule, CuracionModule],
  controllers: [PedidosController, DropeaWebhookController],
  providers: [PedidosService],
  exports: [PedidosService],
})
export class PedidosModule {}
