// Adaptador de BigBuy, solo para productos de más de 30–40 € o de nicho.
//
// API REST: docs https://api.bigbuy.eu/rest/doc · spec https://api.bigbuy.eu/rest/doc.json
// Solo con pack Ecommerce (89 €/mes) o superior: HOY LA CUENTA NO LO TIENE,
// así que este adaptador funciona en modo 'ejemplo' hasta que se contrate.
// Lo marcado "VERIFICAR" está escrito según la guía técnica (PROVEEDORES.md)
// y no se ha probado contra la API real.
//
// Lo importante:
//  - Producción https://api.bigbuy.eu; sandbox https://api.sandbox.bigbuy.eu
//    (clave distinta, y dicen que sin catálogo).
//  - Límites duros: listados masivos 10/hora, pedidos y envíos 1/segundo.
//    Por eso el catálogo se pide una vez al día y en pocas llamadas grandes.
//  - Precios sin IVA; `taxRate` por producto.
//  - Sin webhooks: el estado de los pedidos se consulta (polling).
//  - Sin contra reembolso y sin cancelación por API (solo desde el panel, y
//    solo si está activada la programación de pedidos).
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
import { costeEnvioBigBuy, pesoTotal } from '../envios';
import { esperar, peticionJson } from '../http';

// VERIFICAR todos estos tipos con doc.json
interface ProductoBB {
  id: number;
  sku: string;
  wholesalePrice: number;
  retailPrice?: number;
  inShopsPrice?: number;
  taxRate?: number;
  weight?: number; // kg
  active?: number;
}
interface InformacionBB {
  id: number;
  sku: string;
  name: string;
  description?: string;
}
interface ImagenesBB {
  id: number;
  images?: { url: string; isCover?: boolean }[];
}
interface StockBB {
  sku: string;
  stocks?: { quantity: number; minHandlingDays?: number; maxHandlingDays?: number }[];
}

@Injectable()
export class BigBuyAdapter implements AdaptadorProveedor {
  readonly id = 'bigbuy' as const;
  readonly nombre = 'BigBuy';
  // Su envío nos cuesta ~7 €: más caro y con un mínimo más alto que Dropea
  readonly envioPorDefecto = { envioCent: 599, envioGratisDesdeCent: 4900 };
  private readonly logger = new Logger(BigBuyAdapter.name);

  private get token() {
    return process.env.BIGBUY_API_KEY?.trim() ?? '';
  }
  private get base() {
    return (process.env.BIGBUY_API_URL?.trim() || 'https://api.bigbuy.eu').replace(/\/$/, '');
  }

  get modo(): 'api' | 'ejemplo' {
    return this.token ? 'api' : 'ejemplo';
  }

  private pedir<T>(ruta: string, opciones?: Parameters<typeof peticionJson>[3]) {
    return peticionJson<T>(this.base, ruta, this.token, opciones);
  }

  async *catalogo(): AsyncIterable<ProductoProveedor[]> {
    if (this.modo === 'ejemplo') {
      yield catalogoEjemplo('bigbuy');
      return;
    }
    // Cuatro listados masivos (de los 10 por hora que deja BigBuy). Si un día
    // el catálogo crece mucho, partirlo por `parentTaxonomy`.
    const [productos, informacion, imagenes, stock] = await Promise.all([
      this.pedir<ProductoBB[]>('/rest/catalog/products.json?isoCode=es'),
      this.pedir<InformacionBB[]>('/rest/catalog/productsinformation.json?isoCode=es'),
      this.pedir<ImagenesBB[]>('/rest/catalog/productsimages.json?isoCode=es'),
      this.pedir<StockBB[]>('/rest/catalog/productsstockbyhandlingdays.json'),
    ]);
    const info = new Map(informacion.map((i) => [i.id, i]));
    const imgs = new Map(imagenes.map((i) => [i.id, i]));
    const stk = new Map(stock.map((s) => [s.sku, s]));

    const normalizados: ProductoProveedor[] = [];
    for (const p of productos) {
      const i = info.get(p.id);
      if (!i || p.active === 0) continue;
      const s = stk.get(p.sku)?.stocks ?? [];
      const iva = (p.taxRate ?? 21) / 100;
      normalizados.push({
        refProveedor: p.sku,
        grupo: `bigbuy-${p.id}`,
        // BigBuy no nos da aquí su categoría: solo por el nombre
        ...(({ categoriaId, subcategoriaId, dudosa }) => ({ categoriaId, subcategoriaId, categoriaDudosa: dudosa }))(clasificar(i.name)),
        nombre: i.name,
        descripcion: i.description ?? '',
        imagenes: (imgs.get(p.id)?.images ?? [])
          .sort((a, b) => Number(b.isCover ?? false) - Number(a.isCover ?? false))
          .map((x) => x.url),
        costeCent: Math.round(p.wholesalePrice * 100),
        pvrCent: p.retailPrice ? Math.round(p.retailPrice * (1 + iva) * 100) : undefined,
        stock: s.reduce((t, x) => t + x.quantity, 0),
        pesoGramos: p.weight ? Math.round(p.weight * 1000) : undefined,
        plazoMinDias: 1 + Math.min(...s.map((x) => x.minHandlingDays ?? 1), 1),
        plazoMaxDias: 2 + Math.max(...s.map((x) => x.maxHandlingDays ?? 2), 2),
      });
    }
    yield normalizados;
  }

  async stock(refs: string[]): Promise<StockProveedor[]> {
    if (this.modo === 'ejemplo') {
      const todos = catalogoEjemplo('bigbuy');
      return refs.map((r) => ({ refProveedor: r, stock: todos.find((p) => p.refProveedor === r)?.stock ?? 0 }));
    }
    // VERIFICAR: endpoint de stock por lista de SKU.
    const r = await this.pedir<StockBB[]>('/rest/catalog/productsstockbyreference.json', {
      metodo: 'POST',
      cuerpo: { product_stock_request: { products: refs.map((sku) => ({ sku })) } },
    });
    return refs.map((sku) => ({
      refProveedor: sku,
      stock: (r.find((x) => x.sku === sku)?.stocks ?? []).reduce((t, x) => t + x.quantity, 0),
    }));
  }

  costeEnvio(lineas: LineaEnvio[]): number {
    return costeEnvioBigBuy(pesoTotal(lineas.map((l) => ({ pesoGramos: l.pesoGramos, cantidad: l.cantidad }))));
  }

  async crearPedido(b: BorradorPedidoProveedor): Promise<ResultadoPedidoProveedor> {
    // BigBuy no admite contra reembolso: el checkout no lo ofrece para sus productos.
    if (b.cobroReembolsoCent != null) throw new Error('BigBuy no admite pedidos contra reembolso.');
    if (this.modo === 'ejemplo') return crearPedidoSimulado('BIGBUY');
    const productos = b.lineas.map((l) => ({ reference: l.refProveedor, quantity: l.cantidad }));

    // 1) Transportista más barato para esta dirección. VERIFICAR forma.
    const envio = await this.pedir<{ shippingOptions?: { cost: number; shippingService?: { name: string } }[] }>(
      '/rest/shipping/orders.json',
      {
        metodo: 'POST',
        cuerpo: { order: { delivery: { isoCountry: b.direccion.pais, postcode: b.direccion.codigoPostal }, products: productos } },
      },
    );
    const opcion = [...(envio.shippingOptions ?? [])].sort((x, y) => x.cost - y.cost)[0];
    const carriers = opcion?.shippingService?.name ? [{ name: opcion.shippingService.name }] : [];
    await esperar(1_100); // 1 petición por segundo

    const order = {
      internalReference: b.referenciaInterna,
      language: 'es',
      paymentMethod: 'moneybox', // monedero: lo único automático por API
      carriers,
      shippingAddress: {
        firstName: b.direccion.nombre,
        lastName: b.direccion.apellidos,
        country: b.direccion.pais,
        postcode: b.direccion.codigoPostal,
        town: b.direccion.ciudad,
        address: b.direccion.direccion,
        phone: b.direccion.telefono,
        email: b.direccion.email,
      },
      products: productos,
    };

    // 2) Simular antes de crear, para no dejar pedidos a medias (p. ej. ER003
    //    sin stock en un almacén).
    await this.pedir('/rest/order/check/multishipping.json', { metodo: 'POST', cuerpo: { order } });
    await esperar(1_100);

    // 3) Crear. BigBuy puede partirlo por almacén y devolver varios pedidos.
    const r = await this.pedir<{ orders?: { id?: number | string; reference?: string }[]; errors?: unknown[] }>(
      '/rest/order/create/multishipping.json',
      { metodo: 'POST', cuerpo: { order } },
    );
    if (r.errors?.length) {
      this.logger.error(`BigBuy devolvió errores al crear ${b.referenciaInterna}: ${JSON.stringify(r.errors)}`);
    }
    const ids = (r.orders ?? []).map((o) => String(o.id ?? o.reference)).filter(Boolean);
    if (!ids.length) throw new Error(`BigBuy no creó el pedido ${b.referenciaInterna}: ${JSON.stringify(r.errors)}`);
    return { refProveedor: ids.join(','), estadoProveedor: 'CREATED', confirmado: true };
  }

  async estadoPedido(ref: string): Promise<EstadoPedidoProveedor> {
    if (this.modo === 'ejemplo') return estadoSimulado(ref);
    const primero = ref.split(',')[0];
    const pedido = await this.pedir<{ status?: string }>(`/rest/order/${encodeURIComponent(primero)}.json`);
    await esperar(1_100);
    const tracking = await this.pedir<{ trackings?: { trackingNumber?: string; statusDescription?: string }[] }[]>(
      '/rest/tracking/orders.json',
      { metodo: 'POST', cuerpo: { orders: ref.split(',').map((id) => ({ id })) } },
    ).catch(() => []);
    const t = tracking[0]?.trackings?.[0];
    return {
      estado: estadoBigBuyUnificado(pedido.status),
      estadoProveedor: pedido.status ?? 'desconocido',
      seguimiento: t?.trackingNumber,
    };
  }

  async cancelarPedido() {
    return {
      cancelado: false,
      motivo: 'BigBuy no permite cancelar por API: hay que hacerlo desde su panel mientras esté programado.',
    };
  }
}

// VERIFICAR la lista real de estados de BigBuy.
export function estadoBigBuyUnificado(status = ''): EstadoUnificado {
  const s = status.toLowerCase();
  if (/deliver|entreg/.test(s)) return 'entregado';
  if (/cancel/.test(s)) return 'cancelado';
  if (/ship|sent|transit|enviad/.test(s)) return 'en_transito';
  if (/process|prepar|confirm|pay|pag/.test(s)) return 'confirmado';
  return 'enviado_a_proveedor';
}
