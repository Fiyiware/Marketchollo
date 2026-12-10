// Cuánto se gana (de verdad) con un pedido, para el panel.
//
// Fórmula del estudio de proveedores:
//   autónomo:     total/1,21 − costes sin IVA − envíos sin IVA − Stripe
//   no autónomo:  total − costes con IVA − envíos con IVA − Stripe
// Si el proveedor ya ha dicho cuánto le costó el sub-pedido (costeReal, que
// incluye producto + envío + preparación), se usa ese en vez de la estimación.
import { comisionStripe, conIva, sinIva } from '../common/dinero';

export interface SubPedidoParaMargen {
  costeProductosCent: number;
  costeEnvioEstimadoCent: number;
  costeRealCent: number | null;
  estado: string;
}

export function beneficioPedido(
  totalCent: number,
  subs: SubPedidoParaMargen[],
  ivaDeducible: boolean,
): { ingresosCent: number; costesCent: number; stripeCent: number; beneficioCent: number } {
  const costesSinIva = subs
    .filter((s) => s.estado !== 'cancelado')
    .reduce((t, s) => t + (s.costeRealCent ?? s.costeProductosCent + s.costeEnvioEstimadoCent), 0);
  const stripeCent = comisionStripe(totalCent);
  const ingresosCent = ivaDeducible ? sinIva(totalCent) : totalCent;
  const costesCent = ivaDeducible ? costesSinIva : conIva(costesSinIva);
  return { ingresosCent, costesCent, stripeCent, beneficioCent: ingresosCent - costesCent - stripeCent };
}
