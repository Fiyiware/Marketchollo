// Carrusel horizontal "con física": las tarjetas se inclinan un poco según la
// velocidad del deslizamiento y vuelven a su sitio con un muelle al soltar;
// se detiene encajando en una tarjeta. Sin inclinación con "reducir movimiento".
import { Link, type Href } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { Text, View } from 'react-native';
import type { ReactNode } from 'react';
import Animated, { useAnimatedScrollHandler, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import type { Producto } from '../lib/api';
import { colors, font } from '../theme/tokens';
import { TarjetaEsqueleto } from './movimiento';
import { Titulo } from './primitivos';
import { TarjetaProducto } from './tarjeta-producto';

const ANCHO = 172;
const HUECO = 12;

export function Carrusel({
  titulo,
  productos,
  verTodo,
  sub,
  etiqueta,
  children,
  reinicio,
}: {
  titulo: string;
  productos: Producto[] | null;
  verTodo?: Href;
  sub?: string;
  // Pastilla negra encima del título ("🎄 Temporada")
  etiqueta?: string;
  // Entre la cabecera y las tarjetas (p. ej. chips de sección)
  children?: ReactNode;
  // Al cambiar, la fila vuelve al principio (otra sección elegida)
  reinicio?: string;
}) {
  const quieto = useReducedMotion();
  const ultimo = useSharedValue(0);
  const sesgo = useSharedValue(0);

  const alDeslizar = useAnimatedScrollHandler({
    onScroll: (e) => {
      const dx = e.contentOffset.x - ultimo.value;
      ultimo.value = e.contentOffset.x;
      if (!quieto) sesgo.value = Math.max(-7, Math.min(7, -dx * 0.35));
    },
    onEndDrag: () => {
      sesgo.value = withSpring(0, { damping: 9, stiffness: 180 });
    },
    onMomentumEnd: () => {
      sesgo.value = withSpring(0, { damping: 9, stiffness: 180 });
    },
  });

  const inclinada = useAnimatedStyle(() => ({ transform: [{ skewX: `${sesgo.value}deg` }] }));

  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingHorizontal: 16, gap: 12 }}>
        <View style={{ flexShrink: 1 }}>
          {etiqueta ? (
            <View style={{ alignSelf: 'flex-start', backgroundColor: colors.negro, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, marginBottom: 6 }}>
              <Text style={{ fontFamily: font.semi, fontSize: 12, color: colors.amarillo }}>{etiqueta}</Text>
            </View>
          ) : null}
          <Titulo nivel={2} estilo={{ fontSize: 22 }}>
            {titulo}
          </Titulo>
          {sub ? <Text style={{ fontFamily: font.texto, fontSize: 13, color: colors.apagado, marginTop: 2 }}>{sub}</Text> : null}
        </View>
        {verTodo ? (
          <Link href={verTodo} style={{ paddingVertical: 4, flexShrink: 0 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={{ fontFamily: font.semi, fontSize: 14, color: colors.tinta }}>Ver todo</Text>
              <ChevronRight size={16} color={colors.tinta} />
            </View>
          </Link>
        ) : null}
      </View>
      {children}
      <Animated.ScrollView
        key={reinicio}
        horizontal
        showsHorizontalScrollIndicator={false}
        onScroll={alDeslizar}
        scrollEventThrottle={16}
        snapToInterval={ANCHO + HUECO}
        decelerationRate="fast"
        contentContainerStyle={{ gap: HUECO, paddingHorizontal: 16, paddingBottom: 14, paddingTop: 2 }}
      >
        {productos
          ? productos.map((p) => (
              <Animated.View key={p.id} style={inclinada}>
                <TarjetaProducto p={p} ancho={ANCHO} />
              </Animated.View>
            ))
          : Array.from({ length: 4 }, (_, i) => <TarjetaEsqueleto key={i} ancho={ANCHO} />)}
      </Animated.ScrollView>
    </View>
  );
}
