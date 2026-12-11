import { Module } from '@nestjs/common';
import { PedidosModule } from '../pedidos/pedidos.module';
import { SincronizacionModule } from '../sincronizacion/sincronizacion.module';
import { AdminController } from './admin.controller';
import { AdminCategoriasController, CategoriasAdminService } from './categorias-admin';

@Module({
  imports: [PedidosModule, SincronizacionModule],
  controllers: [AdminController, AdminCategoriasController],
  providers: [CategoriasAdminService],
})
export class AdminModule {}
