// El carrito vive en el dispositivo (web o app): así se puede llenar sin
// cuenta, como en cualquier tienda. El servidor solo lo valida y le pone
// precio, para que lo que se enseña y lo que se cobra salgan del mismo sitio.
import { imagenParaCliente } from '../imagenes/rutas';
import { Injectable } from '@nestjs/common';
import { AjustesService } from '../common/ajustes.service';
import { PrismaService } from '../prisma/prisma.service';
import { ProveedoresService } from '../proveedores/proveedores.service';
import { calcularCarrito, ContextoCarrito, LineaPedida, ProductoParaCarrito } from './calculo';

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
          imagen: imagenParaCliente(p.imagenes[0]),
          categoriaId: p.categoriaId,
          categoriaColor: p.categoria.color,
          proveedorId: p.proveedorId,
          subproveedor: p.subproveedor,
          refProveedor: p.refProveedor,
          pvpCent: p.pvpCent,
          costeCent: p.costeCent,
          pesoGramos: p.pesoGramos,
          stock: p.stock,
          // Lo que no pasa el filtro de rentabilidad no se vende, aunque siga en un carrito viejo
          activo: p.activo && p.publicable && !p.retirado,
          plazoMinDias: p.plazoMinDias,
          plazoMaxDias: p.plazoMaxDias,
        },
      ]),
    );
    return { resumen: calcularCarrito(lineas, productos, ctx), ivaDeducible: ctx.ivaDeducible };
  }
}
