-- CreateTable
CREATE TABLE "Imagen" (
    "clave" TEXT NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'pendiente',
    "prioridad" INTEGER NOT NULL DEFAULT 1,
    "intentos" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "tipo" TEXT,
    "bytes" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Imagen_pkey" PRIMARY KEY ("clave")
);

-- CreateIndex
CREATE INDEX "Imagen_estado_prioridad_createdAt_idx" ON "Imagen"("estado", "prioridad", "createdAt");

