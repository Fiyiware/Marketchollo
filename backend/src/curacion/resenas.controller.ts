import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { JwtPayload } from '../identidad/auth.service';
import { JwtAuthGuard } from '../identidad/jwt-auth.guard';
import { UsuarioActual } from '../identidad/usuario-actual.decorator';
import { ResenaDto } from './dto';
import { ResenasService } from './resenas.service';

@Controller('productos/:id/resenas')
export class ResenasController {
  constructor(private readonly resenas: ResenasService) {}

  /** Público: reseñas aprobadas, nota media y reparto. */
  @Get()
  listar(@Param('id', ParseUUIDPipe) id: string, @Query('pagina') pagina?: string) {
    return this.resenas.publicas(id, Number(pagina) || 1);
  }

  @Get('mia')
  @UseGuards(JwtAuthGuard)
  mia(@UsuarioActual() u: JwtPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.resenas.mia(u.sub, id);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  escribir(@UsuarioActual() u: JwtPayload, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ResenaDto) {
    return this.resenas.escribir(u.sub, id, dto);
  }
}
