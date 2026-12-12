# Curación del catálogo

Cuatro piezas (módulo `backend/src/curacion/`, pantalla `/admin` de la web):

1. **Filtro de rentabilidad.** Lo que no compensa vender no se publica.
2. **Reseñas** de 1 a 5 estrellas con comentario, solo de quien ha recibido el producto, moderadas.
3. **Más vendido**: distintivo y orden por ventas de los últimos 30 días.
4. **Panel de rendimiento**: ventas, nota, incidencias y días sin vender, con aviso «para revisar». **Nunca desactiva nada solo.**

Todos los umbrales se cambian en `/admin` → Umbrales (o `PUT /api/admin/curacion`).
También se pueden fijar con variables de entorno en Railway (lista en
`backend/.env.example`); si una variable está puesta, manda sobre el panel y el
panel lo indica.

## 1. Filtro de rentabilidad

Se aplica en cada sincronización y cada vez que se recalculan precios (al
cambiar margen, envío o umbrales). Un producto se publica si cumple las tres:

| Umbral | Propuesto | Por qué |
| --- | --- | --- |
| Precio de venta mínimo | **9,90 €** (IVA incl.) | Con 5,99 € de envío por proveedor, por debajo de ~10 € el envío pesa más del 60 % del producto y nadie lo compra suelto. |
| Beneficio neto mínimo por unidad | **2,00 €** | Para cubrir el riesgo de una devolución o incidencia (que nos cuestan producto y envío) y que la venta merezca la pena. |
| Margen neto mínimo | **15 % del precio** | Protege cuando se baja el margen de un proveedor o producto: un 5 % de margen se lo comen las incidencias. |

Beneficio neto = PVP − coste del proveedor **con IVA** (no somos autónomos: el
21 % no se deduce) − Stripe (1,5 % + 0,25 €). El envío no entra: lo paga el
cliente y nunca puede dejar margen negativo (`carrito/calculo.ts`). Siendo
autónomo (`ivaDeducible`) se calcula sin IVA en los dos lados.

Con el margen general del 35 %, el precio de venta mínimo es el que corta: un
producto necesita un coste de **unos 5,50 € sin IVA** o más para llegar a 9,90 €,
y a partir de ahí deja al menos 2,17 € (22 %). Ejemplos:

| Coste Dropea (sin IVA) | PVP | Beneficio neto | ¿Se publica? |
| --- | --- | --- | --- |
| 1,00 € | 2,90 € | 1,40 € | No (precio) |
| 5,00 € | 8,90 € | 2,47 € | No (precio) |
| 7,00 € | 11,90 € | 3,00 € | Sí |
| 10,00 € | 16,90 € | 4,30 € | Sí |

Lo que no pasa se guarda igual (con `publicable = false` y el motivo), así que
si bajas los umbrales aparece sin volver a sincronizar. En el panel puedes
publicar uno concreto aunque no pase («Publicar aunque no pase el filtro»).

## 2. Reseñas

- `POST /api/productos/:id/resenas` (con sesión): `{ estrellas: 1..5, comentario }`.
  Solo si el cliente tiene un paquete **entregado** con ese producto (cualquier
  variante). Una por cliente y producto; si la cambia, vuelve a moderación.
- Se moderan en `/admin` → Reseñas (`GET/PUT /api/admin/resenas`). Solo las
  aprobadas se ven y cuentan para la nota.
- La ficha enseña nota media, número de opiniones, reparto por estrellas y las
  opiniones con nombre e inicial del apellido y «Compra verificada».
- La nota de los productos ya no la pisa la sincronización: sale de nuestras reseñas.

## 3. Más vendido

Cada hora (y después de cada pago) se suman las unidades de los últimos 30 días
por producto (las variantes juntas). Llevan el distintivo los **3 primeros de
cada categoría con al menos 5 unidades** en 30 días: sin mínimo, una sola venta
en una categoría tranquila ya sería «el más vendido». Orden nuevo «Más
vendidos» (`orden=ventas`) en los listados; la portada lo usa en «Lo más vendido».

## 4. Panel de rendimiento

`/admin` → Rendimiento (`GET /api/admin/rendimiento?revisar=1&orden=revisar`).
Por producto: precio, beneficio por unidad, ventas 30/90 días y totales, nota y
reseñas (y pendientes de moderar), incidencias y devoluciones de 90 días, días
sin vender. Se marca **para revisar** si:

| Aviso | Propuesto |
| --- | --- |
| Nota baja | media **por debajo de 3** con **al menos 3 reseñas** |
| Incidencias | **3 o más en 90 días**, o **10 % o más** de las unidades vendidas en 90 días (con 2 como mínimo) |
| Sin ventas | **60 días** sin vender (desde la última venta o desde que se publicó) |

Las incidencias llegan del webhook `issue.created` de Dropea (y `issue.status.changed`
/ `issue.resolved` actualizan su estado). Se apunta una por producto del pedido
afectado; si el tipo o la descripción dicen devolución/return/refund, cuenta
también como devolución. También se pueden apuntar a mano: `POST /api/admin/incidencias`.
El formato del cuerpo del webhook está por **VERIFICAR** con un aviso real
(`curacion/incidencia-dropea.ts` acepta varias formas).

Tú decides en cada producto: «Está bien, avisar en 30 días», «Retirar de la
tienda» (la sincronización ya no lo vuelve a poner) o «Volver a la tienda».

## 5. Incorporar a mano productos que solo fallan por el precio mínimo

Hay productos buenos (leggins y medias térmicas, mantas con mangas, zapatillas
de casa…) que el filtro deja fuera **solo** porque la fórmula les da menos de
9,90 € (p. ej. unos leggins de 5,20 € salen a 8,90 €). **No se baja el mínimo
global**: dejaría pasar casi 2.000 productos baratos que el filtro quita a
propósito. Se sacan uno a uno con un **precio mínimo propio**
(`Producto.pvpMinimoCent`):

```bash
curl -X PUT "$URL/api/admin/productos/incorporar" \
  -H "x-admin-token: $ADMIN_TOKEN" -H "Content-Type: application/json" \
  -d '{ "grupos": ["dropea-13638", "dropea-13257"], "pvpMinimoCent": 990,
        "categoriaManualId": "moda", "subcategoriaManualId": "moda-ropa",
        "coleccion": { "id": "navidad", "seccion": "frio" } }'
```

- Se aplica a **todas las variantes** de cada grupo (`grupo` = `dropea-<id del producto>`).
- `pvpMinimoCent` (céntimos, con IVA) es un **suelo**: el PVP es el mayor entre
  la fórmula y este. `null` lo quita.
- Con el precio nuevo se vuelve a pasar el filtro (9,90 € / 2 € / 15 %). **Si
  no llega, sigue sin publicarse**: no es un «publicar siempre».
- **Sin tachado**: ningún producto enseña el PVR del proveedor (ver
  [precios-omnibus.md](precios-omnibus.md)). `pvrCent` se guarda igual, solo
  para uso interno.
- `categoriaManualId` / `subcategoriaManualId` (opcionales): categoría manual,
  que la sincronización no pisa. `coleccion` (opcional): lo añade al final de esa
  sección de la colección de temporada (docs/colecciones.md).
- Todo se valida antes de tocar nada. La sincronización de cada 4 h respeta el
  suelo y la categoría.

Respuesta, por grupo, para revisarlo antes de darlo por bueno:
`{ grupo, nombre, variantes, publicable, pvpCent, beneficioCent, margenNetoPct, motivoNoPublicable, enColeccion }`,
más `noEncontrados`.

Otros cambios que van con esto: el clasificador reconoce «leggins» (con una g),
«medias», «panty», «bata» y «manta con mangas / con capucha / sudadera-manta»
(Moda › Ropa), y la ficha oculta del selector «Opción» una variante sin opción
cuando las demás la tienen (p. ej. una suelta de 1 unidad que saldría como
«Única» junto a las tallas).

## Casos graves: se ocultan solos (12/12/2026)

Luiggi cambió la regla «nunca borrar, solo marcar» por **«marcar y, en los
casos graves, ocultar»**. Sigue sin borrarse nada de la base de datos.

`curacion/ocultar.ts` decide qué es grave; `SincronizacionService.revisarOcultos()`
pone `oculto = true` y `motivoOculto` al arrancar, tras cada sincronización y
cuando el admin cambia algo que influye. Un producto oculto no sale en ningún
listado, ficha, carrito, colección ni sitemap (`EN_TIENDA` y `estaEnTienda`).
Vuelve solo en cuanto deja de cumplir la regla.

| Caso | ¿El admin lo puede publicar? |
| --- | --- |
| Producto de ejemplo (proveedor sin clave) en producción | No |
| Vapeo, nicotina, CBD (sin control de edad; Ley 28/2005, RD 1044/2026) | No |
| Para adultos (`RE_ADULTOS`) | Sí: «Publicar aunque no pase el filtro» |
| Imitación de marca («tipo iPhone», «mini iPhone») | Sí, igual |
| Ficha de prueba o añadido de venta («upsell») | Sí, igual |
| Precio ≥ 50 % por encima del precio de mercado apuntado | Sí, igual |

Además, en producción un proveedor sin clave (hoy BigBuy) no se sincroniza y se
desactiva al arrancar: no sale en los envíos de la tienda. Cuando tenga clave,
se reactiva con `PUT /api/admin/proveedores/bigbuy {"activo": true}`.

### Precio de referencia del mercado

En /admin → Rendimiento, cada producto tiene «Precio de mercado (€)» y «Dónde».
Se apunta a mano el precio del mismo producto en PcComponentes, MediaMarkt o
Amazon.es. Si nuestro precio lo supera en un 10 % sale «para revisar»; si lo
supera en un 50 % o más, se oculta solo. No se rellena automáticamente:
ninguna de esas tiendas tiene una API pública de precios que podamos usar.

## El catálogo que se limpia solo (12/12/2026)

`curacion/catalogo-limpio.ts`, funciones puras que usan la sincronización y el
panel.

**Se ocultan solos** (caso grave, `oculto = true`; el admin los puede volver a
publicar con «Publicar aunque no pase el filtro»):

- Sin descripción que el cliente pueda ver.
- Una sola foto, o ninguna. Se desactiva con `OCULTAR_CON_UNA_FOTO=false`
  (entonces solo se marca). En la copia de producción del 12/12 eran 508 de
  1.889 fichas: es la regla que más quita.
- Duplicado evidente: misma foto (huella a ≤ 4 bits) y nombre parecido (≥ 50 %
  de palabras en común). Se queda a la vista el más barato.

**Solo se marcan** («para revisar» en /admin → Rendimiento):

- Pocas fotos (menos de 3).
- Foto principal con mucho texto (`Imagen.texto` > 0,15: letras en chino,
  fichas técnicas). En la copia de producción, 122 fotos principales.
- Misma foto que otra ficha con un nombre distinto.
- Nombre casi igual (≥ 75 % de palabras en común) con otro precio.
- Posibles faltas de ortografía: una lista corta de faltas frecuentes en las
  fichas de los proveedores, palabras repetidas y letras estiradas. Es un
  corrector básico: no corrige nada.

**Huella de la imagen** (`Imagen.huella`, dHash de 64 bits): se calcula al copiar
cada foto al bucket. Las que ya estaban copiadas se miden poco a poco (60 por
minuto, `IMAGENES_MEDIR_POR_MINUTO`), así que los duplicados por foto aparecen
en las horas siguientes al despliegue.
