import { firmarTokenPedido, tokenPedidoValido, urlPedido } from './token-pedido';

describe('token del enlace al pedido', () => {
  const antes = { ...process.env };
  beforeEach(() => {
    process.env.JWT_SECRET = 'x'.repeat(40);
    delete process.env.PEDIDO_TOKEN_SECRET;
  });
  afterEach(() => {
    process.env = { ...antes };
  });

  it('firma estable de 32 caracteres url-safe', () => {
    const a = firmarTokenPedido('p1', 0);
    expect(a).toHaveLength(32);
    expect(a).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(firmarTokenPedido('p1', 0)).toBe(a);
    expect(tokenPedidoValido('p1', 0, a)).toBe(true);
  });

  it('un token manipulado o de otro pedido no vale', () => {
    const a = firmarTokenPedido('p1', 0);
    const otro = (a[0] === 'A' ? 'B' : 'A') + a.slice(1);
    expect(tokenPedidoValido('p1', 0, otro)).toBe(false);
    expect(tokenPedidoValido('p2', 0, a)).toBe(false);
    expect(tokenPedidoValido('p1', 0, a.slice(0, 31))).toBe(false);
    expect(tokenPedidoValido('p1', 0, undefined)).toBe(false);
  });

  it('subir tokenVersion invalida los enlaces anteriores', () => {
    const a = firmarTokenPedido('p1', 0);
    expect(tokenPedidoValido('p1', 1, a)).toBe(false);
    expect(tokenPedidoValido('p1', 1, firmarTokenPedido('p1', 1))).toBe(true);
  });

  it('cambia con el secreto y PEDIDO_TOKEN_SECRET manda sobre JWT_SECRET', () => {
    const conJwt = firmarTokenPedido('p1');
    process.env.PEDIDO_TOKEN_SECRET = 'otro-secreto';
    expect(firmarTokenPedido('p1')).not.toBe(conJwt);
  });

  it('el enlace va a la web pública', () => {
    process.env.URL_PUBLICA = 'https://marketchollo.com/';
    expect(urlPedido({ id: 'p1', numero: 'MC-000018', tokenVersion: 0 })).toBe(
      `https://marketchollo.com/pedido/MC-000018?t=${firmarTokenPedido('p1', 0)}`,
    );
  });
});
