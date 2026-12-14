// «Ver todos los que combinan con este paquete» (14/12/2026, aprobado por
// Luiggi). Desde el carrito, bajo la barra de envío gratis de cada paquete:
// TODOS los productos que pueden ir en ese mismo paquete (sin otro envío, sin
// pasar de 5 kg) y con los que puede llegar al envío gratis. Arriba, cuánto
// falta; se actualiza al añadir. Primero los que completan lo que falta.
// Con muchos, búsqueda y filtro por categoría.
//
// `ancla`: un producto del carrito; dice de qué paquete se trata. La lista la
// decide el servidor (POST /carrito/combinan), con el mismo cálculo que cobra.
// Sin proveedores, sin urgencia y sin descuentos: solo lo que pasa de verdad.
import { Link, router, useLocalSearchParams } from 'expo-router';
import { Check, Search } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Text, TextInput, View } from 'react-native';
import { capturar } from '../lib/analytics';
import { api, CombinanPaquete } from '../lib/api';
import { useCarrito } from '../lib/carrito';
import { euros } from '../lib/dinero';
import { titulos } from '../lib/seo';
import { useTema } from '../lib/tema';
import { colors, font, radius } from '../theme/tokens';
import { Arte } from '../ui/arte';
import { BarraEnvioGratis, estadoBarra } from '../ui/barra-envio-gratis';
import { Pulsable } from '../ui/movimiento';
import { Pantalla } from '../ui/pantalla';
import { Aviso, Boton, Cargando, Chip, Envoltorio, Estrellas, Texto, Titulo } from '../ui/primitivos';

/** Con más de estos, búsqueda y filtro por categoría. */
const PARA_FILTRAR = 8;
/** Se pintan de tantos en tantos («Ver más»). */
const TANDA = 40;

type Fila = CombinanPaquete['productos'][number];

/** Sin tildes ni mayúsculas, para buscar. */
const normal = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

export default function Combinar() {
  useTema();
  const { ancla } = useLocalSearchParams<{ ancla?: string }>();
  const { lineas, anadir } = useCarrito();
  const [datos, setDatos] = useState<CombinanPaquete | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const [q, setQ] = useState('');
  const [categoria, setCategoria] = useState<string | null>(null);
  const [visibles, setVisibles] = useState(TANDA);
  const [anadido, setAnadido] = useState<string | null>(null);
  const peticion = useRef(0);

  // Cada vez que cambia el carrito (también al añadir desde aquí)
  const clave = JSON.stringify(lineas);
  useEffect(() => {
    if (!ancla) return;
    const n = ++peticion.current;
    setCargando(true);
    api.combinan(lineas, ancla).then(
      (r) => {
        if (n !== peticion.current) return;
        setDatos(r);
        setError(null);
        setCargando(false);
      },
      (e: Error) => {
        if (n !== peticion.current) return;
        setError(e.message);
        setCargando(false);
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave, ancla]);

  const categorias = useMemo(() => {
    const vistas = new Map<string, { id: string; nombre: string; n: number }>();
    for (const p of datos?.productos ?? []) {
      const c = vistas.get(p.categoria.id) ?? { id: p.categoria.id, nombre: p.categoria.nombre, n: 0 };
      c.n++;
      vistas.set(p.categoria.id, c);
    }
    return [...vistas.values()].sort((a, b) => b.n - a.n);
  }, [datos]);

  const filtrados = useMemo(() => {
    const t = normal(q.trim());
    return (datos?.productos ?? []).filter(
      (p) => (!categoria || p.categoria.id === categoria) && (!t || normal(p.nombre).includes(t)),
    );
  }, [datos, q, categoria]);

  const alAnadir = (p: Fila) => {
    anadir(p.id, 1);
    capturar('anadir_carrito', { categoria: p.categoria.id, cantidad: 1, desde: 'combinar' });
    setAnadido(p.nombre);
  };

  const enCarrito = ancla ? lineas.some((l) => l.productoId === ancla) : false;
  if (!ancla || (!enCarrito && !cargando) || (error && !datos)) {
    return (
      <Pantalla titulo={titulos.combinar} noIndexar atras>
        <Envoltorio estilo={{ paddingVertical: 48, alignItems: 'center', gap: 16 }}>
          <Titulo>Este paquete ya no está en tu carrito</Titulo>
          <Boton onPress={() => router.replace('/carrito')}>Volver al carrito</Boton>
        </Envoltorio>
      </Pantalla>
    );
  }

  const e = datos?.envio;
  const estado = e ? estadoBarra(e) : null;
  const filtrar = (datos?.productos.length ?? 0) > PARA_FILTRAR;

  return (
    <Pantalla titulo={titulos.combinar} noIndexar atras>
      <Envoltorio estilo={{ paddingVertical: 24, gap: 16 }}>
        <View style={{ gap: 6 }}>
          <Titulo>Completa tu paquete</Titulo>
          <Texto apagado>
            {datos && datos.paquete > 0 ? `Paquete ${datos.paquete + 1}. ` : ''}Todo lo de esta lista va en el mismo paquete: no pagas
            otro envío.
          </Texto>
        </View>

        {/* Cuánto falta: se actualiza al añadir */}
        {e ? (
          <View style={{ gap: 10 }}>
            {estado ? (
              <BarraEnvioGratis e={e} />
            ) : (
              <Aviso>{'Envío de este paquete: ' + euros(e.envioCent) + (e.nota ? '. ' + e.nota : '')}</Aviso>
            )}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <Boton variante="oscuro" onPress={() => router.replace('/carrito')}>
                Ir al carrito
              </Boton>
              {cargando ? <ActivityIndicator color={colors.tinta} /> : null}
            </View>
          </View>
        ) : null}

        {anadido ? (
          <View
            accessibilityLiveRegion="polite"
            style={{ flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: 'rgba(31,138,76,0.12)', borderRadius: radius.md, padding: 12 }}
          >
            <Check size={18} color={colors.verde} strokeWidth={3} />
            <Text style={{ flex: 1, fontFamily: font.medio, fontSize: 14, color: colors.tinta }} numberOfLines={2}>
              Añadido al carrito: {anadido}
            </Text>
          </View>
        ) : null}

        {error ? <Aviso tipo="error">{error}</Aviso> : null}
        {!datos ? <Cargando /> : null}

        {datos && !datos.productos.length ? <Aviso>{datos.motivo ?? 'Ahora mismo no hay más productos que puedan ir en este paquete.'}</Aviso> : null}

        {filtrar ? (
          <View style={{ gap: 10 }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                height: 48,
                borderWidth: 1,
                borderColor: colors.linea,
                borderRadius: radius.pill,
                paddingHorizontal: 14,
                backgroundColor: colors.superficie,
              }}
            >
              <Search size={18} color={colors.apagado} />
              <TextInput
                value={q}
                onChangeText={(t) => {
                  setQ(t);
                  setVisibles(TANDA);
                }}
                placeholder={`Buscar entre ${datos!.productos.length} productos`}
                placeholderTextColor="#8a8880"
                accessibilityLabel="Buscar en esta lista"
                style={{ flex: 1, fontFamily: font.texto, fontSize: 16, color: colors.tinta, height: 46 }}
              />
            </View>
            {categorias.length > 1 ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <Chip activo={!categoria} onPress={() => setCategoria(null)}>
                  Todas
                </Chip>
                {categorias.map((c) => (
                  <Chip
                    key={c.id}
                    activo={categoria === c.id}
                    onPress={() => {
                      setCategoria(categoria === c.id ? null : c.id);
                      setVisibles(TANDA);
                    }}
                  >
                    {`${c.nombre} (${c.n})`}
                  </Chip>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}

        {datos && datos.productos.length && !filtrados.length ? <Aviso>Ningún producto de esta lista coincide con tu búsqueda.</Aviso> : null}

        <View style={{ gap: 10 }}>
          {filtrados.slice(0, visibles).map((p) => (
            <FilaProducto key={p.id} p={p} yaGratis={estado === 'gratis'} alAnadir={() => alAnadir(p)} />
          ))}
        </View>
        {filtrados.length > visibles ? (
          <Boton variante="fantasma" onPress={() => setVisibles((v) => v + TANDA)}>
            {`Ver más (${filtrados.length - visibles})`}
          </Boton>
        ) : null}
      </Envoltorio>
    </Pantalla>
  );
}

/** Una fila: foto, nombre, precio, qué pasa con el envío si lo añades y «Añadir». */
function FilaProducto({ p, yaGratis, alAnadir }: { p: Fila; yaGratis: boolean; alAnadir: () => void }) {
  const ruta = `/producto/${p.slug ?? p.id}`;
  const efecto = yaGratis
    ? 'Sigue con envío gratis'
    : p.consigueEnvioGratis
      ? 'Con este, el envío es gratis'
      : `Te faltarían ${euros(p.faltaDespuesCent)}`;
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: 12,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: p.consigueEnvioGratis && !yaGratis ? colors.verde : colors.linea,
        borderRadius: radius.md,
        padding: 10,
        backgroundColor: colors.superficie,
      }}
    >
      <Link href={ruta} style={{ width: 84 }}>
        <Arte
          imagen={p.imagen}
          alternativas={p.alternativas}
          color={p.categoria.color}
          categoriaId={p.categoria.id}
          nombre={p.nombre}
          radio={radius.sm}
          estilo={{ width: 84 }}
        />
      </Link>
      <View style={{ flex: 1, gap: 3 }}>
        <Link href={ruta}>
          <Text numberOfLines={2} style={{ fontFamily: font.semi, fontSize: 14, color: colors.tinta }}>
            {p.nombre}
          </Text>
        </Link>
        <Estrellas valor={p.valoracion} opiniones={p.opiniones} />
        <Text style={{ fontFamily: font.titulo, fontSize: 18, color: colors.tinta }}>{euros(p.precioCent)}</Text>
        <Text
          style={{
            fontFamily: p.consigueEnvioGratis ? font.semi : font.texto,
            fontSize: 13,
            color: p.consigueEnvioGratis ? colors.verde : colors.apagado,
          }}
        >
          {efecto}
        </Text>
      </View>
      <Pulsable
        onPress={alAnadir}
        escala={0.92}
        accessibilityRole="button"
        accessibilityLabel={`Añadir ${p.nombre} al carrito`}
        estilo={{
          minHeight: 44,
          paddingHorizontal: 16,
          borderRadius: radius.pill,
          backgroundColor: colors.amarillo,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text style={{ fontFamily: font.semi, fontSize: 15, color: colors.negro }}>Añadir</Text>
      </Pulsable>
    </View>
  );
}
