// El carrito vive en el dispositivo: se puede llenar sin cuenta. Solo guarda
// qué productos y cuántos; precios, envío y stock los calcula siempre el
// servidor (POST /carrito/resumen), que es quien cobra.
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { LineaCarrito } from './api';
import { guardar, leer } from './almacen';

const CLAVE = 'mc-carrito';
const MAX = 10;

interface ContextoCarrito {
  lineas: LineaCarrito[];
  unidades: number;
  anadir: (productoId: string, cantidad?: number) => void;
  fijarCantidad: (productoId: string, cantidad: number) => void;
  quitar: (productoId: string) => void;
  vaciar: () => void;
}

const Ctx = createContext<ContextoCarrito | null>(null);

export function CarritoProvider({ children }: { children: ReactNode }) {
  const [lineas, setLineas] = useState<LineaCarrito[]>([]);
  const [cargado, setCargado] = useState(false);

  useEffect(() => {
    void leer<LineaCarrito[]>(CLAVE).then((l) => {
      if (Array.isArray(l)) setLineas(l);
      setCargado(true);
    });
  }, []);

  useEffect(() => {
    if (cargado) void guardar(CLAVE, lineas);
  }, [lineas, cargado]);

  const fijarCantidad = useCallback((productoId: string, cantidad: number) => {
    setLineas((ls) => {
      const c = Math.min(MAX, Math.max(0, Math.floor(cantidad)));
      if (c === 0) return ls.filter((l) => l.productoId !== productoId);
      return ls.some((l) => l.productoId === productoId)
        ? ls.map((l) => (l.productoId === productoId ? { ...l, cantidad: c } : l))
        : [...ls, { productoId, cantidad: c }];
    });
  }, []);

  const valor = useMemo<ContextoCarrito>(
    () => ({
      lineas,
      unidades: lineas.reduce((s, l) => s + l.cantidad, 0),
      anadir: (productoId, cantidad = 1) => {
        const actual = lineas.find((l) => l.productoId === productoId)?.cantidad ?? 0;
        fijarCantidad(productoId, actual + cantidad);
      },
      fijarCantidad,
      quitar: (productoId) => fijarCantidad(productoId, 0),
      vaciar: () => setLineas([]),
    }),
    [lineas, fijarCantidad],
  );

  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

export function useCarrito() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useCarrito fuera de CarritoProvider');
  return c;
}
