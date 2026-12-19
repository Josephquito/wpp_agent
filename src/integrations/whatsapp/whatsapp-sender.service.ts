// src/integrations/whatsapp/whatsapp-sender.service.ts
import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';

@Injectable()
export class WhatsappSenderService {
  private readonly logger = new Logger(WhatsappSenderService.name);

  /** Envía un texto libre (válido dentro de las 24 h desde el último mensaje del cliente). Devuelve el wamid. */
  async sendText(telefono: string, texto: string): Promise<string> {
    const token = process.env.WHATSAPP_TOKEN;
    const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    if (!token || !phoneId) {
      throw new Error(
        'Faltan WHATSAPP_TOKEN o WHATSAPP_PHONE_NUMBER_ID en el .env',
      );
    }
    // Dualhook (coexistencia) imita la Graph API de Meta; solo soporta v25.0
    const base = (
      process.env.WHATSAPP_API_BASE_URL ?? 'https://api.dualhook.com'
    ).replace(/\/$/, '');
    const version = process.env.WHATSAPP_API_VERSION ?? 'v25.0';

    try {
      const res = await axios.post(
        `${base}/${version}/${phoneId}/messages`,
        {
          messaging_product: 'whatsapp',
          to: telefono.replace(/[^0-9]/g, ''),
          type: 'text',
          text: { body: texto },
        },
        { headers: { Authorization: `Bearer ${token}` }, timeout: 15000 },
      );
      return res.data?.messages?.[0]?.id as string;
    } catch (err: any) {
      const detalle = err.response?.data?.error?.message ?? err.message;
      this.logger.error(
        `El proveedor rechazó el envío a ${telefono}: ${detalle}`,
      );
      throw new Error(`WhatsApp: ${detalle}`);
    }
  }
}
