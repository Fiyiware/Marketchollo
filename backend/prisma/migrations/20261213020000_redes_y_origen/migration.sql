-- Página «enlace en la bio» (/redes) y origen de visitas y pedidos (UTM).
-- Dos tablas nuevas y cuatro columnas que pueden ser NULL en Pedido: no
-- cambia ni borra nada de lo que hay.
CREATE TABLE "ProductoRedes" (
    "productoId" TEXT NOT NULL,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "anadidoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductoRedes_pkey" PRIMARY KEY ("productoId")
);

CREATE INDEX "ProductoRedes_orden_idx" ON "ProductoRedes"("orden");

ALTER TABLE "ProductoRedes" ADD CONSTRAINT "ProductoRedes_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "Producto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "Visita" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ruta" TEXT NOT NULL,
    "utmSource" TEXT NOT NULL,
    "utmMedium" TEXT,
    "utmCampaign" TEXT,
    "utmContent" TEXT,

    CONSTRAINT "Visita_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Visita_createdAt_idx" ON "Visita"("createdAt");

ALTER TABLE "Pedido" ADD COLUMN "utmSource" TEXT;
ALTER TABLE "Pedido" ADD COLUMN "utmMedium" TEXT;
ALTER TABLE "Pedido" ADD COLUMN "utmCampaign" TEXT;
ALTER TABLE "Pedido" ADD COLUMN "utmContent" TEXT;
