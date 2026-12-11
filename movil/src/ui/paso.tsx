// Selector de cantidad: − 1 +
import { Minus, Plus } from 'lucide-react-native';
import { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { colors, font, radius } from '../theme/tokens';

export function Paso({ valor, cambiar, min = 1, max = 10 }: { valor: number; cambiar: (n: number) => void; min?: number; max?: number }) {
  const boton = (icono: ReactNode, n: number, etiqueta: string, desactivado: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      disabled={desactivado}
      onPress={() => cambiar(n)}
      style={{ width: 40, height: 40, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.linea, backgroundColor: colors.suave, alignItems: 'center', justifyContent: 'center', opacity: desactivado ? 0.4 : 1 }}
    >
      {icono}
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      {boton(<Minus size={18} color={colors.tinta} />, valor - 1, 'Quitar uno', valor <= min)}
      <Text style={{ minWidth: 28, textAlign: 'center', fontFamily: font.semi, color: colors.tinta, fontVariant: ['tabular-nums'] }}>{valor}</Text>
      {boton(<Plus size={18} color={colors.tinta} />, valor + 1, 'Añadir uno', valor >= max)}
    </View>
  );
}
