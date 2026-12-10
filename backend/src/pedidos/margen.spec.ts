import { beneficioPedido } from './margen';

describe('beneficioPedido', () => {
  const batidora = { costeProductosCent: 509, costeEnvioEstimadoCent: 486, costeRealCent: null, estado: 'confirmado' };

  it('batidora a 8,90 € + 3,99 € de envío, sin ser autónomo', () => {
    // ingresos 12,89; costes (5,09 + 4,86) × 1,21 = 12,04; Stripe 0,44 → +0,41 €
    const r = beneficioPedido(1289, [batidora], false);
    expect(r).toEqual({ ingresosCent: 1289, costesCent: 1204, stripeCent: 44, beneficioCent: 41 });
  });

  it('siendo autónomo el IVA no es coste pero tampoco ingreso', () => {
    const r = beneficioPedido(1289, [batidora], true);
    expect(r.ingresosCent).toBe(1065);
    expect(r.costesCent).toBe(995);
  });

  it('usa el coste real del proveedor cuando lo hay y no cuenta lo cancelado', () => {
    const r = beneficioPedido(
      2000,
      [
        { ...batidora, costeRealCent: 900 },
        { ...batidora, estado: 'cancelado' },
      ],
      true,
    );
    expect(r.costesCent).toBe(900);
  });
});
