// Qué orígenes pueden llamar a la API desde un navegador.
//
// En producción la web y la API comparten dominio, así que CORS ni entra en
// juego. Esto es para el desarrollo (Expo en localhost:8081) y para dominios
// extra que se añadan con CORS_ORIGINS. La app nativa no manda Origin.
export function origenPermitido(origen: string | undefined, env: NodeJS.ProcessEnv): boolean {
  if (!origen) return true;
  const permitidos = new Set<string>(
    (env.CORS_ORIGINS ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );
  if (env.RAILWAY_PUBLIC_DOMAIN) permitidos.add(`https://${env.RAILWAY_PUBLIC_DOMAIN}`);
  if (env.URL_PUBLICA) permitidos.add(env.URL_PUBLICA.replace(/\/$/, ''));
  if (permitidos.has(origen)) return true;
  return env.NODE_ENV !== 'production' && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origen);
}
