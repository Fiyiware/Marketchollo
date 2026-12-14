# Arquitectura de Marketchollo

## Vista general

```
 Web (Expo export)   App iOS / Android (Expo)
        │                    │
        └──────── HTTPS ─────┘
                  │  /api
┌─────────────────▼──────────────────────────────────────────┐
│  Backend NestJS (monolito modular) + PostgreSQL (Prisma)   │
│                                                            │
│  catalogo ─ carrito ─ pedidos ─ pagos ─ notificaciones     │
│      │                  │         │           │            │
│  sincronizacion    proveedores  Stripe      Resend         │
│      │             (adaptadores)                           │
│      └──────────────────┼──────────────┐                   │
│                    Dropea API      BigBuy API              │
└────────────────────────────────────────────────────────────┘
```

Un solo servidor para la web y la app. En producción el backend sirve también
la web exportada de Expo en el mismo dominio, así que no hay CORS.

## Módulos (`backend/src/`)

| Módulo | Qué hace |
| --- | --- |
| `identidad` | Alta, entrada y perfil. JWT en la cabecera `Authorization`. |
| `catalogo` | Portada, categorías, listados con filtro y orden, ficha. **Regla de precio** en `precios.ts`. |
| `proveedores` | Un **adaptador** por proveedor (`dropea/`, `bigbuy/`) con el mismo contrato (`adaptador.ts`). Tablas de envío en `envios.ts`, traducción de categorías en `categorias.ts`. |
| `sincronizacion` | Tarea programada que trae catálogo, precio y stock de cada proveedor y aplica el margen. |
| `carrito` | Valida el carrito del dispositivo y le pone precio y envío (`calculo.ts`). |
| `pedidos` | Crea el pedido, lo **parte por proveedor** (`reparto.ts`), lo manda a cada uno, sigue su estado y recibe los webhooks de Dropea. Margen real por pedido en `margen.ts`. |
| `pagos` | Stripe Checkout en euros. El pedido solo se da por pagado por el webhook de Stripe. |
| `notificaciones` | Correos de pedido con Resend. |
| `admin` | Panel por API (`x-admin-token`): resumen, pedidos con margen, ajustes, sincronizar, reintentar. |
| `curacion` | Filtro de rentabilidad, reseñas moderadas, «Más vendido», incidencias de Dropea y panel de rendimiento. Pantalla en `/admin` de la web. Ver [docs/curacion-catalogo.md](docs/curacion-catalogo.md). |
| `origen` | Visitas con UTM y pedidos por origen (/admin → Rendimiento). Página «enlace en la bio» /redes en `catalogo/redes*.ts`. Ver [docs/redes.md](docs/redes.md). |
| Pagos | Solo tarjeta (Stripe); el pago al recibir se retiró el 14/12/2026 (los pedidos antiguos se siguen viendo). Ver [docs/pagos.md](docs/pagos.md). |
| Regla de marca | El cliente nunca ve a los proveedores. Ver [docs/marca.md](docs/marca.md). |

## El dinero

- Todo en **céntimos enteros**. Nunca `Float` para euros.
- **Coste** = lo que cobra el proveedor, **sin IVA**. **PVP** = lo que paga el cliente, **con IVA**.
- Regla de precio (`catalogo/precios.ts`): `PVP = coste × 1,21 × (1 + margen)`,
  con un beneficio mínimo por unidad (1,50 € por defecto) y redondeado hacia
  arriba a x,90 €. El margen manda en este orden: producto > proveedor > general.
- El IVA del proveedor es coste mientras el fundador no sea autónomo
  (`Ajustes.ivaDeducible = false`). El cálculo del beneficio cambia al activarlo.
- Sin precio tachado ni «−X %»: el PVR del proveedor (`pvrCent`) nunca se
  enseña al cliente (Directiva Omnibus). Ver docs/precios-omnibus.md.
- Margen y plazo de devolución se cambian en `PUT /api/admin/ajustes`; el envío
  de cada proveedor en `PUT /api/admin/proveedores/:id`. Sin desplegar.

### Envío por proveedor y margen nunca negativo (decisión del 10/12/2026)

- Cada proveedor tiene su envío y su mínimo para envío gratis (Dropea 5,99 €,
  gratis desde 29 €; BigBuy 5,99 €, gratis desde 49 €; hoy 59 € para todos, desde el 14/12/2026). Si el carrito mezcla
  los dos, el cliente ve "Envío Dropea" y "Envío BigBuy" por separado, y el
  envío gratis de cada uno solo cuenta su parte del carrito.
- **El cliente paga siempre el envío; nosotros nunca.** Lo que se cobra de
  envío nunca baja de lo que nos cuesta el paquete (con el IVA que no podemos
  deducir y la comisión de Stripe), aunque la tarifa configurada sea menor.
- El envío gratis solo se da si la parte de ese proveedor llega a su mínimo
  **y** el margen de los productos cubre el envío. Si no lo cubre, se cobra el
  envío y el carrito avisa.
- Con el envío que nos cobran de verdad (uno por paquete), se calcula el
  beneficio de la parte de cada proveedor. Si sale negativo, la diferencia se
  suma a su envío (`carrito/calculo.ts`, `ajusteParaMargen`). Al crear el
  pedido se comprueba otra vez y, si aun así fuera negativo, no se crea.
- El test "auriculares + comedero" (`carrito/calculo.spec.ts`) es el caso que
  daba −0,88 € con un solo envío gratis por pedido.

## Flujo de un pedido

1. El carrito vive en el dispositivo (se puede llenar sin cuenta). El servidor
   lo valida y pone precio con `POST /api/carrito/resumen`.
2. `POST /api/pedidos` (con cuenta): se guarda `pendiente_pago`, ya partido en
   **sub-pedidos**: uno por proveedor, y en Dropea uno por almacén interno
   (Dropea no deja mezclarlos) y como mucho 10 productos.
3. `POST /api/pagos/pedido/:id` abre Stripe Checkout, con una línea de envío
   por proveedor.
4. El **webhook de Stripe** marca el pedido pagado, descuenta stock, manda el
   correo y crea cada sub-pedido en su proveedor con su clave de idempotencia.
   En Dropea además se confirma (si no, lo cancelan a los 10 días).
5. Si un sub-pedido falla, queda en `error` y se reintenta cada 15 minutos
   (máximo 5). El pedido del cliente no se cancela.
6. Seguimiento: webhooks de Dropea (firma HMAC) + consulta cada 15 minutos
   (BigBuy no tiene webhooks). Al salir un paquete se avisa por correo.

## Web y app

`movil/` es una sola app Expo Router (SDK 57) que se exporta como web estática
y se compila para iOS y Android. En pantallas anchas la web oculta las
pestañas y lleva carrito y cuenta en la cabecera, como una tienda de escritorio.

## Decisiones

- **Monolito modular**, no microservicios: con una persona, es lo que se mantiene.
- **Estados como texto**, no enum: añadir uno no pide migración.
- **Modo ejemplo** en todo lo externo: la tienda entera funciona sin claves,
  para desarrollar y probar sin tocar dinero real.
- **Sin colas (Redis/BullMQ)** de momento: los volúmenes iniciales caben en
  tareas programadas. Si hace falta, el punto de corte es `enviarAProveedores`.
