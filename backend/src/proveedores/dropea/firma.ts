// Verificación de la firma de los webhooks de Dropea.
//
// Dropea manda `X-Dropea-Signature: sha256=<base64(HMAC-SHA256(cuerpo, secreto))>`.
// El secreto (64 caracteres hex) se usa TAL CUAL como texto, no decodificado.
// La firma va sobre los bytes crudos del cuerpo: el JSON ya parseado no sirve.
// No llevan marca de tiempo, así que la protección contra repeticiones es
// deduplicar por `X-Dropea-Event-Id` (tabla EventoWebhook).
//
// SIN VERIFICAR: la documentación trae un vector de prueba; cuando tengamos
// acceso a la spec, añadirlo a firma.spec.ts.
import { createHmac, timingSafeEqual } from 'crypto';

export function firmaDropea(cuerpo: Buffer, secreto: string): string {
  return 'sha256=' + createHmac('sha256', secreto).update(cuerpo).digest('base64');
}

export function firmaDropeaValida(
  cuerpo: Buffer,
  cabecera: string | undefined,
  secreto: string | undefined,
): boolean {
  if (!cabecera || !secreto) return false;
  const esperada = Buffer.from(firmaDropea(cuerpo, secreto));
  const recibida = Buffer.from(cabecera.trim());
  return esperada.length === recibida.length && timingSafeEqual(esperada, recibida);
}

/**
 * Dropea crea una suscripción por tema y cada una puede tener su propio
 * secreto. DROPEA_WEBHOOK_SECRET admite varios separados por comas: la firma
 * vale si cuadra con cualquiera.
 */
export function firmaDropeaValidaAlguna(cuerpo: Buffer, cabecera: string | undefined, secretos: string | undefined): boolean {
  return (secretos ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .some((s) => firmaDropeaValida(cuerpo, cabecera, s));
}
