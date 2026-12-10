import { Text, View } from 'react-native';
import { colors, font } from '../theme/tokens';
import { Envoltorio } from './primitivos';

const COLUMNAS = [
  { titulo: 'Marketchollo', lineas: ['Chollos de proveedores verificados, enviados desde España.'] },
  { titulo: 'Comprar', lineas: ['Envíos a España peninsular', 'Devoluciones en 14 días', 'Pago seguro con tarjeta'] },
  { titulo: 'Ayuda', lineas: ['Seguir mi pedido', 'Preguntas frecuentes', 'hola@marketchollo.es'] },
];

export function Pie() {
  return (
    <View style={{ backgroundColor: colors.tinta, paddingVertical: 32, paddingBottom: 96 }}>
      <Envoltorio estilo={{ flexDirection: 'row', flexWrap: 'wrap', gap: 24 }}>
        {COLUMNAS.map((c) => (
          <View key={c.titulo} style={{ minWidth: 200, flex: 1, gap: 4 }}>
            <Text style={{ color: colors.blanco, fontFamily: font.semi, marginBottom: 4 }}>{c.titulo}</Text>
            {c.lineas.map((l) => (
              <Text key={l} style={{ color: '#cccccc', fontFamily: font.texto, fontSize: 14 }}>
                {l}
              </Text>
            ))}
          </View>
        ))}
      </Envoltorio>
    </View>
  );
}
