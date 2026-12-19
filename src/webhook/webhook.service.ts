// src/webhook/webhook.service.ts
import { Injectable, Logger } from '@nestjs/common';
import { IntranetService } from '../integrations/intranet/intranet.service';
import { AiAgentService } from '../modules/ai-agent/ai-agent.service';
import { ChatHistoryService } from '../modules/chat-history/chat-history.service';
import { parseWebhook } from './webhook.parser';
import type { EventoEstado, EventoMensaje } from './webhook.types';

const ICONO_ESTADO = {
  sent: '📤 ENVIADO',
  delivered: '📬 ENTREGADO',
  failed: '❌ FALLIDO',
} as const;

/** Muestra solo el final del wamid para no ensuciar el log. */
const corto = (wamid: string) => `…${wamid.slice(-8)}`;

@Injectable()
export class WebhookService {
  private readonly logger = new Logger(WebhookService.name);

  constructor(
    private readonly intranet: IntranetService,
    private readonly chatHistory: ChatHistoryService,
    private readonly aiAgent: AiAgentService,
  ) {}

  async handleIncomingMessage(body: any): Promise<{ status: string }> {
    const eventos = parseWebhook(body);
    let procesados = 0;

    for (const e of eventos) {
      switch (e.kind) {
        case 'mensaje':
          this.logMensaje(e);
          await this.guardar('mensaje', () =>
            e.origen === 'cliente'
              ? this.chatHistory.registrarEntrante(e)
              : this.chatHistory.registrarSaliente({ ...e, origen: 'humano' }),
          );
          // Solo los mensajes del cliente avisan a la intranet (crea cliente / último contacto / nombre).
          // Sin await: nunca debe retrasar ni romper el 200 a Meta.
          if (e.origen === 'cliente') {
            this.intranet.notificarMensajeCliente(
              e.telefono,
              e.nombrePerfilWhatsapp,
              e.fecha,
            );
            // El agente responde después de guardar (así ve el mensaje en el historial)
            if (e.texto) this.aiAgent.onMensajeCliente(e.telefono, e.texto);
          }
          procesados++;
          break;
        case 'estado':
          this.logEstado(e);
          await this.guardar('estado', () => this.chatHistory.aplicarEstado(e));
          procesados++;
          break;
        case 'historial': {
          if (e.rechazado) {
            this.logger.warn(`📚 Historial no compartido: ${e.rechazado}`);
            break;
          }
          const total = e.chats.reduce((n, c) => n + c.mensajes.length, 0);
          await this.guardar('historial', async () => {
            const nuevos = await this.chatHistory.importarHistorial(e.chats);
            this.logger.log(
              `📚 Historial importado: fase ${e.fase ?? '?'}, trozo ${e.trozo ?? '?'}, ${e.progreso ?? '?'}% — ${e.chats.length} chats, ${total} mensajes (${nuevos} nuevos)`,
            );
          });
          procesados++;
          break;
        }
        case 'ignorado':
          if (e.motivo.includes('sin teléfono'))
            this.logger.warn(`⚠️ Mensaje de cliente descartado: ${e.motivo}`);
          else this.logger.debug(`⏭️ Evento ignorado: ${e.motivo}`);
          break;
      }
    }

    return { status: procesados > 0 ? 'ok' : 'ignored' };
  }

  /** El historial nunca debe tumbar el webhook: Meta debe recibir siempre 200. */
  private async guardar(que: string, fn: () => Promise<void>) {
    try {
      await fn();
    } catch (err: any) {
      this.logger.error(
        `❌ No se pudo guardar ${que} en la base: ${err.message}`,
      );
    }
  }

  private logMensaje(e: EventoMensaje) {
    const contenido = e.texto ? `"${e.texto}"` : `[${e.tipo}]`;
    if (e.origen === 'cliente') {
      const nombre = e.nombrePerfilWhatsapp
        ? ` (${e.nombrePerfilWhatsapp})`
        : '';
      this.logger.log(`💬 CLIENTE ${e.telefono}${nombre}: ${contenido}`);
    } else {
      this.logger.log(`📱 HUMANO → ${e.telefono}: ${contenido}`);
    }
  }

  private logEstado(e: EventoEstado) {
    let linea = `${ICONO_ESTADO[e.estado]} → ${e.telefono} (${corto(e.wamid)})`;
    if (e.estado === 'failed' && e.error) {
      linea += ` | error ${e.error.codigo ?? '?'}: ${e.error.detalle ?? 'sin detalle'}`;
    }
    if (e.estado === 'failed') this.logger.warn(linea);
    else this.logger.log(linea);
  }
}
