import { Global, Module } from '@nestjs/common';
import { BigBuyAdapter } from './bigbuy/bigbuy.adapter';
import { DropeaAdapter } from './dropea/dropea.adapter';
import { ProveedoresService } from './proveedores.service';

// Para añadir un proveedor: su adaptador aquí y en ProveedoresService.
@Global()
@Module({
  providers: [DropeaAdapter, BigBuyAdapter, ProveedoresService],
  exports: [ProveedoresService],
})
export class ProveedoresModule {}
