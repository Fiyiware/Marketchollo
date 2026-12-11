import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { DireccionDto } from '../pedidos/dto/crear-pedido.dto';
import { errorProvinciaCodigoPostal, NOMBRES_PROVINCIA, provinciaDeCodigoPostal, provinciaValida } from './provincias';

describe('provincias', () => {
  it('son las 47 de la península', () => {
    expect(NOMBRES_PROVINCIA).toHaveLength(47);
    expect(NOMBRES_PROVINCIA).toContain('Madrid');
    for (const fuera of ['Baleares', 'Illes Balears', 'Las Palmas', 'Santa Cruz de Tenerife', 'Ceuta', 'Melilla']) {
      expect(provinciaValida(fuera)).toBeNull();
    }
  });

  it('rechaza valores basura como el de MC-000018', () => {
    for (const malo of ['object:75', '75', '', '   ', 'Madridd', null, undefined, 28, {}]) expect(provinciaValida(malo)).toBeNull();
  });

  it('acepta tildes, mayúsculas y nombres cooficiales, y guarda el de la lista', () => {
    expect(provinciaValida('  madrid ')).toBe('Madrid');
    expect(provinciaValida('CACERES')).toBe('Cáceres');
    expect(provinciaValida('Vizcaya')).toBe('Bizkaia');
    expect(provinciaValida('La Coruña')).toBe('A Coruña');
    expect(provinciaValida('Alicante/Alacant')).toBe('Alicante');
    expect(provinciaValida('Lérida')).toBe('Lleida');
  });

  it('deduce la provincia del código postal', () => {
    expect(provinciaDeCodigoPostal('28013')).toBe('Madrid');
    expect(provinciaDeCodigoPostal('08001')).toBe('Barcelona');
    expect(provinciaDeCodigoPostal('07001')).toBeNull(); // Baleares
    expect(provinciaDeCodigoPostal('35001')).toBeNull(); // Las Palmas
    expect(provinciaDeCodigoPostal('2801')).toBeNull();
  });

  it('la provincia tiene que ser la del código postal', () => {
    expect(errorProvinciaCodigoPostal('28013', 'Madrid')).toBeNull();
    expect(errorProvinciaCodigoPostal('28013', 'Toledo')).toBe('El código postal 28013 es de Madrid. Revisa la provincia o el código postal.');
  });

  describe('DireccionDto', () => {
    const base = { nombre: 'Ana', apellidos: 'Pérez', telefono: '600000000', direccion: 'Calle Mayor 1', ciudad: 'Madrid', codigoPostal: '28013' };
    const errores = async (provincia: unknown) => {
      const dto = plainToInstance(DireccionDto, { ...base, provincia });
      return { dto, errores: await validate(dto) };
    };

    it('"object:75" no pasa', async () => {
      const r = await errores('object:75');
      expect(r.errores.map((e) => e.property)).toEqual(['provincia']);
      expect(Object.values(r.errores[0].constraints ?? {})[0]).toBe('Elige una provincia de la península.');
    });

    it('"madrid" pasa y se guarda como "Madrid"', async () => {
      const r = await errores('madrid');
      expect(r.errores).toHaveLength(0);
      expect(r.dto.provincia).toBe('Madrid');
    });
  });
});
