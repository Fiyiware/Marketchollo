import Constants from 'expo-constants';
import { Platform } from 'react-native';

// Dónde está el backend, según desde dónde se abra la app.
//  - Web desplegada: la API está en el mismo dominio (/api), se hornea en el
//    Dockerfile con EXPO_PUBLIC_API_URL=/api.
//  - Web en desarrollo: el backend en localhost:3000.
//  - Expo Go en un móvil: la IP del ordenador que sirve Metro.
//  - App instalada: EXPO_PUBLIC_API_URL de eas.json (pendiente de dominio).
function baseUrl(): string {
  const configurada = process.env.EXPO_PUBLIC_API_URL;
  if (configurada) return configurada;
  if (Platform.OS === 'web') return 'http://localhost:3000/api';
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return host ? `http://${host}:3000/api` : 'http://localhost:3000/api';
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function pedir<T>(ruta: string, opciones: { method?: string; body?: unknown; token?: string } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${baseUrl()}${ruta}`, {
      method: opciones.method ?? 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(opciones.token ? { Authorization: `Bearer ${opciones.token}` } : {}),
      },
      body: opciones.body !== undefined ? JSON.stringify(opciones.body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'No hemos podido conectar. Revisa tu conexión e inténtalo de nuevo.');
  }
  const texto = await res.text();
  let datos: any = null;
  try {
    datos = texto ? JSON.parse(texto) : null;
  } catch {
    datos = null;
  }
  if (!res.ok) {
    const m = Array.isArray(datos?.message) ? datos.message[0] : datos?.message;
    // Los errores de validación de un campo anidado llegan como "envio.xxx"
    throw new ApiError(res.status, String(m ?? 'Algo no ha ido bien. Inténtalo de nuevo.').replace(/^\w+\./, ''));
  }
  return datos as T;
}

// ---------- Tipos (espejo de lo que devuelve el backend) ----------

export interface Categoria {
  id: string;
  nombre: string;
  color: string;
  productos: number;
}

export interface Producto {
  id: string;
  nombre: string;
  categoria: { id: string; nombre: string; color: string };
  imagen: string | null;
  precioCent: number;
  antesCent: number | null;
  descuentoPct: number;
  valoracion: number | null;
  opiniones: number;
  disponible: boolean;
  plazo: { min: number; max: number };
}

export interface Ficha extends Producto {
  descripcion: string;
  imagenes: string[];
  opcion: string | null;
  opciones: { id: string; opcion: string | null; precioCent: number; disponible: boolean }[];
  envio: EnvioProveedor;
}

/** Envío al cliente de un proveedor: "Envío Dropea 3,99 €, gratis desde 29 €". */
export interface EnvioProveedor {
  nombre: string;
  envioCent: number;
  envioGratisDesdeCent: number;
}

export interface Tienda {
  plazoDevolucionDias: number;
  envios: EnvioProveedor[];
}

export type Orden = 'relevancia' | 'precio_asc' | 'precio_desc' | 'descuento' | 'valoracion';

export interface LineaCarrito {
  productoId: string;
  cantidad: number;
}

export interface ResumenCarrito {
  lineas: {
    productoId: string;
    nombre: string;
    opcion: string | null;
    imagen: string | null;
    categoriaId: string;
    categoriaColor: string;
    cantidad: number;
    precioUnidadCent: number;
    totalCent: number;
    plazo: { min: number; max: number };
  }[];
  subtotalCent: number;
  envioCent: number;
  totalCent: number;
  // Un envío por proveedor, cada uno con su mínimo para envío gratis
  envios: { nombre: string; subtotalCent: number; envioCent: number; faltaParaEnvioGratisCent: number; envioGratisDesdeCent: number }[];
  paquetes: number;
  plazo: { min: number; max: number } | null;
  avisos: string[];
}

export interface Usuario {
  id: string;
  email: string;
  nombre: string;
  telefono: string | null;
}

export interface Sesion {
  accessToken: string;
  usuario: Usuario;
}

export interface Direccion {
  nombre: string;
  apellidos: string;
  telefono: string;
  direccion: string;
  ciudad: string;
  provincia: string;
  codigoPostal: string;
}

export interface Pedido {
  id: string;
  numero: string;
  estado: string;
  estadoTexto: string;
  fecha: string;
  subtotalCent: number;
  envioCent: number;
  envios: { nombre: string; envioCent: number }[];
  totalCent: number;
  direccion: string;
  paquetes: {
    numero: number;
    estado: string;
    seguimiento: string | null;
    urlSeguimiento: string | null;
    lineas: { productoId: string; nombre: string; opcion: string | null; cantidad: number; totalCent: number }[];
  }[];
}

// ---------- Llamadas ----------

export const api = {
  tienda: () => pedir<Tienda>('/tienda'),
  portada: () => pedir<{ chollos: Producto[]; masVendidos: Producto[]; categorias: Categoria[] }>('/portada'),
  categorias: () => pedir<Categoria[]>('/categorias'),
  productos: (f: { categoria?: string; q?: string; max?: number; orden?: Orden; pagina?: number }) => {
    const p = new URLSearchParams();
    if (f.categoria) p.set('categoria', f.categoria);
    if (f.q) p.set('q', f.q);
    if (f.max) p.set('max', String(f.max));
    if (f.orden) p.set('orden', f.orden);
    if (f.pagina) p.set('pagina', String(f.pagina));
    return pedir<{ productos: Producto[]; total: number; pagina: number }>(`/productos?${p}`);
  },
  ficha: (id: string) => pedir<Ficha>(`/productos/${id}`),
  carrito: (lineas: LineaCarrito[]) => pedir<ResumenCarrito>('/carrito/resumen', { method: 'POST', body: { lineas } }),

  registro: (d: { email: string; password: string; nombre: string }) =>
    pedir<Sesion>('/auth/registro', { method: 'POST', body: d }),
  login: (d: { email: string; password: string }) => pedir<Sesion>('/auth/login', { method: 'POST', body: d }),

  crearPedido: (token: string, lineas: LineaCarrito[], envio: Direccion) =>
    pedir<{ id: string; numero: string; totalCent: number; avisos: string[] }>('/pedidos', {
      method: 'POST',
      token,
      body: { lineas, envio },
    }),
  pagar: (token: string, pedidoId: string, origen: 'web' | 'app') =>
    pedir<{ url: string } | { pagado: true; simulado?: boolean }>(`/pagos/pedido/${pedidoId}`, {
      method: 'POST',
      token,
      body: { origen },
    }),
  misPedidos: (token: string) => pedir<Pedido[]>('/pedidos', { token }),
  pedido: (token: string, id: string) => pedir<Pedido>(`/pedidos/${id}`, { token }),
};
