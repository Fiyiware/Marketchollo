// Ajustes de negocio (margen, envío...). Viven en la base de datos para poder
// cambiarlos desde el panel sin desplegar. Se leen a menudo y cambian poco:
// caché de 30 s.
import { Injectable } from '@nestjs/common';
import type { Ajustes } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AjustesService {
  private cache: { valor: Ajustes; hasta: number } | null = null;

  constructor(private readonly prisma: PrismaService) {}

  async leer(): Promise<Ajustes> {
    if (this.cache && this.cache.hasta > Date.now()) return this.cache.valor;
    const valor = await this.prisma.ajustes.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });
    this.cache = { valor, hasta: Date.now() + 30_000 };
    return valor;
  }

  async guardar(cambios: Partial<Omit<Ajustes, 'id' | 'updatedAt'>>): Promise<Ajustes> {
    const valor = await this.prisma.ajustes.upsert({
      where: { id: 1 },
      update: cambios,
      create: { id: 1, ...cambios },
    });
    this.cache = null;
    return valor;
  }
}
