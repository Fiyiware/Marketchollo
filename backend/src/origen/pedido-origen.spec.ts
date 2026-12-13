// El pedido acepta el origen (UTM) de la visita, opcional, y lo guarda limpio.
import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CrearPedidoInvitadoDto } from '../pedidos/dto/crear-pedido.dto';
import { utmParaPedido } from './utm';

const BASE = {
  email: 'ana@example.com',
  lineas: [{ productoId: '1a2b3c4d-0000-4000-8000-000000000000', cantidad: 1 }],
  envio: { nombre: 'Ana', apellidos: 'López', telefono: '600000000', direccion: 'Calle Mayor 1', ciudad: 'Madrid', provincia: 'Madrid', codigoPostal: '28001' },
};

async function errores(cuerpo: object) {
  const dto = plainToInstance(CrearPedidoInvitadoDto, cuerpo);
  return { dto, errores: await validate(dto, { whitelist: true }) };
}

describe('Pedido con origen', () => {
  it('sin origen sigue valiendo (entrada directa)', async () => {
    const { dto, errores: e } = await errores(BASE);
    expect(e).toEqual([]);
    expect(utmParaPedido(dto.origen)).toEqual({ utmSource: null, utmMedium: null, utmCampaign: null, utmContent: null });
  });

  it('con origen: se guardan los cuatro UTM', async () => {
    const { dto, errores: e } = await errores({ ...BASE, origen: { utmSource: 'Instagram', utmMedium: 'bio', utmCampaign: null, utmContent: 'calefactor-1a2b3c4d' } });
    expect(e).toEqual([]);
    expect(utmParaPedido(dto.origen)).toEqual({ utmSource: 'instagram', utmMedium: 'bio', utmCampaign: null, utmContent: 'calefactor-1a2b3c4d' });
  });

  it('un origen con valores que no son texto no pasa', async () => {
    const { errores: e } = await errores({ ...BASE, origen: { utmSource: { $ne: 1 } } });
    expect(e.map((x) => x.property)).toContain('origen');
  });
});
