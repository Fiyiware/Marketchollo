import { Global, Module } from '@nestjs/common';
import { AjustesService } from './ajustes.service';
import { AdminGuard } from './admin.guard';

@Global()
@Module({
  providers: [AjustesService, AdminGuard],
  exports: [AjustesService, AdminGuard],
})
export class ComunModule {}
