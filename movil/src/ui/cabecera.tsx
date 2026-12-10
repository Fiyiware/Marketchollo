// Cabecera negra fija: logo, buscador y (en escritorio) carrito y cuenta.
// En el móvil el carrito y la cuenta están en la barra de pestañas.
import { Link, router, useLocalSearchParams } from 'expo-router';
import { ChevronLeft, Search, ShoppingCart, User } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCarrito } from '../lib/carrito';
import { ANCHO_ESCRITORIO, ANCHO_MAX, colors, font } from '../theme/tokens';
import { Logo } from './logo';

export function Cabecera({ atras }: { atras?: boolean }) {
  const { top } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const escritorio = width >= ANCHO_ESCRITORIO;
  const { unidades } = useCarrito();
  const params = useLocalSearchParams<{ q?: string }>();
  const [q, setQ] = useState(params.q ?? '');

  const buscar = () => {
    const t = q.trim();
    if (t) router.push({ pathname: '/buscar', params: { q: t } });
  };

  const buscador = (
    <View style={{ flex: 1, flexDirection: 'row', maxWidth: 640, height: 44 }}>
      <TextInput
        value={q}
        onChangeText={setQ}
        onSubmitEditing={buscar}
        returnKeyType="search"
        placeholder="Busca auriculares, lámparas, juguetes…"
        placeholderTextColor="#8a8880"
        accessibilityLabel="Buscar productos"
        style={{
          flex: 1,
          backgroundColor: colors.blanco,
          borderTopLeftRadius: 8,
          borderBottomLeftRadius: 8,
          paddingHorizontal: 14,
          fontFamily: font.texto,
          fontSize: 16,
          color: colors.tinta,
        }}
      />
      <Pressable
        onPress={buscar}
        accessibilityRole="button"
        accessibilityLabel="Buscar"
        style={{ backgroundColor: colors.amarillo, borderTopRightRadius: 8, borderBottomRightRadius: 8, paddingHorizontal: 14, justifyContent: 'center' }}
      >
        <Search size={20} color={colors.tinta} />
      </Pressable>
    </View>
  );

  return (
    <View style={{ backgroundColor: colors.tinta, paddingTop: top }}>
      <View
        style={{
          width: '100%',
          maxWidth: ANCHO_MAX,
          alignSelf: 'center',
          paddingHorizontal: 16,
          paddingVertical: 10,
          flexDirection: 'row',
          flexWrap: escritorio ? 'nowrap' : 'wrap',
          alignItems: 'center',
          gap: 12,
        }}
      >
        {atras && router.canGoBack() ? (
          <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Volver" hitSlop={10}>
            <ChevronLeft size={26} color={colors.blanco} />
          </Pressable>
        ) : null}
        <Link href="/" accessibilityLabel="Marketchollo, inicio" style={{ flexGrow: escritorio ? 0 : 1 }}>
          <Logo tamano={22} />
        </Link>
        {escritorio ? (
          <>
            {buscador}
            <Link href="/cuenta" asChild>
              <Pressable accessibilityRole="link" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 44, paddingHorizontal: 10 }}>
                <User size={20} color={colors.blanco} />
                <Text style={{ color: colors.blanco, fontFamily: font.medio }}>Mi cuenta</Text>
              </Pressable>
            </Link>
            <Link href="/carrito" asChild>
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={`Carrito, ${unidades} productos`}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: '#444' }}
              >
                <ShoppingCart size={20} color={colors.blanco} />
                <Text style={{ color: colors.blanco, fontFamily: font.medio }}>Carrito</Text>
                <View style={{ backgroundColor: colors.amarillo, borderRadius: 99, minWidth: 24, paddingHorizontal: 6, alignItems: 'center' }}>
                  <Text style={{ fontFamily: font.semi, fontSize: 14, color: colors.tinta }}>{unidades}</Text>
                </View>
              </Pressable>
            </Link>
          </>
        ) : (
          <View style={{ flexBasis: '100%', flexDirection: 'row' }}>{buscador}</View>
        )}
      </View>
    </View>
  );
}
