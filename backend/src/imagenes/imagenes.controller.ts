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

  @Get('imagenes/dropea/:a/:b')
  @SkipThrottle()
  dos(@Param('a') a: string, @Param('b') b: string, @Res() res: Response) {
    return this.enviar([a, b], res);
  }

  @Get('imagenes/dropea/:a/:b/:c')
  @SkipThrottle()
  tres(@Param('a') a: string, @Param('b') b: string, @Param('c') c: string, @Res() res: Response) {
    return this.enviar([a, b, c], res);
  }

  @Get('imagenes/dropea/:a/:b/:c/:d')
  @SkipThrottle()
  cuatro(@Param('a') a: string, @Param('b') b: string, @Param('c') c: string, @Param('d') d: string, @Res() res: Response) {
    return this.enviar([a, b, c, d], res);
  }

  private async enviar(trozos: string[], res: Response) {
    const r = await this.imagenes.servir(trozos);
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
