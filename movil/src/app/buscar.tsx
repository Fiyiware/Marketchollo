import { useLocalSearchParams } from 'expo-router';
import type { Orden } from '../lib/api';
import { titulos } from '../lib/seo';
import { Listado } from '../ui/listado';

// 'descuento' ya no existe en la tienda (sin tachado): los enlaces antiguos van a relevancia
const ORDENES: Orden[] = ['relevancia', 'precio_asc', 'precio_desc', 'valoracion', 'ventas'];

/** Búsqueda, y también los atajos del inicio (?orden=ventas, ?max=10). */
export default function Buscar() {
  const { q = '', orden, max, titulo } = useLocalSearchParams<{ q?: string; orden?: string; max?: string; titulo?: string }>();
  const o = ORDENES.includes(orden as Orden) ? (orden as Orden) : undefined;
  const m = Math.max(0, Math.min(1000, Number(max) || 0));
  const nombre = q ? `Resultados para «${q}»` : titulo ? titulo.slice(0, 60) : 'Todos los productos';
  return <Listado key={`${q}|${o}|${m}`} titulo={nombre} tituloPagina={titulos.buscar} q={q} ordenInicial={o} maxInicial={m} />;
}
