import { Archivo_700Bold, Archivo_900Black } from '@expo-google-fonts/archivo';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, useFonts } from '@expo-google-fonts/inter';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AnalyticsProvider } from '../lib/analytics';
import { CarritoProvider } from '../lib/carrito';
import { SesionProvider } from '../lib/sesion';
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
        <TiendaProvider>
          <SesionProvider>
            <CarritoProvider>
              <Stack screenOptions={{ headerShown: false }} />
              <StatusBar style="light" />
            </CarritoProvider>
          </SesionProvider>
        </TiendaProvider>
      </AnalyticsProvider>
    </SafeAreaProvider>
  );
}
