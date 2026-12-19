# core/auth

Sesión compartida con `piensa3ro/back` (mismo login, misma sesión).

**Cómo:** el front inicia sesión en el back de piensa3ro y recibe un JWT. Ese mismo `Authorization: Bearer <jwt>` se manda a este servicio, que lo valida con el **mismo `JWT_SECRET`** (firma + expiración). `SessionGuard` es global: toda ruta exige sesión salvo las marcadas con `@Public()` (webhook de WhatsApp, healthcheck).

- No hay permisos propios: cualquier sesión válida puede administrar.
- No consulta la base de piensa3ro: un usuario desactivado conserva acceso hasta que expire su token (`JWT_EXPIRES_IN` del back, hoy 7 d).
- `req.user = { id, email, role }` queda disponible.

**Recursos:** env `JWT_SECRET` (idéntico al del back), `CORS_ORIGINS` (orígenes del front, ver `main.ts`).
