# Categorías

Árbol de 12 categorías + «Otros chollos», con subcategorías (`backend/src/proveedores/categorias.ts`, `ARBOL`).
Las filas de `Categoria` (las subcategorías llevan `padreId`) las crea `asegurarBase()` al arrancar.

## Clasificación automática (`clasificar`)
1. Reglas por el **nombre** del producto, con **palabras completas** (`\b`, sobre el texto sin tildes) y en orden de prioridad. Nunca trozos de palabra como `electr`, `casa`, `salud`, `zapat`, `juego` o `solar`.
2. Si ninguna regla coincide, la **categoría del proveedor**. Dropea manda `category_id` y el nombre sale de `/dropshipper/products/categories` (con una tabla fija de respaldo, `CATEGORIAS_DROPEA`).
3. Si tampoco hay nada, «Otros chollos».

Es **dudosa** (para revisar en /admin) si el nombre y el proveedor no encajan, o si acaba en «Otros».
Con el CSV de la auditoría coincide en el 92 % de las categorías (1.490 de 1.622); las diferencias son casos discutibles: consolas en Juguetes, farolillos de camping en Deporte…

## Categoría manual
- `Producto.categoriaManualId` / `subcategoriaManualId`: las fija el admin y **la sincronización no las pisa**.
- /admin → Rendimiento → «Cambiar categoría» en cada producto; «Volver a la automática» la quita.
- API: `PUT /api/admin/productos/:id/categoria` `{categoriaId, subcategoriaId}` (`categoriaId: null` = automática), `POST /api/admin/productos/categoria` `{ids[], categoriaId, subcategoriaId}` en bloque.
- «Importar categorías (CSV)»: columnas `id`, `categoria` (o `categoria_propuesta`) y `subcategoria` (id o nombre). Las importa como manuales.
- «Recalcular categorías» (`POST /api/admin/categorias/reclasificar`): vuelve a clasificar las automáticas con lo que ya sabemos, sin llamar al proveedor.

## Para revisar (nunca se borra ni se retira nada solo)
Motivos nuevos en `curacion/calidad.ts`: producto de ejemplo, raros o de prueba (prueba, upsell, vapeo, para adultos), nombre con marca de vendedor (Green Lyca), posible duplicado (fichas con el mismo nombre) y categoría dudosa. En /admin se filtran con los chips «Motivo».

## Nombre que ve el cliente
`nombreParaCliente()` (`common/marca.ts`): sin proveedor, sin marca de vendedor ni su código (GL…), sin «(ID: …, SKU: …)», sin emojis y, si viene TODO EN MAYÚSCULAS, en minúsculas respetando siglas (LED, USB…). El original queda en `Producto.nombreProveedor`, solo para el panel.
