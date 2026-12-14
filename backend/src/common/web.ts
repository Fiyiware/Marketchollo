// La web (export estático de Expo) servida por el mismo backend, en la misma
// URL que la API: sin CORS y sin "localhost" en producción.
//
// Expo genera un .html por pantalla, y para las rutas con parámetro uno con
// el nombre literal: "producto/[id].html". El router de la app lee el id de
// la URL al arrancar.
//
// Las páginas (no los archivos) pasan por el SEO (seo/seo.service.ts): cada
// una sale con su título, descripción, canonical, Open Graph y JSON-LD dentro
// del HTML, las rutas que no existen dan 404 de verdad y las URL antiguas o
// duplicadas se redirigen con 301 (www, /producto/{uuid}, barra final...).
import type { INestApplication } from '@nestjs/common';
import * as express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { existsSync } from 'fs';
import { join } from 'path';
import type { Pagina, SeoService } from '../seo/seo.service';

const DINAMICAS = ['producto', 'categoria', 'pedido'];

export function rutaEstatica(ruta: string): string | null {
  if (ruta.startsWith('/api')) return null;
  const m = ruta.match(/^\/([a-z-]+)\/[^/]+\/?$/);
  if (m && DINAMICAS.includes(m[1])) return `/${m[1]}/[id].html`;
  return null;
}

/** ¿Es un archivo (JS, imagen, favicon...) y no una página? */
export function esArchivo(ruta: string): boolean {
  if (ruta.startsWith('/_expo/') || ruta.startsWith('/assets/')) return true;
  const ultimo = ruta.split('/').pop() ?? '';
  return ultimo.includes('.') && !ultimo.endsWith('.html');
}

// Páginas con ruta fija. Las privadas no se indexan nunca.
const FIJAS: Record<string, Pagina> = {
  '/': { tipo: 'portada' },
  '/categorias': { tipo: 'categorias' },
  '/devoluciones': { tipo: 'devoluciones' },
  '/buscar': { tipo: 'buscar' },
  // «Enlace en la bio» de Instagram y TikTok (catalogo/redes.ts)
  '/redes': { tipo: 'redes' },
  // Colección de temporada: fuera de temporada redirige a la portada (seo.service.ts)
  '/navidad': { tipo: 'coleccion', id: 'navidad' },
  '/carrito': { tipo: 'privada', clave: 'carrito', plantilla: 'carrito.html' },
  // «Ver todos los que combinan con este paquete» (desde el carrito)
  '/combinar': { tipo: 'privada', clave: 'combinar', plantilla: 'combinar.html' },
  '/checkout': { tipo: 'privada', clave: 'checkout', plantilla: 'checkout.html' },
  '/cuenta': { tipo: 'privada', clave: 'cuenta', plantilla: 'cuenta.html' },
  '/admin': { tipo: 'privada', clave: 'admin', plantilla: 'admin.html' },
  '/recuperar': { tipo: 'privada', clave: 'recuperar', plantilla: 'recuperar.html' },
  '/restablecer': { tipo: 'privada', clave: 'restablecer', plantilla: 'restablecer.html' },
};

/** Qué página es una ruta (ya normalizada). Lo que no es nada conocido: no encontrada. */
export function clasificar(ruta: string): Pagina {
  const fija = FIJAS[ruta];
  if (fija) return fija;
  const m = ruta.match(/^\/(producto|categoria|pedido)\/([^/]+)$/);
  if (m) {
    let valor: string;
    try {
      valor = decodeURIComponent(m[2]);
    } catch {
      return { tipo: 'no-encontrada' };
    }
    if (m[1] === 'producto') return { tipo: 'producto', valor };
    if (m[1] === 'categoria') return { tipo: 'categoria', id: valor };
    // El enlace firmado del pedido no se indexa ni se filtra por Referer
    return { tipo: 'privada', clave: 'pedido', plantilla: 'pedido/[id].html', sinReferrer: true };
  }
  return { tipo: 'no-encontrada' };
}

// Secciones públicas donde una URL con mayúsculas se lleva a minúsculas
// (en /pedido/ no: el enlace lleva un token)
const MINUSCULAS = /^\/(producto|categoria|categorias|devoluciones|buscar|navidad|redes)(\/|$)/i;

/**
 * La redirección 301 que toca antes de servir una página, o null:
 * www → sin www, /index.html → /, sin barra final, sin ".html" y en minúsculas.
 * `query` es lo que va tras la ruta ("?utm=..." o ""): se conserva.
 */
export function redireccionPrevia(host: string, ruta: string, query: string): string | null {
  if (/^www\./i.test(host)) {
    return `https://${host.replace(/^www\./i, '')}${ruta}${query}`;
  }
  let destino = ruta;
  if (/^\/index\.html$/i.test(destino)) destino = '/';
  else if (/\.html$/i.test(destino) && !destino.includes('[') && !destino.startsWith('/+')) destino = destino.replace(/\.html$/i, '');
  if (destino.length > 1 && destino.endsWith('/')) destino = destino.replace(/\/+$/, '') || '/';
  if (MINUSCULAS.test(destino) && destino !== destino.toLowerCase()) destino = destino.toLowerCase();
  return destino !== ruta ? destino + query : null;
}

/** El host con el que llega la petición (detrás del proxy de Railway), sin puerto. */
export function hostDePeticion(req: Pick<Request, 'headers'>): string {
  const h = (req.headers['x-forwarded-host'] as string | undefined) ?? req.headers.host ?? '';
  return h.split(',')[0].trim().toLowerCase().replace(/:\d+$/, '');
}

export function servirWeb(app: INestApplication, carpeta: string, seo?: SeoService): boolean {
  if (!existsSync(join(carpeta, 'index.html'))) return false;
  seo?.usarCarpeta(carpeta);

  // 1) Páginas: redirecciones, 404 y HTML con sus metadatos
  app.use(async (req: Request, res: Response, next: NextFunction) => {
    if ((req.method !== 'GET' && req.method !== 'HEAD') || req.path.startsWith('/api')) return next();
    // robots.txt y sitemap.xml los sirve el controlador de SEO
    if (req.path === '/robots.txt' || req.path === '/sitemap.xml') return next();
    if (esArchivo(req.path)) return next();
    const q = req.url.indexOf('?');
    const query = q >= 0 ? req.url.slice(q) : '';
    const destino = redireccionPrevia(hostDePeticion(req), req.path, query);
    if (destino) return res.redirect(301, destino);
    if (!seo) {
      // Sin SEO (pruebas): como antes, el HTML de la pantalla tal cual
      const archivo = rutaEstatica(req.path);
      if (archivo) req.url = archivo + query;
      return next();
    }
    try {
      const r = await seo.responder(clasificar(req.path), query);
      if (r.tipo === 'redirigir') return res.redirect(r.temporal ? 302 : 301, r.destino);
      res.status(r.estado);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      // El HTML se revalida siempre (un despliegue llega al recargar)
      res.setHeader('Cache-Control', 'no-cache');
      if (!r.indexable) res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      res.send(r.html);
    } catch (e) {
      next(e);
    }
  });

  // 2) Archivos: JS, imágenes, iconos
  app.use(
    express.static(carpeta, {
      extensions: ['html'],
      // El JS lleva hash en el nombre y se puede guardar para siempre; el
      // resto (iconos, og-default.png...) un día, y revalidando en segundo plano.
      setHeaders: (res, ruta) => {
        if (ruta.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache');
        else if (ruta.includes('_expo')) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        else res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
      },
    }),
  );
  // Cualquier otra ruta de la web que no exista: la página de "no encontrado".
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET' || req.path.startsWith('/api') || req.path === '/robots.txt' || req.path === '/sitemap.xml') return next();
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.status(404).sendFile(join(carpeta, '+not-found.html'));
  });
  return true;
}
