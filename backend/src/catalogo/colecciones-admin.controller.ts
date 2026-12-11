// Colecciones de temporada desde el panel (cabecera x-admin-token). Sin
// pantalla: se usa una vez por temporada con el JSON de la selección
// (docs/colecciones.md).
import { Body, Controller, Get, Param, Put, UseGuards } from '@nestjs/common';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsInt, IsOptional, IsString, MaxLength, Min, ValidateNested } from 'class-validator';
import { AdminGuard } from '../common/admin.guard';
import { ColeccionesService, MAX_POR_COLECCION } from './colecciones.service';

export class ElementoColeccionDto {
  // Slug de la URL (/producto/{slug}) o UUID
  @IsString() @MaxLength(200) slug!: string;
  @IsString() @MaxLength(40) seccion!: string;
  // Opcional: puesto dentro de la sección (si no, el orden de la lista)
  @IsOptional() @IsInt() @Min(0) orden?: number;
}

export class ReemplazarColeccionDto {
  @IsArray() @ArrayMaxSize(MAX_POR_COLECCION) @ValidateNested({ each: true }) @Type(() => ElementoColeccionDto) productos!: ElementoColeccionDto[];
}

@Controller('admin/colecciones')
@UseGuards(AdminGuard)
export class AdminColeccionesController {
  constructor(private readonly colecciones: ColeccionesService) {}

  @Get(':id')
  ver(@Param('id') id: string) {
    return this.colecciones.verAdmin(id);
  }

  /** Cambia la lista entera de la colección por esta, en este orden. */
  @Put(':id/productos')
  reemplazar(@Param('id') id: string, @Body() dto: ReemplazarColeccionDto) {
    return this.colecciones.reemplazar(id, dto.productos);
  }
}
