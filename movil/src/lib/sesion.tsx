// Sesión del cliente. El token se guarda en el dispositivo y se manda en cada
// llamada que lo necesita (pedidos). Mirar la tienda no requiere sesión.
//
// PENDIENTE (pendiente-produccion.md): en el móvil, guardar el token en
// expo-secure-store en vez de AsyncStorage.
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, Sesion } from './api';
import { guardar, leer } from './almacen';

const CLAVE = 'mc-sesion';

interface ContextoSesion {
  sesion: Sesion | null;
  cargando: boolean;
  entrar: (email: string, password: string) => Promise<void>;
  registrarse: (nombre: string, email: string, password: string) => Promise<void>;
  salir: () => void;
  /** Deja abierta una sesión que ya llega hecha (p. ej. tras cambiar la contraseña) */
  abrir: (s: Sesion) => void;
}

const Ctx = createContext<ContextoSesion | null>(null);

export function SesionProvider({ children }: { children: ReactNode }) {
  const [sesion, setSesion] = useState<Sesion | null>(null);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    void leer<Sesion>(CLAVE).then((s) => {
      setSesion(s);
      setCargando(false);
    });
  }, []);

  const fijar = useCallback((s: Sesion | null) => {
    setSesion(s);
    void guardar(CLAVE, s);
  }, []);

  const valor = useMemo<ContextoSesion>(
    () => ({
      sesion,
      cargando,
      entrar: async (email, password) => fijar(await api.login({ email, password })),
      registrarse: async (nombre, email, password) => fijar(await api.registro({ nombre, email, password })),
      salir: () => fijar(null),
      abrir: (s) => fijar(s),
    }),
    [sesion, cargando, fijar],
  );

  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

export function useSesion() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useSesion fuera de SesionProvider');
  return c;
}
