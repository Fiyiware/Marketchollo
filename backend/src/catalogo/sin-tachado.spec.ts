// Directiva Omnibus: el PVR del proveedor (pvrCent) nunca llega al cliente,
// ni como precio tachado, ni como «−X %», ni en el JSON-LD.
import { productoPublico } from './vista';
import { ORDENES } from './catalogo.service';
import { jsonLdProducto } from '../seo/jsonld';

// El caso real: calefactor a 9,90 € con PVR de 39,00 € («39,00 € −75 %»)
function calefactor(extra: Record<string, unknown> = {}) {
  return {
    id: '11111111-2222-3333-4444-555555555555',
    slug: 'calefactor-ceramico-11111111',
    nombre: 'Calefactor cerámico',
    categoria: { id: 'hogar', nombre: 'Hogar', color: '#fff' },
    subcategoria: null,
    imagenes: [],
    imagenesRotas: [],
    pvpCent: 990,
    pvrCent: 3900,
    // Lo que guardaba la sincronización antes de este cambio
    descuentoPct: 75,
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
  } as unknown as Parameters<typeof productoPublico>[0];
}

describe('sin tachado a partir del PVR del proveedor', () => {
  it('la tarjeta y la ficha no llevan precio anterior ni descuento', () => {
    const p = productoPublico(calefactor());
    expect(p.precioCent).toBe(990);
    expect(p.antesCent).toBeNull();
    expect(p.descuentoPct).toBe(0);
  });

  it('el PVR no sale en ningún campo de la API pública', () => {
    const texto = JSON.stringify(productoPublico(calefactor()));
    expect(texto).not.toContain('3900');
    expect(texto).not.toContain('39,00');
    expect(texto).not.toMatch(/pvr/i);
    expect(texto).not.toMatch(/"descuentoPct":[1-9]/);
  });

  it('ni con descuentos antiguos guardados ni con PVR enorme', () => {
    for (const [pvr, desc] of [[2999, 67], [99999, 99], [1000, 1]]) {
      const p = productoPublico(calefactor({ pvrCent: pvr, descuentoPct: desc }));
      expect(p.antesCent).toBeNull();
      expect(p.descuentoPct).toBe(0);
    }
  });

  it('el orden «descuento» (enlaces antiguos) ya no ordena por descuentoPct', () => {
    expect(JSON.stringify(ORDENES.descuento)).not.toContain('descuentoPct');
  });

  it('el JSON-LD solo lleva el precio real (sin precio de referencia ni rebaja)', () => {
    const p = productoPublico(calefactor());
    const texto = JSON.stringify(
      jsonLdProducto({
        base: 'https://marketchollo.com',
        url: `https://marketchollo.com/producto/${p.slug}`,
        sku: p.id,
        nombre: p.nombre,
        descripcion: 'Calefactor',
        imagenes: [],
        categoria: p.categoria.nombre,
        precioCent: p.precioCent,
        disponible: p.disponible,
        valoracion: p.valoracion,
        opiniones: p.opiniones,
        envioCent: 599,
        plazoMin: 1,
        plazoMax: 3,
        plazoDevolucionDias: 14,
      }),
    );
    expect(texto).toContain('"price":"9.90"');
    expect(texto).not.toContain('39.00');
    expect(texto).not.toMatch(/priceSpecification|StrikethroughPrice|ListPrice/);
  });
});

// La app (web y móvil) tampoco pinta tachado ni «−X %», aunque la API los mandara
describe('la app no pinta tachado ni descuento', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const fs = require('fs') as typeof import('fs');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const path = require('path') as typeof import('path');
  const raiz = path.resolve(__dirname, '../../../movil/src');
  const ficheros: string[] = [];
  const recorrer = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const ruta = path.join(dir, e.name);
      if (e.isDirectory()) recorrer(ruta);
      else if (/\.tsx?$/.test(e.name)) ficheros.push(ruta);
    }
  };
  const hayApp = fs.existsSync(raiz);
  if (hayApp) recorrer(raiz);

  (hayApp ? it : it.skip)('ningún componente usa antesCent ni descuentoPct para pintar', () => {
    const malos = ficheros.filter((f) => {
      const t = fs.readFileSync(f, 'utf8');
      return /antes=\{|\{p\.antesCent|\{descuentoPct\}|\{p\.descuentoPct\}|descuentoPct=\{p\.|Ahorras|Mayor descuento|maxDescuento/.test(t);
    });
    expect(malos.map((f) => path.relative(raiz, f))).toEqual([]);
  });

  (hayApp ? it : it.skip)('el único tachado que queda es el de variantes agotadas', () => {
    const conTachado = ficheros.filter((f) => fs.readFileSync(f, 'utf8').includes("'line-through'"));
    expect(conTachado.map((f) => path.relative(raiz, f))).toEqual([path.join('app', 'producto', '[id].tsx')]);
    const ficha = fs.readFileSync(path.join(raiz, 'app', 'producto', '[id].tsx'), 'utf8');
    expect(ficha).toMatch(/o\.disponible \? 'none' : 'line-through'/);
    expect(ficha.match(/line-through/g)).toHaveLength(1);
  });
});
