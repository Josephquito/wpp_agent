-- CreateTable
CREATE TABLE "productos" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "palabras_clave" TEXT[],
    "descripcion" TEXT,
    "moneda" TEXT NOT NULL DEFAULT 'USD',
    "usa_reglas_generales" BOOLEAN NOT NULL DEFAULT true,
    "reglas_particulares" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "productos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "producto_precios" (
    "id" SERIAL NOT NULL,
    "producto_id" INTEGER NOT NULL,
    "meses" INTEGER NOT NULL,
    "precio" DECIMAL(10,2) NOT NULL,

    CONSTRAINT "producto_precios_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "productos_nombre_key" ON "productos"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "producto_precios_producto_id_meses_key" ON "producto_precios"("producto_id", "meses");

-- AddForeignKey
ALTER TABLE "producto_precios" ADD CONSTRAINT "producto_precios_producto_id_fkey" FOREIGN KEY ("producto_id") REFERENCES "productos"("id") ON DELETE CASCADE ON UPDATE CASCADE;
