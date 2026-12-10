import { Controller, Get } from '@nestjs/common';
import { ProveedoresService } from '../proveedores/proveedores.service';

// Comprobación de vida para Railway (healthcheck) y para el vigilante.
@Controller()
export class VersionController {
  constructor(private readonly proveedores: ProveedoresService) {}

  @Get('version')
  version() {
    return {
      app: 'marketchollo',
      version: process.env.RAILWAY_GIT_COMMIT_SHA?.slice(0, 7) ?? 'local',
      proveedores: this.proveedores.todos().map((p) => ({ id: p.id, modo: p.modo })),
      pagos: process.env.STRIPE_SECRET_KEY ? 'stripe' : 'simulado',
    };
  }
}
