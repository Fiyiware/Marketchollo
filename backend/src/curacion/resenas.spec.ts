import { limpiarComentario, nombrePublico, resumenNotas } from './resenas';

describe('reseñas', () => {
  it('solo enseña nombre e inicial', () => {
    expect(nombrePublico('Lucía Fernández García')).toBe('Lucía F.');
    expect(nombrePublico('  pepe ')).toBe('pepe');
    expect(nombrePublico('')).toBe('Cliente');
  });

  it('nota media con un decimal y reparto por estrellas', () => {
    expect(resumenNotas([5, 4, 4, 1])).toEqual({ media: 3.5, total: 4, reparto: [1, 0, 0, 2, 1] });
    expect(resumenNotas([5, 5, 4])).toMatchObject({ media: 4.7 });
    expect(resumenNotas([])).toEqual({ media: null, total: 0, reparto: [0, 0, 0, 0, 0] });
  });

  it('limpia el comentario', () => {
    expect(limpiarComentario('  Muy   bien\u0007\n\n\n\nrecomendado ')).toBe('Muy bien\n\nrecomendado');
  });
});
