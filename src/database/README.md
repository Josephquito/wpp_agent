# database/

Acceso a PostgreSQL (Neon) con Prisma. Es infraestructura: no contiene lógica de negocio.

**Qué hace:** expone `PrismaService` (global, vía `DatabaseModule`) para que cualquier módulo lea/escriba la base.

**Cómo:**
- Schema y migraciones viven en `/prisma` (raíz): `schema.prisma`, `prisma/migrations/`. Config en `/prisma.config.ts`.
- Cliente generado en `database/generated/` (ignorado por git; se regenera con `postinstall` y `npm run build`). Formato CJS para que funcione con `nest build`.
- Conexión con el adapter `@prisma/adapter-pg`, leyendo `DATABASE_URL`.

**Tablas:** `contactos` y `mensajes` (ver comentarios en `prisma/schema.prisma`; "activo" de un contacto se calcula, no se guarda).

**Comandos:**
```bash
npx prisma migrate dev --name <cambio>   # crear + aplicar migración (desarrollo)
npx prisma migrate deploy                # aplicar en producción
npx prisma generate                      # regenerar cliente
npx prisma studio                        # explorar datos
```

**Recursos:** env `DATABASE_URL` (connection string de Neon, con `sslmode=verify-full` para evitar el warning de `pg`); 1 pool de conexiones.
