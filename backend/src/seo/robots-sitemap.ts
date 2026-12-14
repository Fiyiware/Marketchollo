// robots.txt y sitemap.xml (funciones puras; los sirve seo.controller.ts).

/** El dominio oficial: fuera de él (Railway, pruebas) no se indexa nada. */
export const DOMINIO_OFICIAL = 'https://marketchollo.com';

/** Páginas que no se indexan nunca (también llevan noindex en el HTML). */
export const RUTAS_PRIVADAS = ['/admin', '/carrito', '/combinar', '/checkout', '/cuenta', '/pedido/', '/recuperar', '/restablecer', '/buscar', '/_sitemap'];

/** `indexar`: la petición llega por el dominio oficial (si no, se bloquea todo). */
export function robotsTxt(base: string, indexar = base === DOMINIO_OFICIAL): string {
  if (!indexar) {
    return ['# Copia de pruebas: no se indexa. La tienda es https://marketchollo.com', 'User-agent: *', 'Disallow: /', ''].join('\n');
  }
  return [
    'User-agent: *',
    'Allow: /',
    // Las fotos de producto cuelgan de /api/img/: permitidas (gana la regla más específica)
    'Allow: /api/img/',
    'Disallow: /api/',
    ...RUTAS_PRIVADAS.map((r) => `Disallow: ${r}`),
    '',
    `Sitemap: ${base}/sitemap.xml`,
    '',
  ].join('\n');
}

export interface UrlSitemap {
  // Ruta (empieza por /)
  ruta: string;
  lastmod?: Date | null;
}

function escaparXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

export function sitemapXml(base: string, urls: UrlSitemap[]): string {
  const vistas = new Set<string>();
  const filas: string[] = [];
  for (const u of urls) {
    if (vistas.has(u.ruta)) continue;
    vistas.add(u.ruta);
    const lastmod = u.lastmod ? `<lastmod>${u.lastmod.toISOString()}</lastmod>` : '';
    filas.push(`<url><loc>${escaparXml(base + (u.ruta === '/' ? '/' : u.ruta))}</loc>${lastmod}</url>`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${filas.join('\n')}\n</urlset>\n`;
}
