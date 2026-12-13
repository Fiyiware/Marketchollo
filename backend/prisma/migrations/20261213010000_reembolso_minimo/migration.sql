-- Pedido mínimo para pagar al recibir (24,90 € por defecto; 0 = sin mínimo)
ALTER TABLE "Ajustes" ADD COLUMN "reembolsoMinCent" INTEGER NOT NULL DEFAULT 2490;
