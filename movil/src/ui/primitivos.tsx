import { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleProp, Text, TextStyle, View, ViewStyle } from 'react-native';
import { euros } from '../lib/dinero';
import { ANCHO_MAX, colors, font, radius } from '../theme/tokens';

/** Contenido centrado con el ancho máximo del prototipo. */
export function Envoltorio({ children, estilo }: { children: ReactNode; estilo?: StyleProp<ViewStyle> }) {
  return <View style={[{ width: '100%', maxWidth: ANCHO_MAX, alignSelf: 'center', paddingHorizontal: 16 }, estilo]}>{children}</View>;
}

export function Titulo({ children, nivel = 1, estilo }: { children: ReactNode; nivel?: 1 | 2 | 3; estilo?: StyleProp<TextStyle> }) {
  const tam = nivel === 1 ? 32 : nivel === 2 ? 24 : 18;
  return (
    // role + aria-level: en la web sale <h1>, <h2> o <h3> según el nivel (sin
    // aria-level, react-native-web pinta siempre <h1>). Un solo nivel 1 por página.
    <Text
      role="heading"
      aria-level={nivel}
      style={[{ fontFamily: nivel === 3 ? font.tituloBold : font.titulo, fontSize: tam, color: colors.tinta, letterSpacing: -0.5, lineHeight: tam * 1.1 }, estilo]}
    >
      {children}
    </Text>
  );
}

export function Texto({ children, apagado, estilo, lineas }: { children: ReactNode; apagado?: boolean; estilo?: StyleProp<TextStyle>; lineas?: number }) {
  return (
    <Text numberOfLines={lineas} style={[{ fontFamily: font.texto, fontSize: 15, lineHeight: 22, color: apagado ? colors.apagado : colors.tinta }, estilo]}>
      {children}
    </Text>
  );
}

type Variante = 'amarillo' | 'oscuro' | 'fantasma';

export function Boton({
  children,
  onPress,
  variante = 'amarillo',
  cargando,
  desactivado,
  estilo,
}: {
  children: ReactNode;
  onPress?: () => void;
  variante?: Variante;
  cargando?: boolean;
  desactivado?: boolean;
  estilo?: StyleProp<ViewStyle>;
}) {
  const fondo = variante === 'amarillo' ? colors.amarillo : variante === 'oscuro' ? colors.tinta : 'transparent';
  const tinta = variante === 'oscuro' ? colors.fondo : variante === 'amarillo' ? colors.negro : colors.tinta;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={desactivado || cargando}
      style={({ pressed }) => [
        {
          minHeight: 48,
          paddingHorizontal: 22,
          borderRadius: 999,
          backgroundColor: fondo,
          borderWidth: variante === 'fantasma' ? 1 : 0,
          borderColor: colors.linea,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: desactivado ? 0.5 : pressed ? 0.85 : 1,
          transform: [{ translateY: pressed ? 1 : 0 }],
        },
        estilo,
      ]}
    >
      {cargando ? (
        <ActivityIndicator color={tinta} />
      ) : (
        <Text style={{ fontFamily: font.semi, fontSize: 16, color: tinta }}>{children}</Text>
      )}
    </Pressable>
  );
}

export function Precio({ cent, antes, tamano = 22 }: { cent: number; antes?: number | null; tamano?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap' }}>
      <Text style={{ fontFamily: font.titulo, fontSize: tamano, color: colors.tinta, letterSpacing: -0.4 }}>{euros(cent)}</Text>
      {antes ? (
        <Text style={{ fontFamily: font.texto, fontSize: 14, color: colors.apagado, textDecorationLine: 'line-through', marginLeft: 6 }}>
          {euros(antes)}
        </Text>
      ) : null}
    </View>
  );
}

export function Estrellas({ valor, opiniones }: { valor: number | null; opiniones?: number }) {
  if (valor === null) return null;
  const n = Math.round(valor);
  return (
    <Text style={{ fontSize: 13, fontFamily: font.texto, color: colors.apagado }} accessibilityLabel={`${valor} de 5`}>
      <Text style={{ color: colors.estrella, letterSpacing: 1 }}>{'★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n)}</Text>
      {opiniones !== undefined ? `  ${opiniones.toLocaleString('es-ES')}` : ''}
    </Text>
  );
}

export function Chip({ children, activo, onPress }: { children: ReactNode; activo?: boolean; onPress?: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: activo }}
      onPress={onPress}
      style={{
        height: 40,
        paddingHorizontal: 14,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: activo ? colors.tinta : colors.linea,
        backgroundColor: activo ? colors.tinta : colors.superficie,
        justifyContent: 'center',
      }}
    >
      <Text style={{ fontFamily: font.medio, fontSize: 14, color: activo ? colors.fondo : colors.tinta }}>{children}</Text>
    </Pressable>
  );
}

export function Cargando() {
  return (
    <View style={{ padding: 48, alignItems: 'center' }}>
      <ActivityIndicator color={colors.tinta} size="large" />
    </View>
  );
}

export function Aviso({ children, tipo = 'info' }: { children: ReactNode; tipo?: 'info' | 'error' }) {
  return (
    <View style={{ backgroundColor: tipo === 'error' ? '#fdecea' : colors.suave, borderRadius: radius.md, padding: 14 }}>
      <Text style={{ fontFamily: font.texto, fontSize: 15, color: tipo === 'error' ? colors.rojo : colors.tinta }}>{children}</Text>
    </View>
  );
}

/** Distintivo "Más vendido" (de los primeros de su categoría en los últimos 30 días). */
export function MasVendido({ pequeno }: { pequeno?: boolean }) {
  return (
    <View
      accessibilityLabel="Más vendido"
      style={{
        alignSelf: 'flex-start',
        backgroundColor: colors.negro,
        borderRadius: 4,
        paddingHorizontal: pequeno ? 6 : 8,
        paddingVertical: pequeno ? 2 : 3,
      }}
    >
      <Text style={{ fontFamily: font.semi, fontSize: pequeno ? 11 : 12, color: colors.amarillo, letterSpacing: 0.2 }}>Más vendido</Text>
    </View>
  );
}

/** Distintivo "Paga al recibir" (contra reembolso). */
export function PagaAlRecibir({ pequeno, texto = 'Paga al recibir' }: { pequeno?: boolean; texto?: string }) {
  return (
    <View
      accessibilityLabel={texto}
      style={{
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: 'rgba(31,138,76,0.12)',
        borderColor: colors.verde,
        borderWidth: 1,
        borderRadius: 4,
        paddingHorizontal: pequeno ? 6 : 8,
        paddingVertical: pequeno ? 2 : 3,
      }}
    >
      <Text style={{ fontSize: pequeno ? 11 : 12 }}>💶</Text>
      <Text style={{ fontFamily: font.semi, fontSize: pequeno ? 11 : 12, color: colors.verde, letterSpacing: 0.2 }}>{texto}</Text>
    </View>
  );
}
