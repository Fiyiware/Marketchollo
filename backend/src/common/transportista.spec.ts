import { transportistaDeUrl } from './transportista';

describe('transportista a partir del enlace público', () => {
  it('reconoce las habituales', () => {
    expect(transportistaDeUrl('https://www.correos.es/es/es/herramientas/localizador/envios?numero=1')).toBe('Correos');
    expect(transportistaDeUrl('https://s.correosexpress.com/SeguimientoSinCP/search?n=1')).toBe('Correos Express');
    expect(transportistaDeUrl('https://www.seur.com/livetracking/?segOnlineIdentificador=1')).toBe('SEUR');
    expect(transportistaDeUrl('https://www.gls-spain.es/es/ayuda/seguimiento-envio/?match=1')).toBe('GLS');
    expect(transportistaDeUrl('https://www.tip-sa.com/es/seguimiento')).toBe('TIPSA');
    expect(transportistaDeUrl('https://www.nacex.es/seguimientoDetalle.do')).toBe('Nacex');
    expect(transportistaDeUrl('https://www.mrw.es/seguimiento_envios/')).toBe('MRW');
  });
  it('si no la conoce (o es de un proveedor), no dice nada', () => {
    expect(transportistaDeUrl('https://track.dropea.com/x')).toBeNull();
    expect(transportistaDeUrl('https://ejemplo.com/correos.es')).toBeNull();
    expect(transportistaDeUrl(null)).toBeNull();
    expect(transportistaDeUrl('no es url')).toBeNull();
  });
});
