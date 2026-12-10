# Pendiente antes de vender de verdad

## Bloqueantes

- [ ] **Alta como autónomo o sociedad.** Para vender hay que facturar e
      ingresar el IVA. Al darse de alta, `PUT /api/admin/ajustes {"ivaDeducible": true}`.
- [ ] **Textos legales**: aviso legal, condiciones de venta, privacidad y
      cookies, desistimiento de 14 días (mínimo legal). Política de
      devoluciones de cada proveedor (¿quién paga la vuelta?).
- [ ] **Dropea**: tienda GENERIC verificada, clave de API, webhook y saldo en
      el monedero (ver PROVEEDORES.md).
- [ ] **Stripe**: cuenta verificada, claves y webhook a `/api/pagos/webhook`
      (evento `checkout.session.completed`).
- [ ] **Dominio y correo**: dominio, remitente verificado en Resend.
- [ ] **Facturas**: generar factura de cada pedido (hoy no se hace).

## Importantes

- [ ] **Margen con varios paquetes.** Probado con el catálogo de ejemplo: unos
      auriculares (6,90 €) + un comedero de BigBuy (42,90 €) con envío gratis
      dejan **−0,88 €**, porque pagamos dos envíos (4,86 € + 7,09 €) y el
      cliente ninguno. Opciones: subir el mínimo para envío gratis, cobrar
      envío por paquete o subir el margen de BigBuy. El panel enseña el
      beneficio real de cada pedido.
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

- [ ] Proyecto en EAS (`eas init`), identificadores `es.marketchollo.app`.
- [ ] `EXPO_PUBLIC_API_URL` en `eas.json` cuando haya dominio.
- [ ] Cuentas de Apple Developer y Google Play.
