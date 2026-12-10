// Portada: banda amarilla de chollos del día con cuenta atrás, categorías y
// lo más vendido. Como el prototipo.
import { Link } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { api, Categoria, Producto } from '../../lib/api';
import { euros } from '../../lib/dinero';
import { envioMasBarato, useTienda } from '../../lib/tienda';
import { colors, font, radius } from '../../theme/tokens';
import { Arte } from '../../ui/arte';
import { Cuadricula } from '../../ui/cuadricula';
import { Pantalla } from '../../ui/pantalla';
import { Aviso, Cargando, Envoltorio, Texto, Titulo } from '../../ui/primitivos';
import { TarjetaProducto } from '../../ui/tarjeta-producto';

function CuentaAtras() {
  const calcular = () => {
    const ahora = new Date();
    const fin = new Date(ahora);
    fin.setHours(24, 0, 0, 0);
    const s = Math.floor((fin.getTime() - ahora.getTime()) / 1000);
    return [s / 3600, (s / 60) % 60, s % 60].map((x) => String(Math.floor(x)).padStart(2, '0')).join(':');
  };
  const [t, setT] = useState(calcular);
  useEffect(() => {
    const i = setInterval(() => setT(calcular()), 1000);
    return () => clearInterval(i);
  }, []);
  return (
    <View>
      <Text style={{ fontFamily: font.titulo, fontSize: 34, color: colors.tinta, fontVariant: ['tabular-nums'] }}>{t}</Text>
      <Text style={{ fontFamily: font.medio, fontSize: 14, color: colors.tinta }}>para que acaben las ofertas de hoy</Text>
    </View>
  );
}

export default function Inicio() {
  const [datos, setDatos] = useState<{ chollos: Producto[]; masVendidos: Producto[]; categorias: Categoria[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refrescando, setRefrescando] = useState(false);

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

  const maxDescuento = datos?.chollos[0]?.descuentoPct ?? 0;
  const tienda = useTienda();
  const envio = envioMasBarato(tienda);

  return (
    <Pantalla alRefrescar={refrescar} refrescando={refrescando}>
      <View style={{ backgroundColor: colors.amarillo, paddingVertical: 32 }}>
        <Envoltorio estilo={{ gap: 20 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16 }}>
            <View style={{ maxWidth: 560, flexShrink: 1, gap: 8 }}>
              <Titulo estilo={{ fontSize: 40, lineHeight: 42 }}>Chollos del día</Titulo>
              <Texto>
                {maxDescuento ? `Hasta un ${maxDescuento} % menos en todas las categorías. ` : ''}
                Cada producto sale de un almacén en España y llega en 24–72 horas.
              </Texto>
              {tienda.pagos.contraReembolso ? (
                <View
                  style={{ alignSelf: 'flex-start', backgroundColor: colors.tinta, borderRadius: radius.sm, paddingHorizontal: 12, paddingVertical: 8 }}
                >
                  <Text style={{ fontFamily: font.semi, fontSize: 15, color: colors.amarillo }}>
                    💶 Paga cuando lo recibas: al repartidor, sin tarjeta
                  </Text>
                </View>
              ) : null}
            </View>
            <CuentaAtras />
          </View>
          {datos ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>
              {datos.chollos.map((p) => (
                <TarjetaProducto key={p.id} p={p} ancho={220} />
              ))}
            </ScrollView>
          ) : error ? (
            <Aviso tipo="error">{error}</Aviso>
          ) : (
            <Cargando />
          )}
        </Envoltorio>
      </View>

      {datos ? (
        <>
          <Envoltorio estilo={{ paddingVertical: 32, gap: 20 }}>
            <Titulo nivel={2}>Explora por categoría</Titulo>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              {datos.categorias.map((c) => (
                <Link key={c.id} href={`/categoria/${c.id}`} asChild>
                  <Pressable
                    accessibilityRole="link"
                    style={{ width: 150, flexGrow: 1, maxWidth: 220, borderRadius: radius.md, borderWidth: 1, borderColor: colors.linea, overflow: 'hidden' }}
                  >
                    <Arte imagen={null} placeholder="icono" color={c.color} categoriaId={c.id} nombre={c.nombre} estilo={{ aspectRatio: 4 / 3 }} />
                    <View style={{ padding: 10 }}>
                      <Text style={{ fontFamily: font.semi, color: colors.tinta }}>{c.nombre}</Text>
                      <Text style={{ fontFamily: font.texto, fontSize: 13, color: colors.apagado }}>{c.productos} productos</Text>
                    </View>
                  </Pressable>
                </Link>
              ))}
            </View>
          </Envoltorio>

          <Envoltorio estilo={{ paddingBottom: 32, gap: 20 }}>
            <Titulo nivel={2}>Lo más vendido</Titulo>
            <Cuadricula productos={datos.masVendidos} />
          </Envoltorio>
        </>
      ) : null}

      <View style={{ backgroundColor: colors.suave, paddingVertical: 32 }}>
        <Envoltorio estilo={{ flexDirection: 'row', flexWrap: 'wrap', gap: 24 }}>
          {[
            [`Envío gratis desde ${euros(envio.envioGratisDesdeCent)}`, `Por debajo, ${euros(envio.envioCent)}. Cada almacén tiene su mínimo.`],
            ['Entrega en 24–72 horas', 'Sale de almacenes en España.'],
            [`Devolución en ${tienda.plazoDevolucionDias} días`, `Tienes ${tienda.plazoDevolucionDias} días desde que lo recibes.`],
            ['Pago protegido', 'Te devolvemos el dinero si el pedido no llega.'],
          ].map(([t, d]) => (
            <View key={t} style={{ minWidth: 220, flex: 1, borderLeftWidth: 4, borderLeftColor: colors.amarillo, paddingLeft: 14 }}>
              <Text style={{ fontFamily: font.tituloBold, fontSize: 18, color: colors.tinta }}>{t}</Text>
              <Texto apagado>{d}</Texto>
            </View>
          ))}
        </Envoltorio>
      </View>
    </Pantalla>
  );
}
