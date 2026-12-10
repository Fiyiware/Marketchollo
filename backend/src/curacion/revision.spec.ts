import { motivosRevision, ReglasRevision } from './revision';

const r: ReglasRevision = {
  revisarNotaMax: 3,
  revisarNotaMinResenas: 3,
  revisarIncidenciasMin: 3,
  revisarIncidenciasPct: 0.1,
  revisarDiasSinVenta: 60,
};
const bien = { notaMedia: 4.6, resenas: 20, incidencias90d: 0, unidades90d: 50, diasSinVender: 2 };

describe('para revisar', () => {
  it('un producto que va bien no se marca', () => {
    expect(motivosRevision(bien, r)).toEqual([]);
  });

  it('nota baja solo con varias reseñas', () => {
    expect(motivosRevision({ ...bien, notaMedia: 2.5, resenas: 3 }, r)).toEqual(['Nota 2,5 con 3 reseñas']);
    expect(motivosRevision({ ...bien, notaMedia: 1, resenas: 2 }, r)).toEqual([]);
    expect(motivosRevision({ ...bien, notaMedia: 3, resenas: 10 }, r)).toEqual([]);
  });

  it('incidencias: 3 en 90 días, o 2 o más si son el 10 % de lo vendido', () => {
    expect(motivosRevision({ ...bien, incidencias90d: 3 }, r)).toEqual(['3 incidencias en 90 días']);
    expect(motivosRevision({ ...bien, incidencias90d: 2, unidades90d: 15 }, r)).toEqual(['2 incidencias de 15 unidades (13 %)']);
    expect(motivosRevision({ ...bien, incidencias90d: 2, unidades90d: 50 }, r)).toEqual([]);
    expect(motivosRevision({ ...bien, incidencias90d: 1, unidades90d: 1 }, r)).toEqual([]);
  });

  it('días sin vender (0 lo apaga)', () => {
    expect(motivosRevision({ ...bien, diasSinVender: 60 }, r)).toEqual(['60 días sin vender']);
    expect(motivosRevision({ ...bien, diasSinVender: 59 }, r)).toEqual([]);
    expect(motivosRevision({ ...bien, diasSinVender: 400 }, { ...r, revisarDiasSinVenta: 0 })).toEqual([]);
  });

  it('junta todos los motivos', () => {
    expect(motivosRevision({ notaMedia: 1.8, resenas: 5, incidencias90d: 4, unidades90d: 6, diasSinVender: 90 }, r)).toHaveLength(3);
  });
});

describe('para revisar: sin foto', () => {
  const reglas = { revisarNotaMax: 3, revisarNotaMinResenas: 3, revisarIncidenciasMin: 3, revisarIncidenciasPct: 0.1, revisarDiasSinVenta: 0 };
  const base = { notaMedia: null, resenas: 0, incidencias90d: 0, unidades90d: 0, diasSinVender: 0 };
  it('lo marca (nunca lo oculta ni lo borra)', () => {
    expect(motivosRevision({ ...base, sinImagen: true }, reglas)).toEqual(['Sin foto que se vea']);
    expect(motivosRevision(base, reglas)).toEqual([]);
  });
});
