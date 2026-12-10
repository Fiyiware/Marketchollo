// Llamadas HTTP a proveedores, con lo que todos necesitan: cabecera de
// autorización, tiempo máximo, y traducción de 429/5xx a ErrorTransitorio
// para que quien llama sepa que puede reintentar más tarde.
import { ErrorTransitorio } from './adaptador';

export interface OpcionesPeticion {
  metodo?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  cuerpo?: unknown;
  cabeceras?: Record<string, string>;
  timeoutMs?: number;
}

export class ErrorProveedor extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly cuerpo: unknown,
  ) {
    super(message);
  }
}

export async function peticionJson<T>(
  base: string,
  ruta: string,
  token: string,
  opciones: OpcionesPeticion = {},
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${base}${ruta}`, {
      method: opciones.metodo ?? 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
        ...(opciones.cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...opciones.cabeceras,
      },
      body: opciones.cuerpo !== undefined ? JSON.stringify(opciones.cuerpo) : undefined,
      signal: AbortSignal.timeout(opciones.timeoutMs ?? 30_000),
    });
  } catch (e) {
    throw new ErrorTransitorio(`Sin respuesta de ${base}: ${(e as Error).message}`, 30_000);
  }
  const texto = await res.text();
  let datos: unknown = null;
  try {
    datos = texto ? JSON.parse(texto) : null;
  } catch {
    datos = texto;
  }
  if (res.status === 429) {
    const espera = Number(res.headers.get('retry-after')) || 60;
    throw new ErrorTransitorio(`Límite de peticiones en ${base}`, espera * 1000);
  }
  if (res.status >= 500) {
    throw new ErrorTransitorio(`Error ${res.status} en ${base}${ruta}`, 60_000);
  }
  if (!res.ok) {
    throw new ErrorProveedor(`Error ${res.status} en ${ruta}: ${texto.slice(0, 300)}`, res.status, datos);
  }
  return datos as T;
}

export const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));
