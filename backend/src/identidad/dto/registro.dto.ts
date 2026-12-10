import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class RegistroDto {
  @IsEmail({}, { message: 'El email no es válido.' })
  email!: string;

  @IsString()
  @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres.' })
  @MaxLength(200)
  password!: string;

  @IsString()
  @MinLength(1, { message: 'Dinos tu nombre.' })
  @MaxLength(100)
  nombre!: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  telefono?: string;
}
