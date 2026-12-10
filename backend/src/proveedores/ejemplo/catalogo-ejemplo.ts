// Catálogo de ejemplo, el mismo del prototipo de diseño. Sirve para que la
// tienda funcione en local y en pruebas sin claves de ningún proveedor.
//
// Los costes de Dropea marcados con (real) son los que vimos en su panel en
// diciembre de 2026; el resto son inventados, del orden de magnitud normal.
// Lo que pasa de 30 € va a BigBuy, que es donde decidimos que compensa.
import { IdProveedor, ProductoProveedor } from '../adaptador';
import { IdCategoria } from '../categorias';

type Fila = [
  id: string,
  proveedor: IdProveedor,
  categoria: IdCategoria,
  nombre: string,
  costeCent: number,
  pvrCent: number,
  pesoGramos: number,
  opciones: string[],
  valoracion: number,
  opiniones: number,
];

const FILAS: Fila[] = [
  ['auriculares', 'dropea', 'electronica', 'Auriculares inalámbricos con cancelación de ruido', 415, 2499, 200, ['Negro', 'Blanco', 'Azul'], 4.5, 2140], // (real)
  ['reloj', 'dropea', 'electronica', 'Reloj inteligente deportivo con pulsómetro', 1250, 4990, 150, ['Negro', 'Rosa'], 4.3, 987],
  ['altavoz', 'dropea', 'electronica', 'Mini altavoz Bluetooth resistente al agua', 315, 1999, 300, ['Rojo', 'Negro', 'Verde'], 4.6, 3310], // (real)
  ['cargador', 'dropea', 'electronica', 'Cargador rápido 65 W con tres puertos', 790, 2799, 200, ['Blanco'], 4.7, 1502],
  ['lampara', 'dropea', 'hogar', 'Lámpara de mesa LED regulable', 920, 3490, 900, ['Arena', 'Negro'], 4.4, 640],
  ['batidora', 'dropea', 'hogar', 'Batidora portátil recargable', 509, 2490, 600, ['Blanco', 'Rosa'], 4.4, 1210], // (real)
  ['sarten', 'dropea', 'hogar', 'Sartén antiadherente', 980, 3250, 1400, ['24 cm', '28 cm'], 4.5, 1890],
  ['organizador', 'dropea', 'hogar', 'Organizador de cocina giratorio', 560, 1990, 700, ['Pequeño', 'Grande'], 4.2, 301],
  ['mochila', 'dropea', 'moda', 'Mochila antirrobo para portátil', 1190, 3999, 900, ['Gris', 'Negro'], 4.6, 2875],
  ['gafas', 'dropea', 'moda', 'Gafas de sol polarizadas', 390, 2499, 100, ['Negro', 'Carey'], 4.1, 760],
  ['camiseta', 'dropea', 'moda', 'Camiseta básica de algodón', 310, 1499, 200, ['S', 'M', 'L', 'XL'], 4.3, 3920],
  ['serum', 'dropea', 'belleza', 'Sérum facial con vitamina C', 350, 1990, 100, ['30 ml'], 4.4, 1655],
  ['ipl', 'dropea', 'belleza', 'Depiladora IPL de luz pulsada', 2498, 7990, 800, ['Blanco'], 4.5, 820], // (real)
  ['brochas', 'dropea', 'belleza', 'Set de brochas de maquillaje', 480, 2500, 300, ['12 piezas'], 4.6, 2240],
  ['esterilla', 'dropea', 'deporte', 'Esterilla de yoga antideslizante', 690, 2990, 1200, ['Verde', 'Morado'], 4.7, 1340],
  ['botella', 'dropea', 'deporte', 'Botella térmica de acero 750 ml', 430, 2100, 450, ['Coral', 'Negro', 'Menta'], 4.8, 4100],
  ['balon', 'dropea', 'deporte', 'Balón de fútbol talla 5', 560, 2499, 450, ['Talla 5'], 4.5, 690],
  ['bloques', 'dropea', 'juguetes', 'Bloques de construcción 500 piezas', 850, 3990, 1100, ['500 piezas'], 4.7, 1780],
  ['peluche', 'dropea', 'juguetes', 'Peluche oso gigante 60 cm', 720, 2990, 900, ['Marrón', 'Crema'], 4.8, 950],
  ['pelota', 'dropea', 'mascotas', 'Juguete pelota para morder (pack de 3)', 190, 1199, 300, ['Pack de 3'], 4.2, 1205],
  ['cama', 'dropea', 'mascotas', 'Cama redonda para perro y gato', 820, 3500, 1500, ['S', 'M', 'L'], 4.6, 2010],
  ['solares', 'dropea', 'jardin', 'Lámparas solares de jardín (6 uds.)', 690, 2990, 1300, ['Luz cálida', 'Luz fría'], 4.3, 1488],
  ['maceta', 'dropea', 'jardin', 'Maceta autorriego con planta artificial', 420, 1890, 800, ['Terracota', 'Blanco'], 4.1, 288],
  // A partir de aquí, BigBuy: productos de más de 30 € o de nicho
  ['zapatillas', 'bigbuy', 'moda', 'Zapatillas urbanas ligeras', 1990, 6490, 900, ['39', '40', '41', '42', '43'], 4.4, 1210],
  ['secador', 'bigbuy', 'belleza', 'Secador iónico compacto', 1790, 4490, 700, ['Lila', 'Negro'], 4.5, 820],
  ['mancuernas', 'bigbuy', 'deporte', 'Mancuernas ajustables 2 × 5 kg', 2290, 5490, 10500, ['2 × 5 kg'], 4.4, 512],
  ['coche', 'bigbuy', 'juguetes', 'Coche teledirigido todoterreno', 1690, 4990, 1200, ['Naranja', 'Azul'], 4.3, 610],
  ['comedero', 'bigbuy', 'mascotas', 'Comedero automático programable', 2590, 6990, 2200, ['Blanco'], 4.4, 433],
  ['manguera', 'bigbuy', 'jardin', 'Manguera extensible', 1490, 3990, 1600, ['15 m', '30 m'], 4.4, 1720],
];

export function catalogoEjemplo(proveedor: IdProveedor): ProductoProveedor[] {
  const salida: ProductoProveedor[] = [];
  FILAS.filter((f) => f[1] === proveedor).forEach((f, n) => {
    const [id, , categoriaId, nombre, costeCent, pvrCent, pesoGramos, opciones, valoracion, opiniones] = f;
    opciones.forEach((opcion, i) => {
      const ref = `${proveedor}-${id}-${i + 1}`;
      salida.push({
        refProveedor: ref,
        // En Dropea hay varios proveedores internos: repartimos el ejemplo
        // entre dos para que se vea cómo se parte un pedido.
        subproveedor: proveedor === 'dropea' ? `almacen-${(n % 2) + 1}` : undefined,
        grupo: `${proveedor}-${id}`,
        opcion: opciones.length > 1 ? opcion : undefined,
        categoriaId,
        nombre,
        descripcion: `${nombre}. Producto de ejemplo: el texto real llegará del proveedor.`,
        imagenes: [],
        costeCent,
        pvrCent,
        stock: 40 + ((n * 7 + i * 3) % 60),
        pesoGramos,
        plazoMinDias: proveedor === 'dropea' ? 1 : 2,
        plazoMaxDias: proveedor === 'dropea' ? 3 : 4,
        valoracion,
        opiniones,
      });
    });
  });
  return salida;
}
