// Portada: bento de atajos (chollos del día, temporada, menos de 10 €, ideas
// para regalar), ventajas, la sección de temporada (solo mientras hay una
// activa), categorías con foto y carruseles.
// Como la propuesta de diseño aprobada (diciembre de 2026).
import { Link, type Href } from 'expo-router';
import { ReactNode, useCallback, useEffect, useState } from 'react';
import { Image, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { api, Portada, Temporada, urlImagen } from '../../lib/api';
import { useTienda } from '../../lib/tienda';
import { ANCHO_ESCRITORIO, ANCHO_MAX, colors, font } from '../../theme/tokens';
import { Arte } from '../../ui/arte';
import { Carrusel } from '../../ui/carrusel';
import { Cuadricula, CuadriculaEsqueleto } from '../../ui/cuadricula';
import { ICONO_CATEGORIA } from '../../ui/iconos';
import { Esqueleto, Pulsable } from '../../ui/movimiento';
import { Pantalla } from '../../ui/pantalla';
import { SeccionTemporada } from '../../ui/seccion-temporada';
import { Aviso, Envoltorio, Titulo } from '../../ui/primitivos';
import { useTema } from '../../lib/tema';
import { titulos } from '../../lib/seo';

export default function Inicio() {
  useTema(); // se repinta al cambiar de modo
  const [datos, setDatos] = useState<Portada | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refrescando, setRefrescando] = useState(false);
  const { width } = useWindowDimensions();
  const ancha = width >= ANCHO_ESCRITORIO;

  const cargar = useCallback(async () => {
    try {
      setDatos(await api.portada());
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const refrescar = async () => {
    setRefrescando(true);
    await cargar();
    setRefrescando(false);
  };

  const tienda = useTienda();
  const maxDescuento = datos ? Math.max(0, ...datos.chollos.map((p) => p.descuentoPct)) : 0;
  const fotoChollo = datos?.chollos.find((p) => p.imagen)?.imagen ?? null;
  // undefined mientras carga; null fuera de temporada (o servidor anterior)
  const temporada: Temporada | null | undefined = datos ? datos.temporada ?? null : error ? null : undefined;

  const ventajas = [
    `🚚 Llega en 24–72 h`,
    ...(tienda.pagos.contraReembolso ? ['💶 Paga al recibir'] : []),
    // El mínimo para envío gratis va por paquete: no se promete uno único
    '📦 Envío gratis según pedido',
    `↩️ Devolución en ${tienda.plazoDevolucionDias} días`,
    '🛡️ Te devolvemos el dinero si no llega',
  ];

  return (
    <Pantalla titulo={titulos.portada} alRefrescar={refrescar} refrescando={refrescando}>
      <Envoltorio estilo={{ paddingTop: 16, gap: 12 }}>
        {/* El único h1 de la portada (para buscadores y lectores de pantalla) */}
        <Titulo estilo={{ fontSize: 20, lineHeight: 24, letterSpacing: -0.3 }}>Chollos online con envío en 24-72 h</Titulo>
        <Bento ancha={ancha} maxDescuento={datos ? maxDescuento : error ? 0 : null} foto={fotoChollo} hayBaratos={!!datos?.baratos?.length} temporada={temporada} />
      </Envoltorio>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingVertical: 14 }} style={{ width: '100%', maxWidth: ANCHO_MAX, alignSelf: 'center' }}>
        {ventajas.map((t) => (
          <View key={t} style={{ height: 36, paddingHorizontal: 14, borderRadius: 999, backgroundColor: colors.superficie, borderWidth: 1, borderColor: colors.linea, justifyContent: 'center' }}>
            <Text style={{ fontFamily: font.medio, fontSize: 13, color: colors.tinta }}>{t}</Text>
          </View>
        ))}
      </ScrollView>

      {error ? (
        <Envoltorio estilo={{ paddingVertical: 12 }}>
          <Aviso tipo="error">{error}</Aviso>
        </Envoltorio>
      ) : null}

      <View style={{ width: '100%', maxWidth: ANCHO_MAX, alignSelf: 'center', gap: 22, paddingTop: 4, paddingBottom: 32 }}>
        {/* Lo que más pesa estos días: entre las ventajas y las categorías */}
        <SeccionTemporada temporada={temporada} />
        <Categorias datos={datos} />
        <Carrusel
          titulo="Chollos del día"
          sub={maxDescuento ? `Hasta un ${maxDescuento} % menos` : undefined}
          productos={datos?.chollos ?? (error ? [] : null)}
          verTodo={{ pathname: '/buscar', params: { orden: 'descuento', titulo: 'Chollos del día' } }}
        />
        {datos?.baratos?.length ? (
          <Carrusel
            titulo="Menos de 10 €"
            sub="Caprichos que no duelen"
            productos={datos.baratos}
            verTodo={{ pathname: '/buscar', params: { max: '10', orden: 'ventas', titulo: 'Menos de 10 €' } }}
          />
        ) : null}
        <View style={{ paddingHorizontal: 16, gap: 14 }}>
          <Titulo nivel={2} estilo={{ fontSize: 22 }}>
            Lo más vendido
          </Titulo>
          {datos ? <Cuadricula productos={datos.masVendidos} /> : error ? null : <CuadriculaEsqueleto n={4} />}
        </View>
      </View>
    </Pantalla>
  );
}

// ---------- Bento ----------

// maxDescuento: null mientras carga (esqueleto); 0 si no hay o falló (sin número)
// temporada: undefined mientras carga; null fuera de temporada (sin tile de Navidad)
function Bento({
  ancha,
  maxDescuento,
  foto,
  hayBaratos,
  temporada,
}: {
  ancha: boolean;
  maxDescuento: number | null;
  foto: string | null;
  hayBaratos: boolean;
  temporada: Temporada | null | undefined;
}) {
  const chollos = <TileChollos maxDescuento={maxDescuento} foto={foto} alto={ancha ? 264 : 214} />;
  const altoNavidad = ancha ? 264 : 252;
  const navidad =
    temporada === undefined ? (
      <Esqueleto alto={altoNavidad} radio={24} />
    ) : temporada ? (
      <TileNavidad alto={altoNavidad} temporada={temporada} />
    ) : null;
  // "Ideas para regalar": en temporada, a su sección; si no, a lo más vendido
  const regalosEnTemporada = temporada?.secciones.some((s) => s.id === 'regalos');
  const hrefRegalar: Href = regalosEnTemporada
    ? { pathname: '/navidad', params: { seccion: 'regalos' } }
    : { pathname: '/buscar', params: { orden: 'ventas', titulo: 'Ideas para regalar' } };
  const baratos = (alto: number) => (
    <Tile href={{ pathname: '/buscar', params: { max: '10', orden: 'ventas', titulo: 'Menos de 10 €' } }} fondo={colors.superficie} alto={alto} borde>
      <Text style={{ fontFamily: font.semi, fontSize: 13, color: colors.apagado }}>Menos de</Text>
      <Text style={{ fontFamily: font.titulo, fontSize: 38, lineHeight: 40, color: colors.tinta, letterSpacing: -1.5 }}>10 €</Text>
      <Text style={{ fontFamily: font.medio, fontSize: 12, color: colors.tinta }}>Caprichos baratos →</Text>
    </Tile>
  );
  const regalar = (alto: number) => (
    <Tile href={hrefRegalar} fondo={colors.rojo} alto={alto}>
      <Text style={{ fontSize: 20 }}>🎁</Text>
      <Text style={{ fontFamily: font.titulo, fontSize: 17, lineHeight: 19, color: colors.blancoFijo, letterSpacing: -0.3 }}>Ideas para regalar</Text>
      <Text style={{ fontFamily: font.medio, fontSize: 12, color: colors.blancoFijo, opacity: 0.85 }}>Lo que más se lleva</Text>
    </Tile>
  );
  const altoMedio = ancha ? 126 : 120;
  // "Menos de 10 €" solo si hay productos de ese precio; si no, el rojo ocupa la columna
  const columna = (
    <View style={{ flex: 1, gap: 12 }}>
      {hayBaratos ? baratos(altoMedio) : null}
      {regalar(hayBaratos ? altoMedio : altoNavidad)}
    </View>
  );
  if (ancha) {
    return (
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: navidad ? 1.6 : 2.5 }}>{chollos}</View>
        {navidad ? <View style={{ flex: 0.9 }}>{navidad}</View> : null}
        <View style={{ flex: 0.9 }}>{columna}</View>
      </View>
    );
  }
  if (!navidad) {
    // Fuera de temporada en el móvil: los dos atajos, uno al lado del otro
    return (
      <View style={{ gap: 12 }}>
        {chollos}
        <View style={{ flexDirection: 'row', gap: 12 }}>
          {hayBaratos ? <View style={{ flex: 1 }}>{baratos(altoMedio)}</View> : null}
          <View style={{ flex: 1 }}>{regalar(altoMedio)}</View>
        </View>
      </View>
    );
  }
  return (
    <View style={{ gap: 12 }}>
      {chollos}
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}>{navidad}</View>
        {columna}
      </View>
    </View>
  );
}

function Tile({ href, fondo, alto, borde, children }: { href: Href; fondo: string; alto: number; borde?: boolean; children: ReactNode }) {
  return (
    <Link href={href} asChild>
      <Pulsable
        accessibilityRole="link"
        estilo={{
          height: alto,
          borderRadius: 24,
          backgroundColor: fondo,
          padding: 14,
          justifyContent: 'flex-end',
          gap: 2,
          overflow: 'hidden',
          borderWidth: borde ? 1 : 0,
          borderColor: colors.linea,
        }}
      >
        {children}
      </Pulsable>
    </Link>
  );
}

/** Amarillo con rayas que se mueven, cuenta atrás y la foto de un chollo flotando. */
function TileChollos({ maxDescuento, foto, alto }: { maxDescuento: number | null; foto: string | null; alto: number }) {
  const quieto = useReducedMotion();
  const paso = 40;
  const x = useSharedValue(0);
  const flota = useSharedValue(0);
  useEffect(() => {
    if (quieto) return;
    // Unas vueltas y se para: nada se mueve para siempre (batería y CPU del móvil)
    x.value = withRepeat(withTiming(-paso, { duration: 2200, easing: Easing.linear }), 8, false);
    flota.value = withRepeat(withTiming(1, { duration: 2600, easing: Easing.inOut(Easing.sin) }), 8, true);
  }, [quieto, x, flota]);
  const rayas = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const flotar = useAnimatedStyle(() => ({ transform: [{ translateY: -8 * flota.value }, { rotate: `${8 - 4 * flota.value}deg` }] }));

  return (
    <Link href={{ pathname: '/buscar', params: { orden: 'descuento', titulo: 'Chollos del día' } }} asChild>
      <Pulsable accessibilityRole="link" accessibilityLabel="Chollos del día" estilo={{ height: alto, borderRadius: 24, backgroundColor: colors.amarillo, overflow: 'hidden', padding: 18 }}>
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, bottom: 0, left: 0, width: 1600 }, rayas]}>
          <Svg width={1600} height={alto}>
            <Path d={Array.from({ length: Math.ceil(1600 / paso) + 8 }, (_, i) => `M${i * paso - alto} ${alto} L${i * paso} 0`).join(' ')} stroke={colors.negro} strokeOpacity={0.06} strokeWidth={14} />
          </Svg>
        </Animated.View>
        <View style={{ flex: 1, justifyContent: 'space-between', maxWidth: '68%' }}>
          <View style={{ alignSelf: 'flex-start', backgroundColor: colors.negro, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
            <Text style={{ fontFamily: font.semi, fontSize: 12, color: colors.amarillo }}>⚡ Chollos del día</Text>
          </View>
          {/* El descuento real de los chollos; mientras carga, un hueco (nunca un número inventado) */}
          {maxDescuento === null ? (
            <View style={{ gap: 8 }}>
              <Esqueleto alto={14} ancho={50} radio={7} estilo={{ backgroundColor: 'rgba(20,20,20,0.10)' }} />
              <Esqueleto alto={alto > 230 ? 56 : 48} ancho={180} radio={12} estilo={{ backgroundColor: 'rgba(20,20,20,0.10)' }} />
            </View>
          ) : maxDescuento > 0 ? (
            <View>
              <Text style={{ fontFamily: font.semi, fontSize: 14, color: colors.negro }}>Hasta</Text>
              <Text style={{ fontFamily: font.titulo, fontSize: alto > 230 ? 64 : 54, lineHeight: alto > 230 ? 64 : 54, color: colors.negro, letterSpacing: -2.5 }}>
                −{maxDescuento} %
              </Text>
            </View>
          ) : (
            <Text style={{ fontFamily: font.titulo, fontSize: 34, lineHeight: 36, color: colors.negro, letterSpacing: -1 }}>Precios de chollo</Text>
          )}
          <View style={{ alignSelf: 'flex-start', backgroundColor: colors.negro, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 9 }}>
            <Text style={{ fontFamily: font.semi, fontSize: 14, color: colors.amarillo }}>Ver chollos →</Text>
          </View>
        </View>
        {foto ? (
          <Animated.View
            pointerEvents="none"
            style={[
              {
                position: 'absolute',
                right: 14,
                top: alto * 0.22,
                width: alto * 0.5,
                height: alto * 0.5,
                borderRadius: 22,
                backgroundColor: colors.blancoFijo,
                padding: 6,
                shadowColor: '#000',
                shadowOpacity: 0.18,
                shadowRadius: 18,
                shadowOffset: { width: 0, height: 10 },
                elevation: 8,
              },
              flotar,
            ]}
          >
            <Image source={{ uri: urlImagen(foto) }} style={{ flex: 1, borderRadius: 16 }} resizeMode="contain" />
          </Animated.View>
        ) : null}
      </Pulsable>
    </Link>
  );
}

const COPOS = [
  [0.12, 0, 3200, 3],
  [0.3, 900, 4100, 2],
  [0.5, 300, 3600, 4],
  [0.68, 1500, 4400, 2.5],
  [0.82, 600, 3900, 3],
  [0.22, 2100, 4600, 2],
  [0.9, 2600, 3400, 2],
] as const;

/** La colección de temporada: solo mientras hay una activa (se apaga sola por fecha). */
function TileNavidad({ alto, temporada }: { alto: number; temporada: Temporada }) {
  const quieto = useReducedMotion();
  const conNavidad = temporada.secciones.some((s) => s.id === 'regalos' || s.id === 'decoracion');
  // "Especial Navidad e invierno" → "Navidad e invierno" (cabe en el tile)
  const nombre = temporada.nombre.replace(/^Especial\s+/i, '');
  return (
    <Link href="/navidad" asChild>
      <Pulsable accessibilityRole="link" accessibilityLabel={`${temporada.nombre}: ${temporada.sub}`} estilo={{ height: alto, borderRadius: 24, backgroundColor: colors.negro, overflow: 'hidden', padding: 16, justifyContent: 'space-between' }}>
        {quieto ? null : COPOS.map(([izq, retraso, dur, tam], i) => <Copo key={i} izq={izq} retraso={retraso} dur={dur} tam={tam} alto={alto} />)}
        <Text style={{ fontSize: 30 }}>{conNavidad ? '🎄' : '❄️'}</Text>
        <View style={{ gap: 4 }}>
          <Text style={{ fontFamily: font.titulo, fontSize: nombre.length > 12 ? 24 : 28, lineHeight: nombre.length > 12 ? 26 : 30, color: colors.amarillo, letterSpacing: -1 }}>{nombre}</Text>
          <Text style={{ fontFamily: font.medio, fontSize: 13, lineHeight: 17, color: colors.blancoFijo, opacity: 0.85 }}>{temporada.sub}</Text>
          <View style={{ alignSelf: 'flex-start', marginTop: 6, backgroundColor: colors.amarillo, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
            <Text style={{ fontFamily: font.semi, fontSize: 12, color: colors.negro }}>Ver especial</Text>
          </View>
        </View>
      </Pulsable>
    </Link>
  );
}

function Copo({ izq, retraso, dur, tam, alto }: { izq: number; retraso: number; dur: number; tam: number; alto: number }) {
  const y = useSharedValue(0);
  useEffect(() => {
    y.value = withDelay(retraso, withRepeat(withTiming(1, { duration: dur, easing: Easing.linear }), 4, false));
  }, [y, retraso, dur]);
  const estilo = useAnimatedStyle(() => ({ transform: [{ translateY: -10 + y.value * alto * 0.4 }, { translateX: Math.sin(y.value * 6.28) * 6 }], opacity: y.value > 0 ? 0.85 * (1 - y.value) : 0 }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, left: `${izq * 100}%`, width: tam * 2, height: tam * 2, borderRadius: tam, backgroundColor: colors.blancoFijo }, estilo]} />;
}

// ---------- Categorías ----------

function Categorias({ datos }: { datos: Portada | null }) {
  return (
    <View style={{ gap: 12 }}>
      <View style={{ paddingHorizontal: 16 }}>
        <Titulo nivel={2} estilo={{ fontSize: 22 }}>
          Categorías
        </Titulo>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingHorizontal: 16 }}>
        {datos
          ? datos.categorias.map((c) => (
              <Animated.View key={c.id} entering={FadeIn.duration(300)}>
                <Link href={`/categoria/${c.id}`} asChild>
                  <Pulsable accessibilityRole="link" accessibilityLabel={`${c.nombre}, ${c.productos} productos`} escala={0.92} estilo={{ width: 84, alignItems: 'center', gap: 6 }}>
                    <FotoCategoria id={c.id} nombre={c.nombre} color={c.color} imagen={c.imagen ?? null} />
                    <Text numberOfLines={2} style={{ fontFamily: font.medio, fontSize: 12, lineHeight: 15, textAlign: 'center', color: colors.tinta }}>
                      {c.nombre.replace(/ y .*/, '')}
                    </Text>
                  </Pulsable>
                </Link>
              </Animated.View>
            ))
          : Array.from({ length: 6 }, (_, i) => (
              <View key={i} style={{ width: 84, alignItems: 'center', gap: 6 }}>
                <Esqueleto ancho={80} alto={80} radio={24} />
                <Esqueleto ancho={56} alto={10} radio={5} />
              </View>
            ))}
      </ScrollView>
    </View>
  );
}

/** Foto real del más vendido de la categoría sobre un degradado de su color; si no hay, su icono. */
function FotoCategoria({ id, nombre, color, imagen }: { id: string; nombre: string; color: string; imagen: string | null }) {
  const Icono = ICONO_CATEGORIA[id] ?? ICONO_CATEGORIA.otros;
  return (
    <View style={{ width: 80, height: 80, borderRadius: 24, overflow: 'hidden', backgroundColor: color }}>
      <Svg width={80} height={80} style={{ position: 'absolute' }}>
        <Defs>
          <RadialGradient id={`rg-${id}`} cx="50%" cy="35%" r="70%">
            <Stop offset="0" stopColor="#ffffff" stopOpacity={0.9} />
            <Stop offset="1" stopColor={color} stopOpacity={1} />
          </RadialGradient>
        </Defs>
        <Rect width={80} height={80} fill={`url(#rg-${id})`} />
      </Svg>
      {imagen ? (
        <Arte imagen={imagen} color="transparent" categoriaId={id} nombre={nombre} placeholder="icono" estilo={{ width: 58, height: 58, margin: 11, borderRadius: 16, backgroundColor: 'transparent' }} radio={16} />
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Icono size={34} color={colors.negro} strokeWidth={1.6} />
        </View>
      )}
    </View>
  );
}
