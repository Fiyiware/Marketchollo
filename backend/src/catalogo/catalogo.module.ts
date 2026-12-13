import { Module } from '@nestjs/common';
import { AdminColeccionesController } from './colecciones-admin.controller';
import { AdminFotosCategoriaController } from './fotos-categoria-admin.controller';
import { CatalogoController } from './catalogo.controller';
import { CatalogoService } from './catalogo.service';
import { ColeccionesService } from './colecciones.service';
import { AdminRedesController, RedesController } from './redes.controller';
import { RedesService } from './redes.service';

@Module({
  controllers: [CatalogoController, AdminColeccionesController, AdminFotosCategoriaController, RedesController, AdminRedesController],
  providers: [CatalogoService, ColeccionesService, RedesService],
  exports: [CatalogoService, ColeccionesService],
})
export class CatalogoModule {}
