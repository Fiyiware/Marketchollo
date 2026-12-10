-- AlterTable
ALTER TABLE "Ajustes" DROP COLUMN "envioCent",
DROP COLUMN "envioGratisDesdeCent",
ADD COLUMN     "plazoDevolucionDias" INTEGER NOT NULL DEFAULT 14;

-- AlterTable
ALTER TABLE "Pedido" ADD COLUMN     "envios" JSONB NOT NULL DEFAULT '[]';

-- AlterTable
ALTER TABLE "Proveedor" ADD COLUMN     "envioCent" INTEGER NOT NULL DEFAULT 399,
ADD COLUMN     "envioGratisDesdeCent" INTEGER NOT NULL DEFAULT 2900;


-- BigBuy nos cuesta ~7 € de envío: su envío al cliente es más caro y su
-- mínimo para envío gratis, más alto (decisión del 10/12/2026).
UPDATE "Proveedor" SET "envioCent" = 599, "envioGratisDesdeCent" = 4900 WHERE "id" = 'bigbuy';
