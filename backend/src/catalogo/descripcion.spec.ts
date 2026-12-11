import {
  aTexto,
  conTextoDeVendedor,
  descripcionParaGuardar,
  descripcionParaMostrar,
  descripcionPlana,
  descripcionPobre,
  pistasDeVendedor,
  desdeHtml,
  desdeTexto,
  sinTextoDeVendedor,
  type Bloque,
} from './descripcion';

// Parecida a la de "Cabezal Baño Bidet" de Dropea
const DROPEA = `
<h1>Cabezal Baño Bidet</h1>
<p>Convierte tu inodoro en un <strong>bidé</strong> en minutos.&nbsp;Fácil de instalar.</p>
<h2>Características</h2>
<ul><li>Material: ABS</li><li>Presión regulable</li><li>Alta rotación en marketplaces</li></ul>
<table><tr><th>Medidas</th><td>20 x 10 cm</td></tr><tr><td>Peso</td><td>300 g</td></tr></table>
<h2>¿Por qué este producto es ideal para dropshipping?</h2>
<p>Producto de alta rotación, perfecto para tu tienda online.</p>
<ul><li>Nicho en crecimiento</li><li>Gran margen de beneficio</li></ul>
<h3>Contenido de la caja</h3>
<p>1 cabezal, 1 latiguillo.<br>Instrucciones en español.</p>
<script>alert('xss')</script><img src=x onerror="alert(1)">
`;

describe('descripción de producto', () => {
  it('convierte el HTML en bloques, sin etiquetas ni scripts', () => {
    const b = desdeHtml(DROPEA);
    expect(b[0]).toEqual({ tipo: 'titulo', texto: 'Cabezal Baño Bidet' });
    expect(b[1]).toEqual({ tipo: 'parrafo', texto: 'Convierte tu inodoro en un bidé en minutos. Fácil de instalar.' });
    expect(b).toContainEqual({ tipo: 'tabla', filas: [['Medidas', '20 x 10 cm'], ['Peso', '300 g']] });
    expect(JSON.stringify(b)).not.toMatch(/<|alert|onerror/);
  });

  it('quita las secciones y frases para vendedores', () => {
    const b = sinTextoDeVendedor(desdeHtml(DROPEA));
    const todo = JSON.stringify(b);
    expect(todo).not.toMatch(/dropshipping|rotación|Nicho|margen|tu tienda/i);
    expect(b).toContainEqual({ tipo: 'lista', items: ['Material: ABS', 'Presión regulable'] });
    // La sección siguiente al bloque de vendedor vuelve a salir
    // (y con nombre de tienda: "Contenido de la caja" → "Qué incluye")
    expect(b).toContainEqual({ tipo: 'titulo', texto: 'Qué incluye' });
    expect(b).toContainEqual({ tipo: 'parrafo', texto: '1 cabezal, 1 latiguillo.' });
    expect(b).toContainEqual({ tipo: 'parrafo', texto: 'Instrucciones en español.' });
  });

  it('en un párrafo mixto quita solo la frase de vendedor', () => {
    const b = sinTextoDeVendedor([{ tipo: 'parrafo', texto: 'Muy resistente. Ideal para revender con buen margen. Apto para lavavajillas.' }]);
    expect(b).toEqual([{ tipo: 'parrafo', texto: 'Muy resistente. Apto para lavavajillas.' }]);
  });

  it('lo guardado se lee igual que lo que salió del HTML', () => {
    const guardada = descripcionParaGuardar(DROPEA);
    expect(guardada).not.toMatch(/</);
    expect(guardada).toMatch(/^## Cabezal Baño Bidet/);
    expect(desdeTexto(guardada)).toEqual(sinTextoDeVendedor(desdeHtml(DROPEA)));
    expect(aTexto(desdeTexto(guardada))).toBe(guardada);
  });

  it('quita el <h1> que repite el nombre del producto', () => {
    const b = descripcionParaMostrar(descripcionParaGuardar(DROPEA, 'Cabezal baño bidé'), 'Cabezal Baño Bidet');
    expect(b[0]).toEqual({ tipo: 'parrafo', texto: 'Convierte tu inodoro en un bidé en minutos. Fácil de instalar.' });
  });

  it('al mostrar también limpia descripciones antiguas guardadas en HTML', () => {
    const b = descripcionParaMostrar('<p>Bonito.</p><h2>Ventajas para tu negocio</h2><p>Se vende solo.</p>');
    expect(b).toEqual([{ tipo: 'parrafo', texto: 'Bonito.' }]);
  });

  it('un texto plano se queda en párrafos', () => {
    expect(descripcionParaMostrar('Línea uno\n\nLínea dos')).toEqual([
      { tipo: 'parrafo', texto: 'Línea uno' },
      { tipo: 'parrafo', texto: 'Línea dos' },
    ]);
  });

  it('quita cualquier mención a los proveedores (regla de marca)', () => {
    const html = `<p>Lámpara de mesa regulable. Enviado por Dropea desde España.</p>
<h2>Sobre BigBuy</h2><p>Somos mayoristas europeos.</p>
<h2>Características</h2><ul><li>Luz cálida</li><li>Producto de Dropea</li></ul>
<table><tr><td>Marca</td><td>BigBuy Home</td></tr><tr><td>Potencia</td><td>5 W</td></tr></table>`;
    const texto = descripcionParaGuardar(html);
    expect(texto).not.toMatch(/dropea|bigbuy|mayorista/i);
    expect(texto).toContain('Lámpara de mesa regulable.');
    expect(texto).toContain('Luz cálida');
    expect(texto).toContain('5 W');
  });
});

// ---------- Casos reales (auditoría de descripciones del 11/12/2026) ----------
// El juego de memoria va tal cual lo enseñaba la ficha (lo guardado antes de
// este filtro) y en la plantilla HTML de Dropea, con los títulos en
// <p><strong>. Los otros tres llevan los trozos que señala la auditoría.

// Juego de memoria (26deb1a3): lo guardado hoy. Los títulos de la plantilla
// se guardaron como párrafos, por eso antes no se quitaban sus secciones.
const MEMORIA_GUARDADA = `♟️ Juego de Memoria de Madera

Diversión y estimulación mental en un juego de madera. Perfecto para entrenar la memoria en familia.

• 📈 Alta demanda: Los productos divertidos y virales arrasan en redes y son un imán para compras por impulso y regalos.
• ✅ Baja tasa de devoluciones: Al cumplir su promesa de entretenimiento, generan satisfacción y baja tasa de devolución.

🔍 Especificaciones

• Tipo: juego de mesa de memoria en madera
• Uso recomendado: niños y adultos
• Material: madera

🌟 Beneficios y puntos de venta

• Estimula la memoria y la concentración jugando
• Fabricado en madera, resistente y agradable al tacto
• Ideal para jugar en familia y desconectar de pantallas

🛑 Solución a puntos de dolor del cliente

• Exceso de pantallas: alternativa de juego analógico
• Falta de planes en familia: juego para todos
• Regalo educativo que gusta a padres
• Juego en familia
• Regalo educativo
• Estimulación cognitiva para todas las edades

🔥 Llamado a la acción

📢 ¡Convierte la diversión en ventas con un producto viral y fotogénico! Un best-seller para campañas en redes.`;

// El mismo en la plantilla HTML de Dropea
const MEMORIA_HTML = `<p><strong>♟️ Juego de Memoria de Madera</strong></p>
<p>Diversión y estimulación mental en un juego de madera. Perfecto para entrenar la memoria en familia.</p>
<p><strong>🚀 ¿Por qué este producto es ideal para dropshipping?</strong></p>
<ul><li>📈 <strong>Alta demanda:</strong> Los productos divertidos y virales arrasan en redes y son un imán para compras por impulso y regalos.</li>
<li>💰 <strong>Márgenes atractivos:</strong> Bajo coste y precio de venta flexible.</li>
<li>✅ <strong>Baja tasa de devoluciones:</strong> Al cumplir su promesa de entretenimiento, generan satisfacción y baja tasa de devolución.</li></ul>
<p><strong>🔍 Especificaciones</strong></p>
<ul><li>Tipo: juego de mesa de memoria en madera</li><li>Uso recomendado: niños y adultos</li><li>Material: madera</li></ul>
<p><strong>🌟 Beneficios y puntos de venta</strong></p>
<ul><li>Estimula la memoria y la concentración jugando</li><li>Fabricado en madera, resistente y agradable al tacto</li><li>Ideal para jugar en familia y desconectar de pantallas</li></ul>
<p><strong>🛑 Solución a puntos de dolor del cliente</strong></p>
<ul><li>Exceso de pantallas: alternativa de juego analógico</li><li>Regalo educativo que gusta a padres</li></ul>
<p><strong>🔥 Llamado a la acción</strong></p>
<p>📢 ¡Convierte la diversión en ventas con un producto viral y fotogénico! Un best-seller para campañas en redes.</p>`;

const MEMORIA_LIMPIA = [
  { tipo: 'titulo', texto: 'Juego de Memoria de Madera' },
  { tipo: 'parrafo', texto: 'Diversión y estimulación mental en un juego de madera. Perfecto para entrenar la memoria en familia.' },
  { tipo: 'titulo', texto: 'Especificaciones' },
  { tipo: 'lista', items: ['Tipo: juego de mesa de memoria en madera', 'Uso recomendado: niños y adultos', 'Material: madera'] },
  { tipo: 'titulo', texto: 'Características' },
  {
    tipo: 'lista',
    items: ['Estimula la memoria y la concentración jugando', 'Fabricado en madera, resistente y agradable al tacto', 'Ideal para jugar en familia y desconectar de pantallas'],
  },
];

// Maquinilla cortapelo (159ad427): las secciones y frases que señala la auditoría
const MAQUINILLA_HTML = `<p><strong>💈 Maquinilla Cortapelo Profesional</strong></p>
<p>Maquinilla cortapelo para barbería, cuidado personal y cortes en casa.</p>
<p><strong>✅ Baja tasa de devoluciones</strong></p>
<p>Su calidad hace que las devoluciones sean mínimas.</p>
<p><strong>🌟 Beneficios y Puntos de Venta</strong></p>
<ul><li>✂️ Cuchillas afiladas de precisión y motor silencioso de alto torque.</li><li>Diseño ergonómico y fácil de usar.</li></ul>
<p><strong>🛑 Solución a Puntos de Dolor del Cliente</strong></p>
<ul><li>Ahorra visitas a la barbería.</li></ul>
<p><strong>📋 Especificaciones técnicas</strong></p>
<ul><li>Cuchillas: acero inoxidable / titanio (según modelo)</li><li>Batería: recargable por USB, de 1200 a 2000 mAh</li><li>Pantalla LED: indicador de carga / velocidad (en modelos avanzados)</li></ul>
<p><strong>📦 Contenido del pedido</strong></p>
<ul><li>1 maquinilla cortapelo</li><li>1 cable USB de carga</li><li>1 cepillo de limpieza</li></ul>
<p><strong>🏆 ¿Será tu próximo winner?</strong></p>
<p>Ideas de vídeo: antes y después de un corte en casa.</p>
<p>Funciona excelente en TikTok Shop, Amazon, Mercado Libre y tiendas Shopify.</p>
<p><strong>🚚 Recomendaciones de Envío y Embalaje</strong></p>
<p>Envíala en caja reforzada (ID: 11913, SKU: CAJAEMBALAJE). Ideal para contra reembolso.</p>
<p>Agrega hoy esta Maquinilla Cortapelo Profesional a tu catálogo y conviértela en un best seller permanente.</p>`;

// Removedor de callos (8c230565): termina con JavaScript pegado
const CALLOS_HTML = `<p>Removedor de callos eléctrico para el cuidado de los pies.</p>
<p><strong>✨ Beneficios</strong></p>
<ul><li>Elimina durezas y callos de forma suave.</li></ul>
<p>No esperes más y consigue unos pies suaves. window.__oai_logHTML?window.__oai_logHTML():window.__oai_SSR_HTML=window.__oai_SSR_HTML||Date.now();requestAnimationFrame((function(){window.__oai_logTTI?window.__oai_logTTI():window.__oai_SSR_TTI=window.__oai_SSR_TTI||Date.now()}))</p>`;

// Jarra eléctrica (2d190d63): termina con el resto de una respuesta de IA
const JARRA_HTML = `<p>Jarra eléctrica para calentar agua.</p>
<p><strong>🔥 Alta demanda</strong></p>
<p>Un producto que arrasa en Amazon.</p>
<p><strong>Características</strong></p>
<ul><li>🔌 Apagado automático.</li></ul>
<p>Más información en https://www.youtube.com/watch?v=abc y en misuplemento.es</p>
<p>¿Te gustaría una versión optimizada para Shopify o Amazon con palabras clave SEO? ¡Puedo generarla en segundos!</p>`;

const PROHIBIDO =
  /dropship|puntos? de (venta|dolor)|tasa de devoluci|devoluciones|winner|alta demanda|viral|arrasa|impulso|cat[aá]logo|campa|best|tiktok|shopify|amazon|mercado libre|ventas|esperes|reembolso|embalaje|CAJAEMBALAJE|11913|llamado|window|__oai|youtube|misuplemento|https?:|gustar[ií]a|puedo generar|m[aá]rgen/i;
const EMOJIS = /\p{Extended_Pictographic}/u;
const todoElTexto = (b: Bloque[]) => descripcionPlana(b);

describe('descripciones reales: texto para revendedores', () => {
  it('juego de memoria guardado: quita las secciones de revendedor y deja lo útil', () => {
    const b = descripcionParaMostrar(MEMORIA_GUARDADA, 'Ajedrez memoria');
    expect(b).toEqual(MEMORIA_LIMPIA);
  });

  it('juego de memoria en HTML de Dropea: los <p><strong> son títulos', () => {
    expect(desdeHtml(MEMORIA_HTML)[2]).toEqual({ tipo: 'titulo', texto: '🚀 ¿Por qué este producto es ideal para dropshipping?' });
    const guardada = descripcionParaGuardar(MEMORIA_HTML, 'Ajedrez memoria');
    expect(desdeTexto(guardada)).toEqual(MEMORIA_LIMPIA);
    expect(descripcionParaMostrar(guardada, 'Ajedrez memoria')).toEqual(MEMORIA_LIMPIA);
  });

  it('maquinilla cortapelo: fuera winner, marketplaces, embalaje, contra reembolso y "a tu catálogo"', () => {
    const b = descripcionParaMostrar(descripcionParaGuardar(MAQUINILLA_HTML), 'Maquinilla Cortapelo Profesional');
    expect(todoElTexto(b)).not.toMatch(PROHIBIDO);
    expect(todoElTexto(b)).not.toMatch(EMOJIS);
    expect(b).toEqual([
      { tipo: 'parrafo', texto: 'Maquinilla cortapelo para barbería, cuidado personal y cortes en casa.' },
      { tipo: 'titulo', texto: 'Características' },
      { tipo: 'lista', items: ['Cuchillas afiladas de precisión y motor silencioso de alto torque.', 'Diseño ergonómico y fácil de usar.'] },
      { tipo: 'titulo', texto: 'Especificaciones' },
      {
        tipo: 'lista',
        // Los rangos y el "según modelo" se quedan tal cual: no se inventa nada
        items: ['Cuchillas: acero inoxidable / titanio (según modelo)', 'Batería: recargable por USB, de 1200 a 2000 mAh', 'Pantalla LED: indicador de carga / velocidad (en modelos avanzados)'],
      },
      { tipo: 'titulo', texto: 'Qué incluye' },
      { tipo: 'lista', items: ['1 maquinilla cortapelo', '1 cable USB de carga', '1 cepillo de limpieza'] },
    ]);
  });

  it('removedor de callos: fuera el JavaScript pegado y la llamada agresiva', () => {
    const b = descripcionParaMostrar(descripcionParaGuardar(CALLOS_HTML));
    expect(todoElTexto(b)).not.toMatch(PROHIBIDO);
    expect(b).toEqual([
      { tipo: 'parrafo', texto: 'Removedor de callos eléctrico para el cuidado de los pies.' },
      { tipo: 'titulo', texto: 'Características' },
      { tipo: 'lista', items: ['Elimina durezas y callos de forma suave.'] },
    ]);
  });

  it('jarra eléctrica: fuera el resto de la respuesta de IA, los enlaces y los marketplaces', () => {
    const b = descripcionParaMostrar(descripcionParaGuardar(JARRA_HTML));
    expect(todoElTexto(b)).not.toMatch(PROHIBIDO);
    expect(b).toEqual([
      { tipo: 'parrafo', texto: 'Jarra eléctrica para calentar agua.' },
      { tipo: 'titulo', texto: 'Características' },
      { tipo: 'lista', items: ['Apagado automático.'] },
    ]);
  });

  it('quita mayoristas, marcas de vendedor y el código de embalaje sin perder el resto', () => {
    const b = sinTextoDeVendedor([
      { tipo: 'parrafo', texto: 'Antena de interior Green Lyca GL70888 con gran alcance.' },
      { tipo: 'lista', items: ['Distribuido por StockLider.', 'Ganancia: 25 dB'] },
      { tipo: 'tabla', filas: [['Marca', 'Stock Líder'], ['Cable', '1,5 m']] },
    ]);
    expect(b).toEqual([
      { tipo: 'parrafo', texto: 'Antena de interior con gran alcance.' },
      { tipo: 'lista', items: ['Ganancia: 25 dB'] },
      { tipo: 'tabla', filas: [['Cable', '1,5 m']] },
    ]);
  });

  it('las llamadas agresivas se van; el resto del párrafo se queda', () => {
    for (const frase of ['¡No esperes más!', 'No pierdas la oportunidad de tenerlo.', '¡No lo dejes pasar!']) {
      expect(sinTextoDeVendedor([{ tipo: 'parrafo', texto: `Muy cómodo. ${frase}` }])).toEqual([{ tipo: 'parrafo', texto: 'Muy cómodo.' }]);
    }
  });

  it('un párrafo corto con emoji sin nada debajo sigue siendo párrafo (no se pierde)', () => {
    const b = sinTextoDeVendedor([
      { tipo: 'parrafo', texto: '✅ Fácil de limpiar' },
      { tipo: 'parrafo', texto: '✅ Muy ligero' },
    ]);
    expect(b).toEqual([
      { tipo: 'parrafo', texto: 'Fácil de limpiar' },
      { tipo: 'parrafo', texto: 'Muy ligero' },
    ]);
  });

  it('no confunde "clave: valor" ni frases normales con títulos de vendedor', () => {
    const b = sinTextoDeVendedor([
      { tipo: 'parrafo', texto: 'Uso recomendado: niños y adultos' },
      { tipo: 'parrafo', texto: 'Ideal como regalo.' },
    ]);
    expect(b).toEqual([
      { tipo: 'parrafo', texto: 'Uso recomendado: niños y adultos' },
      { tipo: 'parrafo', texto: 'Ideal como regalo.' },
    ]);
  });

  it('respeta ©, ® y ™', () => {
    expect(sinTextoDeVendedor([{ tipo: 'parrafo', texto: 'Tecnología Bluetooth® 5.0.' }])).toEqual([{ tipo: 'parrafo', texto: 'Tecnología Bluetooth® 5.0.' }]);
  });
});

// Cactus bailarín (0d76e37c): lo guardado hoy, tal cual lo ve el cliente
const CACTUS_GUARDADA = `🌵 Cactus Bailarín Interactivo

El juguete viral que baila, canta e imita voces. Diversión asegurada para toda la familia.

• 📈 Alta demanda: Los productos divertidos y virales arrasan en redes y son un imán para compras por impulso y regalos.
• ✅ Baja tasa de devoluciones: Al cumplir su promesa de entretenimiento, generan satisfacción y baja tasa de devolución.

🔍 Especificaciones

• Tipo: juguete interactivo que baila y repite
• Uso recomendado: entretenimiento infantil y hogar
• Funciona con pilas AAA (no incluidas).

🌟 Beneficios y puntos de venta

• Baila, canta y repite lo que dice para divertir a todos
• Producto viral muy atractivo en vídeo
• Ideal como regalo original y compra por impulso

🛑 Solución a puntos de dolor del cliente

• Falta de un regalo divertido y diferente
• Aburrimiento en casa: entretenimiento inmediato
• Producto poco fotogénico: este arrasa en redes
• Regalo para niños y adultos
• Contenido viral en redes sociales
• Compra por impulso de temporada

🔥 Llamado a la acción

📢 ¡Convierte la diversión en ventas con un producto viral y fotogénico! Un best-seller para campañas en redes.`;

describe('descripciones reales: el cactus bailarín', () => {
  it('quita "viral" como adjetivo y las frases de compra por impulso', () => {
    expect(descripcionParaMostrar(CACTUS_GUARDADA, 'Cactus bailarín')).toEqual([
      { tipo: 'titulo', texto: 'Cactus Bailarín Interactivo' },
      { tipo: 'parrafo', texto: 'El juguete que baila, canta e imita voces. Diversión asegurada para toda la familia.' },
      { tipo: 'titulo', texto: 'Especificaciones' },
      { tipo: 'lista', items: ['Tipo: juguete interactivo que baila y repite', 'Uso recomendado: entretenimiento infantil y hogar', 'Funciona con pilas AAA (no incluidas).'] },
      { tipo: 'titulo', texto: 'Características' },
      { tipo: 'lista', items: ['Baila, canta y repite lo que dice para divertir a todos'] },
    ]);
  });
});

describe('avisos de descripción para el panel', () => {
  it('detecta lo que aún sea de revendedor y las descripciones vacías o pobres', () => {
    expect(conTextoDeVendedor(descripcionParaMostrar(MEMORIA_GUARDADA))).toBe(false);
    expect(conTextoDeVendedor([{ tipo: 'parrafo', texto: 'Un éxito en TikTok' }])).toBe(true);
    expect(descripcionPobre([], 'Lámpara')).toBe('vacia');
    expect(descripcionPobre([{ tipo: 'parrafo', texto: 'Lámpara LED de mesa' }], 'Lámpara LED de mesa')).toBe('pobre');
    expect(descripcionPobre(descripcionParaMostrar(MEMORIA_GUARDADA), 'Ajedrez memoria')).toBeNull();
  });
});

// ---------- Segunda limpieza (11/12/2026): plantilla de líneas 🔥 y 📌 ----------
// Las frases salen de la lista de 43 fichas que aún las enseñaban tras el PR 18
// (cortador de alimentos 1732bde6, leggings 04ba6f2b, horno freidora 8416d04d,
// recargas de pintura d961177f, estuches Labeau, compresor 352a3149…). No hay
// acceso al texto completo desde aquí: van en la forma de esa plantilla.
const PLANTILLA_FUEGO = `Cortador de alimentos con cuchillas intercambiables para picar, rallar y cortar.

🔥 Alto valor percibido: parece mucho más caro de lo que es.
🔥 Producto evergreen: los utensilios de cocina siempre venden.
🔥 Ideal para anuncios y videos demostrativos con creadores de contenido.
📌 Menos devoluciones y más confianza del cliente.
🔥 Demanda masiva: un producto WOW que se vende solo.
📌 Aumenta el ticket medio con un bundle de 2 unidades.
📌 Alta conversión y altamente vendible en tiendas de hogar y cocina.
📌 Fácil de promocionar. Atrae la atención del cliente al instante.
📌 Compras impulsivas aseguradas y más probabilidad de compra.
📌 Bajo coste de producción.

📌 Características

• Cuchillas de acero inoxidable intercambiables.
• 🔥 Valor percibido alto
• Fácil de limpiar.

📌 Público objetivo: amantes de la cocina.

🔥 ¿Por qué se vende tan bien?

• Producto muy vendible para tiendas online.
• Se limpia en segundos.

📦 Recomendaciones de Envío y Embalaje:`;

describe('segunda limpieza: plantilla de líneas 🔥 y 📌', () => {
  it('quita todas las frases de vendedor y deja lo útil', () => {
    const b = descripcionParaMostrar(PLANTILLA_FUEGO, 'Cortador de alimentos');
    expect(b).toEqual([
      { tipo: 'parrafo', texto: 'Cortador de alimentos con cuchillas intercambiables para picar, rallar y cortar.' },
      { tipo: 'titulo', texto: 'Características' },
      { tipo: 'lista', items: ['Cuchillas de acero inoxidable intercambiables.', 'Fácil de limpiar.'] },
    ]);
  });

  it('cada frase de la lista se va sola, sin llevarse lo demás', () => {
    const frases = [
      'Alto valor percibido.',
      'Producto evergreen.',
      'Los productos de cocina siempre venden.',
      'Perfecto para anuncios.',
      'Ideal para videos demostrativos.',
      'Lo usan los creadores de contenido.',
      'Menos devoluciones y más confianza del cliente.',
      'Se vende solo.',
      'Demanda masiva.',
      'Un producto WOW.',
      'Sube el ticket medio.',
      'Perfecto para un bundle.',
      'Tasa de conversión muy alta.',
      'Producto altamente vendible.',
      'Muy vendible.',
      'Perfecto para tiendas de hogar, cocina y regalos.',
      'Fácil de promocionar.',
      'Atrae la atención del cliente.',
      'Favorece las compras impulsivas.',
      'Aumenta la probabilidad de compra.',
      'Bajo coste de producción.',
      'Público objetivo: mujeres de 25 a 45 años.',
      'Recomendaciones de envío y embalaje: caja reforzada.',
    ];
    for (const f of frases) {
      expect(sinTextoDeVendedor([{ tipo: 'parrafo', texto: `Muy práctico. ${f}` }])).toEqual([{ tipo: 'parrafo', texto: 'Muy práctico.' }]);
      expect(sinTextoDeVendedor([{ tipo: 'lista', items: ['Muy práctico', `🔥 ${f}`] }])).toEqual([{ tipo: 'lista', items: ['Muy práctico'] }]);
    }
  });

  it('no rompe el texto útil que se parece', () => {
    const utiles = [
      'Las pilas se venden por separado.',
      'Conversión de kilos a libras con un botón.',
      'Tienda de campaña para 4 personas, ideal para ir de camping.',
      'Atención: no sumergir en agua.',
      'Ideal para regalar.',
      'Embalaje original del fabricante.',
    ];
    for (const t of utiles) expect(sinTextoDeVendedor([{ tipo: 'parrafo', texto: t }])).toEqual([{ tipo: 'parrafo', texto: t }]);
  });

  it('un encabezado que acaba en ":" y no tiene nada debajo se quita, también al final', () => {
    expect(descripcionParaMostrar('Muy práctico.\n\n📦 Qué incluye:')).toEqual([{ tipo: 'parrafo', texto: 'Muy práctico.' }]);
    expect(descripcionParaMostrar('Muy práctico.\n\n📦 Recomendaciones de Envío y Embalaje')).toEqual([{ tipo: 'parrafo', texto: 'Muy práctico.' }]);
    expect(descripcionParaMostrar('Muy práctico.\n\n## Recomendaciones de Envío y Embalaje')).toEqual([{ tipo: 'parrafo', texto: 'Muy práctico.' }]);
  });

  it('el panel ya no ve nada de vendedor en lo que queda', () => {
    expect(conTextoDeVendedor(descripcionParaMostrar(PLANTILLA_FUEGO))).toBe(false);
    expect(conTextoDeVendedor([{ tipo: 'parrafo', texto: 'Alto valor percibido' }])).toBe(true);
  });
});

describe('escaneo del catálogo', () => {
  it('señala palabras sospechosas con contexto, sin cambiar nada', () => {
    expect(pistasDeVendedor([{ tipo: 'parrafo', texto: 'Las pilas se venden por separado.' }])).toEqual(['Las pilas se venden por separado.']);
    expect(pistasDeVendedor(descripcionParaMostrar(PLANTILLA_FUEGO))).toEqual([]);
  });
});
