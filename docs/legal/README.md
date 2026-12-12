# Textos legales: BORRADORES, sin publicar

Estado a 12/12/2026. **Nada de esta carpeta está en la tienda.** Son borradores
para que los revise un abogado y para publicarlos cuando exista el titular.

| Texto | Estado | Qué lo bloquea |
| --- | --- | --- |
| `aviso-legal.md` | Bloqueado | La LSSI (art. 10) exige nombre o razón social, NIF, domicilio y datos registrales del titular. No existen hasta el alta como autónomo o sociedad. No se publica con datos inventados. |
| `condiciones.md` | Bloqueado | Las condiciones de venta tienen que decir quién vende (mismos datos que el aviso legal). |
| `privacidad.md` | Bloqueado en parte | El RGPD (art. 13) exige la identidad y el contacto del responsable del tratamiento. Todo lo demás está redactado. |
| `cookies.md` | Listo para revisar | Solo depende de cómo quede la analítica (ver abajo). |

Lo que **sí** está publicado ya en la app: `/devoluciones` (desistimiento de 14 días
y garantía legal de 3 años) y la página 404 en español.

Los huecos se marcan así: **[PENDIENTE: …]**. Antes de publicar:

1. Alta como autónomo o sociedad (y `PUT /api/admin/ajustes {"ivaDeducible": true}`).
2. Rellenar los huecos con los datos reales del titular.
3. Revisión de un abogado (sobre todo condiciones y privacidad).
4. Crear las pantallas `/aviso-legal`, `/condiciones`, `/privacidad` y `/cookies`
   y enlazarlas en el pie y en el checkout («Al confirmar aceptas las condiciones»).
