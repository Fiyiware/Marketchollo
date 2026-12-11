// Tokens de diseño de Marketchollo (fuente: prototipo "Marketchollo" y
// colors_and_type.css en la raíz del repositorio).
//
// La idea: la etiqueta amarilla de precio de un puesto de chollos. Amarillo
// de campo, tinta casi negra, rojo para avisos y tarjetas blancas.
// Archivo 900 para precios y títulos; Inter para el texto.

// Dos paletas: clara (crema y blanco) y oscura (casi negro). `colors` es la
// activa: el TemaProvider (lib/tema.tsx) la cambia con aplicarPaleta() y
// vuelve a pintar la app. Los "fijos" no cambian con el tema: la cabecera
// negra, el texto sobre amarillo y el blanco de los marcos de foto.
const CLARA = {
  amarillo: '#ffd60a', // la etiqueta: fondo de la banda de chollos y botones
  tinta: '#141414', // texto y botón oscuro (en oscuro pasa a crema)
  rojo: '#e8261c', // avisos y errores (nunca porcentajes de descuento: Directiva Omnibus)
  blanco: '#ffffff', // superficie de tarjetas y cajas (en oscuro, gris casi negro)
  superficie: '#ffffff',
  fondo: '#f4f2ea', // fondo de pantalla: crema
  suave: '#ebe8dd', // cajas de envío, resumen del carrito
  linea: '#e5e2d6',
  apagado: '#67645b', // texto secundario
  estrella: '#d98e00',
  verde: '#1f8a4c',
  railTexto: '#dddddd',
  railActivo: '#2b2b2b',
  // Barra de pestañas de cristal
  barra: 'rgba(255,255,255,0.78)',
  sombra: 'rgba(20,20,20,0.10)',
  esqueleto: '#e6e3d8',
  // Fijos
  negro: '#141414',
  blancoFijo: '#ffffff',
};

export type Paleta = typeof CLARA;

const OSCURA: Paleta = {
  ...CLARA,
  tinta: '#f4f2ea',
  blanco: '#181816',
  superficie: '#181816',
  fondo: '#0c0c0b',
  suave: '#1f1e1b',
  linea: '#2a2925',
  apagado: '#a19e92',
  estrella: '#f0b429',
  verde: '#3fbf73',
  barra: 'rgba(24,24,22,0.80)',
  sombra: 'rgba(0,0,0,0.45)',
  esqueleto: '#1f1e1b',
};

export type Modo = 'claro' | 'oscuro';

export const colors: Paleta = { ...CLARA };

/** Cambia la paleta activa (la llama el TemaProvider antes de pintar). */
export function aplicarPaleta(modo: Modo) {
  Object.assign(colors, modo === 'oscuro' ? OSCURA : CLARA);
}

export const font = {
  titulo: 'Archivo_900Black',
  tituloBold: 'Archivo_700Bold',
  texto: 'Inter_400Regular',
  medio: 'Inter_500Medium',
  semi: 'Inter_600SemiBold',
};

export const radius = { sm: 8, md: 12, lg: 16, xl: 24, pill: 999 };

export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 7: 32, 8: 48 } as const;

// Ancho máximo del contenido en pantallas grandes (como el prototipo)
export const ANCHO_MAX = 1240;
// A partir de este ancho la web se ve "de escritorio": sin barra de pestañas,
// con carrito y cuenta en la cabecera.
export const ANCHO_ESCRITORIO = 900;

/** ¿Está activa la paleta oscura? */
export function esOscuro() {
  return colors.fondo === OSCURA.fondo;
}
