// Ocultar sin esperar al panel: los casos graves no llegan al cliente aunque
// nadie revise /admin (decisión de Luiggi, 12/12/2026). Sustituye a la regla
// anterior de "nunca ocultar, solo marcar" SOLO para estos casos; el resto de
// avisos de calidad siguen siendo "para revisar" (calidad.ts).
//
// Ocultar no borra nada: pone `oculto = true` con su motivo, el producto
// sigue en la base de datos y en /admin, y vuelve solo a la tienda en cuanto
// deja de cumplir la regla (p. ej. el admin corrige el precio de mercado).
//
// Casos graves:
//  1. Producto de ejemplo (proveedor sin clave) en producción: no se puede
//     enviar y lleva valoraciones inventadas. Nada lo puede publicar.
//  2. Vapeo y nicotina: la tienda no verifica la edad (Ley 28/2005) y el
//     RD 1044/2026 limita depósitos y nicotina. Nada lo puede publicar.
//  3. Para adultos e imitaciones de marca ("tipo iPhone"): fuera hasta que el
//     admin decida; "Publicar aunque no pase el filtro" lo vuelve a poner.
//  4. Precio evidentemente fuera de mercado (≥ 50 % por encima del precio de
//     referencia que ha apuntado el admin). También se puede forzar.
//  5. Ficha que no se puede enseñar: sin descripción, con una foto o ninguna
//     (se puede desactivar con OCULTAR_CON_UNA_FOTO=false), o duplicado
//     evidente de otra más barata (misma foto y nombre parecido;
//     catalogo-limpio.ts). También se pueden forzar.
import { normalizar, RE_ADULTOS } from '../proveedores/categorias';

// Refs del catálogo de ejemplo: 'bigbuy-manguera-1', 'dropea-mochila-1'
export const RE_REF_EJEMPLO = /^(dropea|bigbuy)-[a-z]/i;

export const RE_VAPEO =
  /\bvaper?s?\b|\bvapeo\b|\bvapeadores?\b|\bpods? desechables?\b|\bcigarrillos? electronicos?\b|\bnicotina\b|\bcaladas\b|\be-?liquid(o|os)?\b|\bcbd\b|\bcannabis\b|\bthc\b/;

// Imitaciones de marca: el nombre se apoya en una marca que no es suya
export const RE_IMITACION =
  /\b(tipo|estilo|replica|imitacion|clon|similar a)\s+(iphone|apple|airpods?|samsung|galaxy|nike|adidas|rolex|dyson|thermomix|ps5|playstation|nintendo)\b|\bmini\s*iphone\b/;

// Fichas de prueba o añadidos de venta ("upsell") que no son un producto
export const RE_PRUEBA = /^\s*(prueba|test)(\s+producto)?\s*$|\bproducto de prueba\b|\bprueba producto\b|\bupsell\b|\bextra unit\b/;

/** OCULTAR_CON_UNA_FOTO=false deja a la venta las fichas con una sola foto (solo se marcan). */
export const ocultarConUnaFoto = (env: NodeJS.ProcessEnv = process.env) => env.OCULTAR_CON_UNA_FOTO?.trim() !== 'false';

/** Cuánto puede pasar nuestro precio al de referencia antes de ocultarse solo. */
export const MERCADO_OCULTAR = 1.5;
/** A partir de aquí solo se marca "para revisar". */
export const MERCADO_AVISO = 1.1;

export interface DatosOcultar {
  refProveedor: string;
  nombre: string;
  nombreProveedor?: string | null;
  publicarSiempre?: boolean;
  pvpCent: number;
  precioMercadoCent?: number | null;
  precioMercadoFuente?: string | null;
  /** Fotos que se ven (sin las rotas). Sin dato: no se mira. */
  fotosVisibles?: number;
  /** El cliente no vería ninguna descripción. */
  descripcionVacia?: boolean;
  /** Es el mismo producto que otra ficha más barata (motivo ya redactado). */
  duplicadoDe?: string | null;
}

export interface ContextoOcultar {
  /** El adaptador de este producto funciona sin clave (catálogo de ejemplo). */
  adaptadorEnEjemplo: boolean;
  produccion: boolean;
}

export interface Ocultacion {
  motivo: string;
  /** El admin lo puede volver a publicar con "Publicar aunque no pase el filtro". */
  forzable: boolean;
}

/** Todos los motivos graves, el primero el que manda. Vacío = puede ir a la tienda. */
export function motivosOcultar(p: DatosOcultar, ctx: ContextoOcultar): Ocultacion[] {
  const salida: Ocultacion[] = [];
  if (ctx.produccion && (ctx.adaptadorEnEjemplo || RE_REF_EJEMPLO.test(p.refProveedor))) {
    salida.push({ motivo: 'Producto de ejemplo: no se puede enviar', forzable: false });
  }
  const n = normalizar(`${p.nombreProveedor || ''} ${p.nombre}`);
  if (RE_PRUEBA.test(n)) salida.push({ motivo: 'Ficha de prueba o añadido de venta: no es un producto', forzable: true });
  if (RE_VAPEO.test(n)) salida.push({ motivo: 'Vapeo o tabaco: no se vende sin control de edad', forzable: false });
  if (RE_ADULTOS.test(n)) salida.push({ motivo: 'Para adultos: oculto hasta que lo decidas', forzable: true });
  if (RE_IMITACION.test(n)) salida.push({ motivo: 'Imitación de una marca: oculto hasta que lo decidas', forzable: true });
  const mercado = comparaMercado(p);
  if (mercado && mercado.ratio >= MERCADO_OCULTAR) salida.push({ motivo: mercado.texto, forzable: true });
  if (p.descripcionVacia) salida.push({ motivo: 'Sin descripción: el cliente no ve qué compra', forzable: true });
  if (p.fotosVisibles !== undefined && p.fotosVisibles <= 1 && ocultarConUnaFoto()) {
    salida.push({ motivo: p.fotosVisibles === 0 ? 'Sin ninguna foto que se vea' : 'Una sola foto: hacen falta al menos 2', forzable: true });
  }
  if (p.duplicadoDe) salida.push({ motivo: p.duplicadoDe, forzable: true });
  return salida;
}

/** El motivo por el que se oculta (null = no se oculta), teniendo en cuenta la decisión del admin. */
export function motivoOcultar(p: DatosOcultar, ctx: ContextoOcultar): string | null {
  const m = motivosOcultar(p, ctx).find((o) => !o.forzable || !p.publicarSiempre);
  return m?.motivo ?? null;
}

/** Nuestro precio frente al de referencia del mercado que apuntó el admin. */
export function comparaMercado(p: Pick<DatosOcultar, 'pvpCent' | 'precioMercadoCent' | 'precioMercadoFuente'>) {
  if (!p.precioMercadoCent || p.precioMercadoCent <= 0) return null;
  const ratio = p.pvpCent / p.precioMercadoCent;
  if (ratio < MERCADO_AVISO) return null;
  const fuente = p.precioMercadoFuente ? ` en ${p.precioMercadoFuente}` : '';
  const pct = Math.round((ratio - 1) * 100);
  return {
    ratio,
    texto: `Precio fuera de mercado: ${eur(p.pvpCent)} frente a ${eur(p.precioMercadoCent)}${fuente} (+${pct} %)`,
  };
}

const eur = (c: number) => `${(c / 100).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
