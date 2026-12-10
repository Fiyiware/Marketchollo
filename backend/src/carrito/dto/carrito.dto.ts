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

  // Sin indicar: tarjeta si la hay; si no, pago al recibir
  @IsOptional()
  @IsIn(['tarjeta', 'contra_reembolso'])
  metodoPago?: 'tarjeta' | 'contra_reembolso';
}
