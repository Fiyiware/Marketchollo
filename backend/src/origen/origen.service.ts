// Visitas con UTM y pedidos por origen (/admin → Rendimiento). Ver origen/utm.ts.
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ESTADOS_SIN_CONTAR, filasPorOrigen, normalizarUtm, rutaDeVisita } from './utm';

export const DIAS_POR_DEFECTO = 30;

@Injectable()
export class OrigenService {
  constructor(private readonly prisma: PrismaService) {}

  /** Apunta una visita. Sin utm_source o con una ruta rara no se apunta nada. */
  async registrarVisita(d: { ruta?: unknown; utmSource?: unknown; utmMedium?: unknown; utmCampaign?: unknown; utmContent?: unknown }): Promise<boolean> {
    const utm = normalizarUtm(d);
    const ruta = rutaDeVisita(d.ruta);
    if (!utm || !ruta) return false;
    await this.prisma.visita.create({ data: { ruta, ...utm } });
    return true;
  }

  /** Visitas, pedidos e importe por origen en los últimos `dias` días (sin pedidos de prueba). */
  async porOrigen(dias = DIAS_POR_DEFECTO) {
    const d = Math.min(Math.max(Math.round(dias) || DIAS_POR_DEFECTO, 1), 365);
    const desde = new Date(Date.now() - d * 24 * 3600 * 1000);
    const wherePedido = { createdAt: { gte: desde }, prueba: false, estado: { notIn: ESTADOS_SIN_CONTAR } };
    const [visitas, pedidos, contenidos] = await Promise.all([
      this.prisma.visita.groupBy({ by: ['utmSource', 'utmMedium'], where: { createdAt: { gte: desde } }, _count: { _all: true } }),
      this.prisma.pedido.groupBy({ by: ['utmSource', 'utmMedium'], where: wherePedido, _count: { _all: true }, _sum: { totalCent: true } }),
      // Qué producto o enlace (utm_content) trae los pedidos: los 15 primeros
      this.prisma.pedido.groupBy({
        by: ['utmSource', 'utmContent'],
        where: { ...wherePedido, utmContent: { not: null } },
        _count: { _all: true },
        _sum: { totalCent: true },
        orderBy: { _count: { utmContent: 'desc' } },
        take: 15,
      }),
    ]);
    return {
      dias: d,
      filas: filasPorOrigen(
        visitas.map((v) => ({ utmSource: v.utmSource, utmMedium: v.utmMedium, visitas: v._count._all })),
        pedidos.map((p) => ({ utmSource: p.utmSource, utmMedium: p.utmMedium, pedidos: p._count._all, importeCent: p._sum.totalCent ?? 0 })),
      ),
      contenidos: contenidos.map((c) => ({
        origen: c.utmSource,
        contenido: c.utmContent,
        pedidos: c._count._all,
        importeCent: c._sum.totalCent ?? 0,
      })),
    };
  }
}
