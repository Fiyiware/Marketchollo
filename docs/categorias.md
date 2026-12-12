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
- **Fijada a mano** en /admin → «Fotos de categorías» (`Categoria.fotoManual`): gana sobre la automática hasta que se pulse «Volver a la automática». API: `GET /api/admin/categorias/fotos` y `PUT /api/admin/categorias/:id/foto` `{productoId, indice}` (`productoId: null` = automática).
- **Automática** (`catalogo/fotos-categoria.ts`): recorre los 12 más vendidos de la categoría (en tienda, con stock y con foto; mismo orden que «Lo más vendido», empate por id) y de cada uno sus 4 primeras imágenes que se ven, y elige la **primera limpia**. Se salta las que parecen infografía o llevan mucho texto (`Imagen.texto`, ver abajo). Si aún no hay ninguna medida, la primera sin medir (la principal del más vendido, como antes). Si todas parecen infografía: el icono.
- Llega en `GET /api/categorias` y en la portada como `imagen` (miniatura `?v=m`, token fijo: la cachean navegador y CDN) y `alternativas` (las siguientes válidas, por si la primera no carga; con una fijada a mano, la automática queda de alternativa).
- Se guarda en memoria **6 h** (`FOTOS_CATEGORIA_MIN`): estable entre cargas. Fijar una a mano se ve al momento.
- En la app (`ui/foto-categoria.tsx`): cuadrado con recorte *cover*, fondo suave del tema mientras carga y borde fino (claro y oscuro); en la web se pide al acercarse a la pantalla. Sin foto, o si no carga ninguna, el **icono de siempre**.

### Detectar infografías (`imagenes/limpieza.ts`)
- Heurística sobre la miniatura en grises a 320 px, en celdas de 16×16: una celda «parece texto» si casi toda es de un tono, tiene algo de un tono muy distinto y eso son trazos finos (letras). `texto` = parte de celdas así (0..1).
- Con fotos de prueba: fotos limpias ≤ 0,04; fichas técnicas, textos en chino y banners ≥ 0,10; producto con cotas ≈ 0,065. Por encima de **0,07** cuenta como infografía (`IMAGENES_TEXTO_MAX` para ajustarlo).
- Se mide al copiar cada imagen al bucket; las ya copiadas se miden poco a poco desde su miniatura del bucket (`IMAGENES_MEDIR_POR_MINUTO`, 60 por minuto, primero las principales). Sin bucket (modo ejemplo) no se mide: todas cuentan como «sin medir».
- Es una heurística: si falla en algún caso, se fija la foto a mano.
