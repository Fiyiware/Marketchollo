-- Precio mínimo propio de un producto incorporado a mano (catalogo/precios.ts).
-- Solo añade una columna que admite NULL: no cambia ningún precio existente.
ALTER TABLE "Producto" ADD COLUMN "pvpMinimoCent" INTEGER;
