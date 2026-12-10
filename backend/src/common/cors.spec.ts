import { origenPermitido } from './cors';

describe('origenPermitido', () => {
  it('deja pasar sin Origin (app nativa, curl)', () => {
    expect(origenPermitido(undefined, { NODE_ENV: 'production' })).toBe(true);
  });
  it('localhost solo fuera de producción', () => {
    expect(origenPermitido('http://localhost:8081', {})).toBe(true);
    expect(origenPermitido('http://localhost:8081', { NODE_ENV: 'production' })).toBe(false);
  });
  it('el dominio público y los extra', () => {
    const env = { NODE_ENV: 'production', RAILWAY_PUBLIC_DOMAIN: 'mc.up.railway.app', CORS_ORIGINS: 'https://marketchollo.com' };
    expect(origenPermitido('https://mc.up.railway.app', env)).toBe(true);
    expect(origenPermitido('https://marketchollo.com', env)).toBe(true);
    expect(origenPermitido('https://malo.example', env)).toBe(false);
  });
});
