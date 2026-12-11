import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class RecuperarDto {
  @IsEmail({}, { message: 'El email no es válido.' })
  @MaxLength(200)
  email!: string;
}

export class RestablecerDto {
  @IsString()
  @MaxLength(300)
  token!: string;

  @IsString()
  @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres.' })
  @MaxLength(200)
  password!: string;
}
