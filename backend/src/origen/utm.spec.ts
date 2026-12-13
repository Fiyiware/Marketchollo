import { filasPorOrigen, limpiarValorUtm, normalizarUtm, rutaDeVisita, SIN_ORIGEN, utmParaPedido } from './utm';

describe('limpiarValorUtm', () => {
  it('minúsculas, sin espacios a los lados y sin caracteres raros', () => {
    expect(limpiarValorUtm('  Instagram ')).toBe('instagram');
    expect(limpiarValorUtm('Navidad 2026')).toBe('navidad_2026');
    expect(limpiarValorUtm('<script>alert(1)</script>')).toBe('scriptalert1script');
    expect(limpiarValorUtm('calefactor-mini-1a2b3c4d')).toBe('calefactor-mini-1a2b3c4d');
  });

  it('vacío o que no es texto: null; como mucho 100 caracteres', () => {
    expect(limpiarValorUtm('')).toBeNull();
    expect(limpiarValorUtm('   ')).toBeNull();
    expect(limpiarValorUtm(undefined)).toBeNull();
    expect(limpiarValorUtm(42)).toBeNull();
    expect(limpiarValorUtm('a'.repeat(300))).toHaveLength(100);
  });
});

describe('normalizarUtm / utmParaPedido', () => {
  it('sin utm_source no hay origen', () => {
    expect(normalizarUtm({ utmMedium: 'bio' })).toBeNull();
    expect(normalizarUtm(null)).toBeNull();
    expect(utmParaPedido(undefined)).toEqual({ utmSource: null, utmMedium: null, utmCampaign: null, utmContent: null });
  });

  it('guarda los cuatro, limpios', () => {
    expect(utmParaPedido({ utmSource: 'TikTok', utmMedium: 'Bio', utmCampaign: 'Navidad', utmContent: 'producto-x' })).toEqual({
      utmSource: 'tiktok',
      utmMedium: 'bio',
      utmCampaign: 'navidad',
      utmContent: 'producto-x',
    });
  });
});

describe('rutaDeVisita', () => {
  it('solo páginas de la web, sin la query', () => {
    expect(rutaDeVisita('/redes?from=instagram')).toBe('/redes');
    expect(rutaDeVisita('/producto/x#fotos')).toBe('/producto/x');
    expect(rutaDeVisita('https://otra.com/')).toBeNull();
    expect(rutaDeVisita('//otra.com')).toBeNull();
    expect(rutaDeVisita('/api/admin')).toBeNull();
    expect(rutaDeVisita(undefined)).toBeNull();
  });
});

describe('filasPorOrigen', () => {
  it('junta visitas y pedidos por origen y medio, con la conversión', () => {
    const filas = filasPorOrigen(
      [
        { utmSource: 'instagram', utmMedium: 'bio', visitas: 200 },
        { utmSource: 'tiktok', utmMedium: 'bio', visitas: 50 },
      ],
      [
        { utmSource: 'instagram', utmMedium: 'bio', pedidos: 4, importeCent: 10000 },
        { utmSource: null, utmMedium: null, pedidos: 9, importeCent: 30000 },
      ],
    );
    expect(filas).toEqual([
      { origen: 'instagram', medio: 'bio', visitas: 200, pedidos: 4, importeCent: 10000, conversion: 0.02 },
      { origen: 'tiktok', medio: 'bio', visitas: 50, pedidos: 0, importeCent: 0, conversion: 0 },
      // Los directos siempre al final, sin conversión (sus visitas no se apuntan)
      { origen: SIN_ORIGEN, medio: null, visitas: 0, pedidos: 9, importeCent: 30000, conversion: null },
    ]);
  });
});
