// Línea de tiempo del pedido para el cliente:
//   tarjeta:          Pedido recibido → Pagado → En preparación → Enviado → Entregado
//   pago al recibir:  Pedido recibido → En preparación → Enviado → Entregado
//                     (solo pedidos antiguos: retirado el 14/12/2026)
import { PAGO_AL_RECIBIR_ANTIGUO } from '../pagos/metodos';

// Cada paso con su fecha cuando la sabemos (si no, null) y si ya se ha dado.

export type ClavePaso = 'recibido' | 'pagado' | 'en_preparacion' | 'enviado' | 'entregado';

export interface PasoLineaTiempo {
  clave: ClavePaso;
  texto: string;
  fecha: Date | null;
  hecho: boolean;
}

const TEXTO: Record<ClavePaso, string> = {
  recibido: 'Pedido recibido',
  pagado: 'Pagado',
  en_preparacion: 'En preparación',
  enviado: 'Enviado',
  entregado: 'Entregado',
};

// Hasta qué paso ha llegado cada estado del pedido
const NIVEL: Record<string, number> = {
  pendiente_pago: 0,
  incidencia: 0,
  cancelado: 0,
  pagado: 1,
  en_preparacion: 2,
  enviado: 3,
  entregado: 4,
};
const NIVEL_PASO: Record<ClavePaso, number> = { recibido: 0, pagado: 1, en_preparacion: 2, enviado: 3, entregado: 4 };

export interface DatosLineaTiempo {
  estado: string;
  metodoPago: string;
  createdAt: Date;
  pagadoEn: Date | null;
  avisoEntregadoEn?: Date | null;
  subpedidos: { avisoEnviadoEn?: Date | null }[];
}

export function lineaDeTiempo(p: DatosLineaTiempo): PasoLineaTiempo[] {
  const alRecibir = p.metodoPago === PAGO_AL_RECIBIR_ANTIGUO;
  const nivel = NIVEL[p.estado] ?? 0;
  const enviadoEn =
    p.subpedidos
      .map((s) => s.avisoEnviadoEn ?? null)
      .filter((f): f is Date => f instanceof Date)
      .sort((a, b) => a.getTime() - b.getTime())[0] ?? null;
  const fechas: Record<ClavePaso, Date | null> = {
    recibido: p.createdAt,
    pagado: alRecibir ? null : p.pagadoEn,
    // Se prepara en cuanto está pagado (o aceptado, si se paga al recibir)
    en_preparacion: alRecibir ? p.createdAt : p.pagadoEn,
    enviado: enviadoEn,
    entregado: p.avisoEntregadoEn ?? null,
  };
  const claves: ClavePaso[] = alRecibir
    ? ['recibido', 'en_preparacion', 'enviado', 'entregado']
    : ['recibido', 'pagado', 'en_preparacion', 'enviado', 'entregado'];
  return claves.map((clave) => {
    // Con tarjeta, cancelado después de pagar: el pago sí se hizo
    const hecho = clave === 'recibido' || NIVEL_PASO[clave] <= nivel || (clave === 'pagado' && Boolean(p.pagadoEn));
    return { clave, texto: TEXTO[clave], fecha: hecho ? fechas[clave] : null, hecho };
  });
}
