// Página «enlace en la bio» (/redes) y su lista de productos. Ver redes.ts.
import { BadRequestException, Injectable } from '@nestjs/common';
import { limpiarValorUtm } from '../origen/utm';
import { PrismaService } from '../prisma/prisma.service';
import { CatalogoService, estaEnTienda } from './catalogo.service';
import { ColeccionesService } from './colecciones.service';
import { enlaceConUtm, listaTrasAnadir, MAX_REDES, MEDIO_BIO, redDeOrigen, slugDeEntrada } from './redes';
import { productoPublico, ProductoPublico } from './vista';

// Lo que se enseña si no hay ninguno elegido (o ninguno está a la venta)
export const DE_RESPALDO = 12;
// La lista se guarda un minuto en memoria (entra mucha gente a la vez tras un post)
const TTL_MS = 60_000;

export type FuenteRedes = 'elegidos' | 'navidad' | 'mas_vendidos';

export interface PaginaRedes {
  // utm_source y utm_medium que llevan todos los enlaces de la página
  origen: { utmSource: string; utmMedium: string; utmCampaign: string | null };
  fuente: FuenteRedes;
  productos: (ProductoPublico & { enlace: string })[];
  botones: { id: 'tienda' | 'navidad' | 'whatsapp'; texto: string; enlace: string }[];
}

/**
 * Enlace de WhatsApp de la tienda (variable WHATSAPP_URL), solo si es de
 * WhatsApp de verdad (wa.me o whatsapp.com). Sin variable: sin botón.
 */
export function enlaceWhatsapp(env: NodeJS.ProcessEnv = process.env): string | null {
  const u = env.WHATSAPP_URL?.trim();
  if (!u) return null;
  try {
    const url = new URL(u);
    const host = url.hostname.toLowerCase();
    const ok = url.protocol === 'https:' && (host === 'wa.me' || host === 'whatsapp.com' || host.endsWith('.whatsapp.com'));
    return ok ? url.toString() : null;
  } catch {
    return null;
  }
}

@Injectable()
export class RedesService {
  private cache: { hasta: number; valor: { fuente: FuenteRedes; productos: ProductoPublico[] } } | null = null;
  // Inyectable para los tests
  env: NodeJS.ProcessEnv = process.env;

  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogo: CatalogoService,
    private readonly colecciones: ColeccionesService,
  ) {}

  /** Lo que pinta /redes: productos con su enlace (con UTM) y los botones fijos. */
  async pagina(d: { from?: string; referer?: string; userAgent?: string; campaign?: string }): Promise<PaginaRedes> {
    const utmSource = redDeOrigen(d);
    const utmCampaign = limpiarValorUtm(d.campaign);
    const utm = (content: string) => ({ source: utmSource, medium: MEDIO_BIO, campaign: utmCampaign, content });
    const { fuente, productos } = await this.productos();
    const botones: PaginaRedes['botones'] = [{ id: 'tienda', texto: 'Ver toda la tienda', enlace: enlaceConUtm('/', utm('tienda')) }];
    const navidad = this.colecciones.activa('navidad');
    if (navidad) botones.push({ id: 'navidad', texto: navidad.nombre, enlace: enlaceConUtm(navidad.ruta, utm('navidad')) });
    const wa = enlaceWhatsapp(this.env);
    if (wa) botones.push({ id: 'whatsapp', texto: 'Escríbenos por WhatsApp', enlace: wa });
    return {
      origen: { utmSource, utmMedium: MEDIO_BIO, utmCampaign },
      fuente,
      productos: productos.map((p) => ({ ...p, enlace: enlaceConUtm(`/producto/${p.slug}`, utm(p.slug)) })),
      botones,
    };
  }

  /**
   * Los elegidos que están a la venta, en su orden. Si no queda ninguno: los
   * de la colección de temporada (mientras está activa) o los más vendidos.
   */
  async productos(): Promise<{ fuente: FuenteRedes; productos: ProductoPublico[] }> {
    const ahora = Date.now();
    if (this.cache && this.cache.hasta > ahora) return this.cache.valor;
    const valor = await this.calcular();
    this.cache = { hasta: ahora + TTL_MS, valor };
    return valor;
  }

  private async calcular(): Promise<{ fuente: FuenteRedes; productos: ProductoPublico[] }> {
    const filas = await this.prisma.productoRedes.findMany({
      orderBy: [{ orden: 'asc' }, { anadidoEn: 'desc' }],
      take: MAX_REDES,
      include: { producto: { include: { categoria: true, subcategoria: true } } },
    });
    const elegidos = filas.map((f) => f.producto).filter((p) => estaEnTienda(p) && p.stock > 0);
    if (elegidos.length) return { fuente: 'elegidos', productos: elegidos.map(productoPublico) };
    const navidad = await this.colecciones.productos('navidad', { porPagina: DE_RESPALDO });
    if (navidad.productos.length) return { fuente: 'navidad', productos: navidad.productos };
    const vendidos = await this.catalogo.listar({ orden: 'ventas', porPagina: DE_RESPALDO });
    return { fuente: 'mas_vendidos', productos: vendidos.productos };
  }

  // ---------- Panel ----------

  private async ids(): Promise<string[]> {
    const filas = await this.prisma.productoRedes.findMany({ orderBy: [{ orden: 'asc' }, { anadidoEn: 'desc' }], select: { productoId: true } });
    return filas.map((f) => f.productoId);
  }

  /** Guarda la lista en este orden (0, 1, 2...) y olvida la caché. */
  private async guardar(ids: string[]) {
    const unicos = [...new Set(ids)].slice(0, MAX_REDES);
    await this.prisma.$transaction([
      this.prisma.productoRedes.deleteMany({ where: { productoId: { notIn: unicos } } }),
      ...unicos.map((productoId, orden) =>
        this.prisma.productoRedes.upsert({ where: { productoId }, create: { productoId, orden }, update: { orden } }),
      ),
    ]);
    this.cache = null;
  }

  /** De lo que se escribe (enlace, slug o UUID) a la variante principal; error si no existe. */
  private async resolver(texto: string): Promise<string> {
    const slug = slugDeEntrada(texto);
    const id = slug ? await this.colecciones.principalDe(slug) : null;
    if (!id) throw new BadRequestException(`No encuentro ese producto: ${String(texto).slice(0, 120)}`);
    return id;
  }

  /** Añade un producto (arriba por defecto: el post de hoy). Si ya estaba, lo mueve. */
  async anadir(texto: string, posicion: 'principio' | 'final' = 'principio') {
    const id = await this.resolver(texto);
    const r = listaTrasAnadir(await this.ids(), id, posicion);
    if (!r) throw new BadRequestException(`La lista ya tiene ${MAX_REDES} productos: quita uno antes de añadir otro al final.`);
    await this.guardar(r.lista);
    return this.verAdmin();
  }

  async quitar(texto: string) {
    const slug = slugDeEntrada(texto);
    const id = slug ? await this.colecciones.principalDe(slug) : null;
    if (id) await this.guardar((await this.ids()).filter((x) => x !== id));
    return this.verAdmin();
  }

  /** Cambia la lista entera por esta, en este orden. Devuelve los que no encontró. */
  async reemplazar(textos: string[]) {
    if (textos.length > MAX_REDES) throw new BadRequestException(`Como mucho ${MAX_REDES} productos.`);
    const ids: string[] = [];
    const noEncontrados: string[] = [];
    for (const t of textos) {
      const slug = slugDeEntrada(t);
      const id = slug ? await this.colecciones.principalDe(slug) : null;
      if (id) ids.push(id);
      else noEncontrados.push(t);
    }
    await this.guardar(ids);
    return { ...(await this.verAdmin()), noEncontrados };
  }

  /** La lista con el estado de cada uno (a la venta o por qué no) y lo que ve ahora el cliente. */
  async verAdmin() {
    const filas = await this.prisma.productoRedes.findMany({
      orderBy: [{ orden: 'asc' }, { anadidoEn: 'desc' }],
      include: { producto: { include: { categoria: true, subcategoria: true } } },
    });
    const { fuente } = await this.productos();
    return {
      max: MAX_REDES,
      fuente,
      productos: filas.map((f) => {
        const p = f.producto;
        const publico = productoPublico(p);
        const aLaVenta = estaEnTienda(p) && p.stock > 0;
        return {
          id: p.id,
          slug: publico.slug,
          nombre: publico.nombre,
          imagen: publico.imagen,
          alternativas: publico.alternativas,
          categoria: publico.categoria,
          precioCent: p.pvpCent,
          anadidoEn: f.anadidoEn,
          aLaVenta,
          motivo: aLaVenta ? null : p.retirado ? 'Retirado' : p.oculto ? 'Oculto' : !p.publicable ? 'No pasa el filtro' : !p.activo ? 'Sin proveedor' : 'Sin stock',
        };
      }),
    };
  }
}
