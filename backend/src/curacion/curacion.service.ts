// Curación del catálogo: "Más vendido", incidencias y panel de rendimiento.
// (El filtro de rentabilidad va en la sincronización; las reseñas en
// resenas.service.ts.) Ver docs/curacion-catalogo.md.
import { comparaMercado } from './ocultar';
import { imagenParaCliente, origenDeGuardada } from '../imagenes/rutas';
import { imagenesVisibles, imagenPrincipal } from '../imagenes/elegir';
import { analizarDuplicados, faltasDeOrtografia, motivosFotos } from './catalogo-limpio';
import { Injectable, Logger, NotFoundException, OnApplicationBootstrap } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import { descripcionParaMostrar, pistasDeVendedor } from '../catalogo/descripcion';
import { beneficioUnidad, margenAplicable } from '../catalogo/precios';
import { AjustesService } from '../common/ajustes.service';
import { PrismaService } from '../prisma/prisma.service';
import { leerIncidenciaDropea } from './incidencia-dropea';
import { claveGrupo, masVendidos, sumarPorGrupo } from './mas-vendidos';
import { DIA_MS, diasEntre, motivosRevision } from './revision';
import { claveDuplicado, motivosCalidad } from './calidad';
import { motivosEnvioMargen } from './envio-margen';

/** Pedidos que cuentan como venta: pagados y no cancelados. */
const VENDIDO = (desde: Date): Prisma.LineaPedidoWhereInput => ({
  subPedido: {
    estado: { not: 'cancelado' },
    pedido: { pagadoEn: { gte: desde }, estado: { notIn: ['pendiente_pago', 'cancelado'] }, prueba: false },
  },
});

export type OrdenRendimiento = 'revisar' | 'ventas' | 'nota' | 'incidencias' | 'sin_vender';

export interface FilaRendimiento {
  id: string;
  nombre: string;
  proveedorId: string;
  categoriaId: string;
  subcategoriaId: string | null;
  // La ha fijado el admin (la sincronización no la pisa)
  categoriaManual: boolean;
  categoriaProveedor: string | null;
  imagen: string | null;
  pvpCent: number;
  costeCent: number;
  beneficioUnidadCent: number;
  activo: boolean;
  publicable: boolean;
  motivoNoPublicable: string | null;
  publicarSiempre: boolean;
  retirado: boolean;
  // Caso grave oculto sin pasar por el panel (curacion/ocultar.ts)
  oculto: boolean;
  motivoOculto: string | null;
  precioMercadoCent: number | null;
  precioMercadoFuente: string | null;
  masVendido: boolean;
  ventas30d: number;
  ventas90d: number;
  ventasTotales: number;
  notaMedia: number | null;
  resenas: number;
  resenasPendientes: number;
  incidencias90d: number;
  devoluciones90d: number;
  ultimaVentaEn: Date | null;
  diasSinVender: number;
  revisar: boolean;
  motivos: string[];
  revisionPospuestaHasta: Date | null;
}

@Injectable()
export class CuracionService implements OnApplicationBootstrap {
  private readonly logger = new Logger(CuracionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ajustes: AjustesService,
  ) {}

  onApplicationBootstrap() {
    if (process.env.SINCRONIZAR_AL_ARRANCAR === 'false') return;
    void this.actualizarVentas().catch((e) => this.logger.error(`Más vendidos: ${(e as Error).message}`));
  }

  /**
   * Unidades de los últimos 30 días por producto (sumando variantes) y el
   * distintivo "Más vendido". Cada hora y después de cada pago.
   */
  @Cron(process.env.MAS_VENDIDOS_CRON || '0 5 * * * *', { name: 'mas-vendidos' })
  async actualizarVentas(ahora = new Date()): Promise<{ conVentas: number; masVendidos: number }> {
    const ajustes = await this.ajustes.leer();
    const lineas = await this.prisma.lineaPedido.findMany({
      where: VENDIDO(new Date(ahora.getTime() - 30 * DIA_MS)),
      select: { cantidad: true, producto: { select: { id: true, grupo: true, categoriaId: true } } },
    });
    const ventas = sumarPorGrupo(lineas);
    const top = masVendidos(ventas, ajustes.masVendidoMinUnidades, ajustes.masVendidoTopCategoria);
    const porGrupo = (clave: string): Prisma.ProductoWhereInput => ({ OR: [{ grupo: clave }, { id: clave, grupo: null }] });

    await this.prisma.$transaction([
      this.prisma.producto.updateMany({
        where: { OR: [{ ventas30d: { gt: 0 } }, { masVendido: true }] },
        data: { ventas30d: 0, masVendido: false },
      }),
      ...ventas.map((v) =>
        this.prisma.producto.updateMany({
          where: porGrupo(v.clave),
          data: { ventas30d: v.unidades, masVendido: top.has(v.clave) },
        }),
      ),
    ]);
    return { conVentas: ventas.length, masVendidos: top.size };
  }

  // ---------- Incidencias ----------

  /** Webhook issue.* de Dropea. Apunta una incidencia por producto afectado. */
  async incidenciaDropea(tema: string, cuerpo: unknown) {
    const inc = leerIncidenciaDropea(cuerpo, tema);
    if (tema !== 'issue.created') {
      // Cambio de estado o resuelta: se actualiza lo que ya teníamos
      if (inc.refProveedor && inc.estado) {
        await this.prisma.incidencia.updateMany({
          where: { origen: 'dropea', refProveedor: inc.refProveedor },
          data: { estado: inc.estado },
        });
      }
      return;
    }
    if (inc.refProveedor) {
      const ya = await this.prisma.incidencia.count({ where: { origen: 'dropea', refProveedor: inc.refProveedor } });
      if (ya) return;
    }
    const sub = inc.refPedido
      ? await this.prisma.subPedido.findFirst({
          where: { proveedorId: 'dropea', refProveedor: inc.refPedido },
          include: { lineas: { include: { producto: { select: { id: true, refProveedor: true } } } } },
        })
      : null;
    // Si dice qué variantes, solo esas; si no, todos los productos del paquete
    // (un paquete de un solo producto es lo normal en Dropea).
    let productos = sub?.lineas.map((l) => l.producto) ?? [];
    const concretos = productos.filter((p) => inc.refVariantes.includes(p.refProveedor));
    if (concretos.length) productos = concretos;
    if (!productos.length && inc.refVariantes.length) {
      productos = await this.prisma.producto.findMany({
        where: { proveedorId: 'dropea', refProveedor: { in: inc.refVariantes } },
        select: { id: true, refProveedor: true },
      });
    }
    const base = {
      origen: 'dropea',
      refProveedor: inc.refProveedor,
      refPedido: inc.refPedido,
      subPedidoId: sub?.id ?? null,
      tipo: inc.tipo,
      esDevolucion: inc.esDevolucion,
      estado: inc.estado ?? 'abierta',
      descripcion: inc.descripcion,
    };
    if (!productos.length) {
      this.logger.warn(`Incidencia de Dropea ${inc.refProveedor ?? '?'} sin producto reconocible (pedido ${inc.refPedido ?? '?'})`);
      await this.prisma.incidencia.create({ data: base });
      return;
    }
    await this.prisma.incidencia.createMany({ data: productos.map((p) => ({ ...base, productoId: p.id })) });
  }

  /** Incidencia o devolución apuntada a mano por el admin (un correo de un cliente...). */
  async incidenciaManual(d: { productoId: string; tipo?: string; esDevolucion?: boolean; descripcion?: string }) {
    const p = await this.prisma.producto.findUnique({ where: { id: d.productoId }, select: { id: true } });
    if (!p) throw new NotFoundException('Producto no encontrado.');
    return this.prisma.incidencia.create({
      data: {
        origen: 'manual',
        productoId: d.productoId,
        tipo: d.tipo ?? (d.esDevolucion ? 'devolucion' : 'incidencia'),
        esDevolucion: d.esDevolucion ?? false,
        descripcion: d.descripcion ?? null,
      },
    });
  }

  incidencias(productoId?: string) {
    return this.prisma.incidencia.findMany({
      where: productoId ? { productoId } : {},
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: { producto: { select: { nombre: true } } },
    });
  }

  // ---------- Panel de rendimiento ----------

  /**
   * Una fila por producto (las variantes juntas): ventas, nota, incidencias,
   * días sin vender y si está "para revisar". No cambia nada.
   */
  async rendimiento(
    f: { revisar?: boolean; orden?: OrdenRendimiento; q?: string; proveedor?: string; categoria?: string; motivo?: string; pagina?: number; porPagina?: number },
    ahora = new Date(),
  ) {
    const ajustes = await this.ajustes.leer();
    const hace90 = new Date(ahora.getTime() - 90 * DIA_MS);

    const [productos, lineas90, resenas, pendientes, incidencias] = await Promise.all([
      this.prisma.producto.findMany({
        where: {
          activo: true,
          ...(f.proveedor ? { proveedorId: f.proveedor } : {}),
          ...(f.categoria ? { OR: [{ categoriaId: f.categoria }, { subcategoriaId: f.categoria }] } : {}),
          ...(f.q ? { nombre: { contains: f.q, mode: 'insensitive' } } : {}),
        },
        select: {
          id: true, grupo: true, principal: true, nombre: true, proveedorId: true, categoriaId: true, imagenes: true,
          imagenesRotas: true, conImagen: true, refProveedor: true, nombreProveedor: true, subcategoriaId: true,
          categoriaManualId: true, categoriaProveedor: true, categoriaDudosa: true, descripcion: true,
          pvpCent: true, costeCent: true, activo: true, publicable: true, motivoNoPublicable: true, publicarSiempre: true, retirado: true,
          oculto: true, motivoOculto: true, precioMercadoCent: true, precioMercadoFuente: true,
          masVendido: true, ventas30d: true, ventas: true, ultimaVentaEn: true, createdAt: true, revisionPospuestaHasta: true,
          pesoGramos: true, pesoSinDato: true, ivaProveedorPct: true, vistoEn: true, margenPct: true,
        },
      }),
      this.prisma.lineaPedido.findMany({
        where: VENDIDO(hace90),
        select: { cantidad: true, productoId: true },
      }),
      this.prisma.resena.groupBy({
        by: ['grupoClave'],
        where: { estado: 'aprobada' },
        _avg: { estrellas: true },
        _count: { _all: true },
      }),
      this.prisma.resena.groupBy({ by: ['grupoClave'], where: { estado: 'pendiente' }, _count: { _all: true } }),
      this.prisma.incidencia.findMany({
        where: { createdAt: { gte: hace90 }, productoId: { not: null } },
        select: { productoId: true, esDevolucion: true },
      }),
    ]);

    // Todo se suma por grupo; la fila la da la variante principal.
    const claveDe = new Map(productos.map((p) => [p.id, claveGrupo(p)]));
    const sumar = (m: Map<string, number>, k: string | undefined, n: number) => k && m.set(k, (m.get(k) ?? 0) + n);
    const ventas90 = new Map<string, number>();
    for (const l of lineas90) sumar(ventas90, claveDe.get(l.productoId), l.cantidad);
    const ventasTot = new Map<string, number>();
    const ultima = new Map<string, Date>();
    for (const p of productos) {
      const k = claveGrupo(p);
      sumar(ventasTot, k, p.ventas);
      if (p.ultimaVentaEn && (!ultima.get(k) || p.ultimaVentaEn > ultima.get(k)!)) ultima.set(k, p.ultimaVentaEn);
    }
    const inc90 = new Map<string, number>();
    const dev90 = new Map<string, number>();
    for (const i of incidencias) {
      sumar(inc90, claveDe.get(i.productoId!), 1);
      if (i.esDevolucion) sumar(dev90, claveDe.get(i.productoId!), 1);
    }
    const notas = new Map(resenas.map((r) => [r.grupoClave, { media: r._avg.estrellas, n: r._count._all }]));
    const pend = new Map(pendientes.map((r) => [r.grupoClave, r._count._all]));

    // Fichas distintas con el mismo nombre (posibles duplicados): una por grupo
    const porNombre = new Map<string, Set<string>>();
    for (const p of productos) {
      if (!p.publicable || p.retirado || p.oculto) continue;
      const k = claveDuplicado(p.nombre);
      porNombre.set(k, (porNombre.get(k) ?? new Set()).add(claveGrupo(p)));
    }

    // Fotos (huella y texto de la principal) para duplicados por foto y fotos con mucho texto
    const origenDe = (p: (typeof productos)[number]) => origenDeGuardada(imagenPrincipal(p) ?? '') ?? '';
    const medidas = new Map(
      (
        await this.prisma.imagen.findMany({
          where: { clave: { in: productos.filter((p) => p.principal).map(origenDe).filter(Boolean) } },
          select: { clave: true, texto: true, huella: true },
        })
      ).map((i) => [i.clave, i]),
    );
    const enVenta = new Map<string, (typeof productos)[number]>();
    for (const p of productos) {
      if (!p.publicable || p.retirado || p.oculto) continue;
      if (p.principal || !enVenta.has(claveGrupo(p))) enVenta.set(claveGrupo(p), p);
    }
    const { marcas: marcasDuplicado } = analizarDuplicados(
      [...enVenta.entries()].map(([clave, p]) => ({ clave, nombre: p.nombre, pvpCent: p.pvpCent, huella: medidas.get(origenDe(p))?.huella ?? null })),
    );

    const margenProveedor = new Map(
      (await this.prisma.proveedor.findMany({ select: { id: true, margenPct: true } })).map((x) => [x.id, x.margenPct]),
    );
    const vistos = new Set<string>();
    const filas: FilaRendimiento[] = [];
    // Primero las principales, para que cada grupo salga con su variante principal
    for (const p of [...productos].sort((a, b) => Number(b.principal) - Number(a.principal))) {
      const k = claveGrupo(p);
      if (vistos.has(k)) continue;
      vistos.add(k);
      const nota = notas.get(k);
      const notaMedia = nota?.media != null ? Math.round(nota.media * 10) / 10 : null;
      const ultimaVentaEn = ultima.get(k) ?? null;
      const diasSinVender = diasEntre(ultimaVentaEn ?? p.createdAt, ahora);
      const metricas = {
        notaMedia,
        resenas: nota?.n ?? 0,
        incidencias90d: inc90.get(k) ?? 0,
        unidades90d: ventas90.get(k) ?? 0,
        diasSinVender,
        sinImagen: !p.conImagen,
      };
      const motivos = [
        ...motivosRevision(metricas, ajustes),
        ...motivosCalidad({ ...p, mismoNombre: porNombre.get(claveDuplicado(p.nombre))?.size ?? 1 }),
        // Por encima del precio de referencia del mercado que apuntó el admin
        ...(comparaMercado(p) ? [comparaMercado(p)!.texto] : []),
        // Catálogo que se limpia solo: fotos, duplicados por foto o nombre, ortografía
        ...motivosFotos(imagenesVisibles(p).length, medidas.get(origenDe(p))?.texto),
        ...(marcasDuplicado.get(k) ?? []),
        ...faltasDeOrtografia(p.nombre).map((f) => `Posible falta de ortografía: ${f}`),
        // Envío y margen: sin peso, precio desactualizado, pierde dinero
        ...motivosEnvioMargen(p, {
          regla: {
            margenPct: margenAplicable(ajustes.margenPct, margenProveedor.get(p.proveedorId), p.margenPct),
            margenMinCent: ajustes.margenMinCent,
            terminacionCent: ajustes.terminacionCent,
          },
          ivaDeducible: ajustes.ivaDeducible,
          ahora,
          minimos: ajustes,
        }),
      ];
      const pospuesto = !!p.revisionPospuestaHasta && p.revisionPospuestaHasta > ahora;
      filas.push({
        id: p.id,
        nombre: p.nombre,
        proveedorId: p.proveedorId,
        categoriaId: p.categoriaId,
        subcategoriaId: p.subcategoriaId,
        categoriaManual: !!p.categoriaManualId,
        categoriaProveedor: p.categoriaProveedor,
        imagen: imagenParaCliente(imagenPrincipal(p), true),
        pvpCent: p.pvpCent,
        costeCent: p.costeCent,
        beneficioUnidadCent: beneficioUnidad(p.pvpCent, p.costeCent, ajustes.ivaDeducible, p.ivaProveedorPct),
        activo: p.activo,
        publicable: p.publicable,
        motivoNoPublicable: p.motivoNoPublicable,
        publicarSiempre: p.publicarSiempre,
        retirado: p.retirado,
        oculto: p.oculto,
        motivoOculto: p.motivoOculto,
        precioMercadoCent: p.precioMercadoCent,
        precioMercadoFuente: p.precioMercadoFuente,
        masVendido: p.masVendido,
        ventas30d: p.ventas30d,
        ventas90d: metricas.unidades90d,
        ventasTotales: ventasTot.get(k) ?? 0,
        notaMedia,
        resenas: metricas.resenas,
        resenasPendientes: pend.get(k) ?? 0,
        incidencias90d: metricas.incidencias90d,
        devoluciones90d: dev90.get(k) ?? 0,
        ultimaVentaEn,
        diasSinVender,
        revisar: motivos.length > 0 && !pospuesto,
        motivos,
        revisionPospuestaHasta: pospuesto ? p.revisionPospuestaHasta : null,
      });
    }

    const motivo = f.motivo ? normalizarTexto(f.motivo) : null;
    const lista = filas.filter(
      (x) => (!f.revisar || x.revisar) && (!motivo || x.motivos.some((m) => normalizarTexto(m).includes(motivo))),
    );
    lista.sort(ORDEN_PANEL[f.orden ?? 'revisar']);
    const porPagina = Math.min(Math.max(f.porPagina ?? 50, 1), 200);
    const pagina = Math.max(f.pagina ?? 1, 1);
    return {
      total: lista.length,
      paraRevisar: filas.filter((x) => x.revisar).length,
      pagina,
      productos: lista.slice((pagina - 1) * porPagina, pagina * porPagina),
      umbrales: {
        revisarNotaMax: ajustes.revisarNotaMax,
        revisarNotaMinResenas: ajustes.revisarNotaMinResenas,
        revisarIncidenciasMin: ajustes.revisarIncidenciasMin,
        revisarIncidenciasPct: ajustes.revisarIncidenciasPct,
        revisarDiasSinVenta: ajustes.revisarDiasSinVenta,
      },
    };
  }

  /** El admin decide: posponer el aviso, publicar aunque no pase el filtro, o retirarlo de la tienda. */
  /**
   * Escaneo de todo el catálogo publicado: fichas cuya descripción, tal como
   * la ve el cliente (ya filtrada), aún tiene palabras sospechosas. Sirve para
   * encontrar plantillas de vendedor nuevas. Solo lee: no cambia nada.
   */
  async escanearDescripciones() {
    const productos = await this.prisma.producto.findMany({
      where: { activo: true, publicable: true, retirado: false, oculto: false },
      select: { id: true, nombre: true, descripcion: true },
      orderBy: { nombre: 'asc' },
    });
    const conPistas = productos
      .map((p) => ({ id: p.id, nombre: p.nombre, pistas: pistasDeVendedor(descripcionParaMostrar(p.descripcion ?? '', p.nombre)) }))
      .filter((p) => p.pistas.length);
    return { revisados: productos.length, conPistas: conPistas.length, productos: conPistas };
  }

  async decidir(
    id: string,
    d: { posponerDias?: number; publicarSiempre?: boolean; retirado?: boolean; precioMercadoCent?: number | null; precioMercadoFuente?: string | null },
  ) {
    const p = await this.prisma.producto.findUnique({ where: { id }, select: { id: true, grupo: true } });
    if (!p) throw new NotFoundException('Producto no encontrado.');
    const data: Prisma.ProductoUpdateManyMutationInput = {};
    if (d.posponerDias !== undefined) {
      data.revisionPospuestaHasta = d.posponerDias > 0 ? new Date(Date.now() + d.posponerDias * DIA_MS) : null;
    }
    if (d.publicarSiempre !== undefined) data.publicarSiempre = d.publicarSiempre;
    if (d.retirado !== undefined) data.retirado = d.retirado;
    if (d.precioMercadoCent !== undefined) {
      data.precioMercadoCent = d.precioMercadoCent || null;
      data.precioMercadoFuente = d.precioMercadoCent ? d.precioMercadoFuente?.trim() || null : null;
    }
    // A todo el grupo: las variantes de un producto van juntas
    await this.prisma.producto.updateMany({ where: p.grupo ? { grupo: p.grupo } : { id }, data });
  }
}

const ORDEN_PANEL: Record<OrdenRendimiento, (a: FilaRendimiento, b: FilaRendimiento) => number> = {
  revisar: (a, b) =>
    Number(b.revisar) - Number(a.revisar) || b.motivos.length - a.motivos.length || b.incidencias90d - a.incidencias90d ||
    (a.notaMedia ?? 6) - (b.notaMedia ?? 6) || b.diasSinVender - a.diasSinVender,
  ventas: (a, b) => b.ventas30d - a.ventas30d || b.ventasTotales - a.ventasTotales,
  nota: (a, b) => (a.notaMedia ?? 6) - (b.notaMedia ?? 6) || b.resenas - a.resenas,
  incidencias: (a, b) => b.incidencias90d - a.incidencias90d,
  sin_vender: (a, b) => b.diasSinVender - a.diasSinVender,
};

function normalizarTexto(t: string) {
  return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}
