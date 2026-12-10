// Lo que ve el cliente de un producto. Sin coste, sin proveedor, sin margen:
// eso no sale nunca de la API pública.
import { imagenesVisibles } from '../imagenes/elegir';
import { imagenesParaCliente, imagenParaCliente } from '../imagenes/rutas';
import type { Categoria, Producto } from '@prisma/client';
import type { Bloque } from './descripcion';
import { nombreParaCliente } from '../common/marca';
import { precioAntes } from './precios';

export interface ProductoPublico {
  id: string;
  nombre: string;
  categoria: { id: string; nombre: string; color: string };
  subcategoria: { id: string; nombre: string } | null;
  // Miniatura de la primera imagen que funciona (null: placeholder de la marca)
  imagen: string | null;
  // Las siguientes, por si la primera falla en el navegador (máx. 2)
  alternativas: string[];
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
  // Texto plano (para metadatos); la ficha pinta `descripcionBloques`
  descripcion: string;
  descripcionBloques: Bloque[];
  imagenes: string[];
  opcion: string | null;
  // Se puede pagar al recibir (contra reembolso)
  pagoAlRecibir: boolean;
  // Cuántas se pueden pedir de esta variante (stock, con un tope por línea)
  maxCantidad: number;
  // Las otras variantes del mismo producto (color, talla...)
  opciones: {
    id: string;
    opcion: string | null;
    precioCent: number;
    antesCent: number | null;
    disponible: boolean;
    imagen: string | null;
  }[];
  // Su envío: "5,99 €, gratis desde 29 €". Sin nombre de proveedor (regla de marca)
  envio: { envioCent: number; envioGratisDesdeCent: number };
}

export function productoPublico(p: Producto & { categoria: Categoria; subcategoria?: Categoria | null }): ProductoPublico {
  const antes = precioAntes(p.pvpCent, p.pvrCent);
  const visibles = imagenesVisibles(p);
  return {
    id: p.id,
    nombre: nombreParaCliente(p.nombre),
    categoria: { id: p.categoria.id, nombre: p.categoria.nombre, color: p.categoria.color },
    subcategoria: p.subcategoria ? { id: p.subcategoria.id, nombre: p.subcategoria.nombre } : null,
    imagen: imagenParaCliente(visibles[0], true),
    alternativas: imagenesParaCliente(visibles.slice(1, 3), true),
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
