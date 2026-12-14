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

/**
 * Las imágenes que servimos nosotros llegan como '/api/imagenes/...'. En la
 * web es el mismo dominio; en la app hay que ponerle delante el servidor.
 */
export function urlImagen(u: string): string {
  if (!u.startsWith('/api/')) return u;
  const base = baseUrl();
  return base.startsWith('http') ? base.replace(/\/api\/?$/, '') + u : u;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function pedir<T>(ruta: string, opciones: { method?: string; body?: unknown; token?: string; admin?: string } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${baseUrl()}${ruta}`, {
      method: opciones.method ?? 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(opciones.token ? { Authorization: `Bearer ${opciones.token}` } : {}),
        ...(opciones.admin ? { 'x-admin-token': opciones.admin } : {}),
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
  // Foto (miniatura) de su producto más vendido; null: se pinta su icono
  imagen?: string | null;
  // Las siguientes fotos de ese producto, por si la primera no carga
  alternativas?: string[];
  // Las que tienen productos ("Cocina y menaje", "Limpieza"...)
  subcategorias?: { id: string; nombre: string; productos: number }[];
}

/** Fotos de categoría en el panel: la que sale, la fijada a mano y las posibles. */
export interface FotosCategoriaAdmin {
  id: string;
  nombre: string;
  color: string;
  imagen: string | null;
  manual: string | null;
  candidatas: {
    productoId: string;
    nombre: string;
    indice: number;
    imagen: string | null;
    texto: number | null;
    aspecto: 'limpia' | 'infografia' | 'sin_medir';
  }[];
}

/** Árbol completo de categorías (panel). */
export interface CategoriaArbol {
  id: string;
  nombre: string;
  color: string;
  subcategorias: { id: string; nombre: string }[];
}

/** Portada: chollos, más vendidos, "menos de 10 €" y categorías con foto. */
export interface Portada {
  chollos: Producto[];
  masVendidos: Producto[];
  // Puede faltar si el servidor aún no la manda
  baratos?: Producto[];
  categorias: Categoria[];
  // Colección de temporada ("Especial Navidad e invierno"); null fuera de temporada
  // (y puede faltar si el servidor es anterior)
  temporada?: Temporada | null;
}

/** Colección de temporada de la portada: cada sección con sus primeros productos. */
export interface Temporada {
  id: string;
  nombre: string;
  sub: string;
  // "/navidad"
  ruta: string;
  secciones: { id: string; nombre: string; productos: Producto[]; total: number }[];
}

/** Lo que pide la página /navidad: nombre y secciones, o que ya ha terminado. */
export type InfoColeccion =
  | { id: string; activa: false }
  | { id: string; activa: true; nombre: string; sub: string; ruta: string; secciones: { id: string; nombre: string; total: number }[] };

export interface Producto {
  id: string;
  // URL limpia: /producto/{slug} (puede faltar si el servidor es anterior)
  slug?: string;
  nombre: string;
  categoria: { id: string; nombre: string; color: string };
  subcategoria?: { id: string; nombre: string } | null;
  // Miniatura de la primera imagen que funciona (null: placeholder de la marca)
  imagen: string | null;
  // Las siguientes, por si la primera no carga
  alternativas?: string[];
  precioCent: number;
  // Sin tachado (Directiva Omnibus): hoy siempre null y 0, y la app no los pinta
  antesCent: number | null;
  descuentoPct: number;
  valoracion: number | null;
  opiniones: number;
  masVendido: boolean;
  disponible: boolean;
  plazo: { min: number; max: number };
}

export type BloqueDescripcion =
  | { tipo: 'titulo'; texto: string }
  | { tipo: 'parrafo'; texto: string }
  | { tipo: 'lista'; items: string[] }
  | { tipo: 'tabla'; filas: string[][] };

export interface Ficha extends Producto {
  descripcion: string;
  descripcionBloques: BloqueDescripcion[];
  imagenes: string[];
  opcion: string | null;
  maxCantidad: number;
  opciones: { id: string; slug?: string; opcion: string | null; precioCent: number; antesCent: number | null; disponible: boolean; imagen: string | null }[];
  envio: EnvioProveedor;
}

/** Tarifa de envío: "5,99 €, gratis desde 59 €". Sin proveedor (regla de marca). */
export interface EnvioProveedor {
  envioCent: number;
  envioGratisDesdeCent: number;
}

export interface Tienda {
  plazoDevolucionDias: number;
  envios: EnvioProveedor[];
  // Solo tarjeta (el pago al recibir se retiró el 14/12/2026)
  pagos: { tarjeta: boolean };
}

export type MetodoPago = 'tarjeta';
/** En pedidos ANTIGUOS también 'contra_reembolso' (se pagaban al repartidor). */
export type MetodoPagoPedido = MetodoPago | 'contra_reembolso';

export type Orden = 'relevancia' | 'precio_asc' | 'precio_desc' | 'descuento' | 'valoracion' | 'ventas';

export interface LineaCarrito {
  productoId: string;
  cantidad: number;
}

export interface ResumenCarrito {
  lineas: {
    productoId: string;
    // En qué paquete va (índice de `envios`)
    paquete: number;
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
  pago?: { metodo: MetodoPago; tarjeta: boolean };
  // Un envío por almacén, cada uno con su mínimo para envío gratis. `nombre`
  // es la etiqueta que se enseña tal cual: "Envío" o "Envío (paquete N)".
  // Uno por paquete; `sugerencias`: productos que van en ese mismo paquete
  envios: {
    nombre: string;
    subtotalCent: number;
    envioCent: number;
    faltaParaEnvioGratisCent: number;
    envioGratisDesdeCent: number;
    // false: este paquete no puede ir gratis (pesa más de 5 kg)
    envioGratisPosible: boolean;
    // Por qué no es gratis aunque llegue al mínimo, listo para enseñar
    nota: string | null;
    sugerencias: Producto[];
  }[];
  paquetes: number;
  plazo: { min: number; max: number } | null;
  avisos: string[];
}

/** «Ver todos los que combinan con este paquete» (POST /carrito/combinan). */
export interface CombinanPaquete {
  // Índice del paquete en `ResumenCarrito.envios`
  paquete: number;
  envio: Omit<ResumenCarrito['envios'][number], 'sugerencias'>;
  // Por qué no hay ninguno, listo para enseñar
  motivo: string | null;
  // Ya ordenados: primero los que completan lo que falta
  productos: (Producto & {
    // Lo que faltaría para el envío gratis después de añadirlo (0: gratis)
    faltaDespuesCent: number;
    consigueEnvioGratis: boolean;
  })[];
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
  metodoPago: MetodoPagoPedido;
  // Solo pedidos antiguos pagados al recibir (recargo y lo que se paga al repartidor)
  recargoPagoCent: number;
  totalCent: number;
  pagoAlRecibirCent: number | null;
  direccion: string;
  // Pedido recibido → (Pagado) → En preparación → Enviado → Entregado
  lineaTiempo?: { clave: string; texto: string; fecha: string | null; hecho: boolean }[];
  paquetes: {
    numero: number;
    estado: string;
    seguimiento: string | null;
    urlSeguimiento: string | null;
    cobroCent: number | null;
    lineas: { productoId: string; nombre: string; opcion: string | null; cantidad: number; totalCent: number }[];
  }[];
}

export interface Resenas {
  media: number | null;
  total: number;
  reparto: number[]; // [1★, 2★, 3★, 4★, 5★]
  pagina: number;
  resenas: { id: string; estrellas: number; comentario: string; autor: string; opcion: string | null; fecha: string; compraVerificada: boolean }[];
}

export interface MiResena {
  puede: boolean;
  motivo: string | null;
  resena: { estrellas: number; comentario: string; estado: 'pendiente' | 'aprobada' | 'rechazada'; motivoRechazo: string | null } | null;
}

// ---------- Admin (panel de curación) ----------

export interface FilaRendimiento {
  id: string;
  nombre: string;
  proveedorId: string;
  categoriaId: string;
  subcategoriaId: string | null;
  categoriaManual: boolean;
  categoriaProveedor: string | null;
  imagen: string | null;
  pvpCent: number;
  costeCent: number;
  beneficioUnidadCent: number;
  publicable: boolean;
  motivoNoPublicable: string | null;
  publicarSiempre: boolean;
  retirado: boolean;
  oculto: boolean;
  motivoOculto: string | null;
  precioMercadoCent: number | null;
  precioMercadoFuente: string | null;
  masVendido: boolean;
  ventas30d: number;
  ventas90d: number;
  ventasTotales: number;
  notaMedia: number | null;
  resenas: number;
  resenasPendientes: number;
  incidencias90d: number;
  devoluciones90d: number;
  ultimaVentaEn: string | null;
  diasSinVender: number;
  revisar: boolean;
  motivos: string[];
  revisionPospuestaHasta: string | null;
}

export type OrdenRendimiento = 'revisar' | 'ventas' | 'nota' | 'incidencias' | 'sin_vender';

export interface ResenaAdmin {
  id: string;
  estrellas: number;
  comentario: string;
  estado: string;
  motivoRechazo: string | null;
  fecha: string;
  cliente: { nombre: string; email: string };
  producto: { id: string; nombre: string; opcion: string | null; imagen: string | null };
}

export interface Umbrales {
  filtroRentabilidad: boolean;
  pvpMinimoCent: number;
  beneficioMinimoCent: number;
  margenNetoMinimoPct: number;
  masVendidoMinUnidades: number;
  masVendidoTopCategoria: number;
  revisarNotaMax: number;
  revisarNotaMinResenas: number;
  revisarIncidenciasMin: number;
  revisarIncidenciasPct: number;
  revisarDiasSinVenta: number;
}

export interface PedidoAdmin {
  id: string;
  numero: string;
  estado: string;
  email: string;
  totalCent: number;
  metodoPago: MetodoPago;
  prueba: boolean;
  createdAt: string;
  // Origen de la visita (UTM); null: directo
  utmSource?: string | null;
  utmMedium?: string | null;
  utmContent?: string | null;
  subpedidos: { id: string; estado: string; error: string | null; refProveedor: string | null }[];
}

export const admin = {
  pedidos: (t: string) => pedir<PedidoAdmin[]>('/admin/pedidos', { admin: t }),
  rendimiento: (t: string, f: { revisar?: boolean; orden?: OrdenRendimiento; q?: string; motivo?: string; categoria?: string; pagina?: number }) => {
    const p = new URLSearchParams();
    if (f.revisar) p.set('revisar', '1');
    if (f.motivo) p.set('motivo', f.motivo);
    if (f.categoria) p.set('categoria', f.categoria);
    if (f.orden) p.set('orden', f.orden);
    if (f.q) p.set('q', f.q);
    if (f.pagina) p.set('pagina', String(f.pagina));
    return pedir<{ total: number; paraRevisar: number; pagina: number; productos: FilaRendimiento[] }>(`/admin/rendimiento?${p}`, { admin: t });
  },
  arbolCategorias: (t: string) => pedir<CategoriaArbol[]>('/admin/categorias', { admin: t }),
  // categoriaId null = quitar la manual y volver a la automática
  fijarCategoria: (t: string, id: string, categoriaId: string | null, subcategoriaId?: string | null) =>
    pedir<{ productos: number }>(`/admin/productos/${id}/categoria`, { method: 'PUT', admin: t, body: { categoriaId, subcategoriaId } }),
  importarCategorias: (t: string, filas: { id: string; categoria: string; subcategoria?: string }[]) =>
    pedir<{ aplicadas: number; productos: number; noEncontrados: string[]; invalidas: string[] }>('/admin/categorias/importar', {
      method: 'POST',
      admin: t,
      body: { filas },
    }),
  fotosCategorias: (t: string) => pedir<FotosCategoriaAdmin[]>('/admin/categorias/fotos', { admin: t }),
  // productoId null = volver a la foto automática
  fijarFotoCategoria: (t: string, id: string, productoId: string | null, indice?: number) =>
    pedir<{ id: string; manual: string | null }>(`/admin/categorias/${id}/foto`, { method: 'PUT', admin: t, body: { productoId, indice } }),
  reclasificar: (t: string) => pedir<{ revisados: number; cambiados: number }>('/admin/categorias/reclasificar', { method: 'POST', admin: t }),
  decidir: (t: string, id: string, d: { posponerDias?: number; publicarSiempre?: boolean; retirado?: boolean; precioMercadoCent?: number | null; precioMercadoFuente?: string | null }) =>
    pedir<{ ok: true }>(`/admin/productos/${id}/decision`, { method: 'PUT', admin: t, body: d }),
  resenas: (t: string, estado: string) => pedir<{ total: number; resenas: ResenaAdmin[] }>(`/admin/resenas?estado=${estado}`, { admin: t }),
  moderar: (t: string, id: string, estado: 'aprobada' | 'rechazada', motivo?: string) =>
    pedir(`/admin/resenas/${id}`, { method: 'PUT', admin: t, body: { estado, motivo } }),
  umbrales: (t: string) => pedir<{ umbrales: Umbrales; fijadosPorVariable: string[]; variables: Record<string, string> }>('/admin/curacion', { admin: t }),
  guardarUmbrales: (t: string, u: Partial<Umbrales>) =>
    pedir<{ umbrales: Umbrales; fijadosPorVariable: string[]; recalculados: number }>('/admin/curacion', { method: 'PUT', admin: t, body: u }),
};

// ---------- Origen (UTM) y página de redes ----------

/** UTM de la visita (lib/origen.tsx): se manda con el pedido. */
export interface Origen {
  utmSource: string;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmContent: string | null;
}

export interface PaginaRedes {
  origen: { utmSource: string; utmMedium: string; utmCampaign: string | null };
  // elegidos: los de los posts; si no hay: navidad o mas_vendidos
  fuente: 'elegidos' | 'navidad' | 'mas_vendidos';
  // Cada uno con su enlace a la ficha, ya con los UTM
  productos: (Producto & { enlace: string })[];
  botones: { id: 'tienda' | 'navidad' | 'whatsapp'; texto: string; enlace: string }[];
}

export interface RedesAdmin {
  max: number;
  fuente: PaginaRedes['fuente'];
  productos: {
    id: string;
    slug: string;
    nombre: string;
    imagen: string | null;
    alternativas: string[];
    categoria: { id: string; nombre: string; color: string };
    precioCent: number;
    anadidoEn: string;
    aLaVenta: boolean;
    motivo: string | null;
  }[];
  noEncontrados?: string[];
}

export interface OrigenesAdmin {
  dias: number;
  filas: { origen: string; medio: string | null; visitas: number; pedidos: number; importeCent: number; conversion: number | null }[];
  contenidos: { origen: string | null; contenido: string | null; pedidos: number; importeCent: number }[];
}

export const adminRedes = {
  ver: (t: string) => pedir<RedesAdmin>('/admin/redes', { admin: t }),
  anadir: (t: string, producto: string, posicion: 'principio' | 'final' = 'principio') =>
    pedir<RedesAdmin>('/admin/redes', { method: 'POST', admin: t, body: { producto, posicion } }),
  quitar: (t: string, producto: string) => pedir<RedesAdmin>(`/admin/redes/${encodeURIComponent(producto)}`, { method: 'DELETE', admin: t }),
  reemplazar: (t: string, productos: string[]) => pedir<RedesAdmin>('/admin/redes', { method: 'PUT', admin: t, body: { productos } }),
  origenes: (t: string, dias = 30) => pedir<OrigenesAdmin>(`/admin/origenes?dias=${dias}`, { admin: t }),
};

// ---------- Llamadas ----------

export const api = {
  tienda: () => pedir<Tienda>('/tienda'),
  portada: () => pedir<Portada>('/portada'),
  categorias: () => pedir<Categoria[]>('/categorias'),
  coleccion: (id: string) => pedir<InfoColeccion>(`/colecciones/${encodeURIComponent(id)}`),
  productos: (f: { categoria?: string; subcategoria?: string; coleccion?: string; seccion?: string; q?: string; max?: number; orden?: Orden; pagina?: number }) => {
    const p = new URLSearchParams();
    if (f.coleccion) p.set('coleccion', f.coleccion);
    if (f.seccion) p.set('seccion', f.seccion);
    if (f.categoria) p.set('categoria', f.categoria);
    if (f.subcategoria) p.set('subcategoria', f.subcategoria);
    if (f.q) p.set('q', f.q);
    if (f.max) p.set('max', String(f.max));
    if (f.orden) p.set('orden', f.orden);
    if (f.pagina) p.set('pagina', String(f.pagina));
    return pedir<{ productos: Producto[]; total: number; pagina: number }>(`/productos?${p}`);
  },
  ficha: (id: string) => pedir<Ficha>(`/productos/${id}`),
  resenas: (id: string, pagina = 1) => pedir<Resenas>(`/productos/${id}/resenas?pagina=${pagina}`),
  miResena: (token: string, id: string) => pedir<MiResena>(`/productos/${id}/resenas/mia`, { token }),
  escribirResena: (token: string, id: string, d: { estrellas: number; comentario: string }) =>
    pedir<{ id: string; estado: string }>(`/productos/${id}/resenas`, { method: 'POST', token, body: d }),
  redes: (f: { from?: string; ref?: string; campaign?: string }) => {
    const p = new URLSearchParams();
    if (f.from) p.set('from', f.from);
    if (f.ref) p.set('ref', f.ref);
    if (f.campaign) p.set('utm_campaign', f.campaign);
    return pedir<PaginaRedes>(`/redes?${p}`);
  },
  // Entrada con UTM (lib/origen.tsx). Si falla no pasa nada: solo es para medir
  visita: (ruta: string, o: Origen) => pedir<null>('/visitas', { method: 'POST', body: { ruta, ...o } }),
  carrito: (lineas: LineaCarrito[], metodoPago?: MetodoPago) =>
    pedir<ResumenCarrito>('/carrito/resumen', { method: 'POST', body: { lineas, metodoPago } }),
  // `ancla`: un producto del carrito que dice de qué paquete se trata
  combinan: (lineas: LineaCarrito[], ancla: string) =>
    pedir<CombinanPaquete>('/carrito/combinan', { method: 'POST', body: { lineas, ancla } }),

  registro: (d: { email: string; password: string; nombre: string }) =>
    pedir<Sesion>('/auth/registro', { method: 'POST', body: d }),
  login: (d: { email: string; password: string }) => pedir<Sesion>('/auth/login', { method: 'POST', body: d }),

  crearPedido: (token: string, lineas: LineaCarrito[], envio: Direccion, metodoPago: MetodoPago, origen?: Origen | null) =>
    pedir<{ id: string; numero: string; totalCent: number; metodoPago: MetodoPago; avisos: string[] }>('/pedidos', {
      method: 'POST',
      token,
      body: { lineas, envio, metodoPago, ...(origen ? { origen } : {}) },
    }),
  // Sin cuenta: correo y teléfono bastan; devuelve el token del enlace al pedido
  crearPedidoInvitado: (email: string, lineas: LineaCarrito[], envio: Direccion, metodoPago: MetodoPago, origen?: Origen | null) =>
    pedir<{ id: string; numero: string; token: string; totalCent: number; metodoPago: MetodoPago; avisos: string[] }>('/pedidos/invitado', {
      method: 'POST',
      body: { email, lineas, envio, metodoPago, ...(origen ? { origen } : {}) },
    }),
  pagarInvitado: (numero: string, t: string, origen: 'web' | 'app') =>
    pedir<{ url: string } | { pagado: true; simulado?: boolean }>(`/pagos/pedido-invitado/${encodeURIComponent(numero)}`, {
      method: 'POST',
      body: { t, origen },
    }),
  pagar: (token: string, pedidoId: string, origen: 'web' | 'app') =>
    pedir<{ url: string } | { pagado: true; simulado?: boolean }>(`/pagos/pedido/${pedidoId}`, {
      method: 'POST',
      token,
      body: { origen },
    }),
  misPedidos: (token: string) => pedir<Pedido[]>('/pedidos', { token }),
  pedido: (token: string, id: string) => pedir<Pedido>(`/pedidos/${id}`, { token }),
  // Con el enlace de los correos, sin sesión: /pedido/MC-000123?t=...
  pedidoPublico: (numero: string, t: string) =>
    pedir<Pedido>(`/pedidos/publico/${encodeURIComponent(numero)}?t=${encodeURIComponent(t)}`),

  recuperarClave: (email: string) => pedir<{ ok: true; mensaje: string }>('/auth/recuperar', { method: 'POST', body: { email } }),
  restablecerClave: (token: string, password: string) =>
    pedir<Sesion>('/auth/restablecer', { method: 'POST', body: { token, password } }),
};
