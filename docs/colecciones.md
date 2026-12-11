# Colecciones de temporada («Especial Navidad e invierno»)

Una colección es una selección de productos hecha a mano, con secciones y con
fecha de fin. Hoy solo hay una: `navidad`, con las secciones **Para el frío**
(`frio`), **Regalos** (`regalos`) y **Decoración** (`decoracion`).

Dónde se ve:

- **Portada**: sección «Especial Navidad e invierno» entre las ventajas y las
  categorías, con chips «Todo / Para el frío / Regalos / Decoración» y su
  carrusel (12 productos por sección; «Todo» las intercala). El tile negro del
  bento («Navidad e invierno») lleva a `/navidad` y el rojo «Ideas para
  regalar» a `/navidad?seccion=regalos`.
- **Página `/navidad`**: todo el listado, con chips de sección, filtro de
  precio y orden («Destacados» = el orden elegido a mano). Se indexa, con su
  título, canonical `https://marketchollo.com/navidad`, JSON-LD
  `CollectionPage` y migas, y sale en `/sitemap.xml`.

Reglas de contenido: sin cuenta atrás, sin «últimas horas», sin «llega antes de
Navidad» (no hay plazo garantizado) y sin fechas a la vista. El envío gratis se
dice siempre «según condiciones».

## Cuándo se ve

Las fechas y los nombres están en `backend/src/catalogo/colecciones.ts`
(`COLECCIONES`). Cada fase tiene su último día **incluido**, en hora de Madrid:

| Fase | Hasta | Nombre | Secciones |
|---|---|---|---|
| 1 | 06/01/2027 (23:59:59 de Madrid) | Especial Navidad e invierno | frío, regalos, decoración |
| 2 (comentada, la decide Luiggi) | 28/02/2027 | Especial invierno | frío |

Pasada la última fase, sola y sin desplegar: `/api/portada` trae
`temporada: null`, el tile de Navidad desaparece, `/navidad` redirige a la
portada (302, para que el enlace de las redes no dé 404 y vuelva a valer el año
que viene) y `/sitemap.xml` ya no la lista. Los productos siguen en la tienda
como siempre. Puede tardar hasta 10 minutos en la página `/navidad` (caché del
HTML) y una hora en el sitemap.

Interruptores sin desplegar (variables de Railway, opcionales):

- `COLECCION_NAVIDAD_ACTIVA=false`: la apaga ya. Cualquier otro valor se ignora.
- `COLECCION_NAVIDAD_HASTA=2027-01-09`: cambia el último día de la **última**
  fase (alarga o acorta). Una fecha mal escrita se ignora.

Una sección sin productos a la venta no se enseña; si no queda ninguna, la
colección entera desaparece (nunca un hueco en la portada).

## Qué productos van

Los productos están en la tabla `ColeccionProducto` (colección, producto,
sección y puesto). La sincronización con el proveedor no la toca. Se asigna al
producto principal del grupo: si se manda una variante (una talla), se guarda
la principal. Un producto retirado, sin stock o que no pasa el filtro de
rentabilidad desaparece solo de la colección y vuelve solo si vuelve a la venta.

### Cargar o cambiar la lista (después de desplegar)

`PUT /api/admin/colecciones/navidad/productos`, con la cabecera
`x-admin-token`. **Cambia la lista entera** por la que se manda (en una
transacción): para quitar uno, se manda la lista sin él.

```bash
curl -X PUT "$URL/api/admin/colecciones/navidad/productos" \
  -H "x-admin-token: $ADMIN_TOKEN" -H "Content-Type: application/json" \
  -d @navidad-2026.json
```

```json
{
  "productos": [
    { "slug": "calefactor-ceramico-900-w-1a2b3c4d", "seccion": "frio", "orden": 1 },
    { "slug": "peluche-oso-gigante-60-cm-89ad5c86", "seccion": "regalos", "orden": 1 }
  ]
}
```

- `slug`: el de la URL (`/producto/{slug}`) o el UUID.
- `seccion`: `frio`, `regalos` o `decoracion`. Si alguna no vale, no se guarda nada (400).
- `orden` (opcional): puesto dentro de la sección. Sin él, vale el orden de la lista.
- Otros campos (p. ej. `extra_sugerido`) se ignoran: el `navidad-2026.seed.json`
  se puede mandar tal cual dentro de `{ "productos": [...] }`.

Respuesta: `{ guardados, porSeccion: { frio, regalos, decoracion }, noEncontrados: [slugs] }`.
Revisa `noEncontrados`.

### Ver lo que hay

`GET /api/admin/colecciones/navidad`: si está activa y en qué fase, y cada
sección con sus productos, su precio, su stock y si están a la venta (y si no,
por qué).

### Comprobar

1. `/navidad` enseña las tres secciones y los chips funcionan.
2. La portada enseña la sección entre las ventajas y las categorías.
3. 2–3 fichas de la colección abren bien desde el carrusel.

## API pública

- `GET /api/portada` → `temporada: null | { id, nombre, sub, ruta, secciones: [{ id, nombre, productos (≤12), total }] }`
- `GET /api/colecciones/navidad` → `{ activa: false }` o `{ activa: true, nombre, sub, ruta, secciones: [{ id, nombre, total }] }`
- `GET /api/productos?coleccion=navidad&seccion=frio&orden=…&max=…&pagina=…` (fuera de temporada: lista vacía)

Nada de esto lleva coste, proveedor ni ids de proveedor.

## Otra colección (o la del año que viene)

Añade o cambia una entrada de `COLECCIONES` (id, ruta, secciones, fases), una
pantalla en `movil/src/app/<ruta>.tsx` y su ruta en `backend/src/common/web.ts`
(`FIJAS` y `MINUSCULAS`). Para la Navidad de 2027 basta con cambiar las fechas
de las fases y volver a cargar la lista.
