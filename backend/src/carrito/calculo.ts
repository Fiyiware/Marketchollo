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
// El cliente paga siempre el envío: nunca menos de lo que nos cuesta, y el
// envío gratis solo se da si el margen de los productos lo cubre.
// pedidos.service vuelve a comprobarlo antes de crear el pedido.
import { etiquetaEnvio, sinProveedor } from '../common/marca';
import { beneficioPedido } from '../pedidos/margen';
import { Grupo, repartirPorProveedor } from '../pedidos/reparto';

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

export interface ContextoCarrito {
  envios: Map<string, EnvioProveedor>;
  ivaDeducible: boolean;
  /** Lo que NOS cuesta enviar un paquete (tabla del adaptador), sin IVA. */
  costeEnvioPaquete: (proveedorId: string, lineas: { pesoGramos: number; cantidad: number; precioUnidadCent: number; refProveedor: string }[]) => number;
}

/**
 * Céntimos que hay que sumar al envío para que el beneficio de esta parte no
 * sea negativo (0 si ya no lo es).
 */
export function ajusteParaMargen(
  ventaCent: number,
  paquetes: { costeProductosCent: number; costeEnvioEstimadoCent: number }[],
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
    });
  }

  const paquetes = repartirPorProveedor(lineas).map((g: Grupo<LineaCalculada>) => ({
    ...g,
    costeProductosCent: g.lineas.reduce((s, l) => s + l.costeUnidadCent * l.cantidad, 0),
    costeEnvioEstimadoCent: ctx.costeEnvioPaquete(g.proveedorId, g.lineas),
  }));

  // Envío al cliente: uno por PAQUETE. En Dropea un pedido es un proveedor
  // (owner) + un tipo de fulfillment: productos de proveedores distintos no
  // se pueden juntar (MIXED_SUPPLIERS) y cada paquete nos cuesta su envío.
  // Así que cada paquete tiene su envío y su mínimo para el envío gratis.
  const envios = paquetes.map((paquete, indice) => {
    const proveedorId = paquete.proveedorId;
    const regla = ctx.envios.get(proveedorId) ?? { nombre: proveedorId, envioCent: 599, envioGratisDesdeCent: 2900 };
    const subtotalCent = paquete.lineas.reduce((s, l) => s + l.totalCent, 0);
    const suyos = [paquete];
    // El envío lo paga siempre el cliente: nunca se le cobra menos de lo que
    // nos cuesta a nosotros (con el IVA que no podemos deducir y la comisión
    // de Stripe sobre ese importe).
    const minimoCliente = Math.ceil((paquete.costeEnvioEstimadoCent * (ctx.ivaDeducible ? 1 : 1.21)) / 0.985);
    const tarifa = Math.max(regla.envioCent, minimoCliente);
    // Envío gratis solo si el paquete llega a su mínimo Y el margen de sus
    // productos cubre el envío (el beneficio no queda negativo).
    const llegaAlMinimo = subtotalCent >= regla.envioGratisDesdeCent;
    const gratis = llegaAlMinimo && ajusteParaMargen(subtotalCent, suyos, ctx.ivaDeducible) === 0;
    if (llegaAlMinimo && !gratis) {
      avisos.push('El envío de parte de tu pedido no es gratis porque esos productos ya van muy ajustados de precio.');
    }
    const base = gratis ? 0 : tarifa;
    const ajusteMargenCent = ajusteParaMargen(subtotalCent + base, suyos, ctx.ivaDeducible);
    return {
      paquete: indice,
      proveedorId,
      nombre: regla.nombre,
      subtotalCent,
      envioCent: base + ajusteMargenCent,
      ajusteMargenCent,
      faltaParaEnvioGratisCent: llegaAlMinimo ? 0 : regla.envioGratisDesdeCent - subtotalCent,
      envioGratisDesdeCent: regla.envioGratisDesdeCent,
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
