-- Colecciones de temporada (catalogo/colecciones.ts). Solo una tabla nueva:
-- no cambia ni borra nada de Producto.
CREATE TABLE "ColeccionProducto" (
    "coleccion" TEXT NOT NULL,
    "productoId" TEXT NOT NULL,
    "seccion" TEXT NOT NULL,
    "orden" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ColeccionProducto_pkey" PRIMARY KEY ("coleccion","productoId")
);

CREATE INDEX "ColeccionProducto_coleccion_seccion_orden_idx" ON "ColeccionProducto"("coleccion", "seccion", "orden");

ALTER TABLE "ColeccionProducto" ADD CONSTRAINT "ColeccionProducto_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "Producto"("id") ON DELETE CASCADE ON UPDATE CASCADE;
