// Guardar cosas en el dispositivo (carrito, sesión). AsyncStorage funciona en
// iOS, Android y web (en web usa localStorage).
import AsyncStorage from '@react-native-async-storage/async-storage';

export async function leer<T>(clave: string): Promise<T | null> {
  try {
    const v = await AsyncStorage.getItem(clave);
    return v ? (JSON.parse(v) as T) : null;
  } catch {
    return null;
  }
}

export async function guardar(clave: string, valor: unknown): Promise<void> {
  try {
    if (valor === null || valor === undefined) await AsyncStorage.removeItem(clave);
    else await AsyncStorage.setItem(clave, JSON.stringify(valor));
  } catch {
    // Sin almacenamiento (modo privado de Safari): se sigue en memoria.
  }
}
