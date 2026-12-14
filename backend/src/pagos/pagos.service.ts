// Cobro con Stripe Checkout (tarjeta, Apple Pay, Google Pay), en euros.
//
// El pedido se da por pagado SOLO cuando Stripe lo confirma por webhook,
// nunca por lo que diga la app al volver (eso se puede falsificar).
//
// Sin STRIPE_SECRET_KEY y fuera de producción, el pago se simula: el pedido
// pasa a pagado al momento y sigue el flujo entero (proveedores en modo
// ejemplo, correo al log). En producción sin clave, el pago no está disponible.
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
// `export =` en los tipos de stripe: con `import Stripe from` y sin esModuleInterop
// compila, pero en ejecución `stripe_1.default` no existe y todo cobro con tarjeta falla.
import Stripe = require('stripe');
import { etiquetaEnvio, sinProveedor } from '../common/marca';
import { enviosDe, PedidosService, numeroPedido } from '../pedidos/pedidos.service';
import { urlPublica } from '../common/url-publica';
import { urlPedido } from '../pedidos/token-pedido';
import { PrismaService } from '../prisma/prisma.service';
import { PAGO_AL_RECIBIR_ANTIGUO } from './metodos';

export type Origen = 'web' | 'app';

/**
 * ¿Pago de prueba? Si el evento (o la sesión) viene con livemode=false, o la
 * clave de Stripe es de prueba (sk_test_), el pedido no se manda a proveedores.
 */
export function esPagoDePrueba(
  evento: { livemode?: boolean; data?: { object?: { livemode?: boolean } } },
  env: Record<string, string | undefined>,
): boolean {
  if (evento.livemode === false || evento.data?.object?.livemode === false) return true;
  return Boolean(env.STRIPE_SECRET_KEY?.trim().startsWith('sk_test_'));
}

@Injectable()
export class PagosService {
  private readonly logger = new Logger(PagosService.name);
  private cliente: Stripe | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly pedidos: PedidosService,
  ) {}

  get configurado() {
    return Boolean(process.env.STRIPE_SECRET_KEY?.trim());
  }

  private stripe(): Stripe {
    const clave = process.env.STRIPE_SECRET_KEY?.trim();
    if (!clave) throw new ServiceUnavailableException('El pago no está disponible ahora mismo.');
    this.cliente ??= new Stripe(clave);
    return this.cliente;
  }

  /** Dirección pública del servidor, para que Stripe sepa a dónde volver. */
  base(): string {
    return urlPublica();
  }

  idConToken(numero: string, token: string) {
    return this.pedidos.idConToken(numero, token);
  }

  /**
   * Adónde volver tras pagar, ya con "?" o "&" al final para añadir pago=ok:
   * con cuenta, pedido/<id>?; sin cuenta, el enlace firmado pedido/MC-…?t=…&.
   */
  async rutaPedido(id: string): Promise<string> {
    if (!id) return 'pedido/?';
    const p = await this.prisma.pedido.findUnique({ where: { id }, select: { id: true, numero: true, usuarioId: true, tokenVersion: true } });
    if (!p || p.usuarioId) return `pedido/${id}?`;
    const url = new URL(urlPedido({ id: p.id, numero: numeroPedido(p.numero), tokenVersion: p.tokenVersion }));
    return `${url.pathname.slice(1)}${url.search}&`;
  }

  /** `usuarioId` null: pedido sin cuenta (el controlador ya comprobó el token del enlace). */
  async crearCheckout(usuarioId: string | null, pedidoId: string, origen: Origen) {
    const pedido = await this.prisma.pedido.findFirst({
      where: usuarioId ? { id: pedidoId, usuarioId } : { id: pedidoId, usuarioId: null },
      include: { subpedidos: { include: { lineas: true } } },
    });
    if (!pedido) throw new NotFoundException('Pedido no encontrado.');
    // Pedidos antiguos pagados al recibir (ya no se crean): no se cobran con tarjeta
    if (pedido.metodoPago === PAGO_AL_RECIBIR_ANTIGUO) throw new BadRequestException('Este pedido se paga al recibir.');
    if (pedido.estado !== 'pendiente_pago') throw new BadRequestException('Este pedido ya está pagado.');

    if (!this.configurado) {
      if (process.env.NODE_ENV === 'production') {
        throw new ServiceUnavailableException('El pago no está disponible ahora mismo.');
      }
      this.logger.warn(`Pago SIMULADO del pedido ${pedidoId} (falta STRIPE_SECRET_KEY)`);
      await this.pedidos.marcarPagado(pedido.id, null, pedido.totalCent);
      return { pagado: true as const, simulado: true };
    }

    const lineas = pedido.subpedidos.flatMap((s) => s.lineas);
    const sesion = await this.stripe().checkout.sessions.create(
      {
        mode: 'payment',
        locale: 'es',
        customer_email: pedido.email,
        client_reference_id: pedido.id,
        line_items: [
          ...lineas.map((l) => ({
            quantity: l.cantidad,
            price_data: {
              currency: 'eur',
              unit_amount: l.precioUnidadCent,
              product_data: { name: l.opcion ? `${sinProveedor(l.nombre)} (${sinProveedor(l.opcion)})` : sinProveedor(l.nombre) },
            },
          })),
          // Una línea por envío: "Envío" o "Envío (paquete N)". Nunca el
          // nombre del proveedor (regla de marca, common/marca.ts).
          ...enviosDe(pedido.envios)
            .map((e, i, todos) => ({ ...e, etiqueta: etiquetaEnvio(i, todos.length) }))
            .filter((e) => e.envioCent > 0)
            .map((e) => ({
              quantity: 1,
              price_data: {
                currency: 'eur',
                unit_amount: e.envioCent,
                product_data: { name: e.etiqueta },
              },
            })),
        ],
        metadata: { pedidoId: pedido.id, numero: numeroPedido(pedido.numero) },
        payment_intent_data: { metadata: { pedidoId: pedido.id } },
        // Caduca a los 30 min: los precios y el stock pueden moverse.
        expires_at: Math.floor(Date.now() / 1000) + 30 * 60,
        success_url: `${this.base()}/api/pagos/vuelta?estado=ok&pedido=${pedido.id}&origen=${origen}`,
        cancel_url: `${this.base()}/api/pagos/vuelta?estado=cancelado&pedido=${pedido.id}&origen=${origen}`,
      },
      // Dos toques en "Pagar" dan la misma página, no dos cobros posibles.
      { idempotencyKey: `checkout:${pedido.id}:${Math.floor(Date.now() / (10 * 60_000))}` },
    );
    if (!sesion.url) throw new ServiceUnavailableException('Stripe no ha devuelto la página de pago.');
    return { url: sesion.url };
  }

  async webhook(cuerpo: Buffer, firma: string | undefined) {
    const secreto = process.env.STRIPE_WEBHOOK_SECRET?.trim();
    if (!secreto || !firma) throw new BadRequestException('Falta la firma del webhook.');
    let evento: Stripe.Event;
    try {
      evento = this.stripe().webhooks.constructEvent(cuerpo, firma, secreto);
    } catch {
      throw new BadRequestException('Firma del webhook no válida.');
    }
    if (
      evento.type === 'checkout.session.completed' ||
      evento.type === 'checkout.session.async_payment_succeeded'
    ) {
      const s = evento.data.object;
      const pedidoId = s.metadata?.pedidoId || s.client_reference_id;
      if (s.payment_status === 'paid' && pedidoId) {
        await this.pedidos.marcarPagado(pedidoId, s.id, s.amount_total ?? 0, esPagoDePrueba(evento, process.env));
      }
    }
    return { ok: true };
  }
}
