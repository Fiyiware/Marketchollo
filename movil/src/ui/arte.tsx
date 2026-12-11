// La "foto" del producto. Prueba la imagen principal y, si falla en el
// navegador, las alternativas (las siguientes de la galería) antes de rendirse.
// Si no queda ninguna, un placeholder con la marca: fondo suave del color de
// la categoría, la etiqueta amarilla de Marketchollo y el icono de la categoría.
// Las tarjetas de categoría usan placeholder="icono" (el dibujo de siempre).
import { useEffect, useState } from 'react';
import { Image, Text, View, ViewStyle } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { urlImagen } from '../lib/api';
import { colors, font } from '../theme/tokens';
import { ICONO_CATEGORIA } from './iconos';

interface Props {
  imagen: string | null;
  // Las siguientes imágenes del producto, por si la primera no carga
  alternativas?: string[];
  color: string;
  categoriaId?: string;
  descuentoPct?: number;
  nombre: string;
  estilo?: ViewStyle;
  radio?: number;
  // 'marca': placeholder de producto sin foto; 'icono': dibujo de categoría
  placeholder?: 'marca' | 'icono';
  // Avisa cuando no queda ninguna imagen que cargue (la galería la quita)
  onSinImagen?: () => void;
}

export function Arte({ imagen, alternativas, color, categoriaId, descuentoPct, nombre, estilo, radio = 0, placeholder = 'marca', onSinImagen }: Props) {
  const candidatas = [imagen, ...(alternativas ?? [])].filter((u): u is string => !!u);
  const clave = candidatas.join('|');
  // Cuántas han fallado ya: se pinta la siguiente
  const [fallos, setFallos] = useState(0);
  useEffect(() => setFallos(0), [clave]);
  const actual = candidatas[fallos] ?? null;
  useEffect(() => {
    if (!actual && candidatas.length && onSinImagen) onSinImagen();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actual, clave]);

  return (
    <View style={[{ aspectRatio: 1, backgroundColor: actual ? colors.blancoFijo : color, borderRadius: radio, overflow: 'hidden' }, estilo]}>
      {actual ? (
        <Image
          key={actual}
          source={{ uri: urlImagen(actual) }}
          onError={() => setFallos((n) => n + 1)}
          style={{ flex: 1, backgroundColor: colors.blancoFijo }}
          resizeMode="contain"
          accessibilityLabel={nombre}
        />
      ) : placeholder === 'icono' ? (
        <DibujoCategoria categoriaId={categoriaId} nombre={nombre} />
      ) : (
        <SinFoto categoriaId={categoriaId} nombre={nombre} />
      )}
      {descuentoPct ? (
        <View style={{ position: 'absolute', top: 10, left: 10, backgroundColor: colors.rojo, borderRadius: 4, paddingHorizontal: 8, paddingVertical: 3 }}>
          <Text style={{ color: colors.blancoFijo, fontFamily: font.titulo, fontSize: 14 }}>-{descuentoPct}%</Text>
        </View>
      ) : null}
    </View>
  );
}

function DibujoCategoria({ categoriaId, nombre }: { categoriaId?: string; nombre: string }) {
  const Icono = ICONO_CATEGORIA[categoriaId ?? 'otros'] ?? ICONO_CATEGORIA.otros;
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={nombre}>
      <Icono size={64} color={colors.negro} strokeWidth={1.5} opacity={0.75} />
    </View>
  );
}

/**
 * Producto sin foto: la etiqueta de precio de la marca, con el icono de su
 * categoría dentro, sobre el color de la categoría con una trama suave.
 */
function SinFoto({ categoriaId, nombre }: { categoriaId?: string; nombre: string }) {
  const Icono = ICONO_CATEGORIA[categoriaId ?? 'otros'] ?? ICONO_CATEGORIA.otros;
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={nombre}>
      {/* Trama de puntos: que no parezca un hueco vacío */}
      <Svg width="100%" height="100%" style={{ position: 'absolute' }} preserveAspectRatio="xMidYMid slice" viewBox="0 0 100 100">
        {Array.from({ length: 6 }, (_, f) =>
          Array.from({ length: 6 }, (_, c) => <Circle key={`${f}-${c}`} cx={8 + c * 17} cy={8 + f * 17} r={1.1} fill={colors.negro} opacity={0.08} />),
        )}
      </Svg>
      <View style={{ width: '58%', aspectRatio: 1.3, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width="100%" height="100%" viewBox="0 0 130 100" style={{ position: 'absolute' }}>
          <G transform="rotate(-12 65 50)">
            <Path d="M34 18H118Q124 18 124 24V76Q124 82 118 82H34L8 50Z" fill={colors.amarillo} />
            <Circle cx={30} cy={50} r={6} fill={colors.blancoFijo} />
          </G>
        </Svg>
        <View style={{ marginLeft: '16%', transform: [{ rotate: '-12deg' }] }}>
          <Icono size={34} color={colors.negro} strokeWidth={1.75} />
        </View>
      </View>
      <Text style={{ position: 'absolute', bottom: 10, fontFamily: font.titulo, fontSize: 12, color: colors.negro, opacity: 0.55, letterSpacing: -0.2 }}>
        Marketchollo
      </Text>
    </View>
  );
}
