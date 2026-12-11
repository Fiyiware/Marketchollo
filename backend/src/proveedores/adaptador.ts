// El contrato que cumple cada proveedor (Dropea, BigBuy, y los que vengan).
//
// El resto de la aplicación NUNCA habla con un proveedor directamente: habla
// con un `AdaptadorProveedor`. Añadir un proveedor = escribir un adaptador y
// registrarlo en proveedores.module.ts. Nada más cambia.
//
// Cada adaptador tiene dos modos:
//  - 'api': con su clave en las variables de entorno, habla con el proveedor.
//  - 'ejemplo': sin clave, devuelve el catálogo de ejemplo y simula pedidos.
//    Así la tienda funciona en local y en pruebas sin tocar dinero real.

export type IdProveedor = 'dropea' | 'bigbuy';

/** Un producto (variante) tal como lo da el proveedor, ya normalizado. */
export interface ProductoProveedor {
  refProveedor: string; // variant_id (Dropea) o SKU (BigBuy)
  subproveedor?: string; // owner dentro de Dropea
  grupo?: string; // id del producto padre, para juntar variantes
  opcion?: string;
  categoriaId: string; // ya traducida a nuestras categorías (proveedores/categorias.ts)
  subcategoriaId?: string | null;
  // La regla por nombre y la del proveedor no encajan, o ha caído en 'otros'
  categoriaDudosa?: boolean;
  // Nombre de la categoría en el proveedor (solo para el panel)
  categoriaProveedor?: string;
  nombre: string;
  descripcion?: string;
  imagenes: string[];
  ean?: string;
  costeCent: number; // SIN IVA
  pvrCent?: number; // CON IVA
  stock: number;
  pesoGramos?: number; // sin dato del proveedor: undefined (se guarda 500 g y "sin peso")
  // IVA con el que el proveedor nos factura el producto (0.21 = 21 %); null/undefined = 21 %
  ivaProveedorPct?: number | null;
  plazoMinDias?: number;
  plazoMaxDias?: number;
  // Solo el catálogo de ejemplo las trae: las de verdad serán nuestras reseñas
  valoracion?: number;
  opiniones?: number;
}

export interface StockProveedor {
  refProveedor: string;
  stock: number;
}

export interface DireccionEnvio {
  nombre: string;
  apellidos: string;
  email: string;
  telefono: string;
  direccion: string;
  ciudad: string;
  provincia: string;
  codigoPostal: string;
  pais: string; // ISO 3166-1 alfa-2: 'ES'
}

export interface LineaEnvio {
  refProveedor: string;
  cantidad: number;
  precioUnidadCent: number; // lo que paga el cliente (Dropea lo pide)
  pesoGramos: number;
}

/** Lo que se le pide al proveedor: un sub-pedido, ya partido. */
export interface BorradorPedidoProveedor {
  referenciaInterna: string; // MC-000123-dropea
  claveIdempotencia: string;
  direccion: DireccionEnvio;
  lineas: LineaEnvio[];
  /**
   * Contra reembolso: lo que el repartidor cobra al cliente por este paquete
   * (productos + su parte del envío y del recargo). null/undefined = prepagado.
   */
  cobroReembolsoCent?: number | null;
}

export interface ResultadoPedidoProveedor {
  refProveedor: string;
  estadoProveedor: string;
  /** true si el proveedor ya lo ha aceptado y no hace falta confirmarlo */
  confirmado: boolean;
}

export type EstadoUnificado =
  | 'enviado_a_proveedor'
  | 'confirmado'
  | 'en_transito'
  | 'entregado'
  | 'cancelado'
  | 'error';

export interface EstadoPedidoProveedor {
  estado: EstadoUnificado;
  estadoProveedor: string;
  seguimiento?: string;
  urlSeguimiento?: string;
  costeRealCent?: number;
}

export interface AdaptadorProveedor {
  readonly id: IdProveedor;
  readonly nombre: string;
  /** Envío al cliente por defecto (se puede cambiar en el panel). */
  readonly envioPorDefecto: { envioCent: number; envioGratisDesdeCent: number };
  /** 'api' si tiene credenciales; 'ejemplo' si no. */
  readonly modo: 'api' | 'ejemplo';

  /**
   * Recorre el catálogo entero, página a página. Es un generador para no
   * cargar miles de productos en memoria y para respetar el límite de
   * peticiones del proveedor entre página y página.
   */
  catalogo(): AsyncIterable<ProductoProveedor[]>;

  /** Stock al momento de un puñado de referencias (antes de cobrar). */
  stock(refs: string[]): Promise<StockProveedor[]>;

  /** Lo que nos cobrará de envío por este sub-pedido (estimación, sin IVA). */
  costeEnvio(lineas: LineaEnvio[]): number;

  crearPedido(borrador: BorradorPedidoProveedor): Promise<ResultadoPedidoProveedor>;
  confirmarPedido?(refProveedor: string): Promise<void>;
  estadoPedido(refProveedor: string): Promise<EstadoPedidoProveedor>;
  cancelarPedido(refProveedor: string): Promise<{ cancelado: boolean; motivo?: string }>;
}

/** Error de un proveedor que merece la pena reintentar (429, 5xx, red). */
export class ErrorTransitorio extends Error {
  constructor(
    message: string,
    public readonly esperarMs = 60_000,
  ) {
    super(message);
  }
}
