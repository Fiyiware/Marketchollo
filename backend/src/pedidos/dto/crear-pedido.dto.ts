import { Transform, Type } from 'class-transformer';
import { IsEmail, IsIn, IsOptional, IsString, Matches, MaxLength, MinLength, ValidateNested } from 'class-validator';
import { CarritoDto } from '../../carrito/dto/carrito.dto';
import { NOMBRES_PROVINCIA, provinciaValida } from '../../common/provincias';

export class DireccionDto {
  @IsString() @MinLength(1) @MaxLength(80) nombre!: string;
  @IsString() @MinLength(1) @MaxLength(120) apellidos!: string;
  @IsString() @Matches(/^[+0-9 ]{9,16}$/, { message: 'El teléfono no es válido.' }) telefono!: string;
  @IsString() @MinLength(3) @MaxLength(200) direccion!: string;
  @IsString() @MinLength(2) @MaxLength(80) ciudad!: string;
  // Solo provincias peninsulares, guardadas con su nombre de la lista
  // (common/provincias.ts). "object:75" y similares se rechazan aquí; que
  // case con el código postal lo comprueba PedidosService.crear().
  @Transform(({ value }) => provinciaValida(value) ?? value)
  @IsIn(NOMBRES_PROVINCIA as string[], { message: 'Elige una provincia de la península.' })
  provincia!: string;
  // De momento solo península: 01–50 excepto Baleares (07), Las Palmas (35),
  // Santa Cruz de Tenerife (38), Ceuta (51) y Melilla (52).
  @Matches(/^(0[1-689]|[1-2]\d|3[0-4679]|4\d|50)\d{3}$/, {
    message: 'De momento solo enviamos a la península (sin Baleares, Canarias, Ceuta ni Melilla).',
  })
  codigoPostal!: string;
}

/** UTM de la visita que acabó en el pedido (origen/utm.ts). Opcional. */
export class OrigenDto {
  @IsOptional() @IsString() @MaxLength(200) utmSource?: string;
  @IsOptional() @IsString() @MaxLength(200) utmMedium?: string;
  @IsOptional() @IsString() @MaxLength(200) utmCampaign?: string;
  @IsOptional() @IsString() @MaxLength(200) utmContent?: string;
}

export class CrearPedidoDto extends CarritoDto {
  @ValidateNested()
  @Type(() => DireccionDto)
  envio!: DireccionDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => OrigenDto)
  origen?: OrigenDto;
}

/** Compra sin cuenta: el correo para el resumen y el enlace al pedido. */
export class CrearPedidoInvitadoDto extends CrearPedidoDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'Pon un correo válido: ahí te mandamos el resumen y el seguimiento.' })
  @MaxLength(200)
  email!: string;
}
