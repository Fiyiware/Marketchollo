// Elegir contraseña nueva con el enlace del correo (/restablecer?t=...). Al
// guardarla queda la sesión abierta y se va a "Mis pedidos".
import Head from 'expo-router/head';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api } from '../lib/api';
import { useSesion } from '../lib/sesion';
import { useTema } from '../lib/tema';
import { Campo } from '../ui/campo';
import { Pantalla } from '../ui/pantalla';
import { Aviso, Boton, Envoltorio, Texto, Titulo } from '../ui/primitivos';

export default function Restablecer() {
  useTema();
  const { t } = useLocalSearchParams<{ t?: string }>();
  const { abrir } = useSesion();
  const [password, setPassword] = useState('');
  const [repetida, setRepetida] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  const guardar = async () => {
    if (password.length < 8) return setError('La contraseña debe tener al menos 8 caracteres.');
    if (password !== repetida) return setError('Las dos contraseñas no coinciden.');
    setCargando(true);
    setError(null);
    try {
      abrir(await api.restablecerClave(t ?? '', password));
      router.replace('/cuenta');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCargando(false);
    }
  };

  return (
    <Pantalla atras>
      <Head>
        <title>Nueva contraseña · Marketchollo</title>
        <meta name="robots" content="noindex" />
        <meta name="referrer" content="no-referrer" />
      </Head>
      <Envoltorio estilo={{ paddingVertical: 24, gap: 16 }}>
        <Titulo>Elige tu contraseña nueva</Titulo>
        {!t ? (
          <View style={{ gap: 12 }}>
            <Aviso tipo="error">Este enlace no es válido o ha caducado.</Aviso>
            <Boton onPress={() => router.replace('/recuperar')} estilo={{ alignSelf: 'flex-start' }}>
              Pedir un enlace nuevo
            </Boton>
          </View>
        ) : (
          <View style={{ gap: 14, maxWidth: 440, width: '100%' }}>
            <Texto apagado>Mínimo 8 caracteres.</Texto>
            <Campo etiqueta="Contraseña nueva" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" />
            <Campo
              etiqueta="Repite la contraseña"
              value={repetida}
              onChangeText={setRepetida}
              secureTextEntry
              autoComplete="new-password"
              onSubmitEditing={guardar}
            />
            {error ? <Aviso tipo="error">{error}</Aviso> : null}
            <Boton onPress={guardar} cargando={cargando}>
              Guardar y entrar
            </Boton>
            {error?.includes('caducado') ? (
              <Boton variante="fantasma" onPress={() => router.replace('/recuperar')} estilo={{ alignSelf: 'flex-start' }}>
                Pedir un enlace nuevo
              </Boton>
            ) : null}
          </View>
        )}
      </Envoltorio>
    </Pantalla>
  );
}
