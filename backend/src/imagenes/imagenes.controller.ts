import { Controller, Get, Param, Res, UseGuards } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import { AdminGuard } from '../common/admin.guard';
import { ImagenesService } from './imagenes.service';

// Las imágenes no cuentan para el límite por IP: una página de categoría ya
// son 24 de golpe.
@Controller()
export class ImagenesController {
  constructor(private readonly imagenes: ImagenesService) {}

  // /api/img/<token>: URL opaca, sin el nombre del proveedor (token.ts)
  @Get('img/:token')
  @SkipThrottle()
  async imagen(@Param('token') token: string, @Res() res: Response) {
    const r = await this.imagenes.servir(token);
    if ('redirigir' in r) {
      res.setHeader('Cache-Control', 'public, max-age=86400');
      return res.redirect(302, r.redirigir);
    }
    res.setHeader('Content-Type', r.tipo);
    res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.send(r.cuerpo);
  }

  /** Cuántas imágenes hay copiadas, pendientes y con error. */
  @Get('admin/imagenes')
  @UseGuards(AdminGuard)
  estado() {
    return this.imagenes.estado();
  }
}
