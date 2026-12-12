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
              ? `${e.nombre}: con estos productos va gratis desde ${euros(e.envioGratisDesdeCent)} (te faltan ${euros(e.faltaParaEnvioGratisCent)})`
              : `Con estos productos, el envío es gratis desde ${euros(e.envioGratisDesdeCent)} (te faltan ${euros(e.faltaParaEnvioGratisCent)})`}
          </Texto>
          <View style={{ height: 8, backgroundColor: colors.linea, borderRadius: 99, overflow: 'hidden' }}>
            <View
              style={{ height: '100%', width: `${Math.min(100, (e.subtotalCent / e.envioGratisDesdeCent) * 100)}%`, backgroundColor: colors.amarillo }}
            />
          </View>
        </View>
      ))}
      {!sinFaltas && r.envios.length > 0 && r.envios.every((e) => e.envioCent === 0) ? (
        <Texto apagado estilo={{ fontSize: 13 }}>
          Tienes envío gratis.
        </Texto>
      ) : null}
      {r.envios.length > 1 ? (
        <Texto apagado estilo={{ fontSize: 13 }}>
          Tu pedido llega en {r.envios.length} paquetes. Cada paquete paga su envío según su peso.
        </Texto>
      ) : null}
    </View>
  );
}
