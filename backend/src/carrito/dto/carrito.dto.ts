import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsOptional, IsUUID, Max, Min, ValidateNested } from 'class-validator';

export class LineaCarritoDto {
  @IsUUID()
  productoId!: string;

  @IsInt()
  @Min(1)
  @Max(99)
  cantidad!: number;
}

export class CarritoDto {
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => LineaCarritoDto)
  lineas!: LineaCarritoDto[];

  // Solo tarjeta (el pago al recibir se retiró el 14/12/2026). Se sigue
  // aceptando 'contra_reembolso' para que el carrito de una versión vieja de
  // la app no falle; al crear el pedido se rechaza (PedidosService.crear).
  @IsOptional()
  @IsIn(['tarjeta', 'contra_reembolso'])
  metodoPago?: string;
}

/** El carrito y un producto suyo, que dice de qué paquete se habla. */
export class CombinanDto {
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => LineaCarritoDto)
  lineas!: LineaCarritoDto[];

  @IsUUID()
  ancla!: string;
}
