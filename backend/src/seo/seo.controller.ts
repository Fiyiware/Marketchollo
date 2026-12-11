// /robots.txt y /sitemap.xml, fuera del prefijo /api (main.ts → exclude).
import { Controller, Get, Header, Req } from '@nestjs/common';
import type { Request } from 'express';
import { SkipThrottle } from '@nestjs/throttler';
import { hostDePeticion } from '../common/web';
import { DOMINIO_OFICIAL, robotsTxt } from './robots-sitemap';
import { SeoService, urlCanonica } from './seo.service';

@SkipThrottle()
@Controller()
export class SeoController {
  constructor(private readonly seo: SeoService) {}

  @Get('robots.txt')
  @Header('Content-Type', 'text/plain; charset=utf-8')
  @Header('Cache-Control', 'public, max-age=3600')
  robots(@Req() req: Request): string {
    // Solo el dominio oficial se indexa (no la URL de Railway ni las pruebas)
    const oficial = `https://${hostDePeticion(req)}` === DOMINIO_OFICIAL;
    return robotsTxt(oficial ? DOMINIO_OFICIAL : urlCanonica(), oficial);
  }

  @Get('sitemap.xml')
  @Header('Content-Type', 'application/xml; charset=utf-8')
  @Header('Cache-Control', 'public, max-age=3600')
  sitemap(): Promise<string> {
    return this.seo.sitemapXml();
  }
}
