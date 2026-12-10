-- Regla de marca: en el bucket, las imágenes pasan de la clave
-- 'dropea/product/...' a una clave opaca 'img/<hash>'. Las ya copiadas se
-- mueven dentro del bucket (tarea copiar-imagenes), sin volver a pedirlas.
UPDATE "Imagen" SET "estado" = 'mover' WHERE "estado" = 'copiada';
