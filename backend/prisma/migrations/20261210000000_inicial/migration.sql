-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "Usuario" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "telefono" TEXT,
    "rol" TEXT NOT NULL DEFAULT 'cliente',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Usuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Categoria" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "color" TEXT NOT NULL DEFAULT '#f4f3ee',
    "orden" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Categoria_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Proveedor" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "margenPct" DOUBLE PRECISION,
    "ultimaSincronizacion" TIMESTAMP(3),

    CONSTRAINT "Proveedor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Producto" (
    "id" TEXT NOT NULL,
    "proveedorId" TEXT NOT NULL,
    "refProveedor" TEXT NOT NULL,
    "subproveedor" TEXT,
    "grupo" TEXT,
    "principal" BOOLEAN NOT NULL DEFAULT true,
    "opcion" TEXT,
    "categoriaId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL DEFAULT '',
    "imagenes" TEXT[],
    "ean" TEXT,
    "costeCent" INTEGER NOT NULL,
    "pvrCent" INTEGER,
    "pvpCent" INTEGER NOT NULL,
    "descuentoPct" INTEGER NOT NULL DEFAULT 0,
    "margenPct" DOUBLE PRECISION,
    "stock" INTEGER NOT NULL DEFAULT 0,
    "pesoGramos" INTEGER NOT NULL DEFAULT 500,
    "plazoMinDias" INTEGER NOT NULL DEFAULT 1,
    "plazoMaxDias" INTEGER NOT NULL DEFAULT 3,
    "valoracion" DOUBLE PRECISION,
    "opiniones" INTEGER NOT NULL DEFAULT 0,
    "ventas" INTEGER NOT NULL DEFAULT 0,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "vistoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Producto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Ajustes" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "margenPct" DOUBLE PRECISION NOT NULL DEFAULT 0.35,
    "margenMinCent" INTEGER NOT NULL DEFAULT 150,
    "terminacionCent" INTEGER NOT NULL DEFAULT 90,
    "envioCent" INTEGER NOT NULL DEFAULT 399,
    "envioGratisDesdeCent" INTEGER NOT NULL DEFAULT 2900,
    "ivaDeducible" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Ajustes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Pedido" (
    "id" TEXT NOT NULL,
    "numero" SERIAL NOT NULL,
    "usuarioId" TEXT,
    "email" TEXT NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'pendiente_pago',
    "subtotalCent" INTEGER NOT NULL,
    "envioCent" INTEGER NOT NULL,
    "totalCent" INTEGER NOT NULL,
    "nombre" TEXT NOT NULL,
    "apellidos" TEXT NOT NULL,
    "telefono" TEXT NOT NULL,
    "direccion" TEXT NOT NULL,
    "ciudad" TEXT NOT NULL,
    "provincia" TEXT NOT NULL,
    "codigoPostal" TEXT NOT NULL,
    "pais" TEXT NOT NULL DEFAULT 'ES',
    "stripeSesionId" TEXT,
    "pagadoEn" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Pedido_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubPedido" (
    "id" TEXT NOT NULL,
    "pedidoId" TEXT NOT NULL,
    "proveedorId" TEXT NOT NULL,
    "subproveedor" TEXT,
    "estado" TEXT NOT NULL DEFAULT 'pendiente',
    "claveIdempotencia" TEXT NOT NULL,
    "refProveedor" TEXT,
    "estadoProveedor" TEXT,
    "costeProductosCent" INTEGER NOT NULL,
    "costeEnvioEstimadoCent" INTEGER NOT NULL,
    "costeRealCent" INTEGER,
    "seguimiento" TEXT,
    "urlSeguimiento" TEXT,
    "error" TEXT,
    "intentos" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SubPedido_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LineaPedido" (
    "id" TEXT NOT NULL,
    "subPedidoId" TEXT NOT NULL,
    "productoId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "opcion" TEXT,
    "cantidad" INTEGER NOT NULL,
    "precioUnidadCent" INTEGER NOT NULL,
    "costeUnidadCent" INTEGER NOT NULL,

    CONSTRAINT "LineaPedido_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Sincronizacion" (
    "id" TEXT NOT NULL,
    "proveedorId" TEXT NOT NULL,
    "inicio" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fin" TIMESTAMP(3),
    "modo" TEXT NOT NULL,
    "vistos" INTEGER NOT NULL DEFAULT 0,
    "creados" INTEGER NOT NULL DEFAULT 0,
    "actualizados" INTEGER NOT NULL DEFAULT 0,
    "desactivados" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,

    CONSTRAINT "Sincronizacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventoWebhook" (
    "id" TEXT NOT NULL,
    "origen" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EventoWebhook_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Usuario_email_key" ON "Usuario"("email");

-- CreateIndex
CREATE INDEX "Producto_categoriaId_activo_principal_idx" ON "Producto"("categoriaId", "activo", "principal");

-- CreateIndex
CREATE INDEX "Producto_grupo_idx" ON "Producto"("grupo");

-- CreateIndex
CREATE UNIQUE INDEX "Producto_proveedorId_refProveedor_key" ON "Producto"("proveedorId", "refProveedor");

-- CreateIndex
CREATE UNIQUE INDEX "Pedido_numero_key" ON "Pedido"("numero");

-- CreateIndex
CREATE UNIQUE INDEX "Pedido_stripeSesionId_key" ON "Pedido"("stripeSesionId");

-- CreateIndex
CREATE INDEX "Pedido_usuarioId_idx" ON "Pedido"("usuarioId");

-- CreateIndex
CREATE UNIQUE INDEX "SubPedido_claveIdempotencia_key" ON "SubPedido"("claveIdempotencia");

-- CreateIndex
CREATE INDEX "SubPedido_estado_idx" ON "SubPedido"("estado");

-- AddForeignKey
ALTER TABLE "Producto" ADD CONSTRAINT "Producto_proveedorId_fkey" FOREIGN KEY ("proveedorId") REFERENCES "Proveedor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Producto" ADD CONSTRAINT "Producto_categoriaId_fkey" FOREIGN KEY ("categoriaId") REFERENCES "Categoria"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pedido" ADD CONSTRAINT "Pedido_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubPedido" ADD CONSTRAINT "SubPedido_pedidoId_fkey" FOREIGN KEY ("pedidoId") REFERENCES "Pedido"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubPedido" ADD CONSTRAINT "SubPedido_proveedorId_fkey" FOREIGN KEY ("proveedorId") REFERENCES "Proveedor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LineaPedido" ADD CONSTRAINT "LineaPedido_subPedidoId_fkey" FOREIGN KEY ("subPedidoId") REFERENCES "SubPedido"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LineaPedido" ADD CONSTRAINT "LineaPedido_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "Producto"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Sincronizacion" ADD CONSTRAINT "Sincronizacion_proveedorId_fkey" FOREIGN KEY ("proveedorId") REFERENCES "Proveedor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

