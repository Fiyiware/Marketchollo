// Comprobaciones al arrancar. En producción, si falta una pieza de seguridad
// la aplicación NO arranca: es mejor una caída visible en Railway que una
// tienda cobrando con un secreto de sesión por defecto.
export function informeDeArranque(env: NodeJS.ProcessEnv): string | null {
  if (env.NODE_ENV !== 'production') return null;
  const faltan: string[] = [];
  if (!env.DATABASE_URL) faltan.push('DATABASE_URL');
  if (!env.JWT_SECRET || env.JWT_SECRET.length < 32) faltan.push('JWT_SECRET (mínimo 32 caracteres)');
  if (env.STRIPE_SECRET_KEY && !env.STRIPE_WEBHOOK_SECRET) faltan.push('STRIPE_WEBHOOK_SECRET');
  if (!faltan.length) return null;
  return `No se arranca: faltan variables obligatorias en producción:\n  - ${faltan.join('\n  - ')}`;
}
