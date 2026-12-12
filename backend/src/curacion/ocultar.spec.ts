import { comparaMercado, motivoOcultar, motivosOcultar } from './ocultar';

const base = { refProveedor: '123', nombre: 'Lámpara de mesa', pvpCent: 1990 };
const prod = { produccion: true, adaptadorEnEjemplo: false };

describe('casos graves que se ocultan solos', () => {
  it('un producto normal va a la tienda', () => {
    expect(motivoOcultar(base, prod)).toBeNull();
  });

  it('el catálogo de ejemplo nunca llega al cliente en producción, ni forzándolo', () => {
    expect(motivoOcultar({ ...base, refProveedor: 'bigbuy-manguera-1' }, prod)).toMatch(/ejemplo/);
    expect(motivoOcultar({ ...base, publicarSiempre: true }, { ...prod, adaptadorEnEjemplo: true })).toMatch(/ejemplo/);
    // En local sí se ve (para probar la tienda sin claves)
    expect(motivoOcultar({ ...base, refProveedor: 'bigbuy-manguera-1' }, { produccion: false, adaptadorEnEjemplo: true })).toBeNull();
  });

  it('fichas de prueba y añadidos de venta', () => {
    expect(motivoOcultar({ ...base, nombre: 'Prueba producto' }, prod)).toMatch(/prueba/);
    expect(motivoOcultar({ ...base, nombre: 'Power Burn extra unit upsell' }, prod)).toMatch(/prueba/);
    expect(motivoOcultar({ ...base, nombre: 'Organizador a prueba de polvo' }, prod)).toBeNull();
  });

  it('vapeo: fuera siempre', () => {
    const vape = { ...base, nombre: 'Pods desechables Fizzy Pandora 12000 caladas vape', publicarSiempre: true };
    expect(motivoOcultar(vape, prod)).toMatch(/Vapeo/);
    expect(motivoOcultar({ ...base, nombre: 'Cigarrillo electrónico recargable' }, prod)).toMatch(/Vapeo/);
  });

  it('no confunde palabras parecidas', () => {
    for (const nombre of ['Mascarilla facial con nicotinamida', 'Puff redondo de terciopelo', 'Plancha de vapor', 'Funda para iPhone 15']) {
      expect(motivoOcultar({ ...base, nombre }, prod)).toBeNull();
    }
  });

  it('para adultos e imitaciones: ocultos, pero el admin puede publicarlos', () => {
    const adultos = { ...base, nombre: 'Vibrador del punto G' };
    expect(motivoOcultar(adultos, prod)).toMatch(/adultos/);
    expect(motivoOcultar({ ...adultos, publicarSiempre: true }, prod)).toBeNull();
    expect(motivoOcultar({ ...base, nombre: 'Smartphone Tipo iPhone 17 Pro Mini' }, prod)).toMatch(/Imitación/);
    expect(motivoOcultar({ ...base, nombre: 'Mini IPhone' }, prod)).toMatch(/Imitación/);
  });

  it('precio de mercado: avisa desde +10 % y oculta desde +50 %', () => {
    const baliza = { ...base, nombre: 'Baliza V16', pvpCent: 3490, precioMercadoCent: 711, precioMercadoFuente: 'PcComponentes' };
    expect(motivoOcultar(baliza, prod)).toMatch(/fuera de mercado: 34,90 € frente a 7,11 € en PcComponentes/);
    expect(motivoOcultar({ ...baliza, publicarSiempre: true }, prod)).toBeNull();
    expect(comparaMercado({ pvpCent: 1200, precioMercadoCent: 1000 })?.texto).toMatch(/\+20 %/);
    expect(motivosOcultar({ ...base, pvpCent: 1200, precioMercadoCent: 1000 }, prod)).toEqual([]);
    expect(comparaMercado({ pvpCent: 1050, precioMercadoCent: 1000 })).toBeNull();
    expect(comparaMercado({ pvpCent: 1050, precioMercadoCent: null })).toBeNull();
  });
});
