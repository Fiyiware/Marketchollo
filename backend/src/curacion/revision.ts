// "Para revisar": avisos del panel de rendimiento. Nunca desactiva nada: solo
// marca y explica por qué. Lo que se haga con el producto lo decide el admin.

export interface ReglasRevision {
  revisarNotaMax: number; // nota media por debajo de esto...
  revisarNotaMinResenas: number; // ...con al menos tantas reseñas
  revisarIncidenciasMin: number; // incidencias en 90 días
  revisarIncidenciasPct: number; // o este % de las unidades vendidas en 90 días
  revisarDiasSinVenta: number;
}

export interface MetricasProducto {
  notaMedia: number | null;
  resenas: number;
  incidencias90d: number;
  unidades90d: number;
  diasSinVender: number;
  // No le queda ninguna imagen que se vea (Producto.conImagen = false)
  sinImagen?: boolean;
}

/** Mínimo de incidencias para que cuente el porcentaje: 1 de 2 vendidas es mala suerte, no un patrón. */
export const MIN_INCIDENCIAS_PARA_PCT = 2;

export function motivosRevision(m: MetricasProducto, r: ReglasRevision): string[] {
  const motivos: string[] = [];
  // Primero: en la tienda sale con el dibujo de la marca y al final del listado
  if (m.sinImagen) motivos.push('Sin foto que se vea');
  if (m.notaMedia !== null && m.resenas >= r.revisarNotaMinResenas && m.notaMedia < r.revisarNotaMax) {
    motivos.push(`Nota ${m.notaMedia.toLocaleString('es-ES')} con ${m.resenas} reseñas`);
  }
  const tasa = m.unidades90d > 0 ? m.incidencias90d / m.unidades90d : 0;
  if (m.incidencias90d >= r.revisarIncidenciasMin) {
    motivos.push(`${m.incidencias90d} incidencias en 90 días`);
  } else if (m.incidencias90d >= MIN_INCIDENCIAS_PARA_PCT && tasa >= r.revisarIncidenciasPct) {
    motivos.push(`${m.incidencias90d} incidencias de ${m.unidades90d} unidades (${Math.round(tasa * 100)} %)`);
  }
  if (r.revisarDiasSinVenta > 0 && m.diasSinVender >= r.revisarDiasSinVenta) {
    motivos.push(`${m.diasSinVender} días sin vender`);
  }
  return motivos;
}

export const DIA_MS = 86_400_000;

export function diasEntre(desde: Date, hasta: Date): number {
  return Math.max(0, Math.floor((hasta.getTime() - desde.getTime()) / DIA_MS));
}
