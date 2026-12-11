import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import { join } from 'path';
import { AppModule } from './app.module';
import { informeDeArranque } from './common/arranque';
import { origenPermitido } from './common/cors';
import { servirWeb } from './common/web';
import { SeoService } from './seo/seo.service';

async function bootstrap() {
  // Lo primero: en producción, sin las piezas de seguridad no se arranca.
  const informe = informeDeArranque(process.env);
  if (informe) {
    console.error(informe);
    process.exit(1);
  }

  // rawBody: las firmas de los webhooks (Stripe, Dropea) se calculan sobre
  // los bytes tal cual llegaron; el JSON ya parseado no sirve para eso.
  const app = await NestFactory.create(AppModule, { rawBody: true });

  // La web exportada de Expo carga scripts en línea: sin CSP estricta por
  // ahora (pendiente-produccion.md). El resto de cabeceras de helmet, sí.
  app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
  app.enableCors({
    // NUNCA se devuelve un Error aquí: con ServeStaticModule, un error en
    // CORS convierte TODOS los POST a /api en 404 (le pasó a NacionalízateYa).
    origin: (origen: string | undefined, cb: (err: Error | null, ok?: boolean) => void) =>
      cb(null, origenPermitido(origen, process.env)),
    credentials: true,
  });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  // robots.txt y sitemap.xml van en la raíz del dominio (seo/seo.controller.ts)
  app.setGlobalPrefix('api', { exclude: ['robots.txt', 'sitemap.xml'] });
  // La web exportada de Expo, si está (en la imagen de Docker sí; en local
  // solo si se ha hecho `npm run export:web` en movil/).
  const web = process.env.WEB_DIST ?? join(__dirname, '..', '..', 'movil', 'dist');
  if (servirWeb(app, web, app.get(SeoService))) console.log(`Sirviendo la web desde ${web}`);
  const puerto = process.env.PORT ?? 3000;
  await app.listen(puerto);
  console.log(`Marketchollo escuchando en http://localhost:${puerto}/api`);
}
bootstrap();
