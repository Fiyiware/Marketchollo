// "Más vendido": los N productos que más unidades han vendido en los últimos
// 30 días dentro de su categoría, siempre que lleguen a un mínimo de unidades
// (sin mínimo, con 1 venta ya serías "el más vendido" de una categoría vacía).
// Las variantes de un mismo producto (color, talla) suman juntas.

export interface VentaGrupo {
  clave: string; // grupo del producto, o su id
  categoriaId: string;
  unidades: number;
}

export function masVendidos(ventas: VentaGrupo[], minUnidades: number, topPorCategoria: number): Set<string> {
  const porCategoria = new Map<string, VentaGrupo[]>();
  for (const v of ventas) {
    if (v.unidades < Math.max(1, minUnidades)) continue;
    const lista = porCategoria.get(v.categoriaId) ?? [];
    lista.push(v);
    porCategoria.set(v.categoriaId, lista);
  }
  const salida = new Set<string>();
  for (const lista of porCategoria.values()) {
    lista
      .sort((a, b) => b.unidades - a.unidades || a.clave.localeCompare(b.clave))
      .slice(0, Math.max(0, topPorCategoria))
      .forEach((v) => salida.add(v.clave));
  }
  return salida;
}

/** Suma unidades por clave de grupo. */
export function sumarPorGrupo(
  lineas: { cantidad: number; producto: { id: string; grupo: string | null; categoriaId: string } }[],
): VentaGrupo[] {
  const m = new Map<string, VentaGrupo>();
  for (const l of lineas) {
    const clave = claveGrupo(l.producto);
    const v = m.get(clave) ?? { clave, categoriaId: l.producto.categoriaId, unidades: 0 };
    v.unidades += l.cantidad;
    m.set(clave, v);
  }
  return [...m.values()];
}

/** Lo que agrupa las variantes de un producto: su grupo, o su id si no tiene. */
export function claveGrupo(p: { id: string; grupo: string | null }): string {
  return p.grupo ?? p.id;
}
