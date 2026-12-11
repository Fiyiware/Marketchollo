# Después de la compra

Qué recibe y qué ve el cliente desde que paga hasta que le llega el pedido.
Nunca se nombra a un proveedor ni se enlaza a su dominio (`common/marca.ts`).

## Provincia (fallo de MC-000018)

- MC-000018 se guardó con provincia `object:75`: el campo era texto libre y el
  autorrelleno del navegador metió un valor basura.
- Ahora la app no tiene campo de provincia: sale del código postal
  (`movil/src/lib/provincias.ts`). El backend (`common/provincias.ts`) solo
  acepta las 47 provincias peninsulares (con o sin tildes, nombres
  cooficiales), guarda el nombre de la lista y exige que case con el CP.
- Al mandar un pedido al proveedor, si la provincia guardada no es válida se
  usa la del código postal (red de seguridad).
- La migración `20261211100000_post_compra` pone `Madrid` en MC-000018 solo si
  sigue con `object:75` (se puede repetir sin efecto).

## Enlace al pedido sin sesión

- `/pedido/MC-000123?t=<token>`; API `GET /api/pedidos/publico/:numero?t=`.
- Token: HMAC-SHA256 de `pedido:<id>:<tokenVersion>` (32 caracteres).
  Secreto `PEDIDO_TOKEN_SECRET` o derivado de `JWT_SECRET`.
- Para invalidar los enlaces de un pedido: `tokenVersion = tokenVersion + 1`.
- 404 igual para número inexistente, token malo o pedido sin pagar. 20/min por IP.
  `Cache-Control: no-store`, `Referrer-Policy: no-referrer`, `noindex`.

## Correos

| Correo | Cuándo | Una vez gracias a |
|---|---|---|
| Pedido confirmado (resumen, no factura) | al pagar / aceptar contra reembolso | — |
| Va de camino | paquete en tránsito, con nº de seguimiento, o entregado sin verlo en tránsito | `SubPedido.avisoEnviadoEn` |
| Ya tienes el seguimiento | el número llega después del aviso anterior | `SubPedido.avisoSeguimientoEn` |
| Entregado | todo el pedido entregado | `Pedido.avisoEntregadoEn` |
| Cambiar contraseña | el cliente lo pide en /recuperar | caduca en 30 min, un solo uso |

- Cada aviso se reserva con un `updateMany` condicionado antes de mandarlo
  (webhook y cron a la vez no lo duplican). Si Resend falla, se libera y el
  cron de seguimiento lo reintenta (avisos de las últimas 2 semanas).
- La migración marca como avisados los paquetes que ya iban de camino o
  entregados, para que el despliegue no reenvíe nada.
- Transportista: solo si el enlace público es de una conocida (`common/transportista.ts`).
- Pie: `VENDEDOR_DATOS` (razón social, NIF, domicilio cuando haya alta fiscal).
- IVA del resumen: base = redondeo(total / 1,21), IVA = total − base.
- `receipt_email` de Stripe sigue sin activar.

## Recuperar contraseña

- `POST /api/auth/recuperar {email}` (5/min, misma respuesta exista o no).
- `POST /api/auth/restablecer {token, password}` → sesión.
- Token sin tabla: firma con el hash de la contraseña actual, así sirve una vez.
- Pendiente: las sesiones abiertas antes del cambio siguen valiendo hasta que
  caducan (30 días); cerrarlas exige comprobar la sesión en la base de datos.
