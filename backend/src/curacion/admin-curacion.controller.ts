// Panel de curación (x-admin-token): rendimiento por producto, moderación de
// reseñas, incidencias y umbrales. Nada de aquí desactiva productos solo: el
// panel marca "para revisar" y el admin decide (PUT productos/:id/decision).
import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../common/admin.guard';
import { AjustesService } from '../common/ajustes.service';
import { SincronizacionService } from '../sincronizacion/sincronizacion.service';
import { CuracionService, OrdenRendimiento } from './curacion.service';
import { DecisionProductoDto, IncidenciaManualDto, ModerarDto, UmbralesDto } from './dto';
import { ESTADOS_RESENA, EstadoResena } from './resenas';
import { ResenasService } from './resenas.service';
import { VARIABLES } from './variables';

const ORDENES: OrdenRendimiento[] = ['revisar', 'ventas', 'nota', 'incidencias', 'sin_vender'];

@Controller('admin')
@UseGuards(AdminGuard)
export class AdminCuracionController {
  constructor(
    private readonly curacion: CuracionService,
    private readonly resenas: ResenasService,
    private readonly ajustes: AjustesService,
    private readonly sincronizacion: SincronizacionService,
  ) {}

  @Get('rendimiento')
  rendimiento(
    @Query('revisar') revisar?: string,
    @Query('orden') orden?: string,
    @Query('q') q?: string,
    @Query('proveedor') proveedor?: string,
    @Query('pagina') pagina?: string,
    @Query('categoria') categoria?: string,
    @Query('motivo') motivo?: string,
  ) {
    return this.curacion.rendimiento({
      revisar: revisar === '1' || revisar === 'true',
      orden: ORDENES.includes(orden as OrdenRendimiento) ? (orden as OrdenRendimiento) : undefined,
      q: q?.slice(0, 100) || undefined,
      proveedor: proveedor || undefined,
      categoria: categoria || undefined,
      motivo: motivo?.slice(0, 60) || undefined,
      pagina: Number(pagina) || 1,
    });
  }

  @Put('productos/:id/decision')
  async decidir(@Param('id', ParseUUIDPipe) id: string, @Body() dto: DecisionProductoDto) {
    await this.curacion.decidir(id, dto);
    // Publicar aunque no pase el filtro cambia lo que se ve: se recalcula
    if (dto.publicarSiempre !== undefined) await this.sincronizacion.recalcularPrecios();
    else if (dto.precioMercadoCent !== undefined) await this.sincronizacion.revisarOcultos();
    return { ok: true };
  }

  @Get('resenas')
  resenasParaModerar(@Query('estado') estado?: string, @Query('pagina') pagina?: string) {
    const e = ESTADOS_RESENA.includes(estado as EstadoResena) ? (estado as EstadoResena) : 'pendiente';
    return this.resenas.paraModerar(e, Number(pagina) || 1);
  }

  @Put('resenas/:id')
  moderar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ModerarDto) {
    return this.resenas.moderar(id, dto.estado, dto.motivo);
  }

  /** Escaneo de descripciones (solo lectura): lo que el cliente aún ve con palabras sospechosas. */
  @Get('descripciones/escaneo')
  escanearDescripciones() {
    return this.curacion.escanearDescripciones();
  }

  @Get('incidencias')
  incidencias(@Query('producto') producto?: string) {
    return this.curacion.incidencias(producto || undefined);
  }

  @Post('incidencias')
  incidenciaManual(@Body() dto: IncidenciaManualDto) {
    return this.curacion.incidenciaManual(dto);
  }

  /** Umbrales de curación y cuáles vienen fijados por variable de entorno (esos no se cambian aquí). */
  @Get('curacion')
  async umbrales() {
    const { ajustes, fijadosPorVariable } = await this.ajustes.leerConOrigen();
    const claves = Object.keys(VARIABLES) as (keyof typeof VARIABLES)[];
    return {
      umbrales: Object.fromEntries(claves.map((k) => [k, ajustes[k]])),
      fijadosPorVariable,
      variables: Object.fromEntries(claves.map((k) => [k, VARIABLES[k]!.env])),
    };
  }

  /** Cambia umbrales; si tocan el filtro de rentabilidad, se vuelve a pasar a todo el catálogo. */
  @Put('curacion')
  async guardarUmbrales(@Body() dto: UmbralesDto) {
    await this.ajustes.guardar(dto);
    const tocaFiltro = (['filtroRentabilidad', 'pvpMinimoCent', 'beneficioMinimoCent', 'margenNetoMinimoPct'] as const).some(
      (k) => dto[k] !== undefined,
    );
    const tocaVendidos = dto.masVendidoMinUnidades !== undefined || dto.masVendidoTopCategoria !== undefined;
    const recalculados = tocaFiltro ? await this.sincronizacion.recalcularPrecios() : 0;
    if (tocaVendidos) await this.curacion.actualizarVentas();
    return { ...(await this.umbrales()), recalculados };
  }

  /** Recalcula ya "Más vendido" (lo hace solo cada hora). */
  @Post('mas-vendidos/recalcular')
  @HttpCode(200)
  masVendidos() {
    return this.curacion.actualizarVentas();
  }
}
