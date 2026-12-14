import { esPagoDePrueba } from './pagos.service';
import { tarjetaDisponible } from './metodos';

describe('métodos de pago', () => {
  it('el pago simulado nunca está en producción', () => {
    expect(tarjetaDisponible({ NODE_ENV: 'production' })).toBe(false);
    expect(tarjetaDisponible({ NODE_ENV: 'production', STRIPE_SECRET_KEY: 'sk_x' })).toBe(true);
    expect(tarjetaDisponible({ NODE_ENV: 'development' })).toBe(true);
  });
});

describe('pagos de prueba de Stripe', () => {
  it('livemode=false o clave sk_test_ → prueba (no se manda a proveedores)', () => {
    expect(esPagoDePrueba({ livemode: false }, {})).toBe(true);
    expect(esPagoDePrueba({ livemode: true, data: { object: { livemode: false } } }, {})).toBe(true);
    expect(esPagoDePrueba({ livemode: true }, { STRIPE_SECRET_KEY: 'sk_test_123' })).toBe(true);
    expect(esPagoDePrueba({ livemode: true, data: { object: { livemode: true } } }, { STRIPE_SECRET_KEY: 'sk_live_123' })).toBe(false);
  });
});
