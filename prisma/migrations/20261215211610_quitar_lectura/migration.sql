/*
  Warnings:

  - You are about to drop the column `ultimo_leido_en` on the `contactos` table. All the data in the column will be lost.
  - You are about to drop the column `leido_en` on the `mensajes` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "contactos" DROP COLUMN "ultimo_leido_en";

-- AlterTable
ALTER TABLE "mensajes" DROP COLUMN "leido_en";
