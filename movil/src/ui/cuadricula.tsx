// Cuadrícula de productos que se adapta al ancho: 2 columnas en el móvil y
// tantas de ~210 px como quepan en la web.
import { useState } from 'react';
import { View } from 'react-native';
import type { Producto } from '../lib/api';
import { TarjetaProducto } from './tarjeta-producto';

const HUECO = 12;

export function Cuadricula({ productos }: { productos: Producto[] }) {
  const [ancho, setAncho] = useState(0);
  const columnas = Math.max(2, Math.floor((ancho + HUECO) / (200 + HUECO)));
  const anchoTarjeta = ancho ? (ancho - HUECO * (columnas - 1)) / columnas : undefined;
  return (
    <View
      onLayout={(e) => setAncho(e.nativeEvent.layout.width)}
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: HUECO }}
    >
      {anchoTarjeta ? productos.map((p) => <TarjetaProducto key={p.id} p={p} ancho={anchoTarjeta} />) : null}
    </View>
  );
}
