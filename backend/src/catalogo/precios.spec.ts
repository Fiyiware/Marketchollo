import { beneficioUnidad, calcularPvp, descuentoFrente, precioAntes, precioMinimoAnterior, TACHADO_ACTIVO, precioDeProducto, precioParaVender, pvpMinimoRentable, redondearPrecio, resumenBajadaIva } from './precios';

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

describe('precioAntes (Directiva Omnibus)', () => {
  it('el tachado está apagado: nunca devuelve precio anterior', () => {
    expect(TACHADO_ACTIVO).toBe(false);
    // Ni con el PVR del calefactor (39,00 € frente a 9,90 €)
    expect(precioAntes(990, 3900)).toBeNull();
    expect(precioAntes(1490, 2490)).toBeNull();
    expect(precioAntes(1490, null)).toBeNull();
  });

  it('preparado: si se activa, solo tacha un precio anterior mayor que el actual', () => {
    expect(precioAntes(1490, 1990, true)).toBe(1990);
    expect(precioAntes(1490, 1490, true)).toBeNull();
    expect(precioAntes(1490, 990, true)).toBeNull();
    expect(precioAntes(1490, null, true)).toBeNull();
  });

  it('descuentoFrente: 0 sin precio anterior', () => {
    expect(descuentoFrente(990, null)).toBe(0);
    expect(descuentoFrente(1490, 1990)).toBe(25);
  });
});

describe('precioMinimoAnterior (historial de 30 días, sin activar)', () => {
  const d = (s: string) => new Date(`${s}T12:00:00Z`);
  const rebaja = d('2026-12-20');

  it('el más bajo de los tramos vigentes en los 30 días antes de la rebaja', () => {
    const historial = [
      { pvpCent: 1290, desde: d('2026-10-01'), hasta: d('2026-11-25') },
      { pvpCent: 1490, desde: d('2026-11-25'), hasta: d('2026-12-20') },
      { pvpCent: 990, desde: d('2026-12-20'), hasta: null }, // la rebaja
    ];
    // 1290 estuvo vigente hasta el 25/11, dentro de la ventana (desde el 20/11)
    expect(precioMinimoAnterior(historial, rebaja)).toBe(1290);
  });

  it('no cuenta tramos que acabaron antes de la ventana ni la propia rebaja', () => {
    const historial = [
      { pvpCent: 790, desde: d('2026-09-01'), hasta: d('2026-11-01') },
      { pvpCent: 1490, desde: d('2026-11-01'), hasta: d('2026-12-20') },
      { pvpCent: 990, desde: d('2026-12-20'), hasta: null },
    ];
    expect(precioMinimoAnterior(historial, rebaja)).toBe(1490);
  });

  it('sin historial: null (no se tacha)', () => {
    expect(precioMinimoAnterior([], rebaja)).toBeNull();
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
  it('guarda el PVR del proveedor (interno) pero nunca calcula descuento frente a él', () => {
    // auriculares: coste 4,15 → 6,90 €; PVR 24,99 → antes daba -72 %, ahora 0
    expect(precioDeProducto(415, 2499, regla)).toEqual({ pvpCent: 690, descuentoPct: 0, pvrCent: 2499 });
    expect(precioDeProducto(415, null, regla)).toEqual({ pvpCent: 690, descuentoPct: 0, pvrCent: null });
  });
});

describe('proveedor con IVA 0 % (el 38 de Dropea): precio más bajo sin romper los mínimos', () => {
  const regla = { margenPct: 0.35, margenMinCent: 150, terminacionCent: 90 };
  const minimos = { pvpMinimoCent: 990, beneficioMinimoCent: 200, margenNetoMinimoPct: 0.15 };
  const iva0 = { ivaProveedorPct: 0, ivaDeducible: false, minimos };
  const cumple = (pvp: number, coste: number) => {
    const b = beneficioUnidad(pvp, coste, false, 0);
    return pvp >= 990 && b >= 200 && b / pvp >= 0.15;
  };

  it('baja el precio: coste 10 € → 13,90 € en vez de 16,90 €', () => {
    expect(precioParaVender(1000, regla)).toBe(1690);
    expect(precioParaVender(1000, regla, iva0)).toBe(1390);
    expect(cumple(1390, 1000)).toBe(true);
  });

  it('nunca por debajo de 9,90 €', () => {
    // Coste 5,50 €: con el 0 % saldría a 7,90 €; con el 21 % a 9,90 €
    expect(precioParaVender(550, regla)).toBe(990);
    expect(precioParaVender(550, regla, iva0)).toBe(990);
  });

  it('nunca por encima del precio de siempre', () => {
    for (const coste of [300, 500, 700, 900, 1500, 3000, 8000]) {
      expect(precioParaVender(coste, regla, iva0)).toBeLessThanOrEqual(precioParaVender(coste, regla));
    }
  });

  it('si el precio rebajado no cumpliera beneficio ≥ 2 € y margen ≥ 15 %, se sube lo justo', () => {
    // Margen muy bajo del producto (10 %): sin el suelo quedaría por debajo del 15 %
    const flojo = { ...regla, margenPct: 0.1, margenMinCent: 0 };
    for (const coste of [700, 1000, 2000, 5000]) {
      const pvp = precioParaVender(coste, flojo, iva0);
      if (pvp < precioParaVender(coste, flojo)) expect(cumple(pvp, coste)).toBe(true);
    }
    // Coste 10 € al 0 %: hace falta 12,44 € para 2 € de beneficio → 12,90 €
    expect(pvpMinimoRentable(1000, 0, minimos, 90)).toBe(1290);
    expect(cumple(1290, 1000)).toBe(true);
    expect(cumple(1190, 1000)).toBe(false);
  });

  it('con IVA del 21 %, sin dato o siendo autónomo: el precio de siempre', () => {
    expect(precioParaVender(1000, regla, { ...iva0, ivaProveedorPct: 0.21 })).toBe(1690);
    expect(precioParaVender(1000, regla, { ...iva0, ivaProveedorPct: null })).toBe(1690);
    expect(precioParaVender(1000, regla, { ...iva0, ivaDeducible: true })).toBe(1690);
  });

  it('precioDeProducto guarda el precio rebajado', () => {
    expect(precioDeProducto(1000, null, regla, iva0).pvpCent).toBe(1390);
  });
});

describe('resumenBajadaIva', () => {
  const regla = { margenPct: 0.35, margenMinCent: 150, terminacionCent: 90 };
  const minimos = { pvpMinimoCent: 990, beneficioMinimoCent: 200, margenNetoMinimoPct: 0.15 };
  it('cuenta los que bajan y la bajada media', () => {
    const r = resumenBajadaIva(
      [
        { costeCent: 1000, ivaProveedorPct: 0, regla }, // 16,90 → 13,90
        { costeCent: 2000, ivaProveedorPct: 0, regla }, // 32,90 → 27,90
        { costeCent: 400, ivaProveedorPct: 0, regla }, // 6,90 → 6,90 (no baja)
      ],
      false,
      minimos,
    );
    expect(r).toMatchObject({ productos: 3, bajan: 2, bajadaMediaCent: 400 });
    expect(resumenBajadaIva([{ costeCent: 1000, ivaProveedorPct: 0, regla }], true, minimos).bajan).toBe(0);
  });
});

describe('precio mínimo propio (productos incorporados a mano)', () => {
  const minimos = { pvpMinimoCent: 990, beneficioMinimoCent: 200, margenNetoMinimoPct: 0.15 };
  const iva0 = { ivaProveedorPct: 0, ivaDeducible: false, minimos };
  const iva21 = { ivaProveedorPct: 0.21, ivaDeducible: false, minimos };

  it('leggins térmicos: 5,20 € de coste con IVA 0 % → 9,90 € con suelo; 8,90 € sin él', () => {
    expect(precioDeProducto(520, 2999, regla, iva0, 990).pvpCent).toBe(990);
    expect(precioDeProducto(520, 2999, regla, iva0).pvpCent).toBe(890);
    expect(precioDeProducto(520, 2999, regla, iva0, null).pvpCent).toBe(890);
  });

  it('bata-manta: 4,15 € de coste con IVA 21 % → 9,90 €', () => {
    expect(precioDeProducto(415, 3499, regla, iva21, 990).pvpCent).toBe(990);
  });

  it('es un suelo: si la fórmula da más, manda la fórmula', () => {
    expect(precioDeProducto(1000, null, regla, undefined, 990).pvpCent).toBe(1690);
  });

  it('sin tachado: el PVR se guarda tal cual y el descuento queda a 0', () => {
    expect(precioDeProducto(520, 2999, regla, iva0, 990)).toEqual({ pvpCent: 990, descuentoPct: 0, pvrCent: 2999 });
    expect(precioDeProducto(520, 2999, regla, iva0)).toMatchObject({ descuentoPct: 0, pvrCent: 2999 });
  });
});
