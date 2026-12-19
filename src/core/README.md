# core/

Infraestructura compartida que no es una "función" del bot.

## feature-flags/

Registro central de funciones encendibles/apagables.

**Qué hace:** cada módulo declara una `FeatureDefinition` (`key`, `name`, `description`, `defaultEnabled`, `onChange?`). El servicio guarda el estado y responde `isEnabled(key)`.

**Cómo:**
- `FeatureFlagsModule` es `@Global()`: se inyecta `FeatureFlagsService` en cualquier módulo sin importarlo.
- `register()` carga los overrides del store y guarda la definición en memoria. `isEnabled()` es síncrono (sin I/O por mensaje).
- Una feature no registrada devuelve `false` (fail-closed).
- `setEnabled()` persiste vía `FeatureFlagsStore` y ejecuta `onChange(enabled)` si el estado cambió (ej. resincronizar al reactivar).
- Solo se guardan los cambios hechos desde el panel; sin override se usa `defaultEnabled`.

**Recursos que consume:**
- Disco: archivo JSON en `FEATURE_FLAGS_FILE` (def. `./data/feature-flags.json`, ignorado por git). En hosting con disco efímero, apuntar a un volumen persistente o cambiar `FeatureFlagsStore` por Redis (solo `load()`/`save()`).
- Ninguna API externa.

## auth/

Sesión compartida con `piensa3ro/back` (JWT con el mismo `JWT_SECRET`). Guard global; rutas públicas con `@Public()`. Detalle en `auth/README.md`.
