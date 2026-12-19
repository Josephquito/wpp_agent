-- CreateEnum
CREATE TYPE "CategoriaConocimiento" AS ENUM ('horario', 'politica', 'plataforma', 'general');

-- CreateEnum
CREATE TYPE "TipoRegla" AS ENUM ('puede', 'no_puede', 'escalar');

-- CreateTable
CREATE TABLE "conocimiento" (
    "id" SERIAL NOT NULL,
    "categoria" "CategoriaConocimiento" NOT NULL DEFAULT 'general',
    "titulo" TEXT NOT NULL,
    "contenido" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "conocimiento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "planes" (
    "id" SERIAL NOT NULL,
    "plataforma" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "precio" DECIMAL(10,2) NOT NULL,
    "moneda" TEXT NOT NULL DEFAULT 'USD',
    "detalle" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "planes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reglas_agente" (
    "id" SERIAL NOT NULL,
    "tipo" "TipoRegla" NOT NULL,
    "descripcion" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reglas_agente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "config_agente" (
    "clave" TEXT NOT NULL,
    "valor" TEXT NOT NULL,
    "actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "config_agente_pkey" PRIMARY KEY ("clave")
);
