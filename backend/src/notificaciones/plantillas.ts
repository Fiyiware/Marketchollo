// Plantillas de correo. HTML sencillo con estilos en línea (los clientes de
// correo ignoran casi todo lo demás). Colores de la marca: amarillo etiqueta
// #ffd60a sobre tinta #141414.
import { euros, IVA_GENERAL, sinIva } from '../common/dinero';
import { etiquetaEnvio, sinProveedor, urlSeguimientoPublica } from '../common/marca';
import { transportistaDeUrl } from '../common/transportista';
import { urlPublica } from '../common/url-publica';

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/**
 * Datos del vendedor para el pie de los correos. Hoy solo el nombre comercial:
 * la razón social, el NIF y el domicilio se ponen en la variable
 * VENDEDOR_DATOS cuando haya alta fiscal (no se inventan).
 */
export function datosVendedor(): string {
  return process.env.VENDEDOR_DATOS?.trim() || 'Marketchollo';
}

const CONTACTO = 'hola@marketchollo.com';

const boton = (url: string, texto: string, secundario = false) =>
  `<a href="${esc(url)}" style="display:inline-block;background:${secundario ? '#ffffff' : '#ffd60a'};color:#141414;padding:12px 18px;border-radius:8px;font-weight:700;text-decoration:none;${secundario ? 'border:2px solid #141414;' : ''}margin:0 8px 8px 0">${esc(texto)}</a>`;

function marco(titulo: string, cuerpo: string): string {
  return `<!doctype html><html lang="es"><body style="margin:0;background:#f4f3ee;font-family:Arial,Helvetica,sans-serif;color:#141414">
<div style="max-width:560px;margin:0 auto;background:#fff">
<div style="background:#141414;padding:16px 20px;font:900 22px Arial,sans-serif;color:#fff">Market<span style="background:#ffd60a;color:#141414;padding:2px 8px;border-radius:4px">chollo</span></div>
<div style="padding:24px 20px"><h1 style="font-size:22px;margin:0 0 12px">${esc(titulo)}</h1>${cuerpo}</div>
<div style="padding:16px 20px;font-size:12px;color:#5d5b55;border-top:1px solid #e4e2d9">${esc(datosVendedor())} · Envíos solo a la península · ${CONTACTO}</div>
</div></body></html>`;
}

/** "Puedes devolver tu pedido en 14 días…" + contacto. */
function bloqueDevolucion(numero: string, dias: number): string {
  return `<p style="font-size:13px;color:#5d5b55">Puedes devolver tu pedido en ${dias} días desde que lo recibes. Consulta las condiciones en <a href="${esc(urlPublica())}/devoluciones" style="color:#141414">${esc(urlPublica())}/devoluciones</a>. Para cualquier duda, escríbenos a <a href="mailto:${CONTACTO}" style="color:#141414">${CONTACTO}</a> indicando tu número de pedido (${esc(numero)}).</p>`;
}

/** Fecha en España: "11 de diciembre de 2026". */
export function fechaLarga(f: Date): string {
  return f.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Madrid' });
}

/**
 * Desglose del IVA de un total con IVA incluido (hoy todo va al 21 %):
 * base = redondeo(total / 1,21) e IVA = total − base, así base + IVA = total
 * al céntimo. Cuando haya productos con otro tipo se calculará por línea.
 */
export function desgloseIva(totalCent: number): { baseCent: number; ivaCent: number; tipo: number } {
  const baseCent = sinIva(totalCent, IVA_GENERAL);
  return { baseCent, ivaCent: totalCent - baseCent, tipo: IVA_GENERAL };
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
  /** Enlace firmado a /pedido/MC-xxxxxx?t=... */
  urlPedido: string;
  fecha: Date;
  metodoPago: 'tarjeta' | 'contra_reembolso' | string;
  direccion: {
    nombre: string;
    apellidos: string;
    direccion: string;
    codigoPostal: string;
    ciudad: string;
    provincia: string;
    telefono?: string;
  };
  /** Días para devolver (Ajustes.plazoDevolucionDias, 14 por defecto) */
  plazoDevolucionDias?: number;
}

export const TEXTO_METODO_PAGO: Record<string, string> = {
  tarjeta: 'Tarjeta (pago seguro)',
  contra_reembolso: 'Pago al recibir',
};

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
  const iva = desgloseIva(d.totalCent);
  const dir = d.direccion;
  const fila = (izq: string, der: string, estilo = '') =>
    `<tr><td style="padding:4px 0;color:#5d5b55;${estilo}">${izq}</td><td style="text-align:right;${estilo}">${der}</td></tr>`;
  return {
    asunto: `Pedido ${d.numero} confirmado`,
    html: marco(
      `¡Gracias, ${d.nombre}!`,
      `<p>${d.pagoAlRecibir ? 'Hemos recibido tu pedido' : 'Hemos recibido el pago de tu pedido'} <b>${esc(d.numero)}</b> y ya lo estamos preparando.</p>
<p>${boton(d.urlPedido, 'Ver el estado de mi pedido')}</p>
<h2 style="font-size:17px;margin:20px 0 6px">Resumen de tu pedido</h2>
<table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:8px">
${fila('Número de pedido', `<b>${esc(d.numero)}</b>`)}
${fila('Fecha', esc(fechaLarga(d.fecha)))}
${fila('Forma de pago', esc(TEXTO_METODO_PAGO[d.metodoPago] ?? d.metodoPago))}
</table>
<table style="width:100%;border-collapse:collapse;font-size:15px">${filas}
${d.envios
  .map(
    (e, i) =>
      `<tr><td style="padding:6px 0;color:#5d5b55">${etiquetaEnvio(i, d.envios.length)}</td><td style="text-align:right">${e.envioCent ? euros(e.envioCent) : 'Gratis'}</td></tr>`,
  )
  .join('')}
${d.recargoPagoCent ? `<tr><td style="padding:6px 0;color:#5d5b55">Pago al recibir</td><td style="text-align:right">${euros(d.recargoPagoCent)}</td></tr>` : ''}
<tr><td style="padding:8px 0;font-weight:900;border-top:1px solid #e4e2d9">Total</td><td style="text-align:right;font-weight:900;border-top:1px solid #e4e2d9">${euros(d.totalCent)}</td></tr></table>
<p style="font-size:13px;color:#5d5b55;margin:4px 0 0">Base imponible ${euros(iva.baseCent)} · IVA (21 %) ${euros(iva.ivaCent)} · Total ${euros(d.totalCent)}. Precios con IVA incluido.</p>
${d.pagoAlRecibir ? `<p style="background:#ffd60a;padding:12px 14px;border-radius:8px;font-weight:700">${esc(textoPagoAlRecibir(d.pagoAlRecibir))} Tenlo preparado para cuando llegue.</p>` : ''}
${d.paquetes > 1 ? `<p style="color:#5d5b55">Tu pedido llegará en ${d.paquetes} paquetes, porque sale de almacenes distintos. Te avisaremos de cada uno.</p>` : ''}
<h2 style="font-size:17px;margin:20px 0 6px">Dirección de envío</h2>
<p style="margin:0;line-height:1.5">${esc(`${dir.nombre} ${dir.apellidos}`.trim())}<br>${esc(dir.direccion)}<br>${esc(dir.codigoPostal)} ${esc(dir.ciudad)} (${esc(dir.provincia)})</p>
${bloqueDevolucion(d.numero, d.plazoDevolucionDias ?? 14)}
<p style="font-size:12px;color:#5d5b55">Este correo es el resumen de tu pedido y no es una factura.</p>`,
    ),
  };
}

export interface DatosAvisoEnvio {
  numero: string;
  urlPedido: string;
  seguimiento?: string | null;
  /** Enlace tal como lo da el proveedor: aquí se filtra (solo transportistas) */
  urlSeguimiento?: string | null;
  /** "Paquete N de M" cuando el pedido va en varios */
  paquete?: { n: number; de: number } | null;
}

function bloqueSeguimiento(d: DatosAvisoEnvio): string {
  const url = urlSeguimientoPublica(d.urlSeguimiento);
  const transportista = transportistaDeUrl(url);
  return `${transportista ? `<p>Lo lleva <b>${esc(transportista)}</b>.</p>` : ''}
${d.seguimiento ? `<p>Número de seguimiento: <b>${esc(d.seguimiento)}</b></p>` : ''}
<p>${url ? boton(url, 'Seguir el envío') : ''}${boton(d.urlPedido, 'Ver el estado de mi pedido', Boolean(url))}</p>`;
}

const textoPaquete = (d: DatosAvisoEnvio) => (d.paquete && d.paquete.de > 1 ? `El paquete ${d.paquete.n} de ${d.paquete.de}` : 'Tu paquete');

/** Un paquete ha salido (o ya llegó sin que supiéramos que salía). */
export function correoPaqueteEnviado(d: DatosAvisoEnvio) {
  return {
    asunto: `Tu pedido ${d.numero} va de camino`,
    html: marco(
      'Tu paquete va de camino',
      `<p>${textoPaquete(d)} de tu pedido <b>${esc(d.numero)}</b> ha salido del almacén.</p>
${d.seguimiento ? '' : '<p>Te mandaremos el número de seguimiento en cuanto lo tengamos.</p>'}
${bloqueSeguimiento(d)}`,
    ),
  };
}

/** El número de seguimiento llegó después del aviso de "va de camino". */
export function correoSeguimientoDisponible(d: DatosAvisoEnvio) {
  return {
    asunto: `Ya tienes el seguimiento de tu pedido ${d.numero}`,
    html: marco(
      'Ya puedes seguir tu paquete',
      `<p>${textoPaquete(d)} de tu pedido <b>${esc(d.numero)}</b> ya tiene número de seguimiento.</p>
${bloqueSeguimiento(d)}`,
    ),
  };
}

/** Todo el pedido entregado. */
export function correoPedidoEntregado(d: { numero: string; nombre: string; urlPedido: string; plazoDevolucionDias?: number }) {
  return {
    asunto: `Tu pedido ${d.numero} ha sido entregado`,
    html: marco(
      `¡Ya lo tienes, ${d.nombre}!`,
      `<p>Tu pedido <b>${esc(d.numero)}</b> figura como entregado. Esperamos que lo disfrutes.</p>
<p>Si no lo has recibido o algo no está bien, escríbenos y lo miramos.</p>
<p>${boton(d.urlPedido, 'Ver mi pedido')}</p>
${bloqueDevolucion(d.numero, d.plazoDevolucionDias ?? 14)}`,
    ),
  };
}

/** Enlace para poner una contraseña nueva (caduca en `minutos`). */
export function correoRecuperarClave(d: { nombre: string; url: string; minutos: number }) {
  return {
    asunto: 'Cambia tu contraseña de Marketchollo',
    html: marco(
      `Hola, ${d.nombre}`,
      `<p>Nos han pedido cambiar la contraseña de tu cuenta. Si has sido tú, pulsa el botón y elige una nueva:</p>
<p>${boton(d.url, 'Elegir contraseña nueva')}</p>
<p style="font-size:13px;color:#5d5b55">El enlace vale durante ${d.minutos} minutos y solo una vez. Si no lo has pedido tú, ignora este correo: tu contraseña no cambia.</p>`,
    ),
  };
}
