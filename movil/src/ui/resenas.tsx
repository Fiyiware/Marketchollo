// Reseñas en la ficha: nota media, reparto por estrellas, opiniones aprobadas
// y, si el cliente ya ha recibido el producto, su formulario. Las reseñas se
// moderan: la del cliente no sale hasta que la aprobamos.
import { Link } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { api, ApiError, MiResena, Resenas } from '../lib/api';
import { useSesion } from '../lib/sesion';
import { colors, font, radius } from '../theme/tokens';
import { Aviso, Boton, Estrellas, Texto, Titulo } from './primitivos';

const TEXTO_ESTADO = {
  pendiente: 'Tu opinión está pendiente de revisión. La publicaremos en cuanto la veamos.',
  aprobada: 'Tu opinión está publicada. Si la cambias, volverá a revisión.',
  rechazada: 'No hemos publicado tu opinión.',
};

export function SeccionResenas({ productoId }: { productoId: string }) {
  const { sesion } = useSesion();
  const [datos, setDatos] = useState<Resenas | null>(null);
  const [mia, setMia] = useState<MiResena | null>(null);
  const [pagina, setPagina] = useState(1);

  const cargar = useCallback(
    (p: number) =>
      api.resenas(productoId, p).then(
        (r) => {
          setPagina(p);
          setDatos((prev) => (p === 1 || !prev ? r : { ...r, resenas: [...prev.resenas, ...r.resenas] }));
        },
        () => setDatos(null),
      ),
    [productoId],
  );

  useEffect(() => {
    setDatos(null);
    void cargar(1);
  }, [cargar]);

  useEffect(() => {
    setMia(null);
    if (sesion) api.miResena(sesion.accessToken, productoId).then(setMia, () => setMia(null));
  }, [sesion, productoId]);

  return (
    <View style={{ gap: 16, marginTop: 24 }} nativeID="opiniones">
      <Titulo nivel={2}>Opiniones de clientes</Titulo>
      {datos && datos.total > 0 && datos.media !== null ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 24, alignItems: 'flex-start' }}>
          <View style={{ gap: 4, minWidth: 160 }}>
            <Text style={{ fontFamily: font.titulo, fontSize: 40, color: colors.tinta }}>{datos.media.toLocaleString('es-ES')}</Text>
            <Estrellas valor={datos.media} />
            <Texto apagado estilo={{ fontSize: 13 }}>
              {datos.total === 1 ? '1 opinión' : `${datos.total.toLocaleString('es-ES')} opiniones`} de compradores
            </Texto>
          </View>
          <View style={{ gap: 4, flexGrow: 1, minWidth: 220, maxWidth: 420 }}>
            {[5, 4, 3, 2, 1].map((e) => {
              const n = datos.reparto[e - 1];
              return (
                <View key={e} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }} accessibilityLabel={`${e} estrellas: ${n}`}>
                  <Text style={{ width: 28, fontFamily: font.texto, fontSize: 13, color: colors.apagado }}>{e} ★</Text>
                  <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.suave, overflow: 'hidden' }}>
                    <View style={{ width: `${(n / datos.total) * 100}%`, height: 8, backgroundColor: colors.estrella }} />
                  </View>
                  <Text style={{ width: 28, fontFamily: font.texto, fontSize: 13, color: colors.apagado, textAlign: 'right' }}>{n}</Text>
                </View>
              );
            })}
          </View>
        </View>
      ) : (
        <Texto apagado>Todavía no hay opiniones. Solo pueden opinar quienes lo han comprado y recibido.</Texto>
      )}

      {sesion && mia ? (
        mia.puede ? (
          <FormularioResena productoId={productoId} token={sesion.accessToken} mia={mia} alGuardar={setMia} />
        ) : null
      ) : !sesion ? (
        <Texto apagado estilo={{ fontSize: 14 }}>
          ¿Lo has comprado? <Link href="/cuenta" style={{ textDecorationLine: 'underline' }}>Entra en tu cuenta</Link> para opinar.
        </Texto>
      ) : null}

      {datos?.resenas.map((r) => (
        <View key={r.id} style={{ gap: 4, paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.linea }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Estrellas valor={r.estrellas} />
            <Text style={{ fontFamily: font.semi, fontSize: 14, color: colors.tinta }}>{r.autor}</Text>
            <Text style={{ fontFamily: font.texto, fontSize: 13, color: colors.apagado }}>
              {new Date(r.fecha).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}
              {r.opcion ? ` · ${r.opcion}` : ''}
            </Text>
          </View>
          {r.compraVerificada ? <Text style={{ fontFamily: font.medio, fontSize: 12, color: colors.verde }}>Compra verificada</Text> : null}
          <Texto>{r.comentario}</Texto>
        </View>
      ))}
      {datos && datos.resenas.length < datos.total ? (
        <Boton variante="fantasma" onPress={() => void cargar(pagina + 1)} estilo={{ alignSelf: 'flex-start' }}>
          Ver más opiniones
        </Boton>
      ) : null}
    </View>
  );
}

function FormularioResena({
  productoId,
  token,
  mia,
  alGuardar,
}: {
  productoId: string;
  token: string;
  mia: MiResena;
  alGuardar: (m: MiResena) => void;
}) {
  const [estrellas, setEstrellas] = useState(mia.resena?.estrellas ?? 0);
  const [comentario, setComentario] = useState(mia.resena?.comentario ?? '');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [abierto, setAbierto] = useState(!mia.resena);

  const enviar = async () => {
    if (!estrellas) return setError('Elige de 1 a 5 estrellas.');
    if (comentario.trim().length < 10) return setError('Cuéntanos un poco más (10 caracteres como mínimo).');
    setGuardando(true);
    setError(null);
    try {
      await api.escribirResena(token, productoId, { estrellas, comentario });
      alGuardar({ ...mia, resena: { estrellas, comentario: comentario.trim(), estado: 'pendiente', motivoRechazo: null } });
      setAbierto(false);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'No hemos podido guardar tu opinión.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <View style={{ backgroundColor: colors.suave, borderRadius: radius.md, padding: 16, gap: 12 }}>
      {mia.resena ? (
        <Texto>
          {TEXTO_ESTADO[mia.resena.estado]}
          {mia.resena.estado === 'rechazada' && mia.resena.motivoRechazo ? ` Motivo: ${mia.resena.motivoRechazo}` : ''}
        </Texto>
      ) : (
        <Titulo nivel={3}>¿Qué te ha parecido?</Titulo>
      )}
      {abierto ? (
        <>
          <View style={{ flexDirection: 'row', gap: 4 }} accessibilityRole="radiogroup" accessibilityLabel="Estrellas">
            {[1, 2, 3, 4, 5].map((e) => (
              <Pressable
                key={e}
                accessibilityRole="radio"
                accessibilityState={{ checked: estrellas === e }}
                accessibilityLabel={`${e} ${e === 1 ? 'estrella' : 'estrellas'}`}
                onPress={() => setEstrellas(e)}
                style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
              >
                <Text style={{ fontSize: 30, color: e <= estrellas ? colors.estrella : colors.linea }}>★</Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            accessibilityLabel="Tu opinión"
            placeholder="Cuenta qué tal te ha ido: calidad, tamaño, si llegó bien…"
            placeholderTextColor="#8a8880"
            multiline
            maxLength={2000}
            value={comentario}
            onChangeText={setComentario}
            style={{
              minHeight: 110,
              borderWidth: 1,
              borderColor: colors.linea,
              borderRadius: radius.sm,
              padding: 12,
              fontFamily: font.texto,
              fontSize: 16,
              color: colors.tinta,
              backgroundColor: colors.blanco,
              textAlignVertical: 'top',
            }}
          />
          {error ? <Aviso tipo="error">{error}</Aviso> : null}
          <Boton onPress={enviar} cargando={guardando} estilo={{ alignSelf: 'flex-start' }}>
            {mia.resena ? 'Guardar cambios' : 'Publicar opinión'}
          </Boton>
          <Texto apagado estilo={{ fontSize: 13 }}>
            Revisamos cada opinión antes de publicarla. Se verá tu nombre y la inicial de tu apellido.
          </Texto>
        </>
      ) : (
        <Boton variante="fantasma" onPress={() => setAbierto(true)} estilo={{ alignSelf: 'flex-start' }}>
          Cambiar mi opinión
        </Boton>
      )}
    </View>
  );
}
