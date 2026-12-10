// Datos de la tienda que cambian desde el panel sin publicar la app: envío de
// cada proveedor y plazo de devolución. Se piden una vez al abrir.
import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { api, Tienda } from './api';

// Mientras llega la respuesta (o si falla): los valores por defecto
const POR_DEFECTO: Tienda = {
  plazoDevolucionDias: 14,
  envios: [{ nombre: 'Dropea', envioCent: 399, envioGratisDesdeCent: 2900 }],
};

const Ctx = createContext<Tienda>(POR_DEFECTO);

export function TiendaProvider({ children }: { children: ReactNode }) {
  const [tienda, setTienda] = useState<Tienda>(POR_DEFECTO);
  useEffect(() => {
    api.tienda().then(
      (t) => setTienda(t.envios.length ? t : { ...t, envios: POR_DEFECTO.envios }),
      () => undefined,
    );
  }, []);
  return <Ctx.Provider value={tienda}>{children}</Ctx.Provider>;
}

export const useTienda = () => useContext(Ctx);

/** El envío gratis más fácil de conseguir (el mínimo más bajo). */
export function envioMasBarato(t: Tienda) {
  return t.envios.reduce((a, b) => (b.envioGratisDesdeCent < a.envioGratisDesdeCent ? b : a));
}
