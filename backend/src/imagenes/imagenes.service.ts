// Sirve y copia las imágenes de los proveedores (ver rutas.ts, token.ts,
// procesar.ts y docs/imagenes.md). El cliente solo ve /api/img/<token> (y
// /api/img/<token>?v=m para la miniatura): ni el proveedor ni su ruta salen
// en la URL, tampoco en la del bucket (la clave es un hash).
//
//  - Con bucket: una tarea copia las pendientes poco a poco (primero la
//    primera imagen de cada producto publicado), ya reducidas con sharp:
//    'grande' (1600 px) y 'mini' (600 px), en WebP. La tienda redirige a una
//    URL firmada del bucket, pero ANTES comprueba que el objeto existe
//    (HeadObject, con caché): si el bucket dice que NO está (404/NoSuchKey),
//    se vuelve a pedir al proveedor y se guarda otra vez. Si el bucket no
//    contesta (red, permisos, 5xx), se redirige como siempre: un fallo
//    pasajero no cuenta como que falta. Una tarea diaria revisa todas.
//  - Sin bucket: se pide al proveedor, se reduce y se sirve (con caché en
//    memoria y del navegador). Funciona, pero gasta cupo de la API.
//
// Las que el proveedor no tiene (404) o que no son una imagen pasan a 'rota':
// la tienda usa la siguiente de la galería (Producto.imagenesRotas) y, si no
// queda ninguna, el producto sale "para revisar: sin foto". No es para
// siempre: se reintenta con espera creciente (1 h, 6 h, 1 día, 3 días y
// luego cada semana) y, si vuelve, el producto recupera la foto. Nunca se
// borra nada.
//
// El token de Dropea nunca sale del servidor.
import { Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { Almacen, configAlmacen, esNoEncontrado } from './almacen';
import { CacheBytes, Limitador } from './limitador';
import { Procesada, procesarAmbas, turnoSharp, Variante } from './procesar';
import { huellaImagen, medirTexto } from './limpieza';
import { claveBucket, origenDeGuardada, rutaValida } from './rutas';
import { abrir } from './token';
import { rotasDeProducto } from './elegir';

// Lo que nos bajamos como mucho del origen. Antes eran 8 MB y se servía tal
// cual; ahora se reduce con sharp, así que un GIF de 36 MB también vale.
const MAX_BYTES = (Number(process.env.IMAGENES_MAX_MB) || 60) * 1024 * 1024;
const TIPOS = /^image\/(jpeg|jpg|pjpeg|png|webp|gif|avif|bmp|tiff)$/i;
const FIRMA_SEGUNDOS = 7 * 24 * 3600;
const MAX_INTENTOS = 5;
// Cuánto nos fiamos de que un objeto sigue en el bucket sin volver a mirarlo
const EXISTE_MS = 30 * 60_000;
const FORMATO_ACTUAL = 1;
// Espera antes de volver a probar una 'rota' (según cuántas veces ha fallado)
const ESPERAS_ROTA_H = [1, 6, 24, 72, 168];

/** Cuándo se vuelve a probar una imagen rota que ya ha fallado `intentos` veces. */
export function proximoReintento(intentos: number, ahora = Date.now()): Date {
  const h = ESPERAS_ROTA_H[Math.min(Math.max(intentos, 0), ESPERAS_ROTA_H.length - 1)];
  return new Date(ahora + h * 3600_000);
}

export type Servida = { redirigir: string } | { cuerpo: Buffer; tipo: string };

/** Clave en el bucket de cada variante (un hash: sin el nombre del proveedor). */
export function claveVariante(origen: string, v: Variante): string {
  return v === 'grande' ? claveBucket(origen) : `${claveBucket(origen)}-m`;
}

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
  private readonly existen = new Map<string, number>();
  private readonly enVuelo = new Map<string, Promise<Record<Variante, Procesada>>>();
  private copiando = false;
  private revisando = false;
  private hayRotasNuevas = false;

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

  /** Lo que contesta GET /api/img/<token>[?v=m]. */
  async servir(token: string, variante: Variante = 'grande'): Promise<Servida> {
    const origen = abrir(token);
    if (!origen || !this.servible(origen)) throw new NotFoundException();

    const enCache = this.cache.get(`${variante}:${origen}`);
    if (enCache) return enCache;

    if (this.almacen) {
      const fila = await this.prisma.imagen.findUnique({ where: { clave: origen } });
      if (fila?.estado === 'rota') throw new NotFoundException();
      if (fila?.estado === 'copiada') {
        const desdeBucket = await this.desdeBucket(origen, fila.formato, variante);
        if (desdeBucket !== 'falta') return desdeBucket;
        // El bucket confirma (404) que no está: se vuelve a traer del proveedor
        this.logger.warn(`Imagen ${claveBucket(origen)} no estaba en el bucket: se vuelve a copiar`);
        await this.prisma.imagen.update({ where: { clave: origen }, data: { estado: 'pendiente', prioridad: 0 } });
      }
    }

    // Si ya se está trayendo (dos visitas a la vez), se espera a esa
    const ambas = await this.traerUnaVez(origen, 8_000);
    if (this.almacen) {
      await this.guardarEnBucket(origen, ambas).catch((e) => this.logger.warn(`Bucket: ${(e as Error).message}`));
    }
    return ambas[variante];
  }

  /**
   * La variante desde el bucket: redirección firmada si el objeto está, la
   * miniatura recién hecha si es una copia antigua (sin miniatura) o 'falta'
   * solo si el bucket responde que no existe (404/NoSuchKey). Si el bucket
   * no contesta, se redirige sin comprobar, como antes: el cliente no espera
   * a Dropea ni la imagen se marca pendiente por un fallo pasajero.
   */
  private async desdeBucket(origen: string, formato: number, variante: Variante): Promise<Servida | 'falta'> {
    const kg = claveVariante(origen, 'grande');
    const k = formato >= FORMATO_ACTUAL ? claveVariante(origen, variante) : kg;
    let esta: boolean;
    try {
      esta = await this.existe(k);
    } catch (e) {
      this.logger.warn(`Bucket sin respuesta al comprobar ${k}: ${(e as Error).message}. Se redirige igualmente.`);
      return this.redirigirA(k);
    }
    if (!esta) return 'falta';
    if (formato >= FORMATO_ACTUAL || variante === 'grande') return this.redirigirA(k);
    // Copia antigua sin miniatura: se hace desde el bucket; si falla, la grande
    try {
      return (await this.reprocesar(origen)).mini;
    } catch (e) {
      this.logger.warn(`Miniatura de ${kg}: ${(e as Error).message}. Se sirve la grande.`);
      return this.redirigirA(kg);
    }
  }

  private async redirigirA(clave: string): Promise<Servida> {
    try {
      return { redirigir: await this.firmada(clave) };
    } catch (e) {
      throw new ServiceUnavailableException(`Imagen no disponible ahora mismo: ${(e as Error).message}`);
    }
  }

  private async existe(clave: string): Promise<boolean> {
    const hasta = this.existen.get(clave);
    if (hasta && hasta > Date.now()) return true;
    const si = await this.almacen!.existe(clave);
    if (si) {
      this.existen.set(clave, Date.now() + EXISTE_MS);
      if (this.existen.size > 100_000) this.existen.clear();
    } else {
      this.existen.delete(clave);
      this.firmas.delete(clave);
    }
    return si;
  }

  /** Copia antigua → grande + miniatura en WebP, leyendo del bucket (sin gastar cupo del proveedor). */
  private async reprocesar(origen: string): Promise<Record<Variante, Procesada>> {
    const clave = `bucket:${origen}`;
    let p = this.enVuelo.get(clave);
    if (!p) {
      p = (async () => {
        const original = await this.almacen!.leer(claveVariante(origen, 'grande'));
        const ambas = await procesarAmbas(original).catch(() => {
          throw new NotFoundException('No es una imagen.');
        });
        await this.guardarEnBucket(origen, ambas);
        return ambas;
      })().finally(() => this.enVuelo.delete(clave));
      this.enVuelo.set(clave, p);
    }
    return p;
  }

  /** Solo rutas de medios de Dropea (con su token) o https públicas. */
  private servible(origen: string) {
    if (origen.startsWith('dropea/')) return !!this.token && rutaValida(origen.split('/').slice(1));
    if (origenDeGuardada(origen) !== origen) return false;
    // Nada de direcciones internas
    const host = new URL(origen).hostname;
    return !/^(localhost|.*\.local|.*\.internal|\d+\.\d+\.\d+\.\d+|\[.*\])$/i.test(host);
  }

  /** Trae del origen y saca las dos variantes, una sola vez aunque la pidan varios a la vez. */
  private traerUnaVez(origen: string, esperaMax: number) {
    let p = this.enVuelo.get(origen);
    if (!p) {
      p = this.traer(origen, esperaMax)
        .then((original) =>
          procesarAmbas(original).catch(() => {
            throw new NotFoundException('No es una imagen.');
          }),
        )
        .catch(async (e) => {
          // El proveedor no la tiene o no es una imagen: rota (la tienda salta a la siguiente)
          if (e instanceof NotFoundException) await this.marcarRota(origen, (e as Error).message);
          throw e;
        })
        .finally(() => this.enVuelo.delete(origen));
      this.enVuelo.set(origen, p);
    }
    return p.then((ambas) => {
      for (const v of ['grande', 'mini'] as const) {
        this.cache.set(`${v}:${origen}`, { ...ambas[v], bytes: ambas[v].cuerpo.length });
      }
      return ambas;
    });
  }

  /**
   * Pide la imagen a su origen: a Dropea con el token y respetando el cupo
   * de su API; a un CDN público, tal cual. Sin seguir redirecciones.
   */
  private async traer(origen: string, esperaMax: number): Promise<Buffer> {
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
      signal: AbortSignal.timeout(30_000),
    }).catch((e: Error) => {
      throw new ServiceUnavailableException(`El origen no responde: ${e.message}`);
    });
    if (res.status === 404 || res.status === 410) throw new NotFoundException();
    if (!res.ok) throw new ServiceUnavailableException(`El origen respondió ${res.status}`);
    const tipo = (res.headers.get('content-type') ?? '').split(';')[0].trim();
    if (!TIPOS.test(tipo)) throw new NotFoundException('No es una imagen.');
    if (Number(res.headers.get('content-length')) > MAX_BYTES) throw new NotFoundException('Imagen demasiado grande.');
    const cuerpo = Buffer.from(await res.arrayBuffer());
    if (cuerpo.length > MAX_BYTES) throw new NotFoundException('Imagen demasiado grande.');
    return cuerpo;
  }

  private async guardarEnBucket(clave: string, ambas: Record<Variante, Procesada>) {
    for (const v of ['grande', 'mini'] as const) {
      const k = claveVariante(clave, v);
      await this.almacen!.guardar(k, ambas[v].cuerpo, ambas[v].tipo);
      this.existen.set(k, Date.now() + EXISTE_MS);
    }
    // Cuánto texto lleva (para no usar infografías como foto de categoría)
    const texto = await turnoSharp.con(() => medirTexto(ambas.mini.cuerpo)).catch(() => null);
    // Y su huella, para encontrar fichas duplicadas por la foto
    const huella = await turnoSharp.con(() => huellaImagen(ambas.mini.cuerpo)).catch(() => null);
    const data = {
      estado: 'copiada', formato: FORMATO_ACTUAL, tipo: ambas.grande.tipo, bytes: ambas.grande.cuerpo.length,
      error: null, intentos: 0, reintentarEn: null, texto, huella,
    };
    await this.prisma.imagen.upsert({ where: { clave }, update: data, create: { clave, ...data } });
  }

  /**
   * 'rota' con fecha de reintento: el 404 del proveedor puede ser pasajero
   * (o venir justo cuando el bucket la había perdido), así que se vuelve a
   * probar con espera creciente. Mientras, la tienda usa la siguiente foto.
   */
  private async marcarRota(clave: string, motivo: string) {
    const error = (motivo || 'Not Found').slice(0, 300);
    try {
      const fila = await this.prisma.imagen.findUnique({ where: { clave }, select: { estado: true, intentos: true } });
      const fallos = fila?.estado === 'rota' ? fila.intentos : 0;
      const data = { estado: 'rota', error, intentos: fallos + 1, reintentarEn: proximoReintento(fallos) };
      await this.prisma.imagen.upsert({ where: { clave }, update: data, create: { clave, ...data } });
    } catch {
      // Si la base falla, se reintentará en la próxima visita o copia
    }
    this.hayRotasNuevas = true;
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

  /** Cada minuto: copia al bucket las pendientes que quepan en el cupo y rehace las copias antiguas. */
  @Cron(process.env.IMAGENES_CRON || '30 * * * * *', { name: 'copiar-imagenes' })
  async copiarPendientes(
    max = Number(process.env.IMAGENES_POR_MINUTO) || 30,
  ): Promise<{ copiadas: number; fallidas: number; rotas: number; rehechas: number; recuperadas: number; medidas: number }> {
    const r = { copiadas: 0, fallidas: 0, rotas: 0, rehechas: 0, recuperadas: 0, medidas: 0 };
    if (!this.almacen || this.copiando) return r;
    this.copiando = true;
    try {
      await this.moverAntiguas();
      if (this.token) {
        const pendientes = await this.prisma.imagen.findMany({
          where: { OR: [{ estado: 'pendiente' }, { estado: 'error', intentos: { lt: MAX_INTENTOS } }] },
          orderBy: [{ prioridad: 'asc' }, { intentos: 'asc' }, { createdAt: 'asc' }],
          take: max,
        });
        // Con el cupo que sobre, las rotas a las que ya les toca reintento
        if (pendientes.length < max) {
          pendientes.push(
            ...(await this.prisma.imagen.findMany({
              where: { estado: 'rota', reintentarEn: { lte: new Date() } },
              orderBy: [{ prioridad: 'asc' }, { reintentarEn: 'asc' }],
              take: max - pendientes.length,
            })),
          );
        }
        for (const p of pendientes) {
          // Las visitas de la tienda van primero: si no hay cupo, se para
          if (this.limitador.espera() > 0) break;
          try {
            if (!this.servible(p.clave)) {
              await this.marcarRota(p.clave, 'Origen no válido.');
              r.rotas++;
              continue;
            }
            const ambas = await this.traerUnaVez(p.clave, 0);
            await this.guardarEnBucket(p.clave, ambas);
            if (p.estado === 'rota') {
              // Ha vuelto: los productos que la usaban recuperan la foto
              r.recuperadas++;
              this.hayRotasNuevas = true;
            } else r.copiadas++;
          } catch (e) {
            if (e instanceof ServiceUnavailableException && /no disponible ahora/.test(e.message)) break;
            if (e instanceof NotFoundException) {
              // traerUnaVez ya la ha marcado como rota, con su próximo reintento
              r.rotas++;
              continue;
            }
            r.fallidas++;
            await this.prisma.imagen.update({
              where: { clave: p.clave },
              data: { estado: 'error', intentos: { increment: 1 }, error: (e as Error).message.slice(0, 300) },
            });
          }
        }
      }
      r.rehechas = await this.rehacerAntiguas();
      r.medidas = await this.medirCopiadas();
      if (this.hayRotasNuevas) await this.actualizarRotas();
    } finally {
      this.copiando = false;
    }
    if (r.copiadas || r.fallidas || r.rotas || r.rehechas || r.recuperadas || r.medidas) {
      this.logger.log(
        `Imágenes: ${r.copiadas} copiadas, ${r.rehechas} reducidas, ${r.medidas} medidas, ${r.recuperadas} recuperadas, ${r.rotas} rotas, ${r.fallidas} fallidas`,
      );
    }
    return r;
  }

  /**
   * Las copiadas antes de medir el texto o la huella (null) se miden poco a
   * poco leyendo su miniatura del bucket, sin cupo del proveedor. Primero las
   * principales de productos publicados (las que pueden ser foto de categoría).
   */
  private async medirCopiadas(max = Number(process.env.IMAGENES_MEDIR_POR_MINUTO) || 60): Promise<number> {
    const filas = await this.prisma.imagen.findMany({
      where: { estado: 'copiada', formato: { gte: FORMATO_ACTUAL }, OR: [{ texto: null }, { huella: null }] },
      orderBy: [{ prioridad: 'asc' }, { createdAt: 'asc' }],
      select: { clave: true },
      take: max,
    });
    let n = 0;
    for (const f of filas) {
      try {
        const mini = await this.almacen!.leer(claveVariante(f.clave, 'mini'));
        const texto = await turnoSharp.con(() => medirTexto(mini));
        const huella = await turnoSharp.con(() => huellaImagen(mini));
        await this.prisma.imagen.update({ where: { clave: f.clave }, data: { texto, huella } });
        n++;
      } catch (e) {
        // Sin miniatura en el bucket: la revisión del bucket la vuelve a pedir
        if (esNoEncontrado(e)) continue;
        this.logger.warn(`Medir ${claveBucket(f.clave)}: ${(e as Error).message}`);
        break;
      }
    }
    return n;
  }

  /**
   * Las copiadas antes de sharp (formato 0) son el original tal cual y no
   * tienen miniatura: se rehacen desde el propio bucket, sin cupo del proveedor.
   */
  private async rehacerAntiguas(max = Number(process.env.IMAGENES_REHACER_POR_MINUTO) || 40): Promise<number> {
    const filas = await this.prisma.imagen.findMany({
      where: { estado: 'copiada', formato: { lt: FORMATO_ACTUAL } },
      orderBy: [{ prioridad: 'asc' }, { createdAt: 'asc' }],
      take: max,
    });
    let n = 0;
    for (const f of filas) {
      try {
        if (!(await this.existe(claveVariante(f.clave, 'grande')))) {
          await this.prisma.imagen.update({ where: { clave: f.clave }, data: { estado: 'pendiente', prioridad: 0 } });
          continue;
        }
        await this.reprocesar(f.clave);
        n++;
      } catch (e) {
        if (e instanceof NotFoundException) {
          // Lo del bucket no es una imagen: se vuelve a pedir al proveedor
          await this.prisma.imagen.update({ where: { clave: f.clave }, data: { estado: 'pendiente', prioridad: 0 } });
        } else {
          this.logger.warn(`Rehacer ${claveBucket(f.clave)}: ${(e as Error).message}`);
          break;
        }
      }
    }
    return n;
  }

  /**
   * Las copiadas antes de la regla de marca están en el bucket con la ruta de
   * Dropea como clave ('dropea/product/...'). Se pasan a la clave nueva (un
   * hash) dentro del propio bucket, sin gastar cupo de la API de Dropea.
   * Solo cuentan como copiadas si el objeto está de verdad en su sitio nuevo.
   */
  private async moverAntiguas(max = 200) {
    const filas = await this.prisma.imagen.findMany({ where: { estado: 'mover' }, take: max });
    for (const f of filas) {
      const destino = claveBucket(f.clave);
      let hecho: boolean;
      try {
        await this.almacen!.mover(f.clave, destino).catch(async (e) => {
          // El origen ya no está: quizá se movió antes y solo falta apuntarlo
          if (!esNoEncontrado(e)) throw e;
        });
        hecho = await this.almacen!.existe(destino);
      } catch (e) {
        // El bucket no contesta: se deja en 'mover' para el minuto siguiente
        this.logger.warn(`Mover ${destino}: ${(e as Error).message}`);
        break;
      }
      // Solo si el bucket confirma que no está, se vuelve a copiar desde el proveedor
      await this.prisma.imagen.update({
        where: { clave: f.clave },
        data: hecho ? { estado: 'copiada', formato: 0 } : { estado: 'pendiente', prioridad: 0 },
      });
    }
  }

  /**
   * Cada día: comprueba que todas las "copiadas" siguen en el bucket. Las que
   * falten vuelven a 'pendiente' y la tarea de cada minuto las copia otra vez.
   */
  @Cron(process.env.IMAGENES_REVISAR_CRON || '0 10 4 * * *', { name: 'revisar-bucket' })
  async revisarBucket(): Promise<{ revisadas: number; faltaban: number }> {
    const r = { revisadas: 0, faltaban: 0 };
    if (!this.almacen || this.revisando) return r;
    this.revisando = true;
    try {
      let desde: string | undefined;
      for (;;) {
        const filas = await this.prisma.imagen.findMany({
          where: { estado: 'copiada', ...(desde ? { clave: { gt: desde } } : {}) },
          orderBy: { clave: 'asc' },
          select: { clave: true, formato: true },
          take: 400,
        });
        if (!filas.length) break;
        desde = filas[filas.length - 1].clave;
        // De 8 en 8 para no saturar el bucket
        for (let i = 0; i < filas.length; i += 8) {
          await Promise.all(
            filas.slice(i, i + 8).map(async (f) => {
              const claves = f.formato >= FORMATO_ACTUAL
                ? [claveVariante(f.clave, 'grande'), claveVariante(f.clave, 'mini')]
                : [claveVariante(f.clave, 'grande')];
              // Sin caché: se mira el bucket de verdad
              const todas = await Promise.all(claves.map((k) => this.almacen!.existe(k))).catch(() => null);
              r.revisadas++;
              if (todas && todas.every(Boolean)) return;
              if (!todas) return; // el bucket no contesta: se deja para mañana
              r.faltaban++;
              claves.forEach((k) => this.existen.delete(k));
              await this.prisma.imagen.update({ where: { clave: f.clave }, data: { estado: 'pendiente', prioridad: 0 } });
            }),
          );
        }
      }
    } finally {
      this.revisando = false;
    }
    this.logger.log(`Bucket revisado: ${r.revisadas} imágenes, ${r.faltaban} faltaban (se vuelven a copiar)`);
    return r;
  }

  /**
   * Pasa a cada producto qué imágenes están rotas (Producto.imagenesRotas) y
   * si le queda alguna que se vea (conImagen). Cada 10 minutos si hay rotas
   * nuevas, y siempre una vez a la hora.
   */
  @Cron(process.env.IMAGENES_ROTAS_CRON || '0 5 * * * *', { name: 'imagenes-rotas' })
  async actualizarRotas(): Promise<{ productos: number; sinImagen: number }> {
    this.hayRotasNuevas = false;
    const rotas = new Set(
      (await this.prisma.imagen.findMany({ where: { estado: 'rota' }, select: { clave: true } })).map((f) => f.clave),
    );
    const productos = await this.prisma.producto.findMany({ select: { id: true, imagenes: true, imagenesRotas: true, conImagen: true } });
    let cambiados = 0;
    let sinImagen = 0;
    for (const p of productos) {
      const { imagenesRotas, conImagen } = rotasDeProducto(p.imagenes, rotas);
      if (!conImagen) sinImagen++;
      if (conImagen === p.conImagen && imagenesRotas.join('\n') === p.imagenesRotas.join('\n')) continue;
      await this.prisma.producto.update({ where: { id: p.id }, data: { imagenesRotas, conImagen } });
      cambiados++;
    }
    if (cambiados) this.logger.log(`Imágenes rotas: ${cambiados} productos actualizados, ${sinImagen} sin ninguna foto`);
    return { productos: cambiados, sinImagen };
  }

  /** Para el panel: cuántas hay en cada estado. */
  async estado() {
    const [filas, sinImagen, antiguas] = await Promise.all([
      this.prisma.imagen.groupBy({ by: ['estado'], _count: { _all: true } }),
      this.prisma.producto.count({ where: { conImagen: false, activo: true, retirado: false } }),
      this.prisma.imagen.count({ where: { estado: 'copiada', formato: { lt: FORMATO_ACTUAL } } }),
    ]);
    return {
      bucket: this.conBucket,
      cupoPorMinuto: Number(process.env.IMAGENES_POR_MINUTO) || 30,
      ...Object.fromEntries(filas.map((f) => [f.estado, f._count._all])),
      sinMiniatura: antiguas,
      productosSinImagen: sinImagen,
    };
  }
}
