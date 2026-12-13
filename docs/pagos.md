# Pagos: tarjeta y «Paga al recibir» (contra reembolso)

## Métodos

| Método | Cuándo se ofrece |
|---|---|
| Paga al recibir (contra reembolso) | Activado en `/admin → Pagos`, todos los productos del carrito lo admiten (hoy, los de Dropea) y el total está entre el mínimo y el máximo. Es el método por defecto mientras no haya `STRIPE_SECRET_KEY`. |
| Tarjeta (Stripe) | Con `STRIPE_SECRET_KEY`. Sin ella, el pago simulado solo existe fuera de producción (`NODE_ENV !== 'production'`). |

El teléfono es obligatorio: el repartidor lo necesita.

## Ajustes (`/admin → Pagos`)

- **Interruptor**: activa o desactiva el pago al recibir.
- **Recargo**: por defecto 0 €. Se suma como línea aparte «Pago al recibir».
- **Pedido mínimo**: por defecto 24,90 €, con envío y recargo incluidos (0 = sin mínimo).
  Decidido por Luiggi el 13/12/2026, provisional hasta tener al menos 30 pedidos
  contra reembolso reales y su tasa de entrega. Motivo: un pedido rechazado nos
  cuesta unos 11 € (ida, vuelta y manipulación) pague lo que pague, y con un
  70 % de entrega un pedido de 9,90 € + 5,99 € pierde de media unos 2,65 €
  (simulación del 12/12/2026). Por debajo del mínimo el cliente ve «Puedes pagar
  al recibir en pedidos desde 24,90 €. Te faltan X €.» y puede pagar con
  tarjeta. La portada, la ficha y el pie dicen «(pedidos desde 24,90 €)» junto a
  «Paga al recibir».
- **Pedido máximo**: por defecto 150 €, con envío y recargo incluidos.

Las variables `CONTRA_REEMBOLSO`, `RECARGO_REEMBOLSO_CENT`, `REEMBOLSO_MIN_CENT` y `REEMBOLSO_MAX_CENT` son opcionales. Si se ponen, mandan sobre el panel.

## Cómo va un pedido contra reembolso

1. **Antes de aceptarlo** (`pagos/contra-reembolso.ts`), se calcula lo que cobra el repartidor en cada paquete: sus productos más su parte del envío y del recargo.
   - Se comprueba que cubre el coste de sus productos y su envío, con IVA.
   - Si no lo cubre, no se ofrece, para no recibir el `ORDER_TOTAL_BELOW_COST` de Dropea.
2. **Al crearlo**, se manda ya a Dropea con `POST /dropshipper/orders`:
   - `payment_method: "COD"` e `Idempotency-Key`. Después se llama a `POST /dropshipper/orders/{id}/confirm`.
   - Dropea no tiene campo de envío, así que el envío y el recargo van repartidos en los `unit_price`. La suma de las líneas es exactamente lo que cobra el repartidor.
3. **Si Dropea devuelve `ORDER_TOTAL_BELOW_COST`**, el pedido se anula y el cliente ve el motivo al momento. Otros fallos se reintentan como con tarjeta.
4. **Correo y página del pedido**: dicen «Pagarás X € al repartidor». Si hay varios paquetes, también cuánto se paga con cada uno.
5. **Cobro**: el pedido queda «En preparación» hasta que se entrega. Al entregarse, se apunta `pagadoEn`.

## Pagos de prueba de Stripe

Si el evento del webhook trae `livemode=false`, o `STRIPE_SECRET_KEY` empieza
por `sk_test_`, el pedido queda **pagado** pero marcado como `prueba`:

- no se manda a ningún proveedor (ni se crea en Dropea);
- no cuenta en ventas, stock, más vendidos ni en el resumen de /admin;
- en `/admin → Pedidos` sale con la etiqueta «PRUEBA» (filtro `?prueba=si|no`);
- el correo de confirmación lleva `[PRUEBA]` en el asunto.

Así se puede probar el checkout con la tarjeta 4242 4242 4242 4242. Al pasar a
claves `sk_live_` los pedidos vuelven a ir a los proveedores sin tocar nada.

## Envío por paquete

Un paquete es un proveedor de Dropea (`owner_id`) más su tipo de fulfillment:
Dropea no junta productos de proveedores distintos (MIXED_SUPPLIERS). Cada
paquete tiene su envío, su mínimo para el envío gratis y su ajuste para no
perder dinero. Al cliente solo se le dice «Envío (paquete N)».

- Peso facturable = máx(peso real, volumétrico L×A×Al/6000). Si `weight` es 0
  se usa `estimated_weight`; los 500 g por defecto solo si no hay nada.
- Tarifa TIPSA 24 (`backend/src/proveedores/envios.ts`): 0–1 kg 3,68 €;
  1–2 kg 3,94 €; 2–3 kg 4,20 €; 3–5 kg 4,73 €; 5–10 kg 6,20 €; +5 % de
  combustible (temporal).
- En el carrito: «Te faltan X € para envío gratis en este paquete» y
  «Añade más a este envío: no pagas un envío extra», con productos del mismo
  paquete.

## Pendiente de verificar con Dropea

- Si admite dos líneas de la misma variante con precios distintos. El reparto solo las crea si los céntimos no cuadran por unidades y no hay ninguna línea de 1 unidad.
- La comisión de contra reembolso (`cod_commission`). Para cubrirla está el recargo.
