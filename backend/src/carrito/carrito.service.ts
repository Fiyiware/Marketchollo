// El carrito vive en el dispositivo (web o app): así se puede llenar sin
// cuenta, como en cualquier tienda. El servidor solo lo valida y le pone
// precio, para que lo que se enseña y lo que se cobra salgan del mismo sitio.
import { EN_TIENDA } from '../catalogo/catalogo.service';
import { productoPublico } from '../catalogo/vista';
import { imagenParaCliente } from '../imagenes/rutas';
import { imagenPrincipal } from '../imagenes/elegir';
import { Injectable } from '@nestjs/common';
import { AjustesService } from '../common/ajustes.service';
import { PrismaService } from '../prisma/prisma.service';
import { ProveedoresService } from '../proveedores/proveedores.service';
import { evaluarReembolso, EvaluacionReembolso, MetodoPago, tarjetaDisponible } from '../pagos/contra-reembolso';
import { calcularCarrito, ContextoCarrito, LineaPedida, ProductoParaCarrito, REGLAS_GRATIS_POR_DEFECTO, ResumenCarrito } from './calculo';

/** Cómo se pagará el carrito: método elegido, si se puede y cuánto. */
export interface PagoCarrito {
  metodo: MetodoPago;
  tarjeta: boolean;
  contraReembolso: EvaluacionReembolso;
  /** Recargo del método elegido (solo contra reembolso) */
  recargoCent: number;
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
      // Envío gratis: los mismos umbrales que el filtro de rentabilidad
      reglasGratis: {
        ...REGLAS_GRATIS_POR_DEFECTO,
        pvpMinimoCent: ajustes.pvpMinimoCent,
        beneficioMinimoCent: ajustes.beneficioMinimoCent,
        margenNetoMinimoPct: ajustes.margenNetoMinimoPct,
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
    const productos = new Map<string, ProductoParaCarrito>(
      filas.map((p) => [
        p.id,
        {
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
        },
      ]),
    );
    return { resumen: calcularCarrito(lineas, productos, ctx), ivaDeducible: ctx.ivaDeducible };
  }

  /**
   * "Añade más a este envío": productos que van en el MISMO paquete (mismo
   * proveedor y almacén), así no se paga otro envío. Uno por paquete.
   */
  async sugerencias(r: ResumenCarrito, porPaquete = 6) {
    const enCarrito = r.lineas.map((l) => l.productoId);
    return Promise.all(
      r.paquetes.map(async (p) => {
        const filas = await this.prisma.producto.findMany({
          where: {
            ...EN_TIENDA,
            proveedorId: p.proveedorId,
            subproveedor: p.subproveedor,
            principal: true,
            stock: { gt: 0 },
            id: { notIn: enCarrito },
          },
          include: { categoria: true },
          orderBy: [{ ventas30d: 'desc' }, { ventas: 'desc' }],
          take: porPaquete,
        });
        return filas.map(productoPublico);
      }),
    );
  }

  /** Métodos de pago para este carrito. Sin método pedido: tarjeta si la hay; si no, al recibir. */
  async pago(r: ResumenCarrito, pedido?: MetodoPago): Promise<PagoCarrito> {
    const a = await this.ajustes.leer();
    const contraReembolso = evaluarReembolso(r, {
      activo: a.contraReembolso,
      recargoCent: a.recargoReembolsoCent,
      maxCent: a.reembolsoMaxCent,
      minCent: a.reembolsoMinCent,
      ivaDeducible: a.ivaDeducible,
    });
    const tarjeta = tarjetaDisponible();
    const metodo: MetodoPago = pedido ?? (tarjeta ? 'tarjeta' : 'contra_reembolso');
    const recargoCent = metodo === 'contra_reembolso' && contraReembolso.disponible ? contraReembolso.recargoCent : 0;
    return { metodo, tarjeta, contraReembolso, recargoCent, totalCent: r.totalCent + recargoCent };
  }
}
