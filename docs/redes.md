# Página «enlace en la bio» (/redes) y origen de los pedidos

En Instagram y TikTok los enlaces del texto de un post no se pueden pinchar;
el de la bio, sí. **marketchollo.com/redes** enseña los productos de los
últimos posts, cada uno con su foto (la misma de su ficha), su precio de hoy
y un botón «Ver producto» a su ficha.

## Enlace que va en la bio

- Instagram: `https://marketchollo.com/redes?from=instagram`
- TikTok: `https://marketchollo.com/redes?from=tiktok`

Sin `?from=`, la red se deduce del referer o del navegador de dentro de la app
(Instagram y TikTok se anuncian en el user-agent). Si nada lo dice, el origen
queda como `redes`. Con `?utm_campaign=...` la campaña pasa a todos los enlaces.

Todos los enlaces de la página llevan `utm_source=instagram|tiktok`,
`utm_medium=bio` y `utm_content=<slug del producto>` (o `tienda` / `navidad`
en los botones fijos).

## Lista de productos

- **/admin → Redes**: añadir (enlace de la ficha, slug o id; o buscando por
  nombre), quitar y cambiar el orden. El que se añade va arriba.
- **API** (cabecera `x-admin-token`):
  - `GET /api/admin/redes`: la lista con el estado de cada uno.
  - `POST /api/admin/redes` `{ "producto": "<enlace|slug|id>", "posicion": "principio" }`:
    añade el producto del post de hoy (arriba; si ya estaba, lo sube).
    Con `"posicion": "final"` va abajo.
  - `PUT /api/admin/redes` `{ "productos": ["...", "..."] }`: la lista entera, en ese orden.
  - `DELETE /api/admin/redes/<slug|id>`: lo quita.

  ```bash
  curl -X POST https://marketchollo.com/api/admin/redes \
    -H "x-admin-token: $ADMIN_TOKEN" -H "content-type: application/json" \
    -d '{"producto":"https://marketchollo.com/producto/calefactor-mini-1a2b3c4d"}'
  ```

Como mucho 30. Al añadir arriba con la lista llena, se cae el más antiguo.
Lo retirado, oculto o sin stock no se enseña (en el panel sale en rojo con el
motivo). La página guarda la lista un minuto en memoria.

**Lista vacía** (o nada a la venta): los productos de la colección de
temporada mientras está activa (/navidad) y, si no, los más vendidos.

## Botones fijos

«Ver toda la tienda» y la colección de temporada mientras está activa. El de
WhatsApp solo sale con la variable `WHATSAPP_URL` (un enlace `https://wa.me/...`
o de whatsapp.com); hoy no hay número de WhatsApp en la tienda, así que no sale.

## Origen de visitas y pedidos (UTM)

- La web lee `utm_source`, `utm_medium`, `utm_campaign` y `utm_content` de la
  URL de entrada y los guarda **en memoria** (nada en el dispositivo, como la
  analítica: sin banner de cookies). Vale el último origen.
- Cada entrada con un origen nuevo se apunta en la tabla `Visita`
  (`POST /api/visitas`, sin IP ni nada que identifique). Pasar de /redes a una
  ficha no cuenta como otra visita.
- El pedido guarda los cuatro UTM (`Pedido.utmSource`...). Sirve igual para
  anuncios de pago: basta con que el anuncio lleve sus `utm_*`.
- **/admin → Rendimiento → Pedidos por origen**: visitas, pedidos, importe y
  conversión por origen y medio (7, 30 o 90 días), y qué producto de la bio
  trae los pedidos. Sin pedidos de prueba, sin pagar ni cancelados. Los
  pedidos sin UTM salen como «(directo)». También en `GET /api/admin/origenes?dias=30`.
- Límite conocido: el origen está en memoria; si la persona sale de la página
  con UTM y recarga otra, se pierde. La app nativa aún no lee UTM.
