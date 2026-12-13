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
//  5. Correos después de la compra: confirmación con el resumen (recibo),
//     "va de camino" por paquete, "ya tienes el seguimiento" si el número llega
//     tarde y "entregado". Cada uno una sola vez (columnas aviso*En).
import { utmParaPedido } from '../origen/utm';
import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import type { Pedido, Prisma, SubPedido } from '@prisma/client';
import { beneficioCarrito } from '../carrito/calculo';
import { AjustesService } from '../common/ajustes.service';
import { etiquetaEnvio, sinProveedor, urlSeguimientoPublica } from '../common/marca';
import { errorProvinciaCodigoPostal, provinciaDeCodigoPostal, provinciaValida } from '../common/provincias';
import { CarritoService } from '../carrito/carrito.service';
import { CuracionService } from '../curacion/curacion.service';
import {
  correoPaqueteEnviado,
  correoPedidoConfirmado,
  correoPedidoEntregado,
  correoSeguimientoDisponible,
} from '../notificaciones/plantillas';
import { CorreoService } from '../notificaciones/correo.service';
import { PrismaService } from '../prisma/prisma.service';
import { esTotalBajoCoste } from '../pagos/contra-reembolso';
import { ErrorTransitorio } from '../proveedores/adaptador';
import { ProveedoresService } from '../proveedores/proveedores.service';
import { avisoPendiente } from './avisos';
import { CrearPedidoDto } from './dto/crear-pedido.dto';
import { EstadoPedido, estadoDelPedido, EstadoSubPedido, TEXTO_ESTADO } from './estados';
import { lineaDeTiempo } from './linea-tiempo';
import { firmarTokenPedido, tokenPedidoValido, urlPedido } from './token-pedido';

export const MAX_INTENTOS = 5;
const ABIERTOS: EstadoSubPedido[] = ['enviado_a_proveedor', 'confirmado', 'en_transito'];

export const numeroPedido = (n: number) => `MC-${String(n).padStart(6, '0')}`;

/** "MC-000123" → 123 (null si no tiene ese formato). */
export function numeroDesdeTexto(texto: string): number | null {
  const m = /^MC-(\d{6})$/.exec(texto);
  return m ? Number(m[1]) : null;
}

/**
 * Orden fijo de los paquetes de un pedido: el mismo en la página, en
 * "Paquete N de M" de los correos y en el desglose de envíos.
 */
export const ORDEN_PAQUETES = [{ createdAt: 'asc' as const }, { id: 'asc' as const }];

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
    private readonly ajustes: AjustesService,
  ) {}

  /**
   * Crea el pedido. Con cuenta (`usuarioId`), el correo es el de la cuenta.
   * Sin cuenta (`usuarioId` null), el que escribió en el checkout: le llega
   * el resumen con el enlace firmado al pedido, que es todo lo que necesita.
   */
  async crear(usuarioId: string | null, dto: CrearPedidoDto, emailInvitado?: string) {
    const email = usuarioId
      ? (await this.prisma.usuario.findUniqueOrThrow({ where: { id: usuarioId } })).email
      : emailInvitado?.trim().toLowerCase();
    if (!email) throw new BadRequestException('Falta el correo.');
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

    // La provincia ya viene validada y con su nombre de la lista (DTO); aquí,
    // que sea la del código postal: el proveedor la necesita bien.
    const errorProvincia = errorProvinciaCodigoPostal(dto.envio.codigoPostal, dto.envio.provincia);
    if (errorProvincia) throw new BadRequestException(errorProvincia);

    if (resumen.envios.some((e) => e.revisarPeso)) {
      this.logger.warn(`Pedido con un paquete de más de 10 kg: revisar el envío (${JSON.stringify(dto.lineas)})`);
    }
    const pedido = await this.prisma.pedido.create({
      data: {
        usuarioId,
        email,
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
        // De dónde vino (enlace de la bio, anuncios...): para /admin → Rendimiento
        ...utmParaPedido(dto.origen),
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
      // Sin cuenta: la llave del pedido (el mismo token que va en los correos)
      ...(usuarioId ? {} : { token: firmarTokenPedido(pedido.id, pedido.tokenVersion) }),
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
            // Red de seguridad: un pedido guardado con una provincia que no es
            // de la lista (como "object:75" en MC-000018) sale con la de su
            // código postal, nunca con el valor basura.
            provincia: provinciaValida(pedido.provincia) ?? provinciaDeCodigoPostal(pedido.codigoPostal) ?? pedido.provincia,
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

    // Avisos que se quedaron sin mandar (fallo de Resend, paquete ya entregado
    // que no vuelve a pasar por arriba...). Solo de las últimas 2 semanas.
    const sinAviso = await this.prisma.subPedido.findMany({
      where: {
        updatedAt: { gte: new Date(Date.now() - 14 * 86_400_000) },
        OR: [
          { avisoEnviadoEn: null, estado: { in: ['en_transito', 'entregado'] } },
          { avisoEnviadoEn: { not: null }, avisoSeguimientoEn: null, seguimiento: { not: null } },
        ],
      },
      select: { id: true },
      take: 20,
    });
    for (const s of sinAviso) await this.avisarPaquete(s.id).catch((e) => this.logger.warn(`Aviso de ${s.id}: ${(e as Error).message}`));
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
    if (antes !== e.estado) this.logger.log(`Sub-pedido ${sub.id}: ${antes} → ${e.estado}`);
    await this.avisarPaquete(sub.id);
    await this.recalcularEstado(sub.pedidoId);
  }

  /**
   * Manda, si toca, el correo de "va de camino" o el de "ya tienes el
   * seguimiento" de un paquete (pedidos/avisos.ts). Antes de mandarlo se
   * reserva con un updateMany condicionado: si el webhook y el cron llegan a
   * la vez, solo uno lo consigue. Si el correo no sale, se libera la reserva
   * y lo vuelve a intentar el cron.
   */
  async avisarPaquete(subId: string): Promise<'enviado' | 'seguimiento' | null> {
    const sub = await this.prisma.subPedido.findUnique({
      where: { id: subId },
      include: { pedido: { include: { subpedidos: { select: { id: true }, orderBy: ORDEN_PAQUETES } } } },
    });
    if (!sub || sub.pedido.prueba || sub.pedido.estado === 'pendiente_pago') return null;
    const aviso = avisoPendiente(sub);
    if (!aviso) return null;

    const ahora = new Date();
    const conNumero = Boolean(sub.seguimiento?.trim());
    const reserva: Prisma.SubPedidoUpdateManyArgs =
      aviso === 'enviado'
        ? {
            where: { id: sub.id, avisoEnviadoEn: null },
            data: { avisoEnviadoEn: ahora, ...(conNumero ? { avisoSeguimientoEn: ahora } : {}) },
          }
        : {
            where: { id: sub.id, avisoEnviadoEn: { not: null }, avisoSeguimientoEn: null },
            data: { avisoSeguimientoEn: ahora },
          };
    const { count } = await this.prisma.subPedido.updateMany(reserva);
    if (count === 0) return null; // ya lo mandó otro

    const p = sub.pedido;
    const total = p.subpedidos.length;
    const datos = {
      numero: numeroPedido(p.numero),
      urlPedido: urlPedido({ id: p.id, numero: numeroPedido(p.numero), tokenVersion: p.tokenVersion }),
      seguimiento: sub.seguimiento,
      urlSeguimiento: sub.urlSeguimiento,
      paquete: total > 1 ? { n: p.subpedidos.findIndex((x) => x.id === sub.id) + 1, de: total } : null,
    };
    const c = aviso === 'enviado' ? correoPaqueteEnviado(datos) : correoSeguimientoDisponible(datos);
    const ok = await this.correo.enviar(p.email, c.asunto, c.html);
    if (!ok) {
      await this.prisma.subPedido.updateMany({
        where: { id: sub.id, ...(aviso === 'enviado' ? { avisoEnviadoEn: ahora } : { avisoSeguimientoEn: ahora }) },
        data: aviso === 'enviado' ? { avisoEnviadoEn: null, ...(conNumero ? { avisoSeguimientoEn: null } : {}) } : { avisoSeguimientoEn: null },
      });
      return null;
    }
    return aviso;
  }

  /** "Tu pedido ha sido entregado", una sola vez por pedido. */
  async avisarEntregado(pedidoId: string): Promise<boolean> {
    const ahora = new Date();
    const { count } = await this.prisma.pedido.updateMany({
      where: { id: pedidoId, estado: 'entregado', prueba: false, avisoEntregadoEn: null },
      data: { avisoEntregadoEn: ahora },
    });
    if (count === 0) return false;
    const p = await this.prisma.pedido.findUniqueOrThrow({ where: { id: pedidoId } });
    const { plazoDevolucionDias } = await this.ajustes.leer();
    const numero = numeroPedido(p.numero);
    const c = correoPedidoEntregado({
      numero,
      nombre: p.nombre,
      urlPedido: urlPedido({ id: p.id, numero, tokenVersion: p.tokenVersion }),
      plazoDevolucionDias,
    });
    const ok = await this.correo.enviar(p.email, c.asunto, c.html);
    if (!ok) await this.prisma.pedido.updateMany({ where: { id: pedidoId, avisoEntregadoEn: ahora }, data: { avisoEntregadoEn: null } });
    return ok;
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
    if (nuevo === 'entregado') await this.avisarEntregado(pedidoId);
  }

  private async correoConfirmacion(pedidoId: string) {
    const p = await this.prisma.pedido.findUniqueOrThrow({
      where: { id: pedidoId },
      include: { subpedidos: { include: { lineas: true }, orderBy: ORDEN_PAQUETES } },
    });
    const { plazoDevolucionDias } = await this.ajustes.leer();
    const numero = numeroPedido(p.numero);
    const c = correoPedidoConfirmado({
      numero,
      urlPedido: urlPedido({ id: p.id, numero, tokenVersion: p.tokenVersion }),
      fecha: p.createdAt,
      metodoPago: p.metodoPago,
      direccion: p,
      plazoDevolucionDias,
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
      include: { subpedidos: { include: { lineas: true }, orderBy: ORDEN_PAQUETES } },
      take: 50,
    });
    return pedidos.map((p) => this.vista(p));
  }

  async detalle(usuarioId: string, id: string) {
    const p = await this.prisma.pedido.findFirst({
      where: { id, usuarioId },
      include: { subpedidos: { include: { lineas: true }, orderBy: ORDEN_PAQUETES } },
    });
    if (!p) throw new NotFoundException('Pedido no encontrado.');
    return this.vista(p);
  }

  /**
   * El pedido por su número y el token del enlace de los correos, sin sesión.
   * Número que no existe o token que no vale: el MISMO 404, para no revelar
   * qué números existen. Con token válido se ve también sin pagar: quien
   * compra sin cuenta vuelve de Stripe antes de que llegue su aviso.
   */
  async publico(numeroTexto: string, token: unknown) {
    const noEncontrado = new NotFoundException('No encontramos ese pedido.');
    const numero = numeroDesdeTexto(numeroTexto);
    if (numero === null || typeof token !== 'string') throw noEncontrado;
    const p = await this.prisma.pedido.findUnique({
      where: { numero },
      include: { subpedidos: { include: { lineas: true }, orderBy: ORDEN_PAQUETES } },
    });
    if (!p || !tokenPedidoValido(p.id, p.tokenVersion, token)) throw noEncontrado;
    return this.vista(p);
  }

  /** El id del pedido si el número y el token del enlace casan (pagar sin cuenta). */
  async idConToken(numeroTexto: string, token: unknown): Promise<string> {
    const noEncontrado = new NotFoundException('No encontramos ese pedido.');
    const numero = numeroDesdeTexto(numeroTexto);
    if (numero === null) throw noEncontrado;
    const p = await this.prisma.pedido.findUnique({ where: { numero }, select: { id: true, tokenVersion: true } });
    if (!p || !tokenPedidoValido(p.id, p.tokenVersion, token)) throw noEncontrado;
    return p.id;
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
      // Pedido recibido → Pagado → En preparación → Enviado → Entregado
      lineaTiempo: lineaDeTiempo(p),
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
