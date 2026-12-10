// Sirve y copia las imágenes de los proveedores (ver rutas.ts, token.ts y
// docs/imagenes.md). El cliente solo ve /api/img/<token>: ni el proveedor ni
// su ruta salen en la URL, tampoco en la del bucket (la clave es un hash).
//
//  - Con bucket: una tarea copia las pendientes poco a poco (primero la
//    primera imagen de cada producto publicado) y la tienda redirige a una
//    URL firmada del bucket. Si alguien pide una que aún no está, se trae en
//    ese momento y se guarda.
//  - Sin bucket: se pide a Dropea en cada visita que no esté en la caché del
//    navegador o en la de memoria. Funciona, pero gasta cupo de la API.
//
// El token de Dropea nunca sale del servidor.
import { Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { Almacen, configAlmacen } from './almacen';
import { CacheBytes, Limitador } from './limitador';
import { claveBucket, origenDeGuardada, rutaValida } from './rutas';
import { abrir } from './token';

const MAX_BYTES = 8 * 1024 * 1024;
const TIPOS = /^image\/(jpeg|png|webp|gif|avif)$/i;
const FIRMA_SEGUNDOS = 7 * 24 * 3600;
const MAX_INTENTOS = 5;

export type Servida = { redirigir: string } | { cuerpo: Buffer; tipo: string };

@Injectable()
export class ImagenesService {
  private readonly logger = new Logger(ImagenesService.name);
  private readonly almacen = (() => {
    const c = configAlmacen(process.env);
    return c ? new Almacen(c) : null;
  })();
  // A las imágenes les dejamos la mitad del cupo de Dropea (60/min)
  private readonly limitador = new Limitador(Number(process.env.IMAGENES_POR_MINUTO) || 30);
  private readonly cache = new CacheBytes<{ bytes: number; cuerpo: Buffer; tipo: string }>(64 * 1024 * 1024);
  private readonly firmas = new Map<string, { url: string; hasta: number }>();
  private readonly enVuelo = new Map<string, Promise<{ cuerpo: Buffer; tipo: string }>>();
  private copiando = false;

  constructor(private readonly prisma: PrismaService) {}

  get conBucket() {
    return !!this.almacen;
  }

  private get token() {
    return process.env.DROPEA_API_KEY?.trim() ?? '';
  }
  private get base() {
    return (process.env.DROPEA_API_URL?.trim() || 'https://es.public-api.dropea.com').replace(/\/$/, '');
  }

  /** Lo que contesta GET /api/img/<token>. */
  async servir(token: string): Promise<Servida> {
    const origen = abrir(token);
    if (!origen || !this.servible(origen)) throw new NotFoundException();

    if (this.almacen) {
      const fila = await this.prisma.imagen.findUnique({ where: { clave: origen } });
      if (fila?.estado === 'copiada') return { redirigir: await this.firmada(claveBucket(origen)) };
    }
    const enCache = this.cache.get(origen);
    if (enCache) return enCache;

    // Si ya se está trayendo (dos visitas a la vez), se espera a esa
    const img = await this.traerUnaVez(origen, 8_000);
    if (this.almacen) {
      await this.guardarEnBucket(origen, img).catch((e) => this.logger.warn(`Bucket: ${(e as Error).message}`));
    }
    return img;
  }

  /** Solo rutas de medios de Dropea (con su token) o https públicas. */
  private servible(origen: string) {
    if (origen.startsWith('dropea/')) return !!this.token && rutaValida(origen.split('/').slice(1));
    if (origenDeGuardada(origen) !== origen) return false;
    // Nada de direcciones internas
    const host = new URL(origen).hostname;
    return !/^(localhost|.*\.local|.*\.internal|\d+\.\d+\.\d+\.\d+|\[.*\])$/i.test(host);
  }

  private traerUnaVez(clave: string, esperaMax: number) {
    let p = this.enVuelo.get(clave);
    if (!p) {
      p = this.traer(clave, esperaMax).finally(() => this.enVuelo.delete(clave));
      this.enVuelo.set(clave, p);
    }
    return p.then((img) => {
      this.cache.set(clave, { ...img, bytes: img.cuerpo.length });
      return img;
    });
  }

  /**
   * Pide la imagen a su origen: a Dropea con el token y respetando el cupo
   * de su API; a un CDN público, tal cual. Sin seguir redirecciones.
   */
  private async traer(origen: string, esperaMax: number): Promise<{ cuerpo: Buffer; tipo: string }> {
    const deDropea = origen.startsWith('dropea/');
    if (deDropea && !(await this.limitador.esperarFicha(esperaMax))) {
      throw new ServiceUnavailableException('Imagen no disponible ahora mismo.');
    }
    const url = deDropea
      ? `${this.base}/api/media/file/${origen.split('/').slice(1).map(encodeURIComponent).join('/')}`
      : origen;
    const res = await fetch(url, {
      headers: deDropea ? { Authorization: `Bearer ${this.token}`, Accept: 'image/*' } : { Accept: 'image/*' },
      redirect: deDropea ? 'follow' : 'error',
      signal: AbortSignal.timeout(15_000),
    }).catch((e: Error) => {
      throw new ServiceUnavailableException(`El origen no responde: ${e.message}`);
    });
    if (res.status === 404) throw new NotFoundException();
    if (!res.ok) throw new ServiceUnavailableException(`El origen respondió ${res.status}`);
    const tipo = (res.headers.get('content-type') ?? '').split(';')[0].trim();
    if (!TIPOS.test(tipo)) throw new NotFoundException('No es una imagen.');
    const cuerpo = Buffer.from(await res.arrayBuffer());
    if (cuerpo.length > MAX_BYTES) throw new NotFoundException('Imagen demasiado grande.');
    return { cuerpo, tipo };
  }

  private async guardarEnBucket(clave: string, img: { cuerpo: Buffer; tipo: string }) {
    await this.almacen!.guardar(claveBucket(clave), img.cuerpo, img.tipo);
    await this.prisma.imagen.upsert({
      where: { clave },
      update: { estado: 'copiada', tipo: img.tipo, bytes: img.cuerpo.length, error: null },
      create: { clave, estado: 'copiada', tipo: img.tipo, bytes: img.cuerpo.length },
    });
  }

  private async firmada(clave: string): Promise<string> {
    const f = this.firmas.get(clave);
    if (f && f.hasta > Date.now()) return f.url;
    const url = await this.almacen!.urlFirmada(clave, FIRMA_SEGUNDOS);
    // Se reutiliza 6 días de los 7 que vale
    this.firmas.set(clave, { url, hasta: Date.now() + (FIRMA_SEGUNDOS - 24 * 3600) * 1000 });
    if (this.firmas.size > 50_000) this.firmas.clear();
    return url;
  }

  /** Apunta las imágenes de un producto para copiarlas (la sincronización lo llama). */
  async registrar(urls: string[], principalPublicada: boolean) {
    if (!this.almacen) return;
    const claves = urls.map(origenDeGuardada).filter((c): c is string => !!c);
    if (!claves.length) return;
    await this.prisma.imagen.createMany({
      data: claves.map((clave, i) => ({ clave, prioridad: i === 0 && principalPublicada ? 0 : 1 })),
      skipDuplicates: true,
    });
    if (principalPublicada) {
      await this.prisma.imagen.updateMany({ where: { clave: claves[0], prioridad: { gt: 0 } }, data: { prioridad: 0 } });
    }
  }

  /** Cada minuto: copia al bucket las pendientes que quepan en el cupo. */
  @Cron(process.env.IMAGENES_CRON || '30 * * * * *', { name: 'copiar-imagenes' })
  async copiarPendientes(max = Number(process.env.IMAGENES_POR_MINUTO) || 30): Promise<{ copiadas: number; fallidas: number }> {
    const r = { copiadas: 0, fallidas: 0 };
    if (!this.almacen || !this.token || this.copiando) return r;
    this.copiando = true;
    try {
      await this.moverAntiguas();
      const pendientes = await this.prisma.imagen.findMany({
        where: { OR: [{ estado: 'pendiente' }, { estado: 'error', intentos: { lt: MAX_INTENTOS } }] },
        orderBy: [{ prioridad: 'asc' }, { intentos: 'asc' }, { createdAt: 'asc' }],
        take: max,
      });
      for (const p of pendientes) {
        // Las visitas de la tienda van primero: si no hay cupo, se para
        if (this.limitador.espera() > 0) break;
        try {
          if (!this.servible(p.clave)) throw new NotFoundException('Origen no válido.');
          const img = await this.traerUnaVez(p.clave, 0);
          await this.guardarEnBucket(p.clave, img);
          r.copiadas++;
        } catch (e) {
          if (e instanceof ServiceUnavailableException && /no disponible ahora/.test(e.message)) break;
          r.fallidas++;
          await this.prisma.imagen.update({
            where: { clave: p.clave },
            data: { estado: 'error', intentos: { increment: 1 }, error: (e as Error).message.slice(0, 300) },
          });
        }
      }
    } finally {
      this.copiando = false;
    }
    if (r.copiadas || r.fallidas) this.logger.log(`Imágenes: ${r.copiadas} copiadas, ${r.fallidas} fallidas`);
    return r;
  }

  /**
   * Las copiadas antes de la regla de marca están en el bucket con la ruta de
   * Dropea como clave ('dropea/product/...'). Se pasan a la clave nueva (un
   * hash) dentro del propio bucket, sin gastar cupo de la API de Dropea.
   */
  private async moverAntiguas(max = 200) {
    const filas = await this.prisma.imagen.findMany({ where: { estado: 'mover' }, take: max });
    for (const f of filas) {
      const hecho = await this.almacen!
        .mover(f.clave, claveBucket(f.clave))
        .then(() => true)
        .catch(() => false);
      // Si no estaba en el bucket, se vuelve a copiar desde el proveedor
      await this.prisma.imagen.update({ where: { clave: f.clave }, data: { estado: hecho ? 'copiada' : 'pendiente' } });
    }
  }

  /** Para el panel: cuántas hay en cada estado. */
  async estado() {
    const filas = await this.prisma.imagen.groupBy({ by: ['estado'], _count: { _all: true } });
    return {
      bucket: this.conBucket,
      cupoPorMinuto: Number(process.env.IMAGENES_POR_MINUTO) || 30,
      ...Object.fromEntries(filas.map((f) => [f.estado, f._count._all])),
    };
  }
}
