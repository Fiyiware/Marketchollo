// Sincronización de catálogo, precios y stock con los proveedores.
//
// Cada pasada recorre el catálogo del proveedor, pone precio con la regla de
// margen (catalogo/precios.ts) y guarda. Lo que el proveedor ya no trae se
// desactiva, pero solo si la pasada terminó entera: una caída a medias no
// puede vaciar la tienda.
//
// Frecuencias (según los límites de cada API):
//  - Dropea: cada 4 horas (60 peticiones/minuto; el catálogo son ~42).
//  - BigBuy: una vez al día (10 listados masivos por hora).
// Se pueden cambiar con SINCRONIZACION_DROPEA_CRON y SINCRONIZACION_BIGBUY_CRON.
import { randomUUID } from 'node:crypto';
import { slugDeProducto } from '../catalogo/slug';
import { nombreParaCliente, sinProveedor } from '../common/marca';
import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import { AjustesService } from '../common/ajustes.service';
import { descripcionParaGuardar, descripcionParaMostrar, descripcionPobre } from '../catalogo/descripcion';
import { margenAplicable, precioDeProducto } from '../catalogo/precios';
import { evaluarRentabilidad, ReglasRentabilidad } from '../curacion/rentabilidad';
import { motivoOcultar } from '../curacion/ocultar';
import { ImagenesService } from '../imagenes/imagenes.service';
import { imagenesVisibles, imagenPrincipal } from '../imagenes/elegir';
import { origenDeGuardada } from '../imagenes/rutas';
import { analizarDuplicados } from '../curacion/catalogo-limpio';
import { PrismaService } from '../prisma/prisma.service';
import { AdaptadorProveedor, IdProveedor } from '../proveedores/adaptador';
import { ARBOL, categoriaDeSub, clasificar, esCategoria } from '../proveedores/categorias';
import { ProveedoresService } from '../proveedores/proveedores.service';

export interface ResumenSincronizacion {
  proveedor: IdProveedor;
  modo: 'api' | 'ejemplo';
  vistos: number;
  creados: number;
  actualizados: number;
  desactivados: number;
  /** Vistos que no pasan el filtro de rentabilidad (se guardan, no se publican). */
  noRentables: number;
  error?: string;
  /** Forma de la respuesta del proveedor si no llegó nada válido. */
  diagnostico?: string;
}

@Injectable()
export class SincronizacionService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SincronizacionService.name);
  private readonly enCurso = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly proveedores: ProveedoresService,
    private readonly ajustes: AjustesService,
    private readonly imagenes: ImagenesService,
  ) {}

  /** Con la base vacía (primer arranque, local) se carga el catálogo ya. */
  async onApplicationBootstrap() {
    if (process.env.SINCRONIZAR_AL_ARRANCAR === 'false') return;
    await this.asegurarBase();
    await this.desactivarEjemploEnProduccion();
    // Casos graves (ejemplo, vapeo...): fuera de la tienda desde el arranque
    await this.revisarOcultos().catch((e) => this.logger.error(`No se pudieron revisar los ocultos: ${(e as Error).message}`));
    const hay = await this.prisma.producto.count();
    if (hay === 0) {
      this.logger.log('Catálogo vacío: primera sincronización');
      void this.sincronizarTodos();
    }
  }

  /** Categorías y proveedores: filas fijas que el resto da por existentes. */
  async asegurarBase() {
    // El árbol: primero las principales y luego sus subcategorías (padreId)
    for (const [orden, c] of ARBOL.entries()) {
      await this.prisma.categoria.upsert({
        where: { id: c.id },
        update: { nombre: c.nombre, color: c.color, orden, padreId: null },
        create: { id: c.id, nombre: c.nombre, color: c.color, orden },
      });
    }
    for (const c of ARBOL) {
      for (const [orden, sub] of c.subcategorias.entries()) {
        const fila = { nombre: sub.nombre, color: c.color, orden, padreId: c.id };
        await this.prisma.categoria.upsert({ where: { id: sub.id }, update: fila, create: { id: sub.id, ...fila } });
      }
    }
    for (const a of this.proveedores.todos()) {
      await this.prisma.proveedor.upsert({
        where: { id: a.id },
        update: {},
        create: { id: a.id, nombre: a.nombre, ...a.envioPorDefecto },
      });
    }
  }

  /**
   * Un proveedor sin clave (modo ejemplo) se desactiva en producción: no
   * sincroniza ni sale en los envíos de la tienda. Cuando tenga clave, se
   * vuelve a activar desde /admin (PUT /api/admin/proveedores/:id {"activo": true}).
   */
  async desactivarEjemploEnProduccion() {
    if (!esProduccion()) return;
    for (const a of this.proveedores.todos()) {
      if (a.modo !== 'ejemplo') continue;
      const r = await this.prisma.proveedor.updateMany({ where: { id: a.id, activo: true }, data: { activo: false } });
      if (r.count) this.logger.warn(`${a.id} está en modo ejemplo (sin clave): desactivado en producción`);
    }
  }

  @Cron(process.env.SINCRONIZACION_DROPEA_CRON || '0 15 */4 * * *', { name: 'sync-dropea' })
  cronDropea() {
    return this.sincronizar('dropea');
  }

  @Cron(process.env.SINCRONIZACION_BIGBUY_CRON || '0 30 5 * * *', { name: 'sync-bigbuy' })
  cronBigBuy() {
    return this.sincronizar('bigbuy');
  }

  async sincronizarTodos(): Promise<ResumenSincronizacion[]> {
    const salida: ResumenSincronizacion[] = [];
    for (const a of this.proveedores.todos()) salida.push(await this.sincronizar(a.id));
    return salida;
  }

  async sincronizar(id: IdProveedor): Promise<ResumenSincronizacion> {
    const adaptador = this.proveedores.de(id);
    const resumen: ResumenSincronizacion = {
      proveedor: id,
      modo: adaptador.modo,
      vistos: 0,
      creados: 0,
      actualizados: 0,
      desactivados: 0,
      noRentables: 0,
    };
    if (this.enCurso.has(id)) {
      return { ...resumen, error: 'Ya hay una sincronización en curso de este proveedor.' };
    }
    const proveedor = await this.prisma.proveedor.findUnique({ where: { id } });
    if (proveedor && !proveedor.activo) return { ...resumen, error: 'Proveedor desactivado.' };
    // Sin clave, el adaptador da su catálogo de ejemplo: en producción no se
    // guarda (no se puede enviar y sus valoraciones son inventadas)
    if (adaptador.modo === 'ejemplo' && esProduccion()) {
      return { ...resumen, error: 'Proveedor sin clave (modo ejemplo): en producción no se sincroniza.' };
    }

    this.enCurso.add(id);
    const registro = await this.prisma.sincronizacion.create({ data: { proveedorId: id, modo: adaptador.modo } });
    const inicio = registro.inicio;
    try {
      await this.recorrer(adaptador, proveedor?.margenPct ?? null, resumen);
      // Pasada completa: lo que no se ha visto ya no está en el proveedor.
      const fuera = await this.prisma.producto.updateMany({
        where: { proveedorId: id, activo: true, vistoEn: { lt: inicio } },
        data: { activo: false },
      });
      resumen.desactivados = fuera.count;
      const diag = (adaptador as { diagnostico?: string }).diagnostico;
      if (resumen.vistos === 0 && diag) resumen.diagnostico = diag;
      await this.prisma.proveedor.update({ where: { id }, data: { ultimaSincronizacion: new Date() } });
      await this.revisarOcultos({ proveedorId: id });
    } catch (e) {
      resumen.error = (e as Error).message;
      this.logger.error(`Sincronización de ${id} fallida: ${resumen.error}`);
    } finally {
      this.enCurso.delete(id);
      await this.prisma.sincronizacion.update({
        where: { id: registro.id },
        data: {
          vistos: resumen.vistos,
          creados: resumen.creados,
          actualizados: resumen.actualizados,
          desactivados: resumen.desactivados,
          noRentables: resumen.noRentables,
          error: resumen.error ?? null,
          fin: new Date(),
        },
      });
    }
    this.logger.log(
      `Sincronizado ${id} (${resumen.modo}): ${resumen.vistos} vistos, ${resumen.creados} nuevos, ` +
        `${resumen.actualizados} actualizados, ${resumen.desactivados} desactivados, ` +
        `${resumen.noRentables} sin publicar por rentabilidad`,
    );
    return resumen;
  }

  private async recorrer(a: AdaptadorProveedor, margenProveedor: number | null, r: ResumenSincronizacion) {
    const ajustes = await this.ajustes.leer();
    const reglas = reglasRentabilidad(ajustes);
    const gruposVistos = new Set<string>();
    const ahora = new Date();

    for await (const pagina of a.catalogo()) {
      for (const p of pagina) {
        r.vistos++;
        const existente = await this.prisma.producto.findUnique({
          where: { proveedorId_refProveedor: { proveedorId: a.id, refProveedor: p.refProveedor } },
          select: { id: true, margenPct: true, publicarSiempre: true, imagenesRotas: true, categoriaManualId: true, subcategoriaManualId: true, pvpMinimoCent: true },
        });
        const regla = {
          margenPct: margenAplicable(ajustes.margenPct, margenProveedor, existente?.margenPct),
          margenMinCent: ajustes.margenMinCent,
          terminacionCent: ajustes.terminacionCent,
        };
        // Con el IVA real del proveedor: el 38 (0 %) sale más barato
        // Con el precio mínimo propio (si se incorporó a mano). Sin tachado nunca:
        // el PVR del proveedor se guarda solo para uso interno (precios.ts)
        const { pvpCent, descuentoPct, pvrCent } = precioDeProducto(
          p.costeCent,
          p.pvrCent,
          regla,
          { ivaProveedorPct: p.ivaProveedorPct, ivaDeducible: ajustes.ivaDeducible, minimos: reglas },
          existente?.pvpMinimoCent,
        );
        const rentable = evaluarRentabilidad(
          { pvpCent, costeCent: p.costeCent, publicarSiempre: existente?.publicarSiempre, ivaProveedorPct: p.ivaProveedorPct },
          reglas,
        );
        if (!rentable.publicable) r.noRentables++;
        const principal = p.grupo ? !gruposVistos.has(p.grupo) : true;
        if (p.grupo) gruposVistos.add(p.grupo);

        // Las rotas que ya conocíamos y siguen en la galería (la tarea de
        // imágenes marca las nuevas); conImagen = le queda alguna que se vea
        const imagenesRotas = (existente?.imagenesRotas ?? []).filter((u) => p.imagenes.includes(u));
        const conImagen = imagenesVisibles({ imagenes: p.imagenes, imagenesRotas }).length > 0;
        const cat = categoriaFinal(p, existente);
        const datos = {
          subproveedor: p.subproveedor ?? null,
          grupo: p.grupo ?? null,
          principal,
          opcion: p.opcion ? sinProveedor(p.opcion) : null,
          ...cat,
          // Lo que ve el cliente: sin proveedor, sin marca de vendedor ni coletillas
          nombre: nombreParaCliente(p.nombre),
          nombreProveedor: p.nombre,
          // Sin HTML y sin secciones para vendedores (catalogo/descripcion.ts)
          descripcion: descripcionParaGuardar(p.descripcion ?? '', p.nombre),
          imagenes: p.imagenes,
          imagenesRotas,
          conImagen,
          ean: p.ean ?? null,
          costeCent: p.costeCent,
          pvrCent,
          pvpCent,
          descuentoPct,
          stock: Math.max(0, p.stock),
          // Sin peso ni medidas útiles del proveedor: 500 g y "para revisar"
          pesoGramos: p.pesoGramos ?? 500,
          pesoSinDato: p.pesoGramos === undefined,
          ivaProveedorPct: p.ivaProveedorPct ?? null,
          plazoMinDias: p.plazoMinDias ?? 1,
          plazoMaxDias: p.plazoMaxDias ?? 3,
          activo: true,
          publicable: rentable.publicable,
          motivoNoPublicable: rentable.motivo,
          vistoEn: ahora,
        };
        if (existente) {
          // La nota y las opiniones ya no se pisan: salen de nuestras reseñas
          // (curacion/resenas.service.ts).
          await this.prisma.producto.update({ where: { id: existente.id }, data: datos });
          r.actualizados++;
        } else {
          // El id se elige aquí para fijar ya su URL limpia (catalogo/slug.ts)
          const id = randomUUID();
          await this.prisma.producto.create({
            data: {
              ...datos,
              id,
              slug: slugDeProducto(datos.nombre, id),
              proveedorId: a.id,
              refProveedor: p.refProveedor,
              ...(p.valoracion !== undefined ? { valoracion: p.valoracion } : {}),
              ...(p.opiniones !== undefined ? { opiniones: p.opiniones } : {}),
            },
          });
          r.creados++;
        }
        // Las de Dropea se copian a nuestro bucket (si lo hay), primero la de los listados
        await this.imagenes.registrar(p.imagenes, principal && rentable.publicable);
      }
    }
  }

  /**
   * Vuelve a poner precio a todo con los ajustes actuales, sin llamar a los
   * proveedores, y vuelve a pasar el filtro de rentabilidad. Se usa al cambiar
   * el margen o los umbrales desde el panel. `where`: solo esos productos
   * (p. ej. las variantes de un grupo que se acaba de incorporar).
   */
  async recalcularPrecios(where?: Prisma.ProductoWhereInput): Promise<number> {
    const ajustes = await this.ajustes.leer();
    const reglas = reglasRentabilidad(ajustes);
    const proveedores = new Map(
      (await this.prisma.proveedor.findMany()).map((p) => [p.id, p.margenPct]),
    );
    const productos = await this.prisma.producto.findMany({
      ...(where ? { where } : {}),
      select: {
        id: true,
        costeCent: true,
        pvrCent: true,
        margenPct: true,
        proveedorId: true,
        publicarSiempre: true,
        ivaProveedorPct: true,
        pvpMinimoCent: true,
      },
    });
    for (const p of productos) {
      const precio = precioDeProducto(p.costeCent, p.pvrCent, {
        margenPct: margenAplicable(ajustes.margenPct, proveedores.get(p.proveedorId), p.margenPct),
        margenMinCent: ajustes.margenMinCent,
        terminacionCent: ajustes.terminacionCent,
      }, { ivaProveedorPct: p.ivaProveedorPct, ivaDeducible: ajustes.ivaDeducible, minimos: reglas }, p.pvpMinimoCent);
      const rentable = evaluarRentabilidad(
        { pvpCent: precio.pvpCent, costeCent: p.costeCent, publicarSiempre: p.publicarSiempre, ivaProveedorPct: p.ivaProveedorPct },
        reglas,
      );
      await this.prisma.producto.update({
        where: { id: p.id },
        // pvrCent no se toca aquí (el que guardó la sincronización; uso interno)
        data: {
          pvpCent: precio.pvpCent,
          descuentoPct: precio.descuentoPct,
          publicable: rentable.publicable,
          motivoNoPublicable: rentable.motivo,
        },
      });
    }
    // El precio o "publicar aunque no pase" pueden cambiar si está fuera de mercado
    await this.revisarOcultos(where);
    return productos.length;
  }

  /**
   * Oculta los casos graves (curacion/ocultar.ts) y devuelve a la tienda los
   * que ya no lo son. Solo toca `oculto` y `motivoOculto`: nunca borra ni
   * retira. Se llama al arrancar, tras cada sincronización y cuando el admin
   * cambia algo que influye (publicar aunque no pase, precio de mercado).
   */
  async revisarOcultos(where?: Prisma.ProductoWhereInput): Promise<{ ocultos: number; cambiados: number }> {
    const enEjemplo = new Set<string>(this.proveedores.todos().filter((a) => a.modo === 'ejemplo').map((a) => a.id));
    const ctxBase = { produccion: esProduccion() };
    // Siempre todo el catálogo activo: los duplicados se miran entre fichas.
    // `where` solo limita qué filas se actualizan.
    const filas = await this.prisma.producto.findMany({
      where: { activo: true },
      select: {
        id: true, grupo: true, principal: true, proveedorId: true, refProveedor: true, nombre: true, nombreProveedor: true,
        publicarSiempre: true, pvpCent: true, precioMercadoCent: true, precioMercadoFuente: true, oculto: true, motivoOculto: true,
        imagenes: true, imagenesRotas: true, descripcion: true, publicable: true, retirado: true,
      },
    });
    const tocar = where ? new Set((await this.prisma.producto.findMany({ where, select: { id: true } })).map((p) => p.id)) : null;
    const claveDe = (p: { grupo: string | null; id: string }) => p.grupo ?? p.id;

    // Por producto (la variante principal manda): fotos, descripción y huella
    const principales = new Map<string, (typeof filas)[number]>();
    for (const p of filas) if (p.principal || !principales.has(claveDe(p))) principales.set(claveDe(p), p);
    const origenes = [...principales.values()].map((p) => origenDeGuardada(imagenPrincipal(p) ?? '')).filter((o): o is string => !!o);
    const huellas = new Map(
      (await this.prisma.imagen.findMany({ where: { clave: { in: origenes }, huella: { not: null } }, select: { clave: true, huella: true } })).map(
        (i) => [i.clave, i.huella],
      ),
    );
    // Duplicados evidentes solo entre lo que de verdad estaría a la venta
    const { ocultar: duplicados } = analizarDuplicados(
      [...principales.entries()]
        .filter(([, p]) => p.publicable && !p.retirado && !p.publicarSiempre)
        .map(([clave, p]) => ({ clave, nombre: p.nombre, pvpCent: p.pvpCent, huella: huellas.get(origenDeGuardada(imagenPrincipal(p) ?? '') ?? '') ?? null })),
    );
    const porProducto = new Map(
      [...principales.entries()].map(([clave, p]) => [
        clave,
        {
          fotosVisibles: imagenesVisibles(p).length,
          descripcionVacia: descripcionPobre(descripcionParaMostrar(p.descripcion ?? '', p.nombre), p.nombre) === 'vacia',
          duplicadoDe: duplicados.get(clave) ?? null,
          publicarSiempre: p.publicarSiempre,
        },
      ]),
    );

    let ocultos = 0;
    let cambiados = 0;
    for (const p of filas) {
      const ficha = porProducto.get(claveDe(p));
      const motivo = motivoOcultar(
        { ...p, ...ficha, publicarSiempre: p.publicarSiempre || !!ficha?.publicarSiempre },
        { ...ctxBase, adaptadorEnEjemplo: enEjemplo.has(p.proveedorId) },
      );
      if (motivo) ocultos++;
      if (tocar && !tocar.has(p.id)) continue;
      if (!!motivo === !!p.oculto && (motivo ?? null) === (p.motivoOculto ?? null)) continue;
      await this.prisma.producto.update({ where: { id: p.id }, data: { oculto: !!motivo, motivoOculto: motivo } });
      cambiados++;
    }
    if (cambiados) this.logger.log(`Casos graves: ${ocultos} ocultos (${cambiados} cambios)`);
    return { ocultos, cambiados };
  }

}

export function reglasRentabilidad(a: {
  filtroRentabilidad: boolean;
  pvpMinimoCent: number;
  beneficioMinimoCent: number;
  margenNetoMinimoPct: number;
  ivaDeducible: boolean;
}): ReglasRentabilidad {
  return {
    filtroRentabilidad: a.filtroRentabilidad,
    pvpMinimoCent: a.pvpMinimoCent,
    beneficioMinimoCent: a.beneficioMinimoCent,
    margenNetoMinimoPct: a.margenNetoMinimoPct,
    ivaDeducible: a.ivaDeducible,
  };
}

/**
 * La categoría que se guarda: la manual del admin si la hay (la sincronización
 * nunca la pisa) y, si no, la automática del adaptador (proveedores/categorias.ts).
 */
export function categoriaFinal(
  p: { nombre: string; categoriaId: string; subcategoriaId?: string | null; categoriaDudosa?: boolean; categoriaProveedor?: string },
  manual?: { categoriaManualId: string | null; subcategoriaManualId: string | null } | null,
) {
  const auto = esCategoria(p.categoriaId) ? p.categoriaId : 'otros';
  // Si el adaptador no trae subcategoría (catálogo de ejemplo), por el nombre
  const subPropuesta = p.subcategoriaId !== undefined ? p.subcategoriaId : clasificar(p.nombre).subcategoriaId;
  const autoSub = subPropuesta && categoriaDeSub(subPropuesta) === auto ? subPropuesta : null;
  const base = { categoriaProveedor: p.categoriaProveedor ?? null };
  if (manual?.categoriaManualId && esCategoria(manual.categoriaManualId)) {
    const cat = manual.categoriaManualId;
    const sub = manual.subcategoriaManualId && categoriaDeSub(manual.subcategoriaManualId) === cat
      ? manual.subcategoriaManualId
      : (() => {
          const s = clasificar(p.nombre).subcategoriaId;
          return s && categoriaDeSub(s) === cat ? s : null;
        })();
    return { ...base, categoriaId: cat, subcategoriaId: sub, categoriaDudosa: false };
  }
  return { ...base, categoriaId: auto, subcategoriaId: autoSub, categoriaDudosa: !!p.categoriaDudosa };
}

const esProduccion = () => process.env.NODE_ENV === 'production';
