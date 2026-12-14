# Pagos: solo tarjeta

## Método

| Método | Cuándo se ofrece |
|---|---|
| Tarjeta (Stripe) | Siempre que haya `STRIPE_SECRET_KEY`. Sin ella, el pago simulado solo existe fuera de producción (`NODE_ENV !== 'production'`): **en producción sin clave no se puede pagar**, y el checkout lo dice. |

El teléfono sigue siendo obligatorio: lo necesita el repartidor.

## Pago al recibir (contra reembolso): retirado el 14/12/2026

Decidido por Luiggi el 14/12/2026. Ya no se ofrece en ningún sitio (ficha,
carrito, checkout, portada, pie, correos, buscadores) y el servidor no crea
pedidos nuevos con `metodoPago = 'contra_reembolso'`: si una versión vieja de
la app lo pide, `POST /api/pedidos` contesta «El pago al recibir ya no está
disponible. Puedes pagar con tarjeta.». También se va el pedido mínimo de
24,90 € para pagar al recibir (PR 33).

Lo que queda, solo para los **pedidos antiguos** pagados al recibir:

- Se siguen viendo igual: «Pago al recibir», «Pagarás X € al repartidor» y lo
  de cada paquete en la página del pedido, y «Al recibir» en /admin.
- Su estado sigue igual: «En preparación» hasta que se entrega, y al
  entregarse se apunta `pagadoEn` (`PedidosService.recalcularEstado`).
- Si alguno no llegó a crearse en el proveedor, **no** se manda como prepagado
  (lo pagaríamos nosotros): el adaptador da error y queda en /admin para
  revisarlo a mano.
- Las columnas de la base de datos se quedan sin usar (sin migración
  destructiva): `Ajustes.contraReembolso`, `recargoReembolsoCent`,
  `reembolsoMaxCent`, `reembolsoMinCent`, `Pedido.recargoPagoCent` y
  `SubPedido.cobroReembolsoCent`. Las variables `CONTRA_REEMBOLSO`,
  `RECARGO_REEMBOLSO_CENT`, `REEMBOLSO_MIN_CENT` y `REEMBOLSO_MAX_CENT` ya no
  hacen nada: se pueden borrar de Railway.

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
- En el carrito, por paquete, una barra de progreso (`movil/src/ui/barra-envio-gratis.tsx`):
  «Te faltan X € para el envío gratis» y, al llegar, «¡Envío gratis en este
  paquete! 🎉». Debajo, «Añade más a este envío: no pagas un envío extra», con
  productos del mismo paquete. Reglas del envío gratis en
  [envios-y-margenes.md](envios-y-margenes.md).
