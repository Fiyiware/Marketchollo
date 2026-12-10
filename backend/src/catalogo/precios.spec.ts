import { beneficioUnidad, calcularPvp, precioAntes, precioDeProducto, redondearPrecio } from './precios';

const regla = { margenPct: 0.35, margenMinCent: 150, terminacionCent: 90 };

describe('redondearPrecio', () => {
  it('sube a la siguiente terminación', () => {
    expect(redondearPrecio(1412, 90)).toBe(1490);
    expect(redondearPrecio(1490, 90)).toBe(1490);
    expect(redondearPrecio(1495, 90)).toBe(1590);
    expect(redondearPrecio(1412, 99)).toBe(1499);
  });
});

describe('calcularPvp', () => {
  it('batidora de Dropea (5,09 € sin IVA)', () => {
    // 5,09 × 1,21 = 6,16 → × 1,35 = 8,32 → 8,90 €
    expect(calcularPvp(509, regla)).toBe(890);
  });

  it('respeta el beneficio mínimo en lo muy barato', () => {
    // 1,00 × 1,21 = 1,21; con 35 % serían 1,64, pero el mínimo es 1,21 + 1,50
    expect(calcularPvp(100, regla)).toBe(290);
  });

  it('nunca vende por debajo del coste con IVA', () => {
    for (const coste of [1, 99, 415, 2498, 9999]) {
      expect(calcularPvp(coste, regla)).toBeGreaterThan(Math.round(coste * 1.21));
    }
  });
});

describe('precioAntes', () => {
  it('solo enseña tachado si el PVR es mayor', () => {
    expect(precioAntes(1490, 2490)).toBe(2490);
    expect(precioAntes(1490, 1490)).toBeNull();
    expect(precioAntes(1490, null)).toBeNull();
  });
});

describe('beneficioUnidad', () => {
  it('IPL de Dropea a 49,90 € siendo autónomo da unos 15 € antes de envío', () => {
    // 49,90/1,21 = 41,24 − 24,98 − Stripe 1,00 ≈ 15,26
    expect(beneficioUnidad(4990, 2498, true)).toBe(1526);
  });

  it('sin ser autónomo el IVA del proveedor es coste', () => {
    expect(beneficioUnidad(4990, 2498, false)).toBeLessThan(beneficioUnidad(4990, 2498, true) + 1000);
    expect(beneficioUnidad(4990, 2498, false)).toBe(4990 - 3023 - 100);
  });
});

describe('precioDeProducto', () => {
  it('calcula el descuento frente al PVR', () => {
    // auriculares: coste 4,15 → 6,90 €; PVR 24,99 → -72 %
    expect(precioDeProducto(415, 2499, regla)).toEqual({ pvpCent: 690, descuentoPct: 72 });
    expect(precioDeProducto(415, null, regla)).toEqual({ pvpCent: 690, descuentoPct: 0 });
  });
});
