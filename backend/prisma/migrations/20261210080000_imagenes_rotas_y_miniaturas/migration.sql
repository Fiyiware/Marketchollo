-- Imágenes: la tienda usa la primera que funcione, miniaturas con sharp y
-- productos sin foto "para revisar" (nunca se borran ni se ocultan solos).
ALTER TABLE "Producto" ADD COLUMN "imagenesRotas" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Producto" ADD COLUMN "conImagen" BOOLEAN NOT NULL DEFAULT true;
UPDATE "Producto" SET "conImagen" = false WHERE cardinality("imagenes") = 0;
ALTER TABLE "Imagen" ADD COLUMN "formato" INTEGER NOT NULL DEFAULT 0;
-- Las que fallaron por 404 o por no ser una imagen ya no se reintentan: pasan a 'rota'.
-- Las "demasiado grandes" vuelven a 'pendiente': ahora sharp las reduce (GIF de la Tira LED).
UPDATE "Imagen" SET "estado" = 'pendiente', "intentos" = 0, "error" = NULL
  WHERE "estado" = 'error' AND "error" ILIKE '%demasiado grande%';
UPDATE "Imagen" SET "estado" = 'rota'
  WHERE "estado" = 'error' AND ("error" ILIKE '%no es una imagen%' OR "error" = 'Not Found');
