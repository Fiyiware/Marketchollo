// Panel de administración (por API). Todo exige la cabecera x-admin-token.
// Aquí sí se ven costes, proveedores y márgenes.
import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../common/admin.guard';
import { AjustesService } from '../common/ajustes.service';
import { beneficioUnidad, margenAplicable, resumenBajadaIva } from '../catalogo/precios';
import { beneficioPedido, conIvaDeServicios } from '../pedidos/margen';
import { numeroPedido, PedidosService } from '../pedidos/pedidos.service';
import { PrismaService } from '../prisma/prisma.service';
import { IdProveedor } from '../proveedores/adaptador';
import { ProveedoresService } from '../proveedores/proveedores.service';
import { SincronizacionService } from '../sincronizacion/sincronizacion.service';
import { AjustesDto, MargenDto, ProveedorDto } from './dto/ajustes.dto';
import { IncorporarDto, IncorporarService } from './incorporar';

@Controller('admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ajustes: AjustesService,
    private readonly sincronizacion: SincronizacionService,
    private readonly pedidos: PedidosService,
    private readonly proveedores: ProveedoresService,
    private readonly incorporarSvc: IncorporarService,
  ) {}

  @Get('resumen')
  async resumen() {
    const [ajustes, porEstado, errores, proveedores, pagados, noPublicables, resenasPendientes] = await Promise.all([
      this.ajustes.leer(),
      // Los pedidos de prueba (Stripe en modo test) no cuentan como ventas
      this.prisma.pedido.groupBy({ by: ['estado'], where: { prueba: false }, _count: { _all: true }, _sum: { totalCent: true } }),
      this.prisma.subPedido.count({ where: { estado: 'error' } }),
      this.prisma.proveedor.findMany({
        include: { sincronizaciones: { orderBy: { inicio: 'desc' }, take: 1 }, _count: { select: { productos: { where: { activo: true } } } } },
      }),
      this.prisma.pedido.findMany({
        where: { estado: { notIn: ['pendiente_pago', 'cancelado'] }, prueba: false },
        include: { subpedidos: true },
      }),
      this.prisma.producto.count({ where: { activo: true, publicable: false } }),
      this.prisma.resena.count({ where: { estado: 'pendiente' } }),
    ]);
    const beneficio = pagados.reduce(
      (t, p) => t + beneficioPedido(p.totalCent, conIvaDeServicios(p.subpedidos), ajustes.ivaDeducible).beneficioCent,
      0,
    );
    return {
      pedidos: porEstado.map((e) => ({ estado: e.estado, cuantos: e._count._all, totalCent: e._sum.totalCent ?? 0 })),
      ventasCent: pagados.reduce((t, p) => t + p.totalCent, 0),
      beneficioEstimadoCent: beneficio,
      subpedidosConError: errores,
      // Productos que el proveedor tiene pero no pasan el filtro de rentabilidad
      productosNoPublicables: noPublicables,
      resenasPendientes,
      pedidosDePrueba: await this.prisma.pedido.count({ where: { prueba: true } }),
      proveedores: proveedores.map((p) => ({
        id: p.id,
        activo: p.activo,
        modo: this.proveedores.de(p.id).modo,
        margenPct: p.margenPct,
        envioCent: p.envioCent,
        envioGratisDesdeCent: p.envioGratisDesdeCent,
        productosActivos: p._count.productos,
        ultimaSincronizacion: p.sincronizaciones[0] ?? null,
      })),
      ajustes,
    };
  }

  @Get('pedidos')
  async listarPedidos(@Query('estado') estado?: string, @Query('prueba') prueba?: string) {
    const ajustes = await this.ajustes.leer();
    const pedidos = await this.prisma.pedido.findMany({
      where: { ...(estado ? { estado } : {}), ...(prueba === 'si' ? { prueba: true } : prueba === 'no' ? { prueba: false } : {}) },
      orderBy: { createdAt: 'desc' },
      include: { subpedidos: { include: { lineas: true } } },
      take: 100,
    });
    return pedidos.map((p) => ({
      ...p,
      numero: numeroPedido(p.numero),
      // "prueba": pagado con Stripe en modo test, no se ha mandado a proveedores
      etiqueta: p.prueba ? 'prueba' : null,
      margen: beneficioPedido(p.totalCent, conIvaDeServicios(p.subpedidos), ajustes.ivaDeducible),
    }));
  }

  @Post('subpedidos/:id/reintentar')
  @HttpCode(200)
  async reintentar(@Param('id', ParseUUIDPipe) id: string) {
    const sub = await this.prisma.subPedido.update({
      where: { id },
      data: { intentos: 0 },
    });
    await this.pedidos.enviarAProveedores(sub.pedidoId);
    return this.prisma.subPedido.findUnique({ where: { id } });
  }

  @Get('ajustes')
  leerAjustes() {
    return this.ajustes.leer();
  }

  /** Cambia margen/envío y vuelve a poner precio a todo el catálogo. */
  @Put('ajustes')
  async guardarAjustes(@Body() dto: AjustesDto) {
    const ajustes = await this.ajustes.guardar(dto);
    const recalculados = await this.sincronizacion.recalcularPrecios();
    return { ajustes, recalculados };
  }

  @Put('proveedores/:id')
  async proveedor(@Param('id') id: string, @Body() dto: ProveedorDto) {
    this.proveedores.de(id); // 404 si no existe
    const p = await this.prisma.proveedor.update({ where: { id }, data: dto });
    await this.sincronizacion.recalcularPrecios();
    return p;
  }

  @Post('sincronizar/:proveedor')
  @HttpCode(200)
  sincronizar(@Param('proveedor') proveedor: string) {
    this.proveedores.de(proveedor);
    return this.sincronizacion.sincronizar(proveedor as IdProveedor);
  }

  /** Primera página de Dropea tal cual llega (para ver el formato real). */
  @Get('proveedores/dropea/muestra')
  muestraDropea() {
    return (this.proveedores.de('dropea') as unknown as { muestra: () => Promise<unknown> }).muestra();
  }

  /**
   * Cuántos productos bajan de precio por el IVA real de su proveedor (el 38
   * de Dropea, al 0 %) y cuánto de media. Solo lee: no cambia ningún precio.
   */
  @Get('precios/bajada-iva')
  async bajadaIva() {
    const ajustes = await this.ajustes.leer();
    const margenProveedor = new Map((await this.prisma.proveedor.findMany()).map((p) => [p.id, p.margenPct]));
    const filas = await this.prisma.producto.findMany({
      where: { activo: true, ivaProveedorPct: { not: null, lt: 0.21 } },
      select: { costeCent: true, ivaProveedorPct: true, margenPct: true, proveedorId: true },
    });
    return resumenBajadaIva(
      filas.map((p) => ({
        costeCent: p.costeCent,
        ivaProveedorPct: p.ivaProveedorPct,
        regla: {
          margenPct: margenAplicable(ajustes.margenPct, margenProveedor.get(p.proveedorId), p.margenPct),
          margenMinCent: ajustes.margenMinCent,
          terminacionCent: ajustes.terminacionCent,
        },
      })),
      ajustes.ivaDeducible,
      ajustes,
    );
  }

  @Get('productos')
  async productos(@Query('q') q?: string, @Query('proveedor') proveedor?: string) {
    const ajustes = await this.ajustes.leer();
    const filas = await this.prisma.producto.findMany({
      where: {
        ...(q ? { nombre: { contains: q, mode: 'insensitive' } } : {}),
        ...(proveedor ? { proveedorId: proveedor } : {}),
      },
      orderBy: { nombre: 'asc' },
      take: 200,
    });
    return filas.map((p) => ({
      ...p,
      beneficioUnidadCent: beneficioUnidad(p.pvpCent, p.costeCent, ajustes.ivaDeducible, p.ivaProveedorPct),
    }));
  }

  /**
   * Incorporar productos que el filtro deja fuera solo por el precio mínimo:
   * precio mínimo propio, categoría manual y colección (admin/incorporar.ts).
   * Va antes de productos/:id para que "incorporar" no se tome por un id.
   */
  @Put('productos/incorporar')
  incorporar(@Body() dto: IncorporarDto) {
    return this.incorporarSvc.incorporar(dto);
  }

  @Put('productos/:id')
  async producto(@Param('id', ParseUUIDPipe) id: string, @Body() dto: MargenDto) {
    await this.prisma.producto.update({ where: { id }, data: dto });
    await this.sincronizacion.recalcularPrecios();
    return this.prisma.producto.findUnique({ where: { id } });
  }
}
