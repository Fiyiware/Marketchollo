import { CacheUnica, candidatas, elegirCandidata, fotoDeCategoria, minutosCache, SIN_FOTO } from './fotos-categoria';

const img = (n: string) => `https://cdn.ejemplo.com/${n}.jpg`;
const prod = (id: string, imagenes: string[], imagenesRotas: string[] = []) => ({ id, nombre: id, imagenes, imagenesRotas });

describe('candidatas y elegirCandidata', () => {
  it('se salta las infografías: imágenes siguientes y siguientes más vendidos', () => {
    const productos = [prod('top', [img('a1'), img('a2')]), prod('segundo', [img('b1'), img('b2')])];
    // El más vendido solo tiene infografías; del segundo, la 1.ª también lo es
    const texto = new Map([[img('a1'), 0.3], [img('a2'), 0.2], [img('b1'), 0.15], [img('b2'), 0.02]]);
    const lista = candidatas(productos, texto, 0.07);
    expect(lista.map((c) => c.aspecto)).toEqual(['infografia', 'infografia', 'infografia', 'limpia']);
    expect(elegirCandidata(lista)).toMatchObject({ productoId: 'segundo', indice: 1 });
  });

  it('una limpia de un producto peor gana a una sin medir del más vendido', () => {
    const lista = candidatas([prod('top', [img('a1')]), prod('otro', [img('b1')])], new Map([[img('b1'), 0.01]]), 0.07);
    expect(elegirCandidata(lista)?.productoId).toBe('otro');
  });

  it('sin nada medido: la principal del más vendido (como antes)', () => {
    const lista = candidatas([prod('top', [img('a1'), img('a2')]), prod('otro', [img('b1')])], new Map(), 0.07);
    expect(elegirCandidata(lista)).toMatchObject({ productoId: 'top', indice: 0, aspecto: 'sin_medir' });
  });

  it('todas infografías: ninguna (la app pinta el icono)', () => {
    const lista = candidatas([prod('top', [img('a1')])], new Map([[img('a1'), 0.4]]), 0.07);
    expect(elegirCandidata(lista)).toBeNull();
    expect(fotoDeCategoria(null, lista)).toEqual(SIN_FOTO);
  });

  it('respeta las rotas y como mucho 4 imágenes por producto, con su índice real', () => {
    const lista = candidatas([prod('top', [img('r'), img('1'), img('2'), img('3'), img('4'), img('5')], [img('r')])], new Map(), 0.07);
    expect(lista.map((c) => c.indice)).toEqual([1, 2, 3, 4]);
  });
});

describe('fotoDeCategoria', () => {
  const lista = candidatas([prod('top', [img('a1'), img('a2'), img('a3')])], new Map([[img('a1'), 0.3]]), 0.07);

  it('URL opaca en miniatura, con alternativas válidas y nunca el origen', () => {
    const f = fotoDeCategoria(null, lista);
    expect(f.imagen).toMatch(/^\/api\/img\/[A-Za-z0-9_-]+\?v=m$/);
    expect(f.alternativas).toHaveLength(1); // a3 (a1 es infografía)
    expect(JSON.stringify(f)).not.toContain('ejemplo.com');
  });

  it('estable: lo mismo da siempre la misma URL', () => {
    expect(fotoDeCategoria(null, lista)).toEqual(fotoDeCategoria(null, lista));
  });

  it('la fijada a mano gana, y la automática queda de alternativa', () => {
    const auto = fotoDeCategoria(null, lista);
    const f = fotoDeCategoria(img('manual'), lista);
    expect(f.imagen).not.toBe(auto.imagen);
    expect(f.alternativas[0]).toBe(auto.imagen);
  });

  it('una fijada a mano que no es una imagen válida se ignora', () => {
    expect(fotoDeCategoria('javascript:alert(1)', lista)).toEqual(fotoDeCategoria(null, lista));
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
