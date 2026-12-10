// Lee el cuerpo de un webhook issue.* de Dropea. VERIFICAR con un aviso real:
// la guía no da el formato del cuerpo, así que se buscan los nombres más
// probables, igual que con los pedidos.

export interface IncidenciaLeida {
  refProveedor: string | null; // id de la incidencia
  refPedido: string | null; // id del pedido en Dropea
  refVariantes: string[]; // variant_id afectados, si los trae
  tipo: string;
  estado: string | null;
  descripcion: string | null;
  esDevolucion: boolean;
}

type Obj = Record<string, unknown>;
const obj = (x: unknown): Obj => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Obj) : {});
const texto = (...xs: unknown[]): string | null => {
  for (const x of xs) if ((typeof x === 'string' && x.trim()) || typeof x === 'number') return String(x).trim();
  return null;
};

export const ES_DEVOLUCION = /devol|return|refund|reembols|desist|withdraw/i;

export function leerIncidenciaDropea(cuerpo: unknown, tema?: string): IncidenciaLeida {
  const raiz = obj(cuerpo);
  const d = Object.keys(obj(raiz.data)).length ? obj(raiz.data) : Object.keys(obj(raiz.issue)).length ? obj(raiz.issue) : raiz;
  const pedido = obj(d.order);
  const tipo = texto(d.type, d.issue_type, d.reason, d.category, d.subject) ?? 'incidencia';
  const descripcion = texto(d.description, d.message, d.comment, d.notes);
  const lineas = [d.items, d.lines, d.products, d.variants, pedido.items].find(Array.isArray) as unknown[] | undefined;
  const refVariantes = new Set<string>();
  for (const x of [d.variant_id, d.product_variant_id]) if (texto(x)) refVariantes.add(texto(x)!);
  for (const l of lineas ?? []) {
    const o = obj(l);
    const v = texto(o.variant_id, obj(o.variant).id, o.product_variant_id, o.sku);
    if (v) refVariantes.add(v);
  }
  return {
    refProveedor: texto(d.id, d.issue_id, raiz.issue_id),
    refPedido: texto(d.order_id, pedido.id, raiz.order_id),
    refVariantes: [...refVariantes],
    tipo: tipo.slice(0, 80),
    estado: texto(d.status, d.state) ?? (tema === 'issue.resolved' ? 'resuelta' : null),
    descripcion: descripcion?.slice(0, 1000) ?? null,
    esDevolucion: ES_DEVOLUCION.test(`${tipo} ${descripcion ?? ''}`),
  };
}
