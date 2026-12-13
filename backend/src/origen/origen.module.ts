import { Module } from '@nestjs/common';
import { AdminOrigenesController, VisitasController } from './origen.controller';
import { OrigenService } from './origen.service';

@Module({
  controllers: [VisitasController, AdminOrigenesController],
  providers: [OrigenService],
})
export class OrigenModule {}
