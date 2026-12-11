import { Link } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useSesion } from '../lib/sesion';
import { Campo } from './campo';
import { Aviso, Boton, Chip, Texto } from './primitivos';

export function FormularioAcceso({ alEntrar }: { alEntrar?: () => void }) {
  const { entrar, registrarse } = useSesion();
  const [modo, setModo] = useState<'entrar' | 'registro'>('entrar');
  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  const enviar = async () => {
    setCargando(true);
    setError(null);
    try {
      if (modo === 'entrar') await entrar(email, password);
      else await registrarse(nombre, email, password);
      alEntrar?.();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCargando(false);
    }
  };

  return (
    <View style={{ gap: 14, maxWidth: 440, width: '100%' }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip activo={modo === 'entrar'} onPress={() => setModo('entrar')}>
          Ya tengo cuenta
        </Chip>
        <Chip activo={modo === 'registro'} onPress={() => setModo('registro')}>
          Soy nuevo
        </Chip>
      </View>
      {modo === 'registro' ? <Campo etiqueta="Nombre" value={nombre} onChangeText={setNombre} autoComplete="name" /> : null}
      <Campo etiqueta="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      <Campo
        etiqueta="Contraseña"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'}
        onSubmitEditing={enviar}
        placeholder={modo === 'registro' ? 'Mínimo 8 caracteres' : undefined}
      />
      {error ? <Aviso tipo="error">{error}</Aviso> : null}
      <Boton onPress={enviar} cargando={cargando}>
        {modo === 'entrar' ? 'Entrar' : 'Crear cuenta'}
      </Boton>
      {modo === 'entrar' ? (
        <Texto apagado estilo={{ fontSize: 14 }}>
          <Link href={{ pathname: '/recuperar', params: email.trim() ? { email: email.trim() } : {} }}>¿Has olvidado tu contraseña?</Link>
        </Texto>
      ) : null}
    </View>
  );
}
