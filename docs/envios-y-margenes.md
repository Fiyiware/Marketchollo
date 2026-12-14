# Envíos y márgenes

Reglas desde el 11/12/2026 (aprobadas por Luiggi; base: informe de envíos y
márgenes del mismo día). Solo península.

## Envío al cliente (por paquete)

Un paquete = un proveedor interno de Dropea (owner) + tipo de fulfillment
(ver `pedidos/reparto.ts`). Cada paquete paga su envío según su **peso total**
(`proveedores/envios.ts` → `tarifaCliente`):

| Peso del paquete | Envío |
|---|---|
| hasta 1 kg | 5,99 € |
| 1–3 kg | 6,99 € |
| 3–5 kg | 7,49 € |
| 5–10 kg | 9,49 € |
| más de 10 kg | 9,49 € + 0,80 €/kg, y el pedido se marca para revisar (`revisarPeso` en `Pedido.envios`) |

Nunca se cobra menos de lo que nos cuesta el envío (tabla del adaptador, con
el IVA de los servicios y Stripe), ni menos que `Proveedor.envioCent`.

## Envío gratis

Un paquete va gratis solo si se cumple todo:

1. Llega al mínimo del proveedor (`Proveedor.envioGratisDesdeCent`, **59 €** desde
   el 14/12/2026; antes 49 €).
2. Pesa 5 kg o menos.
3. Pagando nosotros el envío, el paquete deja al menos el **beneficio mínimo**
   (2 €) y un **margen neto del 10 %** (antes 15 %), y ningún producto está por
   debajo del **PVP mínimo** (9,90 €). El beneficio y el PVP mínimos son los de
   /admin → Umbrales; el 10 % es propio del envío gratis
   (`MARGEN_ENVIO_GRATIS_PCT` en `carrito/calculo.ts`): el filtro de
   rentabilidad del catálogo sigue con su 15 %.

En el carrito, cada paquete enseña una barra: «Te faltan X € para el envío
gratis» y, al llegar, «¡Envío gratis en este paquete! 🎉»
(`movil/src/ui/barra-envio-gratis.tsx`). La X es lo que falta para el umbral
real de ese paquete (abajo), nunca un número fijo.

Si llega al mínimo y no se cumple 2 o 3, el cliente ve una nota neutra
(«Con estos productos, el envío de este paquete no es gratis.» o «Los paquetes
de más de 5 kg no tienen envío gratis.»). Nunca se habla de márgenes ni de
proveedores. La ficha del producto pide el mismo cálculo al carrito
(`POST /api/carrito/resumen`) y solo dice «gratis» si el carrito lo dará.

Pase lo que pase, el beneficio de un paquete nunca queda negativo
(`ajusteParaMargen`).

## IVA (sin ser autónomo, el IVA es coste)

- Servicios de Dropea (transporte y preparación): **18 %**
  (`IVA_SERVICIOS` en `proveedores/envios.ts`). Otros proveedores: 21 %.
- Producto: el IVA de su proveedor interno (`Producto.ivaProveedorPct`). El
  **proveedor 38** factura con **0 %**; sin dato, 21 %. Tabla en
  `proveedores/dropea/iva-proveedor.ts`; se puede ampliar con
  `DROPEA_IVA_PROVEEDORES=38:0,541:21`.
- PVP (desde la PR de precios del proveedor 38): si el proveedor factura con
  menos del 21 % y no somos autónomos, el PVP sale de su coste con su IVA real
  × (1 + margen), nunca por debajo de lo que cumple los mínimos (9,90 €, 2 €/ud,
  15 % de margen neto) ni por encima del precio de siempre (coste × 1,21).
  Siendo autónomos, precio de siempre (hay que cobrar el 21 % al cliente).
  Se aplica en la sincronización (cada 4 h) o con «Recalcular precios».
  `GET /api/admin/precios/bajada-iva` dice cuántos bajan y cuánto de media.

## Medidas y peso

- Dropea pone 1×1×1 cuando un producto no tiene medidas. Antes se tomaba por
  metros (166 kg → 130,73 € de envío). Ahora las medidas ≤ 1 cm se ignoran y
  manda el peso; las medidas sin unidad son cm.
- Sin peso ni medidas útiles: se guarda 500 g y `Producto.pesoSinDato = true`.

## Para revisar (/admin → Rendimiento)

Solo se marca; nunca se oculta, retira ni borra (`curacion/envio-margen.ts`):

- Sin peso ni medidas del proveedor.
- Más de 10 kg por unidad.
- Precio desactualizado (el PVP no es el que sale de su coste) o coste sin
  comprobar desde hace 3 días o más.
- Pierde dinero por unidad, o con 1 unidad y el envío cobrado.

## Envío gratis honesto (12/12/2026; cifras actualizadas el 14/12/2026)

> El 14/12/2026 el mínimo pasó a 59 € y el margen pedido al regalar el envío
> al 10 %. El resto de esta sección se escribió con 49 € y 15 %: la lógica es la
> misma.

Con el margen general (35 %), un paquete de 49 € casi nunca deja 2 € y un 15 %
pagando nosotros el envío: el umbral real ronda los 54–67 € según el producto.
Por eso, desde este cambio:

- La tienda **nunca** dice «gratis a partir de 49 €»: ni la ficha, ni la franja
  de la portada, ni las descripciones para buscadores.
- La ficha solo dice «Envío gratis» si ese producto ya lo tiene.
- El carrito calcula, para lo que lleva cada paquete, desde qué importe sería
  gratis de verdad (`umbralGratisReal` en `carrito/calculo.ts`): la misma mezcla
  de productos, a escala, en pasos de 1 €, con las mismas reglas (≥ 49 €,
  ≤ 5 kg, ≥ 2 € y ≥ 15 % pagando el envío). Dice «Con estos productos, este
  paquete va gratis desde 54,00 €: te faltan 37,10 €». Si con esos productos no
  puede ser gratis antes de 300 € o de 5 kg, no promete nada.
- Las reglas no cambian (49 €, 5 kg, 2 €, 15 %). No se fija un umbral único
  nuevo: queda abierto a meter el envío en el precio de algunos productos.
