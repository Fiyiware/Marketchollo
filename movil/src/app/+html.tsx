// HTML de la web (solo en el export estático): idioma, título, colores y el
// ajuste de altura para Safari en iPhone.
import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

// La app hace scroll dentro de su propio contenedor (no el documento), con
// html/body a 100% y body sin scroll. En Safari de iPhone, al abrir el teclado
// en un formulario (checkout), Safari desplaza el documento entero para
// enseñar el campo; como el body no hace scroll, al cerrarlo se queda
// desplazado: media pantalla en blanco (el fondo del body) que tapa la página
// y se come los toques. Arreglo:
//  - body fijo (no se puede desplazar) y alto = la parte visible de verdad
//    (100dvh; con el teclado abierto, visualViewport.height);
//  - si aun así el documento queda desplazado, se devuelve a su sitio;
//  - el campo con el foco se lleva a la vista dentro del contenedor.
const CSS = `
html,body{background:#ffffff;overscroll-behavior:none}
body{position:fixed;top:0;left:0;right:0;width:100%;height:100%;height:100dvh;height:var(--alto-visible,100dvh)}
#root{height:100%;height:100dvh;height:var(--alto-visible,100dvh)}
`;

const SCRIPT = `(function(){
  var vv = window.visualViewport;
  var raiz = document.documentElement;
  function ajustar(){
    var alto = vv ? vv.height : window.innerHeight;
    raiz.style.setProperty('--alto-visible', Math.round(alto) + 'px');
    if (window.scrollY || window.scrollX) window.scrollTo(0, 0);
  }
  function alFoco(e){
    var el = e.target;
    if (!el || !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
    setTimeout(function(){ ajustar(); if (el.scrollIntoView) el.scrollIntoView({ block: 'center' }); }, 300);
  }
  if (vv) { vv.addEventListener('resize', ajustar); vv.addEventListener('scroll', ajustar); }
  window.addEventListener('resize', ajustar);
  window.addEventListener('orientationchange', ajustar);
  window.addEventListener('scroll', ajustar, { passive: true });
  document.addEventListener('focusin', alFoco);
  document.addEventListener('focusout', function(){ setTimeout(ajustar, 100); });
  ajustar();
})();`;

export default function Html({ children }: PropsWithChildren) {
  return (
    <html lang="es">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <meta name="theme-color" content="#141414" />
        <meta name="description" content="Marketchollo: chollos de electrónica, hogar, moda, belleza y más, con envío a la península en 24–72 horas." />
        <title>Marketchollo · Chollos del día</title>
        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: CSS }} />
      </head>
      <body>
        {children}
        <script dangerouslySetInnerHTML={{ __html: SCRIPT }} />
      </body>
    </html>
  );
}
