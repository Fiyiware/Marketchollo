import { leerIncidenciaDropea } from './incidencia-dropea';

describe('webhook issue.* de Dropea', () => {
  it('lee el formato con data {}', () => {
    const i = leerIncidenciaDropea(
      { data: { id: 991, order_id: 'ORD-5', type: 'RETURN', status: 'OPEN', description: 'Llegó roto', items: [{ variant_id: 77 }] } },
      'issue.created',
    );
    expect(i).toEqual({
      refProveedor: '991',
      refPedido: 'ORD-5',
      refVariantes: ['77'],
      tipo: 'RETURN',
      estado: 'OPEN',
      descripcion: 'Llegó roto',
      esDevolucion: true,
    });
  });

  it('lee el formato plano y con order {} anidado', () => {
    const i = leerIncidenciaDropea({ issue_id: 'x1', order: { id: 12 }, reason: 'damaged' }, 'issue.created');
    expect(i).toMatchObject({ refProveedor: 'x1', refPedido: '12', tipo: 'damaged', esDevolucion: false, refVariantes: [] });
  });

  it('issue.resolved sin estado queda como resuelta', () => {
    expect(leerIncidenciaDropea({ data: { id: 5 } }, 'issue.resolved').estado).toBe('resuelta');
  });

  it('un cuerpo vacío no rompe', () => {
    expect(leerIncidenciaDropea(null).tipo).toBe('incidencia');
  });
});
