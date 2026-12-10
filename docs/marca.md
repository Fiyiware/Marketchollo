# Regla de marca: el cliente nunca ve a los proveedores

Para el cliente, todos los productos son de Marketchollo. Ningún texto, URL ni
dato de la API pública puede nombrar a Dropea, BigBuy ni a ningún otro
proveedor, ni hablar de dropshipping.

## Dónde se aplica

| Sitio | Cómo |
|---|---|
| Nombres y opciones de producto | `sinProveedor()` (`backend/src/common/marca.ts`) al sincronizar, al mostrar y al calcular el carrito. |
| Descripciones | Los filtros de `catalogo/descripcion.ts` quitan las frases, filas y secciones que nombran a un proveedor, al sincronizar y al mostrar. |
| Envíos (ficha, carrito, checkout, pedido, Stripe, correos) | Se llaman «Envío», o «Envío (paquete N)» si el pedido sale de almacenes distintos (`etiquetaEnvio()`). La API pública no devuelve el nombre del proveedor. |
| Estado de los paquetes | Los estados internos («enviado al proveedor», «confirmado») se enseñan como «En preparación». |
| Seguimiento | Solo se enseña el enlace de la transportista; si apunta a un proveedor se quita (`urlSeguimientoPublica()`), en la app y en el correo. |
| Imágenes | El cliente solo ve `/api/img/<token>`: el origen va cifrado dentro del token (`imagenes/token.ts`). En el bucket la clave es un hash (`img/<sha256>`), así que la URL firmada tampoco lo nombra. Las imágenes de un CDN público de proveedor también pasan por ahí. |

El panel `/admin` sí enseña los proveedores: es solo para nosotros.

## Al añadir algo nuevo de cara al cliente

- No devuelvas `proveedorId`, `refProveedor`, nombres de proveedor ni URL de
  origen en la API pública.
- Pasa los nombres por `sinProveedor()` y las imágenes por `imagenParaCliente()`.
- Los tests de `common/marca.spec.ts` y `carrito/calculo.spec.ts` comprueban
  que no se cuela ninguna mención.
