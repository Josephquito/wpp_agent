# integrations/whatsapp

**Qué hace:** envía mensajes de texto por la API de WhatsApp a través de **Dualhook** (coexistencia: el número sigue en la app Business) y devuelve el `wamid`.

**Cómo:** `WhatsappSenderService.sendText(telefono, texto)` → `POST https://api.dualhook.com/v25.0/{PHONE_NUMBER_ID}/messages` (mismo cuerpo que la Graph API de Meta). El texto libre solo se permite dentro de las 24 h posteriores al último mensaje del cliente (siempre se cumple al responder). Quien lo llame debe registrar el mensaje en `chat-history` con ese `wamid`.

**Recursos:** env `WHATSAPP_TOKEN` (la _Outbound API key_ `dh_live_…` del panel de Dualhook), `WHATSAPP_PHONE_NUMBER_ID`, opcionales `WHATSAPP_API_BASE_URL` (def. `https://api.dualhook.com`) y `WHATSAPP_API_VERSION` (def. `v25.0`, la única soportada). Usado por `modules/ai-agent`. La recepción sigue en `webhook/` (`WHATSAPP_VERIFY_TOKEN`).
