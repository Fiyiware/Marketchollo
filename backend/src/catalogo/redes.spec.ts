import { mencionaProveedor } from '../common/marca';
import { clasificar, redireccionPrevia } from '../common/web';
import { textosRedes, TITULO_REDES, MAX_DESCRIPCION, MAX_TITULO } from '../seo/plantillas';
import { enlaceConUtm, listaTrasAnadir, MAX_REDES, redDeOrigen, slugDeEntrada } from './redes';
import { enlaceWhatsapp, RedesService } from './redes.service';

const UA_INSTAGRAM =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 360.0.0.30.109 (iPhone15,2; iOS 18_1; es_ES)';
const UA_TIKTOK =
  'Mozilla/5.0 (Linux; Android 14; SM-A546B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36 musical_ly_2023409030 BytedanceWebview/d8a21c6';
const UA_SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';

describe('redDeOrigen', () => {
  it('?from= manda (con sus alias)', () => {
    expect(redDeOrigen({ from: 'instagram' })).toBe('instagram');
    expect(redDeOrigen({ from: 'IG' })).toBe('instagram');
    expect(redDeOrigen({ from: 'tiktok' })).toBe('tiktok');
    expect(redDeOrigen({ from: 'tt' })).toBe('tiktok');
    // Aunque el navegador sea el de la otra app
    expect(redDeOrigen({ from: 'tiktok', userAgent: UA_INSTAGRAM })).toBe('tiktok');
  });

  it('sin from: el referer', () => {
    expect(redDeOrigen({ referer: 'https://l.instagram.com/?u=https%3A%2F%2Fmarketchollo.com%2Fredes' })).toBe('instagram');
    expect(redDeOrigen({ referer: 'https://www.tiktok.com/@marketchollo' })).toBe('tiktok');
    expect(redDeOrigen({ referer: 'https://falso-instagram.com.evil.net/' })).toBe('redes');
  });

  it('sin from ni referer: el navegador de dentro de la app', () => {
    expect(redDeOrigen({ userAgent: UA_INSTAGRAM })).toBe('instagram');
    expect(redDeOrigen({ userAgent: UA_TIKTOK })).toBe('tiktok');
  });

  it('si nada lo dice: "redes"', () => {
    expect(redDeOrigen({ userAgent: UA_SAFARI })).toBe('redes');
    expect(redDeOrigen({ from: 'facebook' })).toBe('redes');
    expect(redDeOrigen({})).toBe('redes');
  });
});

describe('enlaceConUtm', () => {
  it('lleva utm_source y utm_medium, y campaña y contenido si los hay', () => {
    expect(enlaceConUtm('/producto/a-1', { source: 'instagram', medium: 'bio', content: 'a-1' })).toBe(
      '/producto/a-1?utm_source=instagram&utm_medium=bio&utm_content=a-1',
    );
    expect(enlaceConUtm('/', { source: 'tiktok', medium: 'bio', campaign: 'navidad' })).toBe('/?utm_source=tiktok&utm_medium=bio&utm_campaign=navidad');
  });
});

describe('slugDeEntrada', () => {
  it('acepta el enlace de la ficha, el slug o el UUID', () => {
    expect(slugDeEntrada('https://marketchollo.com/producto/calefactor-mini-1a2b3c4d?utm_source=x')).toBe('calefactor-mini-1a2b3c4d');
    expect(slugDeEntrada('/producto/calefactor-mini-1a2b3c4d')).toBe('calefactor-mini-1a2b3c4d');
    expect(slugDeEntrada('  calefactor-mini-1a2b3c4d ')).toBe('calefactor-mini-1a2b3c4d');
    expect(slugDeEntrada('1a2b3c4d-0000-4000-8000-000000000000')).toBe('1a2b3c4d-0000-4000-8000-000000000000');
  });

  it('lo que no parece un producto: null', () => {
    expect(slugDeEntrada('')).toBeNull();
    expect(slugDeEntrada('https://marketchollo.com/categoria/hogar')).toBeNull();
    expect(slugDeEntrada('dos palabras')).toBeNull();
  });
});

describe('listaTrasAnadir', () => {
  it('arriba por defecto; si ya estaba, se mueve', () => {
    expect(listaTrasAnadir(['a', 'b'], 'c')).toEqual({ lista: ['c', 'a', 'b'], caidos: [] });
    expect(listaTrasAnadir(['a', 'b', 'c'], 'c')).toEqual({ lista: ['c', 'a', 'b'], caidos: [] });
    expect(listaTrasAnadir(['a', 'b'], 'a', 'final')).toEqual({ lista: ['b', 'a'], caidos: [] });
  });

  it('llena: arriba se cae el más antiguo; al final no se puede', () => {
    const llena = Array.from({ length: MAX_REDES }, (_, i) => `p${i}`);
    const r = listaTrasAnadir(llena, 'nuevo')!;
    expect(r.lista).toHaveLength(MAX_REDES);
    expect(r.lista[0]).toBe('nuevo');
    expect(r.caidos).toEqual([`p${MAX_REDES - 1}`]);
    expect(listaTrasAnadir(llena, 'nuevo', 'final')).toBeNull();
  });
});

describe('enlaceWhatsapp', () => {
  it('sin WHATSAPP_URL no hay botón', () => {
    expect(enlaceWhatsapp({} as NodeJS.ProcessEnv)).toBeNull();
  });
  it('solo enlaces https de WhatsApp', () => {
    expect(enlaceWhatsapp({ WHATSAPP_URL: 'https://wa.me/34600000000' } as NodeJS.ProcessEnv)).toBe('https://wa.me/34600000000');
    expect(enlaceWhatsapp({ WHATSAPP_URL: 'http://wa.me/34600000000' } as NodeJS.ProcessEnv)).toBeNull();
    expect(enlaceWhatsapp({ WHATSAPP_URL: 'https://wa.me.evil.com/x' } as NodeJS.ProcessEnv)).toBeNull();
    expect(enlaceWhatsapp({ WHATSAPP_URL: 'javascript:alert(1)' } as NodeJS.ProcessEnv)).toBeNull();
  });
});

describe('SEO de /redes', () => {
  it('es una página propia, indexable, y /Redes/ se lleva a /redes', () => {
    expect(clasificar('/redes')).toEqual({ tipo: 'redes' });
    expect(redireccionPrevia('marketchollo.com', '/Redes', '?from=ig')).toBe('/redes?from=ig');
    expect(redireccionPrevia('marketchollo.com', '/redes/', '')).toBe('/redes');
  });

  it('título y descripción propios, sin envío gratis, descuentos, prisas ni proveedores', () => {
    const t = textosRedes({ plazoDevolucionDias: 14, envioGratisDesdeCent: 4900, tarjeta: true, contraReembolso: true });
    expect(t.titulo).toBe(TITULO_REDES);
    expect(t.titulo.length).toBeLessThanOrEqual(MAX_TITULO);
    expect(t.descripcion.length).toBeLessThanOrEqual(MAX_DESCRIPCION);
    const todo = `${t.titulo} ${t.descripcion}`;
    expect(todo).not.toMatch(/gratis|49|descuento|%|oferta|hoy|últim|corre|rebaja/i);
    expect(mencionaProveedor(todo)).toBe(false);
  });
});

// ---------- Servicio, con Prisma simulado ----------

function producto(id: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    slug: `producto-${id}`,
    nombre: `Producto ${id}`,
    categoria: { id: 'hogar', nombre: 'Hogar', color: '#fff' },
    subcategoria: null,
    imagenes: ['https://cdn.dropea.com/media/foto.jpg'],
    imagenesRotas: [],
    pvpCent: 1490,
    // PVR del proveedor: nunca se enseña (ni tachado ni −%)
    pvrCent: 2990,
    valoracion: null,
    opiniones: 0,
    masVendido: false,
    activo: true,
    publicable: true,
    retirado: false,
    oculto: false,
    stock: 5,
    plazoMinDias: 1,
    plazoMaxDias: 3,
    ...extra,
  };
}

function montar(o: { elegidos?: ReturnType<typeof producto>[]; navidad?: unknown[] | null; vendidos?: unknown[] } = {}) {
  const prisma = {
    productoRedes: {
      findMany: jest.fn(async () => (o.elegidos ?? []).map((p, i) => ({ productoId: p.id, orden: i, anadidoEn: new Date(), producto: p }))),
    },
  };
  const catalogo = { listar: jest.fn(async () => ({ productos: o.vendidos ?? [], total: 0, pagina: 1 })) };
  const colecciones = {
    activa: jest.fn(() => (o.navidad === null ? null : { id: 'navidad', ruta: '/navidad', nombre: 'Especial Navidad e invierno', sub: '', secciones: [] })),
    productos: jest.fn(async () => ({ productos: o.navidad ?? [], total: (o.navidad ?? []).length, pagina: 1 })),
  };
  const svc = new RedesService(prisma as never, catalogo as never, colecciones as never);
  svc.env = {} as NodeJS.ProcessEnv;
  return { svc, catalogo, colecciones };
}

describe('RedesService.pagina', () => {
  it('los elegidos a la venta, en su orden, con enlaces a la ficha con UTM', async () => {
    const { svc } = montar({ elegidos: [producto('b'), producto('agotado', { stock: 0 }), producto('a'), producto('oculto', { oculto: true })] });
    const r = await svc.pagina({ from: 'instagram' });
    expect(r.fuente).toBe('elegidos');
    expect(r.origen).toEqual({ utmSource: 'instagram', utmMedium: 'bio', utmCampaign: null });
    expect(r.productos.map((p) => p.id)).toEqual(['b', 'a']);
    expect(r.productos[0].enlace).toBe('/producto/producto-b?utm_source=instagram&utm_medium=bio&utm_content=producto-b');
    expect(r.productos[0].precioCent).toBe(1490);
  });

  it('todos los enlaces llevan utm_source y utm_medium=bio (también los botones)', async () => {
    const { svc } = montar({ elegidos: [producto('a')] });
    const r = await svc.pagina({ userAgent: UA_TIKTOK, campaign: 'Navidad' });
    for (const enlace of [...r.productos.map((p) => p.enlace), ...r.botones.map((b) => b.enlace)]) {
      const q = new URLSearchParams(enlace.split('?')[1]);
      expect(q.get('utm_source')).toBe('tiktok');
      expect(q.get('utm_medium')).toBe('bio');
      expect(q.get('utm_campaign')).toBe('navidad');
    }
    expect(r.botones.map((b) => b.id)).toEqual(['tienda', 'navidad']);
  });

  it('sin precio tachado, sin −% y sin el proveedor en nada de lo que sale', async () => {
    const { svc } = montar({ elegidos: [producto('a', { nombre: 'Calefactor Dropea 500W' })] });
    const r = await svc.pagina({ from: 'ig' });
    expect(r.productos[0].antesCent).toBeNull();
    expect(r.productos[0].descuentoPct).toBe(0);
    expect(mencionaProveedor(JSON.stringify(r))).toBe(false);
    expect(JSON.stringify(r)).not.toMatch(/2990|29,90|pvr/i);
  });

  it('lista vacía: los de temporada mientras está activa', async () => {
    const { svc } = montar({ navidad: [{ id: 'n1', slug: 'n1-x' }] });
    const r = await svc.pagina({});
    expect(r.fuente).toBe('navidad');
    expect(r.productos.map((p) => p.enlace)).toEqual(['/producto/n1-x?utm_source=redes&utm_medium=bio&utm_content=n1-x']);
  });

  it('ninguno a la venta y sin temporada: los más vendidos, y sin botón de temporada', async () => {
    const { svc, catalogo } = montar({ elegidos: [producto('x', { retirado: true })], navidad: null, vendidos: [{ id: 'v1', slug: 'v1-x' }] });
    const r = await svc.pagina({ from: 'tiktok' });
    expect(r.fuente).toBe('mas_vendidos');
    expect(catalogo.listar).toHaveBeenCalledWith(expect.objectContaining({ orden: 'ventas' }));
    expect(r.botones.map((b) => b.id)).toEqual(['tienda']);
  });

  it('con WHATSAPP_URL válido sale el botón de WhatsApp', async () => {
    const { svc } = montar({ elegidos: [producto('a')], navidad: null });
    svc.env = { WHATSAPP_URL: 'https://wa.me/34600000000' } as NodeJS.ProcessEnv;
    const r = await svc.pagina({});
    expect(r.botones.map((b) => b.id)).toEqual(['tienda', 'whatsapp']);
  });
});
