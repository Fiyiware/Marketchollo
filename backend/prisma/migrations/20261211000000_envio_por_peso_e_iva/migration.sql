-- Envío por peso, envío gratis desde 49 € e IVA real del proveedor (11/12/2026).
-- Solo añade columnas (con valor por defecto) y ajusta datos; no borra nada.

-- 1. Columnas nuevas del producto
ALTER TABLE "Producto" ADD COLUMN "pesoSinDato" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Producto" ADD COLUMN "ivaProveedorPct" DOUBLE PRECISION;

-- Hasta la próxima sincronización: 500 g exactos es el valor por defecto que
-- se guardaba cuando el proveedor no daba peso. Solo sirve para "para revisar".
UPDATE "Producto" SET "pesoSinDato" = true WHERE "pesoGramos" = 500;

-- El proveedor interno 38 de Dropea factura el producto con 0 % de IVA.
-- `subproveedor` es "owner" o "owner:fulfillment".
UPDATE "Producto" SET "ivaProveedorPct" = 0
WHERE "proveedorId" = 'dropea' AND ("subproveedor" = '38' OR "subproveedor" LIKE '38:%');

-- 2. Envío gratis desde 49 € por paquete (antes 29 €). Solo si nadie lo ha
-- subido ya a mano por encima de 49 €.
ALTER TABLE "Proveedor" ALTER COLUMN "envioGratisDesdeCent" SET DEFAULT 4900;
UPDATE "Proveedor" SET "envioGratisDesdeCent" = 4900 WHERE "envioGratisDesdeCent" < 4900;
