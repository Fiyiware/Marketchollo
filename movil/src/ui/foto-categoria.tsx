// Foto de una categoría (pantalla Categorías): la imagen principal de su
// producto más vendido, recortada en cuadrado (cover) sobre un fondo suave.
// Si no hay foto, o no carga ninguna (la principal ni sus alternativas), se
// queda el icono de siempre sobre el color de la categoría.
// La elige el servidor (estable y cacheada, ver backend fotos-categoria.ts) y
// llega en tamaño mini (?v=m). En la web se pide al acercarse a la pantalla.
import { useEffect, useRef, useState } from 'react';
import { Image, View } from 'react-native';
import { urlImagen } from '../lib/api';
import { colors } from '../theme/tokens';
import { useCerca } from './arte';
import { ICONO_CATEGORIA } from './iconos';

interface Props {
  id: string;
  color: string;
  imagen?: string | null;
  alternativas?: string[];
  tamano?: number;
  radio?: number;
}

export function FotoCategoria({ id, color, imagen, alternativas, tamano = 64, radio = 12 }: Props) {
  const candidatas = [imagen, ...(alternativas ?? [])].filter((u): u is string => !!u);
  const clave = candidatas.join('|');
  const [fallos, setFallos] = useState(0);
  useEffect(() => setFallos(0), [clave]);
  const actual = candidatas[fallos] ?? null;
  const caja = useRef<View>(null);
  const cerca = useCerca(caja);
  const Icono = ICONO_CATEGORIA[id] ?? ICONO_CATEGORIA.otros;

  return (
    <View
      ref={caja}
      // Decorativa: el nombre de la categoría ya va al lado
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: tamano,
        height: tamano,
        borderRadius: radio,
        overflow: 'hidden',
        // Mientras carga, el fondo suave del tema; sin foto, el color de la categoría
        backgroundColor: actual ? colors.suave : color,
        borderWidth: actual ? 1 : 0,
        borderColor: colors.linea,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {actual ? (
        cerca ? (
          <Image
            key={actual}
            source={{ uri: urlImagen(actual) }}
            onError={() => setFallos((n) => n + 1)}
            resizeMode="cover"
            style={{ width: '100%', height: '100%' }}
          />
        ) : null
      ) : (
        <Icono size={Math.round(tamano / 2)} color={colors.negro} strokeWidth={1.75} />
      )}
    </View>
  );
}
