# Guía técnica: conectar Dropea y BigBuy a un backend propio (web + app)
Fuentes públicas, 10 dic 2026. Lo no verificado está marcado. Specs OpenAPI descargables en las URLs indicadas.

## 1. Dropea — API REST pública para dropshippers (OpenAPI 3), sin plan de pago aparente
- Docs: https://public-api.dropea.com/dropshipper/docs · Spec: https://public-api.dropea.com/dropshipper/openapi.json · Guía keys: https://support.dropea.com/portal/es/kb/articles/guia-de-uso-api-keys-dp
- Base URL España: `https://es.public-api.dropea.com` (un host por mercado: pt, es, it, mx, cl).
- Auth: `Authorization: Bearer <API_KEY_JWT>`. Se crea en panel > API Keys > "+", con scopes (`x-dropea-permissions`: `dp:orders:create`, `dp:products:read`, `dp:webhooks:write`…) y caducidad opcional. Token y signing secret de webhooks se muestran una sola vez. Sin sandbox en la spec.
- Endpoints:
  - Identidad/tiendas: `GET /dropshipper/me`, `GET|POST /dropshipper/shops` (POST crea tienda GENERIC).
  - Catálogo: `GET /dropshipper/products` (`page`, `limit`≤100, `search`, `category`, `suppliers`, `min_price`, `max_price`, `id=1,2,3`, `sort=updated_at`), `GET /dropshipper/products/{id}`, `GET /dropshipper/products/categories`, `GET /dropshipper/coverage`.
  - Imágenes: `GET /api/media/file/product/{product_id}/{media_id}` requiere Bearer → copiarlas a nuestro S3/CDN.
  - Pedidos: `POST|GET /dropshipper/orders` (filtros `status`, `date_from`, `date_to`, `external_order_id`), `GET|PATCH /dropshipper/orders/{id}`, `POST /dropshipper/orders/{id}/confirm`, `POST /dropshipper/orders/{id}/cancel`.
  - Asíncronas: `GET /dropshipper/operations/{operation_id}`. Transportistas: `GET /dropshipper/catalogs/carriers`.
  - Webhooks: `GET|POST /dropshipper/webhooks`, `DELETE /dropshipper/webhooks/{id}`. Incidencias/tickets: `/dropshipper/issues*`, `/dropshipper/tickets*` (`POST /dropshipper/tickets/claims` para garantías).
- Variantes: `variant_id` (el que va en pedidos), `sku`, `price` (coste), `recommended_sale_price`, `stock`, `weight`, `dimensions`, `ean`, `image_url`. Antes `price` era el PVR (cambio incompatible).
- IVA: la spec dice que en mercados que muestran precios con IVA, `price` lo incluye. NO verificado para ES (en el panel vimos precios sin IVA + 21 %).
- Sync incremental: no hay "modified since"; usar `sort=updated_at&direction=desc` y parar al llegar a lo ya sincronizado. Stock va dentro de cada variante.
- Rate limit: 60 req/min por key (ventana móvil), `X-RateLimit-Remaining`, 429 con `Retry-After: 60`. ~4.150 productos = ~42 peticiones.
- Crear pedido: cabecera obligatoria `Idempotency-Key` (UUID v4, 24 h; mismo key + otro cuerpo = 422; en curso = 409).
  - Body obligatorio: `store_id`, `payment_method` (`COD|PAYPAL|STRIPE|SHOPIFY_PAYMENTS|PAID|MANUAL|OTHER`), `line_items[]` (`variant_id`, `quantity`, `unit_price` = lo que paga el cliente), `customer_details` (`name`, `email`, `phone`, `shipping_address`: `first_name`, `last_name`, `address_line_1`, `city`, `state`, `postal_code`, `country`).
  - Opcional: `carrier`, `service_type`, `external_order_id`, `utm`.
  - Un pedido NO puede mezclar proveedores de Dropea (400) y máximo 10 productos.
  - COD/MANUAL con total < coste + envío → `ORDER_TOTAL_BELOW_COST`; los prepagados (STRIPE, PAID) se saltan esa comprobación.
  - Síncrono hasta 15 s; si no, 504 con `operation_id` (= Idempotency-Key) para consultar.
- Ciclo: crear deja `PENDING`; hay que llamar a `/confirm`. `DRAFT → PENDING → CONFIRMED → PROCESSING → SHIPPING → FINISH` (sub-estados PICKING, PACKED, SHIPPED, OUT_FOR_DELIVERY, DELIVERED, REFUSED, CANCELLED). Sin confirmar 10 días = cancelado.
- Pago: monedero Dropea; al confirmar reserva producto + envío + preparación + impuestos. El margen de 300 € y préstamos solo valen para COD; prepagados exigen saldo real (transferencia). Sin endpoint de monedero. https://support.dropea.com/portal/es/kb/articles/reservas · https://support.dropea.com/portal/es/kb/articles/monedero
- Sin endpoint de cotización de envío: el coste sale después en `expenses_breakdown` (`product_price`, `shipping_outbound_price`, `fulfillment_outbound_price`, `cod_commission`, `tax_rate_supplier`, `tax_rate_dropea`, `total_expenses` al terminar). En checkout usar tabla propia (TIPSA 3,68/3,94/4,20 € por 0-1/1-2/2-3 kg + 5 % combustible + 1 € preparación).
- Tracking: `tracking_number`, `tracking_url` dentro del pedido.
- Webhooks: temas `order.created`, `order.status.changed`, `order.cancelled`, `issue.created`, `issue.status.changed`, `issue.resolved`. Cabeceras `X-Dropea-Topic`, `X-Dropea-Event-Id`, `X-Dropea-Signature` = `sha256=` + base64(HMAC-SHA256(raw body, secret)); el secreto hex de 64 caracteres se usa tal cual. Sin timestamp. Responder 2xx < 5 s; reintentos a 1, 5 y 15 min; 3 fallos seguidos desactivan la suscripción. La doc trae vector de prueba.
- Cancelar: solo en "Pend. Dropshipper" (o "Pend. Proveedor" con externos); no tras "Preparado". https://support.dropea.com/portal/es/kb/articles/cancelacion-de-pedidos
- `store_id` obligatorio: una tienda GENERIC nace `PENDING_VERIFICATION` (email + registro TXT en DNS) y hasta entonces no puede pedir.
- SDK: ninguno oficial; generar cliente desde el OpenAPI.

## 2. BigBuy — API REST (JSON/XML), solo con pack Ecommerce o superior
- Docs: https://api.bigbuy.eu/rest/doc · Spec: https://api.bigbuy.eu/rest/doc.json · Guía PDF: https://www.bigbuy.eu/public/doc/Guia_API_BigBuy_EN.pdf
- Producción `https://api.bigbuy.eu`; sandbox `https://api.sandbox.bigbuy.eu` (key distinta; según terceros sin catálogo, solo flujo de pedidos).
- Auth: `Authorization: Bearer API_KEY`. Key en panel > "Synchronize with BigBuy" > "View API key" (ahí también FTP).
- Requisito confirmado: pack Ecommerce (89 €/mes, 74,17 € anual) o superior; B2B no incluye API. Hoy la cuenta no tiene pack → sin API. https://www.bigbuy.eu/academy/en/how-do-you-obtain-api-access/
- Catálogo (GET, `{format}` = json|xml): `catalog/taxonomies`, `catalog/products?parentTaxonomy=`, `catalog/new-products`, `catalog/productsinformation?isoCode=es`, `catalog/productsimages`, `catalog/productsvariations`, `catalog/variations`, `catalog/attributes`, `catalog/attributegroups`, `catalog/productprices`, `catalog/productvariationprices` (`includePriceLargeQuantities`), `catalog/productsstockbyhandlingdays`, `catalog/productsvariationsstockbyhandlingdays`, `catalog/product/{id}`, `catalog/productcompliance/{id}`. Campos: `sku`, `ean13`, `wholesalePrice`, `retailPrice`, `inShopsPrice`, `taxRate`, `priceLargeQuantities`, `dateUpd*`. Imágenes públicas en `cdnbigbuy.com`.
- Alternativa CSV/XML por FTP con los mismos packs. https://www.bigbuy.eu/es/archivos-csv-xml.html
- Rate limits: listados masivos 10/h; taxonomías y descripciones 24/h; new-products 2/h; pedidos, envío, tracking y monedero 1/s; producto individual 1 cada 5 s; 429 y `X-RateLimit-Limit`. Recomiendan catálogo 1/día o cada 8 h y stock cada 10-15 min (agrupar por taxonomía de primer nivel).
- Pedidos: simular con `POST /rest/order/check.{format}` o `/rest/order/check/multishipping.{format}`; crear con `POST /rest/order/create.{format}` o `/create/multishipping.{format}` (divide por almacén, devuelve `orders[]` y `errors[]`; usar check antes para evitar pedidos parciales, p. ej. `ER003` sin stock). Body: `order.internalReference`, `language`, `paymentMethod` (`paypal|moneybox|bankwire`), `carriers[]` (elige el más barato), `shippingAddress` (`firstName`, `lastName`, `country`, `postcode`, `town`, `address`, `phone`, `email`), `products[]` (`reference` = SKU, `quantity`).
- Envío: `POST /rest/shipping/orders.{format}` → `shippingOptions[]` (`cost`, `delay`, `serviceName`); también `lowest-shipping-cost-by-country` y `GET /rest/shipping/carriers`.
- Pago: monedero, PayPal o tarjeta (+1 % + 0,30 €); por API lo automático es `moneybox`. Saldo `GET /rest/user/purse`; sin endpoint de recarga. Sin contra reembolso en dropshipping.
- Estado/tracking solo por polling (sin webhooks): `GET /rest/order/{orderId}`, `GET /rest/order/reference/{internalReference}`, `GET /rest/tracking/order/{idOrder}`, `POST /rest/tracking/orders`, `GET /rest/order/delivery-notes/{orderId}`.
- Cancelación: sin endpoint; solo desde panel mientras está "Scheduled" (activar programación de pedidos 1-24 h en Orders > Settings).
- SDKs oficiales generados: `https://api.bigbuy.eu/rest/sdk/generator/{php|java|python}`. Comunitarios: pybigbuy (PyPI), shopiqo/bigbuy-oas (OpenAPI, sep 2026), lravano/bigbuy (Laravel).
- Precios sin IVA; `taxRate` por producto.

## 3. Arquitectura propuesta
Stack sugerido (cualquiera vale): TypeScript + NestJS, PostgreSQL, Redis + BullMQ, S3/R2 + CDN.

```ts
interface SupplierAdapter {
  id: 'dropea' | 'bigbuy';
  syncCatalog(opts?: { since?: Date }): Promise<SyncResult>;
  getStock(supplierRefs: string[]): Promise<StockLevel[]>;
  quoteShipping(items: CartItem[], address: Address): Promise<ShippingQuote[]>;
  createOrder(sub: SupplierOrderDraft): Promise<SupplierOrderResult>;
  confirmOrder?(supplierOrderId: string): Promise<void>;
  getOrderStatus(supplierOrderId: string): Promise<SupplierOrderStatus>;
  getTracking(supplierOrderId: string): Promise<TrackingInfo>;
  cancelOrder(supplierOrderId: string): Promise<CancelResult>;
}
```
- DropeaAdapter: envío por tabla propia; `createOrder` + `confirmOrder`; manejar 504 con `/operations/{id}`; una Idempotency-Key por sub-pedido.
- BigBuyAdapter: `POST /rest/shipping/orders`; `check/multishipping` → `create/multishipping` con `moneybox`; polling; limitador por endpoint (10/h, 1/s).
- Datos: `products`, `variants`, `supplier_offers(supplier, supplier_product_ref, supplier_variant_ref, cost_net, cost_gross, stock, handling_days, supplier_owner_id)`, `orders`, `order_items`, `supplier_orders(order_id, supplier, supplier_order_id, idempotency_key, status, tracking)`, `webhook_events(event_id unique)`, `shipping_rates`.
- Jobs: Dropea catálogo cada pocas horas (limit=100, ≤60/min, incremental por updated_at) e imágenes a CDN; BigBuy catálogo diario y stock cada 15 min.
- Pedidos: cobrar al cliente con Stripe → agrupar líneas por proveedor (y en Dropea por `owner_user_id`) → por sub-pedido cotizar, validar stock y crear (Dropea con `payment_method: STRIPE|PAID`) → si un sub-pedido falla, revisión manual o reintento sin cancelar el pedido del cliente.
- Webhooks/polling: `POST /webhooks/dropea` con verificación HMAC sobre raw body, deduplicar por `X-Dropea-Event-Id`, 2xx rápido y cola; BigBuy polling de pedidos abiertos a 1/s; conciliación diaria con `GET /dropshipper/orders?date_from=`.
- Una sola API para web y app (`/v1/catalog`, `/v1/cart`, `/v1/checkout`, `/v1/orders/{id}/tracking`). Las keys de proveedores solo en servidor; el cliente ve un estado unificado de los sub-pedidos.

## 4. Pendiente de revisar en los paneles (requiere login)
- Dropea: ¿existe ya tienda (`GET /dropshipper/shops`) o hay que crear GENERIC con verificación DNS? ¿Se puede crear API key con los scopes? ¿`price` en ES incluye IVA? Saldo del monedero y reservas en prepagados. ¿Sandbox?
- BigBuy: confirmar coste de activar Ecommerce para la API; programación de pedidos para poder cancelar; posibles webhooks futuros; respuesta al ticket HT193060.
