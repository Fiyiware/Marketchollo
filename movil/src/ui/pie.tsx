import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { api, Categoria } from '../lib/api';
import { useTienda } from '../lib/tienda';
import { minimoPagoAlRecibir } from '../lib/dinero';
import { colors, font } from '../theme/tokens';
import { Envoltorio } from './primitivos';

// Las categorías se piden una vez por visita (el pie sale en todas las pantallas)
let categoriasPie: Promise<Categoria[]> | null = null;

function useCategoriasPie() {
  const [cs, setCs] = useState<Categoria[]>([]);
  useEffect(() => {
    categoriasPie ??= api.categorias().catch(() => {
      categoriasPie = null;
      return [];
    });
    let vigente = true;
    void categoriasPie.then((r) => vigente && setCs(r));
    return () => {
      vigente = false;
    };
  }, []);
  return cs;
}

export function Pie() {
  const { plazoDevolucionDias, pagos } = useTienda();
  const categorias = useCategoriasPie();
  const estiloLinea = { color: '#cccccc', fontFamily: font.texto, fontSize: 14 } as const;
  return (
    <View style={{ backgroundColor: colors.negro, paddingVertical: 32, paddingBottom: 96 }}>
      <Envoltorio estilo={{ flexDirection: 'row', flexWrap: 'wrap', gap: 24 }}>
        <View style={{ minWidth: 200, flex: 1, gap: 4 }}>
          <Text style={{ color: colors.blancoFijo, fontFamily: font.semi, marginBottom: 4 }}>Marketchollo</Text>
          <Text style={estiloLinea}>Chollos seleccionados por Marketchollo, con envío a la península.</Text>
        </View>
        {categorias.length ? (
          <View style={{ minWidth: 200, flex: 1, gap: 4 }}>
            <Text style={{ color: colors.blancoFijo, fontFamily: font.semi, marginBottom: 4 }}>Categorías</Text>
            {categorias.map((c) => (
              <Link key={c.id} href={`/categoria/${c.id}`} style={estiloLinea}>
                {c.nombre}
              </Link>
            ))}
            <Link href="/categorias" style={estiloLinea}>
              Todas las categorías
            </Link>
          </View>
        ) : null}
        <View style={{ minWidth: 200, flex: 1, gap: 4 }}>
          <Text style={{ color: colors.blancoFijo, fontFamily: font.semi, marginBottom: 4 }}>Comprar</Text>
          <Text style={estiloLinea}>Envíos solo a la península (no Baleares, Canarias, Ceuta ni Melilla)</Text>
          <Link href="/devoluciones" style={estiloLinea}>
            Devoluciones en {plazoDevolucionDias} días
          </Link>
          <Link href="/devoluciones" style={estiloLinea}>
            Garantía legal de 3 años
          </Link>
          {pagos.contraReembolso ? <Text style={estiloLinea}>Paga cuando lo recibas{minimoPagoAlRecibir(pagos.reembolsoMinCent)}</Text> : null}
          {pagos.tarjeta ? <Text style={estiloLinea}>Pago seguro con tarjeta</Text> : null}
        </View>
        <View style={{ minWidth: 200, flex: 1, gap: 4 }}>
          <Text style={{ color: colors.blancoFijo, fontFamily: font.semi, marginBottom: 4 }}>Ayuda</Text>
          <Link href="/cuenta" style={estiloLinea}>
            Seguir mi pedido
          </Link>
          <Text style={estiloLinea}>hola@marketchollo.com</Text>
        </View>
      </Envoltorio>
    </View>
  );
}
