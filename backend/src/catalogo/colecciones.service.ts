// Colecciones de temporada: qué productos se ven en cada sección (en el orden
// que se eligió a mano) y su gestión desde el panel. Ver docs/colecciones.md.
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CatalogoService, EN_TIENDA, ORDENES, Orden } from './catalogo.service';
import { ColeccionActiva, coleccionActiva, ColeccionConfig, COLECCIONES, configDe } from './colecciones';
import { productoPublico, ProductoPublico } from './vista';

// Tope de productos de una colección (la lista se ordena en memoria)
export const MAX_POR_COLECCION = 300;
// Productos de cada sección que van en la portada
export const EN_PORTADA = 12;

export interface FiltroColeccion {
  seccion?: string;
  maxCent?: number;
  orden?: Orden;
  pagina?: number;
  porPagina?: number;
}

/** Lo que manda /api/portada en `temporada` (null si no hay ninguna activa con productos). */
export interface Temporada {
  id: string;
  nombre: string;
  sub: string;
  ruta: string;
  secciones: { id: string; nombre: string; productos: ProductoPublico[]; total: number }[];
}

export interface ElementoColeccion {
  slug: string;
  seccion: string;
  orden?: number;
}

@Injectable()
export class ColeccionesService {
  // Inyectables para los tests
  ahora: () => Date = () => new Date();
  colecciones: ColeccionConfig[] = COLECCIONES;

  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogo: CatalogoService,
  ) {}

  private config(id: string): ColeccionConfig {
    const c = configDe(id, this.colecciones);
    if (!c) throw new NotFoundException('Esta colección no existe.');
    return c;
  }

  /** La fase en curso, o null (no existe, ha terminado o está apagada). */
  activa(id: string): ColeccionActiva | null {
    const c = configDe(id, this.colecciones);
    return c ? coleccionActiva(c, this.ahora()) : null;
  }

  /**
   * Los productos de la colección que se pueden vender ahora mismo, en el orden
   * pedido. Los retirados, sin stock o que no pasan el filtro desaparecen solos.
   * Con la colección apagada: lista vacía.
   */
  async productos(id: string, f: FiltroColeccion = {}): Promise<{ productos: ProductoPublico[]; total: number; pagina: number }> {
    const porPagina = Math.min(Math.max(f.porPagina ?? 24, 1), 60);
    const pagina = Math.max(f.pagina ?? 1, 1);
    const vacia = { productos: [], total: 0, pagina };
    const activa = this.activa(id);
    if (!activa) return vacia;
    const secciones = activa.secciones.map((s) => s.id);
    if (f.seccion && !secciones.includes(f.seccion)) return vacia;

    const asignados = await this.prisma.coleccionProducto.findMany({
      where: { coleccion: id, seccion: f.seccion ? f.seccion : { in: secciones } },
      orderBy: [{ orden: 'asc' }],
      take: MAX_POR_COLECCION,
    });
    if (!asignados.length) return vacia;
    const where: Prisma.ProductoWhereInput = {
      ...EN_TIENDA,
      principal: true,
      stock: { gt: 0 },
      id: { in: asignados.map((a) => a.productoId) },
      ...(f.maxCent ? { pvpCent: { lte: f.maxCent } } : {}),
    };

    // Orden manual (por defecto; "relevancia" en una colección es el manual)
    if (!f.orden || f.orden === 'relevancia') {
      const filas = await this.prisma.producto.findMany({ where, include: { categoria: true, subcategoria: true } });
      const puesto = new Map(asignados.map((a) => [a.productoId, a]));
      // Por su puesto en la sección; a igual puesto, en el orden de las secciones
      // (en «Todo» quedan intercaladas: el 1.º de cada sección, luego el 2.º...)
      const clave = (p: { id: string }) => {
        const a = puesto.get(p.id)!;
        return [a.orden, secciones.indexOf(a.seccion)];
      };
      filas.sort((x, y) => {
        const [ox, sx] = clave(x);
        const [oy, sy] = clave(y);
        return ox - oy || sx - sy || x.id.localeCompare(y.id);
      });
      return { productos: filas.slice((pagina - 1) * porPagina, pagina * porPagina).map(productoPublico), total: filas.length, pagina };
    }

    const [filas, total] = await Promise.all([
      this.prisma.producto.findMany({
        where,
        include: { categoria: true, subcategoria: true },
        orderBy: [...ORDENES[f.orden], { id: 'asc' }],
        skip: (pagina - 1) * porPagina,
        take: porPagina,
      }),
      this.prisma.producto.count({ where }),
    ]);
    return { productos: filas.map(productoPublico), total, pagina };
  }

  /** Para la portada: cada sección con sus primeros productos. Sin nada que enseñar: null. */
  async temporada(id = 'navidad'): Promise<Temporada | null> {
    const activa = this.activa(id);
    if (!activa) return null;
    const listas = await Promise.all(activa.secciones.map((s) => this.productos(id, { seccion: s.id, porPagina: EN_PORTADA })));
    const secciones = activa.secciones
      .map((s, i) => ({ id: s.id, nombre: s.nombre, productos: listas[i].productos, total: listas[i].total }))
      // Una sección sin productos a la venta no se enseña
      .filter((s) => s.total > 0);
    if (!secciones.length) return null;
    return { id, nombre: activa.nombre, sub: activa.sub, ruta: activa.ruta, secciones };
  }

  /** Para la página /navidad: nombre y secciones con productos, o que ya terminó. */
  async info(id: string) {
    this.config(id);
    const t = await this.temporada(id);
    if (!t) return { id, activa: false as const };
    return { id, activa: true as const, nombre: t.nombre, sub: t.sub, ruta: t.ruta, secciones: t.secciones.map((s) => ({ id: s.id, nombre: s.nombre, total: s.total })) };
  }

  // ---------- Panel ----------

  /**
   * Cambia la lista entera de la colección por esta (en una transacción).
   * Acepta slug o UUID; una variante se cambia por la principal de su grupo.
   * El puesto de cada producto es su `orden` si viene, o el orden de la lista,
   * contado dentro de su sección.
   */
  async reemplazar(id: string, elementos: ElementoColeccion[]) {
    const config = this.config(id);
    const validas = new Set(config.secciones.map((s) => s.id));
    const malas = elementos.filter((e) => !validas.has(e.seccion));
    if (malas.length) {
      throw new BadRequestException(
        `Sección no válida en: ${malas.slice(0, 5).map((e) => `${e.slug} (${e.seccion})`).join(', ')}. Valen: ${[...validas].join(', ')}.`,
      );
    }
    if (elementos.length > MAX_POR_COLECCION) throw new BadRequestException(`Como mucho ${MAX_POR_COLECCION} productos por colección.`);

    const noEncontrados: string[] = [];
    const elegidos = new Map<string, { seccion: string; orden: number; i: number }>();
    for (const [i, e] of elementos.entries()) {
      const productoId = await this.principalDe(e.slug);
      if (!productoId) {
        noEncontrados.push(e.slug);
        continue;
      }
      // Repetido (o dos variantes del mismo grupo): vale el primero
      if (!elegidos.has(productoId)) elegidos.set(productoId, { seccion: e.seccion, orden: e.orden ?? i, i });
    }
    // Puesto dentro de cada sección: 0, 1, 2...
    const filas = [...elegidos.entries()]
      .sort(([, a], [, b]) => a.orden - b.orden || a.i - b.i)
      .map(([productoId, e]) => ({ productoId, seccion: e.seccion }));
    const contador = new Map<string, number>();
    const datos = filas.map((f) => {
      const n = contador.get(f.seccion) ?? 0;
      contador.set(f.seccion, n + 1);
      return { coleccion: id, productoId: f.productoId, seccion: f.seccion, orden: n };
    });
    await this.prisma.$transaction([
      this.prisma.coleccionProducto.deleteMany({ where: { coleccion: id } }),
      this.prisma.coleccionProducto.createMany({ data: datos }),
    ]);
    return { guardados: datos.length, porSeccion: Object.fromEntries(contador), noEncontrados };
  }

  /** Añade (o mueve de sección) estos productos al final de su sección, sin tocar el resto. */
  async anadir(id: string, productoIds: string[], seccion: string) {
    const config = this.config(id);
    if (!config.secciones.some((s) => s.id === seccion)) throw new BadRequestException(`Sección no válida: ${seccion}.`);
    const ultimo = await this.prisma.coleccionProducto.findFirst({ where: { coleccion: id, seccion }, orderBy: { orden: 'desc' } });
    let orden = (ultimo?.orden ?? -1) + 1;
    for (const productoId of productoIds) {
      await this.prisma.coleccionProducto.upsert({
        where: { coleccion_productoId: { coleccion: id, productoId } },
        create: { coleccion: id, productoId, seccion, orden },
        update: { seccion, orden },
      });
      orden++;
    }
    return productoIds.length;
  }

  /** La variante principal del grupo de un producto (por slug o UUID), o null. */
  private async principalDe(slugOId: string): Promise<string | null> {
    const id = await this.catalogo.resolverId(slugOId);
    if (!id) return null;
    const p = await this.prisma.producto.findUnique({ where: { id }, select: { id: true, grupo: true, principal: true } });
    if (!p) return null;
    if (p.principal || !p.grupo) return p.id;
    const principal = await this.prisma.producto.findFirst({ where: { grupo: p.grupo, principal: true }, select: { id: true } });
    return principal?.id ?? p.id;
  }

  /** Lo que hay en la colección, con el estado de cada producto (solo panel). */
  async verAdmin(id: string) {
    const config = this.config(id);
    const activa = this.activa(id);
    const filas = await this.prisma.coleccionProducto.findMany({
      where: { coleccion: id },
      orderBy: [{ seccion: 'asc' }, { orden: 'asc' }],
      include: { producto: { select: { id: true, slug: true, nombre: true, pvpCent: true, stock: true, activo: true, publicable: true, retirado: true, oculto: true, motivoNoPublicable: true } } },
    });
    return {
      id,
      activa: !!activa,
      faseActual: activa ? { nombre: activa.nombre, secciones: activa.secciones.map((s) => s.id) } : null,
      fases: config.fases,
      secciones: config.secciones.map((s) => {
        const deEsta = filas.filter((f) => f.seccion === s.id);
        return {
          id: s.id,
          nombre: s.nombre,
          asignados: deEsta.length,
          aLaVenta: deEsta.filter((f) => f.producto.activo && f.producto.publicable && !f.producto.retirado && !f.producto.oculto && f.producto.stock > 0).length,
          productos: deEsta.map((f) => ({
            orden: f.orden,
            id: f.producto.id,
            slug: f.producto.slug,
            nombre: f.producto.nombre,
            pvpCent: f.producto.pvpCent,
            stock: f.producto.stock,
            aLaVenta: f.producto.activo && f.producto.publicable && !f.producto.retirado && !f.producto.oculto && f.producto.stock > 0,
            motivoNoPublicable: f.producto.motivoNoPublicable,
            retirado: f.producto.retirado,
          })),
        };
      }),
    };
  }
}
