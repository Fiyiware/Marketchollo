// Capa de animaciones por encima de toda la app:
// - "Vuela al carrito": la foto del producto sale de donde se pulsó y cae en
//   arco sobre el icono del carrito; el contador da un bote y sale el aviso
//   "Añadido al carrito · Ver carrito".
// - Transición compartida tarjeta → ficha: la foto de la tarjeta crece hasta
//   el sitio de la foto grande de la ficha.
// Con "reducir movimiento" no vuela nada: solo sale el aviso.
import { router } from 'expo-router';
import { Check } from 'lucide-react-native';
import { createContext, ReactNode, RefObject, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { Image, Pressable, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  FadeOutDown,
  SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { ANCHO_ESCRITORIO, colors, font } from '../theme/tokens';

export interface Caja {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Dónde está una vista en la ventana (null si no se ve). */
export function medir(ref: RefObject<View | null>): Promise<Caja | null> {
  return new Promise((ok) => {
    const v = ref.current;
    if (!v || typeof v.measureInWindow !== 'function') return ok(null);
    v.measureInWindow((x, y, w, h) => ok(w > 0 && h > 0 ? { x, y, w, h } : null));
  });
}

interface Vuelo {
  id: number;
  desde: Caja;
  hasta: Caja;
  imagen: string | null;
}

interface Expansion {
  id: number;
  desde: Caja;
  hasta: Caja;
  imagen: string;
  alTerminar: () => void;
}

interface ContextoVuelo {
  /** Registra un icono de carrito como destino; devuelve cómo quitarlo. */
  registrarCarrito: (ref: RefObject<View | null>) => () => void;
  /** Lanza la foto desde `desde` hasta el carrito visible. */
  volar: (desde: Caja | null, imagen: string | null) => void;
  /** Crece una foto de `desde` a `hasta` y avisa al acabar. */
  expandir: (desde: Caja, hasta: Caja, imagen: string, alTerminar: () => void) => void;
  /** Escala del contador del carrito (bota al llegar un producto). */
  rebote: SharedValue<number>;
}

const Ctx = createContext<ContextoVuelo | null>(null);

export function VueloProvider({ children }: { children: ReactNode }) {
  const quieto = useReducedMotion();
  const destinos = useRef<RefObject<View | null>[]>([]);
  const [vuelos, setVuelos] = useState<Vuelo[]>([]);
  const [expansiones, setExpansiones] = useState<Expansion[]>([]);
  const [aviso, setAviso] = useState(0);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const siguiente = useRef(1);
  const rebote = useSharedValue(1);

  const avisar = useCallback(() => {
    setAviso((n) => n + 1);
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = setTimeout(() => setAviso(0), 2600);
  }, []);

  const botar = useCallback(() => {
    rebote.value = quieto ? 1 : withSequence(withSpring(1.45, { damping: 6, stiffness: 400 }), withSpring(1, { damping: 8, stiffness: 300 }));
  }, [quieto, rebote]);

  const registrarCarrito = useCallback((ref: RefObject<View | null>) => {
    destinos.current.push(ref);
    return () => {
      destinos.current = destinos.current.filter((r) => r !== ref);
    };
  }, []);

  const volar = useCallback(
    (desde: Caja | null, imagen: string | null) => {
      const lanzar = async () => {
        let hasta: Caja | null = null;
        // El último registrado que se vea (pestaña en el móvil, cabecera en escritorio)
        for (const r of [...destinos.current].reverse()) {
          hasta = await medir(r);
          if (hasta) break;
        }
        if (quieto || !desde || !hasta) {
          botar();
          avisar();
          return;
        }
        const id = siguiente.current++;
        setVuelos((v) => [...v, { id, desde, hasta: hasta!, imagen }]);
      };
      void lanzar();
    },
    [quieto, botar, avisar],
  );

  const aterrizar = useCallback(
    (id: number) => {
      setVuelos((v) => v.filter((x) => x.id !== id));
      botar();
      avisar();
    },
    [botar, avisar],
  );

  const expandir = useCallback(
    (desde: Caja, hasta: Caja, imagen: string, alTerminar: () => void) => {
      if (quieto) return alTerminar();
      const id = siguiente.current++;
      setExpansiones((e) => [...e, { id, desde, hasta, imagen, alTerminar }]);
    },
    [quieto],
  );

  const acabarExpansion = useCallback((id: number) => {
    setExpansiones((es) => {
      es.find((e) => e.id === id)?.alTerminar();
      return es.filter((e) => e.id !== id);
    });
  }, []);

  const valor = useMemo(() => ({ registrarCarrito, volar, expandir, rebote }), [registrarCarrito, volar, expandir, rebote]);

  return (
    <Ctx.Provider value={valor}>
      <View style={{ flex: 1 }}>
        {children}
        <View pointerEvents="box-none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
          {expansiones.map((e) => (
            <FotoQueCrece key={e.id} e={e} alAcabar={acabarExpansion} />
          ))}
          {vuelos.map((v) => (
            <FotoQueVuela key={v.id} v={v} alAterrizar={aterrizar} />
          ))}
          {aviso ? <Aviso key={aviso} /> : null}
        </View>
      </View>
    </Ctx.Provider>
  );
}

export function useVuelo(): ContextoVuelo {
  const c = useContext(Ctx);
  if (!c) throw new Error('useVuelo fuera de VueloProvider');
  return c;
}

const TAM_VUELO = 84;

function FotoQueVuela({ v, alAterrizar }: { v: Vuelo; alAterrizar: (id: number) => void }) {
  const p = useSharedValue(0);
  const x0 = v.desde.x + v.desde.w / 2 - TAM_VUELO / 2;
  const y0 = v.desde.y + v.desde.h / 2 - TAM_VUELO / 2;
  const x1 = v.hasta.x + v.hasta.w / 2 - TAM_VUELO / 2;
  const y1 = v.hasta.y + v.hasta.h / 2 - TAM_VUELO / 2;
  // Altura del arco: sube antes de caer
  const arco = Math.min(220, Math.abs(y1 - y0) * 0.35 + 90);
  const escala0 = Math.min(1.6, Math.max(0.8, Math.min(v.desde.w, v.desde.h) / TAM_VUELO));

  useState(() => {
    p.value = withTiming(1, { duration: 720, easing: Easing.bezier(0.45, 0, 0.25, 1) }, (fin) => {
      if (fin) scheduleOnRN(alAterrizar, v.id);
    });
    return 0;
  });

  const estilo = useAnimatedStyle(() => {
    const t = p.value;
    return {
      opacity: t > 0.9 ? (1 - t) * 10 : 1,
      transform: [
        { translateX: x0 + (x1 - x0) * t },
        { translateY: y0 + (y1 - y0) * t - arco * 4 * t * (1 - t) },
        { scale: escala0 + (0.22 - escala0) * t },
        { rotate: `${-14 * t}deg` },
      ],
    };
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          top: 0,
          left: 0,
          width: TAM_VUELO,
          height: TAM_VUELO,
          borderRadius: 22,
          backgroundColor: colors.blancoFijo,
          borderWidth: 3,
          borderColor: colors.amarillo,
          overflow: 'hidden',
          shadowColor: '#000',
          shadowOpacity: 0.25,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 8 },
          elevation: 12,
        },
        estilo,
      ]}
    >
      {v.imagen ? <Image source={{ uri: v.imagen }} style={{ flex: 1 }} resizeMode="contain" /> : <View style={{ flex: 1, backgroundColor: colors.amarillo }} />}
    </Animated.View>
  );
}

function FotoQueCrece({ e, alAcabar }: { e: Expansion; alAcabar: (id: number) => void }) {
  const p = useSharedValue(0);
  useState(() => {
    p.value = withTiming(1, { duration: 460, easing: Easing.bezier(0.2, 0.8, 0.2, 1) }, (fin) => {
      if (fin) scheduleOnRN(alAcabar, e.id);
    });
    return 0;
  });
  const { desde: a, hasta: b } = e;
  const estilo = useAnimatedStyle(() => {
    const t = p.value;
    const s = a.w / b.w + (1 - a.w / b.w) * t;
    // Se escala desde la esquina de arriba a la izquierda de la caja final
    const cx = a.x + (b.x - a.x) * t;
    const cy = a.y + (b.y - a.y) * t;
    return {
      borderRadius: 18 / s + (24 - 18 / s) * t,
      transform: [{ translateX: cx - (b.w * (1 - s)) / 2 }, { translateY: cy - (b.h * (1 - s)) / 2 }, { scale: s }],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: 'absolute', top: 0, left: 0, width: b.w, height: b.h, backgroundColor: colors.blancoFijo, overflow: 'hidden' }, estilo]}
    >
      <Image source={{ uri: e.imagen }} style={{ flex: 1 }} resizeMode="contain" />
    </Animated.View>
  );
}

function Aviso() {
  const { bottom } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const escritorio = width >= ANCHO_ESCRITORIO;
  return (
    <Animated.View
      entering={FadeInDown.springify().damping(16)}
      exiting={FadeOutDown.duration(180)}
      accessibilityLiveRegion="polite"
      style={{
        position: 'absolute',
        alignSelf: 'center',
        bottom: (escritorio ? 24 : 96) + bottom,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: colors.negro,
        borderRadius: 999,
        paddingLeft: 8,
        paddingRight: 6,
        paddingVertical: 6,
        shadowColor: '#000',
        shadowOpacity: 0.3,
        shadowRadius: 20,
        shadowOffset: { width: 0, height: 10 },
        elevation: 14,
      }}
    >
      <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: colors.verde, alignItems: 'center', justifyContent: 'center' }}>
        <Check size={16} color={colors.blancoFijo} strokeWidth={3} />
      </View>
      <Text style={{ fontFamily: font.semi, fontSize: 14, color: colors.blancoFijo }}>Añadido al carrito</Text>
      <Pressable
        accessibilityRole="link"
        onPress={() => router.push('/carrito')}
        style={{ backgroundColor: colors.amarillo, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 }}
      >
        <Text style={{ fontFamily: font.semi, fontSize: 14, color: colors.negro }}>Ver carrito</Text>
      </Pressable>
    </Animated.View>
  );
}

// ---- Transición compartida tarjeta → ficha ----
// La tarjeta apunta aquí su foto y dónde estaba antes de abrir la ficha; la
// ficha la recoge (una sola vez) al montarse.
let pendiente: { id: string; desde: Caja; imagen: string; cuando: number } | null = null;

export function prepararTransicion(id: string, desde: Caja, imagen: string) {
  pendiente = { id, desde, imagen, cuando: Date.now() };
}

export function tomarTransicion(id: string) {
  const t = pendiente;
  pendiente = null;
  return t && t.id === id && Date.now() - t.cuando < 1500 ? t : null;
}
