# modules/chat-inbox

**Siempre activo** (sin interruptor). Bandeja de **solo lectura**: espejo en tiempo real de los chats de WhatsApp. No envía mensajes.

## Qué hace

Expone lo que `chat-history` ya guarda: lista de chats con buscador, mensajes de cada chat y un stream en vivo. El front lo usa en la página **Chats** del navbar.

## API (requiere sesión, ver `core/auth/README.md`)

| Ruta                                           | Descripción                                                                                                                                                                                       |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /panel/chats?search=&limit=&offset=`      | Contactos con mensajes, el más reciente primero. `search` busca en nombre de perfil de WhatsApp, teléfono **y texto de los mensajes**                                            |
| `GET /panel/chats/:id/messages?limit=&before=` | Mensajes en orden cronológico; `before` = id del mensaje más antiguo cargado (paginación hacia atrás). Devuelve `{ contacto, mensajes, hayMas }`                                                  |
| `GET /panel/chats/stream`                      | **Server-Sent Events**. Eventos `mensaje` (`{chat, mensaje}`, para mensajes nuevos de cliente, humano, ia y automático) y `estado` (`{contactoId, mensaje}`, entregado/fallido); `ping` cada 25 s |

## Cómo

- `ChatHistoryService` emite un aviso ligero (`ChatEventsService`, un `Subject` de RxJS) cada vez que guarda un mensaje o un estado.
- `ChatInboxService` lo enriquece **una sola vez** (consulta el mensaje y el contacto) y lo reparte a todos los clientes conectados.
- Orden de la lista: último mensaje (`COALESCE(fecha_en, creado_en)`), una consulta con `LATERAL` por contacto.
- Origen de cada mensaje: `cliente`, `humano` (escrito desde la app WhatsApp Business, llega como eco), `ia`, `automatico`.
- SSE no permite headers en `EventSource`; el front usa `fetch` con `Authorization: Bearer` (misma sesión).

## Límites conocidos

- Solo hay lo guardado **desde que se conectó el webhook**; el historial anterior de WhatsApp no se importa (los eventos `history` se ignoran).
- Adjuntos (imagen, audio, documentos…) se muestran como `[tipo]`: no se descargan ni se guardan.
- No hay "no leídos".
- El estado en tiempo real es en memoria de un solo proceso (con varias instancias habría que pasar el `Subject` a Redis).

## Recursos

`database/PrismaService` (PostgreSQL), `modules/chat-history` (eventos). Sin APIs externas ni timers (solo el latido SSE).
