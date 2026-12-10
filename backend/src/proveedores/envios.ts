// Tablas de coste de envío de cada proveedor (lo que NOS cobran a nosotros).
//
// Ninguno de los dos da una cotización previa que sirva en el checkout:
// Dropea no tiene endpoint de cotización (el coste real llega después, en
// `expenses_breakdown`), y BigBuy sí lo tiene pero con límite de 1 petición
// por segundo. Así que para el carrito usamos estas tablas, y el coste real
// se guarda en el sub-pedido cuando el proveedor lo informa.

/** Dropea con TIPSA, península (dic 2026). Céntimos sin IVA. */
export const TARIFA_DROPEA = {
  preparacionCent: 100, // 1 € por pedido
  tramos: [
    { hastaGramos: 1000, cent: 368 },
    { hastaGramos: 2000, cent: 394 },
    { hastaGramos: 3000, cent: 420 },
  ],
  // Por encima de 3 kg no tenemos tarifa publicada: se estima a la alta
  masDe3kgCentPorKg: 60,
  recargoCombustible: 0.05,
};

export function costeEnvioDropea(pesoGramos: number): number {
  const t = TARIFA_DROPEA;
  const tramo = t.tramos.find((x) => pesoGramos <= x.hastaGramos);
  const ultimo = t.tramos[t.tramos.length - 1];
  const base = tramo
    ? tramo.cent
    : ultimo.cent + Math.ceil((pesoGramos - ultimo.hastaGramos) / 1000) * t.masDe3kgCentPorKg;
  return Math.round(base * (1 + t.recargoCombustible)) + t.preparacionCent;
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
