import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { api, Categoria } from '../../lib/api';
import { colors, font, radius } from '../../theme/tokens';
import { FotoCategoria } from '../../ui/foto-categoria';
import { Pantalla } from '../../ui/pantalla';
import { Aviso, Cargando, Envoltorio, Titulo } from '../../ui/primitivos';
import { useTema } from '../../lib/tema';
import { titulos } from '../../lib/seo';

export default function Categorias() {
  useTema(); // se repinta al cambiar de modo
  const [categorias, setCategorias] = useState<Categoria[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.categorias().then(setCategorias, (e: Error) => setError(e.message));
  }, []);

  return (
    <Pantalla titulo={titulos.categorias}>
      <Envoltorio estilo={{ paddingVertical: 24, gap: 16 }}>
        <Titulo>Categorías</Titulo>
        {error ? <Aviso tipo="error">{error}</Aviso> : null}
        {!categorias && !error ? <Cargando /> : null}
        <View style={{ gap: 10 }}>
          {categorias?.map((c) => {
            return (
              <Link key={c.id} href={`/categoria/${c.id}`} asChild>
                <Pressable
                  accessibilityRole="link"
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: radius.md, borderWidth: 1, borderColor: colors.linea }}
                >
                  {/* Foto de su más vendido; sin foto, el icono de siempre */}
                  <FotoCategoria id={c.id} color={c.color} imagen={c.imagen} alternativas={c.alternativas} tamano={64} radio={radius.sm} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: font.semi, fontSize: 16, color: colors.tinta }}>{c.nombre}</Text>
                    <Text style={{ fontFamily: font.texto, fontSize: 13, color: colors.apagado }}>{c.productos} productos</Text>
                  </View>
                </Pressable>
              </Link>
            );
          })}
        </View>
      </Envoltorio>
    </Pantalla>
  );
}
