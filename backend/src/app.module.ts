import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AdminModule } from './admin/admin.module';
import { CarritoModule } from './carrito/carrito.module';
import { CatalogoModule } from './catalogo/catalogo.module';
import { ComunModule } from './common/comun.module';
import { CuracionModule } from './curacion/curacion.module';
import { VersionController } from './common/version.controller';
import { IdentidadModule } from './identidad/identidad.module';
import { ImagenesModule } from './imagenes/imagenes.module';
import { NotificacionesModule } from './notificaciones/notificaciones.module';
import { PagosModule } from './pagos/pagos.module';
import { PedidosModule } from './pedidos/pedidos.module';
import { PrismaModule } from './prisma/prisma.module';
import { SeoModule } from './seo/seo.module';
import { OrigenModule } from './origen/origen.module';
import { ProveedoresModule } from './proveedores/proveedores.module';
import { SincronizacionModule } from './sincronizacion/sincronizacion.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    // Tope general contra abuso: 120 peticiones por minuto por IP. Login y
    // alta llevan uno más estricto en su controlador.
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: Number(process.env.LIMITE_POR_MINUTO) || 120 }]),
    ScheduleModule.forRoot(),
    PrismaModule,
    ComunModule,
    ImagenesModule,
    NotificacionesModule,
    ProveedoresModule,
    IdentidadModule,
    CatalogoModule,
    SincronizacionModule,
    CarritoModule,
    PedidosModule,
    PagosModule,
    AdminModule,
    CuracionModule,
    SeoModule,
    OrigenModule,
  ],
  controllers: [VersionController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
