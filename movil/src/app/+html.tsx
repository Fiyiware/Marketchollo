// HTML de la web (solo en el export estático): idioma, título y colores.
import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

export default function Html({ children }: PropsWithChildren) {
  return (
    <html lang="es">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <meta name="theme-color" content="#141414" />
        <meta name="description" content="Marketchollo: chollos de electrónica, hogar, moda, belleza y más, enviados desde España en 24–72 horas." />
        <title>Marketchollo · Chollos del día</title>
        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: 'body{background:#ffffff}' }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
