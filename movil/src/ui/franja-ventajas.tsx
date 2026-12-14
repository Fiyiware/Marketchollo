// Franja de ventajas de la portada («Llega en 24–72 h», «Devolución en 14 días»...)
// que se desplaza sola, despacio y en bucle, como un cartel: así se leen
// todas sin tener que deslizar.
//
// Cómo funciona: los textos van repetidos tres veces seguidas dentro de un
// ScrollView horizontal. En cada fotograma (Reanimated, en el hilo de la
// interfaz) se avanza el scroll un poco; al pasar del final de la segunda
// copia se salta atrás exactamente una copia, que es idéntica: el salto no se
// ve. Al ser un scroll de verdad, se puede seguir deslizando con el dedo (o la
// rueda): mientras se toca, se pasa el ratón por encima o se acaba de mover a
// mano, se para, y luego sigue desde donde se dejó.
//
// - Reducir movimiento (sistema o prefers-reduced-motion): una sola copia,
//   quieta, que se desliza a mano como antes.
// - Si caben todas a la vez (escritorio ancho), tampoco se mueve.
// - Fuera de la pestaña de inicio no corre el bucle.
// - La altura es la misma que antes (sin saltos de maquetación) y las copias
//   están ocultas para los lectores de pantalla.
import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import Animated, { scrollTo, useAnimatedRef, useAnimatedScrollHandler, useFrameCallback, useReducedMotion, useSharedValue } from 'react-native-reanimated';
import { ANCHO_MAX, colors, font } from '../theme/tokens';

// Velocidad del cartel (px por segundo): lento, para poder leerlo
export const VELOCIDAD = 28;
// Pausa tras tocar o mover a mano (ms) y tras quitar el ratón
const PAUSA_TOQUE = 2500;
const PAUSA_RATON = 600;
const HUECO = 8;
const MARGEN = 16;

/**
 * Siguiente posición del cartel: avanza `dt` ms y la deja dentro de la
 * segunda copia [ancho, 2·ancho), donde siempre hay contenido a los dos lados.
 */
export function avanzar(pos: number, dt: number, ancho: number, velocidad = VELOCIDAD): number {
  'worklet';
  if (ancho <= 0) return pos;
  // Un fotograma muy largo (pestaña en segundo plano) no da un tirón
  const x = pos + (velocidad * Math.min(Math.max(dt, 0), 64)) / 1000;
  return ancho + ((((x - ancho) % ancho) + ancho) % ancho);
}

export function FranjaVentajas({ ventajas }: { ventajas: string[] }) {
  const quieto = useReducedMotion();
  const enfocada = useIsFocused();
  const ref = useAnimatedRef<Animated.ScrollView>();
  // Ancho de una copia (con su hueco final) y de la parte visible
  const [ancho, setAncho] = useState(0);
  const [visible, setVisible] = useState(0);
  const anchoSV = useSharedValue(0);
  const pos = useSharedValue(0);
  const tocando = useSharedValue(false);
  const espera = useSharedValue(0);

  // Solo se mueve si no caben todas a la vez
  const mueve = !quieto && ancho > 0 && visible > 0 && ancho - HUECO > visible - 2 * MARGEN;
  const copias = quieto ? 1 : 3;

  useEffect(() => {
    const antes = anchoSV.value;
    anchoSV.value = mueve ? ancho : 0;
    if (!mueve) return;
    // Primera vez: a la segunda copia (se ve exactamente lo mismo que en la
    // primera). Si cambia el ancho (al cargar la fuente, al girar la
    // pantalla), se mantiene el punto relativo para que no dé un salto.
    // El bucle lleva ahí el scroll en el siguiente fotograma.
    pos.value = antes > 0 ? ancho + ((pos.value - antes) / antes) * ancho : ancho;
  }, [mueve, ancho, anchoSV, pos]);

  const bucle = useFrameCallback((f) => {
    'worklet';
    const w = anchoSV.value;
    if (!w || tocando.value) return;
    const dt = f.timeSincePreviousFrame ?? 16;
    if (espera.value > 0) {
      espera.value -= dt;
      return;
    }
    pos.value = avanzar(pos.value, dt, w);
    scrollTo(ref, pos.value, 0, false);
  }, false);

  useEffect(() => {
    bucle.setActive(mueve && enfocada);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mueve, enfocada]);

  // Si el scroll no está donde lo dejamos, lo ha movido la persona: se sigue
  // desde ahí tras una pausa (también la inercia del dedo y la rueda)
  const alDesplazar = useAnimatedScrollHandler({
    onScroll: (e) => {
      if (!anchoSV.value) return;
      if (Math.abs(e.contentOffset.x - pos.value) > 2) {
        pos.value = e.contentOffset.x;
        espera.value = Math.max(espera.value, PAUSA_TOQUE);
      }
    },
  });

  const parar = () => {
    tocando.value = true;
  };
  const seguir = (pausa: number) => () => {
    tocando.value = false;
    espera.value = Math.max(espera.value, pausa);
  };

  return (
    <Animated.ScrollView
      ref={ref}
      horizontal
      showsHorizontalScrollIndicator={false}
      onScroll={alDesplazar}
      scrollEventThrottle={16}
      onLayout={(e) => setVisible(e.nativeEvent.layout.width)}
      onTouchStart={parar}
      onTouchEnd={seguir(PAUSA_TOQUE)}
      onTouchCancel={seguir(PAUSA_TOQUE)}
      // Ratón por encima (web): se para para leer o pulsar
      {...(Platform.OS === 'web'
        ? {
            onPointerEnter: (e: { nativeEvent: { pointerType?: string } }) => e.nativeEvent.pointerType === 'mouse' && parar(),
            onPointerLeave: (e: { nativeEvent: { pointerType?: string } }) => e.nativeEvent.pointerType === 'mouse' && seguir(PAUSA_RATON)(),
          }
        : {})}
      contentContainerStyle={{ paddingHorizontal: MARGEN, paddingVertical: 14 }}
      style={{ width: '100%', maxWidth: ANCHO_MAX, alignSelf: 'center' }}
      accessibilityRole="list"
    >
      {Array.from({ length: copias }, (_, i) => (
        <View
          key={i}
          onLayout={i === 0 ? (e) => setAncho(e.nativeEvent.layout.width) : undefined}
          // Las repeticiones solo están para el bucle
          accessibilityElementsHidden={i > 0}
          importantForAccessibility={i > 0 ? 'no-hide-descendants' : 'auto'}
          aria-hidden={i > 0 || undefined}
          // Sin la 2.ª y 3.ª copia si no se mueve (no hacen falta para deslizar)
          style={{ flexDirection: 'row', gap: HUECO, paddingRight: HUECO, display: i > 0 && !mueve ? 'none' : 'flex' }}
        >
          {ventajas.map((t) => (
            <View key={t} role={i === 0 ? 'listitem' : undefined} style={{ height: 36, paddingHorizontal: 14, borderRadius: 999, backgroundColor: colors.superficie, borderWidth: 1, borderColor: colors.linea, justifyContent: 'center' }}>
              <Text style={{ fontFamily: font.medio, fontSize: 13, color: colors.tinta }}>{t}</Text>
            </View>
          ))}
        </View>
      ))}
    </Animated.ScrollView>
  );
}
