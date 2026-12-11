import { Controller, Get, Param, Query } from '@nestjs/common';
import { CatalogoService, Orden } from './catalogo.service';

const ORDENES: Orden[] = ['relevancia', 'precio_asc', 'precio_desc', 'descuento', 'valoracion', 'ventas'];

// Todo público: se puede mirar la tienda sin cuenta.
@Controller()
export class CatalogoController {
  constructor(private readonly catalogo: CatalogoService) {}

  @Get('tienda')
  tienda() {
    return this.catalogo.tienda();
  }

  @Get('portada')
  portada() {
    return this.catalogo.portada();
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
  ) {
    return this.catalogo.listar({
      categoria: categoria || undefined,
      subcategoria: subcategoria || undefined,
      q: q?.slice(0, 100),
      maxCent: max ? Math.round(Number(max) * 100) || undefined : undefined,
      orden: ORDENES.includes(orden as Orden) ? (orden as Orden) : undefined,
      pagina: Number(pagina) || 1,
    });
  }

  // Acepta el UUID (enlaces antiguos) o el slug de la URL limpia
  @Get('productos/:id')
  ficha(@Param('id') id: string) {
    return this.catalogo.ficha(id);
  }
}
