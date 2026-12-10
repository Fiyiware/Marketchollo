import { costeEnvioDropea, pesoFacturable, pesoVolumetricoGramos } from './envios';
import { aCentimetros, pesoDeVariante } from './dropea/dropea.adapter';

const conCombustible = (cent: number) => Math.round(cent * 1.05) + 100;

describe('envío de Dropea (TIPSA 24)', () => {
  it('tarifa por tramos de peso, con 5 % de combustible y 1 € de preparación', () => {
    expect(costeEnvioDropea(800)).toBe(conCombustible(368));
    expect(costeEnvioDropea(1500)).toBe(conCombustible(394));
    expect(costeEnvioDropea(2500)).toBe(conCombustible(420));
    expect(costeEnvioDropea(4000)).toBe(conCombustible(473));
    expect(costeEnvioDropea(9000)).toBe(conCombustible(620));
    expect(costeEnvioDropea(11000)).toBeGreaterThan(conCombustible(620));
  });

  it('peso facturable = el mayor entre el real y el volumétrico (L×A×Al/6000)', () => {
    expect(pesoVolumetricoGramos({ largo: 30, ancho: 20, alto: 20 })).toBe(2000);
    expect(pesoFacturable(500, { largo: 30, ancho: 20, alto: 20 })).toBe(2000);
    expect(pesoFacturable(3000, { largo: 10, ancho: 10, alto: 10 })).toBe(3000);
    expect(pesoFacturable(undefined, null)).toBeUndefined();
  });

  it('lee las medidas vengan como vengan', () => {
    expect(aCentimetros({ length: 30, width: 20, height: 10 })).toEqual({ largo: 30, ancho: 20, alto: 10 });
    expect(aCentimetros('30 x 20 x 10 cm')).toEqual({ largo: 30, ancho: 20, alto: 10 });
    expect(aCentimetros({ length: 300, width: 200, height: 100, unit: 'mm' })).toEqual({ largo: 30, ancho: 20, alto: 10 });
    expect(aCentimetros(null)).toBeNull();
  });

  it('usa estimated_weight cuando weight es 0, y el volumétrico si pesa más', () => {
    expect(pesoDeVariante({ weight: 0, estimated_weight: 1.2 }, {})).toBe(1200);
    expect(pesoDeVariante({ weight: 0.3, dimensions: { length: 40, width: 30, height: 20 } }, {})).toBe(4000);
    expect(pesoDeVariante({ weight: 0 }, { estimated_weight: 800 })).toBe(800);
    expect(pesoDeVariante({}, {})).toBeUndefined();
  });
});
