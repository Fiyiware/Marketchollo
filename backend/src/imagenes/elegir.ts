// Qué imágenes de un producto se enseñan: todas menos las rotas, en su orden.
// La "principal" (la de la tarjeta) es la primera que funciona, no siempre la
// primera de la galería. Lógica pura (con tests en elegir.spec.ts).
import { origenDeGuardada } from './rutas';

/** Las imágenes de la galería que se pueden enseñar, en orden. */
export function imagenesVisibles(p: { imagenes: string[]; imagenesRotas?: string[] | null }): string[] {
  const rotas = new Set(p.imagenesRotas ?? []);
  return p.imagenes.filter((u) => !rotas.has(u) && !!origenDeGuardada(u));
}

/** La imagen de la tarjeta: la primera que funciona (o null: placeholder de la marca). */
export function imagenPrincipal(p: { imagenes: string[]; imagenesRotas?: string[] | null }): string | null {
  return imagenesVisibles(p)[0] ?? null;
}

/**
 * Para la tarea de imágenes: cuáles de este producto están rotas (según los
 * orígenes marcados 'rota') y si le queda alguna que se vea.
 */
export function rotasDeProducto(imagenes: string[], origenesRotos: Set<string>): { imagenesRotas: string[]; conImagen: boolean } {
  const imagenesRotas = imagenes.filter((u) => {
    const o = origenDeGuardada(u);
    return !o || origenesRotos.has(o);
  });
  return { imagenesRotas, conImagen: imagenes.length > imagenesRotas.length };
}
