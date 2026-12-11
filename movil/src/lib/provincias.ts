// Provincias a las que enviamos (solo península), por prefijo de código postal.
// Copia de backend/src/common/provincias.ts: si cambia una, cambia la otra.
// En el checkout la provincia NO se escribe: sale del código postal (así no
// puede colarse un valor basura como el "object:75" de MC-000018).

/** Prefijo de código postal → nombre que guardamos (el que entienden las transportistas). */
export const PROVINCIAS: Readonly<Record<string, string>> = {
  '01': 'Álava',
  '02': 'Albacete',
  '03': 'Alicante',
  '04': 'Almería',
  '05': 'Ávila',
  '06': 'Badajoz',
  '08': 'Barcelona',
  '09': 'Burgos',
  '10': 'Cáceres',
  '11': 'Cádiz',
  '12': 'Castellón',
  '13': 'Ciudad Real',
  '14': 'Córdoba',
  '15': 'A Coruña',
  '16': 'Cuenca',
  '17': 'Girona',
  '18': 'Granada',
  '19': 'Guadalajara',
  '20': 'Gipuzkoa',
  '21': 'Huelva',
  '22': 'Huesca',
  '23': 'Jaén',
  '24': 'León',
  '25': 'Lleida',
  '26': 'La Rioja',
  '27': 'Lugo',
  '28': 'Madrid',
  '29': 'Málaga',
  '30': 'Murcia',
  '31': 'Navarra',
  '32': 'Ourense',
  '33': 'Asturias',
  '34': 'Palencia',
  '36': 'Pontevedra',
  '37': 'Salamanca',
  '39': 'Cantabria',
  '40': 'Segovia',
  '41': 'Sevilla',
  '42': 'Soria',
  '43': 'Tarragona',
  '44': 'Teruel',
  '45': 'Toledo',
  '46': 'Valencia',
  '47': 'Valladolid',
  '48': 'Bizkaia',
  '49': 'Zamora',
  '50': 'Zaragoza',
};

/** "28013" → "Madrid"; null si no es un código postal de la península. */
export function provinciaDeCodigoPostal(cp: string): string | null {
  const limpio = cp.trim();
  if (!/^\d{5}$/.test(limpio)) return null;
  return PROVINCIAS[limpio.slice(0, 2)] ?? null;
}
