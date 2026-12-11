// /navidad: la colección de temporada entera («Especial Navidad e invierno»)
// con chips de sección (Para el frío, Regalos, Decoración), filtro de precio y
// orden. Fuera de temporada el servidor redirige a la portada; si la pestaña
// llevaba días abierta, aquí se dice que ha terminado.
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { api, InfoColeccion } from '../lib/api';
import { titulos } from '../lib/seo';
import { Listado } from '../ui/listado';
import { Pantalla } from '../ui/pantalla';
import { Aviso, Boton, Envoltorio, Texto, Titulo } from '../ui/primitivos';
import { CuadriculaEsqueleto } from '../ui/cuadricula';

const ID = 'navidad';

export default function Navidad() {
  const { seccion } = useLocalSearchParams<{ seccion?: string }>();
  const [info, setInfo] = useState<InfoColeccion | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.coleccion(ID).then(setInfo, (e: Error) => setError(e.message));
  }, []);

  if (error || !info) {
    return (
      <Pantalla atras>
        <Envoltorio estilo={{ paddingVertical: 24, gap: 16 }}>
          {error ? <Aviso tipo="error">{error}</Aviso> : <CuadriculaEsqueleto />}
        </Envoltorio>
      </Pantalla>
    );
  }

  if (!info.activa) {
    return (
      <Pantalla atras>
        <Envoltorio estilo={{ paddingVertical: 48, gap: 16, alignItems: 'center' }}>
          <Titulo estilo={{ textAlign: 'center' }}>Esta temporada ya ha terminado</Titulo>
          <Texto apagado estilo={{ textAlign: 'center' }}>
            Los productos siguen en la tienda: los encuentras en sus categorías.
          </Texto>
          <Boton onPress={() => router.replace('/')}>Ir a la portada</Boton>
        </Envoltorio>
      </Pantalla>
    );
  }

  const inicial = info.secciones.some((s) => s.id === seccion) ? seccion : undefined;
  return (
    <Listado
      key={inicial ?? 'todo'}
      titulo={info.nombre}
      tituloPagina={titulos.coleccion(info.nombre)}
      coleccion={ID}
      subInicial={inicial}
      subcategorias={info.secciones.length > 1 ? info.secciones.map((s) => ({ id: s.id, nombre: s.nombre, productos: s.total })) : undefined}
    />
  );
}
