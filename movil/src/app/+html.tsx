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

// Las categorías principales (backend/src/proveedores/categorias.ts → ARBOL)
const CATEGORIAS: [string, string][] = [
  ['hogar', 'Hogar y cocina'],
  ['electronica', 'Electrónica'],
  ['belleza', 'Belleza y cuidado personal'],
  ['moda', 'Moda y complementos'],
  ['juguetes', 'Juguetes y bebés'],
  ['salud', 'Salud y bienestar'],
  ['deporte', 'Deporte y aire libre'],
  ['bricolaje', 'Bricolaje y herramientas'],
  ['jardin', 'Jardín y exterior'],
  ['coche', 'Coche y moto'],
  ['mascotas', 'Mascotas'],
  ['papeleria', 'Papelería y manualidades'],
];

export default function Html({ children }: PropsWithChildren) {
  return (
    <html lang="es">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <meta name="theme-color" content="#141414" />
        {/* De reserva (expo start): en producción el servidor (backend/src/seo) quita
            estos dos y pone el título, la descripción, canonical, Open Graph y
            JSON-LD de cada página. También quita el <title data-rh> vacío de expo-router. */}
        <meta name="description" content="Chollos de electrónica, hogar, moda y belleza con envío a la península en 24-72 h y devolución en 14 días." />
        <title>Marketchollo | Chollos online con envío en 24-72 h</title>
        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: CSS }} />
      </head>
      <body>
        {/* Sin JavaScript: enlaces reales para llegar a las categorías */}
        <noscript>
          <p>
            Marketchollo: chollos online con envío a la península. <a href="/categorias">Todas las categorías</a>
          </p>
          <ul>
            {CATEGORIAS.map(([id, nombre]) => (
              <li key={id}>
                <a href={`/categoria/${id}`}>{nombre}</a>
              </li>
            ))}
            <li>
              <a href="/devoluciones">Devoluciones</a>
            </li>
          </ul>
        </noscript>
        {children}
        <script dangerouslySetInnerHTML={{ __html: SCRIPT }} />
      </body>
    </html>
  );
}
