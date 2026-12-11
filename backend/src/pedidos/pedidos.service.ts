// Pedidos: de un carrito pagado a sub-pedidos en cada proveedor.
//
// Flujo:
//  1. crear(): el cliente confirma el carrito y la dirección. Se guarda el
//     pedido 'pendiente_pago' ya partido en sub-pedidos (pedidos/reparto.ts),
//     con los precios de la base de datos.
//  2. Pago con Stripe (pagos/). Solo el webhook de Stripe llama a
//     marcarPagado(): nunca lo que diga la app al volver.
//  3. enviarAProveedores(): cada sub-pedido se crea en su proveedor con su
//     clave de idempotencia (reintentar no duplica). Si uno falla, se queda
//     en 'error' y se reintenta solo; el pedido del cliente NO se cancela.
//  4. seguimiento(): cada 15 minutos se pregunta a los proveedores por los
//     sub-pedidos abiertos (BigBuy no tiene webhooks; Dropea sí, y esto sirve
//     de conciliación por si se pierde alguno).
import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import type { Pedido, SubPedido } from '@prisma/client';
import { beneficioCarrito } from '../carrito/calculo';
import { etiquetaEnvio, sinProveedor, urlSeguimientoPublica } from '../common/marca';
import { CarritoService } from '../carrito/carrito.service';
import { CuracionService } from '../curacion/curacion.service';
import { correoPaqueteEnviado, correoPedidoConfirmado } from '../notificaciones/plantillas';
import { CorreoService } from '../notificaciones/correo.service';
import { PrismaService } from '../prisma/prisma.service';
import { esTotalBajoCoste } from '../pagos/contra-reembolso';
import { ErrorTransitorio } from '../proveedores/adaptador';
import { ProveedoresService } from '../proveedores/proveedores.service';
import { CrearPedidoDto } from './dto/crear-pedido.dto';
import { EstadoPedido, estadoDelPedido, EstadoSubPedido, TEXTO_ESTADO } from './estados';

export const MAX_INTENTOS = 5;
const ABIERTOS: EstadoSubPedido[] = ['enviado_a_proveedor', 'confirmado', 'en_transito'];

export const numeroPedido = (n: number) => `MC-${String(n).padStart(6, '0')}`;

export interface EnvioPedido {
  proveedorId: string;
  nombre: string;
  envioCent: number;
  ajusteMargenCent: number;
}

/** El desglose de envíos guardado en el pedido (JSON). */
export function enviosDe(valor: unknown): EnvioPedido[] {
  return Array.isArray(valor) ? (valor as EnvioPedido[]) : [];
}

@Injectable()
export class PedidosService {
  private readonly logger = new Logger(PedidosService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly carrito: CarritoService,
    private readonly proveedores: ProveedoresService,
    private readonly correo: CorreoService,
    private readonly curacion: CuracionService,
  ) {}

  async crear(usuarioId: string, dto: CrearPedidoDto) {
    const usuario = await this.prisma.usuario.findUniqueOrThrow({ where: { id: usuarioId } });
    const { resumen, ivaDeducible } = await this.carrito.calcular(dto.lineas);
    if (!resumen.lineas.length) {
      throw new BadRequestException(resumen.avisos[0] ?? 'Tu carrito está vacío.');
    }
    const pago = await this.carrito.pago(resumen, dto.metodoPago);
    if (pago.metodo === 'tarjeta' && !pago.tarjeta) {
      throw new BadRequestException('El pago con tarjeta no está disponible ahora mismo. Elige «Paga al recibir».');
    }
    const contraReembolso = pago.metodo === 'contra_reembolso';
    if (contraReembolso && !pago.contraReembolso.disponible) {
      throw new BadRequestException(pago.contraReembolso.motivo ?? 'El pago al recibir no está disponible para este pedido.');
    }
    // Red de seguridad: el cálculo del carrito ya sube el envío para que el
    // margen no sea negativo. Si aun así lo fuera (un error de cálculo), el
    // pedido NO se crea.
    if (beneficioCarrito(resumen, ivaDeducible) < 0) {
      this.logger.error(`Pedido bloqueado por margen negativo: ${JSON.stringify(dto.lineas)}`);
      throw new BadRequestException('No podemos tramitar este pedido ahora mismo. Escríbenos a hola@marketchollo.com.');
    }

    if (resumen.envios.some((e) => e.revisarPeso)) {
      this.logger.warn(`Pedido con un paquete de más de 10 kg: revisar el envío (${JSON.stringify(dto.lineas)})`);
    }
    const pedido = await this.prisma.pedido.create({
      data: {
        usuarioId,
        email: usuario.email,
        subtotalCent: resumen.subtotalCent,
        envioCent: resumen.envioCent,
        metodoPago: pago.metodo,
        recargoPagoCent: pago.recargoCent,
        // Contra reembolso: no hay que esperar a ningún pago
        ...(contraReembolso ? { estado: 'en_preparacion' } : {}),
        envios: resumen.envios.map((e) => ({
          proveedorId: e.proveedorId,
          nombre: e.nombre,
          envioCent: e.envioCent,
          ajusteMargenCent: e.ajusteMargenCent,
          // Más de 10 kg: sin tarifa fija, revisar el envío a mano
          ...(e.revisarPeso ? { revisarPeso: true, pesoGramos: e.pesoGramos } : {}),
        })),
        totalCent: pago.totalCent,
        ...dto.envio,
        pais: 'ES',
        subpedidos: {
          create: resumen.paquetes.map((g, i) => ({
            cobroReembolsoCent: contraReembolso ? pago.contraReembolso.cobros[i] : null,
            proveedorId: g.proveedorId,
            subproveedor: g.subproveedor,
            costeProductosCent: g.lineas.reduce((s, l) => s + l.costeUnidadCent * l.cantidad, 0),
            costeEnvioEstimadoCent: g.costeEnvioEstimadoCent,
            lineas: {
              create: g.lineas.map((l) => ({
                productoId: l.productoId,
                nombre: l.nombre,
                opcion: l.opcion,
                cantidad: l.cantidad,
                precioUnidadCent: l.precioUnidadCent,
                costeUnidadCent: l.costeUnidadCent,
              })),
            },
          })),
        },
      },
    });
    if (contraReembolso) await this.aceptarContraReembolso(pedido.id);
    return {
      id: pedido.id,
      numero: numeroPedido(pedido.numero),
      totalCent: pedido.totalCent,
      metodoPago: pago.metodo,
      avisos: resumen.avisos,
    };
  }

  /**
   * Contra reembolso: el pedido va YA al proveedor (COD + confirmar). Si el
   * proveedor dice que el total no cubre su coste, el pedido se anula y el
   * cliente lo sabe al momento. Otros fallos se reintentan como siempre.
   */
  private async aceptarContraReembolso(pedidoId: string) {
    await this.enviarAProveedores(pedidoId);
    const subs = await this.prisma.subPedido.findMany({ where: { pedidoId } });
    if (subs.some((s) => esTotalBajoCoste(s.error))) {
      for (const s of subs.filter((x) => x.refProveedor)) {
        await this.proveedores.de(s.proveedorId).cancelarPedido(s.refProveedor!).catch(() => undefined);
      }
      await this.prisma.subPedido.updateMany({ where: { pedidoId }, data: { estado: 'cancelado' } });
      await this.prisma.pedido.update({ where: { id: pedidoId }, data: { estado: 'cancelado' } });
      this.logger.warn(`Pedido ${pedidoId} contra reembolso anulado: ORDER_TOTAL_BELOW_COST`);
      throw new BadRequestException(
        'No podemos aceptar este pedido para pagar al recibir: su importe no llega al mínimo. Añade algún producto más y vuelve a intentarlo.',
      );
    }
    await this.alAceptar(pedidoId);
  }

  /**
   * Lo llama el webhook de Stripe (o el pago simulado en desarrollo). Idempotente.
   * `prueba`: pago de prueba de Stripe (tarjeta 4242). Queda pagado, pero NO
   * se manda a ningún proveedor ni cuenta como venta.
   */
  async marcarPagado(pedidoId: string, stripeSesionId: string | null, importeCent: number, prueba = false): Promise<boolean> {
    const pedido = await this.prisma.pedido.findUnique({ where: { id: pedidoId } });
    if (!pedido) throw new NotFoundException('Pedido no encontrado.');
    if (pedido.estado !== 'pendiente_pago') return false; // aviso repetido
    if (importeCent !== pedido.totalCent) {
      // No debería pasar nunca (Stripe cobra lo que le dijimos). Si pasa, que
      // lo mire una persona antes de pedir nada a los proveedores.
      this.logger.error(`Pedido ${pedidoId}: cobrado ${importeCent} y esperaba ${pedido.totalCent}`);
      await this.prisma.pedido.update({ where: { id: pedidoId }, data: { estado: 'incidencia', stripeSesionId } });
      return false;
    }
    const { count } = await this.prisma.pedido.updateMany({
      where: { id: pedidoId, estado: 'pendiente_pago' },
      data: { estado: 'pagado', pagadoEn: new Date(), stripeSesionId, prueba },
    });
    if (count === 0) return false; // otro aviso llegó a la vez

    if (prueba) {
      this.logger.warn(`Pedido ${pedidoId}: pago de PRUEBA de Stripe. No se manda a ningún proveedor.`);
      await this.correoConfirmacion(pedidoId);
      return true;
    }
    await this.alAceptar(pedidoId);
    // Sin esperar: el webhook de Stripe tiene que contestar rápido.
    void this.enviarAProveedores(pedidoId).catch((e) =>
      this.logger.error(`Enviando ${pedidoId} a proveedores: ${(e as Error).message}`),
    );
    return true;
  }

  /** Pedido en firme (pagado con tarjeta o aceptado contra reembolso): ventas, stock y correo. */
  private async alAceptar(pedidoId: string) {
    // Las ventas cuentan para "lo más vendido" y para el panel de rendimiento
    const lineas = await this.prisma.lineaPedido.findMany({ where: { subPedido: { pedidoId } } });
    const ahora = new Date();
    for (const l of lineas) {
      await this.prisma.producto.update({
        where: { id: l.productoId },
        data: { ventas: { increment: l.cantidad }, stock: { decrement: l.cantidad }, ultimaVentaEn: ahora },
      });
    }
    void this.curacion.actualizarVentas().catch((e) => this.logger.error(`Más vendidos: ${(e as Error).message}`));

    await this.correoConfirmacion(pedidoId);
  }

  async enviarAProveedores(pedidoId: string) {
    const pedido = await this.prisma.pedido.findUniqueOrThrow({
      where: { id: pedidoId },
      include: { subpedidos: { include: { lineas: { include: { producto: true } } } } },
    });
    // Un pedido de prueba nunca llega a un proveedor (ni por los reintentos)
    if (pedido.prueba) {
      this.logger.warn(`Pedido ${pedidoId} es de prueba: no se manda a proveedores.`);
      return;
    }
    for (const sub of pedido.subpedidos) {
      if (sub.estado !== 'pendiente' && sub.estado !== 'error') continue;
      await this.enviarSubpedido(pedido, sub);
    }
    await this.recalcularEstado(pedidoId);
  }

  private async enviarSubpedido(
    pedido: Pedido,
    sub: SubPedido & { lineas: { cantidad: number; precioUnidadCent: number; producto: { refProveedor: string; pesoGramos: number } }[] },
  ) {
    const adaptador = this.proveedores.de(sub.proveedorId);
    try {
      // "undefined": referencia mal guardada por un fallo anterior al leer la
      // respuesta de Dropea. Se vuelve a crear con la MISMA clave de
      // idempotencia, así Dropea devuelve el pedido que ya creó.
      let ref = sub.refProveedor && sub.refProveedor !== 'undefined' ? sub.refProveedor : null;
      let confirmado = false;
      if (!ref) {
        const r = await adaptador.crearPedido({
          referenciaInterna: `${numeroPedido(pedido.numero)}-${sub.id.slice(0, 6)}`,
          claveIdempotencia: sub.claveIdempotencia,
          direccion: {
            nombre: pedido.nombre,
            apellidos: pedido.apellidos,
            email: pedido.email,
            telefono: pedido.telefono,
            direccion: pedido.direccion,
            ciudad: pedido.ciudad,
            provincia: pedido.provincia,
            codigoPostal: pedido.codigoPostal,
            pais: pedido.pais,
          },
          cobroReembolsoCent: sub.cobroReembolsoCent,
          lineas: sub.lineas.map((l) => ({
            refProveedor: l.producto.refProveedor,
            cantidad: l.cantidad,
            precioUnidadCent: l.precioUnidadCent,
            pesoGramos: l.producto.pesoGramos,
          })),
        });
        ref = r.refProveedor;
        confirmado = r.confirmado;
        // Guardar la referencia YA: si falla la confirmación, el reintento no
        // vuelve a crear el pedido.
        await this.prisma.subPedido.update({
          where: { id: sub.id },
          data: { refProveedor: ref, estadoProveedor: r.estadoProveedor, estado: 'enviado_a_proveedor' },
        });
      }
      if (!confirmado && adaptador.confirmarPedido) await adaptador.confirmarPedido(ref);
      await this.prisma.subPedido.update({
        where: { id: sub.id },
        data: { estado: 'confirmado', error: null, intentos: { increment: 1 } },
      });
    } catch (e) {
      const mensaje = (e as Error).message;
      const intentos = sub.intentos + 1;
      this.logger.error(
        `Sub-pedido ${sub.id} (${sub.proveedorId}) falló, intento ${intentos}/${MAX_INTENTOS}: ${mensaje}` +
          (e instanceof ErrorTransitorio ? ' [transitorio]' : ''),
      );
      await this.prisma.subPedido.update({
        where: { id: sub.id },
        data: { estado: 'error', error: mensaje.slice(0, 500), intentos },
      });
    }
  }

  /** Reintenta lo que falló y pregunta por lo que está en marcha. */
  @Cron(process.env.SEGUIMIENTO_CRON || '0 */15 * * * *', { name: 'seguimiento-pedidos' })
  async seguimiento() {
    const fallidos = await this.prisma.subPedido.findMany({
      where: { estado: 'error', intentos: { lt: MAX_INTENTOS }, pedido: { estado: { not: 'pendiente_pago' } } },
      select: { pedidoId: true },
      take: 20,
    });
    for (const pid of new Set(fallidos.map((f) => f.pedidoId))) await this.enviarAProveedores(pid);

    const abiertos = await this.prisma.subPedido.findMany({
      where: { estado: { in: ABIERTOS }, refProveedor: { not: null } },
      orderBy: { updatedAt: 'asc' },
      take: 50,
    });
    for (const sub of abiertos) await this.actualizarDesdeProveedor(sub).catch((e) =>
      this.logger.warn(`Seguimiento de ${sub.id}: ${(e as Error).message}`),
    );
  }

  /** Pregunta a su proveedor y guarda el estado. Lo usa también el webhook de Dropea. */
  async actualizarDesdeProveedor(sub: SubPedido) {
    if (!sub.refProveedor) return;
    const e = await this.proveedores.de(sub.proveedorId).estadoPedido(sub.refProveedor);
    const antes = sub.estado;
    await this.prisma.subPedido.update({
      where: { id: sub.id },
      data: {
        estado: e.estado,
        estadoProveedor: e.estadoProveedor,
        seguimiento: e.seguimiento ?? sub.seguimiento,
        urlSeguimiento: e.urlSeguimiento ?? sub.urlSeguimiento,
        costeRealCent: e.costeRealCent ?? sub.costeRealCent,
      },
    });
    if (antes !== 'en_transito' && e.estado === 'en_transito') {
      const pedido = await this.prisma.pedido.findUniqueOrThrow({ where: { id: sub.pedidoId } });
      const c = correoPaqueteEnviado(numeroPedido(pedido.numero), e.seguimiento, urlSeguimientoPublica(e.urlSeguimiento));
      await this.correo.enviar(pedido.email, c.asunto, c.html);
    }
    await this.recalcularEstado(sub.pedidoId);
  }

  async actualizarPorRefProveedor(proveedorId: string, refProveedor: string) {
    const sub = await this.prisma.subPedido.findFirst({ where: { proveedorId, refProveedor } });
    if (sub) await this.actualizarDesdeProveedor(sub);
    return Boolean(sub);
  }

  private async recalcularEstado(pedidoId: string) {
    const p = await this.prisma.pedido.findUniqueOrThrow({ where: { id: pedidoId }, include: { subpedidos: true } });
    let nuevo = estadoDelPedido(
      p.estado as EstadoPedido,
      p.subpedidos.map((s) => s.estado as EstadoSubPedido),
    );
    const contraReembolso = p.metodoPago === 'contra_reembolso';
    // Contra reembolso no hay "pagado" hasta que el repartidor cobra
    if (contraReembolso && nuevo === 'pagado') nuevo = 'en_preparacion';
    const cobrado = contraReembolso && nuevo === 'entregado' && !p.pagadoEn;
    if (nuevo !== p.estado || cobrado) {
      await this.prisma.pedido.update({ where: { id: pedidoId }, data: { estado: nuevo, ...(cobrado ? { pagadoEn: new Date() } : {}) } });
    }
  }

  private async correoConfirmacion(pedidoId: string) {
    const p = await this.prisma.pedido.findUniqueOrThrow({
      where: { id: pedidoId },
      include: { subpedidos: { include: { lineas: true } } },
    });
    const c = correoPedidoConfirmado({
      numero: numeroPedido(p.numero),
      nombre: p.nombre,
      lineas: p.subpedidos.flatMap((s) =>
        s.lineas.map((l) => ({ ...l, totalCent: l.precioUnidadCent * l.cantidad })),
      ),
      envios: enviosDe(p.envios),
      recargoPagoCent: p.recargoPagoCent,
      totalCent: p.totalCent,
      paquetes: p.subpedidos.length,
      pagoAlRecibir:
        p.metodoPago === 'contra_reembolso'
          ? { totalCent: p.totalCent, porPaquete: p.subpedidos.map((s) => s.cobroReembolsoCent ?? 0) }
          : null,
    });
    await this.correo.enviar(p.email, p.prueba ? `[PRUEBA] ${c.asunto}` : c.asunto, c.html);
  }

  // ---------- Lo que ve el cliente ----------

  async misPedidos(usuarioId: string) {
    const pedidos = await this.prisma.pedido.findMany({
      where: { usuarioId },
      orderBy: { createdAt: 'desc' },
      include: { subpedidos: { include: { lineas: true } } },
      take: 50,
    });
    return pedidos.map((p) => this.vista(p));
  }

  async detalle(usuarioId: string, id: string) {
    const p = await this.prisma.pedido.findFirst({
      where: { id, usuarioId },
      include: { subpedidos: { include: { lineas: true } } },
    });
    if (!p) throw new NotFoundException('Pedido no encontrado.');
    return this.vista(p);
  }

  private vista(
    p: Pedido & { subpedidos: (SubPedido & { lineas: { productoId: string; nombre: string; opcion: string | null; cantidad: number; precioUnidadCent: number }[] })[] },
  ) {
    return {
      id: p.id,
      numero: numeroPedido(p.numero),
      estado: p.estado,
      estadoTexto: TEXTO_ESTADO[p.estado as EstadoPedido] ?? p.estado,
      fecha: p.createdAt,
      subtotalCent: p.subtotalCent,
      envioCent: p.envioCent,
      envios: enviosDe(p.envios).map((e, i, todos) => ({ nombre: etiquetaEnvio(i, todos.length), envioCent: e.envioCent })),
      metodoPago: p.metodoPago,
      recargoPagoCent: p.recargoPagoCent,
      totalCent: p.totalCent,
      // "Pagarás X € al repartidor" (mientras no se haya entregado ni anulado)
      pagoAlRecibirCent:
        p.metodoPago === 'contra_reembolso' && !['entregado', 'cancelado'].includes(p.estado) ? p.totalCent : null,
      direccion: `${p.direccion}, ${p.codigoPostal} ${p.ciudad} (${p.provincia})`,
      paquetes: p.subpedidos.map((s, i) => ({
        numero: i + 1,
        // Al cliente no se le enseña el error interno: lo estamos reintentando
        // ni el paso interno de pasarle el pedido al proveedor.
        estado: ['error', 'pendiente', 'enviado_a_proveedor', 'confirmado'].includes(s.estado) ? 'en_preparacion' : s.estado,
        seguimiento: s.seguimiento,
        urlSeguimiento: urlSeguimientoPublica(s.urlSeguimiento),
        cobroCent: s.cobroReembolsoCent,
        lineas: s.lineas.map((l) => ({
          productoId: l.productoId,
          nombre: sinProveedor(l.nombre),
          opcion: l.opcion && sinProveedor(l.opcion),
          cantidad: l.cantidad,
          totalCent: l.precioUnidadCent * l.cantidad,
        })),
      })),
    };
  }
}
