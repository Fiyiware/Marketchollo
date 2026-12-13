import { IsBoolean, IsIn, IsInt, IsNumber, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength } from 'class-validator';

export class ResenaDto {
  @IsInt() @Min(1) @Max(5) estrellas!: number;
  @IsString() @MinLength(10, { message: 'Cuéntanos un poco más (10 caracteres como mínimo).' }) @MaxLength(2000) comentario!: string;
}

export class ModerarDto {
  @IsIn(['aprobada', 'rechazada', 'pendiente']) estado!: 'aprobada' | 'rechazada' | 'pendiente';
  @IsOptional() @IsString() @MaxLength(300) motivo?: string;
}

export class DecisionProductoDto {
  // 0 = quitar el aplazamiento
  @IsOptional() @IsInt() @Min(0) @Max(365) posponerDias?: number;
  @IsOptional() @IsBoolean() publicarSiempre?: boolean;
  @IsOptional() @IsBoolean() retirado?: boolean;
  // Precio de referencia del mercado, con IVA (0 o null = quitarlo) y dónde se vio
  @IsOptional() @IsInt() @Min(0) @Max(10000000) precioMercadoCent?: number | null;
  @IsOptional() @IsString() @MaxLength(120) precioMercadoFuente?: string | null;
}

export class IncidenciaManualDto {
  @IsUUID() productoId!: string;
  @IsOptional() @IsString() @MaxLength(80) tipo?: string;
  @IsOptional() @IsBoolean() esDevolucion?: boolean;
  @IsOptional() @IsString() @MaxLength(1000) descripcion?: string;
}

/** Umbrales de curación que se cambian desde el panel (también van en PUT /admin/ajustes). */
export class UmbralesDto {
  @IsOptional() @IsBoolean() filtroRentabilidad?: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(100000) pvpMinimoCent?: number;
  @IsOptional() @IsInt() @Min(0) @Max(100000) beneficioMinimoCent?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(0.9) margenNetoMinimoPct?: number;
  @IsOptional() @IsInt() @Min(1) @Max(10000) masVendidoMinUnidades?: number;
  @IsOptional() @IsInt() @Min(0) @Max(100) masVendidoTopCategoria?: number;
  @IsOptional() @IsNumber() @Min(1) @Max(5) revisarNotaMax?: number;
  @IsOptional() @IsInt() @Min(1) @Max(1000) revisarNotaMinResenas?: number;
  @IsOptional() @IsInt() @Min(1) @Max(1000) revisarIncidenciasMin?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(1) revisarIncidenciasPct?: number;
  // 0 = no avisar por días sin vender
  @IsOptional() @IsInt() @Min(0) @Max(3650) revisarDiasSinVenta?: number;
  // Pagos: contra reembolso
  @IsOptional() @IsBoolean() contraReembolso?: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(5000) recargoReembolsoCent?: number;
  @IsOptional() @IsInt() @Min(0) @Max(1000000) reembolsoMaxCent?: number;
  // 0 = sin mínimo
  @IsOptional() @IsInt() @Min(0) @Max(1000000) reembolsoMinCent?: number;
}
