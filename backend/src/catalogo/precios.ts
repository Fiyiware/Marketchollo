// Cómo se pone precio a un producto, y cuánto se gana con él.
//
// La regla (decidida en el estudio de proveedores, dic 2026):
//   PVP = coste con IVA × (1 + margen), con un beneficio mínimo por unidad, y
//   redondeado hacia arriba a la terminación de la casa (14,90 €).
//
// "Coste con IVA" porque, mientras el fundador no sea autónomo, el 21 % que
// cobra el proveedor es coste puro y no se recupera. Cuando lo sea, el IVA del
// proveedor se deduce pero hay que cobrárselo al cliente: el PVP sale igual.
// Lo que cambia es el beneficio, y eso lo calcula `beneficioUnidad`.
import { comisionStripe, conIva, IVA_GENERAL, sinIva } from '../common/dinero';

export interface ReglaPrecio {
  margenPct: number; // 0.35 = 35 %
  margenMinCent: number;
  terminacionCent: number; // 90 → x,90 €; 99 → x,99 €
}

/** Sube `cent` al siguiente precio que acabe en `terminacion` (x,90 €). */
export function redondearPrecio(cent: number, terminacion: number): number {
  const t = ((terminacion % 100) + 100) % 100;
  const base = Math.floor(cent / 100) * 100 + t;
  return base >= cent ? base : base + 100;
}

/**
 * PVP con IVA para un coste del proveedor sin IVA. `ivaProveedorPct`: el IVA
 * con el que factura su proveedor (sin dato, el 21 %).
 */
export function calcularPvp(costeCent: number, regla: ReglaPrecio, ivaProveedorPct?: number | null): number {
  const costeConIva = costeConIvaProveedor(costeCent, ivaProveedorPct);
  const conMargen = Math.ceil(costeConIva * (1 + regla.margenPct));
  const minimo = costeConIva + regla.margenMinCent;
  return redondearPrecio(Math.max(conMargen, minimo), regla.terminacionCent);
}

/**
 * Precio tachado ("antes"): el PVR del proveedor, solo si de verdad es más
 * caro que el nuestro. Un tachado inventado es publicidad engañosa (y además
 * Directiva Omnibus: el "antes" debe ser un precio real), así que si no hay
 * PVR o no es mayor, no se enseña ninguno.
 */
export function precioAntes(pvpCent: number, pvrCent: number | null | undefined): number | null {
  return pvrCent && pvrCent > pvpCent ? pvrCent : null;
}

/** El margen que manda: producto > proveedor > general. */
export function margenAplicable(
  general: number,
  proveedor?: number | null,
  producto?: number | null,
): number {
  return producto ?? proveedor ?? general;
}

/**
 * Beneficio neto aproximado de vender UNA unidad, sin contar el envío (que se
 * mira por pedido). Restamos la parte de Stripe proporcional.
 *  - Sin ser autónomo: ingresos = PVP; gasto = coste con IVA.
 *  - Siendo autónomo: ingresos = PVP sin IVA; gasto = coste sin IVA.
 */
export function beneficioUnidad(
  pvpCent: number,
  costeCent: number,
  ivaDeducible: boolean,
  ivaProveedorPct?: number | null,
): number {
  const stripe = comisionStripe(pvpCent);
  return ivaDeducible
    ? sinIva(pvpCent) - costeCent - stripe
    : pvpCent - costeConIvaProveedor(costeCent, ivaProveedorPct) - stripe;
}

/**
 * Coste con el IVA que de verdad factura el proveedor del producto. Sin dato
 * (null), el 21 % general. El proveedor 38 de Dropea factura con 0 %
 * (proveedores/dropea/iva-proveedor.ts). Para el beneficio y los márgenes;
 * el PVP lo usa solo si no somos autónomos (ver `precioDeProducto`).
 */
export function costeConIvaProveedor(costeCent: number, ivaProveedorPct?: number | null): number {
  return conIva(costeCent, ivaProveedorPct ?? IVA_GENERAL);
}

/** Los mínimos del filtro de rentabilidad (Ajustes, /admin → Umbrales). */
export interface MinimosRentabilidad {
  pvpMinimoCent: number;
  beneficioMinimoCent: number;
  margenNetoMinimoPct: number; // 0.15 = 15 %
}

/** IVA real del proveedor, para bajar el precio cuando factura con menos del 21 %. */
export interface IvaParaPrecio {
  ivaProveedorPct: number | null | undefined;
  ivaDeducible: boolean;
  minimos: MinimosRentabilidad;
}

/**
 * El PVP más bajo (con la terminación de la casa) que cumple los mínimos sin
 * ser autónomo: PVP mínimo, beneficio por unidad y margen neto.
 */
export function pvpMinimoRentable(
  costeCent: number,
  ivaProveedorPct: number | null | undefined,
  minimos: MinimosRentabilidad,
  terminacionCent: number,
): number {
  const coste = costeConIvaProveedor(costeCent, ivaProveedorPct);
  // beneficio = PVP − coste − (1,5 % PVP + 0,25 €)
  const porBeneficio = (coste + 25 + minimos.beneficioMinimoCent) / 0.985;
  const porMargen = minimos.margenNetoMinimoPct < 0.985 ? (coste + 25) / (0.985 - minimos.margenNetoMinimoPct) : Infinity;
  let pvp = redondearPrecio(Math.ceil(Math.max(minimos.pvpMinimoCent, porBeneficio, porMargen)), terminacionCent);
  const cumple = (x: number) => {
    const b = beneficioUnidad(x, costeCent, false, ivaProveedorPct);
    return x >= minimos.pvpMinimoCent && b >= minimos.beneficioMinimoCent && b / x >= minimos.margenNetoMinimoPct;
  };
  while (!cumple(pvp)) pvp += 100; // por los redondeos de Stripe
  return pvp;
}

/**
 * PVP que toca a un producto.
 *
 * Por defecto, coste × 1,21 × (1 + margen), como siempre. Si el proveedor
 * factura con MENOS del 21 % (el 38 de Dropea, con 0 %) y no somos
 * autónomos, ese IVA no lo pagamos: el precio baja (coste con su IVA real ×
 * (1 + margen)), pero nunca por debajo de lo que cumple los mínimos del filtro
 * de rentabilidad (9,90 €, 2 €/ud y 15 % de margen neto) ni por encima del
 * precio de siempre. Siendo autónomos se cobra el 21 % al cliente: precio de
 * siempre.
 */
export function precioParaVender(costeCent: number, regla: ReglaPrecio, iva?: IvaParaPrecio): number {
  const normal = calcularPvp(costeCent, regla);
  const pct = iva?.ivaProveedorPct;
  if (!iva || iva.ivaDeducible || pct === null || pct === undefined || pct >= IVA_GENERAL) return normal;
  const rebajado = calcularPvp(costeCent, regla, pct);
  const suelo = pvpMinimoRentable(costeCent, pct, iva.minimos, regla.terminacionCent);
  return Math.min(normal, Math.max(rebajado, suelo));
}

/**
 * PVP, descuento y PVR listos para guardar en el producto.
 *
 * `pvpMinimoCent` es el «precio mínimo propio» de un producto que se ha
 * incorporado a mano (Producto.pvpMinimoCent, ver docs/curacion-catalogo.md):
 * el PVP no baja de ahí aunque la fórmula dé menos. Es un suelo, no un
 * permiso: el filtro de rentabilidad se sigue pasando con ese precio.
 *
 * Con precio mínimo propio no hay tachado: el PVR del proveedor (29,99 € en
 * unos leggins que vendemos a 9,90 €) no es un precio que hayamos cobrado
 * nunca, y enseñarlo como «antes» sería engañoso (Directiva Omnibus). Por eso
 * se guarda `pvrCent: null` y el descuento queda a 0.
 */
export function precioDeProducto(
  costeCent: number,
  pvrCent: number | null | undefined,
  regla: ReglaPrecio,
  iva?: IvaParaPrecio,
  pvpMinimoCent?: number | null,
): { pvpCent: number; descuentoPct: number; pvrCent: number | null } {
  const conSuelo = pvpMinimoCent != null && pvpMinimoCent > 0;
  const pvpCent = Math.max(precioParaVender(costeCent, regla, iva), conSuelo ? pvpMinimoCent : 0);
  const pvr = conSuelo ? null : (pvrCent ?? null);
  const antes = precioAntes(pvpCent, pvr);
  return { pvpCent, descuentoPct: antes ? Math.round((1 - pvpCent / antes) * 100) : 0, pvrCent: pvr };
}

/**
 * Resumen de la bajada por IVA real (para el panel): de los productos dados,
 * cuántos bajan y cuánto de media, frente al precio de siempre (coste × 1,21).
 */
export function resumenBajadaIva(
  productos: { costeCent: number; ivaProveedorPct: number | null; regla: ReglaPrecio }[],
  ivaDeducible: boolean,
  minimos: MinimosRentabilidad,
) {
  let bajan = 0;
  let sumaCent = 0;
  let sumaPct = 0;
  for (const p of productos) {
    const antes = precioParaVender(p.costeCent, p.regla);
    const despues = precioParaVender(p.costeCent, p.regla, { ivaProveedorPct: p.ivaProveedorPct, ivaDeducible, minimos });
    if (despues >= antes) continue;
    bajan++;
    sumaCent += antes - despues;
    sumaPct += (antes - despues) / antes;
  }
  return {
    productos: productos.length,
    bajan,
    bajadaMediaCent: bajan ? Math.round(sumaCent / bajan) : 0,
    bajadaMediaPct: bajan ? Math.round((sumaPct / bajan) * 1000) / 10 : 0,
  };
}
