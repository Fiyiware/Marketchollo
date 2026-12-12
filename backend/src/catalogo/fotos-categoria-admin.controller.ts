// Fotos de categoría desde el panel (/admin → Fotos de categorías, cabecera
// x-admin-token): ver cuál sale y las posibles (con su aspecto: limpia,
// infografía o sin medir) y fijar una a mano, que gana sobre la automática.
import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Put, UseGuards } from '@nestjs/common';
import { IsInt, IsOptional, IsUUID, Max, Min, ValidateIf } from 'class-validator';
import { AdminGuard } from '../common/admin.guard';
import { imagenParaCliente, origenDeGuardada } from '../imagenes/rutas';
import { PrismaService } from '../prisma/prisma.service';
import { CatalogoService } from './catalogo.service';

export class FotoCategoriaDto {
  // null: volver a la automática
  @ValidateIf((_, v) => v !== null) @IsUUID() productoId!: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(100) indice?: number;
}

@Controller('admin/categorias')
@UseGuards(AdminGuard)
export class AdminFotosCategoriaController {
  constructor(
    private readonly catalogo: CatalogoService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('fotos')
  async ver() {
    const categorias = await this.catalogo.categorias();
    const { manuales, listas } = await this.catalogo.candidatasCategorias(categorias.map((c) => c.id));
    return categorias.map((c) => ({
      id: c.id,
      nombre: c.nombre,
      color: c.color,
      // La que se ve ahora en la tienda (puede tardar hasta 6 h en cambiar sola; al fijar, al momento)
      imagen: c.imagen,
      manual: imagenParaCliente(manuales.get(c.id), true),
      candidatas: (listas.get(c.id) ?? []).map((x) => ({
        productoId: x.productoId,
        nombre: x.nombre,
        indice: x.indice,
        imagen: imagenParaCliente(x.guardada, true),
        texto: x.texto,
        aspecto: x.aspecto,
      })),
    }));
  }

  @Put(':id/foto')
  async fijar(@Param('id') id: string, @Body() dto: FotoCategoriaDto) {
    const cat = await this.prisma.categoria.findUnique({ where: { id }, select: { id: true } });
    if (!cat) throw new NotFoundException('Esa categoría no existe.');
    let fotoManual: string | null = null;
    if (dto.productoId) {
      const p = await this.prisma.producto.findUnique({ where: { id: dto.productoId }, select: { imagenes: true } });
      if (!p) throw new NotFoundException('Ese producto no existe.');
      const g = p.imagenes[dto.indice ?? 0];
      if (!g || !origenDeGuardada(g)) throw new BadRequestException('Esa imagen no existe en el producto.');
      fotoManual = g;
    }
    await this.prisma.categoria.update({ where: { id }, data: { fotoManual } });
    this.catalogo.vaciarFotosCategorias();
    return { id, manual: imagenParaCliente(fotoManual, true) };
  }
}
