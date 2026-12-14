# Proveedores

Fuente: estudio de proveedores y guía técnica del 10/12/2026
([docs/guia-integracion-dropea-bigbuy.md](docs/guia-integracion-dropea-bigbuy.md)).

Cada proveedor es un adaptador en `backend/src/proveedores/` con el mismo
contrato (`adaptador.ts`). Sin su clave, cada uno funciona en **modo ejemplo**.

## Dropea (principal)

**Estado: escrito según la guía, sin probar contra la API real.** Los puntos
dudosos están marcados con `VERIFICAR` en `dropea/dropea.adapter.ts`.

| Qué | Cómo |
| --- | --- |
| API | `https://es.public-api.dropea.com`, `Authorization: Bearer <clave>` |
| Catálogo | `GET /dropshipper/products?limit=100&sort=updated_at`, cada 4 h. ~42 peticiones (límite 60/min). |
| Pedido | `POST /dropshipper/orders` con `Idempotency-Key` y `payment_method: STRIPE` → `POST /orders/{id}/confirm` |
| Estado | Webhooks (`order.status.changed`…) con firma HMAC + consulta cada 15 min |
| Envío | Tabla propia (TIPSA 3,68/3,94/4,20 € + 5 % + 1 € de preparación); el coste real llega en `expenses_breakdown` |

**Para activarlo hace falta:**

1. Crear una **tienda GENERIC** en Dropea y verificarla (email + registro TXT
   en el DNS del dominio). Sin tienda verificada no se pueden crear pedidos.
2. Crear una **clave de API** con permisos `dp:products:read`,
   `dp:orders:create`, `dp:orders:read` y `dp:webhooks:write`. Se ve una sola vez.
3. Dar de alta el webhook a `https://marketchollo.com/api/webhooks/dropea`
   (temas `order.status.changed`, `order.cancelled`, `issue.created`) y guardar
   su secreto de firma (también se ve una sola vez).
4. **Saldo en el monedero**: los pedidos prepagados (los nuestros, cobrados
   con Stripe) se pagan del monedero al confirmar. El margen de 300 € solo vale
   para contra reembolso (que ya no usamos desde el 14/12/2026).
5. Poner en Railway `DROPEA_API_KEY`, `DROPEA_STORE_ID` y `DROPEA_WEBHOOK_SECRET`.
6. Confirmar si en España el `price` ya trae IVA (`DROPEA_PRECIO_CON_IVA`).

Las imágenes de Dropea piden el token: hay que copiarlas a un almacén propio
(R2/S3) antes de enseñarlas. Pendiente.

## BigBuy (productos caros o de nicho)

**Estado: escrito según la guía, sin probar. La cuenta no tiene API** (hace
falta el pack Ecommerce, 89 €/mes + 89 € de alta; compensa a partir de unos
17 pedidos al mes). Ticket HT193060 abierto sobre descuentos y FBB.

| Qué | Cómo |
| --- | --- |
| API | `https://api.bigbuy.eu`, `Authorization: Bearer <clave>` (sandbox aparte) |
| Catálogo | 4 listados masivos una vez al día (límite 10/hora) |
| Pedido | `shipping/orders` (transportista más barato) → `order/check/multishipping` → `order/create/multishipping` con `moneybox` |
| Estado | Solo consulta (sin webhooks), 1 petición/segundo |
| Cancelar | No hay API: desde su panel, con la programación de pedidos activada |

## Añadir un proveedor

1. Un adaptador nuevo que cumpla `AdaptadorProveedor` (con modo ejemplo).
2. Registrarlo en `proveedores.module.ts` y `proveedores.service.ts`.
3. Su tabla de envío en `envios.ts` y, si tiene, su límite de líneas en
   `pedidos/reparto.ts`.
