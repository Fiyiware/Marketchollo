import { firmaDropea, firmaDropeaValida } from './firma';

describe('firma de webhooks de Dropea', () => {
  const secreto = 'a'.repeat(64);
  const cuerpo = Buffer.from('{"topic":"order.status.changed","id":"123"}');

  it('acepta la firma correcta', () => {
    expect(firmaDropeaValida(cuerpo, firmaDropea(cuerpo, secreto), secreto)).toBe(true);
  });

  it('rechaza un cuerpo tocado, otra clave o sin cabecera', () => {
    const firma = firmaDropea(cuerpo, secreto);
    expect(firmaDropeaValida(Buffer.from(cuerpo.toString() + ' '), firma, secreto)).toBe(false);
    expect(firmaDropeaValida(cuerpo, firma, 'b'.repeat(64))).toBe(false);
    expect(firmaDropeaValida(cuerpo, undefined, secreto)).toBe(false);
    expect(firmaDropeaValida(cuerpo, firma, undefined)).toBe(false);
  });

  it('tiene el formato sha256=base64', () => {
    expect(firmaDropea(cuerpo, secreto)).toMatch(/^sha256=[A-Za-z0-9+/]+=*$/);
  });
});
