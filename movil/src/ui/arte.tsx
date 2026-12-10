// La "foto" del producto: la imagen del proveedor si la hay; si no, el color
// de su categoría con su icono (como los dibujos del prototipo).
import { useEffect, useState } from 'react';
import { Image, Text, View, ViewStyle } from 'react-native';
import { urlImagen } from '../lib/api';
import { colors, font } from '../theme/tokens';
import { ICONO_CATEGORIA } from './iconos';

interface Props {
  imagen: string | null;
  color: string;
  categoriaId?: string;
  descuentoPct?: number;
  nombre: string;
  estilo?: ViewStyle;
  radio?: number;
}

export function Arte({ imagen, color, categoriaId, descuentoPct, nombre, estilo, radio = 0 }: Props) {
  const Icono = ICONO_CATEGORIA[categoriaId ?? 'otros'] ?? ICONO_CATEGORIA.otros;
  // Si la imagen no carga (proveedor caído, sin cupo), se queda el dibujo
  const [fallo, setFallo] = useState(false);
  useEffect(() => setFallo(false), [imagen]);
  const uri = imagen && !fallo ? urlImagen(imagen) : null;
  return (
    <View style={[{ aspectRatio: 1, backgroundColor: color, borderRadius: radio, overflow: 'hidden' }, estilo]}>
      {uri ? (
        <Image
          source={{ uri }}
          onError={() => setFallo(true)}
          style={{ flex: 1, backgroundColor: colors.blanco }}
          resizeMode="contain"
          accessibilityLabel={nombre}
        />
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={nombre}>
          <Icono size={64} color={colors.tinta} strokeWidth={1.5} opacity={0.75} />
        </View>
      )}
      {descuentoPct ? (
        <View style={{ position: 'absolute', top: 10, left: 10, backgroundColor: colors.rojo, borderRadius: 4, paddingHorizontal: 8, paddingVertical: 3 }}>
          <Text style={{ color: colors.blanco, fontFamily: font.titulo, fontSize: 14 }}>-{descuentoPct}%</Text>
        </View>
      ) : null}
    </View>
  );
}
