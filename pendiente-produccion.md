# Pendiente antes de vender de verdad

## Bloqueantes

- [ ] **Alta como autónomo o sociedad.** Para vender hay que facturar e
      ingresar el IVA. Al darse de alta, `PUT /api/admin/ajustes {"ivaDeducible": true}`.
- [ ] **Textos legales**: aviso legal, condiciones de venta, privacidad y
      cookies. La política de devoluciones ya está en la app (`/devoluciones`):
      14 días (configurable, `plazoDevolucionDias`), la dirección la damos
      nosotros porque va al almacén del proveedor, y el envío de vuelta lo paga
      el cliente salvo producto defectuoso. Falta que la revise un abogado y
      confirmar con Dropea cómo gestionan las devoluciones.
- [ ] **Dropea**: tienda GENERIC verificada, clave de API, webhook y saldo en
      el monedero (ver PROVEEDORES.md).
- [ ] **Stripe**: cuenta verificada, claves y webhook a `/api/pagos/webhook`
      (evento `checkout.session.completed`).
- [ ] **Dominio y correo**: dominio, remitente verificado en Resend.
- [ ] **Facturas**: generar factura de cada pedido (hoy no se hace).

## Importantes

- [x] **Margen con varios paquetes** (resuelto el 10/12/2026): envío y envío
      gratis por proveedor, y regla de margen nunca negativo. Ver ARQUITECTURA.md.
- [ ] Revisar los envíos de BigBuy (puestos a 5,99 €, gratis desde 49 €) cuando
      tengamos su API y sus tarifas reales: `PUT /api/admin/proveedores/bigbuy`.
- [ ] Copiar las imágenes de Dropea a R2/S3 (piden token).
- [ ] Devoluciones y cancelaciones desde la app (hoy solo desde el panel del proveedor).
- [ ] Guardar el token de sesión en `expo-secure-store` en el móvil.
- [ ] Recuperar contraseña y entrar con Google/Apple.
- [ ] Alertas (Telegram) cuando un sub-pedido se queda en error tras 5 intentos.
- [ ] Panel de administración con pantallas (hoy es solo API).
- [ ] Reseñas propias (las valoraciones del ejemplo son inventadas).
- [ ] Política de seguridad de contenido (CSP) para la web.
- [ ] Contra reembolso (Dropea lo permite; habría que modelarlo).
- [ ] Muestras de los productos antes de lanzar.

## Apps

- [ ] Proyecto en EAS (`eas init`), identificadores `com.marketchollo.app`.
- [ ] `EXPO_PUBLIC_API_URL` en `eas.json` cuando haya dominio.
- [ ] Cuentas de Apple Developer y Google Play.
