# Analítica (PostHog)

Estado a 12/12/2026: el código está listo, pero **no llega ningún evento**
porque falta la clave en Railway. Sin ella la app no carga PostHog ni manda nada.

## Qué se mide

El embudo de compra, por visita y sin identificar a nadie:

| Evento | Cuándo |
| --- | --- |
| (pantalla) | Cada página que se abre |
| `ver_producto` | Se abre una ficha (categoría y precio) |
| `anadir_carrito` | Se añade al carrito (desde la ficha o la tarjeta) |
| `ver_checkout` | Se entra en «Tramitar pedido» (`sin_cuenta`: true/false) |
| `iniciar_pago` | Se va a pagar con tarjeta |
| `pedido_contra_reembolso` | Ya no se envía (el pago al recibir se retiró el 14/12/2026); solo queda en el histórico |
| `pedido_pagado` | Vuelve de pagar con tarjeta |

Privacidad: servidores de la UE (`eu.i.posthog.com`), sin grabación de
pantalla, sin capturar lo que se escribe y **sin guardar nada en el
dispositivo** (`persistence: 'memory'`), así que no hace falta banner de
cookies (ver `docs/legal/cookies.md`, pendiente de que lo confirme un abogado).

## Cómo activarla (para Luiggi, paso a paso)

La clave se mete en el código de la web **al construirla**. Por eso no basta con
guardarla: después hay que volver a desplegar.

1. **Copiar la clave de PostHog.** Entra en https://eu.posthog.com con la cuenta
   del proyecto. Abajo a la izquierda, el engranaje (*Settings*) → *Project*.
   Busca **Project API key** o **Project token** (empieza por `phc_`) y pulsa
   el botón de copiar. Hoy solo hay un proyecto, «Default project». Esta clave es pública (va dentro de la web), no es una contraseña.
2. **Pegarla en Railway.** Entra en https://railway.com → proyecto
   **marketchollo** → servicio **marketchollo** (no el de Postgres) → pestaña
   **Variables** → **New Variable**.
   - Nombre: `EXPO_PUBLIC_POSTHOG_KEY`
   - Valor: la clave que has copiado (`phc_…`).
   - Pulsa **Add**.
3. **Volver a desplegar.** Railway enseña arriba un aviso de cambios sin aplicar
   («Apply changes» o «Deploy»): púlsalo. Si no sale, en la pestaña
   **Deployments**, los tres puntos del último despliegue → **Redeploy**.
   Tarda unos minutos.
4. **Comprobar que funciona.** Abre https://marketchollo.com en el móvil, entra
   en dos o tres productos y añade uno al carrito. En PostHog, menú
   **Activity** (o *Events*): en uno o dos minutos tienen que aparecer
   `ver_producto` y `anadir_carrito`. Si no aparece nada en 10 minutos,
   avisa: lo más probable es que el despliegue no se haya hecho después de
   guardar la variable.

No hace falta tocar `EXPO_PUBLIC_POSTHOG_HOST`: por defecto ya es el de la UE.

## Después de activarla

Crear en PostHog un embudo (*Product analytics* → *New insight* → *Funnel*) con
`ver_producto` → `anadir_carrito` → `ver_checkout` → `iniciar_pago` →
`pedido_pagado`. Es la base para cualquier prueba de precios.
