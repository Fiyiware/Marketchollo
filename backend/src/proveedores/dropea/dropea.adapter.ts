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
import { traducirCategoria } from '../categorias';
import { catalogoEjemplo } from '../ejemplo/catalogo-ejemplo';
import { crearPedidoSimulado, estadoSimulado } from '../ejemplo/pedidos-ejemplo';
import { costeEnvioDropea, pesoTotal } from '../envios';
import { ErrorProveedor, esperar, peticionJson } from '../http';

const POR_PAGINA = 100;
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

/** Euros (número o texto) a céntimos. */
function aCentimos(valor: number | string | undefined | null): number | undefined {
  if (valor === undefined || valor === null || valor === '') return undefined;
  const n = typeof valor === 'string' ? Number(valor.replace(',', '.')) : valor;
  return Number.isFinite(n) ? Math.round(n * 100) : undefined;
}

/** Peso a gramos. La guía no dice la unidad: si es < 50 lo tomamos por kg. */
function aGramos(peso: number | undefined): number | undefined {
  if (!peso || peso <= 0) return undefined;
  return peso < 50 ? Math.round(peso * 1000) : Math.round(peso);
}

/** Saca la lista de una respuesta paginada, venga como venga. VERIFICAR. */
function lista<T>(respuesta: unknown): T[] {
  if (Array.isArray(respuesta)) return respuesta as T[];
  const r = respuesta as { data?: unknown; items?: unknown; results?: unknown };
  const l = r?.data ?? r?.items ?? r?.results;
  return Array.isArray(l) ? (l as T[]) : [];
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
  readonly envioPorDefecto = { envioCent: 399, envioGratisDesdeCent: 2900 };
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
    for (let pagina = 1; ; pagina++) {
      const respuesta = await this.pedir<unknown>(
        `/dropshipper/products?page=${pagina}&limit=${POR_PAGINA}&sort=updated_at&direction=desc`,
      );
      const productos = lista<ProductoDropea>(respuesta);
      if (productos.length === 0) return;
      yield productos.flatMap((p) => this.normalizar(p));
      if (productos.length < POR_PAGINA) return;
      await esperar(PAUSA_ENTRE_PAGINAS_MS);
    }
  }

  normalizar(p: ProductoDropea): ProductoProveedor[] {
    const nombre = (p.name ?? p.title ?? '').trim();
    const categoria = typeof p.category === 'string' ? p.category : p.category?.name;
    const imagenes = (p.images ?? [])
      .map((i) => (typeof i === 'string' ? i : i.url))
      .filter((u): u is string => Boolean(u));
    if (p.image_url) imagenes.unshift(p.image_url);
    const variantes = p.variants?.length ? p.variants : [];
    const ajusteIva = this.precioConIva ? 1 / 1.21 : 1;

    return variantes.flatMap((v) => {
      const ref = v.variant_id ?? v.id;
      const coste = aCentimos(v.price);
      if (ref === undefined || coste === undefined) return [];
      const opcion = (v.name ?? v.title)?.trim();
      return [
        {
          refProveedor: String(ref),
          subproveedor: p.owner_user_id !== undefined ? String(p.owner_user_id) : undefined,
          grupo: `dropea-${p.id}`,
          opcion: variantes.length > 1 && opcion && opcion !== nombre ? opcion : undefined,
          categoriaId: traducirCategoria(categoria, nombre),
          nombre,
          descripcion: p.description ?? '',
          // Las imágenes de Dropea piden el token: hay que copiarlas a nuestro
          // almacén (pendiente, ver pendiente-produccion.md). De momento solo
          // usamos las URL públicas que traiga la variante.
          imagenes: [v.image_url, ...imagenes].filter((u): u is string => Boolean(u) && !u!.includes('/api/media/')),
          ean: v.ean,
          costeCent: Math.round(coste * ajusteIva),
          pvrCent: aCentimos(v.recommended_sale_price),
          stock: v.stock ?? 0,
          pesoGramos: aGramos(v.weight),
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
    const cuerpo = {
      store_id: this.tienda,
      // El cliente ya ha pagado con Stripe: es un pedido prepagado. Dropea lo
      // cobra del monedero al confirmar.
      payment_method: 'STRIPE',
      external_order_id: b.referenciaInterna,
      line_items: b.lineas.map((l) => ({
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
      pedido = await this.pedir<PedidoDropea>('/dropshipper/orders', {
        metodo: 'POST',
        cuerpo,
        cabeceras: { 'Idempotency-Key': b.claveIdempotencia },
        timeoutMs: 20_000,
      });
    } catch (e) {
      // 504: Dropea sigue creándolo por detrás. Se consulta la operación con
      // la misma clave (operation_id = Idempotency-Key).
      if (e instanceof ErrorProveedor && e.status === 504) {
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
      const op = await this.pedir<{ status?: string; result?: PedidoDropea; order?: PedidoDropea }>(
        `/dropshipper/operations/${encodeURIComponent(operacion)}`,
      );
      const pedido = op.result ?? op.order;
      if (pedido?.id !== undefined) return pedido;
      if (op.status && /fail|error/i.test(op.status)) throw new Error(`Dropea: operación ${operacion} fallida`);
    }
    throw new Error(`Dropea: la operación ${operacion} no terminó a tiempo; se reintentará`);
  }

  async confirmarPedido(ref: string): Promise<void> {
    if (this.modo === 'ejemplo') return;
    await this.pedir(`/dropshipper/orders/${encodeURIComponent(ref)}/confirm`, { metodo: 'POST' });
  }

  async estadoPedido(ref: string): Promise<EstadoPedidoProveedor> {
    if (this.modo === 'ejemplo') return estadoSimulado(ref);
    const p = await this.pedir<PedidoDropea>(`/dropshipper/orders/${encodeURIComponent(ref)}`);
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
      await this.pedir(`/dropshipper/orders/${encodeURIComponent(ref)}/cancel`, { metodo: 'POST' });
      return { cancelado: true };
    } catch (e) {
      // Solo se puede cancelar antes de "Preparado".
      this.logger.warn(`No se pudo cancelar ${ref} en Dropea: ${(e as Error).message}`);
      return { cancelado: false, motivo: (e as Error).message };
    }
  }
}
