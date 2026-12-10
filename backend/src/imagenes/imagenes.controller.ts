import { Controller, Get, Param, Post, Query, Res, UseGuards } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import { AdminGuard } from '../common/admin.guard';
import { ImagenesService } from './imagenes.service';
import { varianteDe } from './procesar';

// Las imágenes no cuentan para el límite por IP: una página de categoría ya
// son 24 de golpe.
@Controller()
export class ImagenesController {
  constructor(private readonly imagenes: ImagenesService) {}

  // /api/img/<token>: URL opaca, sin el nombre del proveedor (token.ts).
  // ?v=m es la miniatura (600 px) de tarjetas y carrito.
  @Get('img/:token')
  @SkipThrottle()
  async imagen(@Param('token') token: string, @Query('v') v: string | undefined, @Res() res: Response) {
    const r = await this.imagenes.servir(token, varianteDe(v));
    if ('redirigir' in r) {
      // Corto: si el objeto faltara en el bucket, en una hora se vuelve a comprobar
      res.setHeader('Cache-Control', 'public, max-age=3600');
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

  /**
   * Revisa ya (sin esperar a la tarea diaria) que las copiadas siguen en el
   * bucket y recalcula qué productos tienen fotos rotas o ninguna.
   */
  @Post('admin/imagenes/revisar')
  @UseGuards(AdminGuard)
  async revisar() {
    const bucket = await this.imagenes.revisarBucket();
    const rotas = await this.imagenes.actualizarRotas();
    return { bucket, rotas };
  }
}
