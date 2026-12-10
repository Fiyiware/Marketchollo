import { Text, View } from 'react-native';
import type { ResumenCarrito } from '../lib/api';
import { euros } from '../lib/dinero';
import { colors, font } from '../theme/tokens';
import { Texto } from './primitivos';

export function ResumenTotales({ r }: { r: ResumenCarrito }) {
  const fila = (a: string, b: string, total?: boolean) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingTop: total ? 10 : 0, borderTopWidth: total ? 1 : 0, borderTopColor: colors.linea }}>
      <Text style={{ fontFamily: total ? font.titulo : font.texto, fontSize: total ? 24 : 15, color: colors.tinta }}>{a}</Text>
      <Text style={{ fontFamily: total ? font.titulo : font.texto, fontSize: total ? 24 : 15, color: colors.tinta, fontVariant: ['tabular-nums'] }}>{b}</Text>
    </View>
  );
  return (
    <View style={{ gap: 8 }}>
      {fila('Productos', euros(r.subtotalCent))}
      {fila('Envío', r.envioCent ? euros(r.envioCent) : 'Gratis')}
      {fila('Total', euros(r.totalCent), true)}
      {r.faltaParaEnvioGratisCent > 0 ? (
        <View style={{ gap: 6, marginTop: 6 }}>
          <Texto apagado estilo={{ fontSize: 13 }}>
            Te faltan {euros(r.faltaParaEnvioGratisCent)} para el envío gratis
          </Texto>
          <View style={{ height: 8, backgroundColor: colors.linea, borderRadius: 99, overflow: 'hidden' }}>
            <View style={{ height: '100%', width: `${Math.min(100, (r.subtotalCent / r.envioGratisDesdeCent) * 100)}%`, backgroundColor: colors.amarillo }} />
          </View>
        </View>
      ) : (
        <Texto apagado estilo={{ fontSize: 13 }}>
          Tienes envío gratis.
        </Texto>
      )}
      {r.paquetes > 1 ? (
        <Texto apagado estilo={{ fontSize: 13 }}>
          Llegará en {r.paquetes} paquetes porque sale de almacenes distintos.
        </Texto>
      ) : null}
    </View>
  );
}
