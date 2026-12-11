/** Dirección pública de la tienda (enlaces de los correos, vuelta de Stripe). Sin barra final. */
export function urlPublica(env: NodeJS.ProcessEnv = process.env): string {
  return (
    env.URL_PUBLICA?.trim() ||
    (env.RAILWAY_PUBLIC_DOMAIN ? `https://${env.RAILWAY_PUBLIC_DOMAIN}` : 'http://localhost:3000')
  ).replace(/\/$/, '');
}
