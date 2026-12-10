# ============================================================
#  Marketchollo — imagen única para Railway
#  Un solo servicio: el backend NestJS sirve también la web de Expo
#  exportada, en la misma URL (sin CORS). La app móvil llama a la misma API.
#  Base de datos: PostgreSQL de Railway (servicio aparte, misma red).
#
#  Variables en Railway (todas explicadas en backend/.env.example):
#    DATABASE_URL           la del Postgres de Railway: ${{Postgres.DATABASE_URL}}
#    JWT_SECRET             secreto propio, 32+ caracteres (openssl rand -hex 32).
#                           OBLIGATORIA: sin ella la aplicación no arranca.
#    ADMIN_TOKEN            llave del panel /api/admin (cabecera x-admin-token)
#    URL_PUBLICA            https://marketchollo.com (cuando haya dominio)
#    STRIPE_SECRET_KEY      cobro con tarjeta. Sin ella, en producción no se
#    STRIPE_WEBHOOK_SECRET  puede pagar (nunca se simula en producción).
#                           Webhook: https://<dominio>/api/pagos/webhook
#    RESEND_API_KEY         correos de pedido. Sin ella, solo se escriben en el log.
#    CORREO_REMITENTE       "Marketchollo <pedidos@marketchollo.com>"
#    DROPEA_API_KEY         sin ella, Dropea va en modo ejemplo (catálogo de
#    DROPEA_STORE_ID        prueba y pedidos simulados). Con ella, de verdad.
#    DROPEA_WEBHOOK_SECRET  Webhook: https://<dominio>/api/webhooks/dropea
#    BIGBUY_API_KEY         igual que Dropea (necesita el pack Ecommerce).
#    EXPO_PUBLIC_POSTHOG_KEY  analítica (opcional). Se hornea en el build: basta
#                           con definirla en Railway. Región UE por defecto.
# ============================================================

# ---------- 1) Web: export estático de Expo ----------
FROM node:22-alpine AS web
WORKDIR /app/movil
COPY movil/package*.json ./
RUN npm ci
COPY movil/ ./
# La API vive en el mismo dominio: URL relativa.
ENV EXPO_PUBLIC_API_URL=/api
ARG EXPO_PUBLIC_POSTHOG_KEY=""
ENV EXPO_PUBLIC_POSTHOG_KEY=$EXPO_PUBLIC_POSTHOG_KEY
ARG EXPO_PUBLIC_POSTHOG_HOST="https://eu.i.posthog.com"
ENV EXPO_PUBLIC_POSTHOG_HOST=$EXPO_PUBLIC_POSTHOG_HOST
RUN npx expo export --platform web --output-dir dist

# ---------- 2) Backend: compilar NestJS + Prisma ----------
FROM node:22-alpine AS backend
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci
COPY backend/ ./
RUN npx prisma generate && npm run build && npm prune --omit=dev

# ---------- 3) Ejecución ----------
FROM node:22-alpine
ENV NODE_ENV=production
# Prisma necesita OpenSSL en Alpine
RUN apk add --no-cache openssl
WORKDIR /app/backend
COPY --from=backend /app/backend/node_modules ./node_modules
COPY --from=backend /app/backend/dist ./dist
COPY --from=backend /app/backend/prisma ./prisma
COPY --from=backend /app/backend/package.json ./
COPY --from=web /app/movil/dist /app/movil/dist
ENV WEB_DIST=/app/movil/dist
EXPOSE 3000
# Migraciones y servidor. El catálogo se carga solo al arrancar si está vacío.
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main.js"]
