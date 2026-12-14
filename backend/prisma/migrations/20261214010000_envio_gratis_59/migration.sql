-- Envío gratis desde 59 € por paquete (antes 49 €). Decidido por Luiggi el
-- 14/12/2026. Solo sube los que estén por debajo: si alguien lo ha puesto a
-- mano por encima de 59 €, se respeta. El límite de 5 kg y la regla de
-- rentabilidad (2 € y 10 %) están en el código (carrito/calculo.ts).
ALTER TABLE "Proveedor" ALTER COLUMN "envioGratisDesdeCent" SET DEFAULT 5900;
UPDATE "Proveedor" SET "envioGratisDesdeCent" = 5900 WHERE "envioGratisDesdeCent" < 5900;
