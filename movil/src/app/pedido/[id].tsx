// Un pedido: estado, paquetes con su seguimiento, y lo que se compró.
import { Link, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { capturar } from '../../lib/analytics';
import { api, Pedido } from '../../lib/api';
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

export default function PantallaPedido() {
  const { id, pago } = useLocalSearchParams<{ id: string; pago?: string }>();
  const { sesion, cargando } = useSesion();
  const [p, setP] = useState<Pedido | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!sesion) return;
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
  }, [sesion, id, pago]);

  return (
    <Pantalla atras>
      <Envoltorio estilo={{ paddingVertical: 24, gap: 20 }}>
        {pago === 'ok' || pago === 'recibir' ? (
          <View style={{ backgroundColor: colors.amarillo, borderRadius: radius.md, padding: 20, gap: 6 }}>
            <Titulo nivel={2}>¡Gracias por tu compra!</Titulo>
            <Texto>Te hemos mandado un correo con el resumen. Te avisaremos cuando salga cada paquete.</Texto>
          </View>
        ) : null}
        {p?.pagoAlRecibirCent ? (
          <View style={{ backgroundColor: colors.tinta, borderRadius: radius.md, padding: 16, gap: 4 }}>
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
        {!sesion && !cargando ? (
          <Aviso>
            Entra en <Link href="/cuenta">tu cuenta</Link> para ver este pedido.
          </Aviso>
        ) : null}
        {error ? <Aviso tipo="error">{error}</Aviso> : null}
        {sesion && !p && !error ? <Cargando /> : null}
        {p ? (
          <>
            <View style={{ gap: 4 }}>
              <Titulo>Pedido {p.numero}</Titulo>
              <Texto apagado>
                {new Date(p.fecha).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })} · {p.estadoTexto}
              </Texto>
              <Texto apagado>Envío a {p.direccion}</Texto>
            </View>
            {p.paquetes.map((paq) => (
              <View key={paq.numero} style={{ borderWidth: 1, borderColor: colors.linea, borderRadius: radius.md, padding: 16, gap: 10 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                  <Text style={{ fontFamily: font.tituloBold, fontSize: 17, color: colors.tinta }}>
                    {p.paquetes.length > 1 ? `Paquete ${paq.numero}` : 'Tu paquete'}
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
                {paq.seguimiento ? <Texto apagado>Seguimiento: {paq.seguimiento}</Texto> : null}
                {paq.urlSeguimiento ? (
                  <Boton variante="fantasma" onPress={() => Linking.openURL(paq.urlSeguimiento!)} estilo={{ alignSelf: 'flex-start' }}>
                    Seguir el envío
                  </Boton>
                ) : null}
              </View>
            ))}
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
                <Text style={{ fontFamily: font.titulo, fontSize: 22 }}>Total</Text>
                <Text style={{ fontFamily: font.titulo, fontSize: 22 }}>{euros(p.totalCent)}</Text>
              </View>
            </View>
          </>
        ) : null}
      </Envoltorio>
    </Pantalla>
  );
}
