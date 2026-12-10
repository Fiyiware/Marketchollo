import { DropeaAdapter, estadoDropeaUnificado } from './dropea.adapter';

describe('DropeaAdapter', () => {
  const adaptador = new DropeaAdapter();

  it('sin clave funciona en modo ejemplo', async () => {
    delete process.env.DROPEA_API_KEY;
    expect(adaptador.modo).toBe('ejemplo');
    const paginas = [];
    for await (const p of adaptador.catalogo()) paginas.push(p);
    expect(paginas.flat().length).toBeGreaterThan(20);
    expect(paginas.flat().every((p) => p.costeCent > 0)).toBe(true);
  });

  it('normaliza un producto con variantes', () => {
    const [a, b] = adaptador.normalizar({
      id: 77,
      name: 'Batidora portátil',
      category: { name: 'Hogar > Cocina' },
      owner_user_id: 12,
      variants: [
        { variant_id: 1001, name: 'Blanco', price: '5,09', recommended_sale_price: 24.9, stock: 30, weight: 0.6 },
        { variant_id: 1002, name: 'Rosa', price: 5.09, stock: 0 },
      ],
    });
    expect(a).toMatchObject({
      refProveedor: '1001',
      subproveedor: '12',
      grupo: 'dropea-77',
      opcion: 'Blanco',
      categoriaId: 'hogar',
      costeCent: 509,
      pvrCent: 2490,
      pesoGramos: 600,
    });
    expect(b.stock).toBe(0);
  });

  it('traduce los estados de Dropea', () => {
    expect(estadoDropeaUnificado('PENDING')).toBe('enviado_a_proveedor');
    expect(estadoDropeaUnificado('CONFIRMED')).toBe('confirmado');
    expect(estadoDropeaUnificado('SHIPPING', 'OUT_FOR_DELIVERY')).toBe('en_transito');
    expect(estadoDropeaUnificado('FINISH', 'DELIVERED')).toBe('entregado');
    expect(estadoDropeaUnificado('FINISH', 'REFUSED')).toBe('cancelado');
  });

  it('calcula el envío con la tabla de TIPSA', () => {
    // 600 g → 3,68 × 1,05 = 3,86 + 1 € de preparación
    expect(adaptador.costeEnvio([{ refProveedor: 'x', cantidad: 1, precioUnidadCent: 890, pesoGramos: 600 }])).toBe(486);
  });
});
