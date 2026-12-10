import { Module } from '@nestjs/common';
import { SincronizacionService } from './sincronizacion.service';

@Module({
  providers: [SincronizacionService],
  exports: [SincronizacionService],
})
export class SincronizacionModule {}
