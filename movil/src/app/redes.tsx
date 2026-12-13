// /redes: la página del «enlace en la bio» de Instagram y TikTok. En los
// posts los enlaces no se pueden pinchar; aquí están los productos de los
// últimos vídeos, cada uno con su foto, su precio de hoy y un botón grande a
// su ficha. Si no hay ninguno elegido: los de temporada o los más vendidos.
//
// Todos los enlaces vienen del servidor (GET /api/redes) ya con utm_source
// (instagram / tiktok, según ?from= o de dónde viene la visita) y
// utm_medium=bio. Ver backend/src/catalogo/redes.ts.
//
// Reglas de siempre: sin precio tachado, sin «−%», sin prisas ni cuentas
// atrás y sin prometer envío gratis.
import { Href, Link, useLocalSearchParams } from 'expo-router';
import { ArrowRight, MessageCircle, Store, TreePine } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Platform, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { api, type PaginaRedes } from '../lib/api';
import { euros } from '../lib/dinero';
import { fijarOrigen } from '../lib/origen';
import { titulos } from '../lib/seo';
import { useTienda } from '../lib/tienda';
import { colors, esOscuro, font, radius } from '../theme/tokens';
import { Arte } from '../ui/arte';
import { Logo } from '../ui/logo';
import { Esqueleto, Pulsable } from '../ui/movimiento';
import { Aviso } from '../ui/primitivos';
import { TituloPagina } from '../ui/titulo-pagina';

const ANCHO = 520;

const TITULO_LISTA: Record<PaginaRedes['fuente'], string> = {
  elegidos: 'De nuestros últimos vídeos',
  navidad: 'Especial de temporada',
  mas_vendidos: 'Lo más vendido',
};

export default function Redes() {
  const { from, utm_campaign } = useLocalSearchParams<{ from?: string; utm_campaign?: string }>();
  const [datos, setDatos] = useState<PaginaRedes | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abajo = useSafeAreaInsets().bottom;

  useEffect(() => {
    const ref = Platform.OS === 'web' && typeof document !== 'undefined' ? document.referrer : undefined;
    api.redes({ from, ref, campaign: utm_campaign }).then(
      (d) => {
        setDatos(d);
        // La visita cuenta desde aquí (instagram / tiktok, bio)
        fijarOrigen({ ...d.origen, utmContent: null }, '/redes');
      },
      (e: Error) => setError(e.message),
    );
  }, [from, utm_campaign]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.fondo }}>
      <TituloPagina titulo={titulos.redes} />
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingBottom: 32 + abajo }}>
        <Cabeza />
        <View style={{ width: '100%', maxWidth: ANCHO, alignSelf: 'center', paddingHorizontal: 16, gap: 14, marginTop: -26 }}>
          <Botones datos={datos} />
          {error ? <Aviso tipo="error">{error}</Aviso> : null}
          {datos ? (
            <>
              <Text role="heading" aria-level={2} style={{ fontFamily: font.titulo, fontSize: 22, color: colors.tinta, letterSpacing: -0.4, marginTop: 10 }}>
                {datos.fuente === 'navidad' ? (datos.botones.find((b) => b.id === 'navidad')?.texto ?? TITULO_LISTA.navidad) : TITULO_LISTA[datos.fuente]}
              </Text>
              {datos.productos.map((p, i) => (
                <TarjetaRedes key={p.id} p={p} prioritaria={i < 2} />
              ))}
            </>
          ) : !error ? (
            <>
              <Esqueleto alto={22} ancho="60%" estilo={{ marginTop: 10 }} />
              {[0, 1].map((i) => (
                <Esqueleto key={i} alto={420} radio={radius.xl} />
              ))}
            </>
          ) : null}
          <Pie />
        </View>
      </ScrollView>
    </View>
  );
}

/** Banda negra con el logo, la frase y la etiqueta amarilla dibujada. */
function Cabeza() {
  return (
    <View style={{ backgroundColor: colors.negro, paddingTop: 36, paddingBottom: 52, overflow: 'hidden' }}>
      {/* Trama de puntos y etiquetas de precio de fondo (el estilo de la marca) */}
      <Svg width="100%" height="100%" style={{ position: 'absolute' }} preserveAspectRatio="xMidYMid slice" viewBox="0 0 400 220">
        {Array.from({ length: 9 }, (_, f) =>
          Array.from({ length: 17 }, (_, c) => <Circle key={`${f}-${c}`} cx={10 + c * 24} cy={10 + f * 24} r={1.3} fill="#ffffff" opacity={0.07} />),
        )}
        <G transform="translate(342 150) rotate(18 40 30)">
          <Path d="M20 0H74Q80 0 80 6V54Q80 60 74 60H20L0 30Z" fill={colors.amarillo} />
          <Circle cx={17} cy={30} r={5} fill={colors.negro} />
        </G>
        <G transform="translate(-34 6) rotate(-14 40 30)" opacity={0.9}>
          <Path d="M20 0H74Q80 0 80 6V54Q80 60 74 60H20L0 30Z" fill="none" stroke={colors.amarillo} strokeWidth={3} />
          <Circle cx={17} cy={30} r={5} fill="none" stroke={colors.amarillo} strokeWidth={3} />
        </G>
      </Svg>
      <View style={{ width: '100%', maxWidth: ANCHO, alignSelf: 'center', paddingHorizontal: 20, alignItems: 'center', gap: 14 }}>
        <Link href="/" accessibilityLabel="Marketchollo, ir a la tienda">
          <Logo tamano={30} />
        </Link>
        <Text role="heading" aria-level={1} style={{ fontFamily: font.titulo, fontSize: 26, lineHeight: 30, color: colors.blancoFijo, textAlign: 'center', letterSpacing: -0.5 }}>
          Lo de nuestros vídeos,{'\n'}a un toque
        </Text>
        <Text style={{ fontFamily: font.texto, fontSize: 15, color: '#d6d3c8', textAlign: 'center' }}>
          Toca un producto para ver su ficha y su precio.
        </Text>
      </View>
    </View>
  );
}

const ICONO_BOTON = { tienda: Store, navidad: TreePine, whatsapp: MessageCircle } as const;

/** Botones fijos: la tienda, la colección de temporada (si está activa) y WhatsApp (si hay número). */
function Botones({ datos }: { datos: PaginaRedes | null }) {
  // Hasta que llega la respuesta, la tienda sin UTM (para que nunca falte)
  const botones = datos?.botones ?? [{ id: 'tienda' as const, texto: 'Ver toda la tienda', enlace: '/' }];
  // Uno debajo de otro: que el texto se lea entero
  return (
    <View style={{ gap: 10 }}>
      {botones.map((b, i) => {
        const Icono = ICONO_BOTON[b.id];
        const principal = i === 0;
        return (
          <Link key={b.id} href={b.enlace as Href} asChild>
            <Pulsable
              accessibilityRole="link"
              estilo={{
                minHeight: 52,
                borderRadius: radius.pill,
                paddingHorizontal: 18,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                backgroundColor: principal ? colors.superficie : colors.amarillo,
                borderWidth: 2,
                borderColor: principal ? colors.negro : colors.amarillo,
                shadowColor: '#000',
                shadowOpacity: esOscuro() ? 0 : 0.1,
                shadowRadius: 10,
                shadowOffset: { width: 0, height: 4 },
                elevation: 2,
              }}
            >
              <Icono size={18} color={principal ? colors.tinta : colors.negro} strokeWidth={2.25} />
              <Text numberOfLines={1} style={{ fontFamily: font.semi, fontSize: 15, color: principal ? colors.tinta : colors.negro }}>
                {b.texto}
              </Text>
            </Pulsable>
          </Link>
        );
      })}
    </View>
  );
}

/** Un producto: foto real (la de su ficha), nombre, precio de hoy en la etiqueta y «Ver producto». */
function TarjetaRedes({ p, prioritaria }: { p: PaginaRedes['productos'][number]; prioritaria?: boolean }) {
  return (
    <Link href={p.enlace as Href} asChild>
      <Pulsable
        accessibilityRole="link"
        accessibilityLabel={`${p.nombre}, ${euros(p.precioCent)}. Ver producto`}
        escala={0.98}
        estilo={{
          backgroundColor: colors.superficie,
          borderRadius: radius.xl,
          padding: 10,
          gap: 12,
          shadowColor: '#000',
          shadowOpacity: esOscuro() ? 0 : 0.08,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 6 },
          elevation: 2,
          borderWidth: esOscuro() ? 1 : 0,
          borderColor: colors.linea,
        }}
      >
        <View>
          <Arte
            imagen={p.imagen}
            alternativas={p.alternativas}
            color={p.categoria.color}
            categoriaId={p.categoria.id}
            nombre={p.nombre}
            radio={18}
            prioritaria={prioritaria}
          />
          <View style={{ position: 'absolute', left: 10, bottom: 12 }}>
            <EtiquetaPrecio cent={p.precioCent} />
          </View>
        </View>
        <Text numberOfLines={2} style={{ fontFamily: font.semi, fontSize: 17, lineHeight: 23, color: colors.tinta, paddingHorizontal: 4 }}>
          {p.nombre}
        </Text>
        <View
          style={{
            minHeight: 54,
            borderRadius: radius.pill,
            backgroundColor: colors.amarillo,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
          }}
        >
          <Text style={{ fontFamily: font.titulo, fontSize: 18, color: colors.negro, letterSpacing: -0.2 }}>Ver producto</Text>
          <ArrowRight size={20} color={colors.negro} strokeWidth={2.75} />
        </View>
      </Pulsable>
    </Link>
  );
}

/** El precio de hoy (con IVA) dentro de la etiqueta amarilla del logo, algo girada. Sin «antes» ni porcentajes. */
function EtiquetaPrecio({ cent }: { cent: number }) {
  const alto = 40;
  const punta = 18;
  return (
    <View style={{ flexDirection: 'row', transform: [{ rotate: '-4deg' }], shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 6, shadowOffset: { width: 0, height: 3 } }}>
      <Svg width={punta + 1} height={alto}>
        <Path d={`M${punta + 1} 0 L${punta + 1} ${alto} L${punta} ${alto} L0 ${alto / 2} L${punta} 0 Z`} fill={colors.amarillo} />
        <Circle cx={punta * 0.8} cy={alto / 2} r={4} fill={colors.blancoFijo} />
      </Svg>
      <View style={{ height: alto, justifyContent: 'center', backgroundColor: colors.amarillo, paddingLeft: 4, paddingRight: 12, borderTopRightRadius: 6, borderBottomRightRadius: 6 }}>
        <Text style={{ fontFamily: font.titulo, fontSize: 21, color: colors.negro, letterSpacing: -0.4 }}>{euros(cent)}</Text>
      </View>
    </View>
  );
}

function Pie() {
  const t = useTienda();
  return (
    <View style={{ alignItems: 'center', gap: 6, marginTop: 18 }}>
      <Text style={{ fontFamily: font.texto, fontSize: 13, color: colors.apagado, textAlign: 'center' }}>
        Envío en 24-72 h a la península · Devolución en {t.plazoDevolucionDias} días · Garantía de 3 años
      </Text>
      <Link href="/devoluciones" style={{ fontFamily: font.texto, fontSize: 13, color: colors.apagado, textDecorationLine: 'underline' }}>
        Devoluciones y garantía
      </Link>
    </View>
  );
}
