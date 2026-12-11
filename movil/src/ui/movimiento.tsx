// Piezas de movimiento comunes (Reanimated, en el hilo de la interfaz):
// - Pulsable: se hunde un poco al tocarlo y vuelve con un muelle.
// - Esqueleto: hueco gris con un brillo que lo recorre mientras carga.
// Todo respeta "reducir movimiento" del sistema (prefers-reduced-motion en
// la web): sin muelles ni brillos, solo el estado final.
import { ReactNode, useEffect } from 'react';
import { DimensionValue, Pressable, PressableProps, StyleProp, View, ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { colors, esOscuro } from '../theme/tokens';

export const MUELLE = { damping: 15, stiffness: 260, mass: 0.6 };

const PressableAnimado = Animated.createAnimatedComponent(Pressable);

type PropsPulsable = Omit<PressableProps, 'style' | 'children'> & {
  children: ReactNode;
  estilo?: StyleProp<ViewStyle>;
  // Cuánto se hunde (0.97 tarjetas, 0.9 botones pequeños)
  escala?: number;
};

/** Botón o tarjeta que se hunde al pulsarlo (muelle). */
export function Pulsable({ children, estilo, escala = 0.97, onPressIn, onPressOut, ...resto }: PropsPulsable) {
  const quieto = useReducedMotion();
  const s = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <PressableAnimado
      {...resto}
      onPressIn={(e) => {
        if (!quieto) s.value = withSpring(escala, MUELLE);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        if (!quieto) s.value = withSpring(1, MUELLE);
        onPressOut?.(e);
      }}
      style={[estilo, anim]}
    >
      {children}
    </PressableAnimado>
  );
}

/** Hueco de carga con brillo (shimmer). */
export function Esqueleto({ ancho = '100%', alto, radio = 12, estilo }: { ancho?: DimensionValue; alto: DimensionValue; radio?: number; estilo?: StyleProp<ViewStyle> }) {
  const quieto = useReducedMotion();
  const x = useSharedValue(-1);
  const w = useSharedValue(0);
  useEffect(() => {
    if (quieto) return;
    x.value = withRepeat(withTiming(1, { duration: 1300, easing: Easing.inOut(Easing.quad) }), -1, false);
  }, [quieto, x]);
  const brillo = useAnimatedStyle(() => ({ transform: [{ translateX: x.value * w.value }] }));
  return (
    <View
      onLayout={(e) => (w.value = e.nativeEvent.layout.width)}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[{ width: ancho, height: alto, borderRadius: radio, backgroundColor: colors.esqueleto, overflow: 'hidden' }, estilo]}
    >
      {quieto ? null : (
        <Animated.View style={[{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }, brillo]} pointerEvents="none">
          <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 10">
            <Defs>
              <LinearGradient id="brillo" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor={colors.blancoFijo} stopOpacity={0} />
                <Stop offset="0.5" stopColor={colors.blancoFijo} stopOpacity={esOscuro() ? 0.06 : 0.55} />
                <Stop offset="1" stopColor={colors.blancoFijo} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100" height="10" fill="url(#brillo)" />
          </Svg>
        </Animated.View>
      )}
    </View>
  );
}

/** Esqueleto de una tarjeta de producto. */
export function TarjetaEsqueleto({ ancho }: { ancho?: number }) {
  return (
    <View style={{ width: ancho, backgroundColor: colors.superficie, borderRadius: 24, padding: 8, gap: 8 }}>
      <Esqueleto alto={ancho ? ancho - 16 : 160} radio={18} />
      <Esqueleto alto={14} ancho="85%" radio={7} estilo={{ marginHorizontal: 4 }} />
      <Esqueleto alto={14} ancho="55%" radio={7} estilo={{ marginHorizontal: 4 }} />
      <Esqueleto alto={22} ancho="40%" radio={8} estilo={{ margin: 4 }} />
    </View>
  );
}
