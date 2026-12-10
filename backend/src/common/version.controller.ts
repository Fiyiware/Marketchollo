import { Controller, Get, UseGuards } from '@nestjs/common';
import { ProveedoresService } from '../proveedores/proveedores.service';
import { AdminGuard } from './admin.guard';

// Comprobación de vida para Railway (healthcheck) y para el vigilante.
// Pública, así que solo dice qué app y qué versión: nada de proveedores ni
// de pagos (regla de marca, docs/marca.md). Eso va en /api/admin/estado.
@Controller()
export class VersionController {
  constructor(private readonly proveedores: ProveedoresService) {}

  @Get('version')
  version() {
    return { app: 'marketchollo', version: versionDesplegada() };
  }

  /** Con qué está funcionando: modo de cada proveedor y de los pagos. */
  @Get('admin/estado')
  @UseGuards(AdminGuard)
  estado() {
    return {
      version: versionDesplegada(),
      proveedores: this.proveedores.todos().map((p) => ({ id: p.id, modo: p.modo })),
      pagos: process.env.STRIPE_SECRET_KEY ? 'stripe' : 'simulado',
    };
  }
}

const versionDesplegada = () => process.env.RAILWAY_GIT_COMMIT_SHA?.slice(0, 7) ?? 'local';
