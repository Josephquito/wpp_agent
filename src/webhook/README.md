# webhook/

Canal de entrada: recibe los eventos de WhatsApp Business (Meta).

**Qué hace:**

- `GET /webhook`: verificación inicial de Meta (`hub.verify_token` vs `WHATSAPP_VERIFY_TOKEN`).
- `POST /webhook`: `parseWebhook` (`webhook.parser.ts`) convierte el payload crudo en eventos tipados (`webhook.types.ts`) y `WebhookService` los loguea de forma legible y delega en los módulos.

**Eventos (recorre todas las entries/changes):**

| Evento                     | Origen en Meta                                         | Log                                                            |
| -------------------------- | ------------------------------------------------------ | -------------------------------------------------------------- |
| `mensaje` origen `cliente` | field `messages`                                       | `💬 CLIENTE +593… (Perfil): "texto"` (avisa a la intranet) |
| `mensaje` origen `humano`  | field `smb_message_echoes` (cliente = `to`)            | `📱 HUMANO → +593…: "texto"`                                   |
| `estado`                   | `statuses` (sent/delivered/failed; `read` se descarta) | `📤/📬/❌ … → +593… (…wamid)`; fallos con código y detalle     |
| `ignorado`                 | `history`, `smb_app_state_sync`, otros                 | nivel debug                                                    |

Cada evento `mensaje`/`estado` se guarda en `chat-history` (siempre, aunque `ai-agent` esté apagado). Un fallo al guardar se loguea pero nunca rompe la respuesta 200 a Meta. **Dispara:** `integrations/intranet` (cada mensaje del cliente, en segundo plano), `chat-history` y `ai-agent` (solo mensajes de texto del cliente).

**Cómo:** solo orquesta. No decide si una función está activa: cada módulo se auto-protege con su flag. Para una función nueva que reaccione a mensajes, inyectar su servicio en `WebhookService` y llamarlo.

**Seguridad:** si `WHATSAPP_APP_SECRET` está definido, el POST exige `X-Hub-Signature-256` válida (403 si no); sin él se avisa en el log. **Recursos:** env `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`. Siempre responde 200 `{status}` a Meta.

## Historial de la coexistencia (`history`)
Al conectar el número, Meta envía **una sola vez** el historial de chats (hasta 180 días, sin grupos) en trozos (`metadata.phase` 0/1/2, `chunk_order`, `progress`). El parser lo convierte en `EventoHistorial` y `ChatHistoryService.importarHistorial` lo guarda con `createMany(skipDuplicates)`:
- Origen: `humano` si `from` es el número del negocio, `cliente` si no. Estado `history_context` (DELIVERED/READ/PLAYED → entregado, SENT → enviado, ERROR → fallido).
- Idempotente por `wamid`; no dispara la IA ni emite eventos en vivo.
- Si el negocio rechazó compartirlo (error 2593109) solo se registra un aviso.
- Chats donde Meta no da teléfono (solo BSUID) se omiten.
- Media llega como `media_placeholder` (se ve como `[media_placeholder]`).
- Meta solo permite pedirlo en las **primeras 24 h** tras conectar, y una vez; si ya pasó, hay que desconectar y reconectar el número.
