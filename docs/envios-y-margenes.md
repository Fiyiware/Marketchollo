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

1. Llega al mínimo del proveedor (`Proveedor.envioGratisDesdeCent`, 49 €).
2. Pesa 5 kg o menos.
3. Pagando nosotros el envío, el paquete deja al menos el **beneficio mínimo**
   (2 €) y el **margen neto mínimo** (15 %), y ningún producto está por debajo
   del **PVP mínimo** (9,90 €). Son los umbrales de /admin → Umbrales.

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
- El PVP se sigue calculando sobre coste × 1,21 (no cambia ningún precio). El
  IVA real solo cambia beneficio, margen, filtro de rentabilidad y envío gratis.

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
