// Analítica de producto con PostHog, en la región de la UE.
//
// Sin EXPO_PUBLIC_POSTHOG_KEY no se carga nada ni se manda nada. Sin session
// replay y sin identificar a nadie por su correo: el distinct_id es anónimo.
// La clave se mete en el JavaScript AL COMPILAR (Dockerfile, ARG): después de
// ponerla en Railway hay que volver a desplegar. Ver docs/analitica.md.
// Para saber DÓNDE se pierde la gente en la compra no hace falta saber QUIÉN.
import { usePathname } from 'expo-router';
import PostHog, { PostHogProvider } from 'posthog-react-native';
import { ReactNode, useEffect, useRef } from 'react';

const CLAVE = process.env.EXPO_PUBLIC_POSTHOG_KEY;
const HOST = process.env.EXPO_PUBLIC_POSTHOG_HOST || 'https://eu.i.posthog.com';

// persistence 'memory': no se guarda nada en el dispositivo (ni cookies ni
// almacenamiento local), así que no hace falta banner de consentimiento
// (LSSI art. 22.2; ver docs/legal/cookies.md). A cambio, cada visita cuenta
// como un visitante nuevo: el embudo se mide por visita, que es lo que importa.
export const posthog = CLAVE ? new PostHog(CLAVE, { host: HOST, persistence: 'memory' }) : null;

/** Eventos del embudo: ver_producto, anadir_carrito, iniciar_pago, pedido_pagado. */
export function capturar(evento: string, propiedades?: Record<string, string | number | boolean | null>) {
  posthog?.capture(evento, propiedades);
}

function RastreadorDeRuta() {
  const ruta = usePathname();
  const anterior = useRef<string | null>(null);
  useEffect(() => {
    if (!posthog || ruta === anterior.current) return;
    anterior.current = ruta;
    void posthog.screen(ruta);
  }, [ruta]);
  return null;
}

export function AnalyticsProvider({ children }: { children: ReactNode }) {
  if (!posthog) return <>{children}</>;
  return (
    <PostHogProvider client={posthog} autocapture={{ captureScreens: false, captureTouches: false }}>
      <RastreadorDeRuta />
      {children}
    </PostHogProvider>
  );
}
