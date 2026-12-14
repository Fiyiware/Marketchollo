// El carrito vive en el dispositivo (web o app): así se puede llenar sin
// cuenta, como en cualquier tienda. El servidor solo lo valida y le pone
// precio, para que lo que se enseña y lo que se cobra salgan del mismo sitio.
import { EN_TIENDA } from '../catalogo/catalogo.service';
import { productoPublico } from '../catalogo/vista';
import { imagenParaCliente } from '../imagenes/rutas';
import { imagenPrincipal } from '../imagenes/elegir';
import { Injectable } from '@nestjs/common';
import type { Categoria, Producto } from '@prisma/client';
import { AjustesService } from '../common/ajustes.service';
import { PrismaService } from '../prisma/prisma.service';
import { ProveedoresService } from '../proveedores/proveedores.service';
import { MetodoPago, tarjetaDisponible } from '../pagos/metodos';
import { productosQueCombinan } from './combinan';
import { calcularCarrito, carritoPublico, ContextoCarrito, LineaPedida, ProductoParaCarrito, REGLAS_GRATIS_POR_DEFECTO, ResumenCarrito } from './calculo';

/** Tope de productos que se miran para «Ver todos los que combinan» (un proveedor interno). */
const MAX_CANDIDATOS = 2000;

type FilaProducto = Producto & { categoria: Categoria };

/** Una fila de la base de datos, como la usa el cálculo del carrito. */
export function paraCarrito(p: FilaProducto): ProductoParaCarrito {
  return {
    id: p.id,
    nombre: p.nombre,
    opcion: p.opcion,
    imagen: imagenParaCliente(imagenPrincipal(p), true),
    categoriaId: p.categoriaId,
    categoriaColor: p.categoria.color,
    proveedorId: p.proveedorId,
    subproveedor: p.subproveedor,
    refProveedor: p.refProveedor,
    pvpCent: p.pvpCent,
    costeCent: p.costeCent,
    pesoGramos: p.pesoGramos,
    ivaProveedorPct: p.ivaProveedorPct,
    stock: p.stock,
    // Lo que no pasa el filtro de rentabilidad no se vende, aunque siga en un carrito viejo
    activo: p.activo && p.publicable && !p.retirado && !p.oculto,
    plazoMinDias: p.plazoMinDias,
    plazoMaxDias: p.plazoMaxDias,
  };
}

/** Cómo se pagará el carrito: con tarjeta (el único método desde el 14/12/2026). */
export interface PagoCarrito {
  metodo: MetodoPago;
  /** false: Stripe sin configurar en producción (no se puede pagar) */
  tarjeta: boolean;
  totalCent: number;
}

@Injectable()
export class CarritoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ajustes: AjustesService,
    private readonly proveedores: ProveedoresService,
  ) {}

  async contexto(): Promise<ContextoCarrito> {
    const [ajustes, proveedores] = await Promise.all([this.ajustes.leer(), this.prisma.proveedor.findMany()]);
    return {
      ivaDeducible: ajustes.ivaDeducible,
      // Envío gratis: PVP y beneficio mínimos del filtro de rentabilidad; el
      // margen neto mínimo es el suyo (10 %, REGLAS_GRATIS_POR_DEFECTO)
      reglasGratis: {
        ...REGLAS_GRATIS_POR_DEFECTO,
        pvpMinimoCent: ajustes.pvpMinimoCent,
        beneficioMinimoCent: ajustes.beneficioMinimoCent,
      },
      envios: new Map(
        proveedores.map((p) => [p.id, { nombre: p.nombre, envioCent: p.envioCent, envioGratisDesdeCent: p.envioGratisDesdeCent }]),
      ),
      costeEnvioPaquete: (proveedorId, lineas) => this.proveedores.de(proveedorId).costeEnvio(lineas),
    };
  }

  async calcular(lineas: LineaPedida[]) {
    const ids = [...new Set(lineas.map((l) => l.productoId))];
    const [filas, ctx] = await Promise.all([
      this.prisma.producto.findMany({ where: { id: { in: ids } }, include: { categoria: true } }),
      this.contexto(),
    ]);
    const productos = new Map(filas.map((p) => [p.id, paraCarrito(p)]));
    return { resumen: calcularCarrito(lineas, productos, ctx), ivaDeducible: ctx.ivaDeducible, productos, ctx };
  }

  /**
   * "Añade más a este envío": productos que van en el MISMO paquete (mismo
   * proveedor y almacén), así no se paga otro envío. Uno por paquete. Desde
   * el 14/12/2026, solo los que combinan de verdad (carrito/combinan.ts: sin
   * pasar de 5 kg ni impedir el envío gratis), en orden de más vendidos.
   */
  async sugerencias(r: ResumenCarrito, productos: Map<string, ProductoParaCarrito>, ctx: ContextoCarrito, porPaquete = 6) {
    const enCarrito = r.lineas.map((l) => l.productoId);
    const pedidas = r.lineas.map((l) => ({ productoId: l.productoId, cantidad: l.cantidad }));
    const reglas = ctx.reglasGratis ?? REGLAS_GRATIS_POR_DEFECTO;
    return Promise.all(
      r.paquetes.map(async (p) => {
        const filas = await this.prisma.producto.findMany({
          where: {
            ...EN_TIENDA,
            proveedorId: p.proveedorId,
            subproveedor: p.subproveedor,
            principal: true,
            stock: { gt: 0 },
            pesoGramos: { lte: reglas.pesoMaxGramos },
            id: { notIn: enCarrito },
          },
          include: { categoria: true },
          orderBy: [{ ventas30d: 'desc' }, { ventas: 'desc' }, { id: 'asc' }],
          take: porPaquete * 10,
        });
        const ancla = p.lineas[0]?.productoId;
        const combinan = ancla && productosQueCombinan(pedidas, productos, ctx, ancla, filas.map(paraCarrito));
        const validos = new Set(combinan ? combinan.combinan.map((c) => c.productoId) : []);
        // El orden de siempre (más vendidos), no el de «lo que mejor completa»
        return filas.filter((f) => validos.has(f.id)).slice(0, porPaquete).map(productoPublico);
      }),
    );
  }

  /**
   * «Ver todos los que combinan con este paquete»: TODOS los productos que
   * pueden ir en el paquete de `ancla` (un producto del carrito) sin otro
   * envío, sin pasar de 5 kg y con los que el paquete puede llegar al envío
   * gratis (carrito/combinan.ts). Ordenados por lo bien que completan lo que
   * falta. null si `ancla` no está en el carrito.
   */
  async combinan(lineas: LineaPedida[], ancla: string) {
    const ids = [...new Set(lineas.map((l) => l.productoId))];
    const [filas, ctx] = await Promise.all([
      this.prisma.producto.findMany({ where: { id: { in: ids } }, include: { categoria: true } }),
      this.contexto(),
    ]);
    const productos = new Map(filas.map((p) => [p.id, paraCarrito(p)]));
    const suyo = productos.get(ancla);
    if (!suyo || !lineas.some((l) => l.productoId === ancla)) return null;
    const reglas = ctx.reglasGratis ?? REGLAS_GRATIS_POR_DEFECTO;
    const candidatas = await this.prisma.producto.findMany({
      where: {
        ...EN_TIENDA,
        proveedorId: suyo.proveedorId,
        subproveedor: suyo.subproveedor,
        principal: true,
        stock: { gt: 0 },
        pesoGramos: { lte: reglas.pesoMaxGramos },
        id: { notIn: ids },
      },
      include: { categoria: true, subcategoria: true },
      orderBy: [{ ventas30d: 'desc' }, { ventas: 'desc' }, { id: 'asc' }],
      take: MAX_CANDIDATOS,
    });
    const r = productosQueCombinan(lineas, productos, ctx, ancla, candidatas.map(paraCarrito));
    if (!r) return null;
    const porId = new Map(candidatas.map((c) => [c.id, c]));
    const { sugerencias: _, ...envio } = carritoPublico(r.resumen).envios[r.paquete];
    return {
      paquete: r.paquete,
      envio,
      motivo: r.motivo,
      productos: r.combinan.map((c) => ({
        ...productoPublico(porId.get(c.productoId)!),
        faltaDespuesCent: c.faltaDespuesCent,
        consigueEnvioGratis: c.consigueEnvioGratis,
      })),
    };
  }

  /** Cómo se paga este carrito: con tarjeta, sin recargos. */
  pago(r: ResumenCarrito): PagoCarrito {
    return { metodo: 'tarjeta', tarjeta: tarjetaDisponible(), totalCent: r.totalCent };
  }
}
