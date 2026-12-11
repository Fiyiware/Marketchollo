// Cabecera negra fija: logo, modo oscuro y buscador en píldora. En
// escritorio, además, cuenta y carrito (con su contador que bota cuando
// llega un producto). En el móvil el carrito y la cuenta están en la barra
// de pestañas.
import { Link, router, useLocalSearchParams } from 'expo-router';
import { ChevronLeft, Moon, Search, ShoppingCart, Sun, User } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Text, TextInput, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCarrito } from '../lib/carrito';
import { useTema } from '../lib/tema';
import { useVuelo } from '../lib/vuelo';
import { ANCHO_ESCRITORIO, ANCHO_MAX, colors, font } from '../theme/tokens';
import { Logo } from './logo';
import { Pulsable } from './movimiento';

export function Cabecera({ atras }: { atras?: boolean }) {
  const { top } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const escritorio = width >= ANCHO_ESCRITORIO;
  const params = useLocalSearchParams<{ q?: string }>();
  const [q, setQ] = useState(params.q ?? '');
  const { modo, alternar } = useTema();

  const buscar = () => {
    const t = q.trim();
    if (t) router.push({ pathname: '/buscar', params: { q: t } });
  };

  const buscador = (
    <View
      style={{
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        maxWidth: 640,
        height: 46,
        borderRadius: 999,
        backgroundColor: colors.blancoFijo,
        paddingLeft: 16,
        paddingRight: 4,
        gap: 8,
      }}
    >
      <Search size={18} color="#67645b" />
      <TextInput
        value={q}
        onChangeText={setQ}
        onSubmitEditing={buscar}
        returnKeyType="search"
        placeholder="Busca auriculares, lámparas, juguetes…"
        placeholderTextColor="#8a8880"
        accessibilityLabel="Buscar productos"
        style={{ flex: 1, height: '100%', fontFamily: font.texto, fontSize: 16, color: colors.negro, outlineStyle: 'none' } as object}
      />
      <Pulsable
        onPress={buscar}
        accessibilityRole="button"
        accessibilityLabel="Buscar"
        escala={0.9}
        estilo={{ backgroundColor: colors.amarillo, borderRadius: 999, height: 38, paddingHorizontal: 16, justifyContent: 'center' }}
      >
        <Text style={{ fontFamily: font.semi, fontSize: 14, color: colors.negro }}>Buscar</Text>
      </Pulsable>
    </View>
  );

  const botonTema = (
    <Pulsable
      onPress={alternar}
      accessibilityRole="switch"
      accessibilityState={{ checked: modo === 'oscuro' }}
      accessibilityLabel="Modo oscuro"
      escala={0.85}
      hitSlop={6}
      estilo={{ width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: '#3a3a36', alignItems: 'center', justifyContent: 'center' }}
    >
      {modo === 'oscuro' ? <Sun size={18} color={colors.amarillo} /> : <Moon size={18} color={colors.blancoFijo} />}
    </Pulsable>
  );

  return (
    <View style={{ backgroundColor: colors.negro, paddingTop: top }}>
      <View
        style={{
          width: '100%',
          maxWidth: ANCHO_MAX,
          alignSelf: 'center',
          paddingHorizontal: 16,
          paddingTop: 10,
          paddingBottom: 12,
          flexDirection: 'row',
          flexWrap: escritorio ? 'nowrap' : 'wrap',
          alignItems: 'center',
          gap: 12,
        }}
      >
        {atras && router.canGoBack() ? (
          <Pulsable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Volver" hitSlop={10} escala={0.85}>
            <ChevronLeft size={26} color={colors.blancoFijo} />
          </Pulsable>
        ) : null}
        <Link href="/" accessibilityLabel="Marketchollo, inicio" style={{ flexGrow: escritorio ? 0 : 1 }}>
          <Logo tamano={22} />
        </Link>
        {escritorio ? (
          <>
            {buscador}
            {botonTema}
            <Link href="/cuenta" asChild>
              <Pulsable accessibilityRole="link" estilo={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 44, paddingHorizontal: 10 }}>
                <User size={20} color={colors.blancoFijo} />
                <Text style={{ color: colors.blancoFijo, fontFamily: font.medio }}>Mi cuenta</Text>
              </Pulsable>
            </Link>
            <CarritoCabecera />
          </>
        ) : (
          <>
            {botonTema}
            <View style={{ flexBasis: '100%', flexDirection: 'row' }}>{buscador}</View>
          </>
        )}
      </View>
    </View>
  );
}

function CarritoCabecera() {
  const { unidades } = useCarrito();
  const { registrarCarrito, rebote } = useVuelo();
  const ref = useRef<View>(null);
  useEffect(() => registrarCarrito(ref), [registrarCarrito]);
  const bote = useAnimatedStyle(() => ({ transform: [{ scale: rebote.value }] }));
  return (
    <Link href="/carrito" asChild>
      <Pulsable
        accessibilityRole="link"
        accessibilityLabel={`Carrito, ${unidades} productos`}
        estilo={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: '#3a3a36' }}
      >
        <View ref={ref} collapsable={false}>
          <ShoppingCart size={20} color={colors.blancoFijo} />
        </View>
        <Text style={{ color: colors.blancoFijo, fontFamily: font.medio }}>Carrito</Text>
        <Animated.View style={[{ backgroundColor: colors.amarillo, borderRadius: 99, minWidth: 24, paddingHorizontal: 6, alignItems: 'center' }, bote]}>
          <Text style={{ fontFamily: font.semi, fontSize: 14, color: colors.negro }}>{unidades}</Text>
        </Animated.View>
      </Pulsable>
    </Link>
  );
}
