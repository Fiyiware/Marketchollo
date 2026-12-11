// Galería de la ficha: imágenes deslizables (una por pantalla) con
// miniaturas debajo. Con una sola imagen, o ninguna, es el Arte de siempre.
// Las imágenes que no cargan se quitan de la galería (y de las miniaturas):
// nunca se ve un hueco roto.
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Image, LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, Platform, Pressable, View } from 'react-native';
import { urlImagen } from '../lib/api';
import { colors, radius } from '../theme/tokens';
import { Arte } from './arte';

interface Props {
  imagenes: string[];
  color: string;
  categoriaId: string;
  descuentoPct?: number;
  nombre: string;
  // La primera foto se pide ya, sin esperar a que esté cerca (es la imagen grande de la ficha: LCP)
  prioritaria?: boolean;
}

export function Galeria({ imagenes: todas, color, categoriaId, descuentoPct, nombre, prioritaria }: Props) {
  const [ancho, setAncho] = useState(0);
  const [actual, setActual] = useState(0);
  const [rotas, setRotas] = useState<Set<string>>(new Set());
  const lista = useRef<FlatList<string>>(null);
  const imagenes = useMemo(() => todas.filter((u) => !rotas.has(u)), [todas, rotas]);
  const quitar = useCallback((u: string) => setRotas((r) => (r.has(u) ? r : new Set(r).add(u))), []);

  // Al cambiar de variante, vuelta a la primera
  useEffect(() => {
    setActual(0);
    setRotas(new Set());
    lista.current?.scrollToOffset({ offset: 0, animated: false });
  }, [todas.join('|')]);

  // Si se quita una, que la posición no se salga de la lista
  useEffect(() => {
    if (actual > imagenes.length - 1) setActual(Math.max(0, imagenes.length - 1));
  }, [imagenes.length, actual]);

  if (imagenes.length <= 1) {
    return <Arte prioritaria={prioritaria} imagen={imagenes[0] ?? null} color={color} categoriaId={categoriaId} descuentoPct={descuentoPct} nombre={nombre} radio={radius.xl} />;
  }

  const ir = (i: number) => {
    const n = Math.max(0, Math.min(imagenes.length - 1, i));
    setActual(n);
    lista.current?.scrollToOffset({ offset: n * ancho, animated: true });
  };
  const alDeslizar = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (ancho) setActual(Math.round(e.nativeEvent.contentOffset.x / ancho));
  };

  return (
    <View style={{ gap: 10 }}>
      <View
        onLayout={(e: LayoutChangeEvent) => setAncho(e.nativeEvent.layout.width)}
        style={{ aspectRatio: 1, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: colors.blancoFijo }}
      >
        {ancho ? (
          <FlatList
            ref={lista}
            data={imagenes}
            keyExtractor={(u, i) => `${i}-${u}`}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={alDeslizar}
            onScroll={Platform.OS === 'web' ? alDeslizar : undefined}
            scrollEventThrottle={100}
            getItemLayout={(_, i) => ({ length: ancho, offset: ancho * i, index: i })}
            renderItem={({ item, index }) => (
              <View style={{ width: ancho, height: ancho }}>
                <Arte prioritaria={prioritaria && index === 0} imagen={item} onSinImagen={() => quitar(item)} color={color} categoriaId={categoriaId} nombre={`${nombre}, imagen ${index + 1} de ${imagenes.length}`} descuentoPct={index === 0 ? descuentoPct : undefined} estilo={{ width: ancho }} />
              </View>
            )}
          />
        ) : null}
        {Platform.OS === 'web' ? (
          <>
            <Flecha lado="izq" visible={actual > 0} onPress={() => ir(actual - 1)} />
            <Flecha lado="der" visible={actual < imagenes.length - 1} onPress={() => ir(actual + 1)} />
          </>
        ) : null}
        <View style={{ position: 'absolute', bottom: 10, alignSelf: 'center', flexDirection: 'row', gap: 6 }} pointerEvents="none">
          {imagenes.map((_, i) => (
            <View key={i} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: i === actual ? colors.negro : '#c9c7bf' }} />
          ))}
        </View>
      </View>
      <FlatList
        data={imagenes}
        horizontal
        keyExtractor={(u, i) => `m-${i}-${u}`}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8 }}
        renderItem={({ item, index }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Ver imagen ${index + 1}`}
            accessibilityState={{ selected: index === actual }}
            onPress={() => ir(index)}
            style={{
              width: 64,
              height: 64,
              borderRadius: radius.sm,
              overflow: 'hidden',
              borderWidth: index === actual ? 2 : 1,
              borderColor: index === actual ? colors.tinta : colors.linea,
              backgroundColor: colors.blancoFijo,
            }}
          >
            <Image source={{ uri: urlImagen(miniatura(item)) }} onError={() => quitar(item)} style={{ flex: 1 }} resizeMode="contain" />
          </Pressable>
        )}
      />
    </View>
  );
}

function Flecha({ lado, visible, onPress }: { lado: 'izq' | 'der'; visible: boolean; onPress: () => void }) {
  if (!visible) return null;
  const Icono = lado === 'izq' ? ChevronLeft : ChevronRight;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={lado === 'izq' ? 'Imagen anterior' : 'Imagen siguiente'}
      onPress={onPress}
      style={{
        position: 'absolute',
        top: '50%',
        marginTop: -22,
        [lado === 'izq' ? 'left' : 'right']: 10,
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: 'rgba(255,255,255,0.92)',
        borderWidth: 1,
        borderColor: colors.linea,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icono size={22} color={colors.negro} />
    </Pressable>
  );
}

/** Las miniaturas de abajo piden la versión pequeña (600 px), no la grande. */
function miniatura(u: string): string {
  return u.startsWith('/api/img/') && !u.includes('?') ? `${u}?v=m` : u;
}
