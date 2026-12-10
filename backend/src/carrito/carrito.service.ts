// El carrito vive en el dispositivo (web o app): así se puede llenar sin
// cuenta, como en cualquier tienda. El servidor solo lo valida y le pone
// precio, para que lo que se enseña y lo que se cobra salgan del mismo sitio.
import { Injectable } from '@nestjs/common';
import { AjustesService } from '../common/ajustes.service';
import { PrismaService } from '../prisma/prisma.service';
import { calcularCarrito, LineaPedida, ProductoParaCarrito } from './calculo';

@Injectable()
export class CarritoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ajustes: AjustesService,
  ) {}

  async calcular(lineas: LineaPedida[]) {
    const ids = [...new Set(lineas.map((l) => l.productoId))];
    const [filas, ajustes] = await Promise.all([
      this.prisma.producto.findMany({ where: { id: { in: ids } }, include: { categoria: true } }),
      this.ajustes.leer(),
    ]);
    const productos = new Map<string, ProductoParaCarrito>(
      filas.map((p) => [
        p.id,
        {
          id: p.id,
          nombre: p.nombre,
          opcion: p.opcion,
          imagen: p.imagenes[0] ?? null,
          categoriaId: p.categoriaId,
          categoriaColor: p.categoria.color,
          proveedorId: p.proveedorId,
          subproveedor: p.subproveedor,
          refProveedor: p.refProveedor,
          pvpCent: p.pvpCent,
          costeCent: p.costeCent,
          pesoGramos: p.pesoGramos,
          stock: p.stock,
          activo: p.activo,
          plazoMinDias: p.plazoMinDias,
          plazoMaxDias: p.plazoMaxDias,
        },
      ]),
    );
    return calcularCarrito(lineas, productos, ajustes);
  }
}
