# panel/

API REST de administración. Hoy: encender/apagar funciones. Pensado para crecer (métricas, config) como endpoints nuevos aquí.

**Qué hace / cómo:** `PanelController` expone sobre `FeatureFlagsService` (de `core/`) las funciones registradas por los módulos. No conoce a ningún módulo concreto: lista lo que se haya registrado.

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/panel/features` | Lista todas las funciones y su estado |
| GET | `/panel/features/:key` | Estado de una función |
| PATCH | `/panel/features/:key` | Body `{ "enabled": true\|false }` |

Requiere sesión (JWT de `piensa3ro/back`, ver `core/auth/README.md`): header `Authorization: Bearer <token>`.

```bash
curl -H "Authorization: Bearer $TOKEN" localhost:3000/panel/features
curl -X PATCH -H "Authorization: Bearer $TOKEN" -H "content-type: application/json" \
  -d '{"enabled":false}' localhost:3000/panel/features/ai-agent
```

**Recursos:** usa `core/feature-flags` (disco). Sin APIs externas.
