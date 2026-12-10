-- Pago contra reembolso ("Paga al recibir")
ALTER TABLE "Ajustes" ADD COLUMN "contraReembolso" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Ajustes" ADD COLUMN "recargoReembolsoCent" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Ajustes" ADD COLUMN "reembolsoMaxCent" INTEGER NOT NULL DEFAULT 15000;

ALTER TABLE "Pedido" ADD COLUMN "metodoPago" TEXT NOT NULL DEFAULT 'tarjeta';
ALTER TABLE "Pedido" ADD COLUMN "recargoPagoCent" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "SubPedido" ADD COLUMN "cobroReembolsoCent" INTEGER;
