// Nuestras categorías, y cómo se traducen las de cada proveedor a ellas.
//
// Las del proveedor cambian de nombre y de árbol sin avisar; las nuestras no.
// La traducción es por palabras clave sobre el nombre de su categoría: lo que
// no encaja va a 'otros' y se ve en el panel para añadir la palabra que falte.

export const CATEGORIAS = [
  { id: 'electronica', nombre: 'Electrónica', color: '#cfe3ff', claves: ['electr', 'audio', 'auricular', 'altavoz', 'móvil', 'movil', 'smartwatch', 'reloj', 'cargador', 'informát', 'gadget', 'tecnolog'] },
  { id: 'hogar', nombre: 'Hogar y cocina', color: '#ffe1c7', claves: ['hogar', 'cocina', 'casa', 'menaje', 'decorac', 'ilumin', 'limpieza', 'baño', 'organiz'] },
  { id: 'moda', nombre: 'Moda', color: '#ffd3df', claves: ['moda', 'ropa', 'calzado', 'zapat', 'bolso', 'mochila', 'gafas', 'complement', 'joy'] },
  { id: 'belleza', nombre: 'Belleza', color: '#f3dcff', claves: ['belleza', 'cosmét', 'cosmet', 'cuidado personal', 'maquill', 'cabello', 'depil', 'ipl', 'salud'] },
  { id: 'deporte', nombre: 'Deporte', color: '#cdf3e1', claves: ['deporte', 'fitness', 'yoga', 'bici', 'camping', 'aire libre', 'gimnasio'] },
  { id: 'juguetes', nombre: 'Juguetes', color: '#fff0a8', claves: ['juguete', 'juego', 'bebé', 'bebe', 'infantil', 'niño'] },
  { id: 'mascotas', nombre: 'Mascotas', color: '#e8e0d2', claves: ['mascota', 'perro', 'gato', 'animal'] },
  { id: 'jardin', nombre: 'Jardín', color: '#d6efc2', claves: ['jardín', 'jardin', 'huerto', 'riego', 'terraza', 'solar', 'bricolaje', 'herramienta'] },
  { id: 'otros', nombre: 'Otros chollos', color: '#eeeeee', claves: [] },
] as const;

export type IdCategoria = (typeof CATEGORIAS)[number]['id'];

export function traducirCategoria(...nombres: (string | undefined | null)[]): IdCategoria {
  const texto = nombres.filter(Boolean).join(' ').toLowerCase();
  for (const c of CATEGORIAS) {
    if (c.claves.some((k) => texto.includes(k))) return c.id;
  }
  return 'otros';
}
