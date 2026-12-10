import { Link } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import type { Producto } from '../lib/api';
import { colors, font, radius } from '../theme/tokens';
import { Arte } from './arte';
import { Estrellas, MasVendido, Precio } from './primitivos';

export function TarjetaProducto({ p, ancho }: { p: Producto; ancho?: number }) {
  return (
    // El ancho va en una caja aparte: Link con asChild no respeta los estilos
    // que son funciones, y las tarjetas salían cada una de un tamaño.
    <View style={{ width: ancho }}>
    <Link href={`/producto/${p.id}`} asChild>
      <Pressable
        accessibilityRole="link"
        style={{
          backgroundColor: colors.blanco,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: colors.linea,
          overflow: 'hidden',
        }}
      >
        <Arte imagen={p.imagen} alternativas={p.alternativas} color={p.categoria.color} categoriaId={p.categoria.id} descuentoPct={p.descuentoPct} nombre={p.nombre} />
        <View style={{ padding: 12, gap: 6 }}>
          {p.masVendido ? <MasVendido pequeno /> : null}
          <Text numberOfLines={2} style={{ fontFamily: font.medio, fontSize: 15, lineHeight: 20, color: colors.tinta, minHeight: 40 }}>
            {p.nombre}
          </Text>
          <Precio cent={p.precioCent} antes={p.antesCent} />
          <Estrellas valor={p.valoracion} opiniones={p.opiniones} />
          <Text style={{ fontFamily: font.texto, fontSize: 13, color: colors.verde }}>
            Llega en {p.plazo.min}–{p.plazo.max} días
          </Text>
        </View>
      </Pressable>
    </Link>
    </View>
  );
}
