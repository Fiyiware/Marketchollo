// IVA con el que factura el PRODUCTO cada proveedor interno (owner) de Dropea.
//
// No es siempre el 21 %: en los pedidos reales (`tax_rate_supplier` de
// `expenses_breakdown`, informe de envíos del 11/12/2026) el proveedor 38
// factura con 0 % y el 541 y el 36 con 21 %. Mientras Luiggi no sea autónomo
// ese IVA es coste: contarlo de más hace parecer que perdemos dinero donde no.
//
// Orden: lo que diga el propio producto (si la API lo trae) → la tabla de
// aquí (o la variable DROPEA_IVA_PROVEEDORES, "38:0,541:21") → null (= 21 %).

/** Proveedores internos de Dropea con un IVA distinto del 21 % (en tanto por uno). */
export const IVA_PROVEEDORES_DROPEA: Record<string, number> = { '38': 0 };

/** "38:0,541:21" → { '38': 0, '541': 0.21 }. Se ignora lo que no se entienda. */
export function leerIvaProveedores(valor: string | undefined): Record<string, number> {
  const tabla: Record<string, number> = {};
  for (const trozo of (valor ?? '').split(',')) {
    const [owner, iva] = trozo.split(':').map((x) => x?.trim());
    const n = aTantoPorUno(iva);
    if (owner && n !== undefined) tabla[owner] = n;
  }
  return tabla;
}

/** 21 → 0.21; 0.21 → 0.21; "21%" → 0.21. Fuera de 0–30 %, undefined. */
export function aTantoPorUno(v: unknown): number | undefined {
  if (v === undefined || v === null || v === '') return undefined;
  const n = Number(String(v).replace('%', '').replace(',', '.').trim());
  if (!Number.isFinite(n) || n < 0) return undefined;
  const r = n > 1 ? n / 100 : n;
  return r <= 0.3 ? Math.round(r * 10000) / 10000 : undefined;
}

/**
 * IVA del producto: el que traiga el producto, o el de su owner, o null
 * (= 21 %, el general).
 */
export function ivaDelProveedor(
  owner: string | undefined,
  delProducto: unknown,
  tabla: Record<string, number> = { ...IVA_PROVEEDORES_DROPEA, ...leerIvaProveedores(process.env.DROPEA_IVA_PROVEEDORES) },
): number | null {
  const propio = aTantoPorUno(delProducto);
  if (propio !== undefined) return propio;
  if (owner !== undefined && tabla[owner] !== undefined) return tabla[owner];
  return null;
}
