// Modo claro / oscuro. Por defecto sigue al sistema; si el cliente lo cambia
// con el botón de la luna, se guarda en el dispositivo.
//
// Los componentes leen `colors` (theme/tokens) al pintarse. Aquí se cambia la
// paleta activa; las pantallas llaman a useTema() para volver a pintarse con
// la nueva al cambiar de modo (sin desmontar nada: no se pierde el scroll ni
// lo escrito). El checkout, la página del pedido y el panel
// van siempre en claro: no se rediseñan en este cambio.
import { usePathname } from 'expo-router';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform, useColorScheme, View } from 'react-native';
import { aplicarPaleta, colors, Modo } from '../theme/tokens';
import { guardar, leer } from './almacen';

const CLAVE = 'mc-tema';
const SIEMPRE_CLARO = /^\/(checkout|pedido|admin)(\/|$)/;

interface ContextoTema {
  modo: Modo;
  alternar: () => void;
}

const Ctx = createContext<ContextoTema>({ modo: 'claro', alternar: () => {} });

export function TemaProvider({ children }: { children: ReactNode }) {
  const sistema = useColorScheme();
  const ruta = usePathname();
  const [elegido, setElegido] = useState<Modo | null>(null);
  const [listo, setListo] = useState(false);

  useEffect(() => {
    void leer<Modo>(CLAVE).then((m) => {
      if (m === 'claro' || m === 'oscuro') setElegido(m);
      setListo(true);
    });
  }, []);

  const preferido: Modo = elegido ?? (sistema === 'dark' ? 'oscuro' : 'claro');
  const modo: Modo = SIEMPRE_CLARO.test(ruta) ? 'claro' : preferido;
  // Antes de pintar los hijos: así leen ya la paleta buena
  aplicarPaleta(modo);

  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.body.style.backgroundColor = colors.fondo;
      document.documentElement.style.colorScheme = modo === 'oscuro' ? 'dark' : 'light';
    }
  }, [modo]);

  const alternar = useCallback(() => {
    const nuevo: Modo = preferido === 'oscuro' ? 'claro' : 'oscuro';
    setElegido(nuevo);
    void guardar(CLAVE, nuevo);
  }, [preferido]);

  const valor = useMemo(() => ({ modo, alternar }), [modo, alternar]);
  if (!listo) return null;
  return (
    <Ctx.Provider value={valor}>
      <View style={{ flex: 1, backgroundColor: colors.fondo }}>
        {children}
      </View>
    </Ctx.Provider>
  );
}

/**
 * El modo activo. Llamarlo en una pantalla basta para que se vuelva a pintar
 * entera (con sus hijos) cuando cambia el modo.
 */
export function useTema() {
  return useContext(Ctx);
}
