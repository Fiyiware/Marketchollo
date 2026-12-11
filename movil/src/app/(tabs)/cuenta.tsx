// Cuenta: entrar o crear cuenta; con sesión, los pedidos.
import { Link, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { api, Pedido } from '../../lib/api';
import { euros } from '../../lib/dinero';
import { useSesion } from '../../lib/sesion';
import { colors, font, radius } from '../../theme/tokens';
import { FormularioAcceso } from '../../ui/formulario-acceso';
import { Pantalla } from '../../ui/pantalla';
import { Aviso, Boton, Cargando, Envoltorio, Texto, Titulo } from '../../ui/primitivos';
import { useTema } from '../../lib/tema';
import { titulos } from '../../lib/seo';

function MisPedidos({ token }: { token: string }) {
  const [pedidos, setPedidos] = useState<Pedido[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      api.misPedidos(token).then(setPedidos, (e: Error) => setError(e.message));
    }, [token]),
  );
  if (error) return <Aviso tipo="error">{error}</Aviso>;
  if (!pedidos) return <Cargando />;
  if (!pedidos.length) return <Texto apagado>Todavía no has hecho ningún pedido.</Texto>;
  return (
    <View style={{ gap: 10 }}>
      {pedidos.map((p) => (
        <Link key={p.id} href={`/pedido/${p.id}`} asChild>
          <Pressable
            accessibilityRole="link"
            style={{ borderWidth: 1, borderColor: colors.linea, borderRadius: radius.md, padding: 14, flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}
          >
            <View style={{ gap: 2, flex: 1 }}>
              <Text style={{ fontFamily: font.semi, color: colors.tinta }}>{p.numero}</Text>
              <Texto apagado estilo={{ fontSize: 13 }}>
                {new Date(p.fecha).toLocaleDateString('es-ES')} · {p.paquetes.reduce((s, x) => s + x.lineas.length, 0)} productos
              </Texto>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 2 }}>
              <Text style={{ fontFamily: font.titulo, fontSize: 18, color: colors.tinta }}>{euros(p.totalCent)}</Text>
              <Texto estilo={{ fontSize: 13 }}>{p.estadoTexto}</Texto>
            </View>
          </Pressable>
        </Link>
      ))}
    </View>
  );
}

export default function Cuenta() {
  useTema(); // se repinta al cambiar de modo
  const { sesion, cargando, salir } = useSesion();
  const { volver } = useLocalSearchParams<{ volver?: string }>();
  return (
    <Pantalla titulo={titulos.cuenta} noIndexar>
      <Envoltorio estilo={{ paddingVertical: 24, gap: 20 }}>
        {cargando ? (
          <Cargando />
        ) : sesion ? (
          <>
            <Titulo>Hola, {sesion.usuario.nombre}</Titulo>
            <Titulo nivel={2}>Mis pedidos</Titulo>
            <MisPedidos token={sesion.accessToken} />
            <Boton variante="fantasma" onPress={salir} estilo={{ alignSelf: 'flex-start' }}>
              Cerrar sesión
            </Boton>
          </>
        ) : (
          <>
            <Titulo>Tu cuenta</Titulo>
            <Texto apagado>Entra para comprar y seguir tus pedidos. Para mirar no hace falta.</Texto>
            <FormularioAcceso alEntrar={volver === 'checkout' ? () => router.replace('/checkout') : undefined} />
          </>
        )}
      </Envoltorio>
    </Pantalla>
  );
}
