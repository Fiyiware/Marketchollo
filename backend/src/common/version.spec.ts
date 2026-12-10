import { VersionController } from './version.controller';

describe('/api/version', () => {
  const c = new VersionController({ todos: () => [{ id: 'dropea', modo: 'api' }] } as never);

  it('en público solo dice app y versión', () => {
    expect(Object.keys(c.version()).sort()).toEqual(['app', 'version']);
    expect(JSON.stringify(c.version())).not.toMatch(/dropea|bigbuy|proveedor|pagos|simulado|stripe/i);
  });

  it('el estado de proveedores y pagos queda en admin', () => {
    expect(c.estado()).toMatchObject({ proveedores: [{ id: 'dropea', modo: 'api' }], pagos: expect.any(String) });
  });
});
