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

/** PVP con IVA para un coste del proveedor sin IVA. */
export function calcularPvp(costeCent: number, regla: ReglaPrecio): number {
  const costeConIva = conIva(costeCent);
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
 * el PVP se sigue calculando sobre el coste con el 21 % (ver `calcularPvp`).
 */
export function costeConIvaProveedor(costeCent: number, ivaProveedorPct?: number | null): number {
  return conIva(costeCent, ivaProveedorPct ?? IVA_GENERAL);
}

/** PVP y descuento listos para guardar en el producto. */
export function precioDeProducto(
  costeCent: number,
  pvrCent: number | null | undefined,
  regla: ReglaPrecio,
): { pvpCent: number; descuentoPct: number } {
  const pvpCent = calcularPvp(costeCent, regla);
  const antes = precioAntes(pvpCent, pvrCent);
  return { pvpCent, descuentoPct: antes ? Math.round((1 - pvpCent / antes) * 100) : 0 };
}
