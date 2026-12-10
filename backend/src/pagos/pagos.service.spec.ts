// El cliente de Stripe se construye de verdad (sin red). Con
// `import Stripe from 'stripe'` compilaba pero en ejecución daba
// "stripe_1.default is not a constructor" y el pago con tarjeta caía.
import Stripe = require('stripe');
import { PagosService } from './pagos.service';

describe('PagosService con Stripe', () => {
  const secreto = 'whsec_prueba';
  const antes = { ...process.env };
  let marcarPagado: jest.Mock;
  let pagos: PagosService;

  beforeEach(() => {
    process.env.STRIPE_SECRET_KEY = 'sk_test_x';
    process.env.STRIPE_WEBHOOK_SECRET = secreto;
    marcarPagado = jest.fn().mockResolvedValue(true);
    pagos = new PagosService({} as never, { marcarPagado } as never);
  });
  afterEach(() => {
    process.env = { ...antes };
  });

  it('construye el cliente de Stripe', () => {
    const cliente = (pagos as unknown as { stripe(): Stripe }).stripe();
    expect(cliente.webhooks).toBeDefined();
    expect(typeof cliente.checkout.sessions.create).toBe('function');
  });

  it('verifica la firma del webhook y marca el pedido pagado', async () => {
    const cuerpo = JSON.stringify({
      id: 'evt_1',
      object: 'event',
      type: 'checkout.session.completed',
      data: { object: { id: 'cs_1', payment_status: 'paid', amount_total: 1989, metadata: { pedidoId: 'p1' } } },
    });
    const firma = new Stripe('sk_test_x').webhooks.generateTestHeaderString({ payload: cuerpo, secret: secreto });
    await expect(pagos.webhook(Buffer.from(cuerpo), firma)).resolves.toEqual({ ok: true });
    expect(marcarPagado).toHaveBeenCalledWith('p1', 'cs_1', 1989);
  });

  it('rechaza una firma mala', async () => {
    await expect(pagos.webhook(Buffer.from('{}'), 't=1,v1=mala')).rejects.toThrow('Firma del webhook no válida.');
  });
});
