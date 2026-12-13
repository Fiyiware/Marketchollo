// Datos de la tienda que cambian desde el panel sin publicar la app: tarifas
// de envío y plazo de devolución. Se piden una vez al abrir.
import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { api, Tienda } from './api';

// Mientras llega la respuesta (o si falla): los valores por defecto
const POR_DEFECTO: Tienda = {
  plazoDevolucionDias: 14,
  envios: [{ envioCent: 599, envioGratisDesdeCent: 4900 }],
  pagos: { tarjeta: false, contraReembolso: true, recargoReembolsoCent: 0, reembolsoMaxCent: 15000, reembolsoMinCent: 2490 },
};

const Ctx = createContext<Tienda>(POR_DEFECTO);

export function TiendaProvider({ children }: { children: ReactNode }) {
  const [tienda, setTienda] = useState<Tienda>(POR_DEFECTO);
  useEffect(() => {
    api.tienda().then(
      (t) => setTienda({ ...POR_DEFECTO, ...t, envios: t.envios.length ? t.envios : POR_DEFECTO.envios }),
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
