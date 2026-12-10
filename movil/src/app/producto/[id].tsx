// Ficha de producto: precio, opciones (color, talla...), cantidad, fechas de
// entrega y "Más en la categoría".
import { Link, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { capturar } from '../../lib/analytics';
import { api, Ficha, Producto, urlImagen } from '../../lib/api';
import { useCarrito } from '../../lib/carrito';
import { useTienda } from '../../lib/tienda';
import { enDiasLaborables, euros, fechaCorta } from '../../lib/dinero';
import { colors, font, radius } from '../../theme/tokens';
import { Descripcion } from '../../ui/descripcion';
import { Galeria } from '../../ui/galeria';
import { Cuadricula } from '../../ui/cuadricula';
import { Pantalla } from '../../ui/pantalla';
import { Paso } from '../../ui/paso';
import { Aviso, Boton, Cargando, Envoltorio, Estrellas, MasVendido, PagaAlRecibir, Precio, Texto, Titulo } from '../../ui/primitivos';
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
        // De su misma subcategoría si la tiene (más parecidos que toda la categoría)
        api
          .productos(f.subcategoria ? { categoria: f.categoria.id, subcategoria: f.subcategoria.id } : { categoria: f.categoria.id })
          .then((r) => setRelacionados(r.productos.filter((x) => x.id !== f.id)));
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

  const total = p.precioCent * cantidad;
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
            <Galeria imagenes={p.imagenes} color={p.categoria.color} categoriaId={p.categoria.id} descuentoPct={p.descuentoPct} nombre={p.nombre} />
          </View>

          <View style={{ flex: 1, width: '100%', gap: 14 }}>
            {p.masVendido || p.pagoAlRecibir ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {p.masVendido ? <MasVendido /> : null}
                {p.pagoAlRecibir ? <PagaAlRecibir /> : null}
              </View>
            ) : null}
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
                        onPress={() => router.replace(`/producto/${o.id}`)}
                        style={{
                          minHeight: 48,
                          paddingVertical: 6,
                          paddingLeft: o.imagen ? 6 : 14,
                          paddingRight: 14,
                          borderRadius: radius.sm,
                          borderWidth: elegida ? 2 : 1,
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
                      <Text style={{ color: colors.apagado, fontSize: 13 }}>  ({cantidad} × {euros(p.precioCent)})</Text>
                    </Text>
                  ) : null}
                </View>
                {cantidad >= p.maxCantidad && p.maxCantidad < 10 ? (
                  <Texto apagado estilo={{ fontSize: 13 }}>
                    Solo quedan {p.maxCantidad} unidades.
                  </Texto>
                ) : null}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                  <Boton onPress={() => alCarrito(false)}>{cantidad > 1 ? `Añadir ${cantidad} al carrito · ${euros(total)}` : 'Añadir al carrito'}</Boton>
                  <Boton variante="oscuro" onPress={() => alCarrito(true)}>
                    Comprar ya
                  </Boton>
                </View>
              </>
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
                {total >= p.envio.envioGratisDesdeCent
                  ? 'Envío gratis.'
                  : `Envío: ${euros(p.envio.envioCent)}. Gratis a partir de ${euros(p.envio.envioGratisDesdeCent)}.`}
              </Texto>
            </View>
            <View style={{ gap: 4 }}>
              {[
                ...(p.pagoAlRecibir ? ['Paga cuando lo recibas: en el checkout, elige «Paga al recibir».'] : []),
                `Devolución durante ${plazoDevolucionDias} días.`,
                'Te devolvemos el dinero si no llega.',
                'Seguimiento del envío desde que sale del almacén.',
              ].map((t) => (
                <Texto key={t}>• {t}</Texto>
              ))}
              <Link href="/devoluciones" style={{ color: colors.apagado, textDecorationLine: 'underline', fontSize: 14 }}>
                Cómo funcionan las devoluciones
              </Link>
            </View>
          </View>
        </View>

        {p.descripcionBloques.length ? (
          <View style={{ gap: 12, maxWidth: 820 }}>
            <Titulo nivel={2}>Descripción</Titulo>
            <Descripcion bloques={p.descripcionBloques} />
          </View>
        ) : null}

        <SeccionResenas productoId={p.id} />

        {relacionados.length ? (
          <View style={{ gap: 16, marginTop: 24 }}>
            <Titulo nivel={2}>Más en {p.subcategoria?.nombre ?? p.categoria.nombre}</Titulo>
            <Cuadricula productos={relacionados.slice(0, 8)} />
          </View>
        ) : null}
      </Envoltorio>
    </Pantalla>
  );
}
