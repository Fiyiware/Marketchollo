import { Global, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule, JwtSignOptions } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard, JwtOpcionalGuard } from './jwt-auth.guard';

@Global()
@Module({
  imports: [
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        // En local vale el de desarrollo; en producción common/arranque.ts
        // impide arrancar sin uno propio.
        secret: config.get<string>('JWT_SECRET') || 'solo-para-desarrollo-local-no-usar-en-produccion',
        signOptions: {
          expiresIn: (config.get<string>('JWT_EXPIRES_IN') ?? '30d') as JwtSignOptions['expiresIn'],
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtAuthGuard, JwtOpcionalGuard],
  exports: [JwtAuthGuard, JwtOpcionalGuard, JwtModule],
})
export class IdentidadModule {}
