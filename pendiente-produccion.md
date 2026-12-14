# Pendiente antes de vender de verdad

Actualizado el 12/12/2026.

## Lo que bloquea el alta como autónomo o sociedad

Sin alta no hay titular, y sin titular no se pueden publicar: el aviso legal,
las condiciones de venta, el responsable de la política de privacidad, las
facturas ni la deducción del IVA. Todo lo demás (garantía, 404, compra sin
cuenta, curación, analítica) no depende del alta.

## Bloqueantes

- [ ] **Alta como autónomo o sociedad.** Para vender hay que facturar e
      ingresar el IVA. Al darse de alta, `PUT /api/admin/ajustes {"ivaDeducible": true}`.
- [ ] **Textos legales**: borradores de aviso legal, condiciones, privacidad
      y cookies en `docs/legal/` (12/12/2026), **sin publicar**. Quedan
      bloqueados por el alta: el aviso legal (LSSI art. 10), las condiciones y
      el responsable de la privacidad (RGPD art. 13) exigen nombre o razón
      social, NIF y domicilio del titular. No se publican con datos inventados.
      Falta también la revisión de un abogado y confirmar con Dropea cómo
      gestionan las devoluciones.
- [x] **Devoluciones y garantía** en la app (`/devoluciones`, 12/12/2026):
      desistimiento de 14 días (configurable, `plazoDevolucionDias`) y garantía
      legal de 3 años, diferenciados, con una línea en la ficha y en el checkout.
- [x] **Página 404 propia en español** (`movil/src/app/+not-found.tsx`).
- [ ] **Dropea**: tienda GENERIC verificada, clave de API, webhook y saldo en
      el monedero (ver PROVEEDORES.md).
- [ ] **Stripe**: cuenta verificada, claves y webhook a `/api/pagos/webhook`
      (evento `checkout.session.completed`).
- [ ] **Dominio y correo**: dominio, remitente verificado en Resend.
- [ ] **Facturas**: generar factura de cada pedido (hoy no se hace). Bloqueado
      por el alta (la factura lleva el NIF del vendedor).

## Importantes

- [x] **Margen con varios paquetes** (resuelto el 10/12/2026): envío y envío
      gratis por proveedor, y regla de margen nunca negativo. Ver ARQUITECTURA.md.
- [ ] Revisar los envíos de BigBuy (puestos a 5,99 €, gratis desde 59 €) cuando
      tengamos su API y sus tarifas reales: `PUT /api/admin/proveedores/bigbuy`.
- [x] Copiar las imágenes de Dropea a nuestro bucket (PR 6 y PR 14, bucket de Railway).
- [ ] Devoluciones y cancelaciones desde la app (hoy solo desde el panel del proveedor).
- [ ] Guardar el token de sesión en `expo-secure-store` en el móvil.
- [x] Recuperar contraseña (PR 22).
- [ ] Entrar con Google/Apple.
- [ ] Alertas (Telegram) cuando un sub-pedido se queda en error tras 5 intentos.
- [x] Panel de administración con pantallas (`/admin`, PR 5 y siguientes).
- [x] Reseñas propias, solo de quien recibió el producto (PR 5). Las del
      catálogo de ejemplo se quitan y sus productos se retiran (12/12/2026).
- [ ] Política de seguridad de contenido (CSP) para la web.
- [x] ~~Contra reembolso («Paga al recibir», PR 11)~~: retirado el 14/12/2026. Solo tarjeta: **Stripe tiene que estar configurado en producción** o no se puede pagar.
- [ ] Muestras de los productos antes de lanzar.

## Apps

- [ ] Proyecto en EAS (`eas init`), identificadores `com.marketchollo.app`.
- [ ] `EXPO_PUBLIC_API_URL` en `eas.json` cuando haya dominio.
- [ ] Cuentas de Apple Developer y Google Play.
