import { Module } from '@nestjs/common';
import { CatalogoModule } from '../catalogo/catalogo.module';
import { PedidosModule } from '../pedidos/pedidos.module';
import { SincronizacionModule } from '../sincronizacion/sincronizacion.module';
import { AdminController } from './admin.controller';
import { AdminCategoriasController, CategoriasAdminService } from './categorias-admin';
import { IncorporarService } from './incorporar';

@Module({
  imports: [PedidosModule, SincronizacionModule, CatalogoModule],
  controllers: [AdminController, AdminCategoriasController],
  providers: [CategoriasAdminService, IncorporarService],
})
export class AdminModule {}
