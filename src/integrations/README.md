# integrations/

Clientes de servicios externos, reutilizables por cualquier módulo. No contienen lógica de negocio ni conocen flags.

| Carpeta | Servicio | Ver |
|---|---|---|
| `intranet/` | Intranet (`piensa3ro/back`): única base de clientes | `intranet/README.md` |
| `whatsapp/` | Envío por WhatsApp Cloud API | `whatsapp/README.md` |

Regla: una integración nueva = carpeta nueva con su módulo, `README.md` y sus env vars documentadas.
