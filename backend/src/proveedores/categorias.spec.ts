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

  it('traducirCategoria (compatibilidad) da la principal', () => {
    expect(traducirCategoria('Hogar y cocina', 'Sartén antiadherente 28 cm')).toBe('hogar');
  });
});
