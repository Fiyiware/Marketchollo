-- AlterTable
ALTER TABLE "Producto" ADD COLUMN     "masVendido" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "motivoNoPublicable" TEXT,
ADD COLUMN     "publicable" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "publicarSiempre" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "retirado" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "revisionPospuestaHasta" TIMESTAMP(3),
ADD COLUMN     "ultimaVentaEn" TIMESTAMP(3),
ADD COLUMN     "ventas30d" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Ajustes" ADD COLUMN     "beneficioMinimoCent" INTEGER NOT NULL DEFAULT 200,
ADD COLUMN     "filtroRentabilidad" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "margenNetoMinimoPct" DOUBLE PRECISION NOT NULL DEFAULT 0.15,
ADD COLUMN     "masVendidoMinUnidades" INTEGER NOT NULL DEFAULT 5,
ADD COLUMN     "masVendidoTopCategoria" INTEGER NOT NULL DEFAULT 3,
ADD COLUMN     "pvpMinimoCent" INTEGER NOT NULL DEFAULT 990,
ADD COLUMN     "revisarDiasSinVenta" INTEGER NOT NULL DEFAULT 60,
ADD COLUMN     "revisarIncidenciasMin" INTEGER NOT NULL DEFAULT 3,
ADD COLUMN     "revisarIncidenciasPct" DOUBLE PRECISION NOT NULL DEFAULT 0.1,
ADD COLUMN     "revisarNotaMax" DOUBLE PRECISION NOT NULL DEFAULT 3,
ADD COLUMN     "revisarNotaMinResenas" INTEGER NOT NULL DEFAULT 3;

-- AlterTable
ALTER TABLE "Sincronizacion" ADD COLUMN     "noRentables" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "Resena" (
    "id" TEXT NOT NULL,
    "productoId" TEXT NOT NULL,
    "grupoClave" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "estrellas" INTEGER NOT NULL,
    "comentario" TEXT NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'pendiente',
    "motivoRechazo" TEXT,
    "moderadaEn" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Resena_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Incidencia" (
    "id" TEXT NOT NULL,
    "origen" TEXT NOT NULL,
    "refProveedor" TEXT,
    "refPedido" TEXT,
    "subPedidoId" TEXT,
    "productoId" TEXT,
    "tipo" TEXT NOT NULL DEFAULT 'incidencia',
    "esDevolucion" BOOLEAN NOT NULL DEFAULT false,
    "estado" TEXT NOT NULL DEFAULT 'abierta',
    "descripcion" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Incidencia_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Resena_grupoClave_estado_idx" ON "Resena"("grupoClave", "estado");

-- CreateIndex
CREATE INDEX "Resena_estado_idx" ON "Resena"("estado");

-- CreateIndex
CREATE UNIQUE INDEX "Resena_usuarioId_grupoClave_key" ON "Resena"("usuarioId", "grupoClave");

-- CreateIndex
CREATE INDEX "Incidencia_productoId_createdAt_idx" ON "Incidencia"("productoId", "createdAt");

-- CreateIndex
CREATE INDEX "Incidencia_origen_refProveedor_idx" ON "Incidencia"("origen", "refProveedor");

-- AddForeignKey
ALTER TABLE "Resena" ADD CONSTRAINT "Resena_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "Producto"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Resena" ADD CONSTRAINT "Resena_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Incidencia" ADD CONSTRAINT "Incidencia_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "Producto"("id") ON DELETE SET NULL ON UPDATE CASCADE;

