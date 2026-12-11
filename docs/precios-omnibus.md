# Precios tachados y Directiva Omnibus

**Regla:** la tienda no enseña precio tachado, «−X %», «Ahorras…» ni «Hasta −X %»
en ningún sitio (tarjetas, ficha, portada, /navidad, buscador, carrito,
correos, JSON-LD).

## Por qué

La Directiva Omnibus (art. 6 bis de la Directiva 98/6/CE; en España, art. 20
bis de la Ley 7/1996 de Ordenación del Comercio Minorista) obliga a que el
precio «antes» de una rebaja sea **el precio más bajo que hemos aplicado
nosotros en los 30 días anteriores**. El PVR del proveedor (`Producto.pvrCent`)
no lo es: nunca hemos vendido a ese precio. Enseñarlo (p. ej. el calefactor
«39,00 € −75 %») era un descuento engañoso.

## Qué hay en el código

- `backend/src/catalogo/precios.ts`: `TACHADO_ACTIVO = false`. `precioAntes()`
  devuelve siempre `null` y nunca recibe `pvrCent`. `precioDeProducto()` deja
  `descuentoPct = 0` y guarda `pvrCent` tal cual (uso interno).
- La API pública sigue mandando `antesCent` (siempre `null`) y `descuentoPct`
  (siempre `0`) para no romper versiones antiguas de la app, que así tampoco
  pintan nada.
- El orden `?orden=descuento` se sigue aceptando (enlaces antiguos) y ordena
  como relevancia. La app ya no ofrece «Mayor descuento».
- La migración `20261212020000_sin_tachado_pvr` pone `descuentoPct = 0` en
  todos los productos. **No toca `pvrCent`.**
- Tests: `backend/src/catalogo/sin-tachado.spec.ts` (API, JSON-LD y la app).

## Historial de precios (preparado, sin activar)

- Tabla `PrecioHistorial` (productoId, pvpCent, desde, hasta). Hoy nadie la
  escribe ni la lee.
- `precioMinimoAnterior(historial, rebaja)` calcula el precio más bajo de los
  30 días anteriores a la rebaja (con tests).
- Para activarlo haría falta, en un PR revisado: escribir un tramo en cada
  cambio de `pvpCent` (sincronización, recálculo, incorporar), esperar a tener
  30 días de datos, pasar `precioMinimoAnterior` a `precioAntes`, poner
  `TACHADO_ACTIVO = true` y volver a pintar el tachado en la app.
