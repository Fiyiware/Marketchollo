import { aTexto, descripcionParaGuardar, descripcionParaMostrar, desdeHtml, desdeTexto, sinTextoDeVendedor } from './descripcion';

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
    expect(b).toContainEqual({ tipo: 'titulo', texto: 'Contenido de la caja' });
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
