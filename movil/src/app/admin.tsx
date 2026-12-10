// Panel de curación del catálogo (solo admin, con el ADMIN_TOKEN de Railway).
// No está enlazado desde la tienda: se entra en /admin.
//  - Rendimiento: ventas, nota, incidencias y días sin vender por producto, y
//    los "para revisar". Nada se desactiva solo: tú decides.
//  - Reseñas: aprobar o rechazar.
//  - Umbrales: filtro de rentabilidad, "Más vendido" y "para revisar".
import Head from 'expo-router/head';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { admin, ApiError, FilaRendimiento, OrdenRendimiento, PedidoAdmin, ResenaAdmin, Umbrales } from '../lib/api';
import { guardar, leer } from '../lib/almacen';
import { euros } from '../lib/dinero';
import { colors, font, radius } from '../theme/tokens';
import { Campo } from '../ui/campo';
import { Pantalla } from '../ui/pantalla';
import { Aviso, Boton, Cargando, Chip, Envoltorio, Estrellas, MasVendido, Texto, Titulo } from '../ui/primitivos';

const CLAVE = 'mc-admin-token';
type Seccion = 'rendimiento' | 'pedidos' | 'resenas' | 'umbrales' | 'pagos';

export default function PantallaAdmin() {
  const [token, setToken] = useState<string | null>(null);
  const [cargado, setCargado] = useState(false);
  const [seccion, setSeccion] = useState<Seccion>('rendimiento');

  useEffect(() => {
    void leer<string>(CLAVE).then((t) => {
      setToken(t);
      setCargado(true);
    });
  }, []);

  const salir = () => {
    setToken(null);
    void guardar(CLAVE, null);
  };

  return (
    <Pantalla sinPie>
      <Head>
        <title>Panel · Marketchollo</title>
        <meta name="robots" content="noindex" />
      </Head>
      <Envoltorio estilo={{ paddingVertical: 24, gap: 16 }}>
        <Titulo>Panel del catálogo</Titulo>
        {!cargado ? (
          <Cargando />
        ) : !token ? (
          <Entrar
            alEntrar={(t) => {
              setToken(t);
              void guardar(CLAVE, t);
            }}
          />
        ) : (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <Chip activo={seccion === 'rendimiento'} onPress={() => setSeccion('rendimiento')}>
                Rendimiento
              </Chip>
              <Chip activo={seccion === 'resenas'} onPress={() => setSeccion('resenas')}>
                Reseñas
              </Chip>
              <Chip activo={seccion === 'umbrales'} onPress={() => setSeccion('umbrales')}>
                Umbrales
              </Chip>
              <Chip activo={seccion === 'pagos'} onPress={() => setSeccion('pagos')}>
                Pagos
              </Chip>
              <Chip activo={seccion === 'pedidos'} onPress={() => setSeccion('pedidos')}>
                Pedidos
              </Chip>
              <Pressable onPress={salir} accessibilityRole="button" style={{ marginLeft: 'auto', padding: 8 }}>
                <Text style={{ color: colors.apagado, textDecorationLine: 'underline' }}>Salir</Text>
              </Pressable>
            </View>
            {seccion === 'rendimiento' ? <Rendimiento token={token} alFallar={salir} /> : null}
            {seccion === 'resenas' ? <ModerarResenas token={token} alFallar={salir} /> : null}
            {seccion === 'umbrales' ? <EditarUmbrales token={token} alFallar={salir} /> : null}
            {seccion === 'pedidos' ? <ListaPedidos token={token} alFallar={salir} /> : null}
            {seccion === 'pagos' ? (
              <EditarUmbrales
                token={token}
                alFallar={salir}
                campos={CAMPOS_PAGOS}
                interruptor={{ clave: 'contraReembolso', si: 'Pago al recibir activado', no: 'Desactivado' }}
                nota="Contra reembolso («Paga al recibir»): el cliente paga al repartidor. El recargo se suma al pedido como línea aparte «Pago al recibir». Solo se ofrece para productos que lo admiten y hasta el importe máximo."
                boton="Guardar pagos"
              />
            ) : null}
          </>
        )}
      </Envoltorio>
    </Pantalla>
  );
}

function Entrar({ alEntrar }: { alEntrar: (t: string) => void }) {
  const [t, setT] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [probando, setProbando] = useState(false);
  const probar = async () => {
    setProbando(true);
    setError(null);
    try {
      await admin.umbrales(t.trim());
      alEntrar(t.trim());
    } catch (e) {
      setError(e instanceof ApiError && e.status === 401 ? 'Ese token no es el de administración.' : (e as Error).message);
    } finally {
      setProbando(false);
    }
  };
  return (
    <View style={{ gap: 12, maxWidth: 420 }}>
      <Campo etiqueta="Token de administración (ADMIN_TOKEN)" value={t} onChangeText={setT} secureTextEntry autoCapitalize="none" onSubmitEditing={probar} />
      {error ? <Aviso tipo="error">{error}</Aviso> : null}
      <Boton onPress={probar} cargando={probando} desactivado={!t.trim()} estilo={{ alignSelf: 'flex-start' }}>
        Entrar
      </Boton>
    </View>
  );
}

/** Si la API dice 401, el token ya no vale: vuelta a pedirlo. */
function useFallo(alFallar: () => void) {
  const [error, setError] = useState<string | null>(null);
  const manejar = useCallback(
    (e: unknown) => {
      if (e instanceof ApiError && e.status === 401) alFallar();
      else setError((e as Error).message);
    },
    [alFallar],
  );
  return { error, setError, manejar };
}

// ---------- Pedidos ----------

const PAGO: Record<string, string> = { tarjeta: 'Tarjeta', contra_reembolso: 'Al recibir' };

/** Últimos pedidos. Los de prueba (Stripe en modo test) llevan la etiqueta PRUEBA y no van a proveedores. */
function ListaPedidos({ token, alFallar }: { token: string; alFallar: () => void }) {
  const [pedidos, setPedidos] = useState<PedidoAdmin[] | null>(null);
  const { error, manejar } = useFallo(alFallar);
  useEffect(() => {
    admin.pedidos(token).then(setPedidos, manejar);
  }, [token, manejar]);
  if (!pedidos) return error ? <Aviso tipo="error">{error}</Aviso> : <Cargando />;
  if (!pedidos.length) return <Texto apagado>Todavía no hay pedidos.</Texto>;
  return (
    <View style={{ gap: 8 }}>
      {pedidos.map((p) => (
        <View
          key={p.id}
          style={{ borderWidth: 1, borderColor: colors.linea, borderRadius: radius.sm, padding: 12, gap: 4, backgroundColor: p.prueba ? '#f4f3ee' : colors.blanco }}
        >
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <Text style={{ fontFamily: font.semi, fontSize: 16, color: colors.tinta }}>{p.numero}</Text>
            {p.prueba ? (
              <View style={{ backgroundColor: colors.tinta, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 }}>
                <Text style={{ fontFamily: font.semi, fontSize: 11, color: colors.amarillo }}>PRUEBA</Text>
              </View>
            ) : null}
            <Text style={{ color: colors.apagado }}>
              {p.estado} · {PAGO[p.metodoPago] ?? p.metodoPago} · {euros(p.totalCent)}
            </Text>
          </View>
          <Text style={{ color: colors.apagado, fontSize: 13 }}>
            {new Date(p.createdAt).toLocaleString('es-ES')} · {p.email}
          </Text>
          {p.prueba ? (
            <Text style={{ fontSize: 13, color: colors.tinta }}>Pago de prueba: no se ha mandado a ningún proveedor.</Text>
          ) : (
            p.subpedidos.map((s) => (
              <Text key={s.id} style={{ fontSize: 13, color: s.estado === 'error' ? colors.rojo : colors.apagado }}>
                Paquete: {s.estado}
                {s.refProveedor ? ` · ref. ${s.refProveedor}` : ''}
                {s.error ? ` · ${s.error}` : ''}
              </Text>
            ))
          )}
        </View>
      ))}
    </View>
  );
}

// ---------- Rendimiento ----------

const ORDENES: [OrdenRendimiento, string][] = [
  ['revisar', 'Para revisar primero'],
  ['ventas', 'Más vendidos'],
  ['nota', 'Peor nota'],
  ['incidencias', 'Más incidencias'],
  ['sin_vender', 'Más días sin vender'],
];

function Rendimiento({ token, alFallar }: { token: string; alFallar: () => void }) {
  const [soloRevisar, setSoloRevisar] = useState(true);
  const [orden, setOrden] = useState<OrdenRendimiento>('revisar');
  const [q, setQ] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [datos, setDatos] = useState<{ total: number; paraRevisar: number; productos: FilaRendimiento[] } | null>(null);
  const [pagina, setPagina] = useState(1);
  const { error, setError, manejar } = useFallo(alFallar);

  const cargar = useCallback(
    (p: number) =>
      admin.rendimiento(token, { revisar: soloRevisar, orden, q: busqueda || undefined, pagina: p }).then((r) => {
        setPagina(p);
        setDatos((prev) => (p === 1 || !prev ? r : { ...r, productos: [...prev.productos, ...r.productos] }));
      }, manejar),
    [token, soloRevisar, orden, busqueda, manejar],
  );

  useEffect(() => {
    setDatos(null);
    setError(null);
    void cargar(1);
  }, [cargar, setError]);

  const decidir = async (id: string, d: { posponerDias?: number; publicarSiempre?: boolean; retirado?: boolean }) => {
    try {
      await admin.decidir(token, id, d);
      await cargar(1);
    } catch (e) {
      manejar(e);
    }
  };

  return (
    <View style={{ gap: 12 }}>
      <Texto apagado>
        Ventas de los últimos 30 y 90 días, nota de las reseñas aprobadas, incidencias y devoluciones de los últimos 90 días (las
        avisa Dropea) y días sin vender. Marcar «para revisar» no cambia nada en la tienda: tú decides qué hacer con cada producto.
      </Texto>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Chip activo={soloRevisar} onPress={() => setSoloRevisar(true)}>
          Para revisar{datos ? ` (${datos.paraRevisar})` : ''}
        </Chip>
        <Chip activo={!soloRevisar} onPress={() => setSoloRevisar(false)}>
          Todos
        </Chip>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {ORDENES.map(([v, t]) => (
          <Chip key={v} activo={orden === v} onPress={() => setOrden(v)}>
            {t}
          </Chip>
        ))}
      </ScrollView>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end', maxWidth: 520 }}>
        <Campo etiqueta="Buscar producto" value={q} onChangeText={setQ} onSubmitEditing={() => setBusqueda(q.trim())} returnKeyType="search" />
        <Boton variante="fantasma" onPress={() => setBusqueda(q.trim())}>
          Buscar
        </Boton>
      </View>
      {error ? <Aviso tipo="error">{error}</Aviso> : null}
      {!datos && !error ? <Cargando /> : null}
      {datos && datos.productos.length === 0 ? (
        <Aviso>{soloRevisar ? 'Nada para revisar ahora mismo.' : 'No hay productos con esta búsqueda.'}</Aviso>
      ) : null}
      {datos?.productos.map((p) => <FilaProducto key={p.id} p={p} decidir={decidir} />)}
      {datos && datos.productos.length < datos.total ? (
        <Boton variante="fantasma" onPress={() => void cargar(pagina + 1)} estilo={{ alignSelf: 'center' }}>
          Ver más
        </Boton>
      ) : null}
      {datos ? (
        <Texto apagado estilo={{ fontSize: 13 }}>
          {datos.productos.length} de {datos.total} productos
        </Texto>
      ) : null}
    </View>
  );
}

function Dato({ etiqueta, valor, malo }: { etiqueta: string; valor: string; malo?: boolean }) {
  return (
    <View style={{ minWidth: 92 }}>
      <Text style={{ fontFamily: font.texto, fontSize: 12, color: colors.apagado }}>{etiqueta}</Text>
      <Text style={{ fontFamily: font.semi, fontSize: 15, color: malo ? colors.rojo : colors.tinta }}>{valor}</Text>
    </View>
  );
}

function FilaProducto({
  p,
  decidir,
}: {
  p: FilaRendimiento;
  decidir: (id: string, d: { posponerDias?: number; publicarSiempre?: boolean; retirado?: boolean }) => Promise<void>;
}) {
  const [ocupado, setOcupado] = useState(false);
  const accion = async (d: Parameters<typeof decidir>[1]) => {
    setOcupado(true);
    await decidir(p.id, d);
    setOcupado(false);
  };
  const enTienda = p.publicable && !p.retirado;
  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: p.revisar ? colors.rojo : colors.linea,
        borderRadius: radius.md,
        padding: 14,
        gap: 10,
        backgroundColor: colors.blanco,
      }}
    >
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        {p.masVendido ? <MasVendido pequeno /> : null}
        <Text style={{ fontFamily: font.semi, fontSize: 16, color: colors.tinta, flexShrink: 1 }}>{p.nombre}</Text>
        <Text style={{ fontFamily: font.texto, fontSize: 13, color: colors.apagado }}>
          {p.proveedorId} · {p.categoriaId} · {enTienda ? 'en la tienda' : p.retirado ? 'retirado por ti' : 'no publicado'}
        </Text>
      </View>
      {p.motivos.length ? (
        <Text style={{ fontFamily: font.medio, fontSize: 14, color: colors.rojo }}>Para revisar: {p.motivos.join(' · ')}</Text>
      ) : null}
      {p.revisionPospuestaHasta ? (
        <Texto apagado estilo={{ fontSize: 13 }}>
          Aviso pospuesto hasta el {new Date(p.revisionPospuestaHasta).toLocaleDateString('es-ES')}.
        </Texto>
      ) : null}
      {!p.publicable && p.motivoNoPublicable ? (
        <Texto apagado estilo={{ fontSize: 13 }}>
          No pasa el filtro de rentabilidad: {p.motivoNoPublicable}.
        </Texto>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        <Dato etiqueta="Precio" valor={euros(p.pvpCent)} />
        <Dato etiqueta="Beneficio/ud" valor={euros(p.beneficioUnidadCent)} malo={p.beneficioUnidadCent < 0} />
        <Dato etiqueta="Ventas 30 d" valor={String(p.ventas30d)} />
        <Dato etiqueta="Ventas 90 d" valor={String(p.ventas90d)} />
        <Dato etiqueta="Ventas totales" valor={String(p.ventasTotales)} />
        <View style={{ minWidth: 92 }}>
          <Text style={{ fontFamily: font.texto, fontSize: 12, color: colors.apagado }}>Nota</Text>
          {p.notaMedia !== null ? (
            <Estrellas valor={p.notaMedia} opiniones={p.resenas} />
          ) : (
            <Text style={{ fontFamily: font.semi, fontSize: 15, color: colors.tinta }}>—</Text>
          )}
          {p.resenasPendientes ? (
            <Text style={{ fontSize: 12, color: colors.apagado }}>{p.resenasPendientes} por moderar</Text>
          ) : null}
        </View>
        <Dato etiqueta="Incidencias 90 d" valor={String(p.incidencias90d)} malo={p.incidencias90d > 0} />
        <Dato etiqueta="Devoluciones 90 d" valor={String(p.devoluciones90d)} malo={p.devoluciones90d > 0} />
        <Dato etiqueta="Días sin vender" valor={String(p.diasSinVender)} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {p.revisar ? (
          <Boton variante="fantasma" cargando={ocupado} onPress={() => accion({ posponerDias: 30 })}>
            Está bien, avisar en 30 días
          </Boton>
        ) : p.revisionPospuestaHasta ? (
          <Boton variante="fantasma" cargando={ocupado} onPress={() => accion({ posponerDias: 0 })}>
            Quitar aplazamiento
          </Boton>
        ) : null}
        {!p.publicable || p.publicarSiempre ? (
          <Boton variante="fantasma" cargando={ocupado} onPress={() => accion({ publicarSiempre: !p.publicarSiempre })}>
            {p.publicarSiempre ? 'Volver a aplicar el filtro' : 'Publicar aunque no pase el filtro'}
          </Boton>
        ) : null}
        <Boton variante={p.retirado ? 'amarillo' : 'oscuro'} cargando={ocupado} onPress={() => accion({ retirado: !p.retirado })}>
          {p.retirado ? 'Volver a la tienda' : 'Retirar de la tienda'}
        </Boton>
      </View>
    </View>
  );
}

// ---------- Reseñas ----------

function ModerarResenas({ token, alFallar }: { token: string; alFallar: () => void }) {
  const [estado, setEstado] = useState<'pendiente' | 'aprobada' | 'rechazada'>('pendiente');
  const [datos, setDatos] = useState<{ total: number; resenas: ResenaAdmin[] } | null>(null);
  const { error, setError, manejar } = useFallo(alFallar);

  const cargar = useCallback(() => admin.resenas(token, estado).then(setDatos, manejar), [token, estado, manejar]);
  useEffect(() => {
    setDatos(null);
    setError(null);
    void cargar();
  }, [cargar, setError]);

  const moderar = async (id: string, e: 'aprobada' | 'rechazada') => {
    try {
      await admin.moderar(token, id, e);
      await cargar();
    } catch (x) {
      manejar(x);
    }
  };

  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {(['pendiente', 'aprobada', 'rechazada'] as const).map((e) => (
          <Chip key={e} activo={estado === e} onPress={() => setEstado(e)}>
            {e === 'pendiente' ? 'Por moderar' : e === 'aprobada' ? 'Aprobadas' : 'Rechazadas'}
            {estado === e && datos ? ` (${datos.total})` : ''}
          </Chip>
        ))}
      </View>
      {error ? <Aviso tipo="error">{error}</Aviso> : null}
      {!datos && !error ? <Cargando /> : null}
      {datos && datos.resenas.length === 0 ? <Aviso>No hay reseñas aquí.</Aviso> : null}
      {datos?.resenas.map((r) => (
        <View key={r.id} style={{ borderWidth: 1, borderColor: colors.linea, borderRadius: radius.md, padding: 14, gap: 8 }}>
          <Text style={{ fontFamily: font.semi, fontSize: 15, color: colors.tinta }}>
            {r.producto.nombre}
            {r.producto.opcion ? ` · ${r.producto.opcion}` : ''}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <Estrellas valor={r.estrellas} />
            <Text style={{ fontSize: 13, color: colors.apagado }}>
              {r.cliente.nombre} ({r.cliente.email}) · {new Date(r.fecha).toLocaleDateString('es-ES')}
            </Text>
          </View>
          <Texto>{r.comentario}</Texto>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {r.estado !== 'aprobada' ? <Boton onPress={() => moderar(r.id, 'aprobada')}>Aprobar</Boton> : null}
            {r.estado !== 'rechazada' ? (
              <Boton variante="fantasma" onPress={() => moderar(r.id, 'rechazada')}>
                Rechazar
              </Boton>
            ) : null}
          </View>
        </View>
      ))}
    </View>
  );
}

// ---------- Umbrales ----------

// Cómo se edita cada umbral: en euros, en % o tal cual.
type CampoUmbral = { clave: keyof Umbrales; etiqueta: string; tipo: 'euros' | 'pct' | 'numero' | 'decimal' };

const CAMPOS_PAGOS: CampoUmbral[] = [
  { clave: 'recargoReembolsoCent', etiqueta: 'Recargo por pagar al recibir (€, 0 = sin recargo)', tipo: 'euros' },
  { clave: 'reembolsoMaxCent', etiqueta: 'Pedido máximo para pagar al recibir (€)', tipo: 'euros' },
];

const CAMPOS: CampoUmbral[] = [
  { clave: 'pvpMinimoCent', etiqueta: 'Precio de venta mínimo (€, IVA incl.)', tipo: 'euros' },
  { clave: 'beneficioMinimoCent', etiqueta: 'Beneficio neto mínimo por unidad (€)', tipo: 'euros' },
  { clave: 'margenNetoMinimoPct', etiqueta: 'Margen neto mínimo (% del precio)', tipo: 'pct' },
  { clave: 'masVendidoMinUnidades', etiqueta: '«Más vendido»: unidades mínimas en 30 días', tipo: 'numero' },
  { clave: 'masVendidoTopCategoria', etiqueta: '«Más vendido»: cuántos por categoría', tipo: 'numero' },
  { clave: 'revisarNotaMax', etiqueta: 'Revisar si la nota media baja de', tipo: 'decimal' },
  { clave: 'revisarNotaMinResenas', etiqueta: '…con al menos estas reseñas', tipo: 'numero' },
  { clave: 'revisarIncidenciasMin', etiqueta: 'Revisar con estas incidencias en 90 días', tipo: 'numero' },
  { clave: 'revisarIncidenciasPct', etiqueta: '…o este % de las unidades vendidas (mín. 2)', tipo: 'pct' },
  { clave: 'revisarDiasSinVenta', etiqueta: 'Revisar tras estos días sin vender (0 = nunca)', tipo: 'numero' },
];

function aTexto(v: number, tipo: string): string {
  if (tipo === 'euros') return (v / 100).toFixed(2).replace('.', ',');
  if (tipo === 'pct') return String(Math.round(v * 1000) / 10).replace('.', ',');
  return String(v).replace('.', ',');
}

function deTexto(t: string, tipo: string): number | null {
  const n = Number(t.trim().replace(',', '.'));
  if (!Number.isFinite(n) || n < 0) return null;
  if (tipo === 'euros') return Math.round(n * 100);
  if (tipo === 'pct') return n / 100;
  if (tipo === 'numero') return Math.round(n);
  return n;
}

const NOTA_UMBRALES =
  'El beneficio neto es el precio menos el coste con el IVA del proveedor (no deducible mientras no seas autónomo) y la comisión de Stripe. El envío no cuenta: lo paga el cliente. Al cambiar el filtro se recalcula todo el catálogo.';

function EditarUmbrales({
  token,
  alFallar,
  campos: CAMPOS_EDITABLES = CAMPOS,
  interruptor = { clave: 'filtroRentabilidad', si: 'Filtro de rentabilidad activado', no: 'Desactivado' },
  nota = NOTA_UMBRALES,
  boton = 'Guardar umbrales',
}: {
  token: string;
  alFallar: () => void;
  campos?: CampoUmbral[];
  interruptor?: { clave: 'filtroRentabilidad' | 'contraReembolso'; si: string; no: string };
  nota?: string;
  boton?: string;
}) {
  const [u, setU] = useState<Umbrales | null>(null);
  const [fijados, setFijados] = useState<string[]>([]);
  const [variables, setVariables] = useState<Record<string, string>>({});
  const [textos, setTextos] = useState<Record<string, string>>({});
  const [filtro, setFiltro] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [hecho, setHecho] = useState<string | null>(null);
  const { error, setError, manejar } = useFallo(alFallar);

  const poner = useCallback((x: Umbrales, f: string[]) => {
    setU(x);
    setFijados(f);
    setFiltro(x[interruptor.clave]);
    setTextos(Object.fromEntries(CAMPOS_EDITABLES.map((c) => [c.clave, aTexto(x[c.clave] as number, c.tipo)])));
  }, [CAMPOS_EDITABLES, interruptor.clave]);

  useEffect(() => {
    admin.umbrales(token).then((r) => {
      poner(r.umbrales, r.fijadosPorVariable);
      setVariables(r.variables);
    }, manejar);
  }, [token, poner, manejar]);

  const guardarTodo = async () => {
    if (!u) return;
    setError(null);
    setHecho(null);
    const cambios: Partial<Umbrales> = {};
    for (const c of CAMPOS_EDITABLES) {
      if (fijados.includes(c.clave)) continue;
      const v = deTexto(textos[c.clave] ?? '', c.tipo);
      if (v === null) return setError(`Revisa «${c.etiqueta}».`);
      if (v !== u[c.clave]) (cambios as Record<string, number>)[c.clave] = v;
    }
    if (!fijados.includes(interruptor.clave) && filtro !== u[interruptor.clave]) cambios[interruptor.clave] = filtro;
    if (!Object.keys(cambios).length) return setHecho('No hay cambios.');
    setGuardando(true);
    try {
      const r = await admin.guardarUmbrales(token, cambios);
      poner(r.umbrales, r.fijadosPorVariable);
      setHecho(r.recalculados ? `Guardado. Se ha vuelto a pasar el filtro a ${r.recalculados} productos.` : 'Guardado.');
    } catch (e) {
      manejar(e);
    } finally {
      setGuardando(false);
    }
  };

  if (!u) return error ? <Aviso tipo="error">{error}</Aviso> : <Cargando />;

  return (
    <View style={{ gap: 14, maxWidth: 620 }}>
      <Texto apagado>{nota}</Texto>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Chip activo={filtro} onPress={() => !fijados.includes(interruptor.clave) && setFiltro(true)}>
          {interruptor.si}
        </Chip>
        <Chip activo={!filtro} onPress={() => !fijados.includes(interruptor.clave) && setFiltro(false)}>
          {interruptor.no}
        </Chip>
      </View>
      {fijados.includes(interruptor.clave) ? (
        <Text style={{ fontSize: 12, color: colors.apagado }}>Fijado con la variable {variables[interruptor.clave]} en Railway.</Text>
      ) : null}
      {CAMPOS_EDITABLES.map((c) => (
        <View key={c.clave} style={{ gap: 2 }}>
          <Campo
            etiqueta={c.etiqueta}
            value={textos[c.clave] ?? ''}
            editable={!fijados.includes(c.clave)}
            keyboardType="decimal-pad"
            onChangeText={(t) => setTextos((x) => ({ ...x, [c.clave]: t }))}
          />
          {fijados.includes(c.clave) ? (
            <Text style={{ fontSize: 12, color: colors.apagado }}>Fijado con la variable {variables[c.clave]} en Railway.</Text>
          ) : null}
        </View>
      ))}
      {error ? <Aviso tipo="error">{error}</Aviso> : null}
      {hecho ? <Aviso>{hecho}</Aviso> : null}
      <Boton onPress={guardarTodo} cargando={guardando} estilo={{ alignSelf: 'flex-start' }}>
        {boton}
      </Boton>
    </View>
  );
}
