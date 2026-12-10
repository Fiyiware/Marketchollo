// Tokens de diseño de Marketchollo (fuente: prototipo "Marketchollo" y
// colors_and_type.css en la raíz del repositorio).
//
// La idea: la etiqueta amarilla de precio de un puesto de chollos. Amarillo
// de campo, tinta casi negra, rojo para los descuentos y tarjetas blancas.
// Archivo 900 para precios y títulos; Inter para el texto.

export const colors = {
  amarillo: '#ffd60a', // la etiqueta: fondo de la banda de chollos y botones
  tinta: '#141414', // cabecera, texto y botón oscuro
  rojo: '#e8261c', // descuentos ("-45 %") y "Ahorras"
  blanco: '#ffffff',
  fondo: '#ffffff',
  suave: '#f4f3ee', // cajas de envío, resumen del carrito
  linea: '#e4e2d9',
  apagado: '#5d5b55', // texto secundario
  estrella: '#d98e00',
  verde: '#1f8a4c',
  railTexto: '#dddddd',
  railActivo: '#2b2b2b',
};

export const font = {
  titulo: 'Archivo_900Black',
  tituloBold: 'Archivo_700Bold',
  texto: 'Inter_400Regular',
  medio: 'Inter_500Medium',
  semi: 'Inter_600SemiBold',
};

export const radius = { sm: 8, md: 12, lg: 16, pill: 999 };

export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 7: 32, 8: 48 } as const;

// Ancho máximo del contenido en pantallas grandes (como el prototipo)
export const ANCHO_MAX = 1240;
// A partir de este ancho la web se ve "de escritorio": sin barra de pestañas,
// con carrito y cuenta en la cabecera.
export const ANCHO_ESCRITORIO = 900;
