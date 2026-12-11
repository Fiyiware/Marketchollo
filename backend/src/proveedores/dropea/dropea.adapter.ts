// Adaptador de Dropea, nuestro proveedor principal para los chollos baratos.
//
// API pública para dropshippers (OpenAPI 3):
//   docs  https://public-api.dropea.com/dropshipper/docs
//   spec  https://public-api.dropea.com/dropshipper/openapi.json
// Fuente de todo lo de aquí: la guía técnica del 10/12/2026 (PROVEEDORES.md).
// Lo marcado "VERIFICAR" son formas de respuesta que la guía no detalla: hay
// que contrastarlas con la spec la primera vez que tengamos clave.
//
// Lo importante:
//  - Un host por mercado; España es https://es.public-api.dropea.com
//  - Límite: 60 peticiones/minuto por clave. El catálogo (~4.150 productos,
//    100 por página) son ~42 peticiones: se espera 1,1 s entre páginas.
//  - Crear un pedido lo deja en PENDING; hay que llamar a /confirm. Sin
//    confirmar en 10 días, Dropea lo cancela.
//  - Un pedido NO puede mezclar proveedores internos (owner) y lleva como
//    máximo 10 productos. El reparto se hace antes, en pedidos/reparto.ts.
//  - Hace falta un `store_id` de una tienda GENERIC verificada por DNS.
//  - Los prepagados (STRIPE/PAID) tiran del monedero: tiene que haber saldo.
import { createHash } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import {
  AdaptadorProveedor,
  BorradorPedidoProveedor,
  EstadoPedidoProveedor,
  EstadoUnificado,
  LineaEnvio,
  ProductoProveedor,
  ResultadoPedidoProveedor,
  StockProveedor,
} from '../adaptador';
import { clasificar } from '../categorias';
import { catalogoEjemplo } from '../ejemplo/catalogo-ejemplo';
import { crearPedidoSimulado, estadoSimulado } from '../ejemplo/pedidos-ejemplo';
import { costeEnvioDropea, pesoFacturable, pesoTotal } from '../envios';
import { ivaDelProveedor } from './iva-proveedor';
import { imagenesParaTienda } from '../../imagenes/rutas';
import { lineasParaCobrar } from '../../pagos/contra-reembolso';
import { ErrorTransitorio } from '../adaptador';
import { ErrorProveedor, esperar, peticionJson } from '../http';

const POR_PAGINA = 100;

// Nombres de las categorías de Dropea por su id, por si
// /dropshipper/products/categories no contesta (vistos en la auditoría del
// 10/12/2026). Los productos traen solo `category_id`.
export const CATEGORIAS_DROPEA: Record<string, string> = {
  '27': 'Hogar y cocina',
  '28': 'Salud y cuidado personal',
  '29': 'Electrónica',
  '30': 'Deportes y aire libre',
  '31': 'Productos para mascotas',
  '32': 'Bricolaje y herramientas',
  '33': 'Belleza',
  '34': 'Juguetes y juegos',
  '35': 'Oficina y papelería',
  '36': 'Iluminación',
  '37': 'Jardín',
  '38': 'Bebé',
  '39': 'Equipaje',
  '40': 'Coche y moto',
  '41': 'Ropa',
  '42': 'Informática',
  '44': 'Zapatos y complementos',
  '45': 'Alimentación y bebidas',
  '46': 'Joyería y bisutería',
  '49': 'utensilios de cocina',
  '51': 'Joyería y bisutería',
};

/** {id → nombre} de la respuesta de /dropshipper/products/categories (lista plana o con hijas). */
export function mapaCategorias(respuesta: unknown): Map<string, string> {
  const m = new Map<string, string>();
  const recorrer = (items: unknown[]) => {
    for (const it of items) {
      if (!it || typeof it !== 'object') continue;
      const o = it as Record<string, any>;
      const id = texto(campo(o, 'id', 'category_id'));
      const nombre = texto(campo(o, 'name', 'title', 'label'), 'es');
      if (id && nombre) m.set(id, nombre);
      const hijas = campo<unknown[]>(o, 'children', 'subcategories', 'categories');
      if (Array.isArray(hijas)) recorrer(hijas);
    }
  };
  recorrer(lista<unknown>(respuesta));
  return m;
}
const PAUSA_ENTRE_PAGINAS_MS = 1_100;

// VERIFICAR con la spec: nombres de campos de producto y variante.
interface VarianteDropea {
  id?: number | string;
  variant_id?: number | string;
  sku?: string;
  name?: string;
  title?: string;
  price?: number | string; // coste (antes era el PVR: cambio incompatible)
  recommended_sale_price?: number | string;
  stock?: number;
  weight?: number; // VERIFICAR unidad (kg o g)
  ean?: string;
  image_url?: string;
}

interface ProductoDropea {
  id: number | string;
  name?: string;
  title?: string;
  description?: string;
  category?: string | { name?: string };
  owner_user_id?: number | string;
  images?: (string | { url?: string })[];
  image_url?: string;
  variants?: VarianteDropea[];
}

interface PedidoDropea {
  id: number | string;
  status?: string;
  sub_status?: string;
  tracking_number?: string;
  tracking_url?: string;
  expenses_breakdown?: { total_expenses?: number | string };
}

/**
 * Dropea envuelve sus respuestas: `{ data: { id, status, … } }`. Se acepta
 * también el pedido sin envolver o dentro de `order`/`result`. Sin id, error:
 * nunca se guarda "undefined" como referencia (pasó en producción).
 */
export function pedidoDeRespuesta(respuesta: unknown, contexto: string): PedidoDropea {
  const r = (respuesta ?? {}) as Record<string, unknown>;
  for (const c of [r.data, (r.data as Record<string, unknown> | undefined)?.order, r.order, r.result, r]) {
    const id = (c as { id?: unknown } | undefined)?.id;
    if (c && typeof c === 'object' && id !== undefined && id !== null && id !== '') return c as PedidoDropea;
  }
  throw new Error(`Dropea: la respuesta de ${contexto} no trae id de pedido ({${Object.keys(r).join(', ')}})`);
}

/**
 * Idempotency-Key de /confirm y /cancel (Dropea la exige): fija para cada
 * pedido y acción, así un reintento no repite la operación. En forma de UUID
 * por si Dropea exige ese formato.
 */
export function claveDeAccion(accion: 'confirm' | 'cancel', ref: string): string {
  const h = createHash('sha256').update(`marketchollo:${accion}:${ref}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** Euros (número o texto) a céntimos. */
function aCentimos(valor: unknown): number | undefined {
  if (valor === undefined || valor === null || valor === '') return undefined;
  if (typeof valor === 'object') valor = (valor as { amount?: unknown; value?: unknown }).amount ?? (valor as { value?: unknown }).value;
  const n = typeof valor === 'string' ? Number(valor.replace(',', '.')) : Number(valor);
  return Number.isFinite(n) ? Math.round(n * 100) : undefined;
}

/** Peso a gramos. La guía no dice la unidad: si es < 50 lo tomamos por kg. */
function aGramos(peso: number | undefined): number | undefined {
  if (!peso || peso <= 0) return undefined;
  return peso < 50 ? Math.round(peso * 1000) : Math.round(peso);
}

/**
 * Medidas en cm, vengan como objeto ({length, width, height}, con o sin
 * unidad), lista [l, a, al] o texto "20x10x5". Sin unidad se toman por cm
 * (o mm si pasan de 400). Si dicen "m", se pasan a cm.
 *
 * Dropea rellena con 1×1×1 los productos sin medidas (74 del proveedor 38 en
 * el informe del 11/12/2026). Antes, sin unidad y con todo ≤ 3, se tomaban
 * por METROS: 1 m³ → 166 kg volumétricos → 130,73 € de envío. Ahora el
 * 1×1×1 (y cualquier medida de relleno ≤ 1) se ignora y manda el peso.
 */
export function aCentimetros(valor: unknown): { largo: number; ancho: number; alto: number } | null {
  let n: number[] = [];
  let unidad = '';
  if (typeof valor === 'string') n = (valor.match(/\d+(?:[.,]\d+)?/g) ?? []).map((x) => Number(x.replace(',', '.')));
  else if (Array.isArray(valor)) n = valor.map(Number);
  else if (valor && typeof valor === 'object') {
    const o = valor as Record<string, unknown>;
    const de = (...k: string[]) => Number(k.map((x) => o[x]).find((x) => x !== undefined && x !== null && x !== ''));
    n = [de('length', 'largo', 'l', 'depth'), de('width', 'ancho', 'w'), de('height', 'alto', 'h')];
    unidad = String(o.unit ?? o.units ?? '').toLowerCase();
  }
  if (n.length < 3 || n.slice(0, 3).some((x) => !Number.isFinite(x) || x <= 0)) return null;
  let [largo, ancho, alto] = n.slice(0, 3);
  const f = unidad === 'mm' ? 0.1 : unidad === 'm' ? 100 : unidad ? 1 : Math.max(largo, ancho, alto) > 400 ? 0.1 : 1;
  [largo, ancho, alto] = [largo * f, ancho * f, alto * f];
  if (esMedidaDeRelleno(largo, ancho, alto)) return null;
  return { largo, ancho, alto };
}

/** 1×1×1 cm (o menos): lo que pone Dropea cuando el producto no tiene medidas. */
export function esMedidaDeRelleno(largo: number, ancho: number, alto: number): boolean {
  return Math.max(largo, ancho, alto) <= 1;
}

/**
 * Peso por unidad para el envío: el facturable (real o volumétrico, el
 * mayor). Si `weight` viene a 0, se usa `estimated_weight`.
 */
export function pesoDeVariante(v: Record<string, any>, pr: Record<string, any>): number | undefined {
  const num = (x: unknown) => Number(texto(x, 'value', 'amount')) || undefined;
  const real =
    aGramos(num(campo(v, 'weight')) ?? num(campo(pr, 'weight'))) ??
    aGramos(num(campo(v, 'estimated_weight')) ?? num(campo(pr, 'estimated_weight')));
  const medidas = aCentimetros(campo(v, 'dimensions', 'size') ?? campo(pr, 'dimensions', 'size'));
  return pesoFacturable(real, medidas);
}

/**
 * Saca la lista de una respuesta paginada, venga como venga: un array suelto,
 * o dentro de `data`, `items`, `results` o `products` (también anidados,
 * como `{ data: { items: [...] } }`).
 */
export function lista<T>(respuesta: unknown, profundidad = 0): T[] {
  if (Array.isArray(respuesta)) return respuesta as T[];
  if (!respuesta || typeof respuesta !== 'object' || profundidad > 2) return [];
  const r = respuesta as Record<string, unknown>;
  for (const clave of ['data', 'items', 'results', 'products', 'records', 'rows']) {
    if (r[clave] === undefined) continue;
    const l = lista<T>(r[clave], profundidad + 1);
    if (l.length) return l;
  }
  return [];
}

/** Total de páginas si la respuesta lo dice (meta.last_page, total_pages…). */
function totalPaginas(respuesta: unknown): number | undefined {
  if (!respuesta || typeof respuesta !== 'object' || Array.isArray(respuesta)) return undefined;
  const r = respuesta as Record<string, any>;
  const fuentes = [r, r.meta, r.pagination, r.data?.meta, r.data?.pagination].filter(Boolean);
  for (const f of fuentes) {
    const n = Number(f.last_page ?? f.total_pages ?? f.totalPages ?? f.pages);
    if (Number.isFinite(n) && n > 0) return n;
    const total = Number(f.total);
    const limite = Number(f.limit ?? f.per_page ?? POR_PAGINA);
    if (Number.isFinite(total) && total >= 0 && limite > 0) return Math.max(1, Math.ceil(total / limite));
  }
  return undefined;
}

/** Primer valor definido entre varios nombres de campo posibles. */
function campo<T = unknown>(o: Record<string, any> | undefined, ...claves: string[]): T | undefined {
  if (!o) return undefined;
  for (const c of claves) if (o[c] !== undefined && o[c] !== null && o[c] !== '') return o[c] as T;
  return undefined;
}

/** Texto de un valor que puede venir como texto, número u objeto ({name}, {url}…). */
function texto(v: unknown, ...claves: string[]): string | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v === 'string') return v.trim() || undefined;
  if (typeof v === 'number') return String(v);
  if (Array.isArray(v)) return texto(v[0], ...claves);
  if (typeof v === 'object') {
    for (const c of [...claves, 'name', 'title', 'value', 'url', 'src', 'id']) {
      const t = texto((v as Record<string, unknown>)[c]);
      if (t) return t;
    }
  }
  return undefined;
}

/**
 * URLs de imagen de lo que venga: un texto, una lista de textos u objetos
 * ({url}, {src}), o un objeto contenedor como `media: {images: [...], videos}`.
 */
export function urlsImagen(v: unknown): string[] {
  if (!v) return [];
  if (typeof v === 'string') return [v];
  if (Array.isArray(v)) return v.flatMap((i) => (typeof i === 'string' ? [i] : urlsImagen(texto(i, 'url', 'src', 'original', 'large'))));
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    if (o.images !== undefined) return urlsImagen(o.images);
    const u = texto(o, 'url', 'src', 'original', 'large');
    return u ? [u] : [];
  }
  return [];
}

/**
 * Nombre de la opción de una variante ("Rojo · M"). Primero sus atributos
 * ({name, value} o textos); si no, su nombre sin el del producto delante
 * ("Cabezal Baño Bidet - Blanco" → "Blanco").
 */
export function nombreOpcion(v: Record<string, any>, nombreProducto: string): string | undefined {
  const attrs = campo<unknown>(v, 'attributes', 'options', 'option_values', 'properties', 'variant_attributes');
  if (Array.isArray(attrs) && attrs.length) {
    const valores = attrs
      .map((a) => (typeof a === 'object' && a ? texto((a as Record<string, unknown>).value ?? (a as Record<string, unknown>).option_value, 'name') : texto(a)))
      .filter((x): x is string => !!x);
    if (valores.length) return valores.join(' · ');
  } else if (attrs && typeof attrs === 'object') {
    const valores = Object.values(attrs as Record<string, unknown>).map((x) => texto(x)).filter((x): x is string => !!x);
    if (valores.length) return valores.join(' · ');
  }
  let n = texto(campo(v, 'name', 'title', 'option')) ?? '';
  const base = nombreProducto.trim().toLowerCase();
  if (base && n.toLowerCase().startsWith(base)) n = n.slice(base.length);
  n = n.replace(/^[\s\-–—/:|,·]+/, '').trim();
  return n && n.toLowerCase() !== base ? n : undefined;
}

/** Las claves de un objeto, para el diagnóstico (nunca los valores). */
function claves(o: unknown): string {
  if (Array.isArray(o)) return `array(${o.length})`;
  return o && typeof o === 'object' ? Object.keys(o).join(',') : typeof o;
}

export function estadoDropeaUnificado(status = '', subStatus = ''): EstadoUnificado {
  const s = status.toUpperCase();
  const sub = subStatus.toUpperCase();
  if (sub === 'DELIVERED' || s === 'FINISH') return sub === 'REFUSED' ? 'cancelado' : 'entregado';
  if (sub === 'REFUSED' || sub === 'CANCELLED' || s === 'CANCELLED') return 'cancelado';
  if (s === 'SHIPPING' || sub === 'SHIPPED' || sub === 'OUT_FOR_DELIVERY') return 'en_transito';
  if (s === 'CONFIRMED' || s === 'PROCESSING') return 'confirmado';
  return 'enviado_a_proveedor'; // DRAFT, PENDING
}

@Injectable()
export class DropeaAdapter implements AdaptadorProveedor {
  readonly id = 'dropea' as const;
  readonly nombre = 'Dropea';
  readonly envioPorDefecto = { envioCent: 599, envioGratisDesdeCent: 2900 };
  private readonly logger = new Logger(DropeaAdapter.name);

  private get token() {
    return process.env.DROPEA_API_KEY?.trim() ?? '';
  }
  private get base() {
    return (process.env.DROPEA_API_URL?.trim() || 'https://es.public-api.dropea.com').replace(/\/$/, '');
  }
  private get tienda() {
    return process.env.DROPEA_STORE_ID?.trim() ?? '';
  }
  // VERIFICAR para España: la spec dice que en mercados que muestran precios
  // con IVA, `price` lo incluye; en el panel vimos precios sin IVA + 21 %.
  private get precioConIva() {
    return process.env.DROPEA_PRECIO_CON_IVA === 'true';
  }

  get modo(): 'api' | 'ejemplo' {
    return this.token ? 'api' : 'ejemplo';
  }

  private pedir<T>(ruta: string, opciones?: Parameters<typeof peticionJson>[3]) {
    return peticionJson<T>(this.base, ruta, this.token, opciones);
  }

  async *catalogo(): AsyncIterable<ProductoProveedor[]> {
    if (this.modo === 'ejemplo') {
      yield catalogoEjemplo('dropea');
      return;
    }
    this.diagnostico = undefined;
    await this.cargarCategorias();
    let brutos = 0;
    let validos = 0;
    for (let pagina = 1; ; pagina++) {
      const respuesta = await this.pedir<unknown>(
        `/dropshipper/products?page=${pagina}&limit=${POR_PAGINA}&sort=updated_at&direction=desc`,
      );
      const productos = lista<ProductoDropea>(respuesta);
      if (pagina === 1) {
        // Si algo no cuadra, esto sale en el log y en la respuesta del panel
        // para ver la forma real de la API (solo nombres de campo).
        const primero = productos[0] as Record<string, any> | undefined;
        const variantes = primero ? campo<unknown[]>(primero, 'variants', 'product_variants', 'variations') : undefined;
        this.diagnostico =
          `respuesta: {${claves(respuesta)}}; productos en la página 1: ${productos.length}` +
          (primero ? `; producto: {${claves(primero)}}` : '') +
          (Array.isArray(variantes) && variantes[0] ? `; variante: {${claves(variantes[0])}}` : '');
      }
      if (productos.length === 0) break;
      brutos += productos.length;
      // Un producto raro no debe tumbar la sincronización entera: se salta y se avisa.
      const normalizados = productos.flatMap((p) => {
        try {
          return this.normalizar(p);
        } catch (e) {
          this.logger.warn(`Dropea: producto ${String((p as { id?: unknown })?.id)} ignorado: ${(e as Error).message}`);
          return [];
        }
      });
      validos += normalizados.length;
      yield normalizados;
      const total = totalPaginas(respuesta);
      if (total !== undefined ? pagina >= total : productos.length < POR_PAGINA) break;
      await esperar(PAUSA_ENTRE_PAGINAS_MS);
    }
    if (validos === 0) {
      this.logger.warn(`Dropea: ${brutos} productos recibidos y 0 válidos. ${this.diagnostico ?? ''}`);
    }
  }

  // Nombres de las categorías de Dropea (id → nombre), para clasificar
  private categorias = new Map<string, string>(Object.entries(CATEGORIAS_DROPEA));

  /** Pide los nombres de las categorías; si falla, se queda con la tabla fija. */
  private async cargarCategorias() {
    try {
      const m = mapaCategorias(await this.pedir<unknown>('/dropshipper/products/categories'));
      if (m.size) this.categorias = new Map([...Object.entries(CATEGORIAS_DROPEA), ...m]);
    } catch (e) {
      this.logger.warn(`Dropea: categorías no disponibles (${(e as Error).message}); se usa la tabla fija`);
    }
  }

  /** El nombre de la categoría de Dropea de un producto (llega como `category_id`). */
  private categoriaDe(pr: Record<string, any>): string | undefined {
    const id = texto(campo(pr, 'category_id', 'categoryId'));
    const directa = texto(campo(pr, 'category', 'category_name', 'categories'), 'name');
    // Si `category` es un número, también es un id
    for (const k of [id, directa]) if (k && this.categorias.has(k)) return this.categorias.get(k);
    return directa && !/^\d+$/.test(directa) ? directa : undefined;
  }

  /** Forma de la primera página de la última sincronización (para depurar). */
  diagnostico?: string;

  /** Primera página tal cual, para el panel de admin (depurar el formato). */
  async muestra(): Promise<unknown> {
    if (this.modo === 'ejemplo') return { modo: 'ejemplo' };
    const respuesta = await this.pedir<unknown>(`/dropshipper/products?page=1&limit=2`);
    return respuesta;
  }

  normalizar(p: ProductoDropea): ProductoProveedor[] {
    const pr = p as unknown as Record<string, any>;
    const nombre = texto(campo(pr, 'name', 'title', 'product_name')) ?? '';
    const categoria = this.categoriaDe(pr);
    const clase = clasificar(nombre, categoria);
    // `media` llega como {images: [...], videos: [...]}; `images` puede ser
    // una lista de textos o de objetos.
    const imagenes = [
      ...urlsImagen(campo(pr, 'image_url', 'image', 'thumbnail')),
      ...urlsImagen(campo(pr, 'images')),
      ...urlsImagen(campo(pr, 'media')),
    ];
    // Un producto sin variantes se trata como su única variante.
    const lista = campo(pr, 'variants', 'product_variants', 'variations');
    const variantes: Record<string, any>[] = Array.isArray(lista) && lista.length
      ? lista.filter((v) => v && typeof v === 'object')
      : [pr];
    // La primera variante con stock es la que representa al producto en los
    // listados (la sincronización marca "principal" a la primera del grupo).
    const conStock = (v: Record<string, any>) => Number(texto(campo(v, 'stock', 'quantity', 'available_stock'), 'available', 'quantity', 'total')) > 0;
    const primeraConStock = variantes.findIndex(conStock);
    if (primeraConStock > 0) variantes.unshift(...variantes.splice(primeraConStock, 1));
    const ajusteIva = this.precioConIva ? 1 / 1.21 : 1;
    // Paquete: un pedido de Dropea es un proveedor (owner) + un tipo de
    // fulfillment. Los productos con la misma clave van en el mismo paquete.
    const owner = texto(campo(pr, 'owner_user_id', 'owner_id', 'supplier_id', 'owner'), 'id');
    const fulfillment = texto(campo(pr, 'fulfillment_type', 'fulfillment', 'fulfilment_type', 'fulfillment_method'), 'type', 'name');
    const dueno = owner !== undefined || fulfillment ? `${owner ?? ''}${fulfillment ? `:${fulfillment}` : ''}` : undefined;

    return variantes.flatMap((v) => {
      const ref = texto(campo(v, 'variant_id', 'id', 'sku'));
      const coste = aCentimos(campo(v, 'price', 'cost', 'cost_price', 'wholesale_price') ?? (v === pr ? undefined : campo(pr, 'price', 'cost')));
      if (ref === undefined || coste === undefined || coste <= 0) return [];
      const opcion = v === pr ? undefined : nombreOpcion(v, nombre);
      const stockBruto = campo<any>(v, 'stock', 'quantity', 'available_stock', 'inventory');
      const stock = Number(typeof stockBruto === 'object' ? (stockBruto?.available ?? stockBruto?.quantity ?? stockBruto?.total) : (stockBruto ?? 0));
      const imagenesVariante = v === pr ? [] : [...urlsImagen(campo(v, 'image_url', 'image')), ...urlsImagen(campo(v, 'images', 'media'))];
      return [
        {
          refProveedor: ref,
          subproveedor: dueno,
          grupo: `dropea-${texto(campo(pr, 'id')) ?? ref}`,
          opcion: variantes.length > 1 ? opcion : undefined,
          categoriaId: clase.categoriaId,
          subcategoriaId: clase.subcategoriaId,
          categoriaDudosa: clase.dudosa,
          categoriaProveedor: categoria,
          nombre,
          descripcion: texto(campo(pr, 'description', 'body_html'), 'es', 'text', 'html') ?? '',
          // Las imágenes de Dropea piden el token: se guardan como URL nuestra
          // (/api/imagenes/dropea/...) y las sirve imagenes/imagenes.service.ts.
          imagenes: imagenesParaTienda([...imagenesVariante, ...imagenes]),
          ean: texto(campo(v, 'ean', 'barcode')),
          costeCent: Math.round(coste * ajusteIva),
          pvrCent: aCentimos(campo(v, 'recommended_sale_price', 'recommended_price', 'pvr', 'retail_price')),
          stock: Number.isFinite(stock) ? Math.max(0, stock) : 0,
          pesoGramos: pesoDeVariante(v, pr),
          // IVA con el que nos factura el producto su proveedor (0 % en el 38)
          ivaProveedorPct: ivaDelProveedor(owner, campo(v, 'tax_rate_supplier', 'supplier_tax_rate') ?? campo(pr, 'tax_rate_supplier', 'supplier_tax_rate')),
          plazoMinDias: 1,
          plazoMaxDias: 3,
        },
      ];
    });
  }

  async stock(refs: string[]): Promise<StockProveedor[]> {
    if (this.modo === 'ejemplo') {
      const todos = catalogoEjemplo('dropea');
      return refs.map((r) => ({ refProveedor: r, stock: todos.find((p) => p.refProveedor === r)?.stock ?? 0 }));
    }
    // No hay endpoint de stock por variante: se pide el producto. VERIFICAR
    // si `id=1,2,3` del listado acepta ids de variante o solo de producto.
    const salida: StockProveedor[] = [];
    for (const ref of refs) {
      const p = await this.pedir<ProductoDropea>(`/dropshipper/products/${encodeURIComponent(ref)}`).catch(
        () => null,
      );
      const v = p?.variants?.find((x) => String(x.variant_id ?? x.id) === ref);
      salida.push({ refProveedor: ref, stock: v?.stock ?? 0 });
    }
    return salida;
  }

  costeEnvio(lineas: LineaEnvio[]): number {
    return costeEnvioDropea(pesoTotal(lineas.map((l) => ({ pesoGramos: l.pesoGramos, cantidad: l.cantidad }))));
  }

  async crearPedido(b: BorradorPedidoProveedor): Promise<ResultadoPedidoProveedor> {
    if (this.modo === 'ejemplo') return crearPedidoSimulado('DROPEA');
    if (!this.tienda) {
      throw new Error('Falta DROPEA_STORE_ID: hace falta una tienda GENERIC verificada en Dropea.');
    }
    if (b.lineas.length > 10) {
      throw new Error('Dropea no admite más de 10 productos por pedido: el reparto debía haberlo partido.');
    }
    // Con tarjeta, el cliente ya ha pagado (Stripe): pedido prepagado; Dropea
    // lo cobra del monedero al confirmar. Contra reembolso (COD): el
    // repartidor cobra la suma de las líneas, así que el envío y el recargo
    // van repartidos en los precios (Dropea no tiene campo de envío).
    const contraReembolso = b.cobroReembolsoCent != null;
    let lineas = b.lineas.map((l) => ({ refProveedor: l.refProveedor, cantidad: l.cantidad, precioUnidadCent: l.precioUnidadCent }));
    if (contraReembolso) {
      const r = lineasParaCobrar(lineas, b.cobroReembolsoCent!);
      if (r.faltaCent) this.logger.warn(`${b.referenciaInterna}: el repartidor cobrará ${r.faltaCent} céntimos menos (reparto por unidades)`);
      lineas = r.lineas;
    }
    const cuerpo = {
      store_id: this.tienda,
      payment_method: contraReembolso ? 'COD' : 'STRIPE',
      external_order_id: b.referenciaInterna,
      line_items: lineas.map((l) => ({
        variant_id: l.refProveedor,
        quantity: l.cantidad,
        unit_price: l.precioUnidadCent / 100,
      })),
      customer_details: {
        name: `${b.direccion.nombre} ${b.direccion.apellidos}`.trim(),
        email: b.direccion.email,
        phone: b.direccion.telefono,
        shipping_address: {
          first_name: b.direccion.nombre,
          last_name: b.direccion.apellidos,
          address_line_1: b.direccion.direccion,
          city: b.direccion.ciudad,
          state: b.direccion.provincia,
          postal_code: b.direccion.codigoPostal,
          country: b.direccion.pais,
        },
      },
    };
    let pedido: PedidoDropea;
    try {
      const respuesta = await this.pedir<unknown>('/dropshipper/orders', {
        metodo: 'POST',
        cuerpo,
        cabeceras: { 'Idempotency-Key': b.claveIdempotencia },
        timeoutMs: 20_000,
      });
      pedido = pedidoDeRespuesta(respuesta, 'crear pedido');
    } catch (e) {
      // 504: Dropea sigue creándolo por detrás. Se consulta la operación con
      // la misma clave (operation_id = Idempotency-Key).
      if ((e instanceof ErrorProveedor && e.status === 504) || (e instanceof ErrorTransitorio && /Error 504/.test(e.message))) {
        pedido = await this.esperarOperacion(b.claveIdempotencia);
      } else {
        throw e;
      }
    }
    return {
      refProveedor: String(pedido.id),
      estadoProveedor: pedido.status ?? 'PENDING',
      confirmado: false,
    };
  }

  private async esperarOperacion(operacion: string): Promise<PedidoDropea> {
    for (let i = 0; i < 6; i++) {
      await esperar(5_000);
      // VERIFICAR la forma de la respuesta de /operations.
      const respuesta = await this.pedir<{ status?: string; data?: { status?: string } }>(
        `/dropshipper/operations/${encodeURIComponent(operacion)}`,
      );
      const op = { ...respuesta, ...(respuesta?.data ?? {}) } as { status?: string; result?: unknown; order?: unknown };
      for (const c of [op.result, op.order]) {
        try {
          return pedidoDeRespuesta(c, 'la operación');
        } catch {
          /* aún no está */
        }
      }
      if (op.status && /fail|error/i.test(op.status)) throw new Error(`Dropea: operación ${operacion} fallida`);
    }
    throw new Error(`Dropea: la operación ${operacion} no terminó a tiempo; se reintentará`);
  }

  async confirmarPedido(ref: string): Promise<void> {
    if (this.modo === 'ejemplo') return;
    if (!ref || ref === 'undefined') throw new Error('Dropea: no se puede confirmar un pedido sin referencia');
    await this.pedir(`/dropshipper/orders/${encodeURIComponent(ref)}/confirm`, {
      metodo: 'POST',
      cabeceras: { 'Idempotency-Key': claveDeAccion('confirm', ref) },
    });
  }

  async estadoPedido(ref: string): Promise<EstadoPedidoProveedor> {
    if (this.modo === 'ejemplo') return estadoSimulado(ref);
    const p = pedidoDeRespuesta(await this.pedir<unknown>(`/dropshipper/orders/${encodeURIComponent(ref)}`), 'consultar pedido');
    return {
      estado: estadoDropeaUnificado(p.status, p.sub_status),
      estadoProveedor: [p.status, p.sub_status].filter(Boolean).join('/'),
      seguimiento: p.tracking_number,
      urlSeguimiento: p.tracking_url,
      costeRealCent: aCentimos(p.expenses_breakdown?.total_expenses),
    };
  }

  async cancelarPedido(ref: string) {
    if (this.modo === 'ejemplo') return { cancelado: true };
    try {
      await this.pedir(`/dropshipper/orders/${encodeURIComponent(ref)}/cancel`, {
        metodo: 'POST',
        cabeceras: { 'Idempotency-Key': claveDeAccion('cancel', ref) },
      });
      return { cancelado: true };
    } catch (e) {
      // Solo se puede cancelar antes de "Preparado".
      this.logger.warn(`No se pudo cancelar ${ref} en Dropea: ${(e as Error).message}`);
      return { cancelado: false, motivo: (e as Error).message };
    }
  }
}
