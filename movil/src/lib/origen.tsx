// De dónde viene la visita: los UTM de la URL por la que entró (enlace de la
// bio de Instagram o TikTok, anuncios...). Se guarda en memoria (nada en el
// dispositivo: ni cookies ni almacenamiento local, como la analítica) y se
// manda con el pedido, para ver en /admin → Rendimiento los pedidos por origen.
//
// Cada entrada desde un origen nuevo (otro utm_source, utm_medium o
// utm_campaign) se apunta como una visita (POST /api/visitas). Pasar de
// /redes a una ficha con el mismo origen no cuenta como otra visita: solo
// cambia utm_content (qué producto o botón se tocó).
// Vale el último origen (last touch). Solo en la web: la app aún no tiene enlaces.
import { usePathname } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { posthog } from './analytics';
import { api, type Origen } from './api';

let actual: Origen | null = null;

/** El origen de esta visita (o null si entró directo). */
export function origenActual(): Origen | null {
  return actual;
}

const limpio = (v: string | null | undefined) => (v && v.trim() ? v.trim().slice(0, 100) : null);

/** Los UTM de una query ("?utm_source=..."). null sin utm_source. */
export function utmDeQuery(query: string): Origen | null {
  const p = new URLSearchParams(query);
  const utmSource = limpio(p.get('utm_source'));
  if (!utmSource) return null;
  return {
    utmSource: utmSource.toLowerCase(),
    utmMedium: limpio(p.get('utm_medium'))?.toLowerCase() ?? null,
    utmCampaign: limpio(p.get('utm_campaign'))?.toLowerCase() ?? null,
    utmContent: limpio(p.get('utm_content'))?.toLowerCase() ?? null,
  };
}

/**
 * Fija el origen de la visita. Si es otro (fuente, medio o campaña), se
 * apunta como visita nueva en `ruta`; si solo cambia el contenido, no.
 */
export function fijarOrigen(o: Origen, ruta: string) {
  const nuevo = !actual || actual.utmSource !== o.utmSource || actual.utmMedium !== o.utmMedium || actual.utmCampaign !== o.utmCampaign;
  actual = o;
  // Para PostHog: todos los eventos de esta visita llevan su origen
  posthog?.register({ utm_source: o.utmSource, utm_medium: o.utmMedium, utm_campaign: o.utmCampaign, utm_content: o.utmContent });
  if (nuevo) void api.visita(ruta, o).catch(() => undefined);
}

/** Lee los UTM de la URL en cada cambio de página (va en el layout raíz). */
export function RastreadorDeOrigen() {
  const ruta = usePathname();
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const o = utmDeQuery(window.location.search);
    if (o) fijarOrigen(o, ruta);
  }, [ruta]);
  return null;
}
