import { Module } from '@nestjs/common';
import { AdminColeccionesController } from './colecciones-admin.controller';
import { AdminFotosCategoriaController } from './fotos-categoria-admin.controller';
import { CatalogoController } from './catalogo.controller';
import { CatalogoService } from './catalogo.service';
import { ColeccionesService } from './colecciones.service';

@Module({
  controllers: [CatalogoController, AdminColeccionesController, AdminFotosCategoriaController],
  providers: [CatalogoService, ColeccionesService],
  exports: [CatalogoService, ColeccionesService],
})
export class CatalogoModule {}
