import * as bcrypt from 'bcryptjs';
import { BadRequestException } from '@nestjs/common';
import { AuthService, RESPUESTA_RECUPERAR } from './auth.service';
import { crearTokenRecuperar, leerTokenRecuperar, tokenRecuperarValido } from './token-recuperar';

const ID = '0b8f2c4e-1111-4a2b-9c3d-123456789abc';

describe('recuperar contraseña', () => {
  const antes = { ...process.env };
  beforeEach(() => {
    process.env.JWT_SECRET = 'y'.repeat(40);
    process.env.URL_PUBLICA = 'https://marketchollo.com';
  });
  afterEach(() => {
    process.env = { ...antes };
  });

  describe('token', () => {
    const u = { id: ID, passwordHash: 'hash-1' };
    it('vale con la contraseña de ahora y antes de caducar', () => {
      const t = leerTokenRecuperar(crearTokenRecuperar(u))!;
      expect(tokenRecuperarValido(t, u)).toBe(true);
    });
    it('no vale tras cambiar la contraseña (un solo uso)', () => {
      const t = leerTokenRecuperar(crearTokenRecuperar(u))!;
      expect(tokenRecuperarValido(t, { ...u, passwordHash: 'hash-2' })).toBe(false);
    });
    it('caduca a los 30 minutos', () => {
      const ahora = Date.now();
      const t = leerTokenRecuperar(crearTokenRecuperar(u, ahora))!;
      expect(tokenRecuperarValido(t, u, ahora + 29 * 60_000)).toBe(true);
      expect(tokenRecuperarValido(t, u, ahora + 31 * 60_000)).toBe(false);
    });
    it('manipulado o mal formado no vale', () => {
      const tok = crearTokenRecuperar(u);
      const [a, b, c] = tok.split('.');
      expect(tokenRecuperarValido(leerTokenRecuperar(`${a}.${Number(b) + 3600}.${c}`)!, u)).toBe(false);
      expect(leerTokenRecuperar('basura')).toBeNull();
      expect(leerTokenRecuperar(undefined)).toBeNull();
    });
  });

  function montar() {
    const usuarios = [{ id: ID, email: 'ana@ejemplo.test', nombre: 'Ana', telefono: null, passwordHash: bcrypt.hashSync('vieja-clave', 4) }];
    const prisma = {
      usuario: {
        findUnique: async ({ where }: { where: { email?: string; id?: string } }) =>
          usuarios.find((u) => (where.email ? u.email === where.email : u.id === where.id)) ?? null,
        updateMany: async ({ where, data }: { where: { id: string; passwordHash: string }; data: { passwordHash: string } }) => {
          const u = usuarios.find((x) => x.id === where.id && x.passwordHash === where.passwordHash);
          if (u) u.passwordHash = data.passwordHash;
          return { count: u ? 1 : 0 };
        },
      },
    };
    const correos: { para: string; html: string }[] = [];
    const correo = { enviar: jest.fn(async (para: string, _a: string, html: string) => (correos.push({ para, html }), true)) };
    const jwt = { signAsync: async () => 'jwt' };
    return { auth: new AuthService(prisma as never, jwt as never, correo as never), usuarios, correos };
  }

  it('misma respuesta exista o no la cuenta; solo se manda correo si existe', async () => {
    const { auth, correos } = montar();
    expect(await auth.recuperar({ email: 'nadie@ejemplo.test' })).toEqual({ ok: true, mensaje: RESPUESTA_RECUPERAR });
    expect(correos).toHaveLength(0);
    expect(await auth.recuperar({ email: ' ANA@ejemplo.test ' })).toEqual({ ok: true, mensaje: RESPUESTA_RECUPERAR });
    await new Promise((r) => setImmediate(r));
    expect(correos).toHaveLength(1);
    expect(correos[0].html).toContain('https://marketchollo.com/restablecer?t=');
  });

  it('el enlace cambia la contraseña una sola vez y abre sesión', async () => {
    const { auth, usuarios, correos } = montar();
    await auth.recuperar({ email: 'ana@ejemplo.test' });
    await new Promise((r) => setImmediate(r));
    const token = decodeURIComponent(/restablecer\?t=([^"]+)"/.exec(correos[0].html)![1]);
    const s = await auth.restablecer({ token, password: 'nueva-clave-1' });
    expect(s.accessToken).toBe('jwt');
    expect(bcrypt.compareSync('nueva-clave-1', usuarios[0].passwordHash)).toBe(true);
    await expect(auth.restablecer({ token, password: 'otra-clave-2' })).rejects.toBeInstanceOf(BadRequestException);
  });
});
