// URLs limpias de producto: /producto/{nombre-en-minusculas}-{8 primeros del id}.
// El sufijo del id hace el slug único sin tener que mirar la base de datos, y
// permite encontrar el producto aunque el nombre de la URL esté mal o sea antiguo.
// Se genera con el nombre que ve el cliente (sin proveedor ni marca de vendedor)
// y se fija al crear el producto: si luego cambia el nombre, la URL no cambia.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SUFIJO = /-([0-9a-f]{8})$/;

export const MAX_SLUG_NOMBRE = 70;

export function esUuid(s: string): boolean {
  return UUID.test(s);
}

/** "Juego de 51 en 1 – Destornillador" → "juego-de-51-en-1-destornillador" (máx. `max`, cortando por palabra). */
export function slugTexto(texto: string, max = MAX_SLUG_NOMBRE): string {
  const base = (texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/ñ/g, 'n')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (base.length <= max) return base;
  const corte = base.slice(0, max + 1);
  const ultimo = corte.lastIndexOf('-');
  return (ultimo > 0 ? corte.slice(0, ultimo) : base.slice(0, max)).replace(/-+$/, '');
}

/** El slug de un producto: nombre público + "-" + 8 primeros caracteres del id. */
export function slugDeProducto(nombrePublico: string, id: string): string {
  const id8 = id.replace(/-/g, '').slice(0, 8).toLowerCase();
  return `${slugTexto(nombrePublico) || 'producto'}-${id8}`;
}

/** Los 8 caracteres del id que lleva un slug al final (null si no los lleva). */
export function id8DeSlug(slug: string): string | null {
  const m = slug.toLowerCase().match(SUFIJO);
  return m ? m[1] : null;
}
