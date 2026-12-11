-- Después de la compra: enlace firmado al pedido y avisos por correo sin
-- duplicados. Solo columnas nuevas (con valor por defecto o NULL).
ALTER TABLE "Pedido" ADD COLUMN "tokenVersion" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Pedido" ADD COLUMN "avisoEntregadoEn" TIMESTAMP(3);
ALTER TABLE "SubPedido" ADD COLUMN "avisoEnviadoEn" TIMESTAMP(3);
ALTER TABLE "SubPedido" ADD COLUMN "avisoSeguimientoEn" TIMESTAMP(3);

-- Lo que ya iba de camino o entregado ya recibió (o ya no necesita) su
-- correo: se marca como avisado para que el despliegue no lo vuelva a mandar.
UPDATE "SubPedido" SET "avisoEnviadoEn" = "updatedAt"
  WHERE "estado" IN ('en_transito', 'entregado') AND "avisoEnviadoEn" IS NULL;
UPDATE "SubPedido" SET "avisoSeguimientoEn" = "updatedAt"
  WHERE "estado" IN ('en_transito', 'entregado') AND "seguimiento" IS NOT NULL AND "avisoSeguimientoEn" IS NULL;
UPDATE "Pedido" SET "avisoEntregadoEn" = "updatedAt"
  WHERE "estado" = 'entregado' AND "avisoEntregadoEn" IS NULL;

-- MC-000018 se guardó con provincia "object:75" (autorrelleno del navegador
-- en el antiguo campo de texto). Su provincia es Madrid. Solo ese pedido y
-- solo si sigue con el valor malo: volver a ejecutarlo no cambia nada.
UPDATE "Pedido" SET "provincia" = 'Madrid'
  WHERE "numero" = 18 AND "provincia" = 'object:75';
