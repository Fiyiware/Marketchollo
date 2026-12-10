// Tablas de coste de envío de cada proveedor (lo que NOS cobran a nosotros).
//
// Ninguno de los dos da una cotización previa que sirva en el checkout:
// Dropea no tiene endpoint de cotización (el coste real llega después, en
// `expenses_breakdown`), y BigBuy sí lo tiene pero con límite de 1 petición
// por segundo. Así que para el carrito usamos estas tablas, y el coste real
// se guarda en el sub-pedido cuando el proveedor lo informa.

/**
 * Dropea con TIPSA 24, península (tarifa de Dropea, dic 2026). Céntimos sin
 * IVA, por paquete, según el peso FACTURABLE (el mayor entre el real y el
 * volumétrico, ver `pesoFacturable`). Más 5 % de recargo de combustible
 * (temporal) y 1 € de preparación por pedido.
 */
export const TARIFA_DROPEA = {
  preparacionCent: 100,
  tramos: [
    { hastaGramos: 1000, cent: 368 },
    { hastaGramos: 2000, cent: 394 },
    { hastaGramos: 3000, cent: 420 },
    { hastaGramos: 5000, cent: 473 },
    { hastaGramos: 10000, cent: 620 },
  ],
  // Por encima de 10 kg no tenemos tarifa publicada: se estima a la alta
  masDelUltimoCentPorKg: 60,
  recargoCombustible: 0.05,
};

export function costeEnvioDropea(pesoGramos: number): number {
  const t = TARIFA_DROPEA;
  const tramo = t.tramos.find((x) => pesoGramos <= x.hastaGramos);
  const ultimo = t.tramos[t.tramos.length - 1];
  const base = tramo
    ? tramo.cent
    : ultimo.cent + Math.ceil((pesoGramos - ultimo.hastaGramos) / 1000) * t.masDelUltimoCentPorKg;
  return Math.round(base * (1 + t.recargoCombustible)) + t.preparacionCent;
}

/** Peso volumétrico en gramos: largo × ancho × alto (cm) / 6000 → kg. */
export function pesoVolumetricoGramos(cm: { largo: number; ancho: number; alto: number }): number {
  return Math.ceil((cm.largo * cm.ancho * cm.alto) / 6);
}

/** Peso facturable: el mayor entre el real y el volumétrico. */
export function pesoFacturable(realGramos: number | undefined, cm?: { largo: number; ancho: number; alto: number } | null): number | undefined {
  const vol = cm ? pesoVolumetricoGramos(cm) : 0;
  const real = realGramos ?? 0;
  const max = Math.max(real, vol);
  return max > 0 ? max : undefined;
}

/**
 * BigBuy, península. 3,75–7,62 € según peso y transportista; 7,09 € para una
 * unidad a Madrid. Hasta tener la API (pack Ecommerce) usamos una escala
 * prudente. Con API, `POST /rest/shipping/orders` da el coste exacto.
 */
export function costeEnvioBigBuy(pesoGramos: number): number {
  if (pesoGramos <= 1000) return 709;
  if (pesoGramos <= 5000) return 762;
  return 762 + Math.ceil((pesoGramos - 5000) / 1000) * 50;
}

export function pesoTotal(lineas: { pesoGramos: number; cantidad: number }[]): number {
  return lineas.reduce((s, l) => s + l.pesoGramos * l.cantidad, 0);
}
