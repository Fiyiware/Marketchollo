// Correo transaccional con Resend (por HTTP, sin SDK).
//
// Sin RESEND_API_KEY no se manda nada: se escribe en el log lo que se habría
// mandado. Así en local se ve sin llenar el buzón de nadie.
import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class CorreoService {
  private readonly logger = new Logger(CorreoService.name);

  get configurado() {
    return Boolean(process.env.RESEND_API_KEY?.trim());
  }

  /** true si salió (o, sin RESEND_API_KEY, si se escribió en el log). */
  async enviar(para: string, asunto: string, html: string): Promise<boolean> {
    const clave = process.env.RESEND_API_KEY?.trim();
    const de = process.env.CORREO_REMITENTE?.trim() || 'Marketchollo <hola@marketchollo.com>';
    if (!clave) {
      this.logger.log(`[correo sin enviar: falta RESEND_API_KEY] a ${para}: ${asunto}`);
      return true;
    }
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${clave}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: de, to: [para], subject: asunto, html }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) {
        this.logger.error(`Resend ${res.status}: ${(await res.text()).slice(0, 300)}`);
        return false;
      }
      return true;
    } catch (e) {
      // Un correo que no sale no puede tumbar un pedido ya pagado.
      this.logger.error(`No se pudo enviar el correo a ${para}: ${(e as Error).message}`);
      return false;
    }
  }
}
