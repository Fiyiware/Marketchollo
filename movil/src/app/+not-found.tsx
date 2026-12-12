// Página de "no encontrado" propia, en español. La exportación web la convierte
// en +not-found.html, que el servidor devuelve con un 404 en cualquier ruta que
// no exista (backend/src/common/web.ts). Antes salía la de Expo, en inglés.
import { Link } from 'expo-router';
import { View } from 'react-native';
import { titulos } from '../lib/seo';
import { useTema } from '../lib/tema';
import { colors, font } from '../theme/tokens';
import { Pantalla } from '../ui/pantalla';
import { Envoltorio, Texto, Titulo } from '../ui/primitivos';

const ENLACES: [string, '/' | '/categorias' | '/buscar' | '/devoluciones'][] = [
  ['Ir a la portada', '/'],
  ['Ver todas las categorías', '/categorias'],
  ['Buscar un producto', '/buscar'],
  ['Devoluciones y garantía', '/devoluciones'],
];

export default function NoEncontrada() {
  useTema();
  return (
    <Pantalla titulo={titulos.noEncontrada} noIndexar>
      <Envoltorio estilo={{ paddingVertical: 48, gap: 16, maxWidth: 640 }}>
        <Titulo>No encontramos esta página</Titulo>
        <Texto>
          Puede que el enlace esté mal escrito o que el producto ya no esté a la venta. Desde aquí puedes seguir buscando chollos:
        </Texto>
        <View style={{ gap: 10 }}>
          {ENLACES.map(([texto, href]) => (
            <Link key={href} href={href} style={{ fontFamily: font.semi, fontSize: 16, color: colors.tinta, textDecorationLine: 'underline' }}>
              {texto}
            </Link>
          ))}
        </View>
        <Texto apagado estilo={{ fontSize: 14 }}>
          ¿Buscabas un pedido? Abre el enlace del correo de confirmación o escríbenos a hola@marketchollo.com.
        </Texto>
      </Envoltorio>
    </Pantalla>
  );
}
