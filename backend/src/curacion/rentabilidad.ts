// Filtro de rentabilidad: qué productos del proveedor merece la pena publicar.
//
// Un producto de Dropea que nos cuesta 1 € sale a 2,90 € con la regla de
// precio, y el cliente paga además 5,99 € de envío: el envío es el doble que
// el producto, nadie lo compra y el poco beneficio se lo comen Stripe y las
// incidencias. Así que, al sincronizar y al recalcular precios, un producto
// solo se publica si:
//   1. su precio de venta (con IVA) llega al mínimo, y
//   2. el beneficio neto por unidad llega al mínimo en euros, y
//   3. el beneficio neto es al menos un % del precio de venta.
// "Beneficio neto" = PVP − coste con el IVA que no deducimos (el que factura
// de verdad su proveedor: 0 % en el proveedor 38 de Dropea) − Stripe
// (precios.ts, beneficioUnidad). El envío no entra: lo paga el cliente por
// proveedor y nunca puede dejar margen negativo (carrito/calculo.ts).
//
// Los umbrales están en Ajustes (panel) y se pueden fijar con variables de
// entorno (curacion/variables.ts). Ver docs/curacion-catalogo.md.
import { beneficioUnidad } from '../catalogo/precios';
import { euros, sinIva } from '../common/dinero';

export interface ReglasRentabilidad {
  filtroRentabilidad: boolean;
  pvpMinimoCent: number;
  beneficioMinimoCent: number;
  margenNetoMinimoPct: number; // 0.15 = 15 %
  ivaDeducible: boolean;
}

export interface ResultadoRentabilidad {
  publicable: boolean;
  motivo: string | null;
  beneficioCent: number;
  margenNetoPct: number;
}

/** Beneficio neto sobre lo que de verdad nos quedamos del precio (sin IVA si somos autónomos). */
export function margenNeto(pvpCent: number, costeCent: number, ivaDeducible: boolean, ivaProveedorPct?: number | null) {
  const beneficioCent = beneficioUnidad(pvpCent, costeCent, ivaDeducible, ivaProveedorPct);
  const base = ivaDeducible ? sinIva(pvpCent) : pvpCent;
  return { beneficioCent, margenNetoPct: base > 0 ? beneficioCent / base : 0 };
}

export function evaluarRentabilidad(
  p: { pvpCent: number; costeCent: number; publicarSiempre?: boolean; ivaProveedorPct?: number | null },
  r: ReglasRentabilidad,
): ResultadoRentabilidad {
  const { beneficioCent, margenNetoPct } = margenNeto(p.pvpCent, p.costeCent, r.ivaDeducible, p.ivaProveedorPct);
  const base = { beneficioCent, margenNetoPct };
  if (p.publicarSiempre || !r.filtroRentabilidad) return { publicable: true, motivo: null, ...base };
  if (p.pvpCent < r.pvpMinimoCent) {
    return { publicable: false, motivo: `Precio ${euros(p.pvpCent)} por debajo del mínimo de ${euros(r.pvpMinimoCent)}`, ...base };
  }
  if (beneficioCent < r.beneficioMinimoCent) {
    return {
      publicable: false,
      motivo: `Beneficio ${euros(beneficioCent)} por debajo del mínimo de ${euros(r.beneficioMinimoCent)}`,
      ...base,
    };
  }
  if (margenNetoPct < r.margenNetoMinimoPct) {
    return {
      publicable: false,
      motivo: `Margen neto ${pct(margenNetoPct)} por debajo del mínimo de ${pct(r.margenNetoMinimoPct)}`,
      ...base,
    };
  }
  return { publicable: true, motivo: null, ...base };
}

const pct = (x: number) => `${(Math.round(x * 1000) / 10).toLocaleString('es-ES')} %`;
