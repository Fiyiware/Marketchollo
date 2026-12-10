import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsInt, IsUUID, Max, Min, ValidateNested } from 'class-validator';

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
}
