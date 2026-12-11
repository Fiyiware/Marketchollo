// (Se llama *-spec.ts para quedar fuera del build y no ejecutarse como test.)
// Base de datos en memoria para los tests de pedidos (solo lo que usan
// PedidosService.avisarPaquete / avisarEntregado / publico /
// actualizarDesdeProveedor). No es Prisma: imita sus llamadas justas.
/* eslint-disable @typescript-eslint/no-explicit-any */

type Fila = Record<string, any>;

function casa(fila: Fila, where: Fila): boolean {
  return Object.entries(where).every(([k, v]) => {
    if (v && typeof v === 'object' && !(v instanceof Date) && 'not' in v) return fila[k] !== v.not && !(v.not === null && fila[k] == null);
    if (v && typeof v === 'object' && !(v instanceof Date) && 'in' in v) return v.in.includes(fila[k]);
    if (v === null) return fila[k] == null;
    return fila[k] === v;
  });
}

export function bdFalsa(datos: { pedidos: Fila[]; subpedidos: Fila[] }) {
  const { pedidos, subpedidos } = datos;
  const subsDe = (pedidoId: string, conLineas = false) =>
    subpedidos.filter((s) => s.pedidoId === pedidoId).map((s) => ({ ...s, ...(conLineas ? { lineas: s.lineas ?? [] } : {}) }));
  const pedidoCon = (p: Fila | undefined, include?: Fila) => {
    if (!p) return null;
    if (!include?.subpedidos) return { ...p };
    return { ...p, subpedidos: subsDe(p.id, Boolean(include.subpedidos.include?.lineas)) };
  };
  return {
    pedido: {
      findUnique: async ({ where, include }: Fila) => pedidoCon(pedidos.find((p) => casa(p, where)), include),
      findUniqueOrThrow: async ({ where, include }: Fila) => {
        const p = pedidoCon(pedidos.find((x) => casa(x, where)), include);
        if (!p) throw new Error('no existe');
        return p;
      },
      update: async ({ where, data }: Fila) => {
        const p = pedidos.find((x) => casa(x, where))!;
        Object.assign(p, data);
        return { ...p };
      },
      updateMany: async ({ where, data }: Fila) => {
        const filas = pedidos.filter((p) => casa(p, where));
        filas.forEach((p) => Object.assign(p, data));
        return { count: filas.length };
      },
    },
    subPedido: {
      findUnique: async ({ where }: Fila) => {
        const s = subpedidos.find((x) => casa(x, where));
        if (!s) return null;
        const p = pedidos.find((x) => x.id === s.pedidoId)!;
        return { ...s, pedido: { ...p, subpedidos: subsDe(p.id) } };
      },
      findMany: async ({ where }: Fila = {}) => subpedidos.filter((s) => casa(s, where ?? {})).map((s) => ({ ...s })),
      update: async ({ where, data }: Fila) => {
        const s = subpedidos.find((x) => casa(x, where))!;
        Object.assign(s, data);
        return { ...s };
      },
      updateMany: async ({ where, data }: Fila) => {
        const filas = subpedidos.filter((s) => casa(s, where));
        filas.forEach((s) => Object.assign(s, data));
        return { count: filas.length };
      },
    },
  };
}
