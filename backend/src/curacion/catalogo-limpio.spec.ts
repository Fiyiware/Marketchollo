import { distanciaHuellas, huellaDeGris, huellaImagen } from '../imagenes/limpieza';
import { analizarDuplicados, faltasDeOrtografia, motivosFotos, palabras, parecido } from './catalogo-limpio';
import { motivoOcultar } from './ocultar';
import sharp = require('sharp');

const H1 = 'f0f0f0f0f0f0f0f0';
const H1b = 'f0f0f0f0f0f0f0f1'; // la misma foto con 1 bit distinto
const H2 = '0123456789abcdef';

describe('duplicados', () => {
  it('misma foto y nombre parecido: se queda el más barato y se ocultan los demás', () => {
    const r = analizarDuplicados([
      { clave: 'a', nombre: 'Foco solar con sensor 160 COB', pvpCent: 4990, huella: H1 },
      { clave: 'b', nombre: 'Foco solar sensor 160 COB IP65', pvpCent: 4190, huella: H1b },
      { clave: 'c', nombre: 'Lámpara de mesa', pvpCent: 1990, huella: H2 },
    ]);
    expect([...r.ocultar.keys()]).toEqual(['a']);
    expect(r.ocultar.get('a')).toMatch(/Duplicado de «Foco solar sensor 160 COB IP65»/);
    expect(r.marcas.get('b')?.[0]).toMatch(/misma foto/);
    expect(r.marcas.has('c')).toBe(false);
  });

  it('misma foto pero productos distintos: solo se marca', () => {
    const r = analizarDuplicados([
      { clave: 'a', nombre: 'Funda de cojín terciopelo', pvpCent: 990, huella: H1 },
      { clave: 'b', nombre: 'Organizador de cables', pvpCent: 1290, huella: H1 },
    ]);
    expect(r.ocultar.size).toBe(0);
    expect(r.marcas.get('a')?.[0]).toMatch(/misma foto/);
  });

  it('nombre casi igual con otro precio y fotos distintas: se marca, no se oculta', () => {
    const r = analizarDuplicados([
      { clave: 'a', nombre: 'Pack x 3 uds foco solar de 100 leds', pvpCent: 1590, huella: H1 },
      { clave: 'b', nombre: 'Pack 3 uds foco solar 100 leds', pvpCent: 1990, huella: H2 },
    ]);
    expect(r.ocultar.size).toBe(0);
    expect(r.marcas.get('a')?.[0]).toMatch(/Nombre casi igual/);
  });

  it('el parecido de nombres ignora tildes, mayúsculas y palabras vacías', () => {
    expect(parecido(palabras('Lámpara LED para el salón'), palabras('lampara led salon'))).toBe(1);
  });
});

describe('huella de la imagen', () => {
  it('la misma foto a otro tamaño da casi la misma huella; otra foto, muy distinta', async () => {
    const degradado = (invertir = false) =>
      sharp(
        Buffer.from(
          Array.from({ length: 64 * 64 }, (_, i) => {
            const v = ((i % 64) * 4 + Math.floor(i / 64) * 2) % 256;
            return invertir ? 255 - v : v;
          }),
        ),
        { raw: { width: 64, height: 64, channels: 1 } },
      ).png().toBuffer();
    const a = await huellaImagen(await degradado());
    const grande = await sharp(await degradado()).resize(300, 300).jpeg({ quality: 60 }).toBuffer();
    const b = await huellaImagen(grande);
    const c = await huellaImagen(await degradado(true));
    expect(distanciaHuellas(a, b)).toBeLessThanOrEqual(4);
    expect(distanciaHuellas(a, c)).toBeGreaterThan(20);
  });

  it('dHash sobre píxeles ya leídos', () => {
    const plano = new Uint8Array(72).fill(100);
    expect(huellaDeGris(plano)).toBe('0000000000000000');
    expect(distanciaHuellas('ffffffffffffffff', '0000000000000000')).toBe(64);
  });
});

describe('fotos y ortografía', () => {
  it('pocas fotos y foto principal con mucho texto', () => {
    expect(motivosFotos(2, 0.02)).toEqual(['Pocas fotos (2): mejor 3 o más']);
    expect(motivosFotos(4, 0.3)).toEqual(['Foto principal con mucho texto (letras en chino o ficha técnica)']);
    expect(motivosFotos(5, null)).toEqual([]);
  });

  it('corrector básico: marca faltas frecuentes y repeticiones, no texto correcto', () => {
    expect(faltasDeOrtografia('Afliador de cuchillos')[0]).toMatch(/afliador.*afilador/);
    expect(faltasDeOrtografia('Chubasquero par adulto')[0]).toMatch(/para adulto/);
    expect(faltasDeOrtografia('Lámpara para para el salón')[0]).toMatch(/palabra repetida/);
    expect(faltasDeOrtografia('Botella térmica de acero inoxidable portátil')).toEqual([]);
  });
});

describe('fichas que no se enseñan', () => {
  const base = { refProveedor: '1', nombre: 'Lámpara', pvpCent: 1990 };
  const ctx = { produccion: true, adaptadorEnEjemplo: false };
  it('sin descripción, con una sola foto o duplicado evidente: oculto, salvo que el admin lo fuerce', () => {
    expect(motivoOcultar({ ...base, descripcionVacia: true }, ctx)).toMatch(/Sin descripción/);
    expect(motivoOcultar({ ...base, fotosVisibles: 1 }, ctx)).toMatch(/Una sola foto/);
    expect(motivoOcultar({ ...base, fotosVisibles: 0 }, ctx)).toMatch(/ninguna foto/);
    expect(motivoOcultar({ ...base, fotosVisibles: 2 }, ctx)).toBeNull();
    expect(motivoOcultar({ ...base, duplicadoDe: 'Duplicado de «X»' }, ctx)).toMatch(/Duplicado/);
    expect(motivoOcultar({ ...base, fotosVisibles: 1, descripcionVacia: true, publicarSiempre: true }, ctx)).toBeNull();
  });

  it('OCULTAR_CON_UNA_FOTO=false: una foto ya no oculta', () => {
    process.env.OCULTAR_CON_UNA_FOTO = 'false';
    try {
      expect(motivoOcultar({ ...base, fotosVisibles: 1 }, ctx)).toBeNull();
    } finally {
      delete process.env.OCULTAR_CON_UNA_FOTO;
    }
  });
});
