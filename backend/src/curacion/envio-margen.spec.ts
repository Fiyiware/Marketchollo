import { calcularPvp } from '../catalogo/precios';
import { motivosEnvioMargen, ProductoParaRevisarEnvio } from './envio-margen';

const regla = { margenPct: 0.35, margenMinCent: 150, terminacionCent: 90 };
const ahora = new Date('2026-12-11T12:00:00Z');
const base = (extra: Partial<ProductoParaRevisarEnvio> = {}): ProductoParaRevisarEnvio => ({
  proveedorId: 'dropea',
  costeCent: 1000,
  pvpCent: calcularPvp(1000, regla),
  pesoGramos: 400,
  pesoSinDato: false,
  ivaProveedorPct: null,
  vistoEn: ahora,
  ...extra,
});
const motivos = (p: ProductoParaRevisarEnvio) => motivosEnvioMargen(p, { regla, ivaDeducible: false, ahora });

describe('para revisar por envío y margen (nunca oculta nada)', () => {
  it('un producto sano no sale', () => {
    expect(motivos(base())).toEqual([]);
  });

  it('sin peso ni medidas', () => {
    expect(motivos(base({ pesoSinDato: true }))[0]).toContain('Sin peso');
  });

  it('más de 10 kg', () => {
    expect(motivos(base({ pesoGramos: 166667 })).join(' ')).toContain('el envío no tiene tarifa fija');
  });

  it('precio desactualizado frente a su coste', () => {
    expect(motivos(base({ pvpCent: 990 })).join(' ')).toContain('Precio desactualizado');
  });

  it('coste sin comprobar desde hace días', () => {
    expect(motivos(base({ vistoEn: new Date('2026-12-01T12:00:00Z') })).join(' ')).toContain('10 días');
  });

  it('pierde dinero por unidad (altavoz 9,90 € con coste 12,20 €)', () => {
    expect(motivos(base({ pvpCent: 990, costeCent: 1220 })).join(' ')).toContain('Pierde dinero');
  });

  it('el proveedor 38 (IVA 0 %) no sale como que pierde cuando no pierde', () => {
    // 10,90 € con coste 9,50 €: al 21 % pierde; al 0 % gana
    const p = base({ pvpCent: 1090, costeCent: 950 });
    expect(motivos(p).join(' ')).toContain('Pierde dinero');
    expect(motivos({ ...p, ivaProveedorPct: 0 }).join(' ')).not.toContain('Pierde dinero');
  });
});
