# modules/chat-history

**Siempre activo:** no tiene interruptor en el panel. Es parte esencial del agente: guarda todo el historial aunque `ai-agent` esté apagado. Conectado al `webhook`.

## Qué hace

Guarda el historial de chats: contactos y mensajes (con su origen y la hora de cada estado).

## Cómo (`ChatHistoryService`)

| Método              | Cuándo usarlo                                                                                                                                                      |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `registrarEntrante` | field `messages` (origen `cliente`). Guarda también `nombrePerfilWhatsapp`, `usuarioMeta`, `primerMensajeEn`, `ultimoMensajeClienteEn`.                            |
| `registrarSaliente` | `humano`: eco `smb_message_echoes` (el cliente es `to`). `ia`/`automatico`: lo llama nuestro código al enviar por API con el wamid que devuelve Meta (no hay eco). |
| `aplicarEstado`     | evento `statuses` (`sent`/`delivered`/`failed`) por wamid.                                                                                                         |

- **Idempotente** por `wamid` (upsert).
- **Tolera desorden:** cada estado tiene su columna; si un estado llega antes que su mensaje se crea una fila con `origen = null` que `registrarSaliente` completa después.
- **Actividad del contacto:** `ultimoEntregadoEn` solo avanza; `delivered` pone `fallosConsecutivos = 0`, `failed` lo incrementa (una vez por wamid). **No se registra el estado "leído"**: los eventos `read` se descartan en el parser (que el cliente responda ya implica que leyó).
- Si el contacto no existe lo crea solo con teléfono (+ nombre de perfil de WhatsApp). El nombre del cliente ("Cliente N") vive solo en la intranet.

- **Eventos en vivo:** cada mensaje/estado guardado emite un aviso en `ChatEventsService`; `chat-inbox` lo convierte en tiempo real.

## Pendiente

- Probar con payloads reales: `usuarioMeta` (EC.…) y los ecos de `smb_message_echoes`.
- Registrar los mensajes `ia`/`automatico` cuando exista el envío por API (`registrarSaliente`).
- Probar si los saludos/ausencia de la app Business llegan como ecos (se confundirían con `humano`).

## Recursos

`database/PrismaService` (PostgreSQL, env `DATABASE_URL`), `common/normalize-phone`.
