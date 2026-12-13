// POST /api/visitas: la web apunta que alguien ha entrado con UTM (enlace de
// la bio, anuncios...). Público y sin cuenta; con un tope por IP.
// GET /api/admin/origenes: pedidos por origen para /admin → Rendimiento.
import { Body, Controller, Get, HttpCode, Post, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { AdminGuard } from '../common/admin.guard';
import { OrigenService } from './origen.service';

export class VisitaDto {
  @IsString() @MaxLength(500) ruta!: string;
  @IsOptional() @IsString() @MaxLength(200) utmSource?: string;
  @IsOptional() @IsString() @MaxLength(200) utmMedium?: string;
  @IsOptional() @IsString() @MaxLength(200) utmCampaign?: string;
  @IsOptional() @IsString() @MaxLength(200) utmContent?: string;
}

@Controller('visitas')
export class VisitasController {
  constructor(private readonly origen: OrigenService) {}

  @Post()
  @HttpCode(204)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async registrar(@Body() dto: VisitaDto): Promise<void> {
    await this.origen.registrarVisita(dto);
  }
}

@Controller('admin/origenes')
@UseGuards(AdminGuard)
export class AdminOrigenesController {
  constructor(private readonly origen: OrigenService) {}

  @Get()
  porOrigen(@Query('dias') dias?: string) {
    return this.origen.porOrigen(Number(dias) || undefined);
  }
}
