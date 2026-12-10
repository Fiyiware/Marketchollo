import { calcularPvp } from '../catalogo/precios';
import { evaluarRentabilidad, ReglasRentabilidad } from './rentabilidad';

// Umbrales propuestos (docs/curacion-catalogo.md)
const reglas: ReglasRentabilidad = {
  filtroRentabilidad: true,
  pvpMinimoCent: 990,
  beneficioMinimoCent: 200,
  margenNetoMinimoPct: 0.15,
  ivaDeducible: false,
};
const regla = { margenPct: 0.35, margenMinCent: 150, terminacionCent: 90 };

describe('filtro de rentabilidad', () => {
  it('el producto de Dropea de 1 € no se publica: saldría a 2,90 € con 5,99 € de envío', () => {
    const pvpCent = calcularPvp(100, regla);
    expect(pvpCent).toBe(290);
    const r = evaluarRentabilidad({ pvpCent, costeCent: 100 }, reglas);
    expect(r.publicable).toBe(false);
    expect(r.motivo).toMatch(/Precio 2,90\s€.*9,90\s€/);
    // 2,90 − 1,21 (coste con IVA) − 0,29 (Stripe)
    expect(r.beneficioCent).toBe(140);
  });

  it('un producto de 10 € de coste sí: 16,90 € y 4,30 € de beneficio neto (25 %)', () => {
    const pvpCent = calcularPvp(1000, regla);
    expect(pvpCent).toBe(1690);
    const r = evaluarRentabilidad({ pvpCent, costeCent: 1000 }, reglas);
    expect(r).toMatchObject({ publicable: true, motivo: null, beneficioCent: 430 });
    expect(r.margenNetoPct).toBeCloseTo(0.254, 3);
  });

  it('con el margen general (35 %), todo lo que llega a 9,90 € pasa también los mínimos de beneficio', () => {
    for (let coste = 100; coste <= 20000; coste += 7) {
      const pvpCent = calcularPvp(coste, regla);
      const r = evaluarRentabilidad({ pvpCent, costeCent: coste }, reglas);
      if (pvpCent >= 990) expect(r.publicable).toBe(true);
      else expect(r.publicable).toBe(false);
    }
  });

  it('con un margen bajo (10 %), corta por beneficio en euros', () => {
    const pvpCent = calcularPvp(1000, { ...regla, margenPct: 0.1 });
    expect(pvpCent).toBe(1390);
    const r = evaluarRentabilidad({ pvpCent, costeCent: 1000 }, reglas);
    expect(r.publicable).toBe(false);
    expect(r.motivo).toMatch(/^Beneficio 1,34\s€/);
  });

  it('corta por margen neto en % aunque el beneficio en euros sea alto', () => {
    const r = evaluarRentabilidad({ pvpCent: 5000, costeCent: 3500 }, reglas);
    expect(r.beneficioCent).toBe(665);
    expect(r.publicable).toBe(false);
    expect(r.motivo).toMatch(/^Margen neto 13,3 %/);
    expect(evaluarRentabilidad({ pvpCent: 5000, costeCent: 3400 }, reglas).publicable).toBe(true);
  });

  it('el IVA no deducible cuenta como coste; siendo autónomo, el margen se mide sin IVA', () => {
    const no = evaluarRentabilidad({ pvpCent: 1690, costeCent: 1000 }, reglas);
    const si = evaluarRentabilidad({ pvpCent: 1690, costeCent: 1000 }, { ...reglas, ivaDeducible: true });
    expect(no.beneficioCent).toBe(430);
    expect(si.beneficioCent).toBe(347); // 13,97 sin IVA − 10,00 − 0,50
    expect(si.margenNetoPct).toBeCloseTo(347 / 1397, 5);
  });

  it('se puede apagar el filtro, o publicar un producto concreto a mano', () => {
    expect(evaluarRentabilidad({ pvpCent: 290, costeCent: 100 }, { ...reglas, filtroRentabilidad: false }).publicable).toBe(true);
    expect(evaluarRentabilidad({ pvpCent: 290, costeCent: 100, publicarSiempre: true }, reglas).publicable).toBe(true);
  });
});
