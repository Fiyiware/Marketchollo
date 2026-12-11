// Descripción del producto con formato: títulos, párrafos, listas y tablas.
// Llega ya en bloques desde el servidor (sin HTML): aquí solo se pinta texto,
// así que no hay forma de que se cuele código.
import { Text, View } from 'react-native';
import type { BloqueDescripcion } from '../lib/api';
import { colors, font, radius } from '../theme/tokens';
import { Texto } from './primitivos';

export function Descripcion({ bloques }: { bloques: BloqueDescripcion[] }) {
  if (!bloques.length) return null;
  return (
    <View style={{ gap: 10 }}>
      {bloques.map((b, i) => {
        if (b.tipo === 'titulo') {
          return (
            <Text key={i} role="heading" aria-level={3} style={{ fontFamily: font.tituloBold, fontSize: 17, color: colors.tinta, marginTop: i ? 8 : 0 }}>
              {b.texto}
            </Text>
          );
        }
        if (b.tipo === 'parrafo') return <Texto key={i}>{b.texto}</Texto>;
        if (b.tipo === 'lista') {
          return (
            <View key={i} style={{ gap: 4 }} accessibilityRole="list">
              {b.items.map((t, j) => (
                <View key={j} style={{ flexDirection: 'row', gap: 8 }}>
                  <Texto>•</Texto>
                  <Texto estilo={{ flex: 1 }}>{t}</Texto>
                </View>
              ))}
            </View>
          );
        }
        return (
          <View key={i} style={{ borderWidth: 1, borderColor: colors.linea, borderRadius: radius.sm, overflow: 'hidden' }}>
            {b.filas.map((f, j) => (
              <View key={j} style={{ flexDirection: 'row', backgroundColor: j % 2 ? colors.blanco : colors.suave }}>
                {f.map((c, k) => (
                  <Text
                    key={k}
                    style={{
                      flex: 1,
                      padding: 10,
                      fontFamily: k === 0 && f.length > 1 ? font.semi : font.texto,
                      fontSize: 14,
                      color: colors.tinta,
                    }}
                  >
                    {c}
                  </Text>
                ))}
              </View>
            ))}
          </View>
        );
      })}
    </View>
  );
}
