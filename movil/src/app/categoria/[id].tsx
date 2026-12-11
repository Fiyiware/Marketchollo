import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { api, Categoria } from '../../lib/api';
import { titulos } from '../../lib/seo';
import { Listado } from '../../ui/listado';

// /categoria/{id}: una categoría principal o una subcategoría (/categoria/hogar-cocina),
// que abre su categoría con la subcategoría ya elegida.
export default function PantallaCategoria() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [cat, setCat] = useState<Categoria | null>(null);
  const [sub, setSub] = useState<{ id: string; nombre: string } | null>(null);
  const [nombre, setNombre] = useState('');
  useEffect(() => {
    api.categorias().then(
      (cs) => {
        const c = cs.find((x) => x.id === id) ?? null;
        const padre = c ? null : cs.find((x) => x.subcategorias?.some((s) => s.id === id)) ?? null;
        const s = padre?.subcategorias?.find((x) => x.id === id) ?? null;
        setCat(c ?? padre);
        setSub(s ? { id: s.id, nombre: s.nombre } : null);
        setNombre(s?.nombre ?? c?.nombre ?? 'Categoría');
      },
      () => setNombre('Categoría'),
    );
  }, [id]);
  const padre = sub && cat ? { id: cat.id, nombre: cat.nombre } : null;
  return (
    <Listado
      titulo={nombre || ' '}
      tituloPagina={nombre ? titulos.categoria(nombre, padre?.nombre) : undefined}
      categoria={cat?.id ?? id}
      subInicial={sub?.id}
      padre={padre}
      subcategorias={cat?.subcategorias}
    />
  );
}
