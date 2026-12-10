// Lo que ve el cliente de un producto. Sin coste, sin proveedor, sin margen:
// eso no sale nunca de la API pública.
import type { Categoria, Producto } from '@prisma/client';
import { precioAntes } from './precios';

export interface ProductoPublico {
  id: string;
  nombre: string;
  categoria: { id: string; nombre: string; color: string };
  imagen: string | null;
  precioCent: number;
  antesCent: number | null;
  descuentoPct: number;
  valoracion: number | null;
  opiniones: number;
  // Distintivo "Más vendido" (de los primeros de su categoría en 30 días)
  masVendido: boolean;
  disponible: boolean;
  plazo: { min: number; max: number };
}

export interface FichaPublica extends ProductoPublico {
  descripcion: string;
  imagenes: string[];
  opcion: string | null;
  // Las otras variantes del mismo producto (color, talla...)
  opciones: { id: string; opcion: string | null; precioCent: number; disponible: boolean }[];
  // El envío de su proveedor: "Envío Dropea 5,99 €, gratis desde 29 €"
  envio: { nombre: string; envioCent: number; envioGratisDesdeCent: number };
}

export function productoPublico(p: Producto & { categoria: Categoria }): ProductoPublico {
  const antes = precioAntes(p.pvpCent, p.pvrCent);
  return {
    id: p.id,
    nombre: p.nombre,
    categoria: { id: p.categoria.id, nombre: p.categoria.nombre, color: p.categoria.color },
    imagen: p.imagenes[0] ?? null,
    precioCent: p.pvpCent,
    antesCent: antes,
    descuentoPct: antes ? p.descuentoPct : 0,
    valoracion: p.valoracion,
    opiniones: p.opiniones,
    masVendido: p.masVendido,
    disponible: p.activo && p.publicable && !p.retirado && p.stock > 0,
    plazo: { min: p.plazoMinDias, max: p.plazoMaxDias },
  };
}
