# modules/

Una carpeta = una función del bot, independiente y apagable desde el panel.

| Módulo                | Key del panel   | Qué hace                                                               |
| --------------------- | --------------- | ---------------------------------------------------------------------- |
| `chat-history/`       | `chat-history`  | Historial de contactos y mensajes en PostgreSQL                        |
| `chat-inbox/` | — (siempre activo) | Bandeja de solo lectura: chats, búsqueda y tiempo real (SSE) |
| `business-knowledge/` | — (solo datos)  | Info, precios y reglas del negocio para el agente (CRUD en `/panel/*`) |
| `ai-agent/`           | `ai-agent`      | Responde a clientes por WhatsApp con Claude                            |

Cada módulo contiene: `*.module.ts`, servicios, `*.feature.ts` (key del flag) y un `README.md` con **qué hace, cómo, y qué recursos consume**. Reglas de dependencia y receta para crear uno nuevo: ver `../README.md`.
