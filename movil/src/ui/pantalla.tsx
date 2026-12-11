// Esqueleto de cada pantalla: cabecera fija arriba y contenido con scroll.
import { ReactNode } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { colors } from '../theme/tokens';
import { Cabecera } from './cabecera';
import { Pie } from './pie';
import { TituloPagina } from './titulo-pagina';

export function Pantalla({
  children,
  atras,
  alRefrescar,
  refrescando = false,
  sinPie,
  titulo,
  noIndexar,
}: {
  children: ReactNode;
  // Título de la pestaña del navegador (lib/seo.ts)
  titulo?: string;
  noIndexar?: boolean;
  atras?: boolean;
  alRefrescar?: () => void;
  refrescando?: boolean;
  sinPie?: boolean;
}) {
  return (
    <View style={{ flex: 1, backgroundColor: colors.fondo }}>
      {titulo ? <TituloPagina titulo={titulo} noIndexar={noIndexar} /> : null}
      <Cabecera atras={atras} />
      <ScrollView
        contentContainerStyle={{ flexGrow: 1 }}
        refreshControl={alRefrescar ? <RefreshControl refreshing={refrescando} onRefresh={alRefrescar} /> : undefined}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ flexGrow: 1 }}>{children}</View>
        {sinPie ? null : <Pie />}
      </ScrollView>
    </View>
  );
}
