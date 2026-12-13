// SEO de la web: qué HTML se sirve en cada ruta (con su título, descripción,
// canonical, Open Graph y JSON-LD ya dentro), qué se redirige y qué es 404.
//
// La web es un export estático de Expo: todas las fichas comparten un único
// HTML (producto/[id].html) que se pinta con JavaScript. Google, WhatsApp,
// Facebook... necesitan los metadatos en la respuesta inicial, así que se
// ponen aquí, en el servidor. El HTML compuesto se guarda 10 minutos en
// memoria para no ir a la base de datos en cada visita de un robot.
import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { readFileSync } from 'fs';
import { join } from 'path';
import { EN_TIENDA, CatalogoService } from '../catalogo/catalogo.service';
import { ColeccionesService } from '../catalogo/colecciones.service';
import { slugDeProducto } from '../catalogo/slug';
import { slugPublico } from '../catalogo/vista';
import { nombreParaCliente, sinProveedor } from '../common/marca';
import { PrismaService } from '../prisma/prisma.service';
import { descripcionCorta, jsonLdCategoria, jsonLdMigas, jsonLdPortada, jsonLdProducto, Miga } from './jsonld';
import {
  componerHtml,
  DatosTienda,
  MARCA,
  Meta,
  ROBOTS_INDEXAR,
  ROBOTS_NO_INDEXAR,
  textosBuscar,
  textosCategoria,
  textosCategorias,
  textosColeccion,
  textosDevoluciones,
  textosPortada,
  textosProducto,
  textosRedes,
  TITULOS_PRIVADOS,
} from './plantillas';
import { DOMINIO_OFICIAL, sitemapXml, UrlSitemap } from './robots-sitemap';

const TTL_MS = 10 * 60 * 1000;
const TTL_SITEMAP_MS = 60 * 60 * 1000;
const MAX_ENTRADAS = 3000;

/** La URL de los canonicals: URL_PUBLICA o, si falta, el dominio oficial. Sin barra final. */
export function urlCanonica(env: NodeJS.ProcessEnv = process.env): string {
  return (env.URL_PUBLICA?.trim() || DOMINIO_OFICIAL).replace(/\/$/, '');
}

export type Respuesta =
  // temporal: 302 en vez de 301 (lo que puede volver, como /navidad el año que viene)
  | { tipo: 'redirigir'; destino: string; temporal?: boolean }
  | { tipo: 'html'; estado: 200 | 404; html: string; indexable: boolean };

/** Lo que se sirve para cada tipo de página (ver web.ts → clasificar). */
export type Pagina =
  | { tipo: 'portada' }
  | { tipo: 'categorias' }
  | { tipo: 'devoluciones' }
  | { tipo: 'buscar' }
  // «Enlace en la bio» de Instagram y TikTok
  | { tipo: 'redes' }
  | { tipo: 'categoria'; id: string }
  | { tipo: 'coleccion'; id: string }
  | { tipo: 'producto'; valor: string }
  | { tipo: 'privada'; clave: keyof typeof TITULOS_PRIVADOS; plantilla: string; sinReferrer?: boolean }
  | { tipo: 'no-encontrada' };

const PLANTILLAS = {
  portada: 'index.html',
  categorias: 'categorias.html',
  devoluciones: 'devoluciones.html',
  buscar: 'buscar.html',
  redes: 'redes.html',
  categoria: 'categoria/[id].html',
  // Una por colección (Expo exporta app/navidad.tsx como navidad.html)
  coleccion: (id: string) => `${id}.html`,
  producto: 'producto/[id].html',
  noEncontrada: '+not-found.html',
};

@Injectable()
export class SeoService implements OnApplicationBootstrap {
  private readonly log = new Logger('SEO');
  private carpeta: string | null = null;
  private readonly plantillas = new Map<string, string>();
  private readonly cache = new Map<string, { hasta: number; valor: Respuesta }>();
  private sitemap: { hasta: number; xml: string } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogo: CatalogoService,
    private readonly colecciones: ColeccionesService,
  ) {}

  /** Al arrancar: los productos sin slug (anteriores a la columna) reciben el suyo. */
  onApplicationBootstrap() {
    void this.rellenarSlugs().catch((e: Error) => this.log.warn(`No se pudieron rellenar los slugs: ${e.message}`));
  }

  async rellenarSlugs(): Promise<number> {
    let hechos = 0;
    for (;;) {
      const sin = await this.prisma.producto.findMany({ where: { slug: null }, select: { id: true, nombre: true }, take: 500 });
      if (!sin.length) break;
      for (const p of sin) {
        try {
          await this.prisma.producto.update({ where: { id: p.id }, data: { slug: slugDeProducto(nombreParaCliente(p.nombre), p.id) } });
          hechos++;
        } catch (e) {
          // Choque improbable (mismo nombre y mismos 8 primeros del id): con el id entero
          const largo = slugDeProducto(nombreParaCliente(p.nombre), p.id) + p.id.slice(9, 13);
          await this.prisma.producto.update({ where: { id: p.id }, data: { slug: largo } }).catch(() => undefined);
          this.log.warn(`Slug repetido para ${p.id}: ${(e as Error).message}`);
        }
      }
      if (sin.length < 500) break;
    }
    if (hechos) this.log.log(`Slugs de producto rellenados: ${hechos}`);
    return hechos;
  }

  usarCarpeta(carpeta: string) {
    this.carpeta = carpeta;
  }

  private plantilla(archivo: string): string {
    const guardada = this.plantillas.get(archivo);
    if (guardada) return guardada;
    if (!this.carpeta) throw new Error('Sin carpeta de la web');
    let html: string;
    try {
      html = readFileSync(join(this.carpeta, archivo), 'utf8');
    } catch {
      html = readFileSync(join(this.carpeta, 'index.html'), 'utf8');
    }
    this.plantillas.set(archivo, html);
    return html;
  }

  /** La respuesta para una página, de la caché si está fresca. */
  async responder(pagina: Pagina, query = ''): Promise<Respuesta> {
    const clave = JSON.stringify(pagina);
    const ahora = Date.now();
    const enCache = this.cache.get(clave);
    let r: Respuesta;
    if (enCache && enCache.hasta > ahora) r = enCache.valor;
    else {
      r = await this.calcular(pagina);
      if (this.cache.size >= MAX_ENTRADAS) this.cache.clear();
      this.cache.set(clave, { hasta: ahora + TTL_MS, valor: r });
    }
    // La query se conserva en las redirecciones (enlaces con ?utm_...)
    return r.tipo === 'redirigir' && query ? { ...r, destino: r.destino + query } : r;
  }

  private async datosTienda(): Promise<DatosTienda> {
    const t = await this.catalogo.tienda();
    return {
      plazoDevolucionDias: t.plazoDevolucionDias,
      envioGratisDesdeCent: t.envios.length ? Math.min(...t.envios.map((e) => e.envioGratisDesdeCent)) : null,
      tarjeta: t.pagos.tarjeta,
      contraReembolso: t.pagos.contraReembolso,
    };
  }

  private html(archivo: string, meta: Meta, estado: 200 | 404 = 200): Respuesta {
    return { tipo: 'html', estado, html: componerHtml(this.plantilla(archivo), meta), indexable: meta.robots.startsWith('index') };
  }

  private noEncontrada(): Respuesta {
    return this.html(PLANTILLAS.noEncontrada, { titulo: TITULOS_PRIVADOS['no-encontrada'], robots: ROBOTS_NO_INDEXAR }, 404);
  }

  private async calcular(pagina: Pagina): Promise<Respuesta> {
    const base = urlCanonica();
    const ogDefecto = { imagen: `${base}/og-default.png`, imagenAlt: MARCA };
    switch (pagina.tipo) {
      case 'no-encontrada':
        return this.noEncontrada();
      case 'privada':
        return this.html(pagina.plantilla, { titulo: TITULOS_PRIVADOS[pagina.clave], robots: ROBOTS_NO_INDEXAR, sinReferrer: pagina.sinReferrer });
      case 'portada': {
        const t = textosPortada(await this.datosTienda());
        return this.html(PLANTILLAS.portada, { ...t, ...ogDefecto, robots: ROBOTS_INDEXAR, canonical: `${base}/`, jsonLd: [jsonLdPortada(base)] });
      }
      case 'categorias': {
        const t = textosCategorias(await this.datosTienda());
        return this.html(PLANTILLAS.categorias, {
          ...t,
          ...ogDefecto,
          robots: ROBOTS_INDEXAR,
          canonical: `${base}/categorias`,
          jsonLd: [jsonLdMigas([{ nombre: 'Inicio', url: `${base}/` }, { nombre: 'Categorías', url: `${base}/categorias` }])],
        });
      }
      case 'devoluciones': {
        const t = textosDevoluciones(await this.datosTienda());
        return this.html(PLANTILLAS.devoluciones, {
          ...t,
          ...ogDefecto,
          robots: ROBOTS_INDEXAR,
          canonical: `${base}/devoluciones`,
          jsonLd: [{ '@context': 'https://schema.org', '@type': 'WebPage', name: t.titulo, url: `${base}/devoluciones`, inLanguage: 'es-ES' }],
        });
      }
      case 'buscar': {
        const t = textosBuscar(await this.datosTienda());
        return this.html(PLANTILLAS.buscar, { ...t, ...ogDefecto, robots: 'noindex,follow', canonical: `${base}/buscar` });
      }
      case 'redes': {
        const t = textosRedes(await this.datosTienda());
        return this.html(PLANTILLAS.redes, { ...t, ...ogDefecto, robots: ROBOTS_INDEXAR, canonical: `${base}/redes` });
      }
      case 'categoria':
        return this.categoria(pagina.id, base, ogDefecto);
      case 'coleccion':
        return this.coleccion(pagina.id, base, ogDefecto);
      case 'producto':
        return this.producto(pagina.valor, base);
    }
  }

  private async categoria(id: string, base: string, og: { imagen: string; imagenAlt: string }): Promise<Respuesta> {
    const cat = await this.prisma.categoria.findUnique({ where: { id }, include: { padre: true } });
    if (!cat) return this.noEncontrada();
    const arbol = await this.catalogo.categorias();
    // Con productos a la venta: se indexa. Sin ninguno: se sirve, pero sin indexar
    const conProductos = cat.padreId
      ? arbol.some((c) => c.subcategorias.some((s) => s.id === cat.id))
      : arbol.some((c) => c.id === cat.id);
    const t = textosCategoria(await this.datosTienda(), cat.nombre, cat.padre?.nombre);
    const url = `${base}/categoria/${cat.id}`;
    const migas: Miga[] = [{ nombre: 'Inicio', url: `${base}/` }];
    if (cat.padre) migas.push({ nombre: cat.padre.nombre, url: `${base}/categoria/${cat.padre.id}` });
    migas.push({ nombre: cat.nombre, url });
    const lista = conProductos
      ? await this.catalogo.listar(cat.padreId ? { categoria: cat.padreId, subcategoria: cat.id, porPagina: 24 } : { categoria: cat.id, porPagina: 24 })
      : { productos: [] };
    return this.html(PLANTILLAS.categoria, {
      ...t,
      ...og,
      robots: conProductos ? ROBOTS_INDEXAR : 'noindex,follow',
      canonical: url,
      jsonLd: [
        jsonLdCategoria({
          url,
          nombre: cat.nombre,
          descripcion: t.descripcion,
          productos: lista.productos.map((p) => ({ url: `${base}/producto/${p.slug}`, nombre: p.nombre })),
        }),
        jsonLdMigas(migas),
      ],
    });
  }

  /**
   * Colección de temporada. Fuera de temporada (o sin productos): a la portada
   * con 302, para que el enlace de las redes no dé 404 y el navegador no se
   * quede la redirección para siempre (la colección vuelve el año que viene).
   * ?seccion=... no se indexa aparte: el canonical es siempre la ruta limpia.
   */
  private async coleccion(id: string, base: string, og: { imagen: string; imagenAlt: string }): Promise<Respuesta> {
    const t = await this.colecciones.temporada(id);
    if (!t) return { tipo: 'redirigir', destino: '/', temporal: true };
    const textos = textosColeccion(await this.datosTienda(), t.nombre, t.sub);
    const url = `${base}${t.ruta}`;
    const lista = await this.colecciones.productos(id, { porPagina: 24 });
    return this.html(PLANTILLAS.coleccion(id), {
      ...textos,
      ...og,
      robots: ROBOTS_INDEXAR,
      canonical: url,
      jsonLd: [
        jsonLdCategoria({
          url,
          nombre: t.nombre,
          descripcion: textos.descripcion,
          productos: lista.productos.map((p) => ({ url: `${base}/producto/${p.slug}`, nombre: p.nombre })),
        }),
        jsonLdMigas([
          { nombre: 'Inicio', url: `${base}/` },
          { nombre: t.nombre, url },
        ]),
      ],
    });
  }

  private async producto(valor: string, base: string): Promise<Respuesta> {
    const id = await this.catalogo.resolverId(valor);
    if (!id) return this.noEncontrada();
    const fila = await this.prisma.producto.findUnique({ where: { id }, select: { id: true, slug: true, nombre: true, publicable: true, retirado: true, oculto: true } });
    if (!fila || !fila.publicable || fila.retirado || fila.oculto) return this.noEncontrada();
    const slug = slugPublico(fila);
    // UUID antiguo, nombre cambiado o mayúsculas: 301 a la URL limpia
    if (valor !== slug) return { tipo: 'redirigir', destino: `/producto/${slug}` };

    let f;
    try {
      f = await this.catalogo.ficha(id);
    } catch {
      return this.noEncontrada();
    }
    const tienda = await this.datosTienda();
    const nombre = sinProveedor(f.nombre);
    const descripcion = sinProveedor(f.descripcion ?? '');
    const t = textosProducto(tienda, {
      nombre,
      precioCent: f.precioCent,
      plazoMin: f.plazo.min,
      plazoMax: f.plazo.max,
      pagoAlRecibir: f.pagoAlRecibir,
      envioGratisDesdeCent: f.envio.envioGratisDesdeCent,
      descripcionPlana: descripcion,
    });
    const url = `${base}/producto/${slug}`;
    const imagenes = f.imagenes.slice(0, 6).map((i) => base + i);
    const migas: Miga[] = [
      { nombre: 'Inicio', url: `${base}/` },
      { nombre: f.categoria.nombre, url: `${base}/categoria/${f.categoria.id}` },
      ...(f.subcategoria ? [{ nombre: f.subcategoria.nombre, url: `${base}/categoria/${f.subcategoria.id}` }] : []),
      { nombre, url },
    ];
    return this.html(PLANTILLAS.producto, {
      ...t,
      robots: ROBOTS_INDEXAR,
      canonical: url,
      ogTipo: 'product',
      imagen: imagenes[0] ?? `${base}/og-default.png`,
      imagenAlt: nombre,
      jsonLd: [
        jsonLdProducto({
          base,
          url,
          sku: f.id,
          nombre,
          descripcion: descripcionCorta(descripcion),
          imagenes,
          categoria: f.subcategoria ? `${f.categoria.nombre} > ${f.subcategoria.nombre}` : f.categoria.nombre,
          precioCent: f.precioCent,
          disponible: f.disponible,
          valoracion: f.valoracion,
          opiniones: f.opiniones,
          envioCent: f.envio.envioCent,
          plazoMin: f.plazo.min,
          plazoMax: f.plazo.max,
          plazoDevolucionDias: tienda.plazoDevolucionDias,
        }),
        jsonLdMigas(migas),
      ],
    });
  }

  /** sitemap.xml: portada, categorías con productos y fichas en venta (solo con slug). */
  async sitemapXml(): Promise<string> {
    const ahora = Date.now();
    if (this.sitemap && this.sitemap.hasta > ahora) return this.sitemap.xml;
    const base = urlCanonica();
    const [arbol, temporada, productos] = await Promise.all([
      this.catalogo.categorias(),
      this.colecciones.temporada('navidad'),
      this.prisma.producto.findMany({
        // Lo mismo que se ve en los listados de la tienda
        where: { ...EN_TIENDA, principal: true, stock: { gt: 0 }, conImagen: true },
        select: { id: true, slug: true, nombre: true, updatedAt: true },
        orderBy: { createdAt: 'asc' },
      }),
    ]);
    const urls: UrlSitemap[] = [{ ruta: '/' }, { ruta: '/categorias' }, { ruta: '/devoluciones' }, { ruta: '/redes' }];
    // Solo mientras está activa (la caché del sitemap dura una hora)
    if (temporada) urls.push({ ruta: temporada.ruta });
    for (const c of arbol) {
      urls.push({ ruta: `/categoria/${c.id}` });
      for (const s of c.subcategorias) urls.push({ ruta: `/categoria/${s.id}` });
    }
    for (const p of productos) urls.push({ ruta: `/producto/${slugPublico(p)}`, lastmod: p.updatedAt });
    const xml = sitemapXml(base, urls);
    this.sitemap = { hasta: ahora + TTL_SITEMAP_MS, xml };
    return xml;
  }
}
