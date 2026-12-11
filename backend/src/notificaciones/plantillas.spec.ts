import { mencionaProveedor } from '../common/marca';
import { correoPedidoConfirmado, correoRecuperarClave, desgloseIva } from './plantillas';

describe('correo de confirmación (resumen del pedido)', () => {
  const antes = { ...process.env };
  afterEach(() => {
    process.env = { ...antes };
  });

  const datos = {
    numero: 'MC-000018',
    nombre: 'Ana',
    lineas: [{ nombre: 'Lámpara LED - Dropea', opcion: 'BigBuy blanco', cantidad: 2, totalCent: 2980 }],
    envios: [{ envioCent: 599 }],
    totalCent: 3579,
    paquetes: 1,
    urlPedido: 'https://marketchollo.com/pedido/MC-000018?t=abc',
    fecha: new Date('2026-12-10T23:30:00Z'),
    metodoPago: 'tarjeta',
    direccion: { nombre: 'Ana', apellidos: 'Pérez', direccion: 'Calle Mayor 1, 3.º B', codigoPostal: '28013', ciudad: 'Madrid', provincia: 'Madrid' },
  };

  it('base + IVA = total, al céntimo', () => {
    for (const total of [1, 99, 1990, 3579, 12345, 99999]) {
      const d = desgloseIva(total);
      expect(d.baseCent + d.ivaCent).toBe(total);
      expect(d.baseCent).toBe(Math.round(total / 1.21));
    }
  });

  it('lleva enlace con token, dirección, forma de pago, fecha, IVA, 14 días y contacto', () => {
    process.env.URL_PUBLICA = 'https://marketchollo.com';
    const { asunto, html } = correoPedidoConfirmado(datos);
    expect(asunto).toBe('Pedido MC-000018 confirmado');
    expect(html).toContain('href="https://marketchollo.com/pedido/MC-000018?t=abc"');
    expect(html).toContain('Ver el estado de mi pedido');
    expect(html).toContain('Calle Mayor 1, 3.º B');
    expect(html).toContain('28013 Madrid (Madrid)');
    expect(html).toContain('Tarjeta (pago seguro)');
    // 23:30 UTC del 10 es el 11 en España
    expect(html).toContain('11 de diciembre de 2026');
    const iva = desgloseIva(3579);
    expect(html).toContain(`Base imponible ${(iva.baseCent / 100).toFixed(2).replace('.', ',')}`);
    expect(html).toContain('IVA (21 %)');
    expect(html).toContain('Precios con IVA incluido');
    expect(html).toContain('Puedes devolver tu pedido en 14 días');
    expect(html).toContain('https://marketchollo.com/devoluciones');
    expect(html).toContain('hola@marketchollo.com');
    expect(html).toContain('no es una factura');
  });

  it('pago al recibir', () => {
    const { html } = correoPedidoConfirmado({ ...datos, metodoPago: 'contra_reembolso', pagoAlRecibir: { totalCent: 3579, porPaquete: [3579] } });
    expect(html).toContain('Pago al recibir');
    expect(html).toContain('Pagarás');
  });

  it('nunca nombra a un proveedor', () => {
    const { html } = correoPedidoConfirmado(datos);
    expect(mencionaProveedor(html)).toBe(false);
  });

  it('pie con los datos del vendedor de la variable, sin inventar', () => {
    expect(correoPedidoConfirmado(datos).html).toContain('Marketchollo · Envíos solo a la península');
    process.env.VENDEDOR_DATOS = 'Marketchollo · Razón Social S.L.';
    expect(correoPedidoConfirmado(datos).html).toContain('Marketchollo · Razón Social S.L.');
  });

  it('correo de recuperar contraseña', () => {
    const { asunto, html } = correoRecuperarClave({ nombre: 'Ana', url: 'https://marketchollo.com/restablecer?t=x', minutos: 30 });
    expect(asunto).toContain('contraseña');
    expect(html).toContain('30 minutos');
    expect(html).toContain('href="https://marketchollo.com/restablecer?t=x"');
  });
});
