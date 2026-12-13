/** Céntimos a "14,90 €". */
export function euros(cent: number): string {
  return (cent / 100).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' });
}

/**
 * Coletilla del pedido mínimo para pagar al recibir: " (pedidos desde 24,90 €)".
 * Vacía si no hay mínimo. Para no prometer «Paga al recibir» donde no se puede.
 */
export function minimoPagoAlRecibir(minCent: number | undefined): string {
  return minCent && minCent > 0 ? ` (pedidos desde ${euros(minCent)})` : '';
}

/** Fecha corta en español: "vie, 12 dic". */
export function fechaCorta(d: Date): string {
  return d.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** Días laborables sumados a hoy (los proveedores no envían en fin de semana). */
export function enDiasLaborables(dias: number, desde = new Date()): Date {
  const d = new Date(desde);
  let quedan = dias;
  while (quedan > 0) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0 && d.getDay() !== 6) quedan--;
  }
  return d;
}
