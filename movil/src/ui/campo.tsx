import { Text, TextInput, TextInputProps, View } from 'react-native';
import { colors, font, radius } from '../theme/tokens';

export function Campo({ etiqueta, error, ...props }: TextInputProps & { etiqueta: string; error?: string | null }) {
  return (
    <View style={{ gap: 4, flexGrow: 1, minWidth: 140 }}>
      <Text style={{ fontFamily: font.medio, fontSize: 14, color: colors.tinta }}>{etiqueta}</Text>
      <TextInput
        accessibilityLabel={etiqueta}
        placeholderTextColor="#8a8880"
        {...props}
        style={{
          height: 48,
          borderWidth: 1,
          borderColor: error ? colors.rojo : colors.linea,
          borderRadius: radius.sm,
          paddingHorizontal: 12,
          fontFamily: font.texto,
          fontSize: 16,
          color: colors.tinta,
          backgroundColor: colors.blanco,
        }}
      />
      {error ? <Text style={{ color: colors.rojo, fontSize: 13 }}>{error}</Text> : null}
    </View>
  );
}
