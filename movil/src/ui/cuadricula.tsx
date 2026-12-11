// Cuadrícula de productos que se adapta al ancho: 2 columnas en el móvil y
// tantas de ~210 px como quepan en la web. Las tarjetas entran escalonadas.
import { useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import type { Producto } from '../lib/api';
import { TarjetaEsqueleto } from './movimiento';
import { TarjetaProducto } from './tarjeta-producto';

const HUECO = 12;

function useColumnas() {
  const [ancho, setAncho] = useState(0);
  const columnas = Math.max(2, Math.floor((ancho + HUECO) / (200 + HUECO)));
  const anchoTarjeta = ancho ? (ancho - HUECO * (columnas - 1)) / columnas : undefined;
  return { setAncho, columnas, anchoTarjeta };
}

export function Cuadricula({ productos }: { productos: Producto[] }) {
  const { setAncho, anchoTarjeta } = useColumnas();
  return (
    <View onLayout={(e) => setAncho(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: HUECO }}>
      {anchoTarjeta
        ? productos.map((p, i) => (
            // Solo la primera tanda entra escalonada (las de "Ver más", sin esperar)
            <Animated.View key={p.id} entering={i < 12 ? FadeInDown.delay(Math.min(i, 8) * 45).duration(360) : undefined}>
              <TarjetaProducto p={p} ancho={anchoTarjeta} />
            </Animated.View>
          ))
        : null}
    </View>
  );
}

/** La misma cuadrícula, con tarjetas de esqueleto mientras carga. */
export function CuadriculaEsqueleto({ n = 6 }: { n?: number }) {
  const { setAncho, anchoTarjeta } = useColumnas();
  return (
    <View onLayout={(e) => setAncho(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: HUECO }}>
      {anchoTarjeta ? Array.from({ length: n }, (_, i) => <TarjetaEsqueleto key={i} ancho={anchoTarjeta} />) : null}
    </View>
  );
}
