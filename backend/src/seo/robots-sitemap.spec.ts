import { robotsTxt, sitemapXml } from './robots-sitemap';

describe('robots.txt', () => {
  it('dominio oficial: permite las fotos, bloquea API y páginas privadas, y da el sitemap', () => {
    const r = robotsTxt('https://marketchollo.com');
    expect(r).toContain('Allow: /api/img/');
    expect(r).toContain('Disallow: /api/');
    for (const p of ['/admin', '/carrito', '/combinar', '/checkout', '/cuenta', '/pedido/', '/recuperar', '/restablecer', '/buscar', '/_sitemap']) {
      expect(r).toContain(`Disallow: ${p}\n`);
    }
    expect(r).not.toContain('_expo');
    expect(r).toContain('Sitemap: https://marketchollo.com/sitemap.xml');
  });

  it('fuera del dominio oficial no se indexa nada', () => {
    expect(robotsTxt('https://marketchollo-production.up.railway.app')).toContain('Disallow: /\n');
    expect(robotsTxt('https://marketchollo.com', false)).toContain('Disallow: /\n');
  });
});

describe('sitemap.xml', () => {
  it('URLs absolutas, escapadas, sin repetidas y con lastmod', () => {
    const xml = sitemapXml('https://marketchollo.com', [
      { ruta: '/' },
      { ruta: '/categoria/hogar' },
      { ruta: '/categoria/hogar' },
      { ruta: '/producto/a-&-b-c4040a7d', lastmod: new Date('2026-12-11T10:00:00Z') },
    ]);
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml.match(/<url>/g)).toHaveLength(3);
    expect(xml).toContain('<loc>https://marketchollo.com/</loc>');
    expect(xml).toContain('<loc>https://marketchollo.com/producto/a-&amp;-b-c4040a7d</loc><lastmod>2026-12-11T10:00:00.000Z</lastmod>');
    expect(xml).not.toMatch(/priority|changefreq/);
  });
});
