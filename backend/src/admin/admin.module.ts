import { Module } from '@nestjs/common';
import { PedidosModule } from '../pedidos/pedidos.module';
import { SincronizacionModule } from '../sincronizacion/sincronizacion.module';
import { AdminController } from './admin.controller';

@Module({
  imports: [PedidosModule, SincronizacionModule],
  controllers: [AdminController],
})
export class AdminModule {}
