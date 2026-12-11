// Pestañas del móvil: Inicio, Categorías, Carrito y Cuenta, en una barra de
// cristal flotante con una píldora amarilla que se desliza a la activa. En
// la web de escritorio se esconden: el carrito y la cuenta van en la cabecera.
import { Tabs } from 'expo-router';
import { House, LayoutGrid, ShoppingCart, User } from 'lucide-react-native';
import { ComponentProps, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, Text, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCarrito } from '../../lib/carrito';
import { useTema } from '../../lib/tema';
import { useVuelo } from '../../lib/vuelo';
import { ANCHO_ESCRITORIO, colors, font } from '../../theme/tokens';

type PropsBarra = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const PESTANAS: Record<string, { titulo: string; Icono: typeof House }> = {
  index: { titulo: 'Inicio', Icono: House },
  categorias: { titulo: 'Categorías', Icono: LayoutGrid },
  carrito: { titulo: 'Carrito', Icono: ShoppingCart },
  cuenta: { titulo: 'Cuenta', Icono: User },
};

export default function LayoutPestanas() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(p) => <BarraPestanas {...p} />}>
      <Tabs.Screen name="index" options={{ title: 'Inicio' }} />
      <Tabs.Screen name="categorias" options={{ title: 'Categorías' }} />
      <Tabs.Screen name="carrito" options={{ title: 'Carrito' }} />
      <Tabs.Screen name="cuenta" options={{ title: 'Cuenta' }} />
    </Tabs>
  );
}

function BarraPestanas({ state, navigation }: PropsBarra) {
  useTema(); // se repinta al cambiar de modo
  const { width } = useWindowDimensions();
  const { bottom } = useSafeAreaInsets();
  const quieto = useReducedMotion();
  const [ancho, setAncho] = useState(0);
  const x = useSharedValue(0);
  const n = state.routes.length;
  const anchoPestana = ancho / n;

  useEffect(() => {
    if (!anchoPestana) return;
    const destino = state.index * anchoPestana;
    x.value = quieto ? destino : withSpring(destino, { damping: 18, stiffness: 220 });
  }, [state.index, anchoPestana, quieto, x]);

  const pildora = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  if (width >= ANCHO_ESCRITORIO) return null;

  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingBottom: Math.max(bottom, 10), paddingHorizontal: 12 }}>
      <View
        onLayout={(e) => setAncho(e.nativeEvent.layout.width - 12)}
        style={[
          {
            flexDirection: 'row',
            height: 64,
            padding: 6,
            borderRadius: 999,
            backgroundColor: colors.barra,
            borderWidth: 1,
            borderColor: colors.linea,
            shadowColor: '#000',
            shadowOpacity: 0.12,
            shadowRadius: 24,
            shadowOffset: { width: 0, height: 8 },
            elevation: 10,
            maxWidth: 520,
            width: '100%',
            alignSelf: 'center',
          },
          Platform.OS === 'web' ? ({ backdropFilter: 'blur(18px) saturate(1.6)', WebkitBackdropFilter: 'blur(18px) saturate(1.6)' } as object) : null,
        ]}
      >
        {anchoPestana ? (
          <Animated.View
            pointerEvents="none"
            style={[{ position: 'absolute', top: 6, left: 6, bottom: 6, width: anchoPestana, borderRadius: 999, backgroundColor: colors.amarillo }, pildora]}
          />
        ) : null}
        {state.routes.map((ruta, i) => {
          const datos = PESTANAS[ruta.name];
          if (!datos) return null;
          const activa = state.index === i;
          const ir = () => {
            const ev = navigation.emit({ type: 'tabPress', target: ruta.key, canPreventDefault: true });
            if (!activa && !ev.defaultPrevented) navigation.navigate(ruta.name);
          };
          return (
            <Pressable
              key={ruta.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: activa }}
              accessibilityLabel={datos.titulo}
              onPress={ir}
              style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 }}
            >
              {ruta.name === 'carrito' ? (
                <IconoCarrito activa={activa} />
              ) : (
                <datos.Icono size={21} color={activa ? colors.negro : colors.apagado} strokeWidth={activa ? 2.4 : 2} />
              )}
              <Text style={{ fontFamily: font.semi, fontSize: 11, color: activa ? colors.negro : colors.apagado }}>{datos.titulo}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** El carrito de la barra: destino de "vuela al carrito" y contador que bota. */
function IconoCarrito({ activa }: { activa: boolean }) {
  useTema();
  const { unidades } = useCarrito();
  const { registrarCarrito, rebote } = useVuelo();
  const ref = useRef<View>(null);
  useEffect(() => registrarCarrito(ref), [registrarCarrito]);
  const bote = useAnimatedStyle(() => ({ transform: [{ scale: rebote.value }] }));
  return (
    <View ref={ref} collapsable={false}>
      <ShoppingCart size={21} color={activa ? colors.negro : colors.apagado} strokeWidth={activa ? 2.4 : 2} />
      {unidades ? (
        <Animated.View
          style={[
            {
              position: 'absolute',
              top: -7,
              right: -11,
              minWidth: 19,
              height: 19,
              borderRadius: 10,
              paddingHorizontal: 4,
              backgroundColor: activa ? colors.negro : colors.rojo,
              alignItems: 'center',
              justifyContent: 'center',
              borderWidth: 2,
              borderColor: activa ? colors.amarillo : colors.superficie,
            },
            bote,
          ]}
        >
          <Text style={{ fontFamily: font.semi, fontSize: 10, color: activa ? colors.amarillo : colors.blancoFijo }}>{unidades}</Text>
        </Animated.View>
      ) : null}
    </View>
  );
}
