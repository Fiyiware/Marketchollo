import { useLocalSearchParams } from 'expo-router';
import { Listado } from '../ui/listado';

export default function Buscar() {
  const { q = '' } = useLocalSearchParams<{ q?: string }>();
  return <Listado key={q} titulo={q ? `Resultados para «${q}»` : 'Todos los productos'} q={q} />;
}
