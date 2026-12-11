// Plantillas de correo. HTML sencillo con estilos en línea (los clientes de
// correo ignoran casi todo lo demás). Colores de la marca: amarillo etiqueta
// #ffd60a sobre tinta #141414.
import { euros } from '../common/dinero';
import { etiquetaEnvio, sinProveedor, urlSeguimientoPublica } from '../common/marca';

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function marco(titulo: string, cuerpo: string): string {
  return `<!doctype html><html lang="es"><body style="margin:0;background:#f4f3ee;font-family:Arial,Helvetica,sans-serif;color:#141414">
<div style="max-width:560px;margin:0 auto;background:#fff">
<div style="background:#141414;padding:16px 20px;font:900 22px Arial,sans-serif;color:#fff">Market<span style="background:#ffd60a;color:#141414;padding:2px 8px;border-radius:4px">chollo</span></div>
<div style="padding:24px 20px"><h1 style="font-size:22px;margin:0 0 12px">${esc(titulo)}</h1>${cuerpo}</div>
<div style="padding:16px 20px;font-size:12px;color:#5d5b55;border-top:1px solid #e4e2d9">Marketchollo · Envíos solo a la península · hola@marketchollo.com</div>
</div></body></html>`;
}

export interface DatosCorreoPedido {
  numero: string;
  nombre: string;
  lineas: { nombre: string; opcion: string | null; cantidad: number; totalCent: number }[];
  envios: { envioCent: number }[];
  /** Recargo por pagar al recibir (línea "Pago al recibir") */
  recargoPagoCent?: number;
  totalCent: number;
  paquetes: number;
  /** Contra reembolso: total y lo que cobra el repartidor en cada paquete */
  pagoAlRecibir?: { totalCent: number; porPaquete: number[] } | null;
}

const ORDINAL = ['primer', 'segundo', 'tercer', 'cuarto', 'quinto', 'sexto'];

/** "Pagarás 19,89 € al repartidor…" (y cuánto en cada paquete si son varios). */
export function textoPagoAlRecibir(p: { totalCent: number; porPaquete: number[] }): string {
  const base = `Pagarás ${euros(p.totalCent)} al repartidor`;
  if (p.porPaquete.length <= 1) return `${base} cuando recibas tu pedido.`;
  const partes = p.porPaquete.map((c, i) => `${euros(c)} con el ${ORDINAL[i] ?? `${i + 1}.º`} paquete`);
  return `${base} en total: ${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}.`;
}

export function correoPedidoConfirmado(d: DatosCorreoPedido) {
  const filas = d.lineas
    .map(
      (l) =>
        `<tr><td style="padding:6px 0">${l.cantidad} × ${esc(sinProveedor(l.nombre))}${l.opcion ? ` <span style="color:#5d5b55">(${esc(sinProveedor(l.opcion))})</span>` : ''}</td><td style="text-align:right;white-space:nowrap">${euros(l.totalCent)}</td></tr>`,
    )
    .join('');
  return {
    asunto: `Pedido ${d.numero} confirmado`,
    html: marco(
      `¡Gracias, ${d.nombre}!`,
      `<p>${d.pagoAlRecibir ? 'Hemos recibido tu pedido' : 'Hemos recibido el pago de tu pedido'} <b>${d.numero}</b> y ya lo estamos preparando.</p>
<table style="width:100%;border-collapse:collapse;font-size:15px">${filas}
${d.envios
  .map(
    (e, i) =>
      `<tr><td style="padding:6px 0;color:#5d5b55">${etiquetaEnvio(i, d.envios.length)}</td><td style="text-align:right">${e.envioCent ? euros(e.envioCent) : 'Gratis'}</td></tr>`,
  )
  .join('')}
${d.recargoPagoCent ? `<tr><td style="padding:6px 0;color:#5d5b55">Pago al recibir</td><td style="text-align:right">${euros(d.recargoPagoCent)}</td></tr>` : ''}
<tr><td style="padding:8px 0;font-weight:900;border-top:1px solid #e4e2d9">Total</td><td style="text-align:right;font-weight:900;border-top:1px solid #e4e2d9">${euros(d.totalCent)}</td></tr></table>
${d.pagoAlRecibir ? `<p style="background:#ffd60a;padding:12px 14px;border-radius:8px;font-weight:700">${esc(textoPagoAlRecibir(d.pagoAlRecibir))} Tenlo preparado para cuando llegue.</p>` : ''}
${d.paquetes > 1 ? `<p style="color:#5d5b55">Tu pedido llegará en ${d.paquetes} paquetes, porque sale de almacenes distintos. Te avisaremos de cada uno.</p>` : ''}`,
    ),
  };
}

export function correoPaqueteEnviado(numero: string, seguimiento?: string | null, urlProveedor?: string | null) {
  const url = urlSeguimientoPublica(urlProveedor);
  return {
    asunto: `Tu pedido ${numero} va de camino`,
    html: marco(
      'Tu paquete va de camino',
      `<p>Un paquete de tu pedido <b>${numero}</b> ha salido del almacén.</p>
${seguimiento ? `<p>Número de seguimiento: <b>${esc(seguimiento)}</b></p>` : ''}
${url ? `<p><a href="${esc(url)}" style="display:inline-block;background:#ffd60a;color:#141414;padding:12px 18px;border-radius:8px;font-weight:700;text-decoration:none">Seguir el envío</a></p>` : ''}`,
    ),
  };
}
