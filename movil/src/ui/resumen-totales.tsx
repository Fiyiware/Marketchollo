// Totales del carrito: productos, el envío ("Envío", o "Envío (paquete N)"
// si sale de almacenes distintos) y lo que falta para el envío gratis. Nunca
// el nombre de un proveedor: la etiqueta ya viene así de la API.
import { Text, View } from 'react-native';
import type { ResumenCarrito } from '../lib/api';
import { euros } from '../lib/dinero';
import { colors, font } from '../theme/tokens';
import { BarraEnvioGratis, estadoBarra } from './barra-envio-gratis';
import { Texto } from './primitivos';

/**
 * `sinFaltas`: el carrito ya enseña la barra de envío gratis en cada paquete.
 * Sin él (checkout), la barra va aquí, una por paquete.
 */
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
  const barras = sinFaltas ? [] : r.envios.filter((e) => estadoBarra(e) !== null);
  return (
    <View style={{ gap: 8 }}>
      {fila('Productos', euros(r.subtotalCent))}
      {r.envios.map((e) => fila(e.nombre, e.envioCent ? euros(e.envioCent) : 'Gratis'))}
      {fila('Total', euros(r.totalCent), true)}
      {barras.map((e) => (
        <View key={e.nombre} style={{ marginTop: 6 }}>
          <BarraEnvioGratis
            e={e}
            compacta
            // "Envío (paquete 2)" → "Paquete 2"
            etiqueta={r.envios.length > 1 ? `Paquete ${r.envios.indexOf(e) + 1}` : undefined}
          />
        </View>
      ))}
      {r.envios.length > 1 ? (
        <Texto apagado estilo={{ fontSize: 13 }}>
          Tu pedido llega en {r.envios.length} paquetes. Cada paquete paga su envío según su peso.
        </Texto>
      ) : null}
    </View>
  );
}
