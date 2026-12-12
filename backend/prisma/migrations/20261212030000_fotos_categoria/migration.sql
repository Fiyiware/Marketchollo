-- Foto de categoría fijada a mano (gana sobre la automática) y medida de
-- "texto" de cada imagen para no usar infografías. Solo añade columnas.
ALTER TABLE "Categoria" ADD COLUMN "fotoManual" TEXT;
ALTER TABLE "Imagen" ADD COLUMN "texto" DOUBLE PRECISION;
