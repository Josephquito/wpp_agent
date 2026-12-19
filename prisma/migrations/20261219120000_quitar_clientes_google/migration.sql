-- La intranet es la única base de clientes: el nombre ("Cliente N") y el enlace a Google
-- ya no viven en el bot. `contactos` queda solo como enlace de chat (teléfono + perfil WhatsApp).
DROP INDEX IF EXISTS "contactos_google_resource_name_key";
ALTER TABLE "contactos" DROP COLUMN "nombre", DROP COLUMN "google_resource_name";
