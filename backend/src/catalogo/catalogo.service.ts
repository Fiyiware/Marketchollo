import { sinProveedor } from '../common/marca';
import { admiteReembolso, tarjetaDisponible } from '../pagos/contra-reembolso';
import { imagenesParaCliente, imagenParaCliente } from '../imagenes/rutas';
import { imagenesVisibles, imagenPrincipal } from '../imagenes/elegir';
import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AjustesService } from '../common/ajustes.service';
import { PrismaService } from '../prisma/prisma.service';
import { MAX_UNIDADES_POR_LINEA } from '../carrito/calculo';
import { descripcionParaMostrar, descripcionPlana } from './descripcion';
import { precioAntes } from './precios';
import { esUuid, id8DeSlug } from './slug';
import { FichaPublica, productoPublico, ProductoPublico, slugPublico } from './vista';
import { CacheUnica, Candidata, candidatas, FotoCategoria, fotoDeCategoria, minutosCache, PRODUCTOS_POR_CATEGORIA } from './fotos-categoria';
import { origenDeGuardada } from '../imagenes/rutas';

export type Orden = 'relevancia' | 'precio_asc' | 'precio_desc' | 'descuento' | 'valoracion' | 'ventas';

export interface FiltroProductos {
  categoria?: string;
  subcategoria?: string;
  q?: string;
  maxCent?: number;
  orden?: Orden;
  pagina?: number;
  porPagina?: number;
}

export const ORDENES: Record<Orden, Prisma.ProductoOrderByWithRelationInput[]> = {
  // Los que no tienen ninguna foto que se vea, al final (no se ocultan: los revisa el admin)
  relevancia: [{ conImagen: 'desc' }, { ventas30d: 'desc' }, { ventas: 'desc' }, { opiniones: 'desc' }],
  precio_asc: [{ pvpCent: 'asc' }],
  precio_desc: [{ pvpCent: 'desc' }],
  // Ya no hay descuentos que ordenar (sin tachado, ver precios.ts): se acepta
  // por los enlaces antiguos (?orden=descuento) y ordena como relevancia
  descuento: [{ conImagen: 'desc' }, { ventas30d: 'desc' }, { ventas: 'desc' }, { opiniones: 'desc' }],
  valoracion: [{ valoracion: { sort: 'desc', nulls: 'last' } }, { opiniones: 'desc' }],
  // Más vendidos: unidades de los últimos 30 días, y de siempre para desempatar
  ventas: [{ conImagen: 'desc' }, { ventas30d: 'desc' }, { ventas: 'desc' }],
};

/**
 * Lo que se puede enseñar en la tienda: lo tiene el proveedor, pasa el filtro
 * de rentabilidad y el admin no lo ha retirado.
 */
export const EN_TIENDA = { activo: true, publicable: true, retirado: false, oculto: false } as const;

/** Lo mismo para una fila ya leída. */
export const estaEnTienda = (p: { activo: boolean; publicable: boolean; retirado: boolean; oculto: boolean }) =>
  p.activo && p.publicable && !p.retirado && !p.oculto;

/**
 * Las variantes que se enseñan en el selector «Opción». Si el grupo tiene
 * variantes con opción (color-talla), las que vienen sin opción se ocultan:
 * saldrían como «Única» junto a «AZUL - S», «AZUL - M»... (p. ej. una suelta
 * con 1 unidad). La que se está viendo se queda siempre.
 */
export function opcionesVisibles<T extends { id: string; opcion: string | null }>(hermanas: T[], actual: string): T[] {
  const conOpcion = hermanas.some((h) => h.opcion?.trim());
  return conOpcion ? hermanas.filter((h) => h.opcion?.trim() || h.id === actual) : hermanas;
}

@Injectable()
export class CatalogoService {
  // Foto de cada categoría (ver fotos-categoria.ts): por id de categoría
  private readonly cacheFotos = new CacheUnica<Map<string, FotoCategoria>>(() => minutosCache() * 60_000);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ajustes: AjustesService,
  ) {}

  /** Datos de la tienda que enseña la app: envíos de cada proveedor y plazo de devolución. */
  async tienda() {
    const [ajustes, proveedores] = await Promise.all([
      this.ajustes.leer(),
      this.prisma.proveedor.findMany({ where: { activo: true }, orderBy: { envioGratisDesdeCent: 'asc' } }),
    ]);
    return {
      plazoDevolucionDias: ajustes.plazoDevolucionDias,
      // Sin el nombre del proveedor: para el cliente todo lo envía Marketchollo.
      envios: proveedores.map((p) => ({
        envioCent: p.envioCent,
        envioGratisDesdeCent: p.envioGratisDesdeCent,
      })),
      // Cómo se puede pagar (para el checkout y los distintivos "Paga al recibir")
      pagos: {
        tarjeta: tarjetaDisponible(),
        contraReembolso: ajustes.contraReembolso,
        recargoReembolsoCent: ajustes.recargoReembolsoCent,
        reembolsoMaxCent: ajustes.reembolsoMaxCent,
        reembolsoMinCent: ajustes.reembolsoMinCent,
      },
    };
  }

  /**
   * Las categorías con productos, en orden, cada una con sus subcategorías con
   * productos y la foto de su producto más vendido (imagen null: el icono).
   */
  async categorias() {
    const categorias = await this.categoriasSinFoto();
    const fotos = await this.fotosCategorias(categorias.map((c) => c.id));
    return categorias.map((c) => ({ ...c, ...(fotos.get(c.id) ?? { imagen: null, alternativas: [] }) }));
  }

  /**
   * La foto de cada categoría (ver fotos-categoria.ts): la fijada a mano o la
   * primera limpia de sus más vendidos. Guardada un rato en memoria para que
   * sea estable entre cargas; si llega una categoría que no estaba (una
   * nueva), se vuelve a calcular.
   */
  private async fotosCategorias(ids: string[]): Promise<Map<string, FotoCategoria>> {
    const cargar = async () => {
      const { manuales, listas } = await this.candidatasCategorias(ids);
      return new Map(ids.map((id) => [id, fotoDeCategoria(manuales.get(id), listas.get(id) ?? [])]));
    };
    const fotos = await this.cacheFotos.obtener(cargar);
    if (ids.every((id) => fotos.has(id))) return fotos;
    this.cacheFotos.vaciar();
    return this.cacheFotos.obtener(cargar);
  }

  /** Las fotos posibles de cada categoría y la fijada a mano (también para el panel). */
  async candidatasCategorias(ids: string[]): Promise<{ manuales: Map<string, string | null>; listas: Map<string, Candidata[]> }> {
    const [cats, productos] = await Promise.all([
      this.prisma.categoria.findMany({ where: { id: { in: ids } }, select: { id: true, fotoManual: true } }),
      Promise.all(
        ids.map((id) =>
          this.prisma.producto.findMany({
            where: { ...EN_TIENDA, principal: true, stock: { gt: 0 }, categoriaId: id, conImagen: true },
            select: { id: true, nombre: true, imagenes: true, imagenesRotas: true },
            orderBy: [...ORDENES.ventas, { id: 'asc' }],
            take: PRODUCTOS_POR_CATEGORIA,
          }),
        ),
      ),
    ]);
    // Lo medido de cada imagen (texto), de una vez para todas las categorías
    const origenes = [...new Set(productos.flat().flatMap((p) => p.imagenes.map(origenDeGuardada)).filter((o): o is string => !!o))];
    const medidas = origenes.length
      ? await this.prisma.imagen.findMany({ where: { clave: { in: origenes } }, select: { clave: true, texto: true } })
      : [];
    const texto = new Map(medidas.map((m) => [m.clave, m.texto]));
    return {
      manuales: new Map(cats.map((c) => [c.id, c.fotoManual])),
      listas: new Map(ids.map((id, i) => [id, candidatas(productos[i], texto)])),
    };
  }

  /** Olvida las fotos de categoría guardadas (tras fijar una a mano). */
  vaciarFotosCategorias() {
    this.cacheFotos.vaciar();
  }

  private async categoriasSinFoto() {
    const enVenta = { ...EN_TIENDA, principal: true, stock: { gt: 0 } };
    const [categorias, cuentas, cuentasSub] = await Promise.all([
      this.prisma.categoria.findMany({ orderBy: { orden: 'asc' } }),
      this.prisma.producto.groupBy({ by: ['categoriaId'], where: enVenta, _count: { _all: true } }),
      this.prisma.producto.groupBy({ by: ['subcategoriaId'], where: { ...enVenta, subcategoriaId: { not: null } }, _count: { _all: true } }),
    ]);
    const n = new Map(cuentas.map((c) => [c.categoriaId, c._count._all]));
    const nSub = new Map(cuentasSub.map((c) => [c.subcategoriaId, c._count._all]));
    return categorias
      .filter((c) => !c.padreId)
      .map((c) => ({
        id: c.id,
        nombre: c.nombre,
        color: c.color,
        productos: n.get(c.id) ?? 0,
        subcategorias: categorias
          .filter((s) => s.padreId === c.id && (nSub.get(s.id) ?? 0) > 0)
          .map((s) => ({ id: s.id, nombre: s.nombre, productos: nSub.get(s.id) ?? 0 })),
      }))
      .filter((c) => c.productos > 0)
      // "Otros chollos" siempre al final
      .sort((a, b) => Number(a.id === 'otros') - Number(b.id === 'otros'));
  }

  async listar(f: FiltroProductos): Promise<{ productos: ProductoPublico[]; total: number; pagina: number }> {
    const porPagina = Math.min(Math.max(f.porPagina ?? 24, 1), 60);
    const pagina = Math.max(f.pagina ?? 1, 1);
    const where: Prisma.ProductoWhereInput = {
      ...EN_TIENDA,
      principal: true,
      stock: { gt: 0 },
      ...(f.categoria ? { categoriaId: f.categoria } : {}),
      ...(f.subcategoria ? { subcategoriaId: f.subcategoria } : {}),
      ...(f.maxCent ? { pvpCent: { lte: f.maxCent } } : {}),
      ...(f.q?.trim()
        ? {
            OR: [
              { nombre: { contains: f.q.trim(), mode: 'insensitive' } },
              { categoria: { nombre: { contains: f.q.trim(), mode: 'insensitive' } } },
              { subcategoria: { nombre: { contains: f.q.trim(), mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const [filas, total] = await Promise.all([
      this.prisma.producto.findMany({
        where,
        include: { categoria: true, subcategoria: true },
        orderBy: [...ORDENES[f.orden ?? 'relevancia'], { id: 'asc' }],
        skip: (pagina - 1) * porPagina,
        take: porPagina,
      }),
      this.prisma.producto.count({ where }),
    ]);
    return { productos: filas.map(productoPublico), total, pagina };
  }

  /**
   * Portada: chollos (por relevancia: no hay descuentos), lo más vendido, "menos de 10 €"
   * y las categorías con la foto de su producto más vendido (para la fila de
   * categorías del inicio; null si ninguno tiene foto que se vea).
   */
  async portada() {
    const [chollos, masVendidos, baratos, categorias] = await Promise.all([
      this.listar({ orden: 'relevancia', porPagina: 12 }),
      this.listar({ orden: 'ventas', porPagina: 12 }),
      this.listar({ orden: 'ventas', maxCent: 1000, porPagina: 12 }),
      this.categorias(),
    ]);
    return {
      chollos: chollos.productos,
      masVendidos: masVendidos.productos,
      baratos: baratos.productos,
      // Cada una con la foto de su más vendido (la misma que en Categorías)
      categorias,
    };
  }

  /**
   * El id de un producto a partir de lo que llega en la URL: su UUID (enlaces
   * antiguos) o su slug. Un slug con el nombre cambiado o en mayúsculas también
   * vale mientras lleve los 8 primeros caracteres del id. null si no existe.
   */
  async resolverId(idOSlug: string): Promise<string | null> {
    const valor = (idOSlug ?? '').trim();
    if (!valor || valor.length > 200) return null;
    if (esUuid(valor)) {
      const p = await this.prisma.producto.findUnique({ where: { id: valor.toLowerCase() }, select: { id: true } });
      return p?.id ?? null;
    }
    const slug = valor.toLowerCase();
    const exacto = await this.prisma.producto.findUnique({ where: { slug }, select: { id: true } });
    if (exacto) return exacto.id;
    const id8 = id8DeSlug(slug);
    if (!id8) return null;
    const candidatos = await this.prisma.producto.findMany({ where: { id: { startsWith: id8 } }, select: { id: true }, take: 2 });
    // Dos productos con los mismos 8 primeros: no se adivina
    return candidatos.length === 1 ? candidatos[0].id : null;
  }

  async ficha(idOSlug: string): Promise<FichaPublica> {
    const id = await this.resolverId(idOSlug);
    if (!id) throw new NotFoundException('Este producto ya no está disponible.');
    const p = await this.prisma.producto.findUnique({ where: { id }, include: { categoria: true, subcategoria: true, proveedor: true } });
    if (!p || !p.publicable || p.retirado || p.oculto) throw new NotFoundException('Este producto ya no está disponible.');
    const hermanas = p.grupo
      ? await this.prisma.producto.findMany({
          where: { grupo: p.grupo, ...EN_TIENDA },
          // En el orden del proveedor (S, M, L…): sus ids de variante van en orden de alta
          orderBy: [{ refProveedor: 'asc' }],
        })
      : [p];
    const bloques = descripcionParaMostrar(p.descripcion, p.nombre);
    const publico = productoPublico(p);
    const ajustes = await this.ajustes.leer();
    return {
      ...publico,
      descripcion: descripcionPlana(bloques),
      descripcionBloques: bloques,
      // La galería sin las rotas (y en orden)
      imagenes: imagenesParaCliente(imagenesVisibles(p)),
      opcion: p.opcion && sinProveedor(p.opcion),
      // Distintivo "Paga al recibir"
      pagoAlRecibir: ajustes.contraReembolso && admiteReembolso(p.proveedorId) && p.pvpCent <= ajustes.reembolsoMaxCent,
      maxCantidad: publico.disponible ? Math.min(p.stock, MAX_UNIDADES_POR_LINEA) : 0,
      envio: {
        envioCent: p.proveedor.envioCent,
        envioGratisDesdeCent: p.proveedor.envioGratisDesdeCent,
      },
      opciones: opcionesVisibles(hermanas, p.id)
        .map((h) => ({
          id: h.id,
          slug: slugPublico(h),
          opcion: h.opcion && sinProveedor(h.opcion),
          precioCent: h.pvpCent,
          antesCent: precioAntes(h.pvpCent, null),
          disponible: h.stock > 0,
          imagen: imagenParaCliente(imagenPrincipal(h), true),
        })),

    };
  }
}
