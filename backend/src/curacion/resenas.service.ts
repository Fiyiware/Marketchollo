// Reseñas: solo de clientes con un pedido ENTREGADO de ese producto (o de
// otra variante del mismo), una por cliente y producto, y moderadas: no se
// ven hasta que el admin las aprueba. La nota media y el número de opiniones
// de la ficha salen de las aprobadas.
import { imagenParaCliente } from '../imagenes/rutas';
import { imagenPrincipal } from '../imagenes/elegir';
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { claveGrupo } from './mas-vendidos';
import { EstadoResena, limpiarComentario, nombrePublico, resumenNotas } from './resenas';

@Injectable()
export class ResenasService {
  constructor(private readonly prisma: PrismaService) {}

  private async producto(id: string) {
    const p = await this.prisma.producto.findUnique({ where: { id }, select: { id: true, grupo: true } });
    if (!p) throw new NotFoundException('Producto no encontrado.');
    return { ...p, clave: claveGrupo(p) };
  }

  private delGrupo(p: { id: string; grupo: string | null }) {
    return p.grupo ? { grupo: p.grupo } : { id: p.id };
  }

  /** La variante que el cliente ha recibido de este producto, si la hay. */
  private async entregado(usuarioId: string, p: { id: string; grupo: string | null }) {
    const linea = await this.prisma.lineaPedido.findFirst({
      where: {
        producto: this.delGrupo(p),
        subPedido: { estado: 'entregado', pedido: { usuarioId } },
      },
      select: { productoId: true },
    });
    return linea?.productoId ?? null;
  }

  /** Reseñas aprobadas de un producto, con nota media y reparto. */
  async publicas(productoId: string, pagina = 1) {
    const p = await this.producto(productoId);
    const porPagina = 10;
    const [todas, filas] = await Promise.all([
      this.prisma.resena.findMany({ where: { grupoClave: p.clave, estado: 'aprobada' }, select: { estrellas: true } }),
      this.prisma.resena.findMany({
        where: { grupoClave: p.clave, estado: 'aprobada' },
        orderBy: { createdAt: 'desc' },
        skip: (Math.max(pagina, 1) - 1) * porPagina,
        take: porPagina,
        include: { usuario: { select: { nombre: true } }, producto: { select: { opcion: true } } },
      }),
    ]);
    return {
      ...resumenNotas(todas.map((r) => r.estrellas)),
      pagina,
      resenas: filas.map((r) => ({
        id: r.id,
        estrellas: r.estrellas,
        comentario: r.comentario,
        autor: nombrePublico(r.usuario.nombre),
        opcion: r.producto.opcion,
        fecha: r.createdAt,
        compraVerificada: true,
      })),
    };
  }

  /** ¿Puede este cliente opinar? Y su reseña, si ya la escribió. */
  async mia(usuarioId: string, productoId: string) {
    const p = await this.producto(productoId);
    const [recibido, resena] = await Promise.all([
      this.entregado(usuarioId, p),
      this.prisma.resena.findUnique({ where: { usuarioId_grupoClave: { usuarioId, grupoClave: p.clave } } }),
    ]);
    return {
      puede: !!recibido,
      motivo: recibido ? null : 'Podrás opinar cuando recibas este producto.',
      resena: resena && {
        estrellas: resena.estrellas,
        comentario: resena.comentario,
        estado: resena.estado,
        motivoRechazo: resena.motivoRechazo,
      },
    };
  }

  /** Crea o cambia la reseña del cliente. Vuelve a moderación. */
  async escribir(usuarioId: string, productoId: string, d: { estrellas: number; comentario: string }) {
    const p = await this.producto(productoId);
    const recibido = await this.entregado(usuarioId, p);
    if (!recibido) throw new ForbiddenException('Solo puedes opinar de productos que hayas recibido.');
    const comentario = limpiarComentario(d.comentario);
    if (comentario.length < 10) throw new BadRequestException('Cuéntanos un poco más (10 caracteres como mínimo).');
    const datos = { estrellas: d.estrellas, comentario, estado: 'pendiente', motivoRechazo: null, moderadaEn: null };
    const antes = await this.prisma.resena.findUnique({ where: { usuarioId_grupoClave: { usuarioId, grupoClave: p.clave } } });
    const r = await this.prisma.resena.upsert({
      where: { usuarioId_grupoClave: { usuarioId, grupoClave: p.clave } },
      update: datos,
      create: { ...datos, usuarioId, productoId: recibido, grupoClave: p.clave },
    });
    // Si estaba aprobada y la cambia, deja de contar hasta que se vuelva a aprobar
    if (antes?.estado === 'aprobada') await this.recalcularNota(p.clave);
    return { id: r.id, estado: r.estado };
  }

  // ---------- Admin ----------

  async paraModerar(estado: EstadoResena = 'pendiente', pagina = 1) {
    const porPagina = 50;
    const [total, filas] = await Promise.all([
      this.prisma.resena.count({ where: { estado } }),
      this.prisma.resena.findMany({
        where: { estado },
        orderBy: { createdAt: estado === 'pendiente' ? 'asc' : 'desc' },
        skip: (Math.max(pagina, 1) - 1) * porPagina,
        take: porPagina,
        include: {
          usuario: { select: { nombre: true, email: true } },
          producto: { select: { id: true, nombre: true, opcion: true, imagenes: true, imagenesRotas: true } },
        },
      }),
    ]);
    return {
      total,
      pagina,
      resenas: filas.map((r) => ({
        id: r.id,
        estrellas: r.estrellas,
        comentario: r.comentario,
        estado: r.estado,
        motivoRechazo: r.motivoRechazo,
        fecha: r.createdAt,
        cliente: { nombre: r.usuario.nombre, email: r.usuario.email },
        producto: { id: r.producto.id, nombre: r.producto.nombre, opcion: r.producto.opcion, imagen: imagenParaCliente(imagenPrincipal(r.producto), true) },
      })),
    };
  }

  async moderar(id: string, estado: EstadoResena, motivo?: string) {
    const r = await this.prisma.resena.findUnique({ where: { id } });
    if (!r) throw new NotFoundException('Reseña no encontrada.');
    await this.prisma.resena.update({
      where: { id },
      data: { estado, motivoRechazo: estado === 'rechazada' ? motivo ?? null : null, moderadaEn: new Date() },
    });
    await this.recalcularNota(r.grupoClave);
    return { id, estado };
  }

  /** Nota media y nº de opiniones de todas las variantes, con las reseñas aprobadas. */
  async recalcularNota(grupoClave: string) {
    const aprobadas = await this.prisma.resena.findMany({
      where: { grupoClave, estado: 'aprobada' },
      select: { estrellas: true },
    });
    const { media, total } = resumenNotas(aprobadas.map((a) => a.estrellas));
    await this.prisma.producto.updateMany({
      where: { OR: [{ grupo: grupoClave }, { id: grupoClave, grupo: null }] },
      data: { valoracion: media, opiniones: total },
    });
  }
}
