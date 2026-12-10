import { etiquetaEnvio, mencionaProveedor, sinProveedor, urlSeguimientoPublica } from './marca';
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
    });
    expect(c.html).toContain('Envío (paquete 1)');
    expect(c.html).not.toMatch(/dropea|bigbuy|proveedor/i);
    const e = correoPaqueteEnviado('MC-000001', 'TS123', 'https://app.dropea.com/t/1');
    expect(e.html).not.toMatch(/dropea|Seguir el envío/i);
  });
});
