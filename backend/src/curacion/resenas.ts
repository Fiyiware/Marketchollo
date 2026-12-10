// Reglas de las reseñas que no tocan la base de datos (con tests).

export const ESTADOS_RESENA = ['pendiente', 'aprobada', 'rechazada'] as const;
export type EstadoResena = (typeof ESTADOS_RESENA)[number];

/** "Lucía Fernández" → "Lucía F." (nunca el apellido entero ni el correo). */
export function nombrePublico(nombre: string): string {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return 'Cliente';
  const [primero, segundo] = partes;
  return segundo ? `${primero} ${segundo[0].toUpperCase()}.` : primero;
}

/** Nota media con un decimal y reparto por estrellas (índice 0 = 1 estrella). */
export function resumenNotas(estrellas: number[]): { media: number | null; total: number; reparto: number[] } {
  const reparto = [0, 0, 0, 0, 0];
  for (const e of estrellas) if (e >= 1 && e <= 5) reparto[e - 1]++;
  const total = reparto.reduce((a, b) => a + b, 0);
  const suma = reparto.reduce((t, n, i) => t + n * (i + 1), 0);
  return { media: total ? Math.round((suma / total) * 10) / 10 : null, total, reparto };
}

/** Comentario limpio: sin espacios de sobra ni caracteres de control. */
export function limpiarComentario(texto: string): string {
  return texto
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
