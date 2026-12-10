import { Module } from '@nestjs/common';
import { SincronizacionModule } from '../sincronizacion/sincronizacion.module';
import { AdminCuracionController } from './admin-curacion.controller';
import { CuracionService } from './curacion.service';
import { ResenasController } from './resenas.controller';
import { ResenasService } from './resenas.service';

@Module({
  imports: [SincronizacionModule],
  controllers: [ResenasController, AdminCuracionController],
  providers: [CuracionService, ResenasService],
  exports: [CuracionService, ResenasService],
})
export class CuracionModule {}
