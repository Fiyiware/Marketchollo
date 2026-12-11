-- Sin precios tachados a partir del PVR del proveedor (Directiva Omnibus).
-- No borra nada: pvrCent se queda tal cual (uso interno).

-- 1) El descuento guardado se calculaba frente al PVR: a 0 en todos.
--    Se recalcula solo (siempre 0) en cada sincronización.
UPDATE "Producto" SET "descuentoPct" = 0 WHERE "descuentoPct" <> 0;

-- 2) Historial de precios, preparado y sin activar (nadie lo escribe aún).
CREATE TABLE "PrecioHistorial" (
    "id" TEXT NOT NULL,
    "productoId" TEXT NOT NULL,
    "pvpCent" INTEGER NOT NULL,
    "desde" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "hasta" TIMESTAMP(3),

    CONSTRAINT "PrecioHistorial_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PrecioHistorial_productoId_desde_idx" ON "PrecioHistorial"("productoId", "desde");

ALTER TABLE "PrecioHistorial" ADD CONSTRAINT "PrecioHistorial_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "Producto"("id") ON DELETE CASCADE ON UPDATE CASCADE;
