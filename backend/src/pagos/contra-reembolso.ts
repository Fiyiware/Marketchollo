// Pago contra reembolso ("Paga al recibir"): el cliente paga al repartidor.
//
// - Solo para productos de proveedores que lo admiten (hoy, Dropea). El
//   cliente no ve el nombre: se le dice qué productos no lo admiten.
// - Con un máximo de pedido y un recargo opcional (panel → Pagos).
// - El repartidor cobra por paquete. Lo que cobra en cada uno tiene que cubrir
//   lo que nos cuestan sus productos y su envío; si no, el proveedor rechaza
//   el pedido (ORDER_TOTAL_BELOW_COST). Se comprueba antes de aceptarlo.
import { euros } from '../common/dinero';
import type { ResumenCarrito } from '../carrito/calculo';

export type MetodoPago = 'tarjeta' | 'contra_reembolso';

/** Proveedores que aceptan pedidos contra reembolso. */
export const PROVEEDORES_CON_REEMBOLSO = new Set(['dropea']);

export const admiteReembolso = (proveedorId: string) => PROVEEDORES_CON_REEMBOLSO.has(proveedorId);

export interface ReglasReembolso {
  activo: boolean;
  recargoCent: number;
  maxCent: number;
  /** Pedido mínimo (total con envío y recargo). 0 o sin dato = sin mínimo */
  minCent?: number;
  ivaDeducible: boolean;
}

export interface EvaluacionReembolso {
  disponible: boolean;
  motivo: string | null;
  recargoCent: number;
  /** Total a pagar al repartidor (con el recargo) */
  totalCent: number;
  /** Lo que cobra el repartidor en cada paquete, en el orden de `paquetes` */
  cobros: number[];
}

/** Reparte `total` en partes enteras proporcionales a `pesos`; la suma es exacta. */
export function repartir(total: number, pesos: number[]): number[] {
  if (!pesos.length) return [];
  const suma = pesos.reduce((a, b) => a + b, 0);
  const base = suma > 0 ? pesos : pesos.map(() => 1);
  const s = suma > 0 ? suma : pesos.length;
  const partes = base.map((p) => Math.floor((total * p) / s));
  let resto = total - partes.reduce((a, b) => a + b, 0);
  // El resto, a los de más peso
  const orden = base.map((p, i) => [p, i] as const).sort((a, b) => b[0] - a[0]);
  for (let k = 0; resto > 0; k = (k + 1) % orden.length, resto--) partes[orden[k][1]]++;
  return partes;
}

/**
 * Lo que cobra el repartidor en cada paquete: sus productos, su envío y su
 * parte del recargo. Suma exactamente el total.
 */
export function cobrosPorPaquete(r: ResumenCarrito, recargoCent: number): number[] {
  const subtotales = r.paquetes.map((p) => p.lineas.reduce((s, l) => s + l.totalCent, 0));
  const cobros = [...subtotales];
  // Cada paquete tiene su propio envío (calculo.ts)
  for (const e of r.envios) cobros[e.paquete] += e.envioCent;
  repartir(recargoCent, subtotales).forEach((parte, i) => (cobros[i] += parte));
  return cobros;
}

/** ¿Se puede pagar este carrito al recibir? Y si no, por qué, en palabras del cliente. */
export function evaluarReembolso(r: ResumenCarrito, reglas: ReglasReembolso): EvaluacionReembolso {
  const recargoCent = reglas.recargoCent;
  const totalCent = r.totalCent + recargoCent;
  const no = (motivo: string): EvaluacionReembolso => ({ disponible: false, motivo, recargoCent, totalCent, cobros: [] });

  if (!reglas.activo) return no('El pago al recibir no está disponible ahora mismo.');
  if (!r.lineas.length) return no('Tu carrito está vacío.');

  const sinReembolso = r.paquetes.filter((p) => !admiteReembolso(p.proveedorId)).flatMap((p) => p.lineas.map((l) => `«${l.nombre}»`));
  if (sinReembolso.length) {
    return no(
      sinReembolso.length === 1
        ? `${sinReembolso[0]} no se puede pagar al recibir. Quítalo del carrito para pagar al recibir el resto.`
        : `${sinReembolso.join(', ')} no se pueden pagar al recibir. Quítalos del carrito para pagar al recibir el resto.`,
    );
  }
  const minCent = reglas.minCent ?? 0;
  if (minCent > 0 && totalCent < minCent) {
    return no(
      `Puedes pagar al recibir en pedidos desde ${euros(minCent)}. Te faltan ${euros(minCent - totalCent)}.`,
    );
  }
  if (totalCent > reglas.maxCent) {
    return no(`El pago al recibir está disponible en pedidos de hasta ${euros(reglas.maxCent)}.`);
  }

  // Cada paquete tiene que cubrir lo que nos cuesta (productos y envío, con el
  // IVA si no lo deducimos): si no, el proveedor rechaza el pedido.
  const cobros = cobrosPorPaquete(r, recargoCent);
  const iva = reglas.ivaDeducible ? 1 : 1.21;
  const corto = r.paquetes.some((p, i) => {
    const coste = Math.ceil((p.costeProductosCent + p.costeEnvioEstimadoCent) * iva);
    return cobros[i] < coste;
  });
  if (corto) {
    return no('Este pedido no llega al importe mínimo para pagar al recibir. Añade algún producto más para poder pagarlo así.');
  }
  return { disponible: true, motivo: null, recargoCent, totalCent, cobros };
}

export interface LineaCobro {
  refProveedor: string;
  cantidad: number;
  precioUnidadCent: number;
}

/**
 * Precios por unidad para que el pedido del proveedor sume exactamente lo que
 * cobra el repartidor (el proveedor no tiene campo de envío: el envío y el
 * recargo van repartidos en los precios). Si el reparto no sale exacto por
 * unidades, la línea se parte en dos (misma variante, un céntimo de
 * diferencia), salvo que haya una línea de 1 unidad que se lleve el resto.
 */
export function lineasParaCobrar(lineas: LineaCobro[], cobroCent: number, maxLineas = 10): { lineas: LineaCobro[]; faltaCent: number } {
  const subtotal = lineas.reduce((s, l) => s + l.precioUnidadCent * l.cantidad, 0);
  const extra = cobroCent - subtotal;
  if (extra < 0) throw new Error(`El cobro (${cobroCent}) es menor que los productos (${subtotal}).`);
  const extras = repartir(extra, lineas.map((l) => l.precioUnidadCent * l.cantidad));
  const salida = lineas.map((l, i) => ({ ...l, precioUnidadCent: l.precioUnidadCent + Math.floor(extras[i] / l.cantidad) }));
  const restos = lineas.map((l, i) => extras[i] % l.cantidad);
  const restoTotal = restos.reduce((a, b) => a + b, 0);
  if (!restoTotal) return { lineas: salida, faltaCent: 0 };

  const unidad = salida.findIndex((l) => l.cantidad === 1);
  if (unidad >= 0) {
    salida[unidad] = { ...salida[unidad], precioUnidadCent: salida[unidad].precioUnidadCent + restoTotal };
    return { lineas: salida, faltaCent: 0 };
  }
  const partidas: LineaCobro[] = [];
  salida.forEach((l, i) => {
    if (!restos[i]) return partidas.push(l);
    partidas.push({ ...l, cantidad: l.cantidad - restos[i] });
    partidas.push({ ...l, cantidad: restos[i], precioUnidadCent: l.precioUnidadCent + 1 });
  });
  if (partidas.length <= maxLineas) return { lineas: partidas, faltaCent: 0 };
  return { lineas: salida, faltaCent: restoTotal };
}

/** ¿Hay tarjeta? Con Stripe, sí. Sin Stripe, solo el pago simulado en desarrollo (nunca en producción). */
export function tarjetaDisponible(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(env.STRIPE_SECRET_KEY?.trim()) || env.NODE_ENV !== 'production';
}

/** Error del proveedor: el total del pedido no cubre su coste. */
export const esTotalBajoCoste = (mensaje: string | null | undefined) => /ORDER_TOTAL_BELOW_COST/i.test(mensaje ?? '');
