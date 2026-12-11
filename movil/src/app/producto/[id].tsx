// Ficha de producto: foto grande (llega creciendo desde la tarjeta), precio,
// opciones (color, talla...), cantidad, fechas de entrega, descripción,
// opiniones y "También te puede gustar". En el móvil, "Añadir al carrito" y
// "Comprar ya" van en una barra fija abajo; al añadir, la foto vuela al carrito.
import { Link, router, useLocalSearchParams } from 'expo-router';
import { ShoppingCart, Truck } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Image, Platform, Pressable, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { capturar } from '../../lib/analytics';
import { api, Ficha, Producto, ResumenCarrito, urlImagen } from '../../lib/api';
import { useCarrito } from '../../lib/carrito';
import { useTienda } from '../../lib/tienda';
import { medir, tomarTransicion, useVuelo } from '../../lib/vuelo';
import { enDiasLaborables, euros, fechaCorta } from '../../lib/dinero';
import { ANCHO_ESCRITORIO, colors, font, radius } from '../../theme/tokens';
import { Carrusel } from '../../ui/carrusel';
import { Descripcion } from '../../ui/descripcion';
import { Galeria } from '../../ui/galeria';
import { Pantalla } from '../../ui/pantalla';
import { Paso } from '../../ui/paso';
import { Esqueleto, Pulsable } from '../../ui/movimiento';
import { Aviso, Boton, Envoltorio, Estrellas, PagaAlRecibir, Precio, Texto, Titulo } from '../../ui/primitivos';
import { SeccionResenas } from '../../ui/resenas';
import { useTema } from '../../lib/tema';
import { titulos } from '../../lib/seo';


export default function PantallaProducto() {
  useTema(); // se repinta al cambiar de modo
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width } = useWindowDimensions();
  const ancha = width >= 820;
  const barraFija = width < ANCHO_ESCRITORIO;
  const { anadir } = useCarrito();
  const { volar, expandir } = useVuelo();
  const { plazoDevolucionDias } = useTienda();
  const [p, setP] = useState<Ficha | null>(null);
  const [relacionados, setRelacionados] = useState<Producto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cantidad, setCantidad] = useState(1);
  // El envío de verdad (el mismo cálculo que el carrito: peso, mínimo por
  // paquete y si se puede regalar). Mientras llega, la tarifa base.
  const [envio, setEnvio] = useState<ResumenCarrito['envios'][number] | null>(null);

  // Transición compartida: si se llegó desde una tarjeta, su foto crece hasta
  // aquí y la foto grande se enseña cuando termina.
  const [transicion] = useState(() => tomarTransicion(id));
  const [heroVisible, setHeroVisible] = useState(!transicion);
  const hero = useRef<View>(null);
  const lanzada = useRef(false);
  const alColocarHero = () => {
    if (!transicion || lanzada.current) return;
    lanzada.current = true;
    const mostrar = () => setHeroVisible(true);
    // Por si algo falla: nunca se queda escondida
    setTimeout(mostrar, 1200);
    requestAnimationFrame(() => {
      void medir(hero).then((c) => (c ? expandir(transicion.desde, { ...c, h: c.w }, transicion.imagen, mostrar) : mostrar()));
    });
  };

  useEffect(() => {
    setP(null);
    setCantidad(1);
    setRelacionados(null);
    api.ficha(id).then(
      (f) => {
        setP(f);
        capturar('ver_producto', { categoria: f.categoria.id, precio: f.precioCent / 100 });
        // De su misma subcategoría si la tiene (más parecidos que toda la categoría)
        api
          .productos(f.subcategoria ? { categoria: f.categoria.id, subcategoria: f.subcategoria.id } : { categoria: f.categoria.id })
          .then((r) => setRelacionados(r.productos.filter((x) => x.id !== f.id).slice(0, 12)))
          .catch(() => setRelacionados([]));
      },
      (e: Error) => setError(e.message),
    );
  }, [id]);

  const fichaId = p?.id;
  useEffect(() => {
    setEnvio(null);
    if (!fichaId) return;
    let vigente = true;
    const t = setTimeout(() => {
      api
        .carrito([{ productoId: fichaId, cantidad }])
        .then((r) => vigente && setEnvio(r.envios[0] ?? null))
        .catch(() => undefined);
    }, 250);
    return () => {
      vigente = false;
      clearTimeout(t);
    };
  }, [fichaId, cantidad]);

  if (error) {
    return (
      <Pantalla atras>
        <Envoltorio estilo={{ paddingVertical: 32 }}>
          <Aviso tipo="error">{error}</Aviso>
        </Envoltorio>
      </Pantalla>
    );
  }

  // La foto grande: mientras carga, la de la tarjeta (o un esqueleto)
  const fotoGrande = (
    <View ref={hero} collapsable={false} onLayout={alColocarHero} style={{ width: ancha ? '52%' : '100%', opacity: heroVisible ? 1 : 0 }}>
      {p ? (
        <View>
          <Galeria prioritaria imagenes={p.imagenes} color={p.categoria.color} categoriaId={p.categoria.id} nombre={p.nombre} />
          {p.descuentoPct ? (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: 14,
                left: 14,
                backgroundColor: colors.rojo,
                borderRadius: 10,
                paddingHorizontal: 12,
                paddingVertical: 6,
                transform: [{ rotate: '-5deg' }],
                shadowColor: '#000',
                shadowOpacity: 0.2,
                shadowRadius: 8,
                shadowOffset: { width: 0, height: 4 },
                elevation: 4,
              }}
            >
              <Text style={{ fontFamily: font.titulo, fontSize: 20, color: colors.blancoFijo, letterSpacing: -0.5 }}>−{p.descuentoPct} %</Text>
            </View>
          ) : null}
        </View>
      ) : transicion ? (
        <View style={{ aspectRatio: 1, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: colors.blancoFijo }}>
          <Image source={{ uri: transicion.imagen }} style={{ flex: 1 }} resizeMode="contain" />
        </View>
      ) : (
        <View style={{ aspectRatio: 1 }}>
          <Esqueleto alto="100%" radio={radius.xl} />
        </View>
      )}
    </View>
  );

  if (!p) {
    return (
      <Pantalla atras>
        <Envoltorio estilo={{ paddingVertical: 20, gap: 24 }}>
          <Esqueleto alto={14} ancho={180} radio={7} />
          <View style={{ flexDirection: ancha ? 'row' : 'column', gap: ancha ? 40 : 22, alignItems: 'flex-start' }}>
            {fotoGrande}
            <View style={{ flex: 1, width: '100%', gap: 14 }}>
              <Esqueleto alto={30} ancho="90%" radio={8} />
              <Esqueleto alto={30} ancho="60%" radio={8} />
              <Esqueleto alto={16} ancho={140} radio={8} />
              <Esqueleto alto={46} ancho={180} radio={10} />
              <Esqueleto alto={84} radio={20} />
            </View>
          </View>
        </Envoltorio>
      </Pantalla>
    );
  }

  const total = p.precioCent * cantidad;
  const desde = enDiasLaborables(p.plazo.min);
  const hasta = enDiasLaborables(p.plazo.max);

  const alCarrito = (irAlCarrito: boolean) => {
    anadir(p.id, cantidad);
    capturar('anadir_carrito', { categoria: p.categoria.id, cantidad });
    if (irAlCarrito) {
      router.push('/carrito');
      return;
    }
    const foto = p.imagenes[0] ?? p.imagen;
    void medir(hero).then((c) => volar(c ? { ...c, h: c.w } : null, foto ? urlImagen(foto) : null));
  };

  const etiquetaAnadir = cantidad > 1 ? `Añadir ${cantidad} · ${euros(total)}` : 'Añadir al carrito';

  return (
    <View style={{ flex: 1 }}>
      <Pantalla atras titulo={titulos.producto(p.nombre, p.precioCent)}>
        <Envoltorio estilo={{ paddingVertical: 20, gap: 24 }}>
          <Text style={{ fontFamily: font.texto, fontSize: 14, color: colors.apagado }}>
            <Link href="/">Inicio</Link> › <Link href={`/categoria/${p.categoria.id}`}>{p.categoria.nombre}</Link>
            {p.subcategoria ? (
              <>
                {' › '}
                <Link href={`/categoria/${p.subcategoria.id}`}>{p.subcategoria.nombre}</Link>
              </>
            ) : null}
          </Text>
          <View style={{ flexDirection: ancha ? 'row' : 'column', gap: ancha ? 40 : 22, alignItems: 'flex-start' }}>
            {fotoGrande}
            <Animated.View entering={FadeInDown.duration(380).delay(transicion ? 160 : 0)} style={{ flex: 1, width: '100%', gap: 14 }}>
              {p.masVendido || p.pagoAlRecibir ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {p.masVendido ? (
                    <View style={{ backgroundColor: colors.amarillo, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }} accessibilityLabel="Más vendido">
                      <Text style={{ fontFamily: font.semi, fontSize: 12, color: colors.negro }}>🏆 Top ventas en {p.subcategoria?.nombre ?? p.categoria.nombre}</Text>
                    </View>
                  ) : null}
                  {p.pagoAlRecibir ? <PagaAlRecibir /> : null}
                </View>
              ) : null}
              <Titulo estilo={{ fontSize: 30, lineHeight: 33, letterSpacing: -0.8 }}>{p.nombre}</Titulo>
              {p.opiniones > 0 ? (
                <Estrellas valor={p.valoracion} opiniones={p.opiniones} />
              ) : (
                <Texto apagado estilo={{ fontSize: 13 }}>
                  Sin opiniones todavía
                </Texto>
              )}
              <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <Precio cent={p.precioCent} antes={p.antesCent} tamano={42} />
                {p.antesCent ? (
                  <View style={{ backgroundColor: 'rgba(232,38,28,0.12)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
                    <Text style={{ color: colors.rojo, fontFamily: font.semi, fontSize: 13 }}>Ahorras {euros(p.antesCent - p.precioCent)}</Text>
                  </View>
                ) : null}
              </View>
              <Texto apagado estilo={{ fontSize: 13, marginTop: -8 }}>
                IVA incluido
              </Texto>
              {p.opciones.length > 1 ? (
                <View style={{ gap: 6 }}>
                  <Texto apagado estilo={{ fontSize: 13 }}>
                    Opción: <Text style={{ fontFamily: font.semi, color: colors.tinta }}>{p.opcion ?? 'Única'}</Text>
                  </Texto>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {p.opciones.map((o) => {
                      const elegida = o.id === p.id;
                      return (
                        <Pressable
                          key={o.id}
                          accessibilityRole="radio"
                          accessibilityLabel={`${o.opcion ?? 'Única'}, ${euros(o.precioCent)}${o.disponible ? '' : ', agotada'}`}
                          accessibilityState={{ checked: elegida, disabled: !o.disponible }}
                          disabled={!o.disponible || elegida}
                          onPress={() => router.replace(`/producto/${o.slug ?? o.id}`)}
                          style={{
                            minHeight: 48,
                            paddingVertical: 6,
                            paddingLeft: o.imagen ? 6 : 14,
                            paddingRight: 14,
                            borderRadius: radius.pill,
                            borderWidth: elegida ? 2 : 1,
                            backgroundColor: colors.superficie,
                            borderColor: elegida ? colors.tinta : colors.linea,
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 8,
                            opacity: o.disponible ? 1 : 0.45,
                          }}
                        >
                          {o.imagen ? (
                            <Image source={{ uri: urlImagen(o.imagen) }} style={{ width: 36, height: 36, borderRadius: 4 }} resizeMode="contain" />
                          ) : null}
                          <View>
                            <Text style={{ fontFamily: elegida ? font.semi : font.texto, color: colors.tinta, textDecorationLine: o.disponible ? 'none' : 'line-through' }}>
                              {o.opcion ?? 'Única'}
                            </Text>
                            {o.precioCent !== p.precioCent || !o.disponible ? (
                              <Text style={{ fontFamily: font.texto, fontSize: 12, color: colors.apagado }}>
                                {o.disponible ? euros(o.precioCent) : 'Agotada'}
                              </Text>
                            ) : null}
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : null}

              {p.disponible ? (
                <>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                    <Texto apagado estilo={{ fontSize: 13 }}>
                      Cantidad
                    </Texto>
                    <Paso valor={cantidad} cambiar={setCantidad} max={Math.max(1, p.maxCantidad)} />
                    {cantidad > 1 ? (
                      <Text style={{ fontFamily: font.texto, fontSize: 15, color: colors.tinta }} accessibilityLiveRegion="polite">
                        Total <Text style={{ fontFamily: font.titulo, fontSize: 20 }}>{euros(total)}</Text>
                        <Text style={{ color: colors.apagado, fontSize: 13 }}>
                          {'  '}({cantidad} × {euros(p.precioCent)})
                        </Text>
                      </Text>
                    ) : null}
                  </View>
                  {cantidad >= p.maxCantidad && p.maxCantidad < 10 ? (
                    <Texto apagado estilo={{ fontSize: 13 }}>
                      Solo quedan {p.maxCantidad} unidades.
                    </Texto>
                  ) : null}
                  {barraFija ? null : (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                      <Boton onPress={() => alCarrito(false)}>{etiquetaAnadir}</Boton>
                      <Boton variante="oscuro" onPress={() => alCarrito(true)}>
                        Comprar ya
                      </Boton>
                    </View>
                  )}
                </>
              ) : (
                <Aviso>Agotado por ahora. Vuelve en unos días.</Aviso>
              )}
              <View style={{ backgroundColor: colors.superficie, borderRadius: 20, borderWidth: 1, borderColor: colors.linea, padding: 16, gap: 10 }}>
                <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                  <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.amarillo, alignItems: 'center', justifyContent: 'center' }}>
                    <Truck size={20} color={colors.negro} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Texto>
                      Llega entre el <Text style={{ fontFamily: font.tituloBold }}>{fechaCorta(desde)}</Text> y el{' '}
                      <Text style={{ fontFamily: font.tituloBold }}>{fechaCorta(hasta)}</Text>
                    </Texto>
                    <Texto apagado estilo={{ fontSize: 13 }}>
                      {textoEnvio(envio, p.envio)}
                    </Texto>
                  </View>
                </View>
                <View style={{ height: 1, backgroundColor: colors.linea }} />
                <View style={{ gap: 4 }}>
                  {[
                    ...(p.pagoAlRecibir ? ['💶 Paga cuando lo recibas: en el checkout, elige «Paga al recibir».'] : []),
                    `↩️ Devolución durante ${plazoDevolucionDias} días.`,
                    '🛡️ Te devolvemos el dinero si no llega.',
                    '📍 Seguimiento del envío desde que sale del almacén.',
                  ].map((t) => (
                    <Texto key={t} estilo={{ fontSize: 14 }}>
                      {t}
                    </Texto>
                  ))}
                  <Link href="/devoluciones" style={{ color: colors.apagado, textDecorationLine: 'underline', fontSize: 14, marginTop: 2 }}>
                    Cómo funcionan las devoluciones
                  </Link>
                </View>
              </View>
            </Animated.View>
          </View>
          {p.descripcionBloques.length ? (
            <View style={{ gap: 12, maxWidth: 820 }}>
              <Titulo nivel={2}>Descripción</Titulo>
              <Descripcion bloques={p.descripcionBloques} />
            </View>
          ) : null}
          <SeccionResenas productoId={p.id} />
        </Envoltorio>
        {relacionados === null || relacionados.length ? (
          <View style={{ width: '100%', maxWidth: 1240, alignSelf: 'center', paddingBottom: 24 }}>
            <Carrusel
              titulo="También te puede gustar"
              sub={`Más en ${p.subcategoria?.nombre ?? p.categoria.nombre}`}
              productos={relacionados}
              verTodo={`/categoria/${p.categoria.id}`}
            />
          </View>
        ) : null}
        {/* Hueco para la barra fija */}
        {barraFija && p.disponible ? <View style={{ height: 40 }} /> : null}
      </Pantalla>
      {barraFija && p.disponible ? <BarraCompra etiqueta={etiquetaAnadir} alAnadir={() => alCarrito(false)} alComprar={() => alCarrito(true)} /> : null}
    </View>
  );
}

/** Barra fija de abajo (móvil): carrito, "Añadir al carrito" y "Comprar ya". */
function BarraCompra({ etiqueta, alAnadir, alComprar }: { etiqueta: string; alAnadir: () => void; alComprar: () => void }) {
  const { bottom } = useSafeAreaInsets();
  const { unidades } = useCarrito();
  const { registrarCarrito, rebote } = useVuelo();
  const ref = useRef<View>(null);
  useEffect(() => registrarCarrito(ref), [registrarCarrito]);
  const bote = useAnimatedStyle(() => ({ transform: [{ scale: rebote.value }] }));
  return (
    <View
      style={[
        {
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          paddingHorizontal: 12,
          paddingTop: 10,
          paddingBottom: Math.max(bottom, 10),
          flexDirection: 'row',
          gap: 8,
          alignItems: 'center',
          backgroundColor: colors.barra,
          borderTopWidth: 1,
          borderTopColor: colors.linea,
        },
        Platform.OS === 'web' ? ({ backdropFilter: 'blur(18px) saturate(1.6)', WebkitBackdropFilter: 'blur(18px) saturate(1.6)' } as object) : null,
      ]}
    >
      <Link href="/carrito" asChild>
        <Pulsable
          accessibilityRole="link"
          accessibilityLabel={`Carrito, ${unidades} productos`}
          escala={0.9}
          estilo={{ width: 50, height: 50, borderRadius: 25, borderWidth: 1, borderColor: colors.linea, backgroundColor: colors.superficie, alignItems: 'center', justifyContent: 'center' }}
        >
          <View ref={ref} collapsable={false}>
            <ShoppingCart size={22} color={colors.tinta} />
          </View>
          {unidades ? (
            <Animated.View
              style={[
                { position: 'absolute', top: -2, right: -2, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 4, backgroundColor: colors.rojo, alignItems: 'center', justifyContent: 'center' },
                bote,
              ]}
            >
              <Text style={{ fontFamily: font.semi, fontSize: 11, color: colors.blancoFijo }}>{unidades}</Text>
            </Animated.View>
          ) : null}
        </Pulsable>
      </Link>
      <Pulsable onPress={alAnadir} accessibilityRole="button" estilo={{ flex: 1.3, height: 50, borderRadius: 25, backgroundColor: colors.amarillo, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 }}>
        <Text numberOfLines={1} style={{ fontFamily: font.semi, fontSize: 15, color: colors.negro }}>
          {etiqueta}
        </Text>
      </Pulsable>
      <Pulsable onPress={alComprar} accessibilityRole="button" estilo={{ flex: 1, height: 50, borderRadius: 25, backgroundColor: colors.tinta, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 }}>
        <Text numberOfLines={1} style={{ fontFamily: font.semi, fontSize: 15, color: colors.fondo }}>
          Comprar ya
        </Text>
      </Pulsable>
    </View>
  );
}

/**
 * Lo que se dice del envío en la ficha. Sale del mismo cálculo que el carrito
 * (`envio`): solo dice "gratis" si el carrito lo va a dar gratis. Mientras
 * llega, la tarifa base sin prometer nada.
 */
function textoEnvio(
  envio: ResumenCarrito['envios'][number] | null,
  base: { envioCent: number; envioGratisDesdeCent: number },
): string {
  if (!envio) return `Envío a la península desde ${euros(base.envioCent)}, según peso.`;
  if (envio.envioCent === 0) return 'Envío gratis a la península.';
  const precio = `Envío a la península: ${euros(envio.envioCent)}.`;
  if (envio.faltaParaEnvioGratisCent > 0) return `${precio} Gratis a partir de ${euros(envio.envioGratisDesdeCent)} por paquete.`;
  return envio.nota ? `${precio} ${envio.nota}` : precio;
}
