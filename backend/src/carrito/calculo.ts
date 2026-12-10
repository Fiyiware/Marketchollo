// El resumen del carrito: precios de verdad (los de la base de datos, nunca
// los que mande la app), envío al cliente y cuántos paquetes van a llegar.
//
// Al cliente se le cobra UN envío por pedido (o ninguno si pasa del mínimo
// para envío gratis), aunque por detrás lleguen varios paquetes. Lo que nos
// cuesta a nosotros cada paquete se mira en pedidos/margen.ts.
import { repartirPorProveedor } from '../pedidos/reparto';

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

export interface LineaPedida {
  productoId: string;
  cantidad: number;
}

export interface ReglaEnvio {
  envioCent: number;
  envioGratisDesdeCent: number;
}

export function calcularCarrito(
  pedidas: LineaPedida[],
  productos: Map<string, ProductoParaCarrito>,
  regla: ReglaEnvio,
) {
  const avisos: string[] = [];
  // Juntar líneas repetidas del mismo producto
  const cantidades = new Map<string, number>();
  for (const l of pedidas) {
    cantidades.set(l.productoId, (cantidades.get(l.productoId) ?? 0) + Math.max(0, Math.floor(l.cantidad)));
  }

  const lineas = [];
  for (const [productoId, pedida] of cantidades) {
    const p = productos.get(productoId);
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
      // Para el reparto (no se devuelve al cliente: ver `publico`)
      proveedorId: p.proveedorId,
      subproveedor: p.subproveedor,
      refProveedor: p.refProveedor,
      costeUnidadCent: p.costeCent,
      pesoGramos: p.pesoGramos,
    });
  }

  const subtotalCent = lineas.reduce((s, l) => s + l.totalCent, 0);
  const envioCent = subtotalCent === 0 || subtotalCent >= regla.envioGratisDesdeCent ? 0 : regla.envioCent;
  const paquetes = repartirPorProveedor(lineas);

  return {
    lineas,
    subtotalCent,
    envioCent,
    totalCent: subtotalCent + envioCent,
    faltaParaEnvioGratisCent: subtotalCent > 0 ? Math.max(0, regla.envioGratisDesdeCent - subtotalCent) : 0,
    envioGratisDesdeCent: regla.envioGratisDesdeCent,
    paquetes,
    plazo: lineas.length
      ? { min: Math.max(...lineas.map((l) => l.plazo.min)), max: Math.max(...lineas.map((l) => l.plazo.max)) }
      : null,
    avisos,
  };
}

export type ResumenCarrito = ReturnType<typeof calcularCarrito>;

/** Lo que ve el cliente: sin proveedor, sin coste. */
export function carritoPublico(r: ResumenCarrito) {
  return {
    lineas: r.lineas.map((l) => ({
      productoId: l.productoId,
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
    totalCent: r.totalCent,
    faltaParaEnvioGratisCent: r.faltaParaEnvioGratisCent,
    envioGratisDesdeCent: r.envioGratisDesdeCent,
    paquetes: r.paquetes.length,
    plazo: r.plazo,
    avisos: r.avisos,
  };
}
