import { ServiceUnavailableException } from '@nestjs/common';
import { esNoEncontrado } from './almacen';
import { claveVariante, ImagenesService, proximoReintento } from './imagenes.service';
import { Semaforo } from './procesar';
import { cerrar } from './token';

const ORIGEN = 'https://cdn.ejemplo.com/foto.jpg';

function montar(existe: (k: string) => Promise<boolean>, fila: Record<string, unknown> = { estado: 'copiada', formato: 1 }) {
  const prisma = {
    imagen: {
      findUnique: jest.fn().mockResolvedValue({ clave: ORIGEN, ...fila }),
      update: jest.fn().mockResolvedValue({}),
      upsert: jest.fn().mockResolvedValue({}),
    },
  };
  const svc = new ImagenesService(prisma as never);
  const almacen = {
    existe: jest.fn(existe),
    urlFirmada: jest.fn(async (k: string) => `https://bucket/${k}?firma`),
    guardar: jest.fn(),
    leer: jest.fn(),
  };
  Object.assign(svc as unknown as Record<string, unknown>, { almacen });
  const traer = jest.fn().mockRejectedValue(new Error('no debería pedirse al origen'));
  Object.assign(svc as unknown as Record<string, unknown>, { traer });
  return { svc, prisma, almacen, traer };
}

describe('servir desde el bucket', () => {
  it('si el objeto está, redirige a la URL firmada', async () => {
    const { svc, traer } = montar(async () => true);
    expect(await svc.servir(cerrar(ORIGEN), 'mini')).toEqual({ redirigir: `https://bucket/${claveVariante(ORIGEN, 'mini')}?firma` });
    expect(traer).not.toHaveBeenCalled();
  });

  it('un fallo pasajero del HeadObject (red, 403, 5xx) no cuenta como que falta', async () => {
    const caido = Object.assign(new Error('socket hang up'), { name: 'TimeoutError' });
    const { svc, prisma, traer } = montar(async () => {
      throw caido;
    });
    const r = await svc.servir(cerrar(ORIGEN));
    expect(r).toEqual({ redirigir: `https://bucket/${claveVariante(ORIGEN, 'grande')}?firma` });
    expect(prisma.imagen.update).not.toHaveBeenCalled();
    expect(traer).not.toHaveBeenCalled();
  });

  it('solo un 404/NoSuchKey la vuelve a pendiente y la pide al origen', async () => {
    const { svc, prisma, traer } = montar(async () => false);
    traer.mockRejectedValue(new ServiceUnavailableException('El origen respondió 502'));
    await expect(svc.servir(cerrar(ORIGEN))).rejects.toThrow('502');
    expect(prisma.imagen.update).toHaveBeenCalledWith(expect.objectContaining({ data: { estado: 'pendiente', prioridad: 0 } }));
    expect(traer).toHaveBeenCalled();
  });

  it('un 404 del origen la deja rota con fecha de reintento (no para siempre)', async () => {
    const { svc, prisma, traer } = montar(async () => false, { estado: 'rota', intentos: 2, formato: 1 });
    prisma.imagen.findUnique.mockResolvedValueOnce({ clave: ORIGEN, estado: 'pendiente', formato: 1 });
    const { NotFoundException } = await import('@nestjs/common');
    traer.mockRejectedValue(new NotFoundException());
    const antes = Date.now();
    await expect(svc.servir(cerrar(ORIGEN))).rejects.toThrow();
    const llamada = prisma.imagen.upsert.mock.calls[0][0];
    expect(llamada.update.estado).toBe('rota');
    // Ya había fallado 2 veces como rota: la siguiente espera es de 1 día
    expect(llamada.update.intentos).toBe(3);
    expect(llamada.update.reintentarEn.getTime()).toBeGreaterThanOrEqual(antes + 24 * 3600_000);
  });
});

describe('reintentos de las rotas', () => {
  it('esperan 1 h, 6 h, 1 día, 3 días y luego cada semana', () => {
    const horas = [0, 1, 2, 3, 4, 9].map((n) => (proximoReintento(n, 0).getTime() / 3600_000));
    expect(horas).toEqual([1, 6, 24, 72, 168, 168]);
  });
});

describe('esNoEncontrado', () => {
  it('solo 404, NotFound o NoSuchKey', () => {
    expect(esNoEncontrado({ name: 'NotFound' })).toBe(true);
    expect(esNoEncontrado({ name: 'NoSuchKey' })).toBe(true);
    expect(esNoEncontrado({ $metadata: { httpStatusCode: 404 } })).toBe(true);
    expect(esNoEncontrado({ name: 'AccessDenied', $metadata: { httpStatusCode: 403 } })).toBe(false);
    expect(esNoEncontrado({ $metadata: { httpStatusCode: 503 } })).toBe(false);
    expect(esNoEncontrado(new Error('ECONNRESET'))).toBe(false);
  });
});

describe('Semaforo de sharp', () => {
  it('no deja pasar más de 2 a la vez', async () => {
    const s = new Semaforo(2);
    let dentro = 0;
    let maximo = 0;
    const tarea = () =>
      s.con(async () => {
        dentro++;
        maximo = Math.max(maximo, dentro);
        await new Promise((r) => setTimeout(r, 5));
        dentro--;
      });
    await Promise.all(Array.from({ length: 7 }, tarea));
    expect(maximo).toBe(2);
  });

  it('libera el turno aunque la tarea falle', async () => {
    const s = new Semaforo(1);
    await expect(s.con(async () => { throw new Error('x'); })).rejects.toThrow('x');
    await expect(s.con(async () => 'ok')).resolves.toBe('ok');
  });
});
