// "He olvidado mi contraseña": se pide el email y se manda un enlace (30 min)
// para elegir una nueva. La respuesta es la misma exista o no la cuenta.
import Head from 'expo-router/head';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api } from '../lib/api';
import { useTema } from '../lib/tema';
import { Campo } from '../ui/campo';
import { Pantalla } from '../ui/pantalla';
import { Aviso, Boton, Envoltorio, Texto, Titulo } from '../ui/primitivos';

export default function Recuperar() {
  useTema();
  const { email: inicial } = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(inicial ?? '');
  const [hecho, setHecho] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  const enviar = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('Pon el email con el que creaste tu cuenta.');
      return;
    }
    setCargando(true);
    setError(null);
    try {
      setHecho((await api.recuperarClave(email.trim())).mensaje);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCargando(false);
    }
  };

  return (
    <Pantalla atras>
      <Head>
        <title>Recuperar contraseña · Marketchollo</title>
        <meta name="robots" content="noindex" />
      </Head>
      <Envoltorio estilo={{ paddingVertical: 24, gap: 16 }}>
        <Titulo>¿Has olvidado tu contraseña?</Titulo>
        {hecho ? (
          <Aviso>{hecho}</Aviso>
        ) : (
          <View style={{ gap: 14, maxWidth: 440, width: '100%' }}>
            <Texto apagado>Escribe tu email y te mandamos un enlace para elegir una nueva. Vale durante 30 minutos.</Texto>
            <Campo
              etiqueta="Email"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
              onSubmitEditing={enviar}
            />
            {error ? <Aviso tipo="error">{error}</Aviso> : null}
            <Boton onPress={enviar} cargando={cargando}>
              Mandarme el enlace
            </Boton>
          </View>
        )}
      </Envoltorio>
    </Pantalla>
  );
}
