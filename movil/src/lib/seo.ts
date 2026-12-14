// Títulos de cada página para document.title en la web. Son los mismos que
// pone el servidor en el HTML (backend/src/seo/plantillas.ts): así el título
// no cambia al cargar ni al navegar. Si cambias uno, cambia el otro.

export const MARCA = 'Marketchollo';
const MAX_TITULO = 60;
const COLGANTES = /\s+(?:a|al|con|de|del|e|el|en|la|las|lo|los|o|para|por|sin|su|sus|u|un|una|y|y\/o|x)$/i;
const PUNTUACION = /[\s,;:·|\-–—(]+$/;

/** Corta por palabra sin pasar de `max` (sin dejar "con", "de"... colgando). */
export function recortar(texto: string, max: number): string {
  const t = texto.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const corte = t.slice(0, max + 1);
  const ultimo = corte.lastIndexOf(' ');
  let r = (ultimo > max * 0.5 ? corte.slice(0, ultimo) : t.slice(0, max)).replace(PUNTUACION, '').trim();
  for (;;) {
    const sin = r.replace(COLGANTES, '').replace(PUNTUACION, '').trim();
    if (sin === r || !sin) break;
    r = sin;
  }
  return r;
}

/** 990 → "9,90 €" (con espacio normal, igual que el servidor) */
function euros(cent: number): string {
  const [ent, dec] = (cent / 100).toFixed(2).split('.');
  return `${ent.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${dec} €`;
}

const conSufijo = (nombre: string, sufijo: string) => `${recortar(nombre, MAX_TITULO - sufijo.length)}${sufijo}`;

export const titulos = {
  portada: `${MARCA} | Chollos online con envío en 24-72 h`,
  categorias: `Todas las categorías | ${MARCA}`,
  buscar: `Buscar chollos | ${MARCA}`,
  carrito: `Carrito | ${MARCA}`,
  combinar: `Completa tu paquete | ${MARCA}`,
  checkout: `Finalizar compra | ${MARCA}`,
  cuenta: `Mi cuenta | ${MARCA}`,
  admin: `Panel | ${MARCA}`,
  pedido: `Tu pedido | ${MARCA}`,
  recuperar: `Recuperar contraseña | ${MARCA}`,
  restablecer: `Nueva contraseña | ${MARCA}`,
  noEncontrada: `Página no encontrada | ${MARCA}`,
  // «Enlace en la bio» de Instagram y TikTok (/redes)
  redes: `Los productos de nuestros vídeos | ${MARCA}`,
  devoluciones: (dias: number) => `Devoluciones en ${dias} días y garantía de 3 años | ${MARCA}`,
  categoria(nombre: string, padre?: string | null) {
    if (!padre) return conSufijo(nombre, `: chollos online | ${MARCA}`);
    const largo = `${nombre} baratos y chollos | ${MARCA}`;
    if (largo.length <= MAX_TITULO) return largo;
    const conPadre = conSufijo(nombre, ` | ${padre} | ${MARCA}`);
    return conPadre.length <= MAX_TITULO ? conPadre : conSufijo(nombre, ` | ${MARCA}`);
  },
  // Colección de temporada (/navidad): el nombre de la fase en curso
  coleccion: (nombre: string) => conSufijo(nombre, ` | ${MARCA}`),
  producto: (nombre: string, precioCent: number) => conSufijo(nombre, ` por ${euros(precioCent)} | ${MARCA}`),
};
