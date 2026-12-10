// La web (export estático de Expo) servida por el mismo backend, en la misma
// URL que la API: sin CORS y sin "localhost" en producción.
//
// Expo genera un .html por pantalla, y para las rutas con parámetro uno con
// el nombre literal: "producto/[id].html". Así que /producto/abc se reescribe
// a ese archivo, y el router de la app lee el id de la URL al arrancar.
import type { INestApplication } from '@nestjs/common';
import * as express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { existsSync } from 'fs';
import { join } from 'path';

const DINAMICAS = ['producto', 'categoria', 'pedido'];

export function rutaEstatica(ruta: string): string | null {
  if (ruta.startsWith('/api')) return null;
  const m = ruta.match(/^\/([a-z-]+)\/[^/]+\/?$/);
  if (m && DINAMICAS.includes(m[1])) return `/${m[1]}/[id].html`;
  return null;
}

export function servirWeb(app: INestApplication, carpeta: string): boolean {
  if (!existsSync(join(carpeta, 'index.html'))) return false;
  app.use((req: Request, _res: Response, next: NextFunction) => {
    if (req.method === 'GET') {
      const destino = rutaEstatica(req.path);
      if (destino) req.url = destino + (req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '');
    }
    next();
  });
  app.use(
    express.static(carpeta, {
      extensions: ['html'],
      // El HTML se revalida siempre (un despliegue llega al recargar); el JS
      // lleva hash en el nombre y se puede guardar para siempre.
      setHeaders: (res, ruta) => {
        if (ruta.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache');
        else if (ruta.includes('_expo')) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      },
    }),
  );
  // Cualquier otra ruta de la web que no exista: la página de "no encontrado".
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
    res.status(404).sendFile(join(carpeta, '+not-found.html'));
  });
  return true;
}
