-- Árbol de 12 categorías con subcategorías (proveedores/categorias.ts), categoría
-- manual que la sincronización no pisa y datos para revisar en el panel.
-- Las filas de categorías y subcategorías las crea asegurarBase() al arrancar.

-- AlterTable
ALTER TABLE "Categoria" ADD COLUMN     "padreId" TEXT;

-- AlterTable
ALTER TABLE "Producto" ADD COLUMN     "categoriaDudosa" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "categoriaManualId" TEXT,
ADD COLUMN     "categoriaProveedor" TEXT,
ADD COLUMN     "nombreProveedor" TEXT,
ADD COLUMN     "subcategoriaId" TEXT,
ADD COLUMN     "subcategoriaManualId" TEXT;

-- CreateIndex
CREATE INDEX "Producto_subcategoriaId_idx" ON "Producto"("subcategoriaId");

-- AddForeignKey
ALTER TABLE "Categoria" ADD CONSTRAINT "Categoria_padreId_fkey" FOREIGN KEY ("padreId") REFERENCES "Categoria"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Producto" ADD CONSTRAINT "Producto_subcategoriaId_fkey" FOREIGN KEY ("subcategoriaId") REFERENCES "Categoria"("id") ON DELETE SET NULL ON UPDATE CASCADE;

