// Registro de proveedores: da el adaptador de cada uno por su id.
import { Injectable, NotFoundException } from '@nestjs/common';
import { AdaptadorProveedor, IdProveedor } from './adaptador';
import { BigBuyAdapter } from './bigbuy/bigbuy.adapter';
import { DropeaAdapter } from './dropea/dropea.adapter';

@Injectable()
export class ProveedoresService {
  private readonly adaptadores: AdaptadorProveedor[];

  constructor(dropea: DropeaAdapter, bigbuy: BigBuyAdapter) {
    this.adaptadores = [dropea, bigbuy];
  }

  todos(): AdaptadorProveedor[] {
    return this.adaptadores;
  }

  de(id: string): AdaptadorProveedor {
    const a = this.adaptadores.find((x) => x.id === (id as IdProveedor));
    if (!a) throw new NotFoundException(`Proveedor desconocido: ${id}`);
    return a;
  }
}
