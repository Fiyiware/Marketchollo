// El webhook de Stripe de punta a punta (sin red): cliente construido de
// verdad (con `import Stripe from 'stripe'` daba "stripe_1.default is not a
// constructor"), firma real, pago de prueba que no sale a proveedores y pago
// real que sí.
import Stripe = require('stripe');
import { PagosService } from './pagos.service';

describe('webhook de Stripe', () => {
  const secreto = 'whsec_prueba';
  let marcarPagado: jest.Mock;
  let pagos: PagosService;
  const antes = { ...process.env };

  beforeEach(() => {
    marcarPagado = jest.fn().mockResolvedValue(true);
    pagos = new PagosService({} as never, { marcarPagado } as never);
    process.env.STRIPE_WEBHOOK_SECRET = secreto;
  });
  afterEach(() => {
    process.env = { ...antes };
  });

  function llamar(livemode: boolean) {
    const cuerpo = JSON.stringify({
      id: 'evt_1',
      object: 'event',
      type: 'checkout.session.completed',
      livemode,
      data: {
        object: { id: 'cs_1', livemode, payment_status: 'paid', amount_total: 1989, metadata: { pedidoId: 'p1' } },
      },
    });
    // El mismo `import Stripe = require('stripe')` que usa el servicio: con
    // `import Stripe from 'stripe'` esto fallaba en ejecución.
    const firma = new Stripe('sk_test_x').webhooks.generateTestHeaderString({ payload: cuerpo, secret: secreto });
    return pagos.webhook(Buffer.from(cuerpo), firma);
  }

  it('construye el cliente de Stripe', () => {
    process.env.STRIPE_SECRET_KEY = 'sk_test_x';
    const cliente = (pagos as unknown as { stripe(): Stripe }).stripe();
    expect(cliente.webhooks).toBeDefined();
    expect(typeof cliente.checkout.sessions.create).toBe('function');
  });

  it('un pago de prueba (livemode=false) se marca como prueba', async () => {
    process.env.STRIPE_SECRET_KEY = 'sk_live_x';
    await expect(llamar(false)).resolves.toEqual({ ok: true });
    expect(marcarPagado).toHaveBeenCalledWith('p1', 'cs_1', 1989, true);
  });

  it('con clave sk_test_ también es prueba aunque el evento diga livemode', async () => {
    process.env.STRIPE_SECRET_KEY = 'sk_test_x';
    await llamar(true);
    expect(marcarPagado).toHaveBeenCalledWith('p1', 'cs_1', 1989, true);
  });

  it('un pago real con clave real va a proveedores', async () => {
    process.env.STRIPE_SECRET_KEY = 'sk_live_x';
    await llamar(true);
    expect(marcarPagado).toHaveBeenCalledWith('p1', 'cs_1', 1989, false);
  });

  it('una firma mala se rechaza', async () => {
    process.env.STRIPE_SECRET_KEY = 'sk_live_x';
    await expect(pagos.webhook(Buffer.from('{}'), 't=1,v1=mala')).rejects.toThrow('Firma del webhook no válida.');
  });
});
