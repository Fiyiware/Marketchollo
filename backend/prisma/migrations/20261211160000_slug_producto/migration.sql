-- URLs limpias de producto. Solo añade la columna (NULL permitido) y su índice
-- único: el relleno lo hace el servidor al arrancar (seo.service.ts) con la
-- misma función que los productos nuevos. No borra ni cambia nada más.
ALTER TABLE "Producto" ADD COLUMN "slug" TEXT;
CREATE UNIQUE INDEX "Producto_slug_key" ON "Producto"("slug");
