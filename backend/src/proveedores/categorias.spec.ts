import { ARBOL, clasificar, traducirCategoria } from './categorias';

const cat = (nombre: string, proveedor?: string) => clasificar(nombre, proveedor).categoriaId;
const sub = (nombre: string, proveedor?: string) => clasificar(nombre, proveedor).subcategoriaId;

describe('árbol de categorías', () => {
  it('12 categorías + Otros, con subcategorías de id único', () => {
    expect(ARBOL.map((c) => c.id)).toEqual([
      'hogar', 'belleza', 'electronica', 'juguetes', 'salud', 'moda', 'deporte', 'bricolaje', 'jardin', 'coche', 'mascotas', 'papeleria', 'otros',
    ]);
    const ids = ARBOL.flatMap((c) => [c.id, ...c.subcategorias.map((s) => s.id)]);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('clasificación con palabras completas (fallos de la auditoría)', () => {
  it('electr: "eléctrico" ya no es Electrónica', () => {
    expect(cat('Picador eléctrico de verduras', 'Electrónica')).toBe('hogar');
    expect(cat('Calefactor eléctrico 2000W', 'Electrónica')).toBe('hogar');
    expect(cat('Báscula de cocina digital', 'Electrónica')).toBe('hogar');
  });

  it('casa: "…en casa" no manda a Hogar', () => {
    expect(cat('Rizador de Pelo Profesional en Casa', 'Hogar y cocina')).toBe('belleza');
    expect(cat('Entrenador Abdominal para Entrenar Desde Casa', 'Hogar y cocina')).toBe('deporte');
  });

  it('salud: "saludable" no es Belleza', () => {
    expect(cat('Air Fryer 1400W 4.5L – Freidora de Aire Saludable', 'Belleza')).toBe('hogar');
    expect(sub('Air Fryer 1400W 4.5L – Freidora de Aire Saludable', 'Belleza')).toBe('hogar-electro');
    expect(cat('Cocedor de Huevos Eléctrico Saludable')).toBe('hogar');
  });

  it('zapat/ropa: zapateros, percheros y planchas de ropa son Hogar', () => {
    expect(sub('Zapatero 6 plantas para 30 pares de zapatos')).toBe('hogar-organizacion');
    expect(sub('Perchero Extensible Ajustable – Sin Taladro')).toBe('hogar-organizacion');
    expect(sub('Plancha de Ropa de Vapor Vertical')).toBe('hogar-ropa');
    expect(cat('Zapatillas urbanas ligeras')).toBe('moda');
  });

  it('juego: "juego de destornilladores" es Bricolaje', () => {
    expect(cat('Juego de destornilladores de precisión 25 piezas', 'Juguetes y juegos')).toBe('bricolaje');
    expect(cat('Juego de mesa familiar')).toBe('juguetes');
  });

  it('solar: crema solar y powerbank solar no son Jardín', () => {
    expect(cat('Crema Solar con Coenzima Q10 SPF50', 'Jardín')).toBe('belleza');
    expect(cat('Powerbank con panel solar 20000mAh', 'Jardín')).toBe('electronica');
    expect(sub('Foco LED con placa solar 100W', 'Iluminación')).toBe('jardin-solar');
  });

  it('nada de trozos de palabra: temporizador, barbacoa, muñeca (del brazo)', () => {
    expect(cat('Barbacoa portátil de carbón', 'Hogar y cocina')).toBe('hogar');
    expect(cat('Enchufe con temporizador', 'Hogar y cocina')).toBe('hogar');
    expect(cat('Smartwatch – Tecnología en tu Muñeca', 'Electrónica')).toBe('electronica');
  });

  it('sin regla por nombre, manda la categoría del proveedor', () => {
    const c = clasificar('Artículo multiuso', 'Coche y moto');
    expect(c).toMatchObject({ categoriaId: 'coche', origen: 'proveedor', dudosa: false });
    expect(clasificar('Artículo multiuso', 'pae')).toMatchObject({ categoriaId: 'hogar', subcategoriaId: 'hogar-electro' });
  });

  it('es dudosa si nombre y proveedor no encajan, o si acaba en Otros', () => {
    expect(clasificar('Masajeador cervical', 'Coche y moto').dudosa).toBe(true);
    expect(clasificar('Masajeador cervical', 'Salud y cuidado personal').dudosa).toBe(false);
    expect(clasificar('Cosa rara', 'tendencias')).toMatchObject({ categoriaId: 'otros', dudosa: true });
  });

  it('plurales: el singular también vale (destornillador, rotulador, marcador, auricular, reloj...)', () => {
    expect(cat('Destornillador eléctrico de precisión', 'Hogar y cocina')).toBe('bricolaje');
    expect(cat('Destornilladores de precisión 24 en 1')).toBe('bricolaje');
    expect(cat('Rotulador permanente negro')).toBe('papeleria');
    expect(cat('Marcador fluorescente')).toBe('papeleria');
    expect(sub('Auricular bluetooth deportivo')).toBe('electronica-audio');
    expect(sub('Reloj G500 Smart', 'Electrónica')).toBe('electronica-relojes');
    expect(sub('Zapatilla de deporte transpirable')).toBe('moda-calzado');
    expect(sub('Calcetín térmico')).toBe('moda-ropa');
  });

  it('coches de juguete a Juguetes; las consolas retro se quedan en Juguetes', () => {
    for (const n of ['Coche Aire', 'Coche Stunt', 'Coche Drift Stunt controlado por gestos', 'Coche teledirigido todoterreno', 'Coche controlado por gestos', 'Coche Anticaida', 'Coche de Juguete Todo Terreno']) {
      expect([n, cat(n, 'Juguetes y juegos')]).toEqual([n, 'juguetes']);
    }
    expect(sub('Coche Stunt', 'Juguetes y juegos')).toBe('juguetes-drones');
    expect(sub('Consola Gameboy Retro Portátil con 400 Juegos', 'Electrónica')).toBe('juguetes-consolas');
    // Lo que sí es del coche sigue en Coche y moto
    expect(cat('Cargador para coche', 'Coche y moto')).toBe('coche');
    expect(cat('Organizador de maletero de coche', 'Coche y moto')).toBe('coche');
  });

  it('falsos positivos: gatito, inteligente, brochas', () => {
    expect(sub('Rizador de Pelo Modelo Gatito', 'Belleza')).toBe('belleza-cabello');
    expect(cat('Juguete para gatos', 'Productos para mascotas')).toBe('mascotas');
    expect(sub('Cubo de Basura Plegable con Sensor Inteligente', 'Hogar y cocina')).toBe('hogar-limpieza');
    expect(sub('Dispensador Automático de Jabón Inteligente', 'Hogar y cocina')).toBe('hogar-bano');
    expect(cat('Bomba de vacío inteligente', 'Hogar y cocina')).toBe('hogar');
    expect(sub('Set de brochas de maquillaje 12 piezas', 'Belleza')).toBe('belleza-maquillaje');
    expect(cat('Brocha para pintar paredes', 'Bricolaje y herramientas')).toBe('bricolaje');
    expect(cat('Rodillo de pintura antigoteo para paredes', 'Hogar y cocina')).toBe('bricolaje');
  });

  it('dudosa si la categoría no es la que corresponde a la de Dropea', () => {
    expect(clasificar('Consola retro portátil', 'Electrónica').dudosa).toBe(true);
    expect(clasificar('Aspirador de mano para hogar y coche', 'Hogar y cocina').dudosa).toBe(true);
    expect(clasificar('Air fryer 4,5 L', 'Hogar y cocina').dudosa).toBe(false);
    // Sin categoría del proveedor no hay con qué comparar
    expect(clasificar('Air fryer 4,5 L').dudosa).toBe(false);
  });

  it('productos para adultos: Salud › Masaje', () => {
    expect(clasificar('Masajeador sensual para parejas', 'Salud y cuidado personal')).toMatchObject({ categoriaId: 'salud', subcategoriaId: 'salud-masaje' });
    expect(sub('Juguete sexual para adultos', 'Juguetes y juegos')).toBe('salud-masaje');
    expect(sub('Vibrador succionador de clítoris')).toBe('salud-masaje');
  });

  it('láser, control remoto o mando a distancia solo hacen juguete si Dropea dice Juguetes', () => {
    expect(cat('Soporte de móvil de coche con mando a distancia', 'Coche y moto')).toBe('coche');
    expect(cat('Cargador de coche con control remoto', 'Coche y moto')).toBe('coche');
    expect(cat('Parasol coche láser', 'Coche y moto')).toBe('coche');
    expect(sub('Coche Controlado por Laser', 'Juguetes y juegos')).toBe('juguetes-drones');
  });

  it('corrector postural a Salud; corrector de ojeras a Maquillaje', () => {
    expect(sub('Corrector Postural Ajustable', 'Salud y cuidado personal')).toBe('salud-masaje');
    expect(sub('Corrector de ojeras líquido', 'Belleza')).toBe('belleza-maquillaje');
  });

  it('cepillos de dientes a Belleza (higiene bucal); despertador y timbre a Gadgets', () => {
    expect(sub('Set de cepillos de dientes SC-208', 'Salud y cuidado personal')).toBe('belleza-bucal');
    expect(sub('Despertador Inteligente', 'Electrónica')).toBe('electronica-gadgets');
    expect(sub('Timbre inteligente', 'Electrónica')).toBe('electronica-gadgets');
  });

  it('Salud o Belleza: si solo lo decide "Salud y cuidado personal", queda dudosa', () => {
    expect(clasificar('Artículo multiuso', 'Salud y cuidado personal')).toMatchObject({ categoriaId: 'belleza', dudosa: true });
    expect(clasificar('Masajeador cervical', 'Salud y cuidado personal').dudosa).toBe(false);
    expect(clasificar('Masajeador cervical', 'Belleza').dudosa).toBe(true);
  });

  it('Iluminación de Dropea sin pista en el nombre: Hogar › Iluminación, no dudosa', () => {
    expect(clasificar('Artículo decorativo', 'Iluminación')).toMatchObject({ categoriaId: 'hogar', subcategoriaId: 'hogar-iluminacion', dudosa: false });
  });

  it('secador iónico/supersónico: Cabello solo si Dropea lo tiene en Belleza o Salud', () => {
    expect(sub('Secador supersónico', 'Salud y cuidado personal')).toBe('belleza-cabello');
    expect(sub('Secador iónico', 'Belleza')).toBe('belleza-cabello');
    expect(cat('Secador supersónico 5 en 1', 'Bricolaje y herramientas')).toBe('bricolaje');
  });

  it('juguete para adultos sí cuenta como adulto', () => {
    expect(sub('Juguete para adultos', 'Juguetes y juegos')).toBe('salud-masaje');
  });

  it('"para adultos" suelto no basta', () => {
    expect(cat('Puzzle 1000 piezas para adultos', 'Juguetes y juegos')).toBe('juguetes');
    expect(sub('Masajeador íntimo para adultos')).toBe('salud-masaje');
  });

  it('ropa de invierno: leggins (con una g), medias, panty, bata y manta con mangas', () => {
    expect(sub('Leggins térmicos con forro de terciopelo talla única')).toBe('moda-ropa');
    expect(sub('Leggins térmico cintura alta', 'Belleza')).toBe('moda-ropa');
    expect(sub('Leggings deportivos de mujer')).toBe('moda-ropa');
    expect(sub('Medias térmicas forradas')).toBe('moda-ropa');
    expect(sub('Panty térmico translúcido forrado en felpa')).toBe('moda-ropa');
    expect(sub('Pantys de compresión')).toBe('moda-ropa');
    expect(sub('Bata-manta con capucha')).toBe('moda-ropa');
    expect(sub('Sudadera manta con capucha extragrande')).toBe('moda-ropa');
    expect(sub('Manta con mangas y bolsillo grande')).toBe('moda-ropa');
    expect(sub('Bata de estar por casa')).toBe('moda-ropa');
    // Lo que no es ropa sigue donde estaba
    expect(sub('Manta eléctrica doble')).toBe('hogar-clima');
    expect(sub('Rodillera térmica')).toBe('salud-masaje');
    expect(cat('Zapatillas de casa antideslizantes')).toBe('moda');
  });

  it('traducirCategoria (compatibilidad) da la principal', () => {
    expect(traducirCategoria('Hogar y cocina', 'Sartén antiadherente 28 cm')).toBe('hogar');
  });
});
