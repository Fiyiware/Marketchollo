import { claveDeAccion, DropeaAdapter, estadoDropeaUnificado, pedidoDeRespuesta, lista, nombreOpcion, urlsImagen, mapaCategorias } from './dropea.adapter';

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

  it('nombre de la opción: atributos, o el nombre sin el del producto delante', () => {
    expect(nombreOpcion({ attributes: [{ name: 'Color', value: 'Rojo' }, { name: 'Talla', value: 'M' }] }, 'Camiseta')).toBe('Rojo · M');
    expect(nombreOpcion({ options: { color: 'Azul' } }, 'Camiseta')).toBe('Azul');
    expect(nombreOpcion({ name: 'Cabezal Baño Bidet - Blanco' }, 'Cabezal Baño Bidet')).toBe('Blanco');
    expect(nombreOpcion({ name: 'Cabezal Baño Bidet' }, 'Cabezal Baño Bidet')).toBeUndefined();
    expect(nombreOpcion({ name: 'XL' }, 'Camiseta')).toBe('XL');
  });

  it('la primera variante con stock va delante (es la que sale en los listados) y cada una lleva su variant_id', () => {
    const vs = adaptador.normalizar({
      id: 9,
      name: 'Camiseta',
      variants: [
        { variant_id: 1, name: 'Camiseta - S', price: 4, stock: 0, image_url: 'https://cdn.dropea.com/s.jpg' },
        { variant_id: 2, name: 'Camiseta - M', price: 4, stock: 3, image_url: 'https://cdn.dropea.com/m.jpg' },
      ],
      images: ['https://cdn.dropea.com/general.jpg'],
    });
    expect(vs.map((v) => [v.refProveedor, v.opcion])).toEqual([['2', 'M'], ['1', 'S']]);
    expect(vs[0].imagenes).toEqual(['https://cdn.dropea.com/m.jpg', 'https://cdn.dropea.com/general.jpg']);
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

describe('DropeaAdapter: crear pedido', () => {
  const antes = { ...process.env };
  afterEach(() => {
    process.env = { ...antes };
    jest.restoreAllMocks();
  });

  it('manda el pedido prepagado con Idempotency-Key y sus precios, y luego confirma', async () => {
    Object.assign(process.env, { DROPEA_API_KEY: 'tok', DROPEA_STORE_ID: '20694', DROPEA_API_URL: 'http://dropea.test' });
    const llamadas: { url: string; init: RequestInit }[] = [];
    jest.spyOn(global, 'fetch').mockImplementation(async (url, init) => {
      llamadas.push({ url: String(url), init: init! });
      // Forma real de Dropea: el pedido viene dentro de `data`.
      return new Response(JSON.stringify({ data: { id: 777, status: 'PENDING' } }), { status: 200 });
    });
    const a = new DropeaAdapter();
    const r = await a.crearPedido({
      referenciaInterna: 'MC-000010-abc',
      claveIdempotencia: '5b1f0c1e-0000-4000-8000-000000000001',
      direccion: { nombre: 'Ana', apellidos: 'Pérez', email: 'a@b.es', telefono: '600000000', direccion: 'Mayor 1', ciudad: 'Madrid', provincia: 'Madrid', codigoPostal: '28001', pais: 'ES' },
      lineas: [{ refProveedor: '12', cantidad: 2, precioUnidadCent: 990, pesoGramos: 300 }],
    });
    await a.confirmarPedido(r.refProveedor);
    const cuerpo = JSON.parse(String(llamadas[0].init.body));
    expect(llamadas[0].url).toBe('http://dropea.test/dropshipper/orders');
    expect((llamadas[0].init.headers as Record<string, string>)['Idempotency-Key']).toBe('5b1f0c1e-0000-4000-8000-000000000001');
    expect(cuerpo.payment_method).toBe('STRIPE');
    expect(cuerpo.customer_details.phone).toBe('600000000');
    const total = cuerpo.line_items.reduce((s: number, l: { unit_price: number; quantity: number }) => s + Math.round(l.unit_price * 100) * l.quantity, 0);
    expect(total).toBe(1980);
    expect(llamadas[1].url).toBe('http://dropea.test/dropshipper/orders/777/confirm');
    expect(llamadas[1].init.method).toBe('POST');
    // /confirm también exige Idempotency-Key, distinta de la de crear y fija por pedido.
    const claveConfirm = (llamadas[1].init.headers as Record<string, string>)['Idempotency-Key'];
    expect(claveConfirm).toBe(claveDeAccion('confirm', '777'));
    expect(claveConfirm).not.toBe('5b1f0c1e-0000-4000-8000-000000000001');
  });

  it('un sub-pedido antiguo contra reembolso no se manda (ni como prepagado)', async () => {
    Object.assign(process.env, { DROPEA_API_KEY: 'tok', DROPEA_STORE_ID: '20694', DROPEA_API_URL: 'http://dropea.test' });
    const fetch = jest.spyOn(global, 'fetch');
    const a = new DropeaAdapter();
    await expect(
      a.crearPedido({
        referenciaInterna: 'MC-000009-x',
        claveIdempotencia: 'k',
        direccion: { nombre: 'A', apellidos: 'B', email: 'a@b.es', telefono: '600000000', direccion: 'd', ciudad: 'c', provincia: 'p', codigoPostal: '28001', pais: 'ES' },
        lineas: [{ refProveedor: '12', cantidad: 1, precioUnidadCent: 990, pesoGramos: 300 }],
        cobroReembolsoCent: 1589,
      }),
    ).rejects.toThrow('contra reembolso');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('sin id en la respuesta, falla en vez de guardar "undefined"; y no confirma sin referencia', async () => {
    Object.assign(process.env, { DROPEA_API_KEY: 'tok', DROPEA_STORE_ID: '20694', DROPEA_API_URL: 'http://dropea.test' });
    const urls: string[] = [];
    jest.spyOn(global, 'fetch').mockImplementation(async (url) => {
      urls.push(String(url));
      return new Response(JSON.stringify({ data: { status: 'PENDING' } }), { status: 200 });
    });
    const a = new DropeaAdapter();
    await expect(
      a.crearPedido({
        referenciaInterna: 'x',
        claveIdempotencia: 'k',
        direccion: { nombre: 'A', apellidos: 'B', email: 'a@b.es', telefono: '600000000', direccion: 'd', ciudad: 'c', provincia: 'p', codigoPostal: '28001', pais: 'ES' },
        lineas: [{ refProveedor: '12', cantidad: 1, precioUnidadCent: 990, pesoGramos: 300 }],
      }),
    ).rejects.toThrow('no trae id');
    await expect(a.confirmarPedido('undefined')).rejects.toThrow('sin referencia');
    expect(urls.some((u) => u.includes('undefined'))).toBe(false);
  });

  it('lee el pedido envuelto o sin envolver', () => {
    expect(pedidoDeRespuesta({ data: { id: 5, status: 'PENDING' } }, 't').id).toBe(5);
    expect(pedidoDeRespuesta({ data: { order: { id: 6 } } }, 't').id).toBe(6);
    expect(pedidoDeRespuesta({ id: 7 }, 't').id).toBe(7);
    expect(() => pedidoDeRespuesta({ data: {} }, 't')).toThrow();
    expect(claveDeAccion('confirm', '1')).toBe(claveDeAccion('confirm', '1'));
    expect(claveDeAccion('confirm', '1')).not.toBe(claveDeAccion('cancel', '1'));
    expect(claveDeAccion('confirm', '1')).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('con tarjeta sigue siendo prepagado', async () => {
    Object.assign(process.env, { DROPEA_API_KEY: 'tok', DROPEA_STORE_ID: '20694', DROPEA_API_URL: 'http://dropea.test' });
    let cuerpo: { payment_method?: string } = {};
    jest.spyOn(global, 'fetch').mockImplementation(async (_u, init) => {
      cuerpo = JSON.parse(String(init!.body));
      return new Response(JSON.stringify({ id: 1 }), { status: 200 });
    });
    await new DropeaAdapter().crearPedido({
      referenciaInterna: 'x',
      claveIdempotencia: 'k',
      direccion: { nombre: 'A', apellidos: 'B', email: 'a@b.es', telefono: '600000000', direccion: 'd', ciudad: 'c', provincia: 'p', codigoPostal: '28001', pais: 'ES' },
      lineas: [{ refProveedor: '12', cantidad: 1, precioUnidadCent: 990, pesoGramos: 300 }],
    });
    expect(cuerpo.payment_method).toBe('STRIPE');
  });
});

describe('categoría de Dropea (category_id)', () => {
  const adaptador = new DropeaAdapter();
  const base = { variants: [{ variant_id: 1, price: 5, stock: 3 }] };

  it('traduce category_id con la tabla y clasifica por nombre', () => {
    const [p] = adaptador.normalizar({ id: 1, name: 'Artículo multiuso', category_id: 40, ...base } as never);
    expect(p).toMatchObject({ categoriaId: 'coche', categoriaProveedor: 'Coche y moto', categoriaDudosa: false });
    const [q] = adaptador.normalizar({ id: 2, name: 'Air Fryer Saludable 4L', category_id: 33, ...base } as never);
    expect(q).toMatchObject({ categoriaId: 'hogar', subcategoriaId: 'hogar-electro', categoriaProveedor: 'Belleza', categoriaDudosa: true });
  });

  it('lee la lista de categorías de Dropea (plana o con hijas)', () => {
    const m = mapaCategorias({ data: [{ id: 27, name: 'Hogar y cocina', children: [{ id: 49, name: 'utensilios de cocina' }] }] });
    expect(m.get('27')).toBe('Hogar y cocina');
    expect(m.get('49')).toBe('utensilios de cocina');
  });
});
