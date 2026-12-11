// Título de la pestaña del navegador (document.title) en la web. El servidor
// ya lo pone en el HTML (con descripción, canonical...); esto lo mantiene al
// navegar dentro de la app. Solo la pantalla visible lo pone: las pestañas
// (Inicio, Categorías...) siguen montadas al cambiar de una a otra.
import { useIsFocused } from 'expo-router';
import Head from 'expo-router/head';

export function TituloPagina({ titulo, noIndexar, sinReferrer }: { titulo: string; noIndexar?: boolean; sinReferrer?: boolean }) {
  const enfocada = useIsFocused();
  if (!enfocada) return null;
  return (
    <Head>
      <title>{titulo}</title>
      {noIndexar ? <meta name="robots" content="noindex,nofollow" /> : null}
      {sinReferrer ? <meta name="referrer" content="no-referrer" /> : null}
    </Head>
  );
}
