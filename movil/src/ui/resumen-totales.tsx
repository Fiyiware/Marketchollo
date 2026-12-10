// Totales del carrito: productos, el envío ("Envío", o "Envío (paquete N)"
// si sale de almacenes distintos) y lo que falta para el envío gratis. Nunca
// el nombre de un proveedor: la etiqueta ya viene así de la API.
import { Text, View } from 'react-native';
import type { ResumenCarrito } from '../lib/api';
import { euros } from '../lib/dinero';
import { colors, font } from '../theme/tokens';
import { Texto } from './primitivos';

/** `sinFaltas`: el carrito ya enseña lo que falta para el envío gratis en cada paquete. */
export function ResumenTotales({ r, sinFaltas }: { r: ResumenCarrito; sinFaltas?: boolean }) {
  const fila = (a: string, b: string, total?: boolean) => (
    <View
      key={a}
      style={{ flexDirection: 'row', justifyContent: 'space-between', paddingTop: total ? 10 : 0, borderTopWidth: total ? 1 : 0, borderTopColor: colors.linea }}
    >
      <Text style={{ fontFamily: total ? font.titulo : font.texto, fontSize: total ? 24 : 15, color: colors.tinta }}>{a}</Text>
      <Text style={{ fontFamily: total ? font.titulo : font.texto, fontSize: total ? 24 : 15, color: colors.tinta, fontVariant: ['tabular-nums'] }}>{b}</Text>
    </View>
  );
  const pendientes = sinFaltas ? [] : r.envios.filter((e) => e.faltaParaEnvioGratisCent > 0);
  return (
    <View style={{ gap: 8 }}>
      {fila('Productos', euros(r.subtotalCent))}
      {r.envios.map((e) => fila(e.nombre, e.envioCent ? euros(e.envioCent) : 'Gratis'))}
      {r.recargoPagoCent ? fila('Pago al recibir', euros(r.recargoPagoCent)) : null}
      {fila('Total', euros(r.totalCent), true)}
      {pendientes.map((e) => (
        <View key={e.nombre} style={{ gap: 6, marginTop: 6 }}>
          <Texto apagado estilo={{ fontSize: 13 }}>
            {r.envios.length > 1
              ? `${e.nombre}: te faltan ${euros(e.faltaParaEnvioGratisCent)} para que sea gratis`
              : `Te faltan ${euros(e.faltaParaEnvioGratisCent)} para el envío gratis`}
          </Texto>
          <View style={{ height: 8, backgroundColor: colors.linea, borderRadius: 99, overflow: 'hidden' }}>
            <View
              style={{ height: '100%', width: `${Math.min(100, (e.subtotalCent / e.envioGratisDesdeCent) * 100)}%`, backgroundColor: colors.amarillo }}
            />
          </View>
        </View>
      ))}
      {!sinFaltas && r.envios.length && !pendientes.length ? (
        <Texto apagado estilo={{ fontSize: 13 }}>
          Tienes envío gratis.
        </Texto>
      ) : null}
      {r.envios.length > 1 ? (
        <Texto apagado estilo={{ fontSize: 13 }}>
          Cada almacén cobra su envío y tiene su propio mínimo para el envío gratis.
        </Texto>
      ) : null}
      {r.paquetes > 1 ? (
        <Texto apagado estilo={{ fontSize: 13 }}>
          Llegará en {r.paquetes} paquetes porque sale de almacenes distintos.
        </Texto>
      ) : null}
    </View>
  );
}
