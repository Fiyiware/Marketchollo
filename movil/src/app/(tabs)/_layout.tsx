// Pestañas del móvil: Inicio, Categorías, Carrito y Cuenta. En la web de
// escritorio se esconden: el carrito y la cuenta van en la cabecera.
import { Tabs } from 'expo-router';
import { House, LayoutGrid, ShoppingCart, User } from 'lucide-react-native';
import { useWindowDimensions } from 'react-native';
import { useCarrito } from '../../lib/carrito';
import { ANCHO_ESCRITORIO, colors, font } from '../../theme/tokens';

export default function LayoutPestanas() {
  const { width } = useWindowDimensions();
  const { unidades } = useCarrito();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.tinta,
        tabBarInactiveTintColor: '#8a8880',
        tabBarLabelStyle: { fontFamily: font.semi, fontSize: 11 },
        tabBarStyle: width >= ANCHO_ESCRITORIO ? { display: 'none' } : { borderTopColor: colors.linea },
        tabBarActiveBackgroundColor: '#fff8d1',
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Inicio', tabBarIcon: ({ color }) => <House size={22} color={color} /> }} />
      <Tabs.Screen name="categorias" options={{ title: 'Categorías', tabBarIcon: ({ color }) => <LayoutGrid size={22} color={color} /> }} />
      <Tabs.Screen
        name="carrito"
        options={{
          title: 'Carrito',
          tabBarIcon: ({ color }) => <ShoppingCart size={22} color={color} />,
          tabBarBadge: unidades || undefined,
          tabBarBadgeStyle: { backgroundColor: colors.amarillo, color: colors.tinta, fontFamily: font.semi },
        }}
      />
      <Tabs.Screen name="cuenta" options={{ title: 'Cuenta', tabBarIcon: ({ color }) => <User size={22} color={color} /> }} />
    </Tabs>
  );
}
