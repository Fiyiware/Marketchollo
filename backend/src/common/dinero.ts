// Utilidades de dinero. Todo en céntimos enteros (ver prisma/schema.prisma).

export const IVA_GENERAL = 0.21;

/** Formatea céntimos como "14,90 €" (español de España). */
export function euros(cent: number): string {
  return (cent / 100).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' });
}

/** Céntimos con IVA a partir de céntimos sin IVA, redondeando al céntimo. */
export function conIva(cent: number, iva = IVA_GENERAL): number {
  return Math.round(cent * (1 + iva));
}

/** Céntimos sin IVA a partir de un precio con IVA. */
export function sinIva(cent: number, iva = IVA_GENERAL): number {
  return Math.round(cent / (1 + iva));
}

/** Comisión de Stripe para tarjetas europeas: 1,5 % + 0,25 €. */
export function comisionStripe(totalCent: number): number {
  return Math.round(totalCent * 0.015) + 25;
}
