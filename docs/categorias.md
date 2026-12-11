# Categorías

Árbol de 12 categorías + «Otros chollos», con subcategorías (`backend/src/proveedores/categorias.ts`, `ARBOL`).
Las filas de `Categoria` (las subcategorías llevan `padreId`) las crea `asegurarBase()` al arrancar.

## Clasificación automática (`clasificar`)
1. Reglas por el **nombre** del producto, con **palabras completas** (`\b`, sobre el texto sin tildes) y en orden de prioridad. Nunca trozos de palabra como `electr`, `casa`, `salud`, `zapat`, `juego` o `solar`.
   - Plurales: `destornillador(es)?`, `rotulador(es)?`, `auricular(es)?`… (no `destornilladores?`, que no coge el singular).
   - Coches de juguete (Coche Stunt, Coche Aire, por gestos, teledirigidos) → Juguetes; las consolas retro → Juguetes › Consolas. «Láser», «control remoto» o «mando a distancia» solo cuentan si Dropea dice Juguetes (un soporte o cargador de coche con mando sigue en Coche y moto).
   - «Corrector postural» → Salud (antes que el «corrector» de Maquillaje). Cepillos de dientes, irrigadores y blanqueamiento → Belleza › Higiene bucal. Despertadores y timbres → Electrónica › Gadgets.
   - «Gatito» (rizador modelo Gatito) no es Mascotas; «inteligente» sola no es Electrónica (cubos de basura, dispensadores); brochas de maquillaje → Belleza, brochas y rodillos de pintar → Bricolaje.
   - Para adultos (`RE_ADULTOS`) → Salud › Masaje y relajación, y además «para revisar». «Para adultos» suelto no basta: tiene que ir con una palabra del ámbito íntimo (puzzles y juegos de mesa para adultos siguen en Juguetes).
2. Si ninguna regla coincide, la **categoría del proveedor**. Dropea manda `category_id` y el nombre sale de `/dropshipper/products/categories` (con una tabla fija de respaldo, `CATEGORIAS_DROPEA`).
3. Si tampoco hay nada, «Otros chollos».

Es **dudosa** (para revisar en /admin) si la categoría que sale **no es la que corresponde al `category_id` de Dropea** (cualquier desacuerdo), o si acaba en «Otros». También si la decide solo «Salud y cuidado personal» (¿Salud o Belleza?); «Iluminación» sin más pistas va a Hogar › Iluminación sin marcarse. Así todo lo incierto queda para revisar.
Con el CSV de la auditoría coincide en el 93 % de las categorías (1.513 de 1.622, 212 dudosas); las diferencias son casos discutibles: consolas en Juguetes, farolillos de camping en Deporte…

La que se aplica es esta **automática**. Para aplicarla sin sincronizar: /admin → «Recalcular categorías». El `category_id` de Dropea se rellena en la siguiente sincronización (la programada cada 4 h).

## Categoría manual
- `Producto.categoriaManualId` / `subcategoriaManualId`: las fija el admin y **la sincronización no las pisa**.
- /admin → Rendimiento → «Cambiar categoría» en cada producto; «Volver a la automática» la quita.
- API: `PUT /api/admin/productos/:id/categoria` `{categoriaId, subcategoriaId}` (`categoriaId: null` = automática), `POST /api/admin/productos/categoria` `{ids[], categoriaId, subcategoriaId}` en bloque.
- «Importar categorías (CSV, opcional)»: columnas `id`, `categoria` (o `categoria_propuesta`) y `subcategoria` (id o nombre). Las importa como manuales. Avisa de cuántas filas descarta y por qué (sin id, de ejemplo, producto que no existe, categoría que no existe) y descarga `categorias-descartadas.csv` con la lista.
- «Recalcular categorías» (`POST /api/admin/categorias/reclasificar`): vuelve a clasificar las automáticas con lo que ya sabemos, sin llamar al proveedor.

## Para revisar (nunca se borra ni se retira nada solo)
Motivos nuevos en `curacion/calidad.ts`: producto de ejemplo, raros o de prueba (prueba, upsell, vapeo, para adultos), nombre con marca de vendedor (Green Lyca), posible duplicado (fichas con el mismo nombre) y categoría dudosa. En /admin se filtran con los chips «Motivo».

## Nombre que ve el cliente
`nombreParaCliente()` (`common/marca.ts`): sin proveedor, sin marca de vendedor ni su código (GL…), sin «(ID: …, SKU: …)», sin emojis y, si viene TODO EN MAYÚSCULAS, en minúsculas respetando siglas (LED, USB…). El original queda en `Producto.nombreProveedor`, solo para el panel.

## Foto de cada categoría (pantalla Categorías y fila de la portada)
- La elige el servidor (`catalogo/fotos-categoria.ts`): la imagen principal (la primera que se ve) del **producto más vendido** de la categoría que esté en la tienda, con stock y con foto. Mismo orden que «Lo más vendido» (ventas 30 días, de siempre) y empate por id: siempre la misma.
- Llega en `GET /api/categorias` y en la portada como `imagen` (miniatura `?v=m`, token fijo: la cachean navegador y CDN) y `alternativas` (las dos siguientes, por si la primera no carga).
- Se guarda en memoria **6 h** (`FOTOS_CATEGORIA_MIN` para cambiarlo): estable entre cargas y sin una consulta por categoría en cada visita. Un cambio de categoría a mano se nota como mucho a las 6 h (o al reiniciar).
- En la app (`ui/foto-categoria.tsx`): cuadrado con recorte *cover*, fondo suave del tema mientras carga y borde fino (se ve bien en claro y oscuro); en la web se pide al acercarse a la pantalla. Sin foto, o si no carga ninguna, el **icono de siempre** sobre el color de la categoría.
