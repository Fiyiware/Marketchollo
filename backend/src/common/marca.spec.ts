import { etiquetaEnvio, llevaMarcaVendedor, mencionaProveedor, nombreParaCliente, sinProveedor, urlSeguimientoPublica } from './marca';
import { correoPaqueteEnviado, correoPedidoConfirmado } from '../notificaciones/plantillas';

describe('regla de marca: el cliente no ve a los proveedores', () => {
  it('detecta los nombres de proveedor', () => {
    for (const t of ['Enviado por Dropea', 'Producto de BigBuy', 'big buy', 'DROPEA.COM', 'ideal para dropshipping']) {
      expect(mencionaProveedor(t)).toBe(true);
    }
    expect(mencionaProveedor('Lámpara LED de escritorio')).toBe(false);
    expect(mencionaProveedor('Gota a gota (drop)')).toBe(false);
  });

  it('limpia nombres de producto', () => {
    expect(sinProveedor('Lámpara LED - Dropea')).toBe('Lámpara LED');
    expect(sinProveedor('Auriculares BigBuy Bluetooth')).toBe('Auriculares Bluetooth');
    expect(sinProveedor('Organizador (Dropea) de cocina')).toBe('Organizador de cocina');
    expect(sinProveedor('Cabezal Baño Bidet')).toBe('Cabezal Baño Bidet');
  });

  it('etiqueta los envíos sin proveedor', () => {
    expect(etiquetaEnvio(0, 1)).toBe('Envío');
    expect(etiquetaEnvio(1, 2)).toBe('Envío (paquete 2)');
  });

  it('solo enseña el seguimiento de la transportista', () => {
    expect(urlSeguimientoPublica('https://www.tip-sa.com/seguimiento?n=1')).toBe('https://www.tip-sa.com/seguimiento?n=1');
    expect(urlSeguimientoPublica('https://app.dropea.com/tracking/1')).toBeNull();
    expect(urlSeguimientoPublica('https://track.bigbuy.eu/x')).toBeNull();
    expect(urlSeguimientoPublica('https://seguimiento.es/?tienda=dropea')).toBeNull();
    expect(urlSeguimientoPublica('javascript:alert(1)')).toBeNull();
    expect(urlSeguimientoPublica(null)).toBeNull();
  });

  it('los correos no nombran al proveedor', () => {
    const c = correoPedidoConfirmado({
      numero: 'MC-000001',
      nombre: 'Ana',
      lineas: [{ nombre: 'Lámpara - Dropea', opcion: null, cantidad: 1, totalCent: 990 }],
      envios: [{ envioCent: 599 }, { envioCent: 0 }],
      totalCent: 1589,
      paquetes: 2,
      urlPedido: 'https://marketchollo.com/pedido/MC-000001?t=x',
      fecha: new Date('2026-12-11T10:00:00Z'),
      metodoPago: 'tarjeta',
      direccion: { nombre: 'Ana', apellidos: 'P', direccion: 'Calle 1', codigoPostal: '28013', ciudad: 'Madrid', provincia: 'Madrid' },
    });
    expect(c.html).toContain('Envío (paquete 1)');
    expect(c.html).not.toMatch(/dropea|bigbuy|proveedor/i);
    const e = correoPaqueteEnviado({
      numero: 'MC-000001',
      seguimiento: 'TS123',
      urlSeguimiento: 'https://app.dropea.com/t/1',
      urlPedido: 'https://marketchollo.com/pedido/MC-000001?t=x',
    });
    expect(e.html).not.toMatch(/dropea|Seguir el envío/i);
  });
});

describe('nombre que ve el cliente', () => {
  it('quita la marca del vendedor y su código', () => {
    expect(nombreParaCliente('Antena de TV Digital 4K Green Lyca GL70888')).toBe('Antena de TV Digital 4K');
    expect(nombreParaCliente('GREEN LYCA 51 en 1 – Juego de Destornillador de Precisión')).toBe('51 en 1 – Juego de Destornillador de Precisión');
    expect(llevaMarcaVendedor('Báscula de Equipaje Green Lyca GL70513')).toBe(true);
    expect(llevaMarcaVendedor('Lámpara verde')).toBe(false);
  });

  it('quita coletillas técnicas y emojis', () => {
    expect(nombreParaCliente('Caja de embalaje (ID: 11913, SKU: CAJAEMBALAJE)')).toBe('Caja de embalaje');
    expect(nombreParaCliente('Calentador de Cera 100W 💆‍♀️✨')).toBe('Calentador de Cera 100W');
  });

  it('pasa los nombres EN MAYÚSCULAS a normal, sin tocar siglas ni modelos', () => {
    expect(nombreParaCliente('FOCO LED CON PLACA SOLAR 100W')).toBe('Foco LED con placa solar 100W');
    expect(nombreParaCliente('Altavoz Charge 3')).toBe('Altavoz Charge 3');
  });
});
