// Ficha de producto: precio, opciones (color, talla...), cantidad, fechas de
// entrega y "Más en la categoría".
import { Link, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { capturar } from '../../lib/analytics';
import { api, Ficha, Producto } from '../../lib/api';
import { useCarrito } from '../../lib/carrito';
import { useTienda } from '../../lib/tienda';
import { enDiasLaborables, euros, fechaCorta } from '../../lib/dinero';
import { colors, font, radius } from '../../theme/tokens';
import { Arte } from '../../ui/arte';
import { Cuadricula } from '../../ui/cuadricula';
import { Pantalla } from '../../ui/pantalla';
import { Paso } from '../../ui/paso';
import { Aviso, Boton, Cargando, Envoltorio, Estrellas, MasVendido, Precio, Texto, Titulo } from '../../ui/primitivos';
import { SeccionResenas } from '../../ui/resenas';


export default function PantallaProducto() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width } = useWindowDimensions();
  const ancha = width >= 820;
  const { anadir } = useCarrito();
  const { plazoDevolucionDias } = useTienda();
  const [p, setP] = useState<Ficha | null>(null);
  const [relacionados, setRelacionados] = useState<Producto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [cantidad, setCantidad] = useState(1);
  const [anadido, setAnadido] = useState(false);

  useEffect(() => {
    setP(null);
    setCantidad(1);
    api.ficha(id).then(
      (f) => {
        setP(f);
        capturar('ver_producto', { categoria: f.categoria.id, precio: f.precioCent / 100 });
        api.productos({ categoria: f.categoria.id }).then((r) => setRelacionados(r.productos.filter((x) => x.id !== f.id)));
      },
      (e: Error) => setError(e.message),
    );
  }, [id]);

  if (error) {
    return (
      <Pantalla atras>
        <Envoltorio estilo={{ paddingVertical: 32 }}>
          <Aviso tipo="error">{error}</Aviso>
        </Envoltorio>
      </Pantalla>
    );
  }
  if (!p) {
    return (
      <Pantalla atras>
        <Cargando />
      </Pantalla>
    );
  }

  const desde = enDiasLaborables(p.plazo.min);
  const hasta = enDiasLaborables(p.plazo.max);

  const alCarrito = (irAlCarrito: boolean) => {
    anadir(p.id, cantidad);
    capturar('anadir_carrito', { categoria: p.categoria.id, cantidad });
    if (irAlCarrito) router.push('/carrito');
    else {
      setAnadido(true);
      setTimeout(() => setAnadido(false), 2600);
    }
  };

  return (
    <Pantalla atras>
      <Envoltorio estilo={{ paddingVertical: 24, gap: 24 }}>
        <Text style={{ fontFamily: font.texto, fontSize: 14, color: colors.apagado }}>
          <Link href="/">Inicio</Link> › <Link href={`/categoria/${p.categoria.id}`}>{p.categoria.nombre}</Link>
        </Text>

        <View style={{ flexDirection: ancha ? 'row' : 'column', gap: 32, alignItems: 'flex-start' }}>
          <View style={{ width: ancha ? '52%' : '100%' }}>
            <Arte imagen={p.imagen} color={p.categoria.color} categoriaId={p.categoria.id} descuentoPct={p.descuentoPct} nombre={p.nombre} radio={radius.lg} />
          </View>

          <View style={{ flex: 1, width: '100%', gap: 14 }}>
            {p.masVendido ? <MasVendido /> : null}
            <Titulo estilo={{ fontSize: 30, lineHeight: 34 }}>{p.nombre}</Titulo>
            {p.opiniones > 0 ? (
              <Estrellas valor={p.valoracion} opiniones={p.opiniones} />
            ) : (
              <Texto apagado estilo={{ fontSize: 13 }}>Sin opiniones todavía</Texto>
            )}
            <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 10 }}>
              <Precio cent={p.precioCent} antes={p.antesCent} tamano={42} />
              {p.antesCent ? (
                <Text style={{ color: colors.rojo, fontFamily: font.semi }}>Ahorras {euros(p.antesCent - p.precioCent)}</Text>
              ) : null}
            </View>
            <Texto apagado estilo={{ fontSize: 13 }}>
              IVA incluido
            </Texto>

            {p.opciones.length > 1 ? (
              <View style={{ gap: 6 }}>
                <Texto apagado estilo={{ fontSize: 13 }}>
                  Opción
                </Texto>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {p.opciones.map((o) => (
                    <Pressable
                      key={o.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: o.id === p.id, disabled: !o.disponible }}
                      disabled={!o.disponible}
                      onPress={() => router.replace(`/producto/${o.id}`)}
                      style={{
                        minHeight: 44,
                        paddingHorizontal: 16,
                        borderRadius: radius.sm,
                        borderWidth: o.id === p.id ? 2 : 1,
                        borderColor: o.id === p.id ? colors.tinta : colors.linea,
                        justifyContent: 'center',
                        opacity: o.disponible ? 1 : 0.4,
                      }}
                    >
                      <Text style={{ fontFamily: o.id === p.id ? font.semi : font.texto, color: colors.tinta }}>{o.opcion ?? 'Única'}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Texto apagado estilo={{ fontSize: 13 }}>
                Cantidad
              </Texto>
              <Paso valor={cantidad} cambiar={setCantidad} />
            </View>

            {p.disponible ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                <Boton onPress={() => alCarrito(false)}>Añadir al carrito</Boton>
                <Boton variante="oscuro" onPress={() => alCarrito(true)}>
                  Comprar ya
                </Boton>
              </View>
            ) : (
              <Aviso>Agotado por ahora. Vuelve en unos días.</Aviso>
            )}
            {anadido ? <Aviso>Añadido al carrito.</Aviso> : null}

            <View style={{ backgroundColor: colors.suave, borderRadius: radius.md, padding: 14, gap: 4 }}>
              <Texto>
                Llega entre el <Text style={{ fontFamily: font.tituloBold }}>{fechaCorta(desde)}</Text> y el{' '}
                <Text style={{ fontFamily: font.tituloBold }}>{fechaCorta(hasta)}</Text>.
              </Texto>
              <Texto>
                {p.precioCent >= p.envio.envioGratisDesdeCent
                  ? `Envío gratis. Lo envía ${p.envio.nombre}.`
                  : `Envío ${p.envio.nombre}: ${euros(p.envio.envioCent)}, gratis si tus productos de ${p.envio.nombre} suman ${euros(p.envio.envioGratisDesdeCent)}.`}
              </Texto>
            </View>
            <View style={{ gap: 4 }}>
              {[`Devolución durante ${plazoDevolucionDias} días.`, 'Te devolvemos el dinero si no llega.', 'Seguimiento del envío desde que sale del almacén.'].map((t) => (
                <Texto key={t}>• {t}</Texto>
              ))}
              <Link href="/devoluciones" style={{ color: colors.apagado, textDecorationLine: 'underline', fontSize: 14 }}>
                Cómo funcionan las devoluciones
              </Link>
            </View>
            {p.descripcion ? <Texto apagado>{p.descripcion}</Texto> : null}
          </View>
        </View>

        <SeccionResenas productoId={p.id} />

        {relacionados.length ? (
          <View style={{ gap: 16, marginTop: 24 }}>
            <Titulo nivel={2}>Más en {p.categoria.nombre}</Titulo>
            <Cuadricula productos={relacionados.slice(0, 8)} />
          </View>
        ) : null}
      </Envoltorio>
    </Pantalla>
  );
}
