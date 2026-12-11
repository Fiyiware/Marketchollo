import { mencionaProveedor } from '../common/marca';
import { descripcionCorta, jsonLdMigas, jsonLdPortada, jsonLdProducto } from './jsonld';

const base = 'https://marketchollo.com';
const producto = {
  base,
  url: `${base}/producto/lampara-led-c4040a7d`,
  sku: 'c4040a7d-0ba5-48a1-aaa5-0402e1bf997b',
  nombre: 'Lámpara LED',
  descripcion: 'Luz cálida.',
  imagenes: [`${base}/api/img/abc`],
  categoria: 'Hogar > Iluminación',
  precioCent: 990,
  disponible: true,
  valoracion: null,
  opiniones: 0,
  envioCent: 599,
  plazoMin: 1,
  plazoMax: 3,
  plazoDevolucionDias: 14,
};

describe('JSON-LD', () => {
  it('Product con el precio de la ficha, envío y devolución reales', () => {
    const j = jsonLdProducto(producto) as any;
    expect(j['@type']).toBe('Product');
    expect(j.offers.price).toBe('9.90');
    expect(j.offers.priceCurrency).toBe('EUR');
    expect(j.offers.availability).toBe('https://schema.org/InStock');
    expect(j.offers.shippingDetails.shippingRate.value).toBe('5.99');
    expect(j.offers.shippingDetails.deliveryTime.transitTime).toMatchObject({ minValue: 1, maxValue: 3 });
    expect(j.offers.hasMerchantReturnPolicy.merchantReturnDays).toBe(14);
    expect(j.offers.priceValidUntil).toBeUndefined();
    expect(j.brand.name).toBe('Marketchollo');
    expect(mencionaProveedor(JSON.stringify(j))).toBe(false);
  });

  it('sin opiniones no hay aggregateRating; con opiniones reales, sí', () => {
    expect((jsonLdProducto(producto) as any).aggregateRating).toBeUndefined();
    expect((jsonLdProducto({ ...producto, valoracion: 4.56, opiniones: 3 }) as any).aggregateRating).toMatchObject({ ratingValue: '4.6', reviewCount: 3 });
  });

  it('agotado: OutOfStock', () => {
    expect((jsonLdProducto({ ...producto, disponible: false }) as any).offers.availability).toBe('https://schema.org/OutOfStock');
  });

  it('portada: Organization (sin sameAs) + WebSite con búsqueda', () => {
    const j = jsonLdPortada(base) as any;
    const [org, web] = j['@graph'];
    expect(org['@type']).toBe('Organization');
    expect(org.logo).toBe(`${base}/logo-512.png`);
    expect(org.sameAs).toBeUndefined();
    expect(web.potentialAction.target.urlTemplate).toBe(`${base}/buscar?q={search_term_string}`);
    expect(() => JSON.parse(JSON.stringify(j))).not.toThrow();
  });

  it('migas en orden', () => {
    const j = jsonLdMigas([{ nombre: 'Inicio', url: `${base}/` }, { nombre: 'Hogar', url: `${base}/categoria/hogar` }]) as any;
    expect(j.itemListElement.map((i: any) => i.position)).toEqual([1, 2]);
  });

  it('descripción corta: frases enteras hasta 300', () => {
    const larga = 'Primera frase de prueba. '.repeat(30);
    const c = descripcionCorta(larga);
    expect(c.length).toBeLessThanOrEqual(300);
    expect(c.endsWith('.')).toBe(true);
  });
});
