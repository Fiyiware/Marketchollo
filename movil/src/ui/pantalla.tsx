// Esqueleto de cada pantalla: cabecera fija arriba y contenido con scroll.
import { ReactNode } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { colors } from '../theme/tokens';
import { Cabecera } from './cabecera';
import { Pie } from './pie';

export function Pantalla({
  children,
  atras,
  alRefrescar,
  refrescando = false,
  sinPie,
}: {
  children: ReactNode;
  atras?: boolean;
  alRefrescar?: () => void;
  refrescando?: boolean;
  sinPie?: boolean;
}) {
  return (
    <View style={{ flex: 1, backgroundColor: colors.fondo }}>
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
