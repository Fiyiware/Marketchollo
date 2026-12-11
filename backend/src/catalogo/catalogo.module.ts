import { Module } from '@nestjs/common';
import { AdminColeccionesController } from './colecciones-admin.controller';
import { CatalogoController } from './catalogo.controller';
import { CatalogoService } from './catalogo.service';
import { ColeccionesService } from './colecciones.service';

@Module({
  controllers: [CatalogoController, AdminColeccionesController],
  providers: [CatalogoService, ColeccionesService],
  exports: [CatalogoService, ColeccionesService],
})
export class CatalogoModule {}
