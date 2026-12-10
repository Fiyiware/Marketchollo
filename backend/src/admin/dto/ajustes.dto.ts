import { IsBoolean, IsIn, IsInt, IsNumber, IsOptional, Max, Min } from 'class-validator';

export class AjustesDto {
  @IsOptional() @IsNumber() @Min(0) @Max(5) margenPct?: number;
  @IsOptional() @IsInt() @Min(0) @Max(10000) margenMinCent?: number;
  @IsOptional() @IsIn([0, 50, 90, 95, 99]) terminacionCent?: number;
  // 14 días es el mínimo legal: no se deja bajar de ahí
  @IsOptional() @IsInt() @Min(14) @Max(365) plazoDevolucionDias?: number;
  @IsOptional() @IsBoolean() ivaDeducible?: boolean;
}

export class ProveedorDto {
  @IsOptional() @IsNumber() @Min(0) @Max(5) margenPct?: number | null;
  @IsOptional() @IsBoolean() activo?: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(5000) envioCent?: number;
  @IsOptional() @IsInt() @Min(0) @Max(100000) envioGratisDesdeCent?: number;
}

export class MargenDto {
  // null = quitar el margen propio y usar el general
  @IsOptional() @IsNumber() @Min(0) @Max(5) margenPct?: number | null;
  @IsOptional() @IsBoolean() activo?: boolean;
}
