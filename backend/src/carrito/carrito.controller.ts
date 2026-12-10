import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { carritoPublico } from './calculo';
import { CarritoService } from './carrito.service';
import { CarritoDto } from './dto/carrito.dto';

@Controller('carrito')
export class CarritoController {
  constructor(private readonly carrito: CarritoService) {}

  // POST y no GET: el carrito va en el cuerpo. No necesita cuenta.
  @Post('resumen')
  @HttpCode(200)
  async resumen(@Body() dto: CarritoDto) {
    const { resumen } = await this.carrito.calcular(dto.lineas);
    const [pago, sugerencias] = await Promise.all([this.carrito.pago(resumen, dto.metodoPago), this.carrito.sugerencias(resumen)]);
    return carritoPublico(resumen, pago, sugerencias);
  }
}
