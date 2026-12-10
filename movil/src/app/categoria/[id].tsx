import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { Listado } from '../../ui/listado';

export default function PantallaCategoria() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [nombre, setNombre] = useState('');
  useEffect(() => {
    api.categorias().then((cs) => setNombre(cs.find((c) => c.id === id)?.nombre ?? 'Categoría'), () => setNombre('Categoría'));
  }, [id]);
  return <Listado titulo={nombre || ' '} categoria={id} />;
}
