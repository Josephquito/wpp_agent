-- CreateEnum
CREATE TYPE "OrigenMensaje" AS ENUM ('cliente', 'humano', 'ia', 'automatico');

-- CreateTable
CREATE TABLE "contactos" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "google_resource_name" TEXT,
    "nombre_perfil_whatsapp" TEXT,
    "telefono" TEXT NOT NULL,
    "usuario_meta" TEXT,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "primer_mensaje_en" TIMESTAMP(3),
    "ultimo_mensaje_cliente_en" TIMESTAMP(3),
    "ultimo_entregado_en" TIMESTAMP(3),
    "ultimo_leido_en" TIMESTAMP(3),
    "fallos_consecutivos" INTEGER NOT NULL DEFAULT 0,
    "datos_extra" JSONB,

    CONSTRAINT "contactos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mensajes" (
    "id" SERIAL NOT NULL,
    "wamid" TEXT NOT NULL,
    "contacto_id" INTEGER NOT NULL,
    "origen" "OrigenMensaje",
    "texto" TEXT,
    "tipo" TEXT NOT NULL DEFAULT 'text',
    "fecha_en" TIMESTAMP(3),
    "enviado_en" TIMESTAMP(3),
    "entregado_en" TIMESTAMP(3),
    "leido_en" TIMESTAMP(3),
    "fallido_en" TIMESTAMP(3),
    "error_codigo" INTEGER,
    "error_detalle" TEXT,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mensajes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "contactos_google_resource_name_key" ON "contactos"("google_resource_name");

-- CreateIndex
CREATE UNIQUE INDEX "contactos_telefono_key" ON "contactos"("telefono");

-- CreateIndex
CREATE UNIQUE INDEX "contactos_usuario_meta_key" ON "contactos"("usuario_meta");

-- CreateIndex
CREATE UNIQUE INDEX "mensajes_wamid_key" ON "mensajes"("wamid");

-- CreateIndex
CREATE INDEX "mensajes_contacto_id_fecha_en_idx" ON "mensajes"("contacto_id", "fecha_en");

-- AddForeignKey
ALTER TABLE "mensajes" ADD CONSTRAINT "mensajes_contacto_id_fkey" FOREIGN KEY ("contacto_id") REFERENCES "contactos"("id") ON DELETE CASCADE ON UPDATE CASCADE;
