# SEO de la web (diciembre de 2026)

La web es un export estático de Expo: todas las fichas comparten un HTML. Por eso
los metadatos de cada página los pone el **servidor** (`backend/src/seo/`), no la app.

## Qué hace el servidor (`common/web.ts` + `seo/seo.service.ts`)

- Quita el `<title data-rh="true"></title>` vacío de expo-router (por eso Google decía «Sin título») y pone
  un solo `<title>`, descripción, robots, canonical, Open Graph, Twitter y JSON-LD por página.
- Plantillas puras en `seo/plantillas.ts` (título ≤ 60, descripción ≤ 155, con los valores reales de `/api/tienda`). El envío gratis no se anuncia en buscadores (solo el carrito, con el umbral real de cada paquete; desde el 14/12/2026 el mínimo es 59 €). La forma de pago es solo «pago con tarjeta» (sin contra reembolso desde el 14/12/2026).
  Los títulos se repiten en la app (`movil/src/lib/seo.ts`) para que `document.title` no cambie al navegar.
- JSON-LD (`seo/jsonld.ts`): Organization + WebSite (portada), CollectionPage + BreadcrumbList (categorías),
  Product + BreadcrumbList (fichas). Sin `aggregateRating` si no hay opiniones, sin `priceValidUntil`, sin envío gratis.
- `/robots.txt` y `/sitemap.xml` (`seo/seo.controller.ts`). Fuera de `marketchollo.com` el robots bloquea todo.
- 301: `www.` → sin www, `/producto/{uuid}` → `/producto/{slug}` (para siempre), slug con mayúsculas o nombre
  distinto → slug bueno, `/index.html` → `/`, barra final, `.html`. 404 de verdad para categorías y productos que no existen o están retirados, y para `/_sitemap`.
- Páginas privadas (carrito, checkout, cuenta, admin, pedido, recuperar, restablecer): `noindex,nofollow` + `X-Robots-Tag`.
- HTML compuesto en caché 10 min; sitemap 1 h.

## Slugs de producto

`/producto/{nombre-publico}-{8 primeros del id}` (`catalogo/slug.ts`). Columna `Producto.slug` (migración
`20261211160000_slug_producto`, solo añade). Se fija al crear el producto y no cambia con el nombre; los
productos anteriores se rellenan al arrancar (`SeoService.rellenarSlugs`). La API acepta id o slug.

## Variables

- `URL_PUBLICA`: base de los canonicals. Si falta, `https://marketchollo.com`.

## Pendiente (fuera de este cambio)

- Páginas legales (aviso legal, condiciones, privacidad, cookies) y «Envíos, pagos y devoluciones».
- Servir las fotos `/api/img/...` sin el 302 a la URL firmada (bytes directos con caché larga).
- Reducir el bundle JS (5,1 MB) y render estático con contenido (hoy `#root` llega vacío; hay un `<noscript>` con enlaces).
- `sameAs` con las redes sociales cuando estén los perfiles; imagen OG definitiva (hoy el logo).
- Search Console (propiedad de dominio, TXT en Porkbun, enviar el sitemap).
