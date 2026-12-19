# integrations/intranet

**Qué hace:** avisa a la intranet (`piensa3ro/back`) de cada mensaje de un cliente. La intranet es la **única base de clientes**: crea el "Cliente N" si es nuevo (`origin = BOT`), marca "Último contacto", actualiza el nombre de WhatsApp e ignora proveedores. Este bot ya no guarda clientes en Google ni en su propia base.

**Cómo:** `IntranetService.notificarMensajeCliente(telefono, nombrePerfil?)` → `POST {INTRANET_URL}/customers/from-bot` con header `x-api-key`. Se llama **sin `await`** desde `webhook` (solo `origen === 'cliente'`): timeout 5 s, 5 intentos con espera creciente (0,5 → 8 s) si falla la red o responde 5xx (los 4xx no se reintentan), y los errores solo se loguean. Nunca rompe el 200 a Meta.

**Env:** `INTRANET_URL` (ej. `https://api.tudominio.com`, sin `/` final), `INTRANET_BOT_API_KEY` (la misma `BOT_API_KEY` de la intranet). `BOT_COMPANY_ID` vive solo en la intranet.

**Hora real:** se envía `at` (hora del mensaje según Meta); la intranet nunca la adelanta ni acepta futuras.

**Contrato:** `piensa3ro/back/docs/07-conexion-bot.md`.
