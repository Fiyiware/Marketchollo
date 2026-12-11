import { claveDuplicado, motivosCalidad } from './calidad';

const base = { nombre: 'Lámpara', refProveedor: '12345', proveedorId: 'dropea' };

describe('calidad del catálogo (solo marca, nunca borra)', () => {
  it('productos de prueba, upsell, vapeo y para adultos', () => {
    expect(motivosCalidad({ ...base, nombre: 'suplemento' })).toEqual(['Raro: parece un producto de prueba']);
    expect(motivosCalidad({ ...base, nombre: 'prueba producto' })).toEqual(['Raro: parece un producto de prueba']);
    expect(motivosCalidad({ ...base, nombre: 'Power Burn Extra Unit (upsell)' })[0]).toMatch(/upsell/);
    expect(motivosCalidad({ ...base, nombre: 'Pods Desechables 600 Vape' })[0]).toMatch(/vapeo/);
    expect(motivosCalidad({ ...base, nombre: 'Masajeador Sensual' })[0]).toMatch(/adultos/);
    expect(motivosCalidad({ ...base, nombre: 'Puzzle 1000 piezas para adultos' })).toEqual([]);
    expect(motivosCalidad({ ...base, nombre: 'Juguete para adultos' })[0]).toMatch(/adultos/);
    // "Suplemento vitamínico" no es una prueba
    expect(motivosCalidad({ ...base, nombre: 'Suplemento vitamínico de magnesio' })).toEqual([]);
  });

  it('catálogo de ejemplo, marca de vendedor, duplicados y categoría dudosa', () => {
    expect(motivosCalidad({ ...base, refProveedor: 'bigbuy-secador-1' })).toEqual(['Producto de ejemplo: no se puede enviar']);
    expect(motivosCalidad({ ...base, nombreProveedor: 'Antena TV Green Lyca GL70888' })[0]).toMatch(/marca de vendedor/);
    expect(motivosCalidad({ ...base, mismoNombre: 8 })).toEqual(['Posible duplicado: 8 fichas con el mismo nombre']);
    expect(motivosCalidad({ ...base, categoriaDudosa: true, categoriaProveedor: 'Belleza' })).toEqual(['Categoría dudosa (en el proveedor: Belleza)']);
  });

  it('descripción con texto para revendedores, vacía o pobre (mirada como la ve el cliente)', () => {
    // Lo que el filtro ya quita no se marca: el cliente no lo ve
    expect(motivosCalidad({ ...base, nombre: 'Juego de memoria', descripcion: 'Juego de memoria de madera para entrenar la memoria y la concentración jugando en familia, para niños y adultos.\n\n• Alta demanda: arrasan en redes.' })).toEqual([]);
    expect(motivosCalidad({ ...base, descripcion: '' })).toEqual(['Descripción vacía o pobre: el cliente no ve ninguna']);
    expect(motivosCalidad({ ...base, nombre: 'Lámpara LED', descripcion: 'Lámpara LED' })).toEqual(['Descripción vacía o pobre: apenas dice más que el nombre']);
    // Todo era texto para revendedores: al cliente no le queda nada
    expect(motivosCalidad({ ...base, descripcion: '## Alta demanda\n\nSe vende sola en TikTok.' })).toEqual(['Descripción vacía o pobre: el cliente no ve ninguna']);
    // Sin descripción en los datos (otros usos), no se mira
    expect(motivosCalidad(base)).toEqual([]);
  });

  it('la clave de duplicado ignora mayúsculas, tildes y signos', () => {
    expect(claveDuplicado('Máquina cortapelo profesional')).toBe(claveDuplicado('MAQUINA CORTAPELO PROFESIONAL!'));
  });
});
