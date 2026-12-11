// Logo A "Etiqueta": "Market" en blanco + "chollo" dentro de una etiqueta de
// precio amarilla, con su agujero. Es el elegido en diciembre de 2026.
import { Text, View } from 'react-native';
import Svg, { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { colors, font } from '../theme/tokens';

export function Logo({ tamano = 22, claro = true }: { tamano?: number; claro?: boolean }) {
  const alto = Math.round(tamano * 1.35);
  const punta = Math.round(alto / 2.2);
  const ancho = punta + Math.round(tamano * 0.45);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }} accessibilityRole="header" accessibilityLabel="Marketchollo">
      <Text style={{ fontFamily: font.titulo, fontSize: tamano, color: claro ? colors.blancoFijo : colors.tinta, letterSpacing: -0.6 }}>
        Market
      </Text>
      <View style={{ flexDirection: 'row', marginLeft: tamano * 0.25 }}>
        <Svg width={ancho} height={alto}>
          <Path d={`M${punta} 0 L${ancho} 0 L${ancho} ${alto} L${punta} ${alto} L0 ${alto / 2} Z`} fill={colors.amarillo} />
          <Rect x={ancho - 1} y={0} width={2} height={alto} fill={colors.amarillo} />
          <Circle cx={punta * 0.85} cy={alto / 2} r={tamano * 0.13} fill={claro ? colors.negro : colors.blancoFijo} />
        </Svg>
        <View
          style={{
            backgroundColor: colors.amarillo,
            height: alto,
            justifyContent: 'center',
            paddingRight: tamano * 0.45,
            borderTopRightRadius: 4,
            borderBottomRightRadius: 4,
          }}
        >
          <Text style={{ fontFamily: font.titulo, fontSize: tamano, color: colors.negro, letterSpacing: -0.6, marginTop: -2 }}>
            chollo
          </Text>
        </View>
      </View>
    </View>
  );
}

/** El icono: la etiqueta girada con la M, sobre negro. */
export function IconoMarca({ tamano = 48 }: { tamano?: number }) {
  return (
    <Svg width={tamano} height={tamano} viewBox="0 0 100 100">
      <Rect width={100} height={100} rx={22} fill={colors.negro} />
      <G transform="rotate(-20 50 50)">
        <Path d="M32 29H82Q87 29 87 34V66Q87 71 82 71H32L13 50Z" fill={colors.amarillo} />
        <Circle cx={29} cy={50} r={5.5} fill={colors.negro} />
        <SvgText x={61} y={63} textAnchor="middle" fontWeight="900" fontSize={34} fill={colors.negro}>
          M
        </SvgText>
      </G>
    </Svg>
  );
}
