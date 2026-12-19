// src/webhook/webhook.parser.ts
import { normalizePhone } from '../common/normalize-phone';
import type { EstadoMensaje } from '../modules/chat-history/chat-history.service';
import type { EventoWebhook, MensajeHistorial } from './webhook.types';

const ESTADOS: EstadoMensaje[] = ['sent', 'delivered', 'failed'];
const FIELDS_IGNORADOS = ['smb_app_state_sync'];

/** Meta manda el timestamp en segundos (string). */
const aFecha = (ts: unknown): Date => {
  const n = Number(ts);
  return Number.isFinite(n) && n > 0 ? new Date(n * 1000) : new Date();
};

/**
 * Convierte el payload crudo de Meta en una lista de eventos tipados.
 * Recorre TODAS las entries/changes (no solo la primera).
 */
export function parseWebhook(body: any): EventoWebhook[] {
  if (body?.object !== 'whatsapp_business_account') {
    return [{ kind: 'ignorado', motivo: `object="${body?.object}"` }];
  }

  const eventos: EventoWebhook[] = [];

  for (const entry of body.entry ?? []) {
    for (const change of entry?.changes ?? []) {
      const field: string = change?.field;
      const value = change?.value ?? {};

      if (FIELDS_IGNORADOS.includes(field)) {
        eventos.push({ kind: 'ignorado', motivo: `field "${field}"` });
        continue;
      }

      if (field === 'history') {
        const negocio = normalizePhone(
          value.metadata?.display_phone_number ?? '',
        );
        for (const h of value.history ?? []) {
          const err = h?.errors?.[0];
          const chats: Extract<EventoWebhook, { kind: 'historial' }>['chats'] =
            [];
          for (const t of h?.threads ?? []) {
            const tel = normalizePhone(t?.context?.wa_id ?? t?.id ?? '');
            if (!tel) continue; // sin teléfono (solo BSUID): no se puede asociar
            const mensajes: MensajeHistorial[] = [];
            for (const m of t.messages ?? []) {
              if (!m?.id) continue;
              const deNegocio =
                !!negocio && normalizePhone(m.from ?? '') === negocio;
              const st = m.history_context?.status;
              mensajes.push({
                wamid: m.id,
                origen: deNegocio ? ('humano' as const) : ('cliente' as const),
                tipo: m.type ?? 'text',
                texto: m.text?.body,
                fecha: aFecha(m.timestamp),
                // READ/PLAYED implican entregado (no guardamos lectura)
                estado: !deNegocio
                  ? undefined
                  : st === 'ERROR'
                    ? ('fallido' as const)
                    : st === 'SENT'
                      ? ('enviado' as const)
                      : st === 'DELIVERED' || st === 'READ' || st === 'PLAYED'
                        ? ('entregado' as const)
                        : undefined,
              });
            }
            chats.push({
              telefono: tel,
              usuarioMeta: t?.context?.user_id,
              mensajes,
            });
          }
          eventos.push({
            kind: 'historial',
            fase: h?.metadata?.phase,
            trozo: h?.metadata?.chunk_order,
            progreso: h?.metadata?.progress,
            rechazado: err
              ? (err.error_data?.details ?? err.message ?? err.title)
              : undefined,
            chats,
          });
        }
        continue;
      }

      if (field === 'smb_message_echoes') {
        for (const m of value.message_echoes ?? []) {
          if (!m?.id || !m?.to) continue;
          eventos.push({
            kind: 'mensaje',
            origen: 'humano',
            wamid: m.id,
            telefono: normalizePhone(m.to),
            tipo: m.type ?? 'text',
            texto: m.text?.body,
            fecha: aFecha(m.timestamp),
          });
        }
        continue;
      }

      if (field === 'messages') {
        const perfiles = new Map<string, any>(
          (value.contacts ?? []).map((c: any) => [c?.wa_id, c]),
        );

        for (const m of value.messages ?? []) {
          if (!m?.id || !m?.from) {
            // Sin teléfono (solo BSUID/username): no se puede crear cliente ni guardar el chat
            if (m?.id)
              eventos.push({
                kind: 'ignorado',
                motivo: `mensaje ${m.id} sin teléfono (from_user_id=${m.from_user_id ?? '?'})`,
              });
            continue;
          }
          const perfil = perfiles.get(m.from) ?? value.contacts?.[0];
          eventos.push({
            kind: 'mensaje',
            origen: 'cliente',
            wamid: m.id,
            telefono: normalizePhone(m.from),
            tipo: m.type ?? 'text',
            texto: m.text?.body,
            fecha: aFecha(m.timestamp),
            nombrePerfilWhatsapp: perfil?.profile?.name,
            usuarioMeta: perfil?.user_id ?? m.from_user_id,
          });
        }

        for (const s of value.statuses ?? []) {
          if (!s?.id || !s?.recipient_id) continue;
          // "read" se descarta a propósito: no registramos si el cliente lee
          if (s.status === 'read') continue;
          if (!ESTADOS.includes(s.status)) {
            eventos.push({
              kind: 'ignorado',
              motivo: `estado desconocido "${s.status}"`,
            });
            continue;
          }
          const err = s.errors?.[0];
          eventos.push({
            kind: 'estado',
            wamid: s.id,
            telefono: normalizePhone(s.recipient_id),
            estado: s.status,
            fecha: aFecha(s.timestamp),
            error: err
              ? {
                  codigo: err.code,
                  detalle: err.error_data?.details ?? err.message ?? err.title,
                }
              : undefined,
          });
        }
        continue;
      }

      eventos.push({ kind: 'ignorado', motivo: `field "${field}"` });
    }
  }

  return eventos;
}
