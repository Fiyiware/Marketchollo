// El bucket (S3 compatible, p. ej. un bucket de Railway). Opcional: sin él,
// las imágenes se sirven pidiéndolas a Dropea y con caché del navegador.
//
// Variables (vale cualquiera de los dos nombres):
//   IMAGENES_BUCKET            o BUCKET
//   IMAGENES_ENDPOINT          o ENDPOINT
//   IMAGENES_REGION            o REGION            (por defecto 'auto')
//   IMAGENES_ACCESS_KEY_ID     o ACCESS_KEY_ID
//   IMAGENES_SECRET_ACCESS_KEY o SECRET_ACCESS_KEY
import { CopyObjectCommand, DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

export interface ConfigAlmacen {
  bucket: string;
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
}

export function configAlmacen(env: Record<string, string | undefined>): ConfigAlmacen | null {
  const v = (a: string, b: string) => (env[a] || env[b] || '').trim();
  const c = {
    bucket: v('IMAGENES_BUCKET', 'BUCKET'),
    endpoint: v('IMAGENES_ENDPOINT', 'ENDPOINT'),
    region: v('IMAGENES_REGION', 'REGION') || 'auto',
    accessKeyId: v('IMAGENES_ACCESS_KEY_ID', 'ACCESS_KEY_ID'),
    secretAccessKey: v('IMAGENES_SECRET_ACCESS_KEY', 'SECRET_ACCESS_KEY'),
  };
  return c.bucket && c.endpoint && c.accessKeyId && c.secretAccessKey ? c : null;
}

/**
 * ¿El bucket dice que el objeto no existe (404 / NoSuchKey / NotFound)? Solo
 * eso cuenta como "falta". Un fallo de red, un 403 o un 5xx es pasajero.
 */
export function esNoEncontrado(e: unknown): boolean {
  const err = e as { name?: string; Code?: string; $metadata?: { httpStatusCode?: number } } | null;
  return !!err && (err.name === 'NotFound' || err.name === 'NoSuchKey' || err.Code === 'NoSuchKey' || err.$metadata?.httpStatusCode === 404);
}

export class Almacen {
  private readonly s3: S3Client;

  constructor(private readonly c: ConfigAlmacen) {
    this.s3 = new S3Client({
      region: c.region,
      endpoint: c.endpoint,
      credentials: { accessKeyId: c.accessKeyId, secretAccessKey: c.secretAccessKey },
      // Los buckets de Railway (y casi todos los S3 compatibles) usan rutas virtuales
      forcePathStyle: process.env.IMAGENES_PATH_STYLE === 'true',
    });
  }

  async guardar(clave: string, cuerpo: Buffer, tipo: string) {
    await this.s3.send(
      new PutObjectCommand({
        Bucket: this.c.bucket,
        Key: clave,
        Body: cuerpo,
        ContentType: tipo,
        CacheControl: 'public, max-age=31536000, immutable',
      }),
    );
  }

  /** Cambia de clave una imagen ya copiada (sin volver a pedirla al proveedor). */
  async mover(de: string, a: string) {
    await this.s3.send(
      new CopyObjectCommand({
        Bucket: this.c.bucket,
        Key: a,
        CopySource: `${this.c.bucket}/${de.split('/').map(encodeURIComponent).join('/')}`,
        CacheControl: 'public, max-age=31536000, immutable',
        MetadataDirective: 'COPY',
      }),
    );
    await this.s3.send(new DeleteObjectCommand({ Bucket: this.c.bucket, Key: de })).catch(() => undefined);
  }

  /**
   * ¿Está el objeto en el bucket? true/false; si el bucket no contesta
   * (red, permisos), lanza: quien llama decide qué hacer.
   */
  async existe(clave: string): Promise<boolean> {
    try {
      await this.s3.send(new HeadObjectCommand({ Bucket: this.c.bucket, Key: clave }));
      return true;
    } catch (e) {
      if (esNoEncontrado(e)) return false;
      throw e;
    }
  }

  /** Lee un objeto del bucket (para sacar la miniatura de una copiada sin pedirla al proveedor). */
  async leer(clave: string): Promise<Buffer> {
    const r = await this.s3.send(new GetObjectCommand({ Bucket: this.c.bucket, Key: clave }));
    if (!r.Body) throw new Error('Objeto vacío');
    return Buffer.from(await r.Body.transformToByteArray());
  }

  /** URL firmada para leerla (el bucket es privado). */
  urlFirmada(clave: string, segundos: number): Promise<string> {
    return getSignedUrl(this.s3, new GetObjectCommand({ Bucket: this.c.bucket, Key: clave }), { expiresIn: segundos });
  }
}
