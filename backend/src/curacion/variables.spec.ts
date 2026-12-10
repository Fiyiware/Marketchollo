import type { Ajustes } from '@prisma/client';
import { aplicarVariables } from './variables';

const base = {
  id: 1,
  filtroRentabilidad: true,
  pvpMinimoCent: 990,
  margenNetoMinimoPct: 0.15,
  revisarDiasSinVenta: 60,
} as unknown as Ajustes;

describe('umbrales por variable de entorno', () => {
  it('sin variables manda lo del panel', () => {
    const r = aplicarVariables(base, {});
    expect(r.ajustes).toEqual(base);
    expect(r.fijadosPorVariable).toEqual([]);
  });

  it('las variables mandan sobre el panel', () => {
    const r = aplicarVariables(base, {
      PVP_MINIMO_CENT: '1290',
      MARGEN_NETO_MINIMO_PCT: '0,2',
      FILTRO_RENTABILIDAD: 'no',
      REVISAR_DIAS_SIN_VENTA: '90',
    });
    expect(r.ajustes).toMatchObject({ pvpMinimoCent: 1290, margenNetoMinimoPct: 0.2, filtroRentabilidad: false, revisarDiasSinVenta: 90 });
    expect(r.fijadosPorVariable.sort()).toEqual(['filtroRentabilidad', 'margenNetoMinimoPct', 'pvpMinimoCent', 'revisarDiasSinVenta']);
  });

  it('una variable mal escrita se ignora en vez de romper la tienda', () => {
    const r = aplicarVariables(base, { PVP_MINIMO_CENT: 'diez euros', FILTRO_RENTABILIDAD: 'quizá', BENEFICIO_MINIMO_CENT: '-5' });
    expect(r.ajustes.pvpMinimoCent).toBe(990);
    expect(r.ajustes.filtroRentabilidad).toBe(true);
    expect(r.fijadosPorVariable).toEqual([]);
  });
});
