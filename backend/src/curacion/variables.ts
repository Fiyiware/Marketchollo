// Ajustes que se pueden fijar con variables de entorno (Railway). Si la
// variable está puesta, MANDA sobre lo guardado en el panel, y el panel lo
// dice (`fijadosPorVariable`). Sin la variable, vale lo del panel.
import type { Ajustes } from '@prisma/client';

type Clave = keyof Omit<Ajustes, 'id' | 'updatedAt'>;

export const VARIABLES: Partial<Record<Clave, { env: string; tipo: 'entero' | 'decimal' | 'si_no' }>> = {
  filtroRentabilidad: { env: 'FILTRO_RENTABILIDAD', tipo: 'si_no' },
  pvpMinimoCent: { env: 'PVP_MINIMO_CENT', tipo: 'entero' },
  beneficioMinimoCent: { env: 'BENEFICIO_MINIMO_CENT', tipo: 'entero' },
  margenNetoMinimoPct: { env: 'MARGEN_NETO_MINIMO_PCT', tipo: 'decimal' },
  masVendidoMinUnidades: { env: 'MAS_VENDIDO_MIN_UNIDADES', tipo: 'entero' },
  masVendidoTopCategoria: { env: 'MAS_VENDIDO_TOP_CATEGORIA', tipo: 'entero' },
  revisarNotaMax: { env: 'REVISAR_NOTA_MAX', tipo: 'decimal' },
  revisarNotaMinResenas: { env: 'REVISAR_NOTA_MIN_RESENAS', tipo: 'entero' },
  revisarIncidenciasMin: { env: 'REVISAR_INCIDENCIAS_MIN', tipo: 'entero' },
  revisarIncidenciasPct: { env: 'REVISAR_INCIDENCIAS_PCT', tipo: 'decimal' },
  revisarDiasSinVenta: { env: 'REVISAR_DIAS_SIN_VENTA', tipo: 'entero' },
  // Pagos (panel → Pagos)
  contraReembolso: { env: 'CONTRA_REEMBOLSO', tipo: 'si_no' },
  recargoReembolsoCent: { env: 'RECARGO_REEMBOLSO_CENT', tipo: 'entero' },
  reembolsoMaxCent: { env: 'REEMBOLSO_MAX_CENT', tipo: 'entero' },
  reembolsoMinCent: { env: 'REEMBOLSO_MIN_CENT', tipo: 'entero' },
};

function leerValor(texto: string, tipo: 'entero' | 'decimal' | 'si_no'): number | boolean | undefined {
  const t = texto.trim().toLowerCase();
  if (tipo === 'si_no') {
    if (['true', '1', 'si', 'sí', 'on'].includes(t)) return true;
    if (['false', '0', 'no', 'off'].includes(t)) return false;
    return undefined;
  }
  const n = Number(t.replace(',', '.'));
  if (!Number.isFinite(n) || n < 0) return undefined;
  return tipo === 'entero' ? Math.round(n) : n;
}

/** Ajustes con las variables de entorno aplicadas encima. Las mal escritas se ignoran. */
export function aplicarVariables(
  ajustes: Ajustes,
  env: Record<string, string | undefined>,
): { ajustes: Ajustes; fijadosPorVariable: string[] } {
  const salida = { ...ajustes } as Record<string, unknown>;
  const fijados: string[] = [];
  for (const [clave, v] of Object.entries(VARIABLES)) {
    const texto = env[v!.env];
    if (texto === undefined || texto === '') continue;
    const valor = leerValor(texto, v!.tipo);
    if (valor === undefined) continue;
    salida[clave] = valor;
    fijados.push(clave);
  }
  return { ajustes: salida as unknown as Ajustes, fijadosPorVariable: fijados };
}
