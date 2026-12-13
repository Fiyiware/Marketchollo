import { Archivo_700Bold, Archivo_900Black } from '@expo-google-fonts/archivo';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, useFonts } from '@expo-google-fonts/inter';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AnalyticsProvider } from '../lib/analytics';
import { CarritoProvider } from '../lib/carrito';
import { RastreadorDeOrigen } from '../lib/origen';
import { SesionProvider } from '../lib/sesion';
import { TemaProvider } from '../lib/tema';
import { VueloProvider } from '../lib/vuelo';
import { TiendaProvider } from '../lib/tienda';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fuentes] = useFonts({
    Archivo_700Bold,
    Archivo_900Black,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
  });

  useEffect(() => {
    if (fuentes) void SplashScreen.hideAsync();
  }, [fuentes]);

  if (!fuentes) return null;

  return (
    <SafeAreaProvider>
      <AnalyticsProvider>
        {/* UTM de la visita (enlace de la bio, anuncios): se manda con el pedido */}
        <RastreadorDeOrigen />
        <TiendaProvider>
          <SesionProvider>
            <CarritoProvider>
              <TemaProvider>
                <VueloProvider>
                  {/* La ficha entra con un fundido: la foto llega volando desde la tarjeta */}
                  <Stack screenOptions={{ headerShown: false }}>
                    <Stack.Screen name="producto/[id]" options={{ animation: 'fade', animationDuration: 220 }} />
                  </Stack>
                </VueloProvider>
                {/* La cabecera es negra en los dos modos */}
                <StatusBar style="light" />
              </TemaProvider>
            </CarritoProvider>
          </SesionProvider>
        </TiendaProvider>
      </AnalyticsProvider>
    </SafeAreaProvider>
  );
}

