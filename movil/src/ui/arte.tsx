// La "foto" del producto. Prueba la imagen principal y, si falla en el
// navegador, las alternativas (las siguientes de la galería) antes de rendirse.
// Si no queda ninguna, un placeholder con la marca: fondo suave del color de
// la categoría, la etiqueta amarilla de Marketchollo y el icono de la categoría.
// Las tarjetas de categoría usan placeholder="icono" (el dibujo de siempre).
import { RefObject, useEffect, useRef, useState } from 'react';
import { Image, Platform, Text, View, ViewStyle } from 'react-native';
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
  // Se pide ya, sin carga diferida (la foto grande de la ficha)
  prioritaria?: boolean;
}

export function Arte({ imagen, alternativas, color, categoriaId, descuentoPct, nombre, estilo, radio = 0, placeholder = 'marca', onSinImagen, prioritaria }: Props) {
  const candidatas = [imagen, ...(alternativas ?? [])].filter((u): u is string => !!u);
  const clave = candidatas.join('|');
  // Cuántas han fallado ya: se pinta la siguiente
  const [fallos, setFallos] = useState(0);
  useEffect(() => setFallos(0), [clave]);
  const actual = candidatas[fallos] ?? null;
  const caja = useRef<View>(null);
  const cerca = useCerca(caja, prioritaria);
  useEffect(() => {
    if (!actual && candidatas.length && onSinImagen) onSinImagen();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actual, clave]);

  return (
    <View ref={caja} style={[{ aspectRatio: 1, backgroundColor: actual ? colors.blancoFijo : color, borderRadius: radio, overflow: 'hidden' }, estilo]}>
      {actual ? (
        !cerca ? null : <Image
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

/**
 * Carga diferida en la web (como loading="lazy"): la foto se pide cuando su
 * caja está a menos de ~400 px de verse, también en los carruseles. En el
 * móvil nativo devuelve true siempre.
 */
function useCerca(ref: RefObject<View | null>, ya = false): boolean {
  const web = !ya && Platform.OS === 'web' && typeof IntersectionObserver !== 'undefined';
  const [cerca, setCerca] = useState(!web);
  useEffect(() => {
    if (!web || cerca) return;
    const el = ref.current as unknown as Element | null;
    if (!el) return setCerca(true);
    // La caja con scroll más cercana (el carrusel o la pantalla): el margen
    // se cuenta respecto a ella, que es la que recorta
    let root: Element | null = el.parentElement;
    while (root && !/(auto|scroll)/.test(getComputedStyle(root).overflowX + getComputedStyle(root).overflowY)) root = root.parentElement;
    const io = new IntersectionObserver(
      (es) => {
        if (es.some((e) => e.isIntersecting)) {
          setCerca(true);
          io.disconnect();
        }
      },
      { root, rootMargin: '400px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [web, cerca, ref]);
  return cerca;
}
