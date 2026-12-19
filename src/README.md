# Arquitectura de `src/`

Bot de WhatsApp (Meta Cloud API) que ejecuta **funciones independientes** (módulos) cuando llegan mensajes. Cada función se puede encender/apagar desde un panel.

```
src/
├── core/            Infraestructura transversal (feature flags, auth/sesión). Ver core/README.md
├── panel/           API de administración: encender/apagar funciones. Ver panel/README.md
├── database/        PostgreSQL (Neon) con Prisma. Ver database/README.md
├── webhook/         Entrada de WhatsApp (canal). Ver webhook/README.md
├── modules/         Funciones del bot, una carpeta = una función. Ver modules/README.md
├── integrations/    Clientes de servicios externos reutilizables (Intranet, WhatsApp…). Ver integrations/README.md
└── common/          Utilidades puras sin estado. Ver common/README.md
```

## Reglas de dependencia

- `modules/*` pueden usar `core`, `integrations`, `common`. **Nunca** otro módulo de `modules/`, salvo dependencias declaradas: `ai-agent` consume `business-knowledge` y `chat-history`.
- `integrations/*` y `common` no conocen a nadie por encima.
- `webhook` es el único que llama a los módulos (orquesta); `panel` solo habla con `core`.
- Todo módulo debe poder apagarse sin romper a los demás.

## Cómo agregar una función nueva

1. Crear `src/modules/<mi-modulo>/` con su `.module.ts`, servicio(s), `<mi-modulo>.feature.ts` (constante con la key) y su `README.md`.
2. En su servicio, `onModuleInit` → `flags.register({ key, name, description, defaultEnabled, onChange? })`.
3. Al inicio de su punto de entrada: `if (!this.flags.isEnabled(KEY)) return;`.
4. Importar el módulo desde donde se dispare (hoy `WebhookModule`) — aparece solo en el panel.
5. Documentar en su README: qué hace, cómo, y qué recursos consume (APIs, env vars, timers, disco).

## Variables de entorno globales

| Variable | Uso |
|---|---|
| `PORT` | Puerto HTTP (def. 3000) |
| `DATABASE_URL` | Connection string de PostgreSQL (Neon) |
| `INTRANET_URL`, `INTRANET_BOT_API_KEY` | Intranet = única base de clientes (ver `integrations/intranet/README.md`) |
| `ANTHROPIC_API_KEY`, `AI_MODEL`, `AI_ENVIAR_RESPUESTAS`… | Agente de IA (ver `modules/ai-agent/README.md`) |
| `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` | Envío por WhatsApp (ver `integrations/whatsapp/README.md`) |
| `JWT_SECRET` | **Mismo** secreto que `piensa3ro/back` (sesión compartida, ver `core/auth/README.md`) |
| `CORS_ORIGINS` | Orígenes del front permitidos (coma) |
| `FEATURE_FLAGS_FILE` | Ruta del JSON con el estado de las funciones (def. `./data/feature-flags.json`) |

Las variables propias de cada módulo/integración están en su README.
