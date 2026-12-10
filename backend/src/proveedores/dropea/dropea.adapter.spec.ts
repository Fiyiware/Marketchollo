import { DropeaAdapter, estadoDropeaUnificado, lista, urlsImagen } from './dropea.adapter';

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

  it('saca la lista de productos venga como venga la respuesta', () => {
    expect(lista([1, 2])).toEqual([1, 2]);
    expect(lista({ data: [1] })).toEqual([1]);
    expect(lista({ products: [1] })).toEqual([1]);
    expect(lista({ data: { items: [1, 2] }, meta: {} })).toEqual([1, 2]);
    expect(lista({ data: { data: [3] } })).toEqual([3]);
    expect(lista({ message: 'x' })).toEqual([]);
  });

  it('un producto sin variantes es su propia variante, y con stock 0 también entra', () => {
    const [p] = adaptador.normalizar({
      id: 5,
      name: 'Base de maquillaje',
      category: 'Belleza',
      price: '3.20',
      stock: 0,
      sku: 'BM-1',
    } as never);
    expect(p).toMatchObject({ refProveedor: '5', nombre: 'Base de maquillaje', costeCent: 320, stock: 0 });
  });

  it('acepta otros nombres de campo habituales', () => {
    const [p] = adaptador.normalizar({
      id: 9,
      title: 'Lámpara',
      owner_id: 3,
      product_variants: [{ id: 91, cost_price: 4.5, quantity: 7, barcode: '123' }],
    } as never);
    expect(p).toMatchObject({ refProveedor: '91', subproveedor: '3', costeCent: 450, stock: 7, ean: '123' });
  });

  it('formato real: data.items y media como objeto {images, videos}', () => {
    const respuesta = {
      data: {
        items: [
          {
            id: 4321,
            name: 'Base de maquillaje',
            category: { id: 8, name: 'Belleza' },
            owner_user_id: 55,
            media: { images: [{ url: 'https://cdn.dropea.com/a.jpg' }, 'https://cdn.dropea.com/b.jpg'], videos: [] },
            variants: [{ variant_id: 9001, price: 3.2, stock: 0, media: { images: [], videos: [] } }],
          },
        ],
        pagination: { total: 4159, page: 1, limit: 100 },
      },
    };
    const productos = lista<Record<string, unknown>>(respuesta);
    expect(productos).toHaveLength(1);
    const [p] = adaptador.normalizar(productos[0] as never);
    expect(p).toMatchObject({
      refProveedor: '9001',
      subproveedor: '55',
      grupo: 'dropea-4321',
      nombre: 'Base de maquillaje',
      categoriaId: 'belleza',
      costeCent: 320,
      stock: 0,
    });
    expect(p.imagenes).toEqual(['https://cdn.dropea.com/a.jpg', 'https://cdn.dropea.com/b.jpg']);
  });

  it('saca URLs de imagen de cualquier forma sin romperse', () => {
    expect(urlsImagen(undefined)).toEqual([]);
    expect(urlsImagen('x.jpg')).toEqual(['x.jpg']);
    expect(urlsImagen({ images: ['a', { src: 'b' }], videos: ['v'] })).toEqual(['a', 'b']);
    expect(urlsImagen({ url: 'c' })).toEqual(['c']);
    expect(urlsImagen(42)).toEqual([]);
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
