// Cómo se parte un pedido entre proveedores.
//
// El cliente hace UN pedido y paga UNA vez. Por detrás se convierte en un
// sub-pedido por cada:
//  - proveedor (Dropea, BigBuy), y
//  - dentro de Dropea, proveedor interno (owner): Dropea rechaza con 400 un
//    pedido que los mezcle, y
//  - como mucho 10 productos distintos por sub-pedido (otro límite de Dropea).
// Cada sub-pedido lleva su propio envío, que es lo que nos cobran a nosotros.

export interface LineaRepartible {
  productoId: string;
  proveedorId: string;
  subproveedor: string | null;
  refProveedor: string;
  cantidad: number;
  precioUnidadCent: number;
  costeUnidadCent: number;
  pesoGramos: number;
}

export interface Grupo<L extends LineaRepartible = LineaRepartible> {
  proveedorId: string;
  subproveedor: string | null;
  lineas: L[];
}

export const MAX_LINEAS_POR_SUBPEDIDO: Record<string, number> = { dropea: 10 };

export function repartirPorProveedor<L extends LineaRepartible>(lineas: L[]): Grupo<L>[] {
  const grupos = new Map<string, Grupo<L>>();
  for (const l of lineas) {
    const clave = `${l.proveedorId}::${l.subproveedor ?? ''}`;
    if (!grupos.has(clave)) grupos.set(clave, { proveedorId: l.proveedorId, subproveedor: l.subproveedor, lineas: [] });
    grupos.get(clave)!.lineas.push(l);
  }
  // Trocear los que pasen del máximo de líneas del proveedor
  const salida: Grupo<L>[] = [];
  for (const g of grupos.values()) {
    const max = MAX_LINEAS_POR_SUBPEDIDO[g.proveedorId] ?? Infinity;
    for (let i = 0; i < g.lineas.length; i += max) {
      salida.push({ ...g, lineas: g.lineas.slice(i, i + max) });
    }
  }
  return salida;
}
