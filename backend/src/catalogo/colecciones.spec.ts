import { BadRequestException } from '@nestjs/common';
import { coleccionActiva, ColeccionConfig, COLECCIONES, fechaValida, hoyEnMadrid } from './colecciones';
import { ColeccionesService } from './colecciones.service';
import { textosColeccion } from '../seo/plantillas';
import { clasificar, redireccionPrevia } from '../common/web';

const NAVIDAD = COLECCIONES.find((c) => c.id === 'navidad')!;
const SIN_VARIABLES = {} as NodeJS.ProcessEnv;

// Con dos fases: la segunda solo tiene el frío y otro nombre
const DOS_FASES: ColeccionConfig = {
  ...NAVIDAD,
  fases: [
    NAVIDAD.fases[0],
    { hasta: '2027-02-28', nombre: 'Especial invierno', sub: 'Para pasar el frío en casa', secciones: ['frio'] },
  ],
};

describe('hoyEnMadrid', () => {
  it('usa la hora de Madrid, no la UTC', () => {
    // 6/01 23:30 en Madrid (invierno, UTC+1) = 6/01 22:30 UTC
    expect(hoyEnMadrid(new Date('2027-01-06T22:30:00Z'))).toBe('2027-01-06');
    // 7/01 00:00 en Madrid = 6/01 23:00 UTC
    expect(hoyEnMadrid(new Date('2027-01-06T23:00:00Z'))).toBe('2027-01-07');
  });
});

describe('coleccionActiva', () => {
  it('activa el 1/12 y el 5/01, con sus tres secciones en orden', () => {
    const a = coleccionActiva(NAVIDAD, new Date('2026-12-01T10:00:00Z'), SIN_VARIABLES);
    expect(a?.nombre).toBe('Especial Navidad e invierno');
    expect(a?.secciones.map((s) => s.id)).toEqual(['frio', 'regalos', 'decoracion']);
    expect(a?.secciones.map((s) => s.nombre)).toEqual(['Para el frío', 'Regalos', 'Decoración']);
    expect(coleccionActiva(NAVIDAD, new Date('2027-01-05T12:00:00Z'), SIN_VARIABLES)).not.toBeNull();
  });

  it('sigue activa el 6/01 a las 23:30 de Madrid (22:30 UTC)', () => {
    expect(coleccionActiva(NAVIDAD, new Date('2027-01-06T22:30:00Z'), SIN_VARIABLES)).not.toBeNull();
    expect(coleccionActiva(NAVIDAD, new Date('2027-01-06T22:59:59Z'), SIN_VARIABLES)).not.toBeNull();
  });

  it('se apaga el 7/01 a las 00:00 de Madrid', () => {
    expect(coleccionActiva(NAVIDAD, new Date('2027-01-06T23:00:00Z'), SIN_VARIABLES)).toBeNull();
    expect(coleccionActiva(NAVIDAD, new Date('2027-03-01T12:00:00Z'), SIN_VARIABLES)).toBeNull();
  });

  it('COLECCION_NAVIDAD_ACTIVA=false la apaga ya; otro valor se ignora', () => {
    const dic = new Date('2026-12-15T12:00:00Z');
    expect(coleccionActiva(NAVIDAD, dic, { COLECCION_NAVIDAD_ACTIVA: 'false' } as NodeJS.ProcessEnv)).toBeNull();
    expect(coleccionActiva(NAVIDAD, dic, { COLECCION_NAVIDAD_ACTIVA: ' FALSE ' } as NodeJS.ProcessEnv)).toBeNull();
    expect(coleccionActiva(NAVIDAD, dic, { COLECCION_NAVIDAD_ACTIVA: 'no' } as NodeJS.ProcessEnv)).not.toBeNull();
    expect(coleccionActiva(NAVIDAD, dic, { COLECCION_NAVIDAD_ACTIVA: 'true' } as NodeJS.ProcessEnv)).not.toBeNull();
  });

  it('COLECCION_NAVIDAD_HASTA válida alarga o acorta la última fase', () => {
    const el8 = new Date('2027-01-08T12:00:00Z');
    expect(coleccionActiva(NAVIDAD, el8, SIN_VARIABLES)).toBeNull();
    expect(coleccionActiva(NAVIDAD, el8, { COLECCION_NAVIDAD_HASTA: '2027-01-09' } as NodeJS.ProcessEnv)).not.toBeNull();
    const dic = new Date('2026-12-20T12:00:00Z');
    expect(coleccionActiva(NAVIDAD, dic, { COLECCION_NAVIDAD_HASTA: '2026-12-19' } as NodeJS.ProcessEnv)).toBeNull();
  });

  it('COLECCION_NAVIDAD_HASTA mal escrita se ignora', () => {
    const el8 = new Date('2027-01-08T12:00:00Z');
    for (const malo of ['9/01/2027', '2027-02-30', '2027-1-9', 'mañana', '']) {
      expect(coleccionActiva(NAVIDAD, el8, { COLECCION_NAVIDAD_HASTA: malo } as NodeJS.ProcessEnv)).toBeNull();
    }
    const dic = new Date('2026-12-20T12:00:00Z');
    expect(coleccionActiva(NAVIDAD, dic, { COLECCION_NAVIDAD_HASTA: '2026-13-01' } as NodeJS.ProcessEnv)).not.toBeNull();
  });

  it('con dos fases, la segunda solo tiene el frío y otro nombre', () => {
    const navidad = coleccionActiva(DOS_FASES, new Date('2027-01-06T22:30:00Z'), SIN_VARIABLES);
    expect(navidad?.nombre).toBe('Especial Navidad e invierno');
    const enero = coleccionActiva(DOS_FASES, new Date('2027-01-06T23:00:00Z'), SIN_VARIABLES);
    expect(enero?.nombre).toBe('Especial invierno');
    expect(enero?.secciones.map((s) => s.id)).toEqual(['frio']);
    expect(coleccionActiva(DOS_FASES, new Date('2027-02-28T22:59:00Z'), SIN_VARIABLES)?.nombre).toBe('Especial invierno');
    expect(coleccionActiva(DOS_FASES, new Date('2027-02-28T23:00:00Z'), SIN_VARIABLES)).toBeNull();
    // La variable mueve el final de la ÚLTIMA fase
    expect(coleccionActiva(DOS_FASES, new Date('2027-03-02T12:00:00Z'), { COLECCION_NAVIDAD_HASTA: '2027-03-05' } as NodeJS.ProcessEnv)?.nombre).toBe(
      'Especial invierno',
    );
  });

  it('fechaValida', () => {
    expect(fechaValida('2027-01-09')).toBe(true);
    expect(fechaValida('2028-02-29')).toBe(true);
    expect(fechaValida('2027-02-29')).toBe(false);
    expect(fechaValida(undefined)).toBe(false);
  });
});

// ---------- Servicio, con Prisma simulado ----------

function producto(id: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    slug: `producto-${id}`,
    nombre: `Producto ${id}`,
    categoria: { id: 'hogar', nombre: 'Hogar', color: '#fff' },
    subcategoria: null,
    imagenes: [],
    imagenesRotas: [],
    pvpCent: 1490,
    pvrCent: null,
    descuentoPct: 0,
    valoracion: null,
    opiniones: 0,
    masVendido: false,
    activo: true,
    publicable: true,
    retirado: false,
    stock: 5,
    plazoMinDias: 1,
    plazoMaxDias: 3,
    ...extra,
  };
}

/** Prisma simulado: los productos "a la venta" son los que cumplen el where de la tienda. */
function montar(asignados: { productoId: string; seccion: string; orden: number }[], productos: ReturnType<typeof producto>[]) {
  const aLaVenta = (where: { id: { in: string[] } }) =>
    productos.filter((p) => where.id.in.includes(p.id) && p.activo && p.publicable && !p.retirado && p.stock > 0);
  const prisma = {
    coleccionProducto: {
      findMany: jest.fn(async ({ where }: { where: { seccion: string | { in: string[] } } }) =>
        asignados
          .filter((a) => (typeof where.seccion === 'string' ? a.seccion === where.seccion : where.seccion.in.includes(a.seccion)))
          .sort((a, b) => a.orden - b.orden),
      ),
      deleteMany: jest.fn(() => 'borrar'),
      createMany: jest.fn((x: unknown) => x),
    },
    producto: {
      findMany: jest.fn(async ({ where }: { where: { id: { in: string[] } } }) => aLaVenta(where)),
      count: jest.fn(async ({ where }: { where: { id: { in: string[] } } }) => aLaVenta(where).length),
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => productos.find((p) => p.id === where.id) ?? null),
      findFirst: jest.fn(async ({ where }: { where: { grupo: string } }) => productos.find((p) => (p as { grupo?: string }).grupo === where.grupo && (p as { principal?: boolean }).principal) ?? null),
    },
    $transaction: jest.fn(async (ops: unknown[]) => ops),
  };
  const catalogo = { resolverId: jest.fn(async (v: string) => productos.find((p) => p.id === v || p.slug === v)?.id ?? null) };
  const svc = new ColeccionesService(prisma as never, catalogo as never);
  svc.ahora = () => new Date('2026-12-15T12:00:00Z');
  return { svc, prisma };
}

describe('ColeccionesService', () => {
  const orig = { ...process.env };
  beforeEach(() => {
    delete process.env.COLECCION_NAVIDAD_ACTIVA;
    delete process.env.COLECCION_NAVIDAD_HASTA;
  });
  afterAll(() => {
    process.env = orig;
  });

  it('conserva el orden manual y en «Todo» intercala las secciones', async () => {
    const { svc } = montar(
      [
        { productoId: 'c', seccion: 'frio', orden: 0 },
        { productoId: 'a', seccion: 'frio', orden: 1 },
        { productoId: 'b', seccion: 'regalos', orden: 0 },
        { productoId: 'd', seccion: 'regalos', orden: 1 },
      ],
      [producto('a'), producto('b'), producto('c'), producto('d')],
    );
    expect((await svc.productos('navidad', { seccion: 'frio' })).productos.map((p) => p.id)).toEqual(['c', 'a']);
    expect((await svc.productos('navidad')).productos.map((p) => p.id)).toEqual(['c', 'b', 'a', 'd']);
    // "relevancia" en una colección también es el orden manual
    expect((await svc.productos('navidad', { orden: 'relevancia' })).productos.map((p) => p.id)).toEqual(['c', 'b', 'a', 'd']);
  });

  it('un producto retirado, sin stock o no publicable no sale', async () => {
    const { svc } = montar(
      [
        { productoId: 'bueno', seccion: 'frio', orden: 0 },
        { productoId: 'retirado', seccion: 'frio', orden: 1 },
        { productoId: 'agotado', seccion: 'frio', orden: 2 },
        { productoId: 'caro', seccion: 'frio', orden: 3 },
      ],
      [producto('bueno'), producto('retirado', { retirado: true }), producto('agotado', { stock: 0 }), producto('caro', { publicable: false })],
    );
    const r = await svc.productos('navidad', { seccion: 'frio' });
    expect(r.productos.map((p) => p.id)).toEqual(['bueno']);
    expect(r.total).toBe(1);
  });

  it('una sección sin productos a la venta no aparece en la portada', async () => {
    const { svc } = montar(
      [
        { productoId: 'a', seccion: 'frio', orden: 0 },
        { productoId: 'x', seccion: 'decoracion', orden: 0 },
      ],
      [producto('a'), producto('x', { stock: 0 })],
    );
    const t = await svc.temporada('navidad');
    expect(t?.secciones.map((s) => s.id)).toEqual(['frio']);
    expect(t?.nombre).toBe('Especial Navidad e invierno');
    expect(t?.ruta).toBe('/navidad');
  });

  it('sin nada a la venta o fuera de fecha: temporada null y listas vacías', async () => {
    const vacia = montar([], []);
    expect(await vacia.svc.temporada('navidad')).toBeNull();
    const { svc } = montar([{ productoId: 'a', seccion: 'frio', orden: 0 }], [producto('a')]);
    svc.ahora = () => new Date('2027-01-07T08:00:00Z');
    expect(await svc.temporada('navidad')).toBeNull();
    expect(await svc.productos('navidad')).toEqual({ productos: [], total: 0, pagina: 1 });
    expect(await svc.info('navidad')).toEqual({ id: 'navidad', activa: false });
  });

  it('una sección que no está en la fase en curso da lista vacía', async () => {
    const { svc } = montar([{ productoId: 'a', seccion: 'frio', orden: 0 }], [producto('a')]);
    expect((await svc.productos('navidad', { seccion: 'inventada' })).total).toBe(0);
  });

  it('nunca enseña el coste ni el proveedor', async () => {
    const { svc } = montar([{ productoId: 'a', seccion: 'frio', orden: 0 }], [producto('a', { costeCent: 400, proveedorId: 'dropea', refProveedor: '123' })]);
    const r = await svc.productos('navidad');
    const json = JSON.stringify(r);
    expect(json).not.toMatch(/coste|proveedor|dropea|bigbuy/i);
  });

  describe('reemplazar (PUT /api/admin/colecciones/:id/productos)', () => {
    it('resuelve slug o UUID, cambia una variante por la principal y cuenta el puesto por sección', async () => {
      const { svc, prisma } = montar(
        [],
        [
          producto('p1'),
          { ...producto('p2'), grupo: 'dropea-1', principal: true } as never,
          { ...producto('p2-talla-m'), grupo: 'dropea-1', principal: false } as never,
          producto('p3'),
        ],
      );
      const r = await svc.reemplazar('navidad', [
        { slug: 'producto-p1', seccion: 'regalos' },
        { slug: 'p2-talla-m', seccion: 'frio' },
        { slug: 'no-existe-12345678', seccion: 'frio' },
        { slug: 'producto-p3', seccion: 'regalos' },
        // Repetido: vale el primero
        { slug: 'p2', seccion: 'decoracion' },
      ]);
      expect(r).toEqual({ guardados: 3, porSeccion: { regalos: 2, frio: 1 }, noEncontrados: ['no-existe-12345678'] });
      expect(prisma.coleccionProducto.deleteMany).toHaveBeenCalledWith({ where: { coleccion: 'navidad' } });
      expect(prisma.coleccionProducto.createMany).toHaveBeenCalledWith({
        data: [
          { coleccion: 'navidad', productoId: 'p1', seccion: 'regalos', orden: 0 },
          { coleccion: 'navidad', productoId: 'p2', seccion: 'frio', orden: 0 },
          { coleccion: 'navidad', productoId: 'p3', seccion: 'regalos', orden: 1 },
        ],
      });
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    });

    it('respeta el `orden` del JSON si viene', async () => {
      const { svc, prisma } = montar([], [producto('a'), producto('b')]);
      await svc.reemplazar('navidad', [
        { slug: 'a', seccion: 'frio', orden: 2 },
        { slug: 'b', seccion: 'frio', orden: 1 },
      ]);
      expect(prisma.coleccionProducto.createMany).toHaveBeenCalledWith({
        data: [
          { coleccion: 'navidad', productoId: 'b', seccion: 'frio', orden: 0 },
          { coleccion: 'navidad', productoId: 'a', seccion: 'frio', orden: 1 },
        ],
      });
    });

    it('una sección que no existe: error y no se guarda nada', async () => {
      const { svc, prisma } = montar([], [producto('a')]);
      await expect(svc.reemplazar('navidad', [{ slug: 'a', seccion: 'juguetes' }])).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
  });
});

describe('SEO de /navidad', () => {
  const tienda = { plazoDevolucionDias: 14, envioGratisDesdeCent: 4900, tarjeta: true, contraReembolso: true };

  it('clasifica /navidad y la lleva a minúsculas', () => {
    expect(clasificar('/navidad')).toEqual({ tipo: 'coleccion', id: 'navidad' });
    expect(redireccionPrevia('marketchollo.com', '/Navidad', '?seccion=frio')).toBe('/navidad?seccion=frio');
    expect(redireccionPrevia('marketchollo.com', '/navidad/', '')).toBe('/navidad');
  });

  it('título y descripción sin urgencia, sin fechas y con el envío gratis matizado', () => {
    const t = textosColeccion(tienda, 'Especial Navidad e invierno', 'Calefactores, regalos y decoración');
    expect(t.titulo).toBe('Especial Navidad e invierno | Marketchollo');
    expect(t.descripcion.length).toBeLessThanOrEqual(155);
    expect(t.descripcion).not.toMatch(/hoy|horas|últim|antes de|cuenta atrás|\d{1,2}\/\d{1,2}|enero|diciembre/i);
    expect(t.descripcion).not.toMatch(/env[ií]o gratis(?! en pedidos desde 49 € \(según condiciones\))/i);
    expect(t.descripcion).not.toMatch(/dropea|bigbuy|dropshipping/i);
  });
});
