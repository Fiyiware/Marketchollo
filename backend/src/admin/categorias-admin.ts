// Categorías desde el panel: ver el árbol, fijar la categoría de un producto
// a mano (la sincronización ya no la pisa), quitarla (vuelve la automática),
// cambiarla en bloque e importar una propuesta en CSV
// (id,categoria,subcategoria: el formato de la auditoría del catálogo).
import { BadRequestException, Body, Controller, Get, HttpCode, Injectable, Param, ParseUUIDPipe, Post, Put, UseGuards } from '@nestjs/common';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsOptional, IsString, IsUUID, MaxLength, ValidateNested } from 'class-validator';
import { AdminGuard } from '../common/admin.guard';
import { PrismaService } from '../prisma/prisma.service';
import { ARBOL, categoriaDeSub, clasificar, esCategoria, normalizar } from '../proveedores/categorias';

export class CategoriaProductoDto {
  // null = quitar la manual y volver a la automática
  @IsOptional() @IsString() @MaxLength(60) categoriaId?: string | null;
  @IsOptional() @IsString() @MaxLength(60) subcategoriaId?: string | null;
}

export class CategoriaEnBloqueDto extends CategoriaProductoDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @IsUUID('all', { each: true }) ids!: string[];
}

export class FilaImportacion {
  @IsString() @MaxLength(60) id!: string;
  @IsString() @MaxLength(60) categoria!: string;
  @IsOptional() @IsString() @MaxLength(120) subcategoria?: string;
}

export class ImportacionDto {
  @IsArray() @ArrayMaxSize(500) @ValidateNested({ each: true }) @Type(() => FilaImportacion) filas!: FilaImportacion[];
}

/**
 * Una subcategoría por su id ('hogar-cocina') o por su nombre ("Cocina y
 * menaje"), dentro de la categoría dada. null si viene vacía; undefined si no existe.
 */
export function subDe(categoriaId: string, sub: string | null | undefined): string | null | undefined {
  if (!sub?.trim()) return null;
  if (categoriaDeSub(sub) === categoriaId) return sub;
  const c = ARBOL.find((x) => x.id === categoriaId);
  return c?.subcategorias.find((s) => normalizar(s.nombre) === normalizar(sub.trim()))?.id;
}

@Injectable()
export class CategoriasAdminService {
  constructor(private readonly prisma: PrismaService) {}

  arbol() {
    return ARBOL.map((c) => ({ id: c.id, nombre: c.nombre, color: c.color, subcategorias: c.subcategorias }));
  }

  /** Fija (o quita, con categoriaId null) la categoría de estos productos y de todas sus variantes. */
  async fijar(ids: string[], categoriaId: string | null | undefined, subcategoriaId: string | null | undefined) {
    const productos = await this.prisma.producto.findMany({ where: { id: { in: ids } }, select: { id: true, grupo: true } });
    if (!productos.length) throw new BadRequestException('No hay productos con esos ids.');
    const grupos = [...new Set(productos.map((p) => p.grupo).filter((g): g is string => !!g))];
    const where = { OR: [{ id: { in: productos.map((p) => p.id) } }, ...(grupos.length ? [{ grupo: { in: grupos } }] : [])] };

    if (!categoriaId) {
      // Vuelve la automática, recalculada ya con lo que sabemos del proveedor
      const filas = await this.prisma.producto.findMany({ where, select: { id: true, nombre: true, nombreProveedor: true, categoriaProveedor: true } });
      for (const f of filas) {
        const c = clasificar(f.nombreProveedor ?? f.nombre, f.categoriaProveedor);
        await this.prisma.producto.update({
          where: { id: f.id },
          data: { categoriaManualId: null, subcategoriaManualId: null, categoriaId: c.categoriaId, subcategoriaId: c.subcategoriaId, categoriaDudosa: c.dudosa },
        });
      }
      return { productos: filas.length };
    }
    if (!esCategoria(categoriaId)) throw new BadRequestException(`No existe la categoría «${categoriaId}».`);
    const sub = subDe(categoriaId, subcategoriaId);
    if (sub === undefined) throw new BadRequestException(`«${subcategoriaId}» no es una subcategoría de «${categoriaId}».`);
    const r = await this.prisma.producto.updateMany({
      where,
      data: { categoriaManualId: categoriaId, subcategoriaManualId: sub, categoriaId, subcategoriaId: sub, categoriaDudosa: false },
    });
    return { productos: r.count };
  }

  /** Aplica filas id,categoria,subcategoria como categoría manual. Lo que no encaja se devuelve sin aplicar. */
  async importar(filas: FilaImportacion[]) {
    const r = { aplicadas: 0, productos: 0, noEncontrados: [] as string[], invalidas: [] as string[] };
    for (const f of filas) {
      const cat = f.categoria.trim();
      const sub = esCategoria(cat) ? subDe(cat, f.subcategoria) : undefined;
      if (!esCategoria(cat) || sub === undefined) {
        r.invalidas.push(`${f.id}: ${f.categoria}${f.subcategoria ? ` / ${f.subcategoria}` : ''}`);
        continue;
      }
      if (!/^[0-9a-f-]{36}$/i.test(f.id) || !(await this.prisma.producto.findUnique({ where: { id: f.id }, select: { id: true } }))) {
        r.noEncontrados.push(f.id);
        continue;
      }
      const hecho = await this.fijar([f.id], cat, sub);
      r.aplicadas++;
      r.productos += hecho.productos;
    }
    return r;
  }

  /**
   * Recalcula la automática de todos los que no tienen manual, con el nombre
   * y la categoría del proveedor que ya tenemos (sin llamar al proveedor).
   */
  async reclasificar() {
    const filas = await this.prisma.producto.findMany({
      where: { categoriaManualId: null },
      select: { id: true, nombre: true, nombreProveedor: true, categoriaProveedor: true, categoriaId: true, subcategoriaId: true, categoriaDudosa: true },
    });
    let cambiados = 0;
    for (const f of filas) {
      const c = clasificar(f.nombreProveedor ?? f.nombre, f.categoriaProveedor);
      // Sin regla por nombre y aún sin la categoría del proveedor (antes de la
      // primera sincronización con este cambio): mejor dejar la que tiene
      if (c.origen === 'ninguno' && !f.categoriaProveedor) continue;
      if (c.categoriaId === f.categoriaId && c.subcategoriaId === f.subcategoriaId && c.dudosa === f.categoriaDudosa) continue;
      await this.prisma.producto.update({
        where: { id: f.id },
        data: { categoriaId: c.categoriaId, subcategoriaId: c.subcategoriaId, categoriaDudosa: c.dudosa },
      });
      cambiados++;
    }
    return { revisados: filas.length, cambiados };
  }
}

@Controller('admin')
@UseGuards(AdminGuard)
export class AdminCategoriasController {
  constructor(private readonly categorias: CategoriasAdminService) {}

  @Get('categorias')
  arbol() {
    return this.categorias.arbol();
  }

  @Put('productos/:id/categoria')
  fijar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CategoriaProductoDto) {
    return this.categorias.fijar([id], dto.categoriaId, dto.subcategoriaId);
  }

  @Post('productos/categoria')
  @HttpCode(200)
  enBloque(@Body() dto: CategoriaEnBloqueDto) {
    return this.categorias.fijar(dto.ids, dto.categoriaId, dto.subcategoriaId);
  }

  @Post('categorias/importar')
  @HttpCode(200)
  importar(@Body() dto: ImportacionDto) {
    return this.categorias.importar(dto.filas);
  }

  @Post('categorias/reclasificar')
  @HttpCode(200)
  reclasificar() {
    return this.categorias.reclasificar();
  }
}
