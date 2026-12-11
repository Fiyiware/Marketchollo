// Listado con filtros (hasta X €) y orden, para una categoría, una búsqueda o
// una colección de temporada (/navidad, con chips de sección).
import { Link } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { api, Orden, Producto } from '../lib/api';
import { colors, font } from '../theme/tokens';
import { Cuadricula } from './cuadricula';
import { Pantalla } from './pantalla';
import { CuadriculaEsqueleto } from './cuadricula';
import { Aviso, Boton, Chip, Envoltorio, Texto, Titulo } from './primitivos';
import { useTema } from '../lib/tema';

const PRECIOS: [number, string][] = [
  [0, 'Todos los precios'],
  [10, 'Menos de 10 €'],
  [15, 'Hasta 15 €'],
  [25, 'Hasta 25 €'],
  [40, 'Hasta 40 €'],
];
const ORDENES: [Orden, string][] = [
  ['relevancia', 'Relevancia'],
  ['ventas', 'Más vendidos'],
  ['precio_asc', 'Más baratos'],
  ['precio_desc', 'Más caros'],
  ['descuento', 'Mayor descuento'],
  ['valoracion', 'Mejor valorados'],
];

export function Listado({
  titulo,
  tituloPagina,
  categoria,
  coleccion,
  q,
  subcategorias,
  subInicial,
  padre,
  ordenInicial = 'relevancia',
  maxInicial = 0,
}: {
  titulo: string;
  // Título de la pestaña del navegador (lib/seo.ts)
  tituloPagina?: string;
  categoria?: string;
  // Colección de temporada: los chips son sus secciones y el orden por defecto el elegido a mano
  coleccion?: string;
  // Subcategoría (o sección de la colección) elegida al entrar (/categoria/{subcategoría})
  subInicial?: string;
  // La categoría principal, para las migas de una subcategoría
  padre?: { id: string; nombre: string } | null;
  q?: string;
  // Chips de subcategorías (en la página de una categoría) o de secciones (colección)
  subcategorias?: { id: string; nombre: string; productos: number }[];
  // Desde los atajos del inicio ("Chollos del día", "Menos de 10 €"...)
  ordenInicial?: Orden;
  maxInicial?: number;
}) {
  useTema(); // se repinta al cambiar de modo
  const [sub, setSub] = useState<string | undefined>(subInicial);
  const [max, setMax] = useState(maxInicial);
  const [orden, setOrden] = useState<Orden>(ordenInicial);
  const [productos, setProductos] = useState<Producto[] | null>(null);
  const [total, setTotal] = useState(0);
  const [pagina, setPagina] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [cargandoMas, setCargandoMas] = useState(false);

  const cargar = useCallback(
    async (p: number) => {
      const r = coleccion
        ? await api.productos({ coleccion, seccion: sub, max: max || undefined, orden, pagina: p })
        : await api.productos({ categoria, subcategoria: sub, q, max: max || undefined, orden, pagina: p });
      setTotal(r.total);
      setPagina(p);
      setProductos((prev) => (p === 1 ? r.productos : [...(prev ?? []), ...r.productos]));
    },
    [categoria, coleccion, sub, q, max, orden],
  );

  // Otra categoría: fuera la subcategoría elegida
  useEffect(() => setSub(subInicial), [categoria, subInicial]);

  useEffect(() => {
    setProductos(null);
    cargar(1).catch((e: Error) => setError(e.message));
  }, [cargar]);

  const verMas = async () => {
    setCargandoMas(true);
    await cargar(pagina + 1).catch((e: Error) => setError(e.message));
    setCargandoMas(false);
  };

  return (
    <Pantalla atras titulo={tituloPagina}>
      <Envoltorio estilo={{ paddingVertical: 24, gap: 16 }}>
        <Text style={{ fontFamily: font.texto, fontSize: 14, color: colors.apagado }}>
          <Link href="/">Inicio</Link> ›{' '}
          {padre ? (
            <>
              <Link href={`/categoria/${padre.id}`}>{padre.nombre}</Link> ›{' '}
            </>
          ) : null}
          {titulo}
        </Text>
        <Titulo>{titulo}</Titulo>
        {subcategorias?.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            <Chip activo={!sub} onPress={() => setSub(undefined)}>
              Todo
            </Chip>
            {subcategorias.map((s) => (
              <Chip key={s.id} activo={sub === s.id} onPress={() => setSub(s.id)}>
                {s.nombre}
              </Chip>
            ))}
          </ScrollView>
        ) : null}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {PRECIOS.map(([v, t]) => (
            <Chip key={v} activo={max === v} onPress={() => setMax(v)}>
              {t}
            </Chip>
          ))}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, alignItems: 'center' }}>
          <Texto apagado estilo={{ fontSize: 14 }}>
            Ordenar:
          </Texto>
          {ORDENES.map(([v, t]) => (
            <Chip key={v} activo={orden === v} onPress={() => setOrden(v)}>
              {/* En una colección, "relevancia" es el orden elegido a mano */}
              {coleccion && v === 'relevancia' ? 'Destacados' : t}
            </Chip>
          ))}
        </ScrollView>
        {error ? <Aviso tipo="error">{error}</Aviso> : null}
        {!productos && !error ? <CuadriculaEsqueleto /> : null}
        {productos && productos.length === 0 ? (
          <View style={{ padding: 32, alignItems: 'center', gap: 12 }}>
            <Texto apagado>No hay productos con este filtro.</Texto>
            {max ? (
              <Boton variante="fantasma" onPress={() => setMax(0)}>
                Quitar filtro
              </Boton>
            ) : null}
          </View>
        ) : null}
        {productos?.length ? <Cuadricula productos={productos} /> : null}
        {productos && productos.length < total ? (
          <Boton variante="fantasma" onPress={verMas} cargando={cargandoMas} estilo={{ alignSelf: 'center' }}>
            Ver más
          </Boton>
        ) : null}
        {productos ? (
          <Texto apagado estilo={{ fontSize: 13 }}>
            {productos.length} de {total} productos
          </Texto>
        ) : null}
      </Envoltorio>
    </Pantalla>
  );
}
