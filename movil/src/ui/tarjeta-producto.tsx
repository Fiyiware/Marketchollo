// Tarjeta de producto: foto real (o el placeholder de la marca), nombre,
// estrellas, precio y un botón "+" amarillo que lo añade al carrito sin
// salir de la lista (la foto vuela al carrito). Se hunde un poco al tocarla y,
// al abrirla, su foto crece hasta la de la ficha (transición compartida).
import { Link } from 'expo-router';
import { Check, Plus } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring } from 'react-native-reanimated';
import { capturar } from '../lib/analytics';
import { urlImagen, type Producto } from '../lib/api';
import { useCarrito } from '../lib/carrito';
import { medir, prepararTransicion, useVuelo } from '../lib/vuelo';
import { colors, esOscuro, font, radius } from '../theme/tokens';
import { Arte } from './arte';
import { MUELLE, Pulsable } from './movimiento';
import { Estrellas, MasVendido, Precio } from './primitivos';

export function TarjetaProducto({ p, ancho }: { p: Producto; ancho?: number }) {
  const foto = useRef<View>(null);
  // URL limpia (/producto/{slug}); con un servidor antiguo, el id
  const ruta = p.slug ?? p.id;
  const alTocar = () => {
    if (!p.imagen) return;
    void medir(foto).then((c) => c && prepararTransicion(ruta, c, urlImagen(p.imagen!)));
  };
  return (
    // El ancho va en una caja aparte: Link con asChild no respeta los estilos
    // que son funciones, y las tarjetas salían cada una de un tamaño.
    // El "+" va fuera del enlace: dentro, en la web, abriría la ficha.
    <View style={{ width: ancho }}>
      <Link href={`/producto/${ruta}`} asChild>
        <Pulsable
          accessibilityRole="link"
          onPressIn={alTocar}
          estilo={{
            backgroundColor: colors.superficie,
            borderRadius: radius.xl,
            padding: 8,
            shadowColor: '#000',
            shadowOpacity: esOscuro() ? 0 : 0.07,
            shadowRadius: 14,
            shadowOffset: { width: 0, height: 6 },
            elevation: 2,
            borderWidth: esOscuro() ? 1 : 0,
            borderColor: colors.linea,
          }}
        >
          <View ref={foto} collapsable={false}>
            <Arte
              imagen={p.imagen}
              alternativas={p.alternativas}
              color={p.categoria.color}
              categoriaId={p.categoria.id}
              descuentoPct={p.descuentoPct}
              nombre={p.nombre}
              radio={18}
            />
          </View>
          <View style={{ paddingHorizontal: 6, paddingTop: 10, paddingBottom: 6, gap: 5 }}>
            {p.masVendido ? <MasVendido pequeno /> : null}
            <Text numberOfLines={2} style={{ fontFamily: font.medio, fontSize: 14, lineHeight: 19, color: colors.tinta, minHeight: 38 }}>
              {p.nombre}
            </Text>
            <Estrellas valor={p.valoracion} opiniones={p.opiniones} />
            <View style={{ paddingRight: 50, minHeight: 44, justifyContent: 'center' }}>
              <Precio cent={p.precioCent} antes={p.antesCent} tamano={20} />
            </View>
            <Text style={{ fontFamily: font.texto, fontSize: 12, color: colors.verde }}>
              Llega en {p.plazo.min}–{p.plazo.max} días
            </Text>
          </View>
        </Pulsable>
      </Link>
      {p.disponible ? <BotonMas p={p} foto={foto} /> : null}
    </View>
  );
}

/** "+" que añade una unidad: vuela la foto al carrito y se vuelve ✓ un momento. */
function BotonMas({ p, foto }: { p: Producto; foto: React.RefObject<View | null> }) {
  const { anadir } = useCarrito();
  const { volar } = useVuelo();
  const quieto = useReducedMotion();
  const [hecho, setHecho] = useState(false);
  const giro = useSharedValue(0);
  const anim = useAnimatedStyle(() => ({ transform: [{ rotate: `${giro.value}deg` }] }));

  const pulsar = () => {
    anadir(p.id, 1);
    capturar('anadir_carrito', { categoria: p.categoria.id, cantidad: 1, desde: 'tarjeta' });
    void medir(foto).then((c) => volar(c, p.imagen ? urlImagen(p.imagen) : null));
    setHecho(true);
    if (!quieto) giro.value = withSequence(withSpring(90, MUELLE), withSpring(0, MUELLE));
    setTimeout(() => setHecho(false), 1400);
  };

  return (
    <Pulsable
      onPress={pulsar}
      escala={0.85}
      accessibilityRole="button"
      accessibilityLabel={hecho ? 'Añadido al carrito' : `Añadir ${p.nombre} al carrito`}
      hitSlop={6}
      estilo={{
        position: 'absolute',
        right: 14,
        bottom: 34,
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: hecho ? colors.verde : colors.amarillo,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#000',
        shadowOpacity: 0.15,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 4 },
        elevation: 4,
      }}
    >
      <Animated.View style={anim}>
        {hecho ? <Check size={22} color={colors.blancoFijo} strokeWidth={3} /> : <Plus size={22} color={colors.negro} strokeWidth={2.75} />}
      </Animated.View>
    </Pulsable>
  );
}
