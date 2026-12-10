-- Envío de Dropea: 5,99 € (lo que cuesta de verdad un paquete ligero con IVA)
ALTER TABLE "Proveedor" ALTER COLUMN "envioCent" SET DEFAULT 599;
UPDATE "Proveedor" SET "envioCent" = 599 WHERE "id" = 'dropea' AND "envioCent" = 399;
