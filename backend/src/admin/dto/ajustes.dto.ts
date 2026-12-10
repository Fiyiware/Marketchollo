import { IsBoolean, IsIn, IsInt, IsNumber, IsOptional, Max, Min } from 'class-validator';

export class AjustesDto {
  @IsOptional() @IsNumber() @Min(0) @Max(5) margenPct?: number;
  @IsOptional() @IsInt() @Min(0) @Max(10000) margenMinCent?: number;
  @IsOptional() @IsIn([0, 50, 90, 95, 99]) terminacionCent?: number;
  @IsOptional() @IsInt() @Min(0) @Max(5000) envioCent?: number;
  @IsOptional() @IsInt() @Min(0) @Max(100000) envioGratisDesdeCent?: number;
  @IsOptional() @IsBoolean() ivaDeducible?: boolean;
}

export class MargenDto {
  // null = quitar el margen propio y usar el general
  @IsOptional() @IsNumber() @Min(0) @Max(5) margenPct?: number | null;
  @IsOptional() @IsBoolean() activo?: boolean;
}
