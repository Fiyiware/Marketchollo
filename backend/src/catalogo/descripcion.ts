// Descripciones de producto: de HTML del proveedor a bloques con formato.
//
// Dropea manda la descripción en HTML (<h1>, <p>, <ul>, <table>…) y con
// secciones escritas para vendedores ("¿Por qué este producto es ideal para
// dropshipping?", alta rotación, nichos, margen…). El cliente no puede ver ni
// las etiquetas ni esas secciones. Así que:
//   - Al sincronizar: HTML → bloques → filtro de vendedor → texto con un
//     formato mínimo propio (ver `aTexto`). No se guarda HTML.
//   - Al enseñar la ficha: se vuelve a pasar el filtro (por si quedan
//     descripciones antiguas o el filtro ha mejorado) y se dan los bloques.
// La app pinta los bloques como texto: nunca interpreta HTML, así que no hay
// XSS posible por aquí.
import { parseDocument } from 'htmlparser2';
import type { AnyNode, Element } from 'domhandler';

export type Bloque =
  | { tipo: 'titulo'; texto: string }
  | { tipo: 'parrafo'; texto: string }
  | { tipo: 'lista'; items: string[] }
  | { tipo: 'tabla'; filas: string[][] };

const IGNORAR = new Set(['script', 'style', 'iframe', 'object', 'embed', 'noscript', 'template', 'svg', 'img', 'video', 'audio', 'head', 'title', 'button', 'form', 'input', 'select']);
const TITULOS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
const BLOQUES = new Set(['p', 'div', 'section', 'article', 'header', 'footer', 'blockquote', 'pre', 'figure', 'figcaption', 'main', 'aside', 'center']);

const espacios = (s: string) => s.replace(/[\s ]+/g, ' ').trim();

/** Texto de un nodo, con <br> como salto de línea. */
function textoDe(n: AnyNode): string {
  if (n.type === 'text') return (n as unknown as { data: string }).data;
  if (n.type !== 'tag' && n.type !== 'script' && n.type !== 'style') return '';
  const e = n as Element;
  if (IGNORAR.has(e.name)) return '';
  if (e.name === 'br') return '\n';
  const dentro = e.children.map(textoDe).join('');
  return e.name === 'li' || e.name === 'p' || e.name === 'div' ? `${dentro}\n` : dentro;
}

const limpiarLineas = (s: string) =>
  s
    .split('\n')
    .map(espacios)
    .filter(Boolean)
    .join('\n');

/**
 * La plantilla de Dropea pone los encabezados como <p><strong>Título</strong></p>,
 * no con <h2>. Un párrafo corto que es solo una negrita (sin punto final) se
 * toma como título, para poder quitar o renombrar su sección entera.
 */
function tituloEnNegrita(e: Element): string | null {
  if (e.name !== 'p' && e.name !== 'div') return null;
  const hijos = e.children.filter(
    (c) => !(c.type === 'text' && !espacios((c as unknown as { data: string }).data)) && !(c.type === 'tag' && (c as Element).name === 'br'),
  );
  if (hijos.length !== 1 || hijos[0].type !== 'tag') return null;
  const h = hijos[0] as Element;
  if (h.name !== 'strong' && h.name !== 'b') return null;
  const t = espacios(textoDe(h));
  if (!t || t.length > 80 || /[.;,]$/.test(t)) return null;
  return t;
}

/** HTML del proveedor → bloques. Un texto sin etiquetas también vale. */
export function desdeHtml(html: string): Bloque[] {
  if (!/<[a-z!/][^>]*>/i.test(html)) return desdeTexto(html);
  const doc = parseDocument(html, { decodeEntities: true, lowerCaseTags: true });
  const salida: Bloque[] = [];
  let enLinea = '';

  const cerrarParrafo = () => {
    for (const trozo of limpiarLineas(enLinea).split(/\n/)) if (trozo) salida.push({ tipo: 'parrafo', texto: trozo });
    enLinea = '';
  };

  const recorrer = (nodos: AnyNode[]) => {
    for (const n of nodos) {
      if (n.type === 'text') {
        enLinea += (n as unknown as { data: string }).data;
        continue;
      }
      if (n.type !== 'tag') continue;
      const e = n as Element;
      if (IGNORAR.has(e.name)) continue;
      if (e.name === 'br') {
        enLinea += '\n';
      } else if (TITULOS.has(e.name)) {
        cerrarParrafo();
        const t = espacios(textoDe(e));
        if (t) salida.push({ tipo: 'titulo', texto: t });
      } else if (e.name === 'ul' || e.name === 'ol') {
        cerrarParrafo();
        const items = e.children
          .filter((c): c is Element => c.type === 'tag' && (c as Element).name === 'li')
          .map((li) => espacios(textoDe(li)))
          .filter(Boolean);
        if (items.length) salida.push({ tipo: 'lista', items });
      } else if (e.name === 'table') {
        cerrarParrafo();
        const filas: string[][] = [];
        const buscarFilas = (xs: AnyNode[]) => {
          for (const x of xs) {
            if (x.type !== 'tag') continue;
            const el = x as Element;
            if (el.name === 'tr') {
              const celdas = el.children
                .filter((c): c is Element => c.type === 'tag' && ['td', 'th'].includes((c as Element).name))
                .map((c) => espacios(textoDe(c)));
              if (celdas.some(Boolean)) filas.push(celdas);
            } else buscarFilas(el.children);
          }
        };
        buscarFilas(e.children);
        if (filas.length) salida.push({ tipo: 'tabla', filas });
      } else if (BLOQUES.has(e.name) || e.name === 'li') {
        cerrarParrafo();
        const enNegrita = tituloEnNegrita(e);
        if (enNegrita) {
          salida.push({ tipo: 'titulo', texto: enNegrita });
          continue;
        }
        recorrer(e.children);
        cerrarParrafo();
      } else {
        // En línea (<strong>, <span>, <a>…): solo su texto
        recorrer(e.children);
      }
    }
  };
  recorrer(doc.children);
  cerrarParrafo();
  return salida;
}

// ---------- Formato guardado ----------
// "## Título", "• elemento", "| a | b" (fila de tabla) y párrafos, un bloque
// por línea. Es lo que se guarda en Producto.descripcion.

export function aTexto(bloques: Bloque[]): string {
  return bloques
    .map((b) => {
      if (b.tipo === 'titulo') return `## ${b.texto}`;
      if (b.tipo === 'parrafo') return b.texto;
      if (b.tipo === 'lista') return b.items.map((i) => `• ${i}`).join('\n');
      return b.filas.map((f) => `| ${f.join(' | ')}`).join('\n');
    })
    .join('\n\n');
}

/** El formato guardado (o un texto cualquiera) → bloques. */
export function desdeTexto(texto: string): Bloque[] {
  const salida: Bloque[] = [];
  for (const linea of texto.replace(/\r/g, '').split('\n').map(espacios)) {
    if (!linea) continue;
    const ultimo = salida[salida.length - 1];
    const titulo = linea.match(/^#{1,6}\s+(.+)$/);
    const item = linea.match(/^[•\-*·]\s+(.+)$/);
    if (titulo) salida.push({ tipo: 'titulo', texto: titulo[1] });
    else if (item) {
      if (ultimo?.tipo === 'lista') ultimo.items.push(item[1]);
      else salida.push({ tipo: 'lista', items: [item[1]] });
    } else if (linea.startsWith('|')) {
      const fila = linea.replace(/^\|/, '').split('|').map(espacios);
      if (ultimo?.tipo === 'tabla') ultimo.filas.push(fila);
      else salida.push({ tipo: 'tabla', filas: [fila] });
    } else salida.push({ tipo: 'parrafo', texto: linea });
  }
  return salida;
}

// ---------- Lo que no debe ver un cliente ----------
// La auditoría del 11/12/2026 encontró texto para revendedores en 1.008 de
// 1.630 fichas: secciones enteras ("Alta demanda", "Solución a puntos de
// dolor", "Llamado a la acción", "Recomendaciones de envío y embalaje"…),
// nombres de mayoristas, códigos internos, enlaces, restos de respuestas de IA
// y hasta JavaScript pegado. Todo esto se quita aquí, al guardar y al mostrar.

/** Un título así abre una sección para vendedores: se quita entera, hasta el siguiente título. */
export const TITULO_DE_VENDEDOR = new RegExp(
  [
    'dropea|big\\s?-?buy|aliexpress|autods|dropship|drop shipping|vendedor|revend|reventa',
    'para (tu|su) (tienda|negocio|e-?commerce)|tus (clientes|ventas)|nicho|rotaci[oó]n|margen|mayorista|proveedor',
    'ideal para vender|por qu[eé] vender|oportunidad de (negocio|venta)|beneficios? para (ti|tu|el vendedor)|potencial de venta',
    // Auditoría 11/12/2026
    'alta demanda|tasa de devoluci|[ií]ndice de devoluci|pocas devoluciones|puntos? de (venta|dolor)|winner|producto ganador',
    'llamad[oa] a la acci[oó]n|call to action|ideas? (de|para) (v[ií]deos?|contenido|anuncios|creativos|publicaciones)',
    'v[ií]deos? (para|de) (tiktok|redes|anuncios|ads)|guion|unboxing|[aá]ngulos? de venta',
    'recomendaciones de env[ií]o|env[ií]o y embalaje|embalaje|contra ?reembolso',
    'por qu[eé] (este producto )?es (ideal|perfecto)|por qu[eé] (elegir|vender) este|estrategia|marketing|publicidad',
    'anuncios?|(?<!tiendas? de )campa[nñ]as?|\\bads\\b|tiktok|shopify|amazon|mercado ?libre|p[uú]blico objetivo|rentabilidad|\\bventas\\b',
    // Segunda limpieza (11/12/2026): plantilla de líneas 🔥 y 📌
    'valor percibido|evergreen|\\bwow\\b|bundle|upsell|ticket medio|se vende sol[oa]|siempre venden?|vendible',
    'creadores de contenido|demanda masiva|por qu[eé] (se )?vende|(alta|tasa de) conversi[oó]n',
  ].join('|'),
  'i',
);

/** Una frase, elemento de lista o fila con esto se quita. */
export const FRASE_DE_VENDEDOR = new RegExp(
  [
    'dropea|big\\s?-?buy|aliexpress|autods|dropship|drop shipping|revend|reventa|mayorista|proveedor|\\bm[aá]rgen(es)?\\b|nicho',
    'alta rotaci[oó]n|alta demanda en|tu tienda|tus clientes|tu negocio|tu e-?commerce|vender(lo|los)? (en|online)',
    'precio de venta recomendado|\\bPVP recomendado|\\bPVR\\b|stock (garantizado|en espa[nñ]a para)',
    'env[ií]o (directo|en 24 ?h) (a|al) (tu|el) cliente',
    // Auditoría 11/12/2026: jerga de venta
    'puntos? de (venta|dolor)|tasa de devoluci|[ií]ndice de devoluci|devoluciones (son )?(m[ií]nimas|bajas|casi nulas)',
    '\\bwinner\\b|alta demanda|gran demanda|productos? viral(?:es)?|v[ií]deos? viral(?:es)?|contenido viral|se viraliza|arrasa',
    'compras? por impulso|[aá]ngulos? de venta|tu cat[aá]logo|tus ventas|\\bventas\\b|rentab|fotog[eé]nico',
    // ("tienda de campaña" sí es para el cliente)
    '(?<!tiendas? de )campa[nñ]as?|\\bads\\b|best[\\s-]?sell|convierte .{0,60}en ventas',
    // Marketplaces y plataformas de tienda
    'tiktok|shopify|woo-?commerce|prestashop|amazon|mercado ?libre|\\bebay\\b|wallapop|\\btemu\\b|\\bshein\\b',
    // Llamadas agresivas
    'no esperes m[aá]s|no pierdas (la|esta) oportunidad|no (lo |la |te lo |te la )?dejes pasar',
    // Segunda limpieza (11/12/2026): la plantilla de líneas 🔥 y 📌
    'valor percibido|evergreen|siempre venden|se venden? sol[oa]s?|venden? (muy )?bien|f[aá]ciles? de vender|\\b(muy |altamente )?vendibles?\\b',
    'ticket (medio|promedio)|\\bbundles?\\b|upsell|cross-?sell|probabilidad de compra|decisi[oó]n de compra|intenci[oó]n de compra',
    '(alta|buena|gran|excelente|mayor|tasa de|ratio de|[ií]ndice de) conversi[oó]n|conversi[oó]n (alta|elevada|en ventas)|conversiones|convierte (muy )?bien',
    'demanda (masiva|constante|alta|creciente|todo el a[nñ]o)|\\bwow\\b|compras? impulsivas?|f[aá]cil de (promocionar|mostrar en v[ií]deo)',
    '\\banuncios?\\b|v[ií]deos? demostrativos?|creadores de contenido|influencers?|p[uú]blico objetivo|cliente ideal',
    'menos devoluciones|confianza del cliente|atenci[oó]n del cliente|clientes potenciales|el cliente final',
    'coste de producci[oó]n|bajo coste de (producci[oó]n|adquisici[oó]n)|para tiendas(?! de campa)|tiendas (de(?! campa)|online|f[ií]sicas)',
    'recomendaciones de env[ií]o|env[ií]o y embalaje|embalaje (y env[ií]o|recomendado|reforzado|seguro)|consejos de (env[ií]o|embalaje)',
    // Pago y envío del proveedor, mayoristas, códigos internos
    'contra ?reembolso|cajaembalaje|stock\\s?-?l[ií]der',
    // Restos de respuestas de IA
    '¿quieres que te|¿quieres (descripciones|una versi[oó]n|m[aá]s)|¿te gustar[ií]a|te (la|las|lo|los) preparo',
    'puedo (generar|prepar|hacer|crear|escribir)|versi[oó]n optimizada',
    // Enlaces y código
    'https?://|\\bwww\\.|youtu\\.?be|window\\.__|__oai',
  ].join('|'),
  'i',
);

/** Un dominio suelto ("misuplemento.es"): en minúsculas, para no confundirlo con "uso.Es fácil". */
const DOMINIO = /\b[a-z0-9-]{3,}\.(?:es|com|net|org|eu|shop|store)(?:\/|\b)/;

const esDeVendedor = (t: string) => FRASE_DE_VENDEDOR.test(t) || DOMINIO.test(t);

/** Emojis (sin tocar ©, ® ni ™). */
const EMOJI = /(?![©®™])\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\u{FE0F}\u{200D}\u{20E3}]/gu;
const EMPIEZA_CON_EMOJI = /^\s*(?:(?![©®™])\p{Extended_Pictographic})/u;

/** Mayoristas y marcas de vendedor que no ve el cliente. */
const MAYORISTAS = /\bstock\s?-?l[ií]der(?:\.(?:es|com))?\b/gi;
const MARCAS_VENDEDOR = /\bgreen\s?-?lyca\b(?:\s+gl\s?-?\d{3,}\w*)?|\bgl\d{4,}\w*\b/gi;

/** JavaScript pegado al final de la descripción: de ahí en adelante sobra. */
const sinCodigo = (t: string) =>
  t.replace(/\s*(?:window\.__\w+|\(function\s*\(|document\.(?:getElementById|querySelector)|requestAnimationFrame)[\s\S]*$/, '');

/** Lo que se quita dentro de un texto, sin quitar la frase entera. */
function limpiarEnLinea(t: string): string {
  return espacios(
    sinCodigo(t)
      // Códigos internos del proveedor: "(ID: 11913, SKU: CAJAEMBALAJE)"
      .replace(/\(?\s*\bID:\s*\d+\s*,?\s*SKU:\s*[\w-]+\s*\)?/gi, ' ')
      .replace(MAYORISTAS, ' ')
      .replace(MARCAS_VENDEDOR, ' ')
      .replace(EMOJI, ' ')
      .replace(/\(\s*\)|\[\s*\]/g, ' ')
      .replace(/\s+([,.;:!?])/g, '$1'),
  )
    .replace(/^[\s\-–—|·•:,]+/, '');
}

/** "El juguete viral que baila" → "El juguete que baila". */
const sinViral = (t: string) => espacios(t.replace(/\s+viral(?:es)?\b/gi, '').replace(/\s+([,.;:!?])/g, '$1'));

/** Lo que queda de un texto para el cliente, o '' si es de vendedor. */
function frasesParaCliente(texto: string): string {
  // Primero se quitan las frases de vendedor (con el mayorista aún dentro:
  // "Distribuido por StockLider." se va entera) y luego se limpia lo demás
  const frases = espacios(sinCodigo(texto))
    .split(/(?<=[.!?])\s+/)
    .filter((f) => !esDeVendedor(f));
  const salida = sinViral(limpiarEnLinea(frases.join(' ')));
  // Un "Marca:" o "Material:" que se ha quedado sin valor sobra
  return /^[^:]{1,40}:$/.test(salida) ? '' : salida;
}

/** Encabezados que sí son para el cliente (abren sección y cortan una de vendedor). */
const SECCION_CLIENTE =
  /^(caracter[ií]sticas|especificaciones|beneficios|ventajas|qu[eé] incluye|incluye|contenido|modo de (uso|empleo)|c[oó]mo (se )?(usa|utiliza|funciona)|instrucciones|detalles|descripci[oó]n|medidas|dimensiones|materiales?|cuidados?|mantenimiento|garant[ií]a|ficha t[eé]cnica|uso recomendado|recomendaciones de uso|advertencias|precauciones|composici[oó]n|ingredientes)\b/i;

/** Los títulos que se quedan, con un nombre de tienda. */
export function renombrarTitulo(t: string): string {
  const s = t.replace(/\s*:$/, '').trim();
  if (/^(beneficios|ventajas)(\s+(y|&)\s+puntos? de venta|\s+principales|\s+clave|\s+del producto)?$/i.test(s)) return 'Características';
  if (/^(contenido del (pedido|paquete|producto)|contenido de la caja|el (paquete|pedido) incluye|incluye)$/i.test(s)) return 'Qué incluye';
  if (/^especificaciones t[eé]cnicas$/i.test(s)) return 'Especificaciones';
  return s;
}

/**
 * ¿Un párrafo funciona como encabezado? En lo guardado antes de este filtro
 * los <p><strong> de Dropea quedaron como párrafos. Corto, sin punto final,
 * sin "clave: valor" y con forma de título (emoji delante, termina en ":" o
 * "?", o pocas palabras).
 */
function formaDeTitulo(original: string, limpio: string): boolean {
  if (!limpio || limpio.length > 80 || /[.;,!]$/.test(limpio) || /:./.test(limpio) || /[.!?]\s/.test(limpio)) return false;
  return EMPIEZA_CON_EMOJI.test(original) || /[:?]$/.test(limpio) || limpio.split(' ').length <= 6;
}

type Marcado = { b: Bloque; promovido?: boolean };

export function sinTextoDeVendedor(bloques: Bloque[]): Bloque[] {
  const salida: Marcado[] = [];
  let saltando = false;
  for (const b of bloques) {
    if (b.tipo === 'titulo') {
      const t = renombrarTitulo(limpiarEnLinea(b.texto));
      saltando = !t || TITULO_DE_VENDEDOR.test(t) || esDeVendedor(t);
      if (!saltando) salida.push({ b: { tipo: 'titulo', texto: t } });
      continue;
    }
    if (b.tipo === 'parrafo') {
      const limpio = limpiarEnLinea(b.texto);
      if (formaDeTitulo(b.texto, limpio)) {
        const t = renombrarTitulo(limpio);
        if (TITULO_DE_VENDEDOR.test(t)) {
          saltando = true;
          continue;
        }
        if (SECCION_CLIENTE.test(t)) {
          saltando = false;
          salida.push({ b: { tipo: 'titulo', texto: t } });
          continue;
        }
        if (saltando) continue;
        // "♟️ Juego de memoria" o "Modo de empleo:" sin más: título, pero si
        // no tiene nada debajo vuelve a ser párrafo (ver abajo)
        // (Uno que termina en ":" es un encabezado seguro: sin nada debajo, sobra.)
        if (EMPIEZA_CON_EMOJI.test(b.texto) || /:$/.test(limpio)) {
          salida.push({ b: { tipo: 'titulo', texto: t }, promovido: !/:$/.test(limpio) });
          continue;
        }
      }
      if (saltando) continue;
      // Si un párrafo mezcla, se quitan solo las frases de vendedor
      const texto = frasesParaCliente(b.texto);
      if (texto) salida.push({ b: { tipo: 'parrafo', texto } });
      continue;
    }
    if (saltando) continue;
    if (b.tipo === 'lista') {
      const items = b.items.map(frasesParaCliente).filter(Boolean);
      if (items.length) salida.push({ b: { tipo: 'lista', items } });
    } else {
      const filas = b.filas
        .filter((f) => !f.some((c) => esDeVendedor(sinCodigo(c))))
        .map((f) => f.map((c) => sinViral(limpiarEnLinea(c))))
        .filter((f) => f.filter(Boolean).length > (f.length > 1 ? 1 : 0));
      if (filas.length) salida.push({ b: { tipo: 'tabla', filas } });
    }
  }
  // Un título sin nada debajo sobra (o vuelve a párrafo si lo era), y dos
  // títulos iguales seguidos (tras renombrar) son uno
  const final: Bloque[] = [];
  salida.forEach(({ b, promovido }, i) => {
    if (b.tipo !== 'titulo') return final.push(b);
    const siguiente = salida[i + 1]?.b;
    if (!siguiente || siguiente.tipo === 'titulo') {
      if (promovido) final.push({ tipo: 'parrafo', texto: b.texto });
      return;
    }
    const anterior = final[final.length - 1];
    if (anterior?.tipo === 'titulo' && anterior.texto === b.texto) return;
    final.push(b);
  });
  return final;
}

const normal = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** El título que repite el nombre del producto (el <h1> de Dropea) sobra: la ficha ya lo tiene. */
function sinTituloRepetido(bloques: Bloque[], nombre?: string): Bloque[] {
  if (!nombre) return bloques;
  const n = normal(nombre);
  return bloques.filter((b) => !(b.tipo === 'titulo' && normal(b.texto) === n));
}

/** Para guardar al sincronizar: HTML del proveedor → texto con formato, sin nada de vendedor. */
export function descripcionParaGuardar(html: string, nombre?: string): string {
  return aTexto(sinTituloRepetido(sinTextoDeVendedor(desdeHtml(html)), nombre)).slice(0, 20_000);
}

/** Para la ficha: bloques, vengan de lo guardado o de HTML antiguo, sin nada de vendedor. */
export function descripcionParaMostrar(guardada: string, nombre?: string): Bloque[] {
  return sinTituloRepetido(sinTextoDeVendedor(desdeHtml(guardada)), nombre);
}

/** Texto plano (para buscadores, metadatos…). */
export function descripcionPlana(bloques: Bloque[]): string {
  return bloques
    .map((b) => (b.tipo === 'lista' ? b.items.join('. ') : b.tipo === 'tabla' ? b.filas.map((f) => f.join(': ')).join('. ') : b.texto))
    .join(' ');
}

// ---------- Avisos para el panel (curacion/calidad.ts) ----------

/** ¿A la ficha le queda algo para revendedores? (red de seguridad: el filtro ya debería quitarlo) */
export function conTextoDeVendedor(bloques: Bloque[]): boolean {
  const titulos = bloques.filter((b): b is Extract<Bloque, { tipo: 'titulo' }> => b.tipo === 'titulo').map((b) => b.texto);
  const resto = bloques.flatMap((b) => (b.tipo === 'parrafo' ? [b.texto] : b.tipo === 'lista' ? b.items : b.tipo === 'tabla' ? b.filas.flat() : []));
  return (
    titulos.some((t) => TITULO_DE_VENDEDOR.test(t) || esDeVendedor(t)) ||
    resto.some((t) => esDeVendedor(t) || /\bstock\s?-?l[ií]der\b|\bgreen\s?-?lyca\b/i.test(t))
  );
}

/** "vacia" si al cliente no le llega nada; "pobre" si apenas dice más que el nombre. */
export function descripcionPobre(bloques: Bloque[], nombre?: string): 'vacia' | 'pobre' | null {
  const plana = normal(descripcionPlana(bloques));
  if (!plana) return 'vacia';
  const sinNombre = nombre ? plana.replace(normal(nombre), ' ').trim() : plana;
  return sinNombre.split(/\s+/).filter(Boolean).length < 12 ? 'pobre' : null;
}

/**
 * Palabras que suelen delatar texto para revendedores, más amplias que el
 * filtro (dan falsos positivos: "se venden por separado"). Solo sirven para
 * escanear el catálogo y encontrar plantillas nuevas; no quitan nada.
 */
const PISTAS =
  /vend|venta|clientes?\b|anuncio|conversi|\bwow\b|tiendas?\b|campa[nñ]a|devoluci|m[aá]rgen|stock|nicho|winner|viral|percibid|p[uú]blico|audiencia|impulsiv|marketing|redes sociales|tiktok|ganancia|rentab|demanda|promocion|bundle|ticket/gi;

/** Fragmentos (con un poco de contexto) de lo que aún ve el cliente que contienen una pista. */
export function pistasDeVendedor(bloques: Bloque[]): string[] {
  const textos = bloques.flatMap((b) => (b.tipo === 'lista' ? b.items : b.tipo === 'tabla' ? b.filas.map((f) => f.join(': ')) : [b.texto]));
  const salida = new Set<string>();
  for (const t of textos) {
    for (const m of t.matchAll(PISTAS)) {
      const i = m.index ?? 0;
      salida.add(`${i > 40 ? '…' : ''}${t.slice(Math.max(0, i - 40), i + m[0].length + 40).trim()}${i + m[0].length + 40 < t.length ? '…' : ''}`);
    }
  }
  return [...salida].slice(0, 10);
}
