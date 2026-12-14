import { Body, Controller, HttpCode, NotFoundException, Post } from '@nestjs/common';
import { carritoPublico } from './calculo';
import { CarritoService } from './carrito.service';
import { CarritoDto, CombinanDto } from './dto/carrito.dto';

@Controller('carrito')
export class CarritoController {
  constructor(private readonly carrito: CarritoService) {}

  // POST y no GET: el carrito va en el cuerpo. No necesita cuenta.
  @Post('resumen')
  @HttpCode(200)
  async resumen(@Body() dto: CarritoDto) {
    const { resumen, productos, ctx } = await this.carrito.calcular(dto.lineas);
    const [pago, sugerencias] = await Promise.all([this.carrito.pago(resumen), this.carrito.sugerencias(resumen, productos, ctx)]);
    return carritoPublico(resumen, pago, sugerencias);
  }

  // «Ver todos los que combinan con este paquete»: el carrito y un producto
  // suyo (`ancla`) que dice de qué paquete se trata.
  @Post('combinan')
  @HttpCode(200)
  async combinan(@Body() dto: CombinanDto) {
    const r = await this.carrito.combinan(dto.lineas, dto.ancla);
    if (!r) throw new NotFoundException('Ese producto ya no está en tu carrito.');
    return r;
  }
}
