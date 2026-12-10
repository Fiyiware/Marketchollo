import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { api, Categoria } from '../../lib/api';
import { Listado } from '../../ui/listado';

export default function PantallaCategoria() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [cat, setCat] = useState<Categoria | null>(null);
  const [nombre, setNombre] = useState('');
  useEffect(() => {
    api.categorias().then(
      (cs) => {
        const c = cs.find((x) => x.id === id) ?? null;
        setCat(c);
        setNombre(c?.nombre ?? 'Categoría');
      },
      () => setNombre('Categoría'),
    );
  }, [id]);
  return <Listado titulo={nombre || ' '} categoria={id} subcategorias={cat?.subcategorias} />;
}
