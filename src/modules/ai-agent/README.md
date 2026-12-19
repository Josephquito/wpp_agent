# modules/ai-agent

**Feature key:** `ai-agent` (default: **apagado**; se enciende desde el panel).

## Qué hace

Responde por WhatsApp a los mensajes de texto de los clientes usando Claude, con el contexto del chat y la información/reglas cargadas en `business-knowledge`.

## Cómo

1. `webhook` guarda el mensaje del cliente y llama `onMensajeCliente(telefono, texto)`.
2. **Debounce** (`AI_DEBOUNCE_MS`, def. 4000): si el cliente manda varios mensajes seguidos, responde una sola vez.
3. Filtros antes de responder: feature encendida; **silencio si un humano escribió** a ese chat en los últimos `AI_HUMAN_SILENCE_MINUTES` (def. 120); tope `AI_MAX_REPLIES_PER_HOUR` por contacto (def. 20).
4. `armarTurnos`: últimos `AI_HISTORY_MESSAGES` (def. 20) mensajes de `chat-history` → turnos `user` (cliente) / `assistant` (humano, ia, automático).
5. **Precios (sin IA):** si el cliente pregunta por una plataforma, Claude usa `enviar_precios(plataformas[])` y el código envía el mensaje exacto del catálogo (uno por plataforma, origen `automatico`). Producto no encontrado → frase de espera. Si pide una cantidad concreta que no está en la lista (ej. 2 meses), la IA calcula con el precio de 1 mes.
   5b. **Datos de pago (sin IA):** Claude solo decide _cuándo_ con la herramienta `enviar_datos_pago(banco?)`. Si la usa, el código envía el `mensaje` exacto del método elegido en `business-knowledge` y, como mensaje aparte, `mensaje_comprobante`; cualquier texto que la IA agregue se descarta. Se registran como origen `automatico`. Si el banco pedido no existe, responde `mensaje_escalado`.
6. `construirPrompt` (`prompt-builder.ts`) arma el system prompt desde `business-knowledge` (config, reglas puede/no_puede/escalar, catálogo, conocimiento) con **prompt caching**.
7. Claude responde → `WhatsappSenderService.sendText` → se registra en `chat-history` con `origen = ia` y el `wamid` (así los estados sent/delivered/failed se enlazan).

- `AI_ENVIAR_RESPUESTAS` (def. `true`): con `false` genera y muestra la respuesta en consola (`🧪 [SIN ENVIAR]`) sin mandarla por WhatsApp.
- - **Trato por género:** el bloque "cliente" del prompt (no cacheado) incluye el **nombre de perfil de WhatsApp** (`contactos.nombre_perfil_whatsapp`, no el nombre "Cliente N" de la intranet). Hombre claro → "ñaño/ñañito" solo de vez en cuando (~1 de cada 4–5 mensajes, nunca si ya lo usó en los últimos 3); mujer → coloquial sin apelativos; nombre ambiguo, emoji o sin nombre → neutro. El simulador acepta `nombrePerfil` para probarlo.
- **Frases de espera:** `mensaje_escalado` admite varias variantes (una por línea); la IA alterna y evita repetir la última; cuando la respuesta la arma el código (banco sin datos) elige una al azar.
- **Comprobante:** el mensaje `mensaje_comprobante` se envía solo si no se mandó ya en las últimas `AI_COMPROBANTE_HORAS` (def. 12) a ese contacto; si el cliente pide otro banco, se envían los datos sin repetirlo.
- **Tono:** el bloque de ESTILO del prompt (`prompt-builder.ts`) es frío y seco por código (1–2 frases, sin saludos, cortesías ni emojis); el saludo y el mensaje de escalado configurados se usan literalmente.
- Un fallo del agente solo se loguea; nunca afecta la respuesta 200 a Meta.

## Probar sin WhatsApp

```bash
curl -X POST localhost:3000/panel/agent/simulate -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"mensaje":"Hola, ¿qué precios tienen?"}'
```

Devuelve `{"mensajes":[…]}` (lo que se enviaría, un elemento por mensaje de WhatsApp). También acepta `{"turnos":[{"role":"user","content":"…"},{"role":"assistant","content":"…"},{"role":"user","content":"…"}]}`.

## Encender / apagar

```bash
curl -X PATCH localhost:3000/panel/features/ai-agent -H 'content-type: application/json' -d '{"enabled":true}'
```

## Recursos

- **API:** Anthropic (`@anthropic-ai/sdk`). Env `ANTHROPIC_API_KEY`, `AI_MODEL` (def. `claude-sonnet-5-5`), `AI_MAX_TOKENS` (def. 500).
- **Integraciones:** `integrations/whatsapp` (`WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`).
- **Módulos que consume (dependencia declarada):** `business-knowledge`, `chat-history`.
- **Memoria:** timers de debounce, buffers y contadores por contacto (se pierden al reiniciar).

## Pendiente

- Herramienta `escalar_a_humano` y pausa por contacto (`ia_pausada_hasta`).
- Adjuntos/imágenes/audios (hoy solo texto; el resto se ignora).
