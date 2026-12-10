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

/** Un título así abre una sección para vendedores: se quita entera, hasta el siguiente título. */
export const TITULO_DE_VENDEDOR =
  /dropea|big\s?-?buy|aliexpress|autods|dropship|drop shipping|vendedor|revend|reventa|para (tu|su) (tienda|negocio|e-?commerce)|tus (clientes|ventas)|nicho|rotaci[oó]n|margen|mayorista|proveedor|ideal para vender|por qu[eé] vender|oportunidad de (negocio|venta)|beneficios? para (ti|tu|el vendedor)|potencial de venta/i;

/** Una frase, elemento de lista o fila con esto se quita. */
export const FRASE_DE_VENDEDOR =
  /dropea|big\s?-?buy|aliexpress|autods|dropship|drop shipping|revend|reventa|mayorista|proveedor|\bm[aá]rgen(es)?\b|nicho|alta rotaci[oó]n|alta demanda en|tu tienda|tus clientes|tu negocio|tu e-?commerce|vender(lo|los)? (en|online)|precio de venta recomendado|\bPVP recomendado|\bPVR\b|stock (garantizado|en espa[nñ]a para)|env[ií]o (directo|en 24 ?h) (a|al) (tu|el) cliente/i;

export function sinTextoDeVendedor(bloques: Bloque[]): Bloque[] {
  const salida: Bloque[] = [];
  let saltando = false;
  for (const b of bloques) {
    if (b.tipo === 'titulo') {
      saltando = TITULO_DE_VENDEDOR.test(b.texto);
      if (!saltando) salida.push(b);
      continue;
    }
    if (saltando) continue;
    if (b.tipo === 'parrafo') {
      // Si un párrafo mezcla, se quitan solo las frases de vendedor
      const frases = b.texto.split(/(?<=[.!?])\s+/).filter((f) => !FRASE_DE_VENDEDOR.test(f));
      if (frases.length) salida.push({ tipo: 'parrafo', texto: frases.join(' ') });
    } else if (b.tipo === 'lista') {
      const items = b.items.filter((i) => !FRASE_DE_VENDEDOR.test(i));
      if (items.length) salida.push({ tipo: 'lista', items });
    } else {
      const filas = b.filas.filter((f) => !f.some((c) => FRASE_DE_VENDEDOR.test(c)));
      if (filas.length) salida.push({ tipo: 'tabla', filas });
    }
  }
  // Un título sin nada debajo sobra
  return salida.filter((b, i) => b.tipo !== 'titulo' || (salida[i + 1] && salida[i + 1].tipo !== 'titulo'));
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
