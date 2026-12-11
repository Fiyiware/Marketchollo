// Colecciones de temporada («Especial Navidad e invierno»...). Aquí viven los
// nombres, las secciones y hasta cuándo se ven; qué productos van en cada
// sección está en la base de datos (tabla ColeccionProducto) y se cambia sin
// desplegar con PUT /api/admin/colecciones/:id/productos (docs/colecciones.md).
//
// Reglas de contenido: la fecha de fin solo sirve para apagar la colección.
// Nunca se enseña como cuenta atrás, ni «últimas horas», ni promesas de
// entrega antes de una fecha.
//
// Funciones puras (sin base de datos), con la fecha y las variables como
// parámetro para poder probarlas.

export interface SeccionConfig {
  id: string;
  nombre: string;
}

export interface FaseConfig {
  // Último día en que se ve, INCLUIDO, en hora de Madrid (AAAA-MM-DD)
  hasta: string;
  nombre: string;
  sub: string;
  // Las secciones que se ven en esta fase, en orden
  secciones: string[];
}

export interface ColeccionConfig {
  id: string;
  ruta: string;
  secciones: SeccionConfig[];
  // En orden de fecha: manda la primera cuyo `hasta` no ha pasado
  fases: FaseConfig[];
}

export const COLECCIONES: ColeccionConfig[] = [
  {
    id: 'navidad',
    ruta: '/navidad',
    secciones: [
      { id: 'frio', nombre: 'Para el frío' },
      { id: 'regalos', nombre: 'Regalos' },
      { id: 'decoracion', nombre: 'Decoración' },
    ],
    fases: [
      { hasta: '2027-01-06', nombre: 'Especial Navidad e invierno', sub: 'Calefactores, regalos y decoración', secciones: ['frio', 'regalos', 'decoracion'] },
      // OPCIONAL, decisión de Luiggi: que lo del frío siga hasta febrero.
      // { hasta: '2027-02-28', nombre: 'Especial invierno', sub: 'Para pasar el frío en casa', secciones: ['frio'] },
    ],
  },
];

/** La colección configurada con ese id, o undefined. */
export function configDe(id: string, colecciones: ColeccionConfig[] = COLECCIONES): ColeccionConfig | undefined {
  return colecciones.find((c) => c.id === id);
}

/** El día de hoy en Madrid, "AAAA-MM-DD" (con su horario de verano/invierno). */
export function hoyEnMadrid(ahora: Date = new Date()): string {
  // en-CA da el formato AAAA-MM-DD
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(ahora);
}

/** ¿"AAAA-MM-DD" y una fecha que existe? */
export function fechaValida(texto: string | undefined): texto is string {
  if (!texto || !/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
  const [a, m, d] = texto.split('-').map(Number);
  const f = new Date(Date.UTC(a, m - 1, d));
  return f.getUTCFullYear() === a && f.getUTCMonth() === m - 1 && f.getUTCDate() === d;
}

/** Prefijo de las variables de Railway de una colección: COLECCION_NAVIDAD_... */
export function prefijoVariables(id: string): string {
  return `COLECCION_${id.toUpperCase().replace(/[^A-Z0-9]/g, '_')}_`;
}

export interface ColeccionActiva {
  id: string;
  ruta: string;
  nombre: string;
  sub: string;
  // Las secciones de la fase en curso, en orden, con su nombre
  secciones: SeccionConfig[];
}

/**
 * La fase en curso de la colección, o null si no se ve.
 *
 * - `COLECCION_<ID>_ACTIVA=false` la apaga ya (cualquier otro valor se ignora).
 * - `COLECCION_<ID>_HASTA=AAAA-MM-DD` cambia el último día de la última fase
 *   (alarga o acorta). Una fecha mal escrita se ignora.
 */
export function coleccionActiva(config: ColeccionConfig, ahora: Date = new Date(), env: NodeJS.ProcessEnv = process.env): ColeccionActiva | null {
  const prefijo = prefijoVariables(config.id);
  if (env[`${prefijo}ACTIVA`]?.trim().toLowerCase() === 'false') return null;
  const hastaVar = env[`${prefijo}HASTA`]?.trim();
  const fases = config.fases.map((f, i) => (i === config.fases.length - 1 && fechaValida(hastaVar) ? { ...f, hasta: hastaVar } : f));
  const hoy = hoyEnMadrid(ahora);
  // Mismo formato AAAA-MM-DD: la comparación de texto es la de fechas
  const fase = fases.find((f) => hoy <= f.hasta);
  if (!fase) return null;
  const secciones = fase.secciones
    .map((id) => config.secciones.find((s) => s.id === id))
    .filter((s): s is SeccionConfig => !!s);
  if (!secciones.length) return null;
  return { id: config.id, ruta: config.ruta, nombre: fase.nombre, sub: fase.sub, secciones };
}
