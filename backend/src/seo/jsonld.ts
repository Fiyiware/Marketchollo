// Datos estructurados (schema.org) que se inyectan en el HTML. Solo datos
// reales: sin valoraciones si no hay opiniones, sin priceValidUntil (nada que
// suene a urgencia), sin marcas ni referencias de proveedor y sin "envío
// gratis" (tiene condiciones por paquete): solo la tarifa base real.
import { MARCA } from './plantillas';

export const EMAIL_CONTACTO = 'hola@marketchollo.com';

export interface Miga {
  nombre: string;
  // URL absoluta
  url: string;
}

const org = (base: string) => `${base}/#organizacion`;

export function jsonLdPortada(base: string): unknown {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': org(base),
        name: MARCA,
        alternateName: ['Market Chollo', 'marketchollo.com'],
        url: `${base}/`,
        logo: `${base}/logo-512.png`,
        email: EMAIL_CONTACTO,
        contactPoint: [
          { '@type': 'ContactPoint', contactType: 'customer service', email: EMAIL_CONTACTO, areaServed: 'ES', availableLanguage: 'es' },
        ],
        // sameAs (redes sociales): se añadirá cuando estén los perfiles
      },
      {
        '@type': 'WebSite',
        '@id': `${base}/#web`,
        url: `${base}/`,
        name: MARCA,
        inLanguage: 'es-ES',
        publisher: { '@id': org(base) },
        potentialAction: {
          '@type': 'SearchAction',
          target: { '@type': 'EntryPoint', urlTemplate: `${base}/buscar?q={search_term_string}` },
          'query-input': 'required name=search_term_string',
        },
      },
    ],
  };
}

export function jsonLdMigas(migas: Miga[]): unknown {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: migas.map((m, i) => ({ '@type': 'ListItem', position: i + 1, name: m.nombre, item: m.url })),
  };
}

export function jsonLdCategoria(o: { url: string; nombre: string; descripcion: string; productos: { url: string; nombre: string }[] }): unknown {
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': `${o.url}#pagina`,
    url: o.url,
    name: o.nombre,
    description: o.descripcion,
    inLanguage: 'es-ES',
    ...(o.productos.length
      ? {
          mainEntity: {
            '@type': 'ItemList',
            itemListElement: o.productos.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: p.url, name: p.nombre })),
          },
        }
      : {}),
  };
}

export interface DatosProductoJsonLd {
  base: string;
  url: string;
  sku: string;
  nombre: string;
  descripcion: string;
  imagenes: string[];
  categoria: string;
  precioCent: number;
  disponible: boolean;
  valoracion: number | null;
  opiniones: number;
  envioCent: number;
  plazoMin: number;
  plazoMax: number;
  plazoDevolucionDias: number;
}

const decimal = (cent: number) => (cent / 100).toFixed(2);

export function jsonLdProducto(p: DatosProductoJsonLd): Record<string, unknown> {
  const producto: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    '@id': `${p.url}#producto`,
    name: p.nombre,
    ...(p.descripcion ? { description: p.descripcion } : {}),
    ...(p.imagenes.length ? { image: p.imagenes } : {}),
    sku: p.sku,
    category: p.categoria,
    brand: { '@type': 'Brand', name: MARCA },
    offers: {
      '@type': 'Offer',
      url: p.url,
      priceCurrency: 'EUR',
      // El mismo precio que se ve en la ficha (IVA incluido)
      price: decimal(p.precioCent),
      itemCondition: 'https://schema.org/NewCondition',
      availability: p.disponible ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      seller: { '@id': org(p.base) },
      shippingDetails: {
        '@type': 'OfferShippingDetails',
        shippingRate: { '@type': 'MonetaryAmount', value: decimal(p.envioCent), currency: 'EUR' },
        shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'ES' },
        deliveryTime: {
          '@type': 'ShippingDeliveryTime',
          handlingTime: { '@type': 'QuantitativeValue', minValue: 0, maxValue: 1, unitCode: 'DAY' },
          transitTime: { '@type': 'QuantitativeValue', minValue: p.plazoMin, maxValue: p.plazoMax, unitCode: 'DAY' },
        },
      },
      hasMerchantReturnPolicy: {
        '@type': 'MerchantReturnPolicy',
        applicableCountry: 'ES',
        returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
        merchantReturnDays: p.plazoDevolucionDias,
        returnMethod: 'https://schema.org/ReturnByMail',
        // La devolución la paga el cliente salvo defecto (ver /devoluciones)
        returnFees: 'https://schema.org/ReturnShippingFees',
      },
    },
  };
  // Solo con opiniones reales
  if (p.opiniones > 0 && p.valoracion != null) {
    producto.aggregateRating = { '@type': 'AggregateRating', ratingValue: p.valoracion.toFixed(1), reviewCount: p.opiniones, bestRating: 5, worstRating: 1 };
  }
  return producto;
}

/** Texto para `description`: 1-2 frases, ≤ 300 caracteres, cortado por palabra. */
export function descripcionCorta(texto: string, max = 300): string {
  const t = (texto ?? '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const frases = t.match(/[^.!?]+[.!?]+/g) ?? [];
  let salida = '';
  for (const f of frases) {
    if ((salida + f).trim().length > max) break;
    salida += f;
  }
  if (salida.trim()) return salida.trim();
  const corte = t.slice(0, max);
  return corte.slice(0, corte.lastIndexOf(' ') > 0 ? corte.lastIndexOf(' ') : max).trim();
}
