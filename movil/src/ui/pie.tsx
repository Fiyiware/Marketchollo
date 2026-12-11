import { Link } from 'expo-router';
import { Text, View } from 'react-native';
import { useTienda } from '../lib/tienda';
import { colors, font } from '../theme/tokens';
import { Envoltorio } from './primitivos';

export function Pie() {
  const { plazoDevolucionDias, pagos } = useTienda();
  const estiloLinea = { color: '#cccccc', fontFamily: font.texto, fontSize: 14 } as const;
  return (
    <View style={{ backgroundColor: colors.negro, paddingVertical: 32, paddingBottom: 96 }}>
      <Envoltorio estilo={{ flexDirection: 'row', flexWrap: 'wrap', gap: 24 }}>
        <View style={{ minWidth: 200, flex: 1, gap: 4 }}>
          <Text style={{ color: colors.blancoFijo, fontFamily: font.semi, marginBottom: 4 }}>Marketchollo</Text>
          <Text style={estiloLinea}>Chollos seleccionados por Marketchollo, con envío a la península.</Text>
        </View>
        <View style={{ minWidth: 200, flex: 1, gap: 4 }}>
          <Text style={{ color: colors.blancoFijo, fontFamily: font.semi, marginBottom: 4 }}>Comprar</Text>
          <Text style={estiloLinea}>Envíos solo a la península (no Baleares, Canarias, Ceuta ni Melilla)</Text>
          <Link href="/devoluciones" style={estiloLinea}>
            Devoluciones en {plazoDevolucionDias} días
          </Link>
          {pagos.contraReembolso ? <Text style={estiloLinea}>Paga cuando lo recibas</Text> : null}
          {pagos.tarjeta ? <Text style={estiloLinea}>Pago seguro con tarjeta</Text> : null}
        </View>
        <View style={{ minWidth: 200, flex: 1, gap: 4 }}>
          <Text style={{ color: colors.blancoFijo, fontFamily: font.semi, marginBottom: 4 }}>Ayuda</Text>
          <Link href="/cuenta" style={estiloLinea}>
            Seguir mi pedido
          </Link>
          <Text style={estiloLinea}>hola@marketchollo.com</Text>
        </View>
      </Envoltorio>
    </View>
  );
}
