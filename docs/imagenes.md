# Imágenes de producto

El cliente solo ve `/api/img/<token>` (grande, 1600 px) y `/api/img/<token>?v=m`
(miniatura, 600 px). Ni el proveedor ni su ruta salen en la URL (regla de marca).

## Cómo se eligen
- La tarjeta usa **la primera imagen que funciona**, no siempre la primera de la
  galería (`Producto.imagenesRotas`, `backend/src/imagenes/elegir.ts`). Manda también
  hasta 2 `alternativas` por si la primera falla en el navegador.
- La galería de la ficha quita las rotas; en el navegador, las que fallan se quitan solas.
- Sin ninguna foto: placeholder de la marca (etiqueta amarilla con el icono de la
  categoría). El producto sale al final del listado y **"para revisar: Sin foto que se
  vea"** en /admin. Nunca se oculta ni se borra solo.

## Bucket
- Al copiar se guardan dos objetos en WebP hechos con sharp: `img/<hash>` (grande) y
  `img/<hash>-m` (miniatura). Un GIF animado queda en su primer fotograma.
- Antes de redirigir al bucket se comprueba que el objeto existe (HeadObject, caché 30 min).
  Solo si el bucket responde que **no existe** (404 / NoSuchKey) la fila vuelve a
  `pendiente` y se pide otra vez al proveedor. Si el bucket no contesta (red, 403, 5xx)
  se redirige como siempre, sin esperar a Dropea ni tocar la fila.
- Tarea diaria (`IMAGENES_REVISAR_CRON`, 04:10): revisa todas las copiadas.
- Las copiadas antes de sharp (`formato = 0`) se rehacen poco a poco desde el propio
  bucket, sin gastar cupo de Dropea (`IMAGENES_REHACER_POR_MINUTO`, 40).
- 404 en el proveedor o "no es una imagen" → `rota`, pero no para siempre: se vuelve a
  probar en `reintentarEn` (1 h, 6 h, 1 día, 3 días y luego cada semana), con el cupo que
  sobre tras las pendientes. Si vuelve, el producto recupera la foto.
- sharp procesa como mucho 2 imágenes a la vez (`IMAGENES_SHARP_A_LA_VEZ`), para que los
  originales de hasta 60 MB no se junten en memoria.
- `POST /api/admin/imagenes/revisar` lo hace todo ya; `GET /api/admin/imagenes` da el estado.

Variables nuevas (opcionales): `IMAGENES_MAX_MB` (60), `IMAGENES_REVISAR_CRON`,
`IMAGENES_ROTAS_CRON`, `IMAGENES_REHACER_POR_MINUTO`, `IMAGENES_SHARP_A_LA_VEZ` (2).

## Texto (infografías)
Cada imagen copiada guarda `Imagen.texto` (0..1, `imagenes/limpieza.ts`): cuánto parece una infografía o ficha con letras. Solo se usa para elegir la foto de las categorías (ver docs/categorias.md); la ficha y las tarjetas no cambian.
