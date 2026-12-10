# Marketchollo

Marketplace de chollos para España, con web y app móvil (como Amazon), que
empieza con dropshipping: el producto sale del almacén del proveedor y va
directo al cliente. Ganamos el margen entre el coste del proveedor y el precio
de venta.

- **Proveedor principal:** Dropea (sin cuota, 1 € por pedido, TIPSA 24–72 h).
- **Secundario:** BigBuy, solo para productos de más de 30–40 € o de nicho.
- **Mercado:** España peninsular, precios en euros con IVA.

## Estructura

```
backend/   API NestJS + Prisma (PostgreSQL). Sirve también la web.
movil/     App Expo Router: la misma base de código da la web y la app de iOS/Android.
docs/      Guía técnica de las APIs de Dropea y BigBuy.
assets/    Logo (SVG y PNG).
```

Documentación:

- [ARQUITECTURA.md](ARQUITECTURA.md): módulos, flujo de un pedido, decisiones.
- [PROVEEDORES.md](PROVEEDORES.md): cómo se conecta cada proveedor y qué falta para activarlo.
- [pendiente-produccion.md](pendiente-produccion.md): lo que falta antes de vender de verdad.
- [colors_and_type.css](colors_and_type.css): colores y tipografía.

## Arrancar en local

Hace falta Node 22 y un PostgreSQL (vale el de Docker o uno instalado).

```bash
# 1) Backend
cd backend
cp .env.example .env          # y ajusta DATABASE_URL
npm install
npx prisma migrate deploy     # crea las tablas
npm run start:dev             # http://localhost:3000/api

# 2) App (en otra terminal)
cd movil
npm install
npm run web                   # la web en http://localhost:8081
npm start                     # o la app en el móvil con Expo Go
```

Sin ninguna clave todo funciona en **modo ejemplo**: al arrancar con la base
vacía se carga el catálogo de prueba (29 productos en 8 categorías), los
pedidos a proveedores se simulan y el pago con Stripe también (el pedido pasa a
pagado al momento). Los correos se escriben en el log.

Para ver qué modo tiene cada cosa (proveedores y pagos): `GET /api/admin/estado` con el token de admin. `GET /api/version` es público y solo dice la app y la versión (lo usa el healthcheck).

## Tests

```bash
cd backend && npm test        # precios, carrito, reparto por proveedor, firmas...
cd movil && npx tsc --noEmit  # tipos de la app
```

GitHub Actions los lanza en cada pull request.

## Desplegar (Railway)

Un solo servicio con el `Dockerfile` de la raíz, más un PostgreSQL de Railway.
Las variables están explicadas en el propio `Dockerfile` y en
`backend/.env.example`. **No está desplegado todavía.**
