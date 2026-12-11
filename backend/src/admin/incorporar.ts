// Incorporar a mano productos que el filtro deja fuera solo por el precio
// mínimo (9,90 €): se les fija un «precio mínimo propio» (Producto.pvpMinimoCent)
// y, si se pide, su categoría y una colección de temporada.
//
// No es saltarse el filtro: con el precio nuevo se vuelve a pasar (9,90 € /
// 2 € / 15 %) y si no llega, sigue sin publicarse. La respuesta dice, por
// grupo, el precio, el beneficio y si se publica, para revisarlo antes de dar
// nada por bueno. Ver docs/curacion-catalogo.md.
import { BadRequestException, Injectable } from '@nestjs/common';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsOptional, IsString, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { ColeccionesService } from '../catalogo/colecciones.service';
import { configDe } from '../catalogo/colecciones';
import { AjustesService } from '../common/ajustes.service';
import { margenNeto } from '../curacion/rentabilidad';
import { PrismaService } from '../prisma/prisma.service';
import { esCategoria } from '../proveedores/categorias';
import { SincronizacionService } from '../sincronizacion/sincronizacion.service';
import { subDe } from './categorias-admin';

export class ColeccionIncorporarDto {
  @IsString() @MaxLength(40) id!: string;
  @IsString() @MaxLength(40) seccion!: string;
}

export class IncorporarDto {
  // Grupos del producto ("dropea-13638"): se aplica a todas sus variantes
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100) @IsString({ each: true }) @MaxLength(80, { each: true }) grupos!: string[];
  // Precio mínimo propio con IVA, en céntimos (990 = 9,90 €). null lo quita.
  @IsOptional() @IsInt() @Min(1) @Max(100_000) pvpMinimoCent?: number | null;
  @IsOptional() @IsString() @MaxLength(60) categoriaManualId?: string;
  @IsOptional() @IsString() @MaxLength(120) subcategoriaManualId?: string;
  @IsOptional() @ValidateNested() @Type(() => ColeccionIncorporarDto) coleccion?: ColeccionIncorporarDto;
}

export interface ResultadoGrupo {
  grupo: string;
  nombre: string;
  variantes: number;
  publicable: boolean;
  pvpCent: number;
  beneficioCent: number;
  // 0.43 = 43 %
  margenNetoPct: number;
  motivoNoPublicable: string | null;
  enColeccion: boolean;
}

@Injectable()
export class IncorporarService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ajustes: AjustesService,
    private readonly sincronizacion: SincronizacionService,
    private readonly colecciones: ColeccionesService,
  ) {}

  async incorporar(d: IncorporarDto) {
    if (d.pvpMinimoCent === undefined && !d.categoriaManualId && !d.coleccion) {
      throw new BadRequestException('Indica pvpMinimoCent, categoriaManualId o coleccion.');
    }
    // Todo se valida antes de tocar nada
    let sub: string | null | undefined;
    if (d.categoriaManualId) {
      if (!esCategoria(d.categoriaManualId)) throw new BadRequestException(`No existe la categoría «${d.categoriaManualId}».`);
      sub = subDe(d.categoriaManualId, d.subcategoriaManualId);
      if (sub === undefined) throw new BadRequestException(`«${d.subcategoriaManualId}» no es una subcategoría de «${d.categoriaManualId}».`);
    }
    if (d.coleccion) {
      const c = configDe(d.coleccion.id);
      if (!c) throw new BadRequestException(`No existe la colección «${d.coleccion.id}».`);
      if (!c.secciones.some((s) => s.id === d.coleccion!.seccion)) {
        throw new BadRequestException(`Sección no válida: ${d.coleccion.seccion}. Valen: ${c.secciones.map((s) => s.id).join(', ')}.`);
      }
    }

    const grupos = [...new Set(d.grupos.map((g) => g.trim()).filter(Boolean))];
    const existentes = await this.prisma.producto.groupBy({ by: ['grupo'], where: { grupo: { in: grupos } }, _count: { _all: true } });
    const encontrados = existentes.map((e) => e.grupo).filter((g): g is string => !!g);
    const noEncontrados = grupos.filter((g) => !encontrados.includes(g));
    if (!encontrados.length) return { grupos: [] as ResultadoGrupo[], noEncontrados };

    // Todas las variantes de cada grupo, y solo esas
    const where = { grupo: { in: encontrados } };
    await this.prisma.producto.updateMany({
      where,
      data: {
        ...(d.pvpMinimoCent !== undefined ? { pvpMinimoCent: d.pvpMinimoCent } : {}),
        // La manual: la sincronización no la pisa
        ...(d.categoriaManualId
          ? { categoriaManualId: d.categoriaManualId, subcategoriaManualId: sub ?? null, categoriaId: d.categoriaManualId, subcategoriaId: sub ?? null, categoriaDudosa: false }
          : {}),
      },
    });
    // Precio y filtro de nuevo, solo para estos grupos
    await this.sincronizacion.recalcularPrecios(where);

    const filas = await this.prisma.producto.findMany({
      where,
      select: { id: true, grupo: true, principal: true, nombre: true, pvpCent: true, costeCent: true, ivaProveedorPct: true, publicable: true, motivoNoPublicable: true },
    });
    const principales = encontrados.map((g) => filas.find((f) => f.grupo === g && f.principal) ?? filas.find((f) => f.grupo === g)!);

    if (d.coleccion) await this.colecciones.anadir(d.coleccion.id, principales.map((p) => p.id), d.coleccion.seccion);

    const { ivaDeducible } = await this.ajustes.leer();
    const resultado: ResultadoGrupo[] = principales.map((p) => {
      const m = margenNeto(p.pvpCent, p.costeCent, ivaDeducible, p.ivaProveedorPct);
      return {
        grupo: p.grupo!,
        nombre: p.nombre,
        variantes: filas.filter((f) => f.grupo === p.grupo).length,
        publicable: p.publicable,
        pvpCent: p.pvpCent,
        beneficioCent: m.beneficioCent,
        margenNetoPct: Math.round(m.margenNetoPct * 1000) / 1000,
        motivoNoPublicable: p.motivoNoPublicable,
        enColeccion: !!d.coleccion,
      };
    });
    return { grupos: resultado, noEncontrados };
  }
}
