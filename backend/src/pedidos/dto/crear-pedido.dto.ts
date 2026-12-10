import { Type } from 'class-transformer';
import { IsString, Matches, MaxLength, MinLength, ValidateNested } from 'class-validator';
import { CarritoDto } from '../../carrito/dto/carrito.dto';

export class DireccionDto {
  @IsString() @MinLength(1) @MaxLength(80) nombre!: string;
  @IsString() @MinLength(1) @MaxLength(120) apellidos!: string;
  @IsString() @Matches(/^[+0-9 ]{9,16}$/, { message: 'El teléfono no es válido.' }) telefono!: string;
  @IsString() @MinLength(3) @MaxLength(200) direccion!: string;
  @IsString() @MinLength(2) @MaxLength(80) ciudad!: string;
  @IsString() @MinLength(2) @MaxLength(80) provincia!: string;
  // De momento solo península: 01–50 excepto Baleares (07), Las Palmas (35),
  // Santa Cruz de Tenerife (38), Ceuta (51) y Melilla (52).
  @Matches(/^(0[1-689]|[1-2]\d|3[0-4679]|4\d|50)\d{3}$/, {
    message: 'De momento solo enviamos a la península (sin Baleares, Canarias, Ceuta ni Melilla).',
  })
  codigoPostal!: string;
}

export class CrearPedidoDto extends CarritoDto {
  @ValidateNested()
  @Type(() => DireccionDto)
  envio!: DireccionDto;
}
