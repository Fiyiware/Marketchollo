import { mencionaProveedor } from '../common/marca';
import {
  componerHtml,
  DatosTienda,
  escaparHtml,
  etiquetasHead,
  jsonEnScript,
  MAX_DESCRIPCION,
  MAX_TITULO,
  recortar,
  ROBOTS_INDEXAR,
  textosCategoria,
  textosDevoluciones,
  textosPortada,
  textosProducto,
} from './plantillas';

const TIENDA: DatosTienda = { plazoDevolucionDias: 14, envioGratisDesdeCent: 4900, tarjeta: true, contraReembolso: true };

describe('plantillas SEO', () => {
  it('portada: la del brief, con la marca delante y dentro de los límites', () => {
    const t = textosPortada(TIENDA);
    expect(t.titulo).toBe('Marketchollo | Chollos online con envío en 24-72 h');
    expect(t.descripcion).toBe(
      'Chollos online con envío en 24-72 h. Paga con tarjeta o contrarreembolso. Devolución en 14 días y envío gratis en pedidos desde 49 € (según condiciones).',
    );
    expect(t.descripcion.length).toBeLessThanOrEqual(MAX_DESCRIPCION);
  });

  it('no anuncia formas de pago que no se pueden usar y usa los valores reales', () => {
    const solo = textosPortada({ ...TIENDA, tarjeta: false, plazoDevolucionDias: 30, envioGratisDesdeCent: 2900 }).descripcion;
    expect(solo).not.toMatch(/tarjeta/);
    expect(solo).toMatch(/contrarreembolso/);
    expect(solo).toMatch(/30 días/);
    expect(solo).toMatch(/envío gratis en pedidos desde 29 € \(según condiciones\)/);
    const sinReembolso = textosPortada({ ...TIENDA, contraReembolso: false }).descripcion;
    expect(sinReembolso).not.toMatch(/contrarreembolso/);
    expect(sinReembolso).toMatch(/Pago seguro con tarjeta/);
  });

  it('categoría y subcategoría', () => {
    expect(textosCategoria(TIENDA, 'Hogar y cocina').titulo).toBe('Hogar y cocina: chollos online | Marketchollo');
    expect(textosCategoria(TIENDA, 'Hogar y cocina').descripcion).toMatch(/^Chollos de hogar y cocina con envío en 24-72 h\./);
    expect(textosCategoria(TIENDA, 'Cocina', 'Hogar').titulo).toBe('Cocina baratos y chollos | Marketchollo');
    const largo = textosCategoria(TIENDA, 'Accesorios de iluminación decorativa para exterior', 'Hogar');
    expect(largo.titulo.length).toBeLessThanOrEqual(MAX_TITULO);
    expect(largo.titulo.endsWith('| Marketchollo')).toBe(true);
  });

  it('producto: nombre + precio, cortado por palabra para caber en 60', () => {
    const t = textosProducto(TIENDA, {
      nombre: '51 en 1 Juego de Destornillador de Precisión Portátil con Estuche Magnético',
      precioCent: 990,
      plazoMin: 1,
      plazoMax: 3,
      pagoAlRecibir: true,
      envioGratisDesdeCent: 4900,
    });
    expect(t.titulo.length).toBeLessThanOrEqual(MAX_TITULO);
    expect(t.titulo).toBe("51 en 1 Juego de Destornillador por 9,90 € | Marketchollo");
    expect(t.titulo).not.toMatch(/…/);
    expect(t.descripcion.length).toBeLessThanOrEqual(MAX_DESCRIPCION);
    expect(t.descripcion).toMatch(/por 9,90 €\. Envío en 24-72 h a la península, pago con tarjeta o contrarreembolso y devolución en 14 días\./);
  });

  it('producto sin pago al recibir: solo tarjeta; y con una frase real de la descripción si cabe', () => {
    const t = textosProducto(TIENDA, {
      nombre: 'Lámpara LED',
      precioCent: 1290,
      plazoMin: 1,
      plazoMax: 3,
      pagoAlRecibir: false,
      envioGratisDesdeCent: null,
      descripcionPlana: 'Luz cálida regulable para el salón. Tres modos de color.',
    });
    expect(t.descripcion).toMatch(/pago con tarjeta y devolución en 14 días\.$/);
    expect(t.descripcion).not.toMatch(/contrarreembolso/);
    expect(t.descripcion.startsWith('Luz cálida regulable para el salón.')).toBe(true);
    expect(t.descripcion.length).toBeLessThanOrEqual(MAX_DESCRIPCION);
  });

  it('el envío gratis siempre "en pedidos desde X € (según condiciones)", sin perder la devolución y en ≤ 155', () => {
    const nombres = ['Hogar y cocina', 'Belleza y cuidado personal', 'Papelería y manualidades', 'Electrónica', 'Accesorios de iluminación decorativa para exterior'];
    const textos = [textosPortada(TIENDA).descripcion, ...nombres.map((n) => textosCategoria(TIENDA, n).descripcion)];
    for (const d of textos) {
      expect(d.length).toBeLessThanOrEqual(MAX_DESCRIPCION);
      expect(d).toMatch(/Devolución en 14 días/);
      expect(d).not.toMatch(/gratis desde/);
    }
    expect(textosCategoria(TIENDA, 'Hogar y cocina').descripcion).toMatch(/envío gratis en pedidos desde 49 € \(según condiciones\)\.$/);
    const prod = textosProducto(TIENDA, { nombre: 'Lámpara', precioCent: 990, plazoMin: 1, plazoMax: 3, pagoAlRecibir: false, envioGratisDesdeCent: 4900 }).descripcion;
    expect(prod).toMatch(/Envío gratis en pedidos desde 49 € \(según condiciones\)\.$/);
    expect(prod.length).toBeLessThanOrEqual(MAX_DESCRIPCION);
  });

  it('ningún texto lleva nombres de proveedor ni urgencia', () => {
    const textos = [textosPortada(TIENDA), textosCategoria(TIENDA, 'Hogar'), textosDevoluciones(TIENDA)];
    for (const t of textos) {
      expect(mencionaProveedor(t.titulo + t.descripcion)).toBe(false);
      expect(t.titulo + t.descripcion).not.toMatch(/últimas|solo hoy|corre|se acaba/i);
    }
  });

  it('recortar no deja palabras a medias ni puntuación colgando', () => {
    expect(recortar('uno dos tres cuatro', 12)).toBe('uno dos tres');
    expect(recortar('uno, dos, tres', 9)).toBe('uno, dos');
    expect(recortar('Reloj inteligente deportivo con pulsómetro', 32)).toBe('Reloj inteligente deportivo');
  });

  it('escapa HTML en atributos y JSON-LD', () => {
    expect(escaparHtml('"a" <b> & \'c\'')).toBe('&quot;a&quot; &lt;b&gt; &amp; &#39;c&#39;');
    const js = jsonEnScript({ n: '</script><script>alert(1)</script> ' });
    expect(js).not.toMatch(/<\/script>/);
    expect(JSON.parse(js)).toEqual({ n: '</script><script>alert(1)</script> ' });
  });

  it('componerHtml deja un solo <title> (quita el vacío de expo-router) y mete las etiquetas', () => {
    const plantilla =
      '<!DOCTYPE html><html lang="es"><head><title data-rh="true"></title><meta charSet="utf-8"/><meta name="description" content="vieja"/><title>Marketchollo · Chollos del día</title></head><body><div id="root"></div></body></html>';
    const html = componerHtml(plantilla, {
      titulo: 'A & B | Marketchollo',
      descripcion: 'Desc "x"',
      robots: ROBOTS_INDEXAR,
      canonical: 'https://marketchollo.com/',
      imagen: 'https://marketchollo.com/og-default.png',
      jsonLd: [{ '@type': 'WebSite' }],
    });
    expect(html.match(/<title[^>]*>/g)).toHaveLength(1);
    expect(html).toContain('<title>A &amp; B | Marketchollo</title>');
    expect(html.match(/name="description"/g)).toHaveLength(1);
    expect(html).toContain('content="Desc &quot;x&quot;"');
    expect(html).toContain('<link rel="canonical" href="https://marketchollo.com/">');
    expect(html).toContain('property="og:image"');
    expect(html).toContain('<script type="application/ld+json">{"@type":"WebSite"}</script></head>');
    expect(html).toContain('lang="es"');
  });

  it('páginas privadas: noindex y sin canonical ni Open Graph', () => {
    const h = etiquetasHead({ titulo: 'Carrito | Marketchollo', robots: 'noindex,nofollow', sinReferrer: true });
    expect(h).toContain('content="noindex,nofollow"');
    expect(h).toContain('name="referrer" content="no-referrer"');
    expect(h).not.toContain('canonical');
    expect(h).not.toContain('og:');
  });
});
