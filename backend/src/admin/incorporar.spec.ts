import { BadRequestException } from '@nestjs/common';
import { opcionesVisibles } from '../catalogo/catalogo.service';
import { SincronizacionService } from '../sincronizacion/sincronizacion.service';
import { IncorporarService } from './incorporar';

// Ajustes de la tienda (los de producción por defecto)
const AJUSTES = {
  margenPct: 0.35,
  margenMinCent: 150,
  terminacionCent: 90,
  ivaDeducible: false,
  filtroRentabilidad: true,
  pvpMinimoCent: 990,
  beneficioMinimoCent: 200,
  margenNetoMinimoPct: 0.15,
};

type Fila = Record<string, any>;

/** Una base de datos en memoria con lo justo de Prisma para estos servicios. */
function baseEnMemoria(filas: Fila[]) {
  const cumple = (f: Fila, where: Fila = {}) =>
    Object.entries(where).every(([k, v]) => {
      if (v && typeof v === 'object' && 'in' in v) return (v.in as unknown[]).includes(f[k]);
      return f[k] === v;
    });
  const prisma = {
    producto: {
      findMany: jest.fn(async (q: { where?: Fila } = {}) => filas.filter((f) => cumple(f, q.where)).map((f) => ({ ...f }))),
      findUnique: jest.fn(async ({ where }: { where: Fila }) => {
        const k = where.proveedorId_refProveedor;
        const f = k ? filas.find((x) => x.proveedorId === k.proveedorId && x.refProveedor === k.refProveedor) : filas.find((x) => x.id === where.id);
        return f ? { ...f } : null;
      }),
      update: jest.fn(async ({ where, data }: { where: Fila; data: Fila }) => Object.assign(filas.find((f) => f.id === where.id)!, data)),
      updateMany: jest.fn(async ({ where, data }: { where: Fila; data: Fila }) => {
        const tocadas = filas.filter((f) => cumple(f, where));
        tocadas.forEach((f) => Object.assign(f, data));
        return { count: tocadas.length };
      }),
      groupBy: jest.fn(async ({ where }: { where: Fila }) => {
        const grupos = [...new Set(filas.filter((f) => cumple(f, where)).map((f) => f.grupo))];
        return grupos.map((grupo) => ({ grupo, _count: { _all: filas.filter((f) => f.grupo === grupo).length } }));
      }),
      create: jest.fn(async ({ data }: { data: Fila }) => filas.push({ ...data })),
    },
    proveedor: { findMany: jest.fn(async () => [{ id: 'dropea', margenPct: null }]) },
    imagen: { findMany: jest.fn(async () => []) },
  };
  return prisma;
}

function variante(id: string, grupo: string, extra: Fila = {}): Fila {
  return {
    id,
    grupo,
    principal: false,
    proveedorId: 'dropea',
    refProveedor: id,
    nombre: 'Leggins térmicos',
    opcion: null,
    costeCent: 520,
    pvrCent: 2999,
    pvpCent: 890,
    descuentoPct: 70,
    margenPct: null,
    publicarSiempre: false,
    ivaProveedorPct: 0,
    pvpMinimoCent: null,
    publicable: false,
    motivoNoPublicable: 'Precio 8,90 € por debajo del mínimo de 9,90 €',
    categoriaId: 'salud',
    subcategoriaId: null,
    categoriaManualId: null,
    subcategoriaManualId: null,
    imagenesRotas: [],
    ...extra,
  };
}

function montar(filas: Fila[]) {
  const prisma = baseEnMemoria(filas);
  const ajustes = { leer: jest.fn(async () => AJUSTES) };
  const sincronizacion = new SincronizacionService(prisma as never, { todos: () => [] } as never, ajustes as never, { registrar: jest.fn() } as never);
  const colecciones = { anadir: jest.fn(async () => 1) };
  const svc = new IncorporarService(prisma as never, ajustes as never, sincronizacion, colecciones as never);
  return { svc, prisma, colecciones, sincronizacion };
}

describe('PUT /api/admin/productos/incorporar', () => {
  it('fija el suelo en TODAS las variantes del grupo y no toca otros grupos', async () => {
    const filas = [
      variante('l1', 'dropea-13638', { principal: true }),
      variante('l2', 'dropea-13638'),
      variante('otro', 'dropea-1'),
    ];
    const { svc } = montar(filas);
    const r = await svc.incorporar({ grupos: ['dropea-13638', 'dropea-999'], pvpMinimoCent: 990 });

    expect(filas.filter((f) => f.grupo === 'dropea-13638').map((f) => [f.pvpMinimoCent, f.pvpCent, f.publicable, f.pvrCent, f.descuentoPct])).toEqual([
      // El PVR del proveedor se queda guardado (uso interno), pero sin descuento
      [990, 990, true, 2999, 0],
      [990, 990, true, 2999, 0],
    ]);
    // El de otro grupo, como estaba
    expect(filas[2]).toMatchObject({ pvpMinimoCent: null, pvpCent: 890, publicable: false, pvrCent: 2999 });
    expect(r.noEncontrados).toEqual(['dropea-999']);
    expect(r.grupos).toEqual([
      {
        grupo: 'dropea-13638',
        nombre: 'Leggins térmicos',
        variantes: 2,
        publicable: true,
        pvpCent: 990,
        beneficioCent: 430,
        margenNetoPct: 0.434,
        motivoNoPublicable: null,
        enColeccion: false,
      },
    ]);
  });

  it('solo recalcula los grupos incorporados', async () => {
    const { svc, prisma } = montar([variante('l1', 'dropea-13638', { principal: true }), variante('otro', 'dropea-1')]);
    await svc.incorporar({ grupos: ['dropea-13638'], pvpMinimoCent: 990 });
    expect(prisma.producto.update).toHaveBeenCalledTimes(1);
    expect(prisma.producto.update.mock.calls[0][0].where).toEqual({ id: 'l1' });
  });

  it('si con el suelo no llega a los mínimos, sigue sin publicarse (no se salta el filtro)', async () => {
    const filas = [variante('l1', 'dropea-13638', { principal: true })];
    const { svc } = montar(filas);
    const r = await svc.incorporar({ grupos: ['dropea-13638'], pvpMinimoCent: 890 });
    expect(r.grupos[0]).toMatchObject({ publicable: false, pvpCent: 890 });
    expect(r.grupos[0].motivoNoPublicable).toMatch(/9,90/);
  });

  it('fija la categoría manual y la añade a la colección', async () => {
    const filas = [variante('l1', 'dropea-44151', { principal: true }), variante('l2', 'dropea-44151')];
    const { svc, colecciones } = montar(filas);
    const r = await svc.incorporar({
      grupos: ['dropea-44151'],
      pvpMinimoCent: 990,
      categoriaManualId: 'moda',
      subcategoriaManualId: 'moda-ropa',
      coleccion: { id: 'navidad', seccion: 'frio' },
    });
    expect(filas.map((f) => [f.categoriaManualId, f.subcategoriaManualId, f.categoriaId, f.subcategoriaId])).toEqual([
      ['moda', 'moda-ropa', 'moda', 'moda-ropa'],
      ['moda', 'moda-ropa', 'moda', 'moda-ropa'],
    ]);
    // A la colección va la principal
    expect(colecciones.anadir).toHaveBeenCalledWith('navidad', ['l1'], 'frio');
    expect(r.grupos[0].enColeccion).toBe(true);
  });

  it('valida antes de tocar nada: categoría, subcategoría, colección y sección', async () => {
    const filas = [variante('l1', 'dropea-1', { principal: true })];
    const { svc, prisma } = montar(filas);
    await expect(svc.incorporar({ grupos: ['dropea-1'], pvpMinimoCent: 990, categoriaManualId: 'ropa' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      svc.incorporar({ grupos: ['dropea-1'], pvpMinimoCent: 990, categoriaManualId: 'moda', subcategoriaManualId: 'hogar-clima' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(svc.incorporar({ grupos: ['dropea-1'], pvpMinimoCent: 990, coleccion: { id: 'navidad', seccion: 'juguetes' } })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(svc.incorporar({ grupos: ['dropea-1'] })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.producto.updateMany).not.toHaveBeenCalled();
    expect(filas[0].pvpMinimoCent).toBeNull();
  });

  it('la sincronización respeta el suelo, la categoría manual y que no haya tachado', async () => {
    const filas = [variante('l1', 'dropea-13638', { principal: true })];
    const { svc, sincronizacion } = montar(filas);
    await svc.incorporar({ grupos: ['dropea-13638'], pvpMinimoCent: 990, categoriaManualId: 'moda', subcategoriaManualId: 'moda-ropa' });

    // Vuelve a llegar del proveedor, con su PVR y su categoría de siempre
    const adaptador = {
      id: 'dropea',
      async *catalogo() {
        yield [
          {
            refProveedor: 'l1',
            grupo: 'dropea-13638',
            nombre: 'Leggins térmicos',
            costeCent: 520,
            pvrCent: 2999,
            ivaProveedorPct: 0,
            stock: 448,
            imagenes: [],
            categoriaId: 'salud',
            subcategoriaId: null,
          },
        ];
      },
    };
    const r = { vistos: 0, creados: 0, actualizados: 0, desactivados: 0, noRentables: 0 };
    await (sincronizacion as unknown as { recorrer: (a: unknown, m: null, r: unknown) => Promise<void> }).recorrer(adaptador, null, r);
    expect(filas[0]).toMatchObject({
      pvpMinimoCent: 990,
      pvpCent: 990,
      publicable: true,
      pvrCent: 2999,
      descuentoPct: 0,
      categoriaId: 'moda',
      subcategoriaId: 'moda-ropa',
    });
    expect(r.vistos).toBe(1);
    expect(r.noRentables).toBe(0);
  });
});

describe('selector «Opción» de la ficha', () => {
  const zapatillas = [
    { id: 'gel', opcion: null },
    { id: 'azul-s', opcion: 'AZUL CLARO- S' },
    { id: 'azul-m', opcion: 'AZUL CLARO- M' },
  ];

  it('oculta la variante sin opción si las demás la tienen', () => {
    expect(opcionesVisibles(zapatillas, 'azul-s').map((o) => o.id)).toEqual(['azul-s', 'azul-m']);
  });

  it('la que se está viendo se queda; sin opciones en ninguna, todas', () => {
    expect(opcionesVisibles(zapatillas, 'gel').map((o) => o.id)).toEqual(['gel', 'azul-s', 'azul-m']);
    expect(opcionesVisibles([{ id: 'a', opcion: null }], 'a').map((o) => o.id)).toEqual(['a']);
  });
});
