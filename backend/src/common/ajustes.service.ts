// Ajustes de negocio (margen, envío...). Viven en la base de datos para poder
// cambiarlos desde el panel sin desplegar. Se leen a menudo y cambian poco:
// caché de 30 s.
import { Injectable } from '@nestjs/common';
import type { Ajustes } from '@prisma/client';
import { aplicarVariables } from '../curacion/variables';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AjustesService {
  private cache: { valor: Ajustes; fijados: string[]; hasta: number } | null = null;

  constructor(private readonly prisma: PrismaService) {}

  /** Los ajustes en vigor: lo del panel, con las variables de entorno encima (curacion/variables.ts). */
  async leer(): Promise<Ajustes> {
    return (await this.leerConOrigen()).ajustes;
  }

  /** Igual que leer(), y además qué campos vienen fijados por una variable de entorno. */
  async leerConOrigen(): Promise<{ ajustes: Ajustes; fijadosPorVariable: string[] }> {
    if (this.cache && this.cache.hasta > Date.now()) {
      return { ajustes: this.cache.valor, fijadosPorVariable: this.cache.fijados };
    }
    const guardados = await this.prisma.ajustes.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });
    const { ajustes, fijadosPorVariable } = aplicarVariables(guardados, process.env);
    this.cache = { valor: ajustes, fijados: fijadosPorVariable, hasta: Date.now() + 30_000 };
    return { ajustes, fijadosPorVariable };
  }

  async guardar(cambios: Partial<Omit<Ajustes, 'id' | 'updatedAt'>>): Promise<Ajustes> {
    await this.prisma.ajustes.upsert({
      where: { id: 1 },
      update: cambios,
      create: { id: 1, ...cambios },
    });
    this.cache = null;
    return this.leer();
  }
}
