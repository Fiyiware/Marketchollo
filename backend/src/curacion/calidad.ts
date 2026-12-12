// Calidad del catálogo (auditoría del 10/12/2026, sección 3.4): avisos "para
// revisar" en el panel. Aquí solo se marca y se explica por qué; nunca se
// borra ni se retira nada. Los casos graves, además, se ocultan solos
// (curacion/ocultar.ts, regla de Luiggi del 12/12/2026).
import { conTextoDeVendedor, descripcionParaMostrar, descripcionPobre } from '../catalogo/descripcion';
import { llevaMarcaVendedor } from '../common/marca';
import { normalizar, RE_ADULTOS } from '../proveedores/categorias';

// Productos de prueba, añadidos de venta ("upsell") o que no encajan en la tienda
const RAROS: [RegExp, string][] = [
  [/^\s*(prueba|test|suplemento)(\s+producto)?\s*$|\bproducto de prueba\b|\bprueba producto\b/, 'Raro: parece un producto de prueba'],
  [/\bupsell\b|\bextra unit\b/, 'Raro: parece un añadido de venta (upsell), no un producto'],
  [/\bvaper?s?\b|\bvapeo\b|\bpods? desechables?\b|\bcigarrillos? electronicos?\b|\bnicotina\b/, 'Raro: vapeo, revisar si se puede vender'],
  [RE_ADULTOS, 'Raro: producto para adultos, revisar dónde se enseña'],
  [/\balmacenamiento secreto\b|\bcaja (fuerte )?oculta\b/, 'Raro: revisar'],
];

/** Clave para encontrar fichas repetidas: el nombre sin tildes, mayúsculas ni signos. */
export function claveDuplicado(nombre: string): string {
  return normalizar(nombre).replace(/[^a-z0-9]+/g, ' ').trim();
}

export interface DatosCalidad {
  nombre: string;
  nombreProveedor?: string | null;
  refProveedor: string;
  proveedorId: string;
  categoriaDudosa?: boolean;
  categoriaProveedor?: string | null;
  // Cuántas fichas (principales) tienen este mismo nombre
  mismoNombre?: number;
  // La descripción guardada (se mira tal como la vería el cliente)
  descripcion?: string | null;
}

export function motivosCalidad(d: DatosCalidad): string[] {
  const motivos: string[] = [];
  // El catálogo de ejemplo (proveedor sin clave): sus refs son 'dropea-mochila-1'
  if (/^(dropea|bigbuy)-[a-z]/i.test(d.refProveedor)) motivos.push('Producto de ejemplo: no se puede enviar');
  const n = normalizar(d.nombreProveedor || d.nombre);
  for (const [re, motivo] of RAROS) {
    if (re.test(n)) {
      motivos.push(motivo);
      break;
    }
  }
  if (llevaMarcaVendedor(d.nombreProveedor)) motivos.push('Nombre con marca de vendedor (el cliente no la ve)');
  if ((d.mismoNombre ?? 1) > 1) motivos.push(`Posible duplicado: ${d.mismoNombre} fichas con el mismo nombre`);
  if (d.categoriaDudosa) {
    motivos.push(d.categoriaProveedor ? `Categoría dudosa (en el proveedor: ${d.categoriaProveedor})` : 'Categoría dudosa');
  }
  if (d.descripcion !== undefined) motivos.push(...motivosDescripcion(d.descripcion ?? '', d.nombre));
  return motivos;
}

/** Avisos de la descripción, mirada tal como la ve el cliente (ya filtrada). Solo marca. */
export function motivosDescripcion(guardada: string, nombre: string): string[] {
  const bloques = descripcionParaMostrar(guardada, nombre);
  const motivos: string[] = [];
  if (conTextoDeVendedor(bloques)) motivos.push('Descripción con texto para revendedores');
  const pobre = descripcionPobre(bloques, nombre);
  if (pobre === 'vacia') motivos.push('Descripción vacía o pobre: el cliente no ve ninguna');
  else if (pobre === 'pobre') motivos.push('Descripción vacía o pobre: apenas dice más que el nombre');
  return motivos;
}
