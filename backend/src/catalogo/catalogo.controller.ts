import { Controller, Get, Param, Query } from '@nestjs/common';
import { CatalogoService, Orden } from './catalogo.service';
import { ColeccionesService } from './colecciones.service';

const ORDENES: Orden[] = ['relevancia', 'precio_asc', 'precio_desc', 'descuento', 'valoracion', 'ventas'];

// Todo público: se puede mirar la tienda sin cuenta.
@Controller()
export class CatalogoController {
  constructor(
    private readonly catalogo: CatalogoService,
    private readonly colecciones: ColeccionesService,
  ) {}

  @Get('tienda')
  tienda() {
    return this.catalogo.tienda();
  }

  @Get('portada')
  async portada() {
    const [portada, temporada] = await Promise.all([this.catalogo.portada(), this.colecciones.temporada('navidad')]);
    // temporada: null fuera de temporada o sin productos (la portada queda como siempre)
    return { ...portada, temporada };
  }

  // Nombre y secciones de una colección de temporada (para /navidad), o { activa: false }
  @Get('colecciones/:id')
  coleccion(@Param('id') id: string) {
    return this.colecciones.info(id);
  }

  @Get('categorias')
  categorias() {
    return this.catalogo.categorias();
  }

  @Get('productos')
  listar(
    @Query('categoria') categoria?: string,
    @Query('subcategoria') subcategoria?: string,
    @Query('q') q?: string,
    @Query('max') max?: string,
    @Query('orden') orden?: string,
    @Query('pagina') pagina?: string,
    @Query('coleccion') coleccion?: string,
    @Query('seccion') seccion?: string,
  ) {
    const o = ORDENES.includes(orden as Orden) ? (orden as Orden) : undefined;
    const maxCent = max ? Math.round(Number(max) * 100) || undefined : undefined;
    // Una colección de temporada (/navidad): por defecto en el orden elegido a mano
    if (coleccion) {
      return this.colecciones.productos(coleccion.slice(0, 40), { seccion: seccion?.slice(0, 40) || undefined, maxCent, orden: o, pagina: Number(pagina) || 1 });
    }
    return this.catalogo.listar({
      categoria: categoria || undefined,
      subcategoria: subcategoria || undefined,
      q: q?.slice(0, 100),
      maxCent,
      orden: o,
      pagina: Number(pagina) || 1,
    });
  }

  // Acepta el UUID (enlaces antiguos) o el slug de la URL limpia
  @Get('productos/:id')
  ficha(@Param('id') id: string) {
    return this.catalogo.ficha(id);
  }
}
