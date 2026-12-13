// /api/redes (público): lo que pinta la página «enlace en la bio».
// /api/admin/redes (x-admin-token): la lista de productos de los posts.
//   GET    → la lista con el estado de cada uno
//   POST   { producto, posicion? } → añade uno (arriba por defecto: el post de hoy)
//   PUT    { productos: [...] }    → cambia la lista entera, en ese orden
//   DELETE /:producto              → lo quita
// `producto` vale con el enlace de la ficha, el slug o el UUID.
import { Body, Controller, Delete, Get, Headers, HttpCode, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ArrayMaxSize, IsArray, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { AdminGuard } from '../common/admin.guard';
import { MAX_REDES } from './redes';
import { RedesService } from './redes.service';

export class AnadirRedesDto {
  @IsString() @MaxLength(500) producto!: string;
  @IsOptional() @IsIn(['principio', 'final']) posicion?: 'principio' | 'final';
}

export class ReemplazarRedesDto {
  @IsArray() @ArrayMaxSize(MAX_REDES) @IsString({ each: true }) @MaxLength(500, { each: true }) productos!: string[];
}

@Controller('redes')
export class RedesController {
  constructor(private readonly redes: RedesService) {}

  // ref: document.referrer de la página (el Referer de esta llamada es nuestra web)
  @Get()
  pagina(
    @Query('from') from?: string,
    @Query('ref') ref?: string,
    @Query('utm_campaign') campaign?: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.redes.pagina({ from: from?.slice(0, 40), referer: ref?.slice(0, 500), userAgent: userAgent?.slice(0, 500), campaign: campaign?.slice(0, 200) });
  }
}

@Controller('admin/redes')
@UseGuards(AdminGuard)
export class AdminRedesController {
  constructor(private readonly redes: RedesService) {}

  @Get()
  ver() {
    return this.redes.verAdmin();
  }

  @Post()
  @HttpCode(200)
  anadir(@Body() dto: AnadirRedesDto) {
    return this.redes.anadir(dto.producto, dto.posicion);
  }

  @Put()
  reemplazar(@Body() dto: ReemplazarRedesDto) {
    return this.redes.reemplazar(dto.productos);
  }

  @Delete(':producto')
  quitar(@Param('producto') producto: string) {
    return this.redes.quitar(producto);
  }
}
