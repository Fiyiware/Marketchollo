import { CacheUnica, fotoDeProducto, minutosCache, SIN_FOTO } from './fotos-categoria';

describe('fotoDeProducto', () => {
  const a = 'https://cdn.ejemplo.com/a.jpg';
  const b = 'https://cdn.ejemplo.com/b.jpg';
  const c = 'https://cdn.ejemplo.com/c.jpg';
  const d = 'https://cdn.ejemplo.com/d.jpg';

  it('sin producto: sin foto (la app pinta el icono)', () => {
    expect(fotoDeProducto(null)).toEqual(SIN_FOTO);
  });

  it('miniatura opaca de la primera que se ve, y dos alternativas', () => {
    const f = fotoDeProducto({ imagenes: [a, b, c, d], imagenesRotas: [a] });
    expect(f.imagen).toMatch(/^\/api\/img\/[A-Za-z0-9_-]+\?v=m$/);
    expect(f.alternativas).toHaveLength(2);
    // Nunca la URL de origen (regla de marca)
    expect(JSON.stringify(f)).not.toContain('ejemplo.com');
  });

  it('estable: el mismo producto da siempre la misma URL (caché del navegador)', () => {
    expect(fotoDeProducto({ imagenes: [b] })).toEqual(fotoDeProducto({ imagenes: [b] }));
  });

  it('todas rotas: sin foto', () => {
    expect(fotoDeProducto({ imagenes: [a], imagenesRotas: [a] })).toEqual(SIN_FOTO);
  });
});

describe('minutosCache', () => {
  it('6 h por defecto, y la variable si es válida', () => {
    expect(minutosCache({} as NodeJS.ProcessEnv)).toBe(360);
    expect(minutosCache({ FOTOS_CATEGORIA_MIN: '30' } as NodeJS.ProcessEnv)).toBe(30);
    expect(minutosCache({ FOTOS_CATEGORIA_MIN: '0' } as NodeJS.ProcessEnv)).toBe(360);
    expect(minutosCache({ FOTOS_CATEGORIA_MIN: 'x' } as NodeJS.ProcessEnv)).toBe(360);
  });
});

describe('CacheUnica', () => {
  it('no vuelve a consultar hasta que caduca', async () => {
    let t = 0;
    const cache = new CacheUnica<number>(() => 1000, () => t);
    let llamadas = 0;
    const cargar = async () => ++llamadas;
    expect(await cache.obtener(cargar)).toBe(1);
    t = 999;
    expect(await cache.obtener(cargar)).toBe(1);
    t = 1000;
    expect(await cache.obtener(cargar)).toBe(2);
  });

  it('dos peticiones a la vez comparten la consulta', async () => {
    const cache = new CacheUnica<number>(() => 1000);
    let llamadas = 0;
    const cargar = () => new Promise<number>((r) => setTimeout(() => r(++llamadas), 5));
    const [x, y] = await Promise.all([cache.obtener(cargar), cache.obtener(cargar)]);
    expect([x, y, llamadas]).toEqual([1, 1, 1]);
  });

  it('si la consulta falla no guarda nada', async () => {
    const cache = new CacheUnica<number>(() => 1000);
    await expect(cache.obtener(() => Promise.reject(new Error('caída')))).rejects.toThrow('caída');
    expect(await cache.obtener(async () => 7)).toBe(7);
  });

  it('vaciar obliga a recalcular', async () => {
    const cache = new CacheUnica<number>(() => 1000);
    let n = 0;
    await cache.obtener(async () => ++n);
    cache.vaciar();
    expect(await cache.obtener(async () => ++n)).toBe(2);
  });
});
