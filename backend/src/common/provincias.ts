// Provincias a las que enviamos (solo península) y su prefijo de código postal.
//
// Por qué existe: el pedido MC-000018 se guardó con provincia "object:75" (un
// valor basura que metió el autorrelleno del navegador en el campo de texto).
// Desde aquí la provincia SIEMPRE es uno de estos nombres:
//  - la app la deduce del código postal (no hay campo libre);
//  - el backend acepta el nombre en castellano o en la lengua cooficial, sin
//    importar tildes ni mayúsculas, lo guarda con el nombre de esta lista y
//    exige que case con el código postal;
//  - lo que no sea una provincia peninsular, se rechaza.
//
// Hay una copia para la app en movil/src/lib/provincias.ts: si cambia una,
// cambia la otra.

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

export const NOMBRES_PROVINCIA: readonly string[] = Object.values(PROVINCIAS);

/** Otros nombres con los que puede llegar la misma provincia. */
const ALIAS: Record<string, string> = {
  araba: 'Álava',
  'araba/alava': 'Álava',
  'alava/araba': 'Álava',
  alacant: 'Alicante',
  'alicante/alacant': 'Alicante',
  castello: 'Castellón',
  'castellon/castello': 'Castellón',
  'castello de la plana': 'Castellón',
  'castellon de la plana': 'Castellón',
  'la coruna': 'A Coruña',
  coruna: 'A Coruña',
  'a coruna': 'A Coruña',
  gerona: 'Girona',
  guipuzcoa: 'Gipuzkoa',
  lerida: 'Lleida',
  rioja: 'La Rioja',
  orense: 'Ourense',
  'principado de asturias': 'Asturias',
  'comunidad de madrid': 'Madrid',
  'region de murcia': 'Murcia',
  'comunidad foral de navarra': 'Navarra',
  nafarroa: 'Navarra',
  valencia: 'Valencia',
  'valencia/valencia': 'Valencia',
  vizcaya: 'Bizkaia',
  biscay: 'Bizkaia',
};

/** "  CÁCERES " → "caceres": sin tildes, minúsculas, espacios simples. */
function clave(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s*\/\s*/g, '/')
    .replace(/\s+/g, ' ')
    .trim();
}

const POR_CLAVE = new Map<string, string>([
  ...NOMBRES_PROVINCIA.map((n) => [clave(n), n] as [string, string]),
  ...Object.entries(ALIAS).map(([k, v]) => [clave(k), v] as [string, string]),
]);

/**
 * El nombre que guardamos para lo que escribió el cliente, o null si no es
 * una provincia peninsular ("object:75", "Baleares", "Las Palmas"...).
 */
export function provinciaValida(texto: unknown): string | null {
  if (typeof texto !== 'string') return null;
  return POR_CLAVE.get(clave(texto)) ?? null;
}

/** La provincia de un código postal peninsular ("28013" → "Madrid"), o null. */
export function provinciaDeCodigoPostal(cp: unknown): string | null {
  if (typeof cp !== 'string' || !/^\d{5}$/.test(cp.trim())) return null;
  return PROVINCIAS[cp.trim().slice(0, 2)] ?? null;
}

/** null si la provincia casa con el código postal; si no, el mensaje para el cliente. */
export function errorProvinciaCodigoPostal(codigoPostal: string, provincia: string): string | null {
  const delCp = provinciaDeCodigoPostal(codigoPostal);
  if (!delCp || delCp === provincia) return null;
  return `El código postal ${codigoPostal} es de ${delCp}. Revisa la provincia o el código postal.`;
}
