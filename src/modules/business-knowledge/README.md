# modules/business-knowledge

Información y reglas del negocio que el agente de IA usará para responder. Se administra por API (sin redeploy). **No es una feature apagable**: es solo datos; el agente es quien se enciende/apaga.

## Qué guarda (PostgreSQL)

| Tabla                            | Para qué                                                                                                                                                                                                                                                | Campos clave                                                                                                                              |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `conocimiento`                   | Texto libre: horarios, políticas, info de plataformas                                                                                                                                                                                                   | `categoria` (horario/politica/plataforma/general), `titulo`, `contenido`, `orden`, `activo`                                               |
| `productos` + `producto_precios` | **Catálogo**: un producto por plataforma con sus precios por duración ("chips": `12 meses > $8.00`); los precios salen en un mensaje exacto, sin IA                                                                                                     | `nombre`, `palabras_clave[]`, `descripcion`, `moneda`, `usa_reglas_generales`, `reglas_particulares`, `activo`; chip = `meses` + `precio` |
| `metodos_pago`                   | **Datos de pago que se envían TAL CUAL** (un mensaje de WhatsApp por fila, sin pasar por la IA)                                                                                                                                                         | `codigo` (PAG001…), `orden`, `palabras_clave[]`, `mensaje` exacto, `activo`                                                               |
| `reglas_agente`                  | Límites del asistente                                                                                                                                                                                                                                   | `tipo`: `puede` / `no_puede` / `escalar`, `descripcion`, `activo`                                                                         |
| `config_agente`                  | Clave/valor: `nombre_negocio`, `personalidad`, `saludo`, `mensaje_escalado` (varias frases, una por línea), `mensaje_adjuntos`, **`modelo`** (id de Claude) y **`max_tokens`** (50–4000); estos dos sobreescriben `AI_MODEL`/`AI_MAX_TOKENS` del `.env` | `clave`, `valor`                                                                                                                          |

## API (requiere sesión: ver `core/auth/README.md`)

CRUD bajo `/panel/...` (las rutas viven en este módulo; el panel general no conoce este dominio):

| Recurso                  | Rutas                                                                                                                                                                                                                                                   |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/panel/knowledge`       | `GET`, `POST`, `PATCH /:id`, `DELETE /:id`                                                                                                                                                                                                              |
| `/panel/products`        | `GET`, `POST`, `PATCH /:id`, `DELETE /:id`. Body: `nombre`, `palabrasClave`, `descripcion`, `moneda`, `usaReglasGenerales`, `reglasParticulares`, `activo`, `precios: [{meses, precio}]` (en `PATCH`, si se envía `precios` reemplaza todo el conjunto) |
| `/panel/rules`           | igual                                                                                                                                                                                                                                                   |
| `/panel/payment-methods` | `GET`, `POST`, `PATCH /:id`, `DELETE /:id` (body: `codigo`, `orden`, `palabrasClave` (array o texto separado por comas), `mensaje`, `activo`)                                                                                                           |
| `/panel/agent-config`    | `GET`, `PUT /:clave` body `{"valor":"…"}`, `DELETE /:clave`                                                                                                                                                                                             |

```bash
curl -X POST localhost:3000/panel/products -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"nombre":"Crunchyroll","precios":[{"meses":12,"precio":8},{"meses":6,"precio":5},{"meses":3,"precio":3}]}'
curl -X POST localhost:3000/panel/rules -H 'content-type: application/json' \
  -d '{"tipo":"no_puede","descripcion":"Dar descuentos sin consultar"}'
curl -X PUT localhost:3000/panel/agent-config/saludo -H 'content-type: application/json' \
  -d '{"valor":"¡Hola! ¿En qué te ayudo?"}'
```

Validación: campos requeridos, enums y precio >= 0 (400); id inexistente (404). Solo se aceptan los campos del modelo.

## Catálogo

`mensajesDePrecios(nombres)` busca productos activos con **fuse.js** (nombre + palabras clave, tolerante a errores como "netfli") y arma el mensaje exacto con `formatearMensajePrecios`:

```
*NETFLIX*
1 mes > $3.50
```

Mayor duración primero; "1 mes" en singular; dos decimales con punto. `usa_reglas_generales = false` marca productos que solo siguen sus `reglas_particulares` (se incluye en el prompt).

## Métodos de pago

`elegirMetodoPago(banco?)`: sin banco → el activo de menor `orden`; con banco → el primero (por orden) cuya palabra clave aparezca en el texto (sin acentos ni mayúsculas); sin coincidencia → `null`. `mensajeComprobante()` lee la clave `mensaje_comprobante` de `config_agente` (def. "Claro me envias el comprobante"). Los datos de pago **no** se incluyen en el prompt de la IA.

## Cómo lo usa el agente

`BusinessKnowledgeService.obtenerContexto()` devuelve solo lo **activo**, ordenado, con cache en memoria de 30 s que se invalida en cada escritura.

## Recursos

`database/PrismaService` (PostgreSQL). Sin APIs externas ni timers.
