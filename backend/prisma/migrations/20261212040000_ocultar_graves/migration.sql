-- Casos graves ocultos sin esperar al panel y precio de referencia del mercado
ALTER TABLE "Producto" ADD COLUMN "oculto" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Producto" ADD COLUMN "motivoOculto" TEXT;
ALTER TABLE "Producto" ADD COLUMN "precioMercadoCent" INTEGER;
ALTER TABLE "Producto" ADD COLUMN "precioMercadoFuente" TEXT;

-- Retiradas aprobadas por Luiggi el 12/12/2026 (se marcan, no se borra nada).
-- Si estos productos no existen (base local), no hace nada.

-- 1. Catálogo de ejemplo de BigBuy (sin clave): no se puede enviar y sus
--    valoraciones son inventadas. Se quitan también las valoraciones.
UPDATE "Producto"
SET "retirado" = true, "valoracion" = NULL, "opiniones" = 0
WHERE "refProveedor" ~* '^(bigbuy|dropea)-[a-z]';

-- 2. Vape desechable y 3. balizas V16 fuera de mercado (34,90–69,90 € frente
--    a 7,11 € la V16 conectada en PcComponentes el 12/12/2026), con todas sus
--    variantes. Se apunta el precio de referencia para que conste en el panel.
UPDATE "Producto" p
SET "retirado" = true
WHERE p."slug" IN (
    'pods-desechables-fizzy-pandora-12000-caladas-vape-58925840',
    'baliza-homologada-7329a8e2',
    'baliza-homologada-dgt-ebox-b720f681',
    'baliza-luz-emergencia-v16-homologada-dgt-con-geolocalizacion-baliza-2e93a1b7',
    'pack-2-piezas-de-balizas-luces-emergencia-v16-homologada-dgt-con-f8b2140a'
  )
  OR p."grupo" IN (
    SELECT "grupo" FROM "Producto" WHERE "grupo" IS NOT NULL AND "slug" IN (
      'pods-desechables-fizzy-pandora-12000-caladas-vape-58925840',
      'baliza-homologada-7329a8e2',
      'baliza-homologada-dgt-ebox-b720f681',
      'baliza-luz-emergencia-v16-homologada-dgt-con-geolocalizacion-baliza-2e93a1b7',
      'pack-2-piezas-de-balizas-luces-emergencia-v16-homologada-dgt-con-f8b2140a'
    )
  );

UPDATE "Producto"
SET "precioMercadoCent" = 711, "precioMercadoFuente" = 'PcComponentes (V16 conectada), 12/12/2026'
WHERE "slug" IN (
  'baliza-homologada-7329a8e2',
  'baliza-homologada-dgt-ebox-b720f681',
  'baliza-luz-emergencia-v16-homologada-dgt-con-geolocalizacion-baliza-2e93a1b7'
);
UPDATE "Producto"
SET "precioMercadoCent" = 1422, "precioMercadoFuente" = 'PcComponentes (2 × V16 conectada), 12/12/2026'
WHERE "slug" = 'pack-2-piezas-de-balizas-luces-emergencia-v16-homologada-dgt-con-f8b2140a';
