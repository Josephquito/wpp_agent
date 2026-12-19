// src/integrations/intranet/intranet.service.ts
import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';

const INTENTOS = 5;
const TIMEOUT_MS = 5000;
const ESPERA_MS = 500;

const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Cliente de la intranet (`piensa3ro/back`). La intranet es la ÚNICA base de clientes:
 * este bot solo le avisa quién escribió y ella crea el cliente / marca último contacto /
 * actualiza el nombre de WhatsApp. Contrato: `piensa3ro/back/docs/07-conexion-bot.md`.
 */
@Injectable()
export class IntranetService {
  private readonly logger = new Logger(IntranetService.name);

  /**
   * Avisa de un mensaje del cliente. NUNCA lanza ni bloquea: se llama sin `await`
   * desde el webhook para que Meta reciba siempre su 200. Idempotente (reintentable).
   */
  notificarMensajeCliente(
    telefono: string,
    nombrePerfil?: string,
    fecha?: Date,
  ): void {
    void this.enviar(telefono, nombrePerfil, fecha).catch((err: any) =>
      this.logger.error(`❌ from-bot [${telefono}]: ${err.message}`),
    );
  }

  private async enviar(
    telefono: string,
    nombre?: string,
    fecha?: Date,
  ): Promise<void> {
    const base = process.env.INTRANET_URL?.replace(/\/+$/, '');
    const apiKey = process.env.INTRANET_BOT_API_KEY;
    if (!base || !apiKey) {
      this.logger.warn(
        '⚠️ Faltan INTRANET_URL o INTRANET_BOT_API_KEY: no se avisa a la intranet',
      );
      return;
    }

    let ultimoError = '';
    for (let i = 1; i <= INTENTOS; i++) {
      try {
        const res = await axios.post(
          `${base}/customers/from-bot`,
          {
            contact: telefono,
            ...(nombre ? { name: nombre } : {}),
            // hora real del mensaje: un reintento tardío no adelanta "último contacto"
            ...(fecha ? { at: fecha.toISOString() } : {}),
          },
          { headers: { 'x-api-key': apiKey }, timeout: TIMEOUT_MS },
        );
        const r = res.data ?? {};
        if (r.ok === false) {
          // supplier / invalid_phone: no es un fallo, no hay nada más que hacer
          this.logger.log(`⏭️ from-bot [${telefono}]: ${r.reason}`);
        } else if (r.created) {
          this.logger.log(`🆕 Cliente creado en la intranet [${telefono}] id=${r.id}`);
        }
        return;
      } catch (err: any) {
        const status = err.response?.status as number | undefined;
        ultimoError = status
          ? `HTTP ${status} ${JSON.stringify(err.response?.data ?? '')}`
          : err.message;
        // 4xx (llave incorrecta, empresa no configurada…) no se arregla reintentando
        if (status && status < 500) break;
        if (i < INTENTOS) await dormir(ESPERA_MS * 2 ** (i - 1));
      }
    }
    // El próximo mensaje del cliente lo corrige solo (operación idempotente)
    this.logger.error(`❌ from-bot [${telefono}] falló: ${ultimoError}`);
  }
}
