// Panel de curación del catálogo (solo admin, con el ADMIN_TOKEN de Railway).
// No está enlazado desde la tienda: se entra en /admin.
//  - Rendimiento: ventas, nota, incidencias y días sin vender por producto, y
//    los "para revisar". Nada se desactiva solo: tú decides.
//  - Reseñas: aprobar o rechazar.
//  - Umbrales: filtro de rentabilidad, "Más vendido" y "para revisar".
//  - Fotos: la foto de cada categoría (automática o fijada a mano).
//  - Redes: los productos de la página «enlace en la bio» (/redes).
import { titulos } from '../lib/seo';
import { TituloPagina } from '../ui/titulo-pagina';
import { useCallback, useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { admin, adminRedes, api, ApiError, OrigenesAdmin, RedesAdmin, CategoriaArbol, FotosCategoriaAdmin, FilaRendimiento, OrdenRendimiento, PedidoAdmin, ResenaAdmin, Umbrales } from '../lib/api';
import { guardar, leer } from '../lib/almacen';
import { euros } from '../lib/dinero';
import { colors, font, radius } from '../theme/tokens';
import { Arte } from '../ui/arte';
import { Campo } from '../ui/campo';
import { FotoCategoria } from '../ui/foto-categoria';
import { Pantalla } from '../ui/pantalla';
import { Aviso, Boton, Cargando, Chip, Envoltorio, Estrellas, MasVendido, Texto, Titulo } from '../ui/primitivos';

const CLAVE = 'mc-admin-token';
type Seccion = 'rendimiento' | 'pedidos' | 'resenas' | 'umbrales' | 'pagos' | 'fotos' | 'redes';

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
      <TituloPagina titulo={titulos.admin} noIndexar />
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
              <Chip activo={seccion === 'fotos'} onPress={() => setSeccion('fotos')}>
                Fotos de categorías
              </Chip>
              <Chip activo={seccion === 'redes'} onPress={() => setSeccion('redes')}>
                Redes
              </Chip>
              <Pressable onPress={salir} accessibilityRole="button" style={{ marginLeft: 'auto', padding: 8 }}>
                <Text style={{ color: colors.apagado, textDecorationLine: 'underline' }}>Salir</Text>
              </Pressable>
            </View>
            {seccion === 'rendimiento' ? <Rendimiento token={token} alFallar={salir} /> : null}
            {seccion === 'resenas' ? <ModerarResenas token={token} alFallar={salir} /> : null}
            {seccion === 'umbrales' ? <EditarUmbrales token={token} alFallar={salir} /> : null}
            {seccion === 'pedidos' ? <ListaPedidos token={token} alFallar={salir} /> : null}
            {seccion === 'fotos' ? <FotosCategorias token={token} alFallar={salir} /> : null}
            {seccion === 'redes' ? <ListaRedes token={token} alFallar={salir} /> : null}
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
const ASPECTO: Record<FotosCategoriaAdmin['candidatas'][number]['aspecto'], { texto: string; color: string }> = {
  limpia: { texto: 'Limpia', color: colors.verde },
  infografia: { texto: 'Infografía', color: colors.rojo },
  sin_medir: { texto: 'Sin medir', color: colors.apagado },
};

/**
 * Foto de cada categoría: la que sale ahora y las posibles (de sus más
 * vendidos), marcadas como limpia, infografía (mucho texto) o sin medir.
 * Tocar una la fija a mano; gana sobre la automática hasta que se quite.
 */
function FotosCategorias({ token, alFallar }: { token: string; alFallar: () => void }) {
  const [filas, setFilas] = useState<FotosCategoriaAdmin[] | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const { error, manejar } = useFallo(alFallar);
  const cargar = useCallback(() => admin.fotosCategorias(token).then(setFilas, manejar), [token, manejar]);
  useEffect(() => {
    void cargar();
  }, [cargar]);

  const fijar = async (id: string, productoId: string | null, indice?: number) => {
    setOcupado(id);
    try {
      await admin.fijarFotoCategoria(token, id, productoId, indice);
      await cargar();
    } catch (e) {
      manejar(e as Error);
    } finally {
      setOcupado(null);
    }
  };

  if (!filas) return error ? <Aviso tipo="error">{error}</Aviso> : <Cargando />;
  return (
    <View style={{ gap: 14 }}>
      <Texto apagado>
        Sale sola la primera foto limpia de los más vendidos de cada categoría (se saltan las que parecen infografía o llevan mucho texto). Toca una para fijarla a mano.
      </Texto>
      {error ? <Aviso tipo="error">{error}</Aviso> : null}
      {filas.map((c) => (
        <View key={c.id} style={{ borderWidth: 1, borderColor: colors.linea, borderRadius: radius.sm, padding: 12, gap: 10, backgroundColor: colors.blanco }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <FotoCategoria id={c.id} color={c.color} imagen={c.imagen} tamano={56} radio={radius.sm} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: font.semi, fontSize: 16, color: colors.tinta }}>{c.nombre}</Text>
              <Text style={{ fontSize: 13, color: colors.apagado }}>{c.manual ? 'Fijada a mano' : c.imagen ? 'Automática' : 'Sin foto: sale el icono'}</Text>
            </View>
            {c.manual ? (
              <Boton variante="fantasma" onPress={() => void fijar(c.id, null)} desactivado={ocupado === c.id}>
                Volver a la automática
              </Boton>
            ) : null}
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {c.candidatas.map((x) => {
              const elegida = !!x.imagen && (x.imagen === c.manual || (!c.manual && x.imagen === c.imagen));
              return (
                <Pressable
                  key={`${x.productoId}-${x.indice}`}
                  onPress={() => void fijar(c.id, x.productoId, x.indice)}
                  disabled={ocupado === c.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Usar esta foto de ${x.nombre}`}
                  style={{ width: 92, gap: 4, opacity: ocupado === c.id ? 0.5 : 1 }}
                >
                  <View style={{ borderRadius: radius.sm, borderWidth: 3, borderColor: elegida ? colors.amarillo : 'transparent' }}>
                    <FotoCategoria id={c.id} color={c.color} imagen={x.imagen} tamano={86} radio={6} />
                  </View>
                  <Text style={{ fontSize: 11, color: ASPECTO[x.aspecto].color, fontFamily: font.semi }}>
                    {ASPECTO[x.aspecto].texto}
                    {x.texto != null ? ` · ${Math.round(x.texto * 100)}` : ''}
                  </Text>
                  <Text numberOfLines={2} style={{ fontSize: 11, color: colors.apagado }}>
                    {x.nombre}
                  </Text>
                </Pressable>
              );
            })}
            {!c.candidatas.length ? <Texto apagado>No hay productos con foto en esta categoría.</Texto> : null}
          </ScrollView>
        </View>
      ))}
    </View>
  );
}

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
            {p.utmSource ? ` · origen: ${[p.utmSource, p.utmMedium, p.utmContent].filter(Boolean).join(' · ')}` : ''}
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
  const [motivo, setMotivo] = useState<string | undefined>(undefined);
  const [arbol, setArbol] = useState<CategoriaArbol[]>([]);
  const [aviso, setAviso] = useState<string | null>(null);
  const { error, setError, manejar } = useFallo(alFallar);

  useEffect(() => {
    admin.arbolCategorias(token).then(setArbol, manejar);
  }, [token, manejar]);

  const cargar = useCallback(
    (p: number) =>
      admin.rendimiento(token, { revisar: soloRevisar, orden, q: busqueda || undefined, motivo, pagina: p }).then((r) => {
        setPagina(p);
        setDatos((prev) => (p === 1 || !prev ? r : { ...r, productos: [...prev.productos, ...r.productos] }));
      }, manejar),
    [token, soloRevisar, orden, busqueda, motivo, manejar],
  );

  const cambiarCategoria = async (id: string, categoriaId: string | null, subcategoriaId?: string | null) => {
    try {
      await admin.fijarCategoria(token, id, categoriaId, subcategoriaId);
      await cargar(1);
    } catch (e) {
      manejar(e);
    }
  };

  const reclasificar = async () => {
    try {
      const r = await admin.reclasificar(token);
      setAviso(`Categorías recalculadas: ${r.cambiados} de ${r.revisados} productos han cambiado (las fijadas a mano no se tocan).`);
      await cargar(1);
    } catch (e) {
      manejar(e);
    }
  };

  const importar = async () => {
    try {
      const texto = await elegirArchivoCsv();
      if (!texto) return;
      const { filas, descartadas } = filasCsv(texto);
      if (!filas.length) {
        setAviso(`El CSV no tiene filas con id y categoria${descartadas.length ? ` (${descartadas.length} filas descartadas)` : ''}.`);
        if (descartadas.length) descargarDescartadas(descartadas);
        return;
      }
      let aplicadas = 0;
      // De 400 en 400 (el servidor no acepta más de 500 por llamada)
      for (let i = 0; i < filas.length; i += 400) {
        const r = await admin.importarCategorias(token, filas.slice(i, i + 400));
        aplicadas += r.aplicadas;
        for (const id of r.noEncontrados) descartadas.push({ id, motivo: 'El producto no existe' });
        for (const t of r.invalidas) {
          const [id, ...resto] = t.split(': ');
          descartadas.push({ id, motivo: `Categoría o subcategoría que no existe: ${resto.join(': ')}` });
        }
      }
      // Cuántas por cada motivo, y la lista completa se descarga en un CSV
      const porMotivo = new Map<string, number>();
      for (const d of descartadas) {
        const m = d.motivo.split(':')[0];
        porMotivo.set(m, (porMotivo.get(m) ?? 0) + 1);
      }
      setAviso(
        `Importadas ${aplicadas} filas (quedan fijadas a mano).` +
          (descartadas.length
            ? ` Descartadas ${descartadas.length}: ${[...porMotivo].map(([m, n]) => `${n} · ${m.toLowerCase()}`).join('; ')}. Se ha descargado la lista (categorias-descartadas.csv).`
            : ' Ninguna fila descartada.'),
      );
      if (descartadas.length) descargarDescartadas(descartadas);
      await cargar(1);
    } catch (e) {
      manejar(e);
    }
  };

  useEffect(() => {
    setDatos(null);
    setError(null);
    void cargar(1);
  }, [cargar, setError]);

  const decidir = async (id: string, d: { posponerDias?: number; publicarSiempre?: boolean; retirado?: boolean; precioMercadoCent?: number | null; precioMercadoFuente?: string | null }) => {
    try {
      await admin.decidir(token, id, d);
      await cargar(1);
    } catch (e) {
      manejar(e);
    }
  };

  return (
    <View style={{ gap: 12 }}>
      <PedidosPorOrigen token={token} alFallar={alFallar} />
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
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, alignItems: 'center' }}>
        <Texto apagado estilo={{ fontSize: 14 }}>
          Motivo:
        </Texto>
        {MOTIVOS.map(([v, t]) => (
          <Chip key={t} activo={motivo === v} onPress={() => setMotivo(v)}>
            {t}
          </Chip>
        ))}
      </ScrollView>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Boton variante="fantasma" onPress={() => void reclasificar()}>
          Recalcular categorías
        </Boton>
        {Platform.OS === 'web' ? (
          <Boton variante="fantasma" onPress={() => void importar()}>
            Importar categorías (CSV, opcional)
          </Boton>
        ) : null}
      </View>
      {aviso ? <Aviso>{aviso}</Aviso> : null}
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
      {datos?.productos.map((p) => <FilaProducto key={p.id} p={p} decidir={decidir} arbol={arbol} cambiarCategoria={cambiarCategoria} />)}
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
  arbol,
  cambiarCategoria,
}: {
  p: FilaRendimiento;
  decidir: (id: string, d: { posponerDias?: number; publicarSiempre?: boolean; retirado?: boolean; precioMercadoCent?: number | null; precioMercadoFuente?: string | null }) => Promise<void>;
  arbol: CategoriaArbol[];
  cambiarCategoria: (id: string, categoriaId: string | null, subcategoriaId?: string | null) => Promise<void>;
}) {
  const [ocupado, setOcupado] = useState(false);
  const [editando, setEditando] = useState(false);
  const cat = arbol.find((c) => c.id === p.categoriaId);
  const sub = cat?.subcategorias.find((s) => s.id === p.subcategoriaId);
  const accion = async (d: Parameters<typeof decidir>[1]) => {
    setOcupado(true);
    await decidir(p.id, d);
    setOcupado(false);
  };
  const enTienda = p.publicable && !p.retirado && !p.oculto;
  const [mercado, setMercado] = useState(p.precioMercadoCent ? String(p.precioMercadoCent / 100).replace('.', ',') : '');
  const [fuente, setFuente] = useState(p.precioMercadoFuente ?? '');
  const guardarMercado = () => {
    const cent = Math.round(Number(mercado.replace(',', '.')) * 100);
    void accion({ precioMercadoCent: Number.isFinite(cent) && cent > 0 ? cent : null, precioMercadoFuente: fuente.trim() || null });
  };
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
          {p.proveedorId} · {enTienda ? 'en la tienda' : p.retirado ? 'retirado por ti' : p.oculto ? 'oculto automáticamente' : 'no publicado'}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <Text style={{ fontFamily: font.medio, fontSize: 14, color: colors.tinta }}>
          {cat?.nombre ?? p.categoriaId}
          {sub ? ` › ${sub.nombre}` : ''}
          {p.categoriaManual ? ' (fijada por ti)' : ' (automática)'}
        </Text>
        {p.categoriaProveedor ? (
          <Text style={{ fontFamily: font.texto, fontSize: 13, color: colors.apagado }}>En el proveedor: {p.categoriaProveedor}</Text>
        ) : null}
        <Boton variante="fantasma" onPress={() => setEditando((e) => !e)}>
          {editando ? 'Cerrar' : 'Cambiar categoría'}
        </Boton>
      </View>
      {editando ? (
        <ElegirCategoria
          arbol={arbol}
          categoriaId={p.categoriaId}
          subcategoriaId={p.subcategoriaId}
          manual={p.categoriaManual}
          elegir={async (c, s) => {
            setOcupado(true);
            await cambiarCategoria(p.id, c, s);
            setOcupado(false);
            setEditando(false);
          }}
          ocupado={ocupado}
        />
      ) : null}
      {p.motivos.length ? (
        <Text style={{ fontFamily: font.medio, fontSize: 14, color: colors.rojo }}>Para revisar: {p.motivos.join(' · ')}</Text>
      ) : null}
      {p.revisionPospuestaHasta ? (
        <Texto apagado estilo={{ fontSize: 13 }}>
          Aviso pospuesto hasta el {new Date(p.revisionPospuestaHasta).toLocaleDateString('es-ES')}.
        </Texto>
      ) : null}
      {p.oculto && p.motivoOculto ? (
        <Text style={{ fontFamily: font.medio, fontSize: 14, color: colors.rojo }}>
          Oculto automáticamente (caso grave): {p.motivoOculto}. El cliente no lo ve; vuelve solo si deja de cumplirse.
        </Text>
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
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' }}>
        <View style={{ width: 150 }}>
          <Campo etiqueta="Precio de mercado (€)" value={mercado} onChangeText={setMercado} keyboardType="decimal-pad" placeholder="7,11" />
        </View>
        <View style={{ flexGrow: 1, minWidth: 200 }}>
          <Campo etiqueta="Dónde (tienda y fecha)" value={fuente} onChangeText={setFuente} placeholder="PcComponentes, 12/12/2026" />
        </View>
        <Boton variante="fantasma" cargando={ocupado} onPress={guardarMercado}>
          Guardar precio de mercado
        </Boton>
      </View>
      <Texto apagado estilo={{ fontSize: 12 }}>
        Si nuestro precio lo supera en un 10 % sale «para revisar»; en un 50 % o más, se oculta solo hasta que lo corrijas.
      </Texto>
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
        {!p.publicable || p.oculto || p.publicarSiempre ? (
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
  { clave: 'reembolsoMinCent', etiqueta: 'Pedido mínimo para pagar al recibir (€, 0 = sin mínimo)', tipo: 'euros' },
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

// ---------- Categorías ----------

const MOTIVOS: [string | undefined, string][] = [
  [undefined, 'Todos'],
  ['Sin foto', 'Sin foto'],
  ['Categoría dudosa', 'Categoría dudosa'],
  ['Posible duplicado', 'Duplicados'],
  ['marca de vendedor', 'Marca de vendedor'],
  ['Raro', 'Raros o de prueba'],
  ['texto para revendedores', 'Texto de revendedor'],
  ['Descripción vacía o pobre', 'Descripción pobre'],
  ['de ejemplo', 'De ejemplo'],
];

/** Elegir la categoría (y la subcategoría) de un producto. Queda fijada: la sincronización no la cambia. */
function ElegirCategoria({
  arbol,
  categoriaId,
  subcategoriaId,
  manual,
  elegir,
  ocupado,
}: {
  arbol: CategoriaArbol[];
  categoriaId: string;
  subcategoriaId: string | null;
  manual: boolean;
  elegir: (categoriaId: string | null, subcategoriaId?: string | null) => Promise<void>;
  ocupado: boolean;
}) {
  const [cat, setCat] = useState(categoriaId);
  const [sub, setSub] = useState<string | null>(subcategoriaId);
  const subs = arbol.find((c) => c.id === cat)?.subcategorias ?? [];
  return (
    <View style={{ gap: 8, padding: 12, borderRadius: radius.md, backgroundColor: colors.suave }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {arbol.map((c) => (
          <Chip
            key={c.id}
            activo={cat === c.id}
            onPress={() => {
              setCat(c.id);
              setSub(null);
            }}
          >
            {c.nombre}
          </Chip>
        ))}
      </View>
      {subs.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Chip activo={!sub} onPress={() => setSub(null)}>
            Sin subcategoría
          </Chip>
          {subs.map((s) => (
            <Chip key={s.id} activo={sub === s.id} onPress={() => setSub(s.id)}>
              {s.nombre}
            </Chip>
          ))}
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Boton variante="oscuro" cargando={ocupado} onPress={() => void elegir(cat, sub)}>
          Guardar categoría
        </Boton>
        {manual ? (
          <Boton variante="fantasma" cargando={ocupado} onPress={() => void elegir(null)}>
            Volver a la automática
          </Boton>
        ) : null}
      </View>
    </View>
  );
}

/** En la web: abre el selector de archivos y devuelve el texto del CSV (o null). */
function elegirArchivoCsv(): Promise<string | null> {
  return new Promise((resolver) => {
    if (typeof document === 'undefined') return resolver(null);
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.csv,text/csv';
    input.onchange = () => {
      const f = input.files?.[0];
      if (!f) return resolver(null);
      f.text().then(resolver, () => resolver(null));
    };
    input.click();
  });
}

/**
 * Filas de un CSV con columnas id y categoria (y subcategoria). Vale el de la
 * auditoría: usa categoria_propuesta y subcategoria_propuesta si están.
 */
type Descartada = { id: string; motivo: string };

/** Descarga (web) un CSV con las filas que no se han aplicado y por qué. */
function descargarDescartadas(d: Descartada[]) {
  if (typeof document === 'undefined') return;
  const celda = (t: string) => `"${t.replace(/"/g, '""')}"`;
  const csv = ['id,motivo', ...d.map((x) => `${celda(x.id)},${celda(x.motivo)}`)].join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'categorias-descartadas.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function filasCsv(texto: string): { filas: { id: string; categoria: string; subcategoria?: string }[]; descartadas: Descartada[] } {
  const filas: string[][] = [];
  let fila: string[] = [];
  let celda = '';
  let comillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (comillas) {
      if (c === '"' && texto[i + 1] === '"') {
        celda += '"';
        i++;
      } else if (c === '"') comillas = false;
      else celda += c;
    } else if (c === '"') comillas = true;
    else if (c === ',') {
      fila.push(celda);
      celda = '';
    } else if (c === '\n') {
      fila.push(celda);
      filas.push(fila);
      fila = [];
      celda = '';
    } else if (c !== '\r') celda += c;
  }
  if (celda || fila.length) {
    fila.push(celda);
    filas.push(fila);
  }
  const [cabecera, ...resto] = filas;
  const descartadas: Descartada[] = [];
  if (!cabecera) return { filas: [], descartadas };
  const col = (...nombres: string[]) => nombres.map((n) => cabecera.indexOf(n)).find((i) => i >= 0) ?? -1;
  const iId = col('id');
  const iCat = col('categoria_propuesta', 'categoria');
  const iSub = col('subcategoria_propuesta', 'subcategoria');
  if (iId < 0 || iCat < 0) return { filas: [], descartadas: [{ id: '', motivo: 'Faltan las columnas id y categoria' }] };
  const buenas: { id: string; categoria: string; subcategoria?: string }[] = [];
  resto.forEach((f, i) => {
    if (f.every((c) => !c.trim())) return; // línea vacía
    const id = f[iId]?.trim() ?? '';
    const categoria = f[iCat]?.trim() ?? '';
    const subcategoria = iSub >= 0 ? f[iSub]?.trim() || undefined : undefined;
    if (!id) descartadas.push({ id: `(fila ${i + 2})`, motivo: 'Sin id' });
    else if (!categoria) descartadas.push({ id, motivo: 'Sin categoría' });
    else if (categoria === 'ejemplo') descartadas.push({ id, motivo: 'Producto de ejemplo' });
    else buenas.push({ id, categoria, subcategoria });
  });
  return { filas: buenas, descartadas };
}

// ---------- Rendimiento: pedidos por origen ----------

const DIAS_ORIGEN = [7, 30, 90];
const pct = (v: number | null) => (v == null ? '—' : `${(v * 100).toLocaleString('es-ES', { maximumFractionDigits: 1 })} %`);

/**
 * Visitas y pedidos por origen (utm_source / utm_medium): el enlace de la bio
 * (instagram · bio, tiktok · bio), anuncios... Los pedidos sin UTM salen como
 * «(directo)». Sin pedidos de prueba, sin pagar ni cancelados.
 */
function PedidosPorOrigen({ token, alFallar }: { token: string; alFallar: () => void }) {
  const [dias, setDias] = useState(30);
  const [datos, setDatos] = useState<OrigenesAdmin | null>(null);
  const { error, manejar } = useFallo(alFallar);
  useEffect(() => {
    setDatos(null);
    adminRedes.origenes(token, dias).then(setDatos, manejar);
  }, [token, dias, manejar]);
  return (
    <View style={{ borderWidth: 1, borderColor: colors.linea, borderRadius: radius.sm, padding: 12, gap: 10, backgroundColor: colors.blanco }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <Text style={{ fontFamily: font.semi, fontSize: 16, color: colors.tinta, marginRight: 'auto' }}>Pedidos por origen</Text>
        {DIAS_ORIGEN.map((d) => (
          <Chip key={d} activo={dias === d} onPress={() => setDias(d)}>
            {`${d} días`}
          </Chip>
        ))}
      </View>
      {error ? <Aviso tipo="error">{error}</Aviso> : null}
      {!datos && !error ? <Cargando /> : null}
      {datos && !datos.filas.length ? <Texto apagado>Aún no hay visitas con UTM ni pedidos en estos días.</Texto> : null}
      {datos?.filas.map((f) => (
        <View key={`${f.origen}-${f.medio}`} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'center', borderTopWidth: 1, borderTopColor: colors.linea, paddingTop: 8 }}>
          <Text style={{ fontFamily: font.semi, fontSize: 15, color: colors.tinta, minWidth: 150 }}>
            {f.origen}
            {f.medio ? <Text style={{ color: colors.apagado, fontFamily: font.texto }}> · {f.medio}</Text> : null}
          </Text>
          <Dato etiqueta="Visitas" valor={f.origen === '(directo)' ? '—' : String(f.visitas)} />
          <Dato etiqueta="Pedidos" valor={String(f.pedidos)} />
          <Dato etiqueta="Importe" valor={euros(f.importeCent)} />
          <Dato etiqueta="Conversión" valor={pct(f.conversion)} />
        </View>
      ))}
      {datos?.contenidos.length ? (
        <View style={{ gap: 4, marginTop: 4 }}>
          <Text style={{ fontFamily: font.semi, fontSize: 14, color: colors.tinta }}>Qué enlace trae los pedidos (utm_content)</Text>
          {datos.contenidos.map((c) => (
            <Text key={`${c.origen}-${c.contenido}`} style={{ fontSize: 13, color: colors.apagado }}>
              {c.origen} · {c.contenido}: {c.pedidos} {c.pedidos === 1 ? 'pedido' : 'pedidos'} ({euros(c.importeCent)})
            </Text>
          ))}
        </View>
      ) : null}
      <Texto apagado estilo={{ fontSize: 13 }}>
        Cuenta las visitas que entran con utm_source (el enlace de la bio lleva utm_source=instagram o tiktok y utm_medium=bio) y los pedidos que hacen después. Vale el último origen de la visita.
      </Texto>
    </View>
  );
}

// ---------- Redes («enlace en la bio») ----------

/**
 * Productos de la página /redes, en el orden en que se ven. Lo normal: cada
 * día se añade arriba el producto del post. Si no queda ninguno a la venta,
 * la página enseña los de temporada o los más vendidos.
 */
function ListaRedes({ token, alFallar }: { token: string; alFallar: () => void }) {
  const [datos, setDatos] = useState<RedesAdmin | null>(null);
  const [nuevo, setNuevo] = useState('');
  const [q, setQ] = useState('');
  const [resultados, setResultados] = useState<{ id: string; slug?: string; nombre: string; precioCent: number }[] | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const { error, setError, manejar } = useFallo(alFallar);

  useEffect(() => {
    adminRedes.ver(token).then(setDatos, manejar);
  }, [token, manejar]);

  const hacer = async (f: () => Promise<RedesAdmin>, mensaje?: string): Promise<boolean> => {
    setOcupado(true);
    setError(null);
    setAviso(null);
    try {
      setDatos(await f());
      if (mensaje) setAviso(mensaje);
      return true;
    } catch (e) {
      manejar(e);
      return false;
    } finally {
      setOcupado(false);
    }
  };

  const anadir = (producto: string) =>
    void hacer(() => adminRedes.anadir(token, producto), 'Añadido arriba del todo.').then((ok) => ok && setNuevo(''));

  const mover = (i: number, d: -1 | 1) => {
    if (!datos) return;
    const ids = datos.productos.map((p) => p.id);
    const j = i + d;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    void hacer(() => adminRedes.reemplazar(token, ids));
  };

  const buscar = async () => {
    if (!q.trim()) return;
    try {
      const r = await api.productos({ q: q.trim() });
      setResultados(r.productos.slice(0, 8));
    } catch (e) {
      manejar(e);
    }
  };

  if (!datos) return error ? <Aviso tipo="error">{error}</Aviso> : <Cargando />;
  const FUENTE: Record<RedesAdmin['fuente'], string> = {
    elegidos: 'los de esta lista que están a la venta',
    navidad: 'los de la colección de temporada (la lista está vacía o nada está a la venta)',
    mas_vendidos: 'los más vendidos (la lista está vacía o nada está a la venta)',
  };
  return (
    <View style={{ gap: 14 }}>
      <Texto apagado>
        Productos de marketchollo.com/redes, el enlace de la bio de Instagram y TikTok. El de hoy va arriba. Ahora la página enseña{' '}
        {FUENTE[datos.fuente]}. Como mucho {datos.max}. En la bio pon marketchollo.com/redes?from=instagram o ?from=tiktok.
      </Texto>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end', maxWidth: 640, flexWrap: 'wrap' }}>
        <View style={{ flexGrow: 1, minWidth: 240 }}>
          <Campo etiqueta="Enlace de la ficha, slug o id" value={nuevo} onChangeText={setNuevo} autoCapitalize="none" onSubmitEditing={() => nuevo.trim() && anadir(nuevo.trim())} />
        </View>
        <Boton onPress={() => anadir(nuevo.trim())} desactivado={!nuevo.trim()} cargando={ocupado}>
          Añadir arriba
        </Boton>
      </View>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end', maxWidth: 640, flexWrap: 'wrap' }}>
        <View style={{ flexGrow: 1, minWidth: 240 }}>
          <Campo etiqueta="O busca por nombre" value={q} onChangeText={setQ} onSubmitEditing={() => void buscar()} returnKeyType="search" />
        </View>
        <Boton variante="fantasma" onPress={() => void buscar()}>
          Buscar
        </Boton>
      </View>
      {resultados ? (
        <View style={{ gap: 6 }}>
          {!resultados.length ? <Texto apagado>Nada con esa búsqueda.</Texto> : null}
          {resultados.map((r) => (
            <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text numberOfLines={1} style={{ flex: 1, color: colors.tinta }}>
                {r.nombre} · {euros(r.precioCent)}
              </Text>
              <Boton variante="fantasma" onPress={() => anadir(r.slug ?? r.id)} desactivado={ocupado}>
                Añadir
              </Boton>
            </View>
          ))}
        </View>
      ) : null}
      {aviso ? <Aviso>{aviso}</Aviso> : null}
      {error ? <Aviso tipo="error">{error}</Aviso> : null}
      {!datos.productos.length ? <Aviso>La lista está vacía.</Aviso> : null}
      {datos.productos.map((p, i) => (
        <View
          key={p.id}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: colors.linea, borderRadius: radius.sm, padding: 8, backgroundColor: colors.blanco, opacity: p.aLaVenta ? 1 : 0.7 }}
        >
          <Text style={{ fontFamily: font.titulo, fontSize: 16, color: colors.apagado, width: 24, textAlign: 'center' }}>{i + 1}</Text>
          <View style={{ width: 56 }}>
            <Arte imagen={p.imagen} alternativas={p.alternativas} color={p.categoria.color} categoriaId={p.categoria.id} nombre={p.nombre} radio={6} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text numberOfLines={2} style={{ fontFamily: font.semi, fontSize: 14, color: colors.tinta }}>
              {p.nombre}
            </Text>
            <Text style={{ fontSize: 13, color: p.aLaVenta ? colors.apagado : colors.rojo }}>
              {euros(p.precioCent)} · {p.aLaVenta ? 'a la venta' : `no se ve: ${p.motivo}`} · desde {new Date(p.anadidoEn).toLocaleDateString('es-ES')}
            </Text>
          </View>
          <Boton variante="fantasma" onPress={() => mover(i, -1)} desactivado={ocupado || i === 0}>
            ↑
          </Boton>
          <Boton variante="fantasma" onPress={() => mover(i, 1)} desactivado={ocupado || i === datos.productos.length - 1}>
            ↓
          </Boton>
          <Boton variante="fantasma" onPress={() => void hacer(() => adminRedes.quitar(token, p.id))} desactivado={ocupado}>
            Quitar
          </Boton>
        </View>
      ))}
    </View>
  );
}
