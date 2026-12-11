// Cuánto se gana (de verdad) con un pedido, para el panel.
//
// Fórmula del estudio de proveedores:
//   autónomo:     total/1,21 − costes sin IVA − envíos sin IVA − Stripe
//   no autónomo:  total − costes con IVA − envíos con IVA − Stripe
// Si el proveedor ya ha dicho cuánto le costó el sub-pedido (costeReal, que
// incluye producto + envío + preparación), se usa ese en vez de la estimación.
//
// IVA que no deducimos (no autónomo): cada parte lleva el suyo.
//  - Productos: el del proveedor interno (`costeProductosConIvaCent`); el
//    proveedor 38 de Dropea factura con 0 %. Sin dato, 21 %.
//  - Envío y preparación: el de los servicios del proveedor (`ivaEnvioPct`);
//    Dropea, 18 %. Sin dato, 21 %.
//  - Coste real del proveedor (mezcla de todo): 21 %, por prudencia.
import { comisionStripe, conIva, IVA_GENERAL, sinIva } from '../common/dinero';
import { ivaServicios } from '../proveedores/envios';

export interface SubPedidoParaMargen {
  costeProductosCent: number;
  costeEnvioEstimadoCent: number;
  costeRealCent: number | null;
  estado: string;
  /** Coste de los productos con el IVA real de su proveedor (si se sabe) */
  costeProductosConIvaCent?: number;
  /** IVA de los servicios de envío y preparación (0.18 en Dropea) */
  ivaEnvioPct?: number;
}

/** Lo que nos cuesta un sub-pedido, con el IVA que pagamos si no lo deducimos. */
export function costeSubPedido(s: SubPedidoParaMargen, ivaDeducible: boolean): number {
  if (s.costeRealCent !== null && s.costeRealCent !== undefined) {
    return ivaDeducible ? s.costeRealCent : conIva(s.costeRealCent);
  }
  if (ivaDeducible) return s.costeProductosCent + s.costeEnvioEstimadoCent;
  const productos = s.costeProductosConIvaCent ?? conIva(s.costeProductosCent);
  return productos + conIva(s.costeEnvioEstimadoCent, s.ivaEnvioPct ?? IVA_GENERAL);
}

export function beneficioPedido(
  totalCent: number,
  subs: SubPedidoParaMargen[],
  ivaDeducible: boolean,
): { ingresosCent: number; costesCent: number; stripeCent: number; beneficioCent: number } {
  const costesCent = subs
    .filter((s) => s.estado !== 'cancelado')
    .reduce((t, s) => t + costeSubPedido(s, ivaDeducible), 0);
  const stripeCent = comisionStripe(totalCent);
  const ingresosCent = ivaDeducible ? sinIva(totalCent) : totalCent;
  return { ingresosCent, costesCent, stripeCent, beneficioCent: ingresosCent - costesCent - stripeCent };
}

/** Sub-pedidos guardados con el IVA de los servicios de su proveedor (18 % Dropea). */
export function conIvaDeServicios<T extends SubPedidoParaMargen & { proveedorId: string }>(subs: T[]): T[] {
  return subs.map((s) => ({ ...s, ivaEnvioPct: s.ivaEnvioPct ?? ivaServicios(s.proveedorId) }));
}
