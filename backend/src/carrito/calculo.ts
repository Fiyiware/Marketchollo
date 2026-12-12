// El resumen del carrito: precios de verdad (los de la base de datos, nunca
// los que mande la app), envío al cliente y cuántos paquetes van a llegar.
//
// ENVÍO POR PROVEEDOR (decisión del 10/12/2026): cada proveedor tiene su
// envío y su mínimo para envío gratis. Si el carrito mezcla Dropea y BigBuy,
// el cliente ve "Envío Dropea" y "Envío BigBuy" por separado, y el envío
// gratis de cada uno solo se aplica cuando SU parte llega a SU mínimo.
//
// MARGEN NUNCA NEGATIVO: con el envío que pagamos de verdad (uno por paquete)
// se calcula el beneficio de la parte de cada proveedor. Si queda por debajo
// de 0, la diferencia se suma al envío de ese proveedor (ajusteMargenCent).
// El cliente paga siempre el envío: nunca menos de lo que nos cuesta.
// pedidos.service vuelve a comprobarlo antes de crear el pedido.
//
// TARIFA POR PESO (decisión de Luiggi, 11/12/2026; solo península): cada
// paquete paga según su peso total (proveedores/envios.ts → tarifaCliente):
// hasta 1 kg 5,99 €; 1–3 kg 6,99 €; 3–5 kg 7,49 €; 5–10 kg 9,49 €; más de
// 10 kg, el último tramo más 0,80 €/kg y el paquete queda para revisar.
//
// ENVÍO GRATIS (reglasGratis): solo si el paquete llega al mínimo (49 €),
// pesa 5 kg o menos y, pagando NOSOTROS el envío, el paquete sigue dejando
// al menos 2 € de beneficio y un 15 % de margen neto, y todos sus productos
// llegan al PVP mínimo (9,90 €). Son los mismos umbrales del filtro de
// rentabilidad (Ajustes, /admin → Umbrales).
//
// ENVÍO GRATIS HONESTO (12/12/2026): con el margen general, a 49 € casi
// ningún paquete cumple esas condiciones (hace falta unos 63–67 €). Así que
// al cliente nunca se le dice "gratis desde 49 €": se le dice desde cuánto lo
// es DE VERDAD para lo que lleva en ese paquete (umbralGratisReal), y si con
// esos productos no puede serlo, no se le promete nada.
import { etiquetaEnvio, sinProveedor } from '../common/marca';
import { sinIva } from '../common/dinero';
import { costeConIvaProveedor } from '../catalogo/precios';
import { beneficioPedido } from '../pedidos/margen';
import { Grupo, repartirPorProveedor } from '../pedidos/reparto';
import { ivaServicios, PESO_REVISAR_GRAMOS, pesoTotal, tarifaCliente } from '../proveedores/envios';

export const MAX_UNIDADES_POR_LINEA = 10;

export interface ProductoParaCarrito {
  id: string;
  nombre: string;
  opcion: string | null;
  imagen: string | null;
  categoriaId: string;
  categoriaColor: string;
  proveedorId: string;
  subproveedor: string | null;
  refProveedor: string;
  pvpCent: number;
  costeCent: number;
  pesoGramos: number;
  /** IVA con el que nos factura el producto su proveedor; null = 21 % */
  ivaProveedorPct?: number | null;
  stock: number;
  activo: boolean;
  plazoMinDias: number;
  plazoMaxDias: number;
}

export interface LineaCalculada {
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
  proveedorId: string;
  subproveedor: string | null;
  refProveedor: string;
  costeUnidadCent: number;
  pesoGramos: number;
  ivaProveedorPct: number | null;
}

export interface LineaPedida {
  productoId: string;
  cantidad: number;
}

/** Lo que se le cobra al cliente de envío por la parte de un proveedor. */
export interface EnvioProveedor {
  nombre: string; // "Dropea": se enseña como "Envío Dropea"
  envioCent: number;
  envioGratisDesdeCent: number;
}

/** Cuándo se puede regalar el envío de un paquete (Ajustes, /admin → Umbrales). */
export interface ReglasEnvioGratis {
  pvpMinimoCent: number;
  beneficioMinimoCent: number;
  margenNetoMinimoPct: number; // 0.15 = 15 %
  pesoMaxGramos: number;
}

export const REGLAS_GRATIS_POR_DEFECTO: ReglasEnvioGratis = {
  pvpMinimoCent: 990,
  beneficioMinimoCent: 200,
  margenNetoMinimoPct: 0.15,
  pesoMaxGramos: 5000,
};

export interface ContextoCarrito {
  envios: Map<string, EnvioProveedor>;
  ivaDeducible: boolean;
  /** Sin ellas, REGLAS_GRATIS_POR_DEFECTO */
  reglasGratis?: ReglasEnvioGratis;
  /** Lo que NOS cuesta enviar un paquete (tabla del adaptador), sin IVA. */
  costeEnvioPaquete: (proveedorId: string, lineas: { pesoGramos: number; cantidad: number; precioUnidadCent: number; refProveedor: string }[]) => number;
}

/**
 * Céntimos que hay que sumar al envío para que el beneficio de esta parte no
 * sea negativo (0 si ya no lo es).
 */
export function ajusteParaMargen(
  ventaCent: number,
  paquetes: { costeProductosCent: number; costeEnvioEstimadoCent: number; costeProductosConIvaCent?: number; ivaEnvioPct?: number }[],
  ivaDeducible: boolean,
): number {
  const subs = paquetes.map((p) => ({ ...p, costeRealCent: null, estado: 'pendiente' }));
  const beneficio = (extra: number) => beneficioPedido(ventaCent + extra, subs, ivaDeducible).beneficioCent;
  const b = beneficio(0);
  if (b >= 0) return 0;
  // Cada céntimo de más deja (1 o 1/1,21) − 1,5 % de Stripe
  const porCentimo = (ivaDeducible ? 1 / 1.21 : 1) - 0.015;
  let extra = Math.ceil(-b / porCentimo);
  while (beneficio(extra) < 0) extra++; // por los redondeos
  return extra;
}

export function calcularCarrito(pedidas: LineaPedida[], productos: Map<string, ProductoParaCarrito>, ctx: ContextoCarrito) {
  const avisos: string[] = [];
  // Juntar líneas repetidas del mismo producto
  const cantidades = new Map<string, number>();
  for (const l of pedidas) {
    cantidades.set(l.productoId, (cantidades.get(l.productoId) ?? 0) + Math.max(0, Math.floor(l.cantidad)));
  }

  const lineas: LineaCalculada[] = [];
  for (const [productoId, pedida] of cantidades) {
    const crudo = productos.get(productoId);
    const p = crudo && { ...crudo, nombre: sinProveedor(crudo.nombre), opcion: crudo.opcion && sinProveedor(crudo.opcion) };
    if (!p || !p.activo) {
      avisos.push('Un producto de tu carrito ya no está disponible y lo hemos quitado.');
      continue;
    }
    if (p.stock <= 0) {
      avisos.push(`«${p.nombre}» se ha agotado y lo hemos quitado del carrito.`);
      continue;
    }
    const cantidad = Math.min(pedida, p.stock, MAX_UNIDADES_POR_LINEA);
    if (cantidad <= 0) continue;
    if (cantidad < pedida) avisos.push(`De «${p.nombre}» solo podemos enviarte ${cantidad}.`);
    lineas.push({
      productoId: p.id,
      nombre: p.nombre,
      opcion: p.opcion,
      imagen: p.imagen,
      categoriaId: p.categoriaId,
      categoriaColor: p.categoriaColor,
      cantidad,
      precioUnidadCent: p.pvpCent,
      totalCent: p.pvpCent * cantidad,
      plazo: { min: p.plazoMinDias, max: p.plazoMaxDias },
      // Para el reparto (no se devuelve al cliente: ver `carritoPublico`)
      proveedorId: p.proveedorId,
      subproveedor: p.subproveedor,
      refProveedor: p.refProveedor,
      costeUnidadCent: p.costeCent,
      pesoGramos: p.pesoGramos,
      ivaProveedorPct: p.ivaProveedorPct ?? null,
    });
  }

  const paquetes = repartirPorProveedor(lineas).map((g: Grupo<LineaCalculada>) => ({
    ...g,
    costeProductosCent: g.lineas.reduce((s, l) => s + l.costeUnidadCent * l.cantidad, 0),
    // Con el IVA real de cada proveedor (0 % en el 38 de Dropea), para el margen
    costeProductosConIvaCent: g.lineas.reduce((s, l) => s + costeConIvaProveedor(l.costeUnidadCent, l.ivaProveedorPct) * l.cantidad, 0),
    costeEnvioEstimadoCent: ctx.costeEnvioPaquete(g.proveedorId, g.lineas),
    // IVA de los servicios del proveedor: 18 % en Dropea
    ivaEnvioPct: ivaServicios(g.proveedorId),
    pesoGramos: pesoTotal(g.lineas),
  }));
  const reglasGratis = ctx.reglasGratis ?? REGLAS_GRATIS_POR_DEFECTO;

  // Envío al cliente: uno por PAQUETE. En Dropea un pedido es un proveedor
  // (owner) + un tipo de fulfillment: productos de proveedores distintos no
  // se pueden juntar (MIXED_SUPPLIERS) y cada paquete nos cuesta su envío.
  // Así que cada paquete tiene su envío y su mínimo para el envío gratis.
  const envios = paquetes.map((paquete, indice) => {
    const proveedorId = paquete.proveedorId;
    const regla = ctx.envios.get(proveedorId) ?? { nombre: proveedorId, envioCent: 599, envioGratisDesdeCent: 4900 };
    const subtotalCent = paquete.lineas.reduce((s, l) => s + l.totalCent, 0);
    const suyos = [paquete];
    // El envío lo paga siempre el cliente: la tarifa por peso, y nunca menos
    // de lo que nos cuesta a nosotros (con el IVA que no podemos deducir y la
    // comisión de Stripe sobre ese importe).
    const minimoCliente = Math.ceil((paquete.costeEnvioEstimadoCent * (ctx.ivaDeducible ? 1 : 1 + paquete.ivaEnvioPct)) / 0.985);
    const tarifa = Math.max(regla.envioCent, tarifaCliente(paquete.pesoGramos), minimoCliente);
    const llegaAlMinimo = subtotalCent >= regla.envioGratisDesdeCent;
    const pesado = paquete.pesoGramos > reglasGratis.pesoMaxGramos;
    const gratis = llegaAlMinimo && !pesado && cubreEnvioGratis(subtotalCent, paquete, reglasGratis, ctx.ivaDeducible);
    // Desde cuánto sería gratis DE VERDAD con estos productos (null: no puede)
    const umbral = gratis
      ? subtotalCent
      : pesado
        ? null
        : umbralGratisReal(paquete, subtotalCent, regla.envioGratisDesdeCent, reglasGratis, ctx);
    const envioGratisPosible = umbral !== null;
    let nota: string | null = null;
    if (pesado) {
      nota = `Los paquetes de más de ${reglasGratis.pesoMaxGramos / 1000} kg no tienen envío gratis.`;
    } else if (!envioGratisPosible && llegaAlMinimo) {
      // Sin urgencia ni márgenes: solo qué pasa con este paquete
      nota = 'Con estos productos, el envío de este paquete no es gratis.';
      avisos.push(paquetes.length > 1 ? `${etiquetaEnvio(indice, paquetes.length)}: ${nota}` : nota);
    }
    const base = gratis ? 0 : tarifa;
    const ajusteMargenCent = ajusteParaMargen(subtotalCent + base, suyos, ctx.ivaDeducible);
    return {
      paquete: indice,
      proveedorId,
      nombre: regla.nombre,
      subtotalCent,
      pesoGramos: paquete.pesoGramos,
      envioCent: base + ajusteMargenCent,
      ajusteMargenCent,
      gratis,
      envioGratisPosible,
      faltaParaEnvioGratisCent: gratis || umbral === null ? 0 : Math.max(0, umbral - subtotalCent),
      // El umbral real para estos productos (nunca el mínimo teórico de 49 €)
      envioGratisDesdeCent: umbral ?? regla.envioGratisDesdeCent,
      nota,
      // Más de 10 kg: no hay tarifa fija; el pedido se mira a mano en /admin
      revisarPeso: paquete.pesoGramos > PESO_REVISAR_GRAMOS,
    };
  });

  const subtotalCent = lineas.reduce((s, l) => s + l.totalCent, 0);
  const envioCent = envios.reduce((s, e) => s + e.envioCent, 0);

  return {
    lineas,
    subtotalCent,
    envioCent,
    totalCent: subtotalCent + envioCent,
    envios,
    paquetes,
    plazo: lineas.length
      ? { min: Math.max(...lineas.map((l) => l.plazo.min)), max: Math.max(...lineas.map((l) => l.plazo.max)) }
      : null,
    avisos,
  };
}

export type ResumenCarrito = ReturnType<typeof calcularCarrito>;

type PaqueteParaMargen = {
  lineas: { precioUnidadCent: number }[];
  costeProductosCent: number;
  costeEnvioEstimadoCent: number;
  costeProductosConIvaCent?: number;
  ivaEnvioPct?: number;
};

/** Beneficio y margen neto de un paquete si el cliente paga `ventaCent` en total. */
export function margenPaquete(ventaCent: number, paquete: PaqueteParaMargen, ivaDeducible: boolean) {
  const sub = { ...paquete, costeRealCent: null, estado: 'pendiente' };
  const beneficioCent = beneficioPedido(ventaCent, [sub], ivaDeducible).beneficioCent;
  const base = ivaDeducible ? sinIva(ventaCent) : ventaCent;
  return { beneficioCent, margenNetoPct: base > 0 ? beneficioCent / base : 0 };
}

/**
 * ¿Podemos regalar el envío de este paquete? Pagándolo nosotros, tiene que
 * seguir dejando el beneficio mínimo (2 €) y el margen neto mínimo (15 %), y
 * ningún producto puede estar por debajo del PVP mínimo (9,90 €). Antes solo
 * se pedía beneficio ≥ 0 y se regalaban paquetes que dejaban 0,05 €.
 */
export function cubreEnvioGratis(
  subtotalCent: number,
  paquete: PaqueteParaMargen,
  reglas: ReglasEnvioGratis,
  ivaDeducible: boolean,
): boolean {
  if (paquete.lineas.some((l) => l.precioUnidadCent < reglas.pvpMinimoCent)) return false;
  const { beneficioCent, margenNetoPct } = margenPaquete(subtotalCent, paquete, ivaDeducible);
  return beneficioCent >= reglas.beneficioMinimoCent && margenNetoPct >= reglas.margenNetoMinimoPct;
}

/** Hasta dónde se busca el umbral real: más allá no se promete envío gratis. */
export const UMBRAL_GRATIS_MAX_CENT = 30000;

/**
 * Desde qué importe saldría gratis el envío de este paquete si se añade más
 * de lo mismo (misma mezcla de productos, a escala): en pasos de 1 €, desde el
 * mínimo de la tienda (49 €) o lo que ya lleva. null si no llega antes de
 * UMBRAL_GRATIS_MAX_CENT o si, al crecer, pasaría del peso máximo.
 */
export function umbralGratisReal(
  paquete: Omit<PaqueteParaMargen, 'lineas'> & {
    proveedorId: string;
    pesoGramos: number;
    lineas: { precioUnidadCent: number; pesoGramos: number; cantidad: number; refProveedor: string }[];
  },
  subtotalCent: number,
  minimoCent: number,
  reglas: ReglasEnvioGratis,
  ctx: { ivaDeducible: boolean; costeEnvioPaquete: ContextoCarrito['costeEnvioPaquete'] },
): number | null {
  if (subtotalCent <= 0) return null;
  if (paquete.lineas.some((l) => l.precioUnidadCent < reglas.pvpMinimoCent)) return null;
  const desde = Math.max(minimoCent, Math.floor(subtotalCent / 100) * 100 + 100);
  for (let s = desde; s <= UMBRAL_GRATIS_MAX_CENT; s += 100) {
    const k = s / subtotalCent;
    if (paquete.pesoGramos * k > reglas.pesoMaxGramos) return null;
    const lineas = paquete.lineas.map((l) => ({ ...l, cantidad: l.cantidad * k }));
    const escalado = {
      ...paquete,
      costeProductosCent: Math.round(paquete.costeProductosCent * k),
      costeProductosConIvaCent:
        paquete.costeProductosConIvaCent !== undefined ? Math.round(paquete.costeProductosConIvaCent * k) : undefined,
      costeEnvioEstimadoCent: ctx.costeEnvioPaquete(paquete.proveedorId, lineas),
    };
    if (cubreEnvioGratis(s, escalado, reglas, ctx.ivaDeducible)) return s;
  }
  return null;
}

/** Beneficio estimado del carrito entero (para la comprobación final). */
export function beneficioCarrito(r: ResumenCarrito, ivaDeducible: boolean): number {
  // Un envío por paquete, en el mismo orden
  return r.envios.reduce((t, e) => {
    const suyo = { ...r.paquetes[e.paquete], costeRealCent: null, estado: 'pendiente' };
    return t + beneficioPedido(e.subtotalCent + e.envioCent, [suyo], ivaDeducible).beneficioCent;
  }, 0);
}

/**
 * Lo que ve el cliente: sin coste, sin margen y sin proveedor. Cada envío se
 * llama "Envío" o "Envío (paquete N)" (regla de marca, common/marca.ts).
 */
export function carritoPublico(
  r: ResumenCarrito,
  pago?: {
    metodo: 'tarjeta' | 'contra_reembolso';
    tarjeta: boolean;
    recargoCent: number;
    totalCent: number;
    contraReembolso: { disponible: boolean; motivo: string | null; recargoCent: number };
  },
  /** Productos que van en el mismo paquete, para "Añade más a este envío" (por índice de paquete) */
  sugerencias: unknown[][] = [],
) {
  const paqueteDe = new Map<string, number>();
  r.paquetes.forEach((p, i) => p.lineas.forEach((l) => paqueteDe.set(l.productoId, i)));
  return {
    lineas: r.lineas.map((l) => ({
      productoId: l.productoId,
      // En qué paquete va (índice de `envios`)
      paquete: paqueteDe.get(l.productoId) ?? 0,
      nombre: l.nombre,
      opcion: l.opcion,
      imagen: l.imagen,
      categoriaId: l.categoriaId,
      categoriaColor: l.categoriaColor,
      cantidad: l.cantidad,
      precioUnidadCent: l.precioUnidadCent,
      totalCent: l.totalCent,
      plazo: l.plazo,
    })),
    subtotalCent: r.subtotalCent,
    envioCent: r.envioCent,
    // Con el recargo de "Pago al recibir" si es el método elegido
    recargoPagoCent: pago?.recargoCent ?? 0,
    totalCent: pago?.totalCent ?? r.totalCent,
    // Un envío por paquete, en el mismo orden
    envios: r.envios.map((e, i) => ({
      nombre: etiquetaEnvio(i, r.envios.length),
      sugerencias: sugerencias[i] ?? [],
      subtotalCent: e.subtotalCent,
      envioCent: e.envioCent,
      faltaParaEnvioGratisCent: e.faltaParaEnvioGratisCent,
      envioGratisDesdeCent: e.envioGratisDesdeCent,
      // false: este paquete no puede ir gratis (pesa más de 5 kg)
      envioGratisPosible: e.envioGratisPosible,
      // Por qué no es gratis aunque llegue al mínimo (sin márgenes ni proveedores)
      nota: e.nota,
    })),
    paquetes: r.paquetes.length,
    plazo: r.plazo,
    avisos: r.avisos,
    pago: pago && {
      metodo: pago.metodo,
      tarjeta: pago.tarjeta,
      contraReembolso: {
        disponible: pago.contraReembolso.disponible,
        motivo: pago.contraReembolso.motivo,
        recargoCent: pago.contraReembolso.recargoCent,
      },
    },
  };
}
