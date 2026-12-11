// "Para revisar" por envío y margen (informe de envíos del 11/12/2026).
//
// Nunca oculta, retira ni borra nada: solo añade motivos a la lista de /admin
// → Rendimiento. Lo que se haga con el producto lo decide el admin.
//  - Sin peso ni medidas del proveedor: se calcula el envío con 500 g.
//  - Más de 10 kg por unidad: el envío no tiene tarifa fija.
//  - Precio desactualizado: el PVP guardado no es el que sale con su coste,
//    o la sincronización lleva días sin ver el producto (coste sin comprobar).
//  - Pierde dinero: por unidad, o vendiendo 1 unidad con el envío cobrado.
import { beneficioUnidad, costeConIvaProveedor, MinimosRentabilidad, precioParaVender, ReglaPrecio } from '../catalogo/precios';
import { comisionStripe, conIva, euros, sinIva } from '../common/dinero';
import { costeEnvioBigBuy, costeEnvioDropea, ivaServicios, PESO_REVISAR_GRAMOS, tarifaCliente } from '../proveedores/envios';

export interface ProductoParaRevisarEnvio {
  proveedorId: string;
  pvpCent: number;
  costeCent: number;
  pesoGramos: number;
  pesoSinDato: boolean;
  ivaProveedorPct: number | null;
  vistoEn: Date;
}

/** Días sin que la sincronización vea el producto a partir de los que su coste se da por viejo. */
export const DIAS_PRECIO_SIN_COMPROBAR = 3;

/** Lo que nos cuesta enviar un paquete de este proveedor (sin IVA). */
export function costeEnvioDe(proveedorId: string, pesoGramos: number): number {
  return proveedorId === 'bigbuy' ? costeEnvioBigBuy(pesoGramos) : costeEnvioDropea(pesoGramos);
}

/** Beneficio de vender 1 unidad sola pagando el cliente la tarifa de envío por peso. */
export function beneficioUnaUnidadConEnvio(p: ProductoParaRevisarEnvio, ivaDeducible: boolean): number {
  const venta = p.pvpCent + Math.max(599, tarifaCliente(p.pesoGramos));
  const envio = costeEnvioDe(p.proveedorId, p.pesoGramos);
  const stripe = comisionStripe(venta);
  if (ivaDeducible) return sinIva(venta) - p.costeCent - envio - stripe;
  return venta - costeConIvaProveedor(p.costeCent, p.ivaProveedorPct) - conIva(envio, ivaServicios(p.proveedorId)) - stripe;
}

export function motivosEnvioMargen(
  p: ProductoParaRevisarEnvio,
  ctx: { regla: ReglaPrecio; ivaDeducible: boolean; ahora: Date; minimos?: MinimosRentabilidad },
): string[] {
  const motivos: string[] = [];
  if (p.pesoSinDato) motivos.push('Sin peso ni medidas del proveedor (envío calculado con 500 g)');
  if (p.pesoGramos > PESO_REVISAR_GRAMOS) {
    motivos.push(`Pesa ${(Math.round(p.pesoGramos / 100) / 10).toLocaleString('es-ES')} kg: el envío no tiene tarifa fija`);
  }
  const pvpHoy = precioParaVender(
    p.costeCent,
    ctx.regla,
    ctx.minimos && { ivaProveedorPct: p.ivaProveedorPct, ivaDeducible: ctx.ivaDeducible, minimos: ctx.minimos },
  );
  if (pvpHoy !== p.pvpCent) motivos.push(`Precio desactualizado: con su coste saldría a ${euros(pvpHoy)}`);
  const dias = Math.floor((ctx.ahora.getTime() - p.vistoEn.getTime()) / 86_400_000);
  if (dias >= DIAS_PRECIO_SIN_COMPROBAR) motivos.push(`Coste sin comprobar desde hace ${dias} días`);
  const porUnidad = beneficioUnidad(p.pvpCent, p.costeCent, ctx.ivaDeducible, p.ivaProveedorPct);
  if (porUnidad < 0) {
    motivos.push(`Pierde dinero: ${euros(porUnidad)} por unidad`);
  } else {
    const conEnvio = beneficioUnaUnidadConEnvio(p, ctx.ivaDeducible);
    if (conEnvio < 0) motivos.push(`Pierde dinero con 1 unidad y el envío cobrado: ${euros(conEnvio)}`);
  }
  return motivos;
}
