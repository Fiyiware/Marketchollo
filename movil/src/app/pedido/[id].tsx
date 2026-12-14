// Un pedido: línea de tiempo, paquetes con su seguimiento, lo que se compró,
// dirección, totales y cómo devolver.
//
// Dos formas de llegar:
//  - /pedido/<uuid>: desde "Mis pedidos" o al volver de pagar (con sesión).
//  - /pedido/MC-000123?t=<token>: el enlace de los correos, sin iniciar
//    sesión (token firmado; ver backend/src/pedidos/token-pedido.ts).
import { titulos } from '../../lib/seo';
import { TituloPagina } from '../../ui/titulo-pagina';
import { Link, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Platform, Pressable, Text, View } from 'react-native';
import { capturar } from '../../lib/analytics';
import { api, ApiError, Pedido } from '../../lib/api';
import { euros } from '../../lib/dinero';
import { useSesion } from '../../lib/sesion';
import { colors, font, radius } from '../../theme/tokens';
import { Pantalla } from '../../ui/pantalla';
import { Aviso, Boton, Cargando, Envoltorio, Texto, Titulo } from '../../ui/primitivos';

const ESTADO_PAQUETE: Record<string, string> = {
  en_preparacion: 'En preparación',
  enviado_a_proveedor: 'En preparación',
  confirmado: 'Preparando en el almacén',
  en_transito: 'En camino',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
};

// 'contra_reembolso' solo en pedidos antiguos: el pago al recibir se retiró
// el 14/12/2026, pero esos pedidos se siguen viendo como se hicieron.
const METODO_PAGO: Record<string, string> = {
  tarjeta: 'Tarjeta (pago seguro)',
  contra_reembolso: 'Pago al recibir',
};

const ES_NUMERO = /^MC-\d{6}$/;

const fechaCorta = (f: string) =>
  new Date(f).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', timeZone: 'Europe/Madrid' });

export default function PantallaPedido() {
  const { id, pago, t } = useLocalSearchParams<{ id: string; pago?: string; t?: string }>();
  const { sesion, cargando } = useSesion();
  const [p, setP] = useState<Pedido | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [enlaceMalo, setEnlaceMalo] = useState(false);
  const publico = ES_NUMERO.test(id ?? '');

  useEffect(() => {
    if (!publico) return;
    if (!t) {
      setEnlaceMalo(true);
      return;
    }
    const cargar = () =>
      api.pedidoPublico(id, t).then(setP, (e: Error) => {
        if (e instanceof ApiError && e.status === 404) setEnlaceMalo(true);
        else setError(e.message);
      });
    void cargar();
    // Compra sin cuenta que vuelve de pagar: el aviso de Stripe puede tardar
    if (pago === 'ok') capturar('pedido_pagado', { sin_cuenta: true });
    const i = pago === 'ok' ? setInterval(cargar, 4000) : undefined;
    const fin = i ? setTimeout(() => clearInterval(i), 30_000) : undefined;
    return () => {
      if (i) clearInterval(i);
      if (fin) clearTimeout(fin);
    };
  }, [publico, id, t, pago]);

  useEffect(() => {
    if (publico || !sesion) return;
    const cargar = () => api.pedido(sesion.accessToken, id).then(setP, (e: Error) => setError(e.message));
    void cargar();
    if (pago === 'ok') capturar('pedido_pagado');
    // Si acaba de pagar, el webhook de Stripe puede tardar unos segundos
    const i = pago === 'ok' ? setInterval(cargar, 4000) : undefined;
    const fin = i ? setTimeout(() => clearInterval(i), 30_000) : undefined;
    return () => {
      if (i) clearInterval(i);
      if (fin) clearTimeout(fin);
    };
  }, [publico, sesion, id, pago]);

  return (
    <Pantalla atras>
      <TituloPagina titulo={p ? `Pedido ${p.numero} | Marketchollo` : titulos.pedido} noIndexar sinReferrer />
      <Envoltorio estilo={{ paddingVertical: 24, gap: 20 }}>
        {pago === 'ok' ? (
          <View style={{ backgroundColor: colors.amarillo, borderRadius: radius.md, padding: 20, gap: 6 }}>
            <Titulo nivel={2} estilo={{ color: colors.negro }}>
              ¡Gracias por tu compra!
            </Titulo>
            <Text style={{ fontFamily: font.texto, fontSize: 15, color: colors.negro }}>
              Te hemos mandado un correo con el resumen. Te avisaremos cuando salga cada paquete.
            </Text>
          </View>
        ) : null}
        {/* Solo pedidos antiguos pagados al recibir (el servidor no lo manda en los nuevos) */}
        {p?.pagoAlRecibirCent ? (
          <View style={{ backgroundColor: colors.negro, borderRadius: radius.md, padding: 16, gap: 4 }}>
            <Text style={{ fontFamily: font.tituloBold, fontSize: 19, color: colors.amarillo }}>
              Pagarás {euros(p.pagoAlRecibirCent)} al repartidor
            </Text>
            <Text style={{ fontFamily: font.texto, fontSize: 14, color: '#dddddd' }}>
              {p.paquetes.length > 1
                ? `Llega en ${p.paquetes.length} paquetes: pagas lo de cada uno cuando lo recibas.`
                : 'Cuando recibas tu pedido. Tenlo preparado.'}
            </Text>
          </View>
        ) : null}
        {enlaceMalo ? (
          <View style={{ gap: 12 }}>
            <Titulo nivel={2}>Este enlace no es válido o ha caducado</Titulo>
            <Texto apagado>Entra en tu cuenta para ver tus pedidos.</Texto>
            <Boton onPress={() => router.replace('/cuenta')} estilo={{ alignSelf: 'flex-start' }}>
              Ir a mi cuenta
            </Boton>
          </View>
        ) : null}
        {!publico && !sesion && !cargando ? (
          <Aviso>
            Entra en <Link href="/cuenta">tu cuenta</Link> para ver este pedido.
          </Aviso>
        ) : null}
        {error ? <Aviso tipo="error">{error}</Aviso> : null}
        {!p && !error && !enlaceMalo && (publico || sesion) ? <Cargando /> : null}
        {p ? <DetallePedido p={p} /> : null}
      </Envoltorio>
    </Pantalla>
  );
}

function DetallePedido({ p }: { p: Pedido }) {
  const cancelado = p.estado === 'cancelado';
  return (
    <>
      <View style={{ gap: 4 }}>
        <Titulo>Pedido {p.numero}</Titulo>
        <Texto apagado>
          {new Date(p.fecha).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Madrid' })} ·{' '}
          {p.estadoTexto}
        </Texto>
      </View>

      {cancelado ? <Aviso tipo="error">Este pedido está cancelado.</Aviso> : p.lineaTiempo?.length ? <LineaTiempo pasos={p.lineaTiempo} /> : null}

      {p.paquetes.map((paq) => (
        <View key={paq.numero} style={{ borderWidth: 1, borderColor: colors.linea, borderRadius: radius.md, padding: 16, gap: 10 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <Text style={{ fontFamily: font.tituloBold, fontSize: 17, color: colors.tinta }}>
              {p.paquetes.length > 1 ? `Paquete ${paq.numero} de ${p.paquetes.length}` : 'Tu paquete'}
            </Text>
            <Text style={{ fontFamily: font.semi, color: paq.estado === 'entregado' ? colors.verde : colors.tinta }}>
              {ESTADO_PAQUETE[paq.estado] ?? paq.estado}
            </Text>
          </View>
          {paq.lineas.map((l) => (
            <View key={l.productoId} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
              <Texto estilo={{ flex: 1 }}>
                {l.cantidad} × {l.nombre}
                {l.opcion ? ` (${l.opcion})` : ''}
              </Texto>
              <Texto>{euros(l.totalCent)}</Texto>
            </View>
          ))}
          {p.pagoAlRecibirCent && paq.cobroCent && p.paquetes.length > 1 ? (
            <Texto estilo={{ fontFamily: font.semi }}>Al recibirlo pagas {euros(paq.cobroCent)}</Texto>
          ) : null}
          {paq.seguimiento ? <NumeroSeguimiento valor={paq.seguimiento} /> : null}
          {paq.urlSeguimiento ? (
            <Boton variante="fantasma" onPress={() => Linking.openURL(paq.urlSeguimiento!)} estilo={{ alignSelf: 'flex-start' }}>
              Seguir el envío
            </Boton>
          ) : null}
        </View>
      ))}

      <View style={{ gap: 4 }}>
        <Titulo nivel={3}>Dirección de envío</Titulo>
        <Texto>{p.direccion}</Texto>
      </View>

      <View style={{ backgroundColor: colors.suave, borderRadius: radius.md, padding: 16, gap: 6 }}>
        {(p.envios.length ? p.envios : [{ nombre: 'Envío', envioCent: p.envioCent }]).map((e) => (
          <View key={e.nombre} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Texto>{e.nombre}</Texto>
            <Texto>{e.envioCent ? euros(e.envioCent) : 'Gratis'}</Texto>
          </View>
        ))}
        {p.recargoPagoCent ? (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Texto>Pago al recibir</Texto>
            <Texto>{euros(p.recargoPagoCent)}</Texto>
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ fontFamily: font.titulo, fontSize: 22, color: colors.tinta }}>Total</Text>
          <Text style={{ fontFamily: font.titulo, fontSize: 22, color: colors.tinta }}>{euros(p.totalCent)}</Text>
        </View>
        <Texto apagado estilo={{ fontSize: 13 }}>
          IVA incluido · Forma de pago: {METODO_PAGO[p.metodoPago] ?? p.metodoPago}
        </Texto>
      </View>

      <View style={{ gap: 6 }}>
        <Texto apagado>
          ¿Quieres devolver algo? Mira <Link href="/devoluciones">cómo hacer una devolución</Link>.
        </Texto>
        <Texto apagado>¿Dudas? Escríbenos a hola@marketchollo.com con tu número de pedido ({p.numero}).</Texto>
      </View>
    </>
  );
}

/** Pedido recibido → (Pagado) → En preparación → Enviado → Entregado */
function LineaTiempo({ pasos }: { pasos: NonNullable<Pedido['lineaTiempo']> }) {
  // El paso en curso: el último hecho
  const actual = pasos.reduce((a, paso, i) => (paso.hecho ? i : a), 0);
  return (
    <View accessibilityRole="list" accessibilityLabel="Estado del pedido" style={{ flexDirection: 'row', gap: 4 }}>
      {pasos.map((paso, i) => (
        <View
          key={paso.clave}
          accessibilityLabel={`${paso.texto}: ${paso.hecho ? 'hecho' : 'pendiente'}`}
          style={{ flex: 1, gap: 6 }}
        >
          <View style={{ height: 6, borderRadius: 3, backgroundColor: paso.hecho ? colors.amarillo : colors.linea }} />
          <Text
            style={{
              fontFamily: i === actual ? font.semi : font.texto,
              fontSize: 12,
              color: paso.hecho ? colors.tinta : colors.apagado,
            }}
          >
            {paso.texto}
          </Text>
          {paso.fecha ? <Text style={{ fontFamily: font.texto, fontSize: 11, color: colors.apagado }}>{fechaCorta(paso.fecha)}</Text> : null}
        </View>
      ))}
    </View>
  );
}

/** Número de seguimiento que se puede seleccionar (y copiar con un toque en la web). */
function NumeroSeguimiento({ valor }: { valor: string }) {
  const [copiado, setCopiado] = useState(false);
  const portapapeles = Platform.OS === 'web' && typeof navigator !== 'undefined' ? navigator.clipboard : undefined;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
      <Text selectable style={{ fontFamily: font.texto, fontSize: 15, color: colors.apagado }}>
        Seguimiento: <Text style={{ fontFamily: font.semi, color: colors.tinta }}>{valor}</Text>
      </Text>
      {portapapeles ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Copiar el número de seguimiento"
          onPress={() =>
            portapapeles.writeText(valor).then(
              () => setCopiado(true),
              () => undefined,
            )
          }
          style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, borderWidth: 1, borderColor: colors.linea }}
        >
          <Text style={{ fontFamily: font.medio, fontSize: 13, color: colors.tinta }}>{copiado ? 'Copiado' : 'Copiar'}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
