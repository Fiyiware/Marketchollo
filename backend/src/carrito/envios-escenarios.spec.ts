// Escenarios del informe de envíos y márgenes (11/12/2026, apartados 3 y 6).
// Valores de la tienda desde ese día: tarifa por peso, envío gratis desde 49 €
// por paquete con ≥ 2 € de beneficio, ≥ 15 % de margen neto y ≤ 5 kg.
import { beneficioPedido } from '../pedidos/margen';
import { costeEnvioDropea, pesoTotal, tarifaCliente } from '../proveedores/envios';
import { aCentimetros, pesoDeVariante } from '../proveedores/dropea/dropea.adapter';
import {
  beneficioCarrito,
  calcularCarrito,
  carritoPublico,
  ContextoCarrito,
  margenPaquete,
  ProductoParaCarrito,
  REGLAS_GRATIS_POR_DEFECTO,
} from './calculo';

const producto = (id: string, extra: Partial<ProductoParaCarrito> = {}): ProductoParaCarrito => ({
  id,
  nombre: `Producto ${id}`,
  opcion: null,
  imagen: null,
  categoriaId: 'hogar',
  categoriaColor: '#fff',
  proveedorId: 'dropea',
  subproveedor: '36',
  refProveedor: `ref-${id}`,
  pvpCent: 1690,
  costeCent: 1000,
  pesoGramos: 500,
  ivaProveedorPct: null,
  stock: 50,
  activo: true,
  plazoMinDias: 1,
  plazoMaxDias: 3,
  ...extra,
});

const ctx = (ivaDeducible = false): ContextoCarrito => ({
  envios: new Map([['dropea', { nombre: 'Dropea', envioCent: 599, envioGratisDesdeCent: 4900 }]]),
  ivaDeducible,
  reglasGratis: REGLAS_GRATIS_POR_DEFECTO,
  costeEnvioPaquete: (_p, lineas) => costeEnvioDropea(pesoTotal(lineas)),
});
const mapa = (...ps: ProductoParaCarrito[]) => new Map(ps.map((p) => [p.id, p]));
const carrito = (ps: ProductoParaCarrito[], cantidades: number[], ivaDeducible = false) =>
  calcularCarrito(
    ps.map((p, i) => ({ productoId: p.id, cantidad: cantidades[i] ?? 1 })),
    mapa(...ps),
    ctx(ivaDeducible),
  );

describe('tarifa al cliente por peso del paquete (solo península)', () => {
  it.each([
    [300, 599],
    [1000, 599],
    [1001, 699],
    [3000, 699],
    [3001, 749],
    [5000, 749],
    [5001, 949],
    [10000, 949],
    [12000, 949 + 2 * 80],
  ])('%i g → %i céntimos', (peso, cent) => {
    expect(tarifaCliente(peso)).toBe(cent);
  });

  it('el peso es el TOTAL del paquete: 3 unidades de 400 g pagan el tramo de 1–3 kg', () => {
    const r = carrito([producto('a', { pesoGramos: 400, pvpCent: 990, costeCent: 400 })], [3]);
    expect(r.envios[0].pesoGramos).toBe(1200);
    expect(r.envios[0].envioCent).toBe(699);
  });

  it('más de 10 kg: se cobra el último tramo + 0,80 €/kg y el paquete queda para revisar', () => {
    const r = carrito([producto('pesado', { pesoGramos: 11500, pvpCent: 6990, costeCent: 4000 })], [1]);
    expect(r.envios[0].revisarPeso).toBe(true);
    expect(r.envios[0].envioCent).toBeGreaterThanOrEqual(949 + 2 * 80);
    expect(r.envios[0].gratis).toBe(false);
    expect(beneficioCarrito(r, false)).toBeGreaterThanOrEqual(0);
  });
});

describe('fallo 1: medidas 1×1×1 de relleno (E8: 130,73 € de envío)', () => {
  it('el 1×1×1 se ignora y manda el peso', () => {
    expect(aCentimetros({ length: 1, width: 1, height: 1 })).toBeNull();
    expect(aCentimetros('1x1x1')).toBeNull();
    expect(pesoDeVariante({ weight: 0.2, dimensions: { length: 1, width: 1, height: 1 } }, {})).toBe(200);
    // Sin peso y con medidas de relleno: no hay dato (se guarda 500 g y "para revisar")
    expect(pesoDeVariante({ weight: 0, dimensions: '1x1x1' }, {})).toBeUndefined();
  });

  it('medidas pequeñas sin unidad ya no se toman por metros', () => {
    // Antes: 2×3×1 → metros → 6 m³ → 1.000 kg volumétricos
    expect(aCentimetros([2, 3, 1])).toEqual({ largo: 2, ancho: 3, alto: 1 });
    expect(pesoDeVariante({ weight: 0.15, dimensions: [2, 3, 1] }, {})).toBe(150);
    // Con unidad "m" explícita, sí son metros
    expect(aCentimetros({ length: 0.3, width: 0.2, height: 0.1, unit: 'm' })).toEqual({ largo: 30, ancho: 20, alto: 10 });
  });

  it('E8: 1 ud de 10,90 € con medidas 1×1×1 paga 5,99 € de envío, no 130,73 €', () => {
    const peso = pesoDeVariante({ weight: 0.1, dimensions: { length: 1, width: 1, height: 1 } }, {})!;
    const r = carrito([producto('depilador', { pvpCent: 1090, costeCent: 500, pesoGramos: peso })], [1]);
    expect(r.envioCent).toBe(599);
    // E8b: 3 uds
    const r3 = carrito([producto('depilador', { pvpCent: 1090, costeCent: 500, pesoGramos: peso })], [3]);
    expect(r3.envioCent).toBe(599);
  });
});

describe('escenarios con 1 y 2 productos (no autónomo)', () => {
  it('E1: 1 ud de 16,90 € paga 5,99 € y deja 4,47 € (IVA de Dropea al 18 %)', () => {
    const r = carrito([producto('muestra')], [1]);
    expect(r.envioCent).toBe(599);
    expect(r.totalCent).toBe(1690 + 599);
    // Con este margen, a 49 € no llegaría a 2 € y 15 %: el umbral real es 54 €
    expect(r.envios[0].envioGratisDesdeCent).toBe(5400);
    expect(r.envios[0].faltaParaEnvioGratisCent).toBe(5400 - 1690);
    expect(beneficioCarrito(r, false)).toBe(447);
  });

  it('E2b: 1 ud de 29,90 € ya no tiene envío gratis (antes sí, con 1,81 €)', () => {
    const r = carrito([producto('secador', { pvpCent: 2990, costeCent: 2000, pesoGramos: 1000 })], [1]);
    expect(r.envioCent).toBe(599);
    // Con un margen tan justo no llega nunca: no se promete envío gratis
    expect(r.envios[0]).toMatchObject({ faltaParaEnvioGratisCent: 0, envioGratisPosible: false });
  });

  it('E3: 2 uds de 16,90 € (33,80 €) pagan envío: no llegan a 49 €', () => {
    const r = carrito([producto('muestra')], [2]);
    expect(r.envioCent).toBe(599);
    expect(r.envios[0].faltaParaEnvioGratisCent).toBe(5400 - 3380);
  });

  it('E4: proveedor 38 (producto con IVA 0 %) gana más que con el 21 % que se suponía', () => {
    const p38 = producto('p38', { subproveedor: '38', pvpCent: 1490, costeCent: 800, ivaProveedorPct: 0 });
    const p21 = { ...p38, id: 'p21', ivaProveedorPct: null };
    const b38 = beneficioCarrito(carrito([p38], [2]), false);
    const b21 = beneficioCarrito(carrito([p21], [2]), false);
    expect(b38 - b21).toBe(Math.round(1600 * 0.21));
  });

  it('E5: 2 productos de proveedores distintos = 2 paquetes, cada uno con su envío y su mínimo', () => {
    const a = producto('a', { subproveedor: '36' });
    const b = producto('b', { subproveedor: '38', pvpCent: 1490, costeCent: 700, ivaProveedorPct: 0 });
    const r = carrito([a, b], [1, 1]);
    expect(r.envios).toHaveLength(2);
    expect(r.envios.map((e) => e.envioCent)).toEqual([599, 599]);
    // E5b: no se suman los dos paquetes para el gratis
    expect(r.envios[0].faltaParaEnvioGratisCent).toBe(5400 - 1690);
    expect(r.envios[1].faltaParaEnvioGratisCent).toBe(r.envios[1].envioGratisDesdeCent - 1490);
    expect(r.envios[1].envioGratisDesdeCent).toBeGreaterThanOrEqual(4900);
    const pub = carritoPublico(r);
    expect(pub.envios.map((e) => e.nombre)).toEqual(['Envío (paquete 1)', 'Envío (paquete 2)']);
  });
});

describe('umbral de envío gratis: 49 €, ≥ 2 € de beneficio, ≥ 15 % de margen, ≤ 5 kg', () => {
  // Margen holgado: coste 10 € → PVP 24,50 €
  const bueno = producto('bueno', { pvpCent: 2450, costeCent: 1000 });

  it('justo en 49 € y con margen: gratis', () => {
    const r = carrito([bueno], [2]);
    expect(r.subtotalCent).toBe(4900);
    expect(r.envioCent).toBe(0);
    expect(r.envios[0]).toMatchObject({ gratis: true, faltaParaEnvioGratisCent: 0, nota: null });
    expect(beneficioCarrito(r, false)).toBeGreaterThanOrEqual(200);
  });

  it('un céntimo por debajo: paga envío y le falta 0,01 €', () => {
    const r = carrito([producto('casi', { pvpCent: 4899, costeCent: 1000 })], [1]);
    expect(r.envioCent).toBe(599);
    expect(r.envios[0].faltaParaEnvioGratisCent).toBe(1);
  });

  it('beneficio entre 0 y 2 €: ya no es gratis (antes bastaba con ≥ 0)', () => {
    // 50 € con coste 34,50 € → 41,75 € con IVA; regalando el envío deja 1,52 €
    const justo = producto('justo', { pvpCent: 5000, costeCent: 3450 });
    const ajustado = { ...carrito([justo], [1]).paquetes[0] };
    const sinEnvio = margenPaquete(5000, ajustado, false);
    expect(sinEnvio.beneficioCent).toBeGreaterThanOrEqual(0);
    expect(sinEnvio.beneficioCent).toBeLessThan(200);
    const r = carrito([justo], [1]);
    expect(r.envios[0].gratis).toBe(false);
    expect(r.envioCent).toBe(599);
    expect(r.envios[0].nota).toBe('Con estos productos, el envío de este paquete no es gratis.');
  });

  it('margen neto por debajo del 15 % con beneficio ≥ 2 €: no es gratis (E6b)', () => {
    // 2 × 16,90 + 12,90 = 46,70 → con uno más de 12,90 llega a 59,60 €
    const a = producto('a', { pvpCent: 1690, costeCent: 1050 });
    const b = producto('b', { pvpCent: 1290, costeCent: 800 });
    const r = carrito([a, b], [2, 2]);
    const m = margenPaquete(r.subtotalCent, r.paquetes[0], false);
    expect(m.beneficioCent).toBeGreaterThanOrEqual(200);
    expect(m.margenNetoPct).toBeLessThan(0.15);
    expect(r.envios[0].gratis).toBe(false);
    expect(r.envioCent).toBeGreaterThan(0);
  });

  it('E7: el peor caso (3 × 16,90 € que pierden con envío gratis) paga envío y nunca deja margen negativo', () => {
    const afeitadora = producto('afeitadora', { pvpCent: 1690, costeCent: 1200 });
    const r = carrito([afeitadora], [3]);
    expect(r.subtotalCent).toBe(5070);
    expect(r.envios[0].gratis).toBe(false);
    expect(beneficioCarrito(r, false)).toBeGreaterThanOrEqual(0);
  });

  it('paquete de más de 5 kg: nunca gratis y no se le dice que añada más', () => {
    const r = carrito([producto('maceta', { pvpCent: 2990, costeCent: 1000, pesoGramos: 3000 })], [2]);
    expect(r.subtotalCent).toBe(5980);
    expect(r.envios[0]).toMatchObject({ gratis: false, envioGratisPosible: false, faltaParaEnvioGratisCent: 0 });
    expect(r.envioCent).toBe(949);
    expect(r.envios[0].nota).toContain('más de 5 kg');
    // Por debajo del mínimo tampoco promete "te faltan X"
    const r1 = carrito([producto('maceta', { pvpCent: 2990, costeCent: 1000, pesoGramos: 6000 })], [1]);
    expect(r1.envios[0].faltaParaEnvioGratisCent).toBe(0);
  });

  it('un producto por debajo del PVP mínimo (9,90 €) no da envío gratis', () => {
    const barato = producto('barato', { pvpCent: 890, costeCent: 200 });
    const r = carrito([barato], [6]);
    expect(r.subtotalCent).toBeGreaterThanOrEqual(4900);
    expect(r.envios[0].gratis).toBe(false);
  });

  it('los avisos al cliente no hablan de márgenes ni de proveedores', () => {
    const r = carrito([producto('justo', { pvpCent: 5000, costeCent: 3450 })], [1]);
    const texto = JSON.stringify(carritoPublico(r));
    expect(texto).not.toMatch(/ajustad|margen|dropea|bigbuy|proveedor|coste/i);
  });

  it('autónomo: las mismas reglas sobre lo que se queda sin IVA', () => {
    const r = carrito([bueno], [2], true);
    const m = margenPaquete(r.subtotalCent, r.paquetes[0], true);
    expect(r.envios[0].gratis).toBe(m.beneficioCent >= 200 && m.margenNetoPct >= 0.15);
    expect(beneficioCarrito(r, true)).toBeGreaterThanOrEqual(0);
  });
});

describe('IVA de lo que nos cobra Dropea', () => {
  it('envío y preparación de Dropea al 18 %; producto con el IVA de su proveedor', () => {
    const sub = { costeProductosCent: 1000, costeEnvioEstimadoCent: 486, costeRealCent: null, estado: 'pendiente' };
    const al21 = beneficioPedido(2289, [sub], false).beneficioCent;
    const al18 = beneficioPedido(2289, [{ ...sub, ivaEnvioPct: 0.18 }], false).beneficioCent;
    expect(al18 - al21).toBe(Math.round(486 * 1.21) - Math.round(486 * 1.18));
    const iva0 = beneficioPedido(2289, [{ ...sub, ivaEnvioPct: 0.18, costeProductosConIvaCent: 1000 }], false).beneficioCent;
    expect(iva0 - al18).toBe(210);
  });

  it('el carrito usa el 18 % en los paquetes de Dropea', () => {
    const r = carrito([producto('muestra')], [1]);
    expect(r.paquetes[0].ivaEnvioPct).toBe(0.18);
  });
});

describe('envío gratis honesto: nunca se anuncia un umbral que no se concede', () => {
  it('el umbral que se enseña se cumple al añadir más de lo mismo', () => {
    for (const [pvpCent, costeCent] of [[1690, 900], [990, 450], [2450, 1000], [3990, 2100], [1290, 600]]) {
      const p = producto(`p${pvpCent}`, { pvpCent, costeCent });
      const uno = carrito([p], [1]).envios[0];
      if (!uno.envioGratisPosible) continue;
      expect(uno.envioGratisDesdeCent).toBeGreaterThanOrEqual(4900);
      const n = Math.ceil(uno.envioGratisDesdeCent / pvpCent);
      const lleno = carrito([p], [n]).envios[0];
      expect(lleno.gratis).toBe(true);
      expect(lleno.envioCent).toBe(0);
    }
  });

  it('si con esos productos no puede ser gratis, no se promete nada', () => {
    // Margen justo y 1 kg: antes de llegar al umbral pasaría de 5 kg
    const justo = producto('justo', { pvpCent: 2990, costeCent: 2000, pesoGramos: 1000 });
    const e = carrito([justo], [1]).envios[0];
    expect(e.envioGratisPosible).toBe(false);
    expect(e.faltaParaEnvioGratisCent).toBe(0);
  });
});
