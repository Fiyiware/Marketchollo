// Nuestras categorías (12 + "Otros chollos") con sus subcategorías, y cómo se
// clasifica cada producto en ellas. Árbol de la auditoría del catálogo
// (10/12/2026, sección 3.2).
//
// Cómo se clasifica (función `clasificar`):
//  1. Reglas por el NOMBRE del producto, con palabras completas (\b) y en orden
//     de prioridad: la primera que coincide manda. Nunca palabras sueltas como
//     "electr", "casa", "salud", "zapat", "juego" o "solar", que cogían
//     "picador eléctrico", "…en casa", "saludable", "zapatero", "juego de
//     destornilladores" o "crema solar".
//  2. Si ninguna regla coincide, la categoría del PROVEEDOR (en Dropea llega
//     como `category_id`; el nombre sale de /dropshipper/products/categories).
//  3. Si tampoco hay, 'otros'.
// Es "dudosa" (para revisar en el panel) si la regla por nombre y la del
// proveedor no encajan, o si acaba en 'otros'. Nunca se mueve nada a mano por
// esto: la categoría que fija el admin (Producto.categoriaManualId) manda y la
// sincronización no la pisa.

export interface Subcategoria {
  id: string;
  nombre: string;
}

export interface CategoriaArbol {
  id: string;
  nombre: string;
  color: string;
  subcategorias: Subcategoria[];
}

export const ARBOL: CategoriaArbol[] = [
  {
    id: 'hogar', nombre: 'Hogar y cocina', color: '#ffe1c7', subcategorias: [
      { id: 'hogar-cocina', nombre: 'Cocina y menaje' },
      { id: 'hogar-electro', nombre: 'Pequeños electrodomésticos de cocina' },
      { id: 'hogar-limpieza', nombre: 'Limpieza' },
      { id: 'hogar-organizacion', nombre: 'Organización y almacenaje' },
      { id: 'hogar-ropa', nombre: 'Cuidado de la ropa' },
      { id: 'hogar-bano', nombre: 'Baño' },
      { id: 'hogar-clima', nombre: 'Climatización y confort' },
      { id: 'hogar-iluminacion', nombre: 'Iluminación' },
    ],
  },
  {
    id: 'belleza', nombre: 'Belleza y cuidado personal', color: '#f3dcff', subcategorias: [
      { id: 'belleza-cabello', nombre: 'Cabello' },
      { id: 'belleza-depilacion', nombre: 'Depilación y afeitado' },
      { id: 'belleza-maquillaje', nombre: 'Maquillaje' },
      { id: 'belleza-perfumes', nombre: 'Perfumes' },
      { id: 'belleza-piel', nombre: 'Cuidado de la piel y uñas' },
    ],
  },
  {
    id: 'electronica', nombre: 'Electrónica', color: '#cfe3ff', subcategorias: [
      { id: 'electronica-audio', nombre: 'Audio y auriculares' },
      { id: 'electronica-relojes', nombre: 'Smartwatch y relojes' },
      { id: 'electronica-movil', nombre: 'Móviles, carga y accesorios' },
      { id: 'electronica-tv', nombre: 'TV, proyectores y antenas' },
      { id: 'electronica-informatica', nombre: 'Informática y redes' },
      { id: 'electronica-gadgets', nombre: 'Gadgets' },
    ],
  },
  {
    id: 'juguetes', nombre: 'Juguetes y bebés', color: '#fff0a8', subcategorias: [
      { id: 'juguetes-juguetes', nombre: 'Juguetes' },
      { id: 'juguetes-consolas', nombre: 'Consolas y videojuegos' },
      { id: 'juguetes-drones', nombre: 'Drones y radiocontrol' },
      { id: 'juguetes-bebes', nombre: 'Bebés' },
    ],
  },
  {
    id: 'salud', nombre: 'Salud y bienestar', color: '#d4f1f4', subcategorias: [
      { id: 'salud-masaje', nombre: 'Masaje y relajación' },
      { id: 'salud-aparatos', nombre: 'Aparatos de salud' },
    ],
  },
  {
    id: 'moda', nombre: 'Moda y complementos', color: '#ffd3df', subcategorias: [
      { id: 'moda-ropa', nombre: 'Ropa y lencería' },
      { id: 'moda-calzado', nombre: 'Calzado' },
      { id: 'moda-bolsos', nombre: 'Bolsos y equipaje' },
      { id: 'moda-gafas', nombre: 'Gafas y relojes' },
      { id: 'moda-joyeria', nombre: 'Joyería' },
      { id: 'moda-paraguas', nombre: 'Paraguas' },
    ],
  },
  {
    id: 'deporte', nombre: 'Deporte y aire libre', color: '#cdf3e1', subcategorias: [
      { id: 'deporte-fitness', nombre: 'Fitness' },
      { id: 'deporte-camping', nombre: 'Camping y playa' },
    ],
  },
  { id: 'bricolaje', nombre: 'Bricolaje y herramientas', color: '#ffd9b3', subcategorias: [] },
  {
    id: 'jardin', nombre: 'Jardín y exterior', color: '#d6efc2', subcategorias: [
      { id: 'jardin-riego', nombre: 'Jardín y riego' },
      { id: 'jardin-solar', nombre: 'Iluminación solar exterior' },
    ],
  },
  { id: 'coche', nombre: 'Coche y moto', color: '#dcdcf5', subcategorias: [] },
  { id: 'mascotas', nombre: 'Mascotas', color: '#e8e0d2', subcategorias: [] },
  { id: 'papeleria', nombre: 'Papelería y manualidades', color: '#fde2c8', subcategorias: [] },
  { id: 'otros', nombre: 'Otros chollos', color: '#eeeeee', subcategorias: [] },
];

/** Compatibilidad: la lista plana de categorías principales (id, nombre, color). */
export const CATEGORIAS = ARBOL;

export type IdCategoria = string;

const IDS_CATEGORIA = new Set(ARBOL.map((c) => c.id));
const SUB_A_CATEGORIA = new Map(ARBOL.flatMap((c) => c.subcategorias.map((s) => [s.id, c.id] as const)));

export function esCategoria(id: string): boolean {
  return IDS_CATEGORIA.has(id);
}

/** La categoría principal de una subcategoría (o undefined si no existe). */
export function categoriaDeSub(subId: string): string | undefined {
  return SUB_A_CATEGORIA.get(subId);
}

/** Minúsculas y sin tildes (la ñ pasa a n): así \b funciona y las reglas son más simples. */
export function normalizar(t: string): string {
  return t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

type Regla = [categoria: string, sub: string | null, re: RegExp];

// Reglas por nombre del producto, EN ORDEN: la primera que coincide manda.
// Texto ya normalizado (sin tildes). Siempre con \b: nada de trozos de palabra.
const REGLAS_NOMBRE: Regla[] = [
  // Casos que alguna regla posterior cogería mal
  ['coche', null, /\bgato hidraulico\b/],
  ['juguetes', 'juguetes-drones', /\b(coche|camion|barco|helicoptero|avion)e?s? (teledirigid|radiocontrol|rc\b)|\bteledirigid|\bradiocontrol|\bdron(es)?\b|\bdrone\b/],
  ['belleza', 'belleza-piel', /\b(masajead\w*|masaje|limpiador|cepillo) (facial|de cara|de ojos|para (la )?cara|para (los )?ojos)\b|\blimpieza facial\b/],

  // Mascotas
  ['mascotas', null, /\b(mascotas?|perros?|perritos?|gatos?|gatitos?|cachorros?|acuarios?|pecera|arenero|rascador|correa para perro|comedero|bebedero|collar antipulgas|antipulgas)\b/],

  // Juguetes y bebés
  ['juguetes', 'juguetes-consolas', /\b(consolas?|videojuegos?|gameboy|game boy|retro game|gamepad|mando (de|para) (juego|consola)s?|joystick|arcade)\b/],
  ['juguetes', 'juguetes-bebes', /\b(bebes?|biberon(es)?|chupetes?|cuna|carrito de bebe|vigilabebes|recien nacido)\b/],
  ['juguetes', 'juguetes-juguetes', /\b(juguetes?|infantil(es)?|para ninos|peluches?|puzzles?|rompecabezas|munecas? (de juguete|bebe|reborn)|barbie|bloques de construccion|de inercia|de juguete|juegos? de (mesa|cartas|habilidad|construccion)|slime|pompas)\b/],

  // Belleza
  ['belleza', 'belleza-perfumes', /\b(perfumes?|eau de (parfum|toilette|cologne)|fragancias?|colonias?|pour (femme|homme))\b/],
  ['belleza', 'belleza-maquillaje', /\b(maquillaje|pintalabios|labial(es)?|sombras? de ojos|paleta de (sombras|maquillaje)|brochas?|pestanas|rimel|mascara de pestanas|corrector|colorete|delineador|esmalte)\b/],
  ['belleza', 'belleza-depilacion', /\b(depilad\w*|depilacion|afeitad\w*|\bipl\b|cera (caliente|depilatoria)|calentador de cera|barba|maquinillas? de afeitar|recortador(a)?)\b/],
  ['belleza', 'belleza-cabello', /\b(rizador(a|es)?|alisador(a|es)?|planchas? (para|de) (el )?(cabello|pelo)|secador(es)? (de|para) (el )?(pelo|cabello)|cepillo (alisador|secador|moldeador|de pelo|para el pelo)|moldeador|estilismo|estilizador|cortapelos?|maquinillas? (de )?cortapelos?|maquinas? (de )?cortar (el )?pelo|maquina cortapelos?|corte de pelo|champu|tinte|cabello|pelo)\b/],
  ['belleza', 'belleza-piel', /\b(cosmetic\w*|serum|crema (facial|solar|hidratante|antiarrugas|corporal|de manos|de ojos|antiedad)|protector solar|spf ?\d+|mascarillas? (facial|de cara)|facial|unas|manicura|pedicura|lima de unas|exfoliante|antiarrugas|antimanchas)\b/],

  // Salud y bienestar
  ['salud', 'salud-aparatos', /\b(presion arterial|tensiometros?|glucosa|glucometros?|pulsioximetros?|oximetros?|termometros?|electroestimulad\w*|electroestimulacion|\btens\b|nebulizador)\b/],
  ['salud', 'salud-masaje', /\b(masaje|masajes|masajead\w*|pistola de masaje|acupresion|postural|corrector de postura|ortopedic\w*|rodilleras?|tobilleras?|antironquidos|neuropat\w*|sensual|alivio del dolor)\b/],

  // Gafas de vista o de sol (si no, "con luz LED" las mandaría a Iluminación)
  ['moda', 'moda-gafas', /\bgafas (de (sol|lectura|aumento|presbicia|ciclismo)|graduadas|polarizadas|multifocales)\b/],

  // Deporte y aire libre
  ['deporte', 'deporte-camping', /\b(camping|tiendas? de campana|saco de dormir|senderismo|pesca|playa|nevera portatil|hamaca)\b/],
  ['deporte', 'deporte-fitness', /\b(fitness|yoga|pilates|abdominal(es)?|mancuernas?|gimnasio|boxeo|pesas|comba|bandas? (de resistencia|elasticas?|de velocidad)|bicicletas?|patinetes?|running|balon|futbol|padel|tenis|natacion|entrenamiento)\b/],

  // Coche y moto
  ['coche', null, /\b(baliza|arranque|arrancador|neumaticos?|parasol|coches?|automovil|moto|motos|salpicadero|maletero|volante|retrovisor|dashcam|limpiaparabrisas|obd2?|aspiradora (de|para) coche)\b/],

  // Electrónica clara (si no, otra regla posterior la cogería)
  ['electronica', 'electronica-movil', /\b(power ?bank|powerbanks?|bateria externa|banco de energia|anillo de luz|aro de luz|luz de relleno|palo selfie|selfie|tripodes?|estabilizador|gimbal|cargador(es)? (inalambric\w*|rapido|magnetico)|cargador \d en 1)\b/],
  ['electronica', 'electronica-relojes', /\b(smartwatch|smart watch|reloj inteligente|pulsera (de actividad|inteligente)|anillo (inteligente|de actividad)|anillo .{0,12}actividad)\b/],
  ['electronica', 'electronica-audio', /\b(auriculares?|cascos|altavoz|altavoces|barra de sonido|tws|earbuds|microfonos?)\b/],
  ['electronica', 'electronica-tv', /\b(proyector(es)?|antena|tdt|receptor|television|televisor|smart tv|tv box|dongle|chromecast)\b/],
  ['electronica', 'electronica-gadgets', /\b(gafas (vr|de realidad virtual))\b/],

  // Jardín y exterior
  ['jardin', 'jardin-solar', /\b(focos?|lamparas?|luz|luces|farolas?|apliques?|guirnaldas?|balizas?|linternas?|estacas?)( \w+){0,3} solar(es)?\b|\bsolar(es)? (de|para) (exterior|jardin)\b/],
  ['jardin', 'jardin-riego', /\b(pala|rastrillo|manguera|riego|aspersor|cesped|podar|poda|jardin|jardineria|maceteros?|semillas|invernadero)\b/],

  // Hogar: organización y ropa (antes que bricolaje: "perchero sin taladro")
  ['hogar', 'hogar-organizacion', /\b(zapateros?|percheros?|armarios?|estanterias?|organizador(es)?|cajas? de almacenaje|bolsas? de vacio|colgador(es)?|perchas|ropa sucia|cesto|zapatillero)\b/],
  ['hogar', 'hogar-ropa', /\b(planchas? (de|para) (la )?ropa|planchas? de vapor|plancha vertical|centro de planchado|secadoras? (de|para) (la )?ropa|secadora|tendedero|quitapelusas|quita pelusas|desmanchador|lavadoras?|vaporizador(es)? (de|para) (la )?ropa)\b/],

  // Bricolaje y herramientas
  ['bricolaje', null, /\b(destornilladores?|atornillador|motosierras?|taladros?|alicates?|(kit|juego|set|caja|maletin) de (herramientas|puntas|brocas|llaves|destornilladores)|llaves? (inglesa|dinamometrica|de vaso|allen)|martillos?|nivel laser|soldador|amoladora|lijadora|sierras?|cinta metrica|multimetros?|brocas?|pistola de (silicona|calor|pegamento)|herramientas?)\b/],

  // Hogar y cocina (resto)
  ['hogar', 'hogar-electro', /\b(air ?fryer|freidora|batidora|picador(a)?|molinillo|sandwichera|tostadora|cafetera|hervidor|cocedor|robot de cocina|licuadora|exprimidor|yogurtera|envasadora|gofrera|crepera|horno|microondas|vaporera|bascula de cocina)\b/],
  ['hogar', 'hogar-limpieza', /\b(mopa|fregona|aspirador(a)?|robot aspirador|plumero|limpiacristales|escoba|limpieza|vaporeta|recogedor)\b/],
  ['hogar', 'hogar-clima', /\b(calefactor(es)?|estufa|radiador|ventilador(es)?|aire acondicionado|climatizador|humidificador(es)?|deshumidificador|difusor|ambientador|manta (electrica|termica)|bolsa de agua caliente|calientapies)\b/],
  ['hogar', 'hogar-bano', /\b(ducha|alcachofa|mampara|inodoro|\bwc\b|bano|toallas?|alfombrilla de bano|dispensador de jabon|cepillo de dientes)\b/],
  ['hogar', 'hogar-iluminacion', /\b(lamparas?|bombillas?|tira led|tiras led|luz led|luces led|plafon|aplique|flexo|luz nocturna|sensor de movimiento)\b/],
  ['hogar', 'hogar-cocina', /\b(sarten(es)?|ollas?|cazos?|cuchillos?|tabla de cortar|menaje|utensilios de cocina|cocina|vasos?|tazas?|termo|fiambrera|tupper)\b/],

  // Moda y complementos
  ['moda', 'moda-calzado', /\b(zapatillas|zapatos|botas|botines|sandalias|chanclas|calzado|plantillas)\b/],
  ['moda', 'moda-bolsos', /\b(mochilas?|bandoleras?|bolsos?|carteras?|rinoneras?|maletas?|equipaje|neceser|monedero)\b/],
  ['moda', 'moda-joyeria', /\b(joyero|joyas|joyeria|collar(es)?|pulseras?|anillos?|pendientes|bisuteria|colgante)\b/],
  ['moda', 'moda-gafas', /\b(gafas( de sol)?|relojes?)\b/],
  ['moda', 'moda-paraguas', /\b(paraguas)\b/],
  ['moda', 'moda-ropa', /\b(faja|leggings|sujetador(es)?|bragas?|calcetines|camisetas?|sudaderas?|chaquetas?|abrigos?|pijamas?|vestidos?|pantalon(es)?|bufandas?|gorros?|guantes|lenceria|ropa interior|bikinis?|banador|tanga|calzoncillos?|boxer)\b/],

  // Electrónica general
  ['electronica', 'electronica-movil', /\b(cargador(es)?|cables? (usb|de carga|lightning|tipo c)|fundas? (de|para) (movil|iphone|samsung)|protector de pantalla|soporte (de|para) (movil|telefono|tablet)|magsafe|(para|de|del|con) (el |tu )?movil|smartphone)\b/],
  ['electronica', 'electronica-informatica', /\b(teclados?|raton|ratones|router|repetidor|wifi|hub usb|pendrive|disco duro|tarjeta (sd|de memoria)|ordenador|webcam|monitor|impresora|alfombrilla de raton)\b/],
  ['electronica', 'electronica-gadgets', /\b(camaras?|gps|walkie|radio|mp3|enchufe inteligente|toma de corriente|regleta|localizador|bluetooth|usb|inteligente|electronic\w*)\b/],

  // Papelería y manualidades
  ['papeleria', null, /\b(rotuladores?|marcadores?|boligrafos?|lapices|lapiz|cuadernos?|libretas?|agenda|pegatinas|manualidades|acuarelas?|pintura acrilica|papeleria|oficina|grapadora|calculadora|pizarra)\b/],
];

// Subcategoría dentro de la categoría ya decidida (cuando la regla que mandó
// no la trae, p. ej. porque la categoría salió del proveedor).
const REGLAS_SUB: Record<string, [string, RegExp][]> = Object.fromEntries(
  ARBOL.map((c) => [c.id, REGLAS_NOMBRE.filter(([cat, sub]) => cat === c.id && sub).map(([, sub, re]) => [sub!, re] as [string, RegExp])]),
);

// La categoría del proveedor → las nuestras que encajan (la primera es la que
// se usa si el nombre no dice nada). Por palabras completas del nombre de SU
// categoría (Dropea: "Hogar y cocina", "pae", "Salud y cuidado personal"...).
const PROVEEDOR: [RegExp, string[], string | null][] = [
  [/\b(iluminacion)\b/, ['hogar', 'jardin', 'electronica'], 'hogar-iluminacion'],
  [/\b(utensilios de cocina)\b/, ['hogar'], 'hogar-cocina'],
  [/\b(pae|pequeno electrodomestico|electrodomesticos?)\b/, ['hogar', 'belleza'], 'hogar-electro'],
  [/\b(hogar|cocina|alimentacion|bebidas|decoracion)\b/, ['hogar', 'electronica', 'coche', 'moda', 'belleza', 'bricolaje', 'jardin', 'salud', 'mascotas'], null],
  [/\b(salud)\b/, ['belleza', 'salud'], null],
  [/\b(belleza|cosmetica|cuidado personal|perfumeria)\b/, ['belleza', 'salud'], null],
  [/\b(informatica)\b/, ['electronica'], 'electronica-informatica'],
  [/\b(electronica|tecnologia|telefonia|audio)\b/, ['electronica', 'juguetes', 'coche', 'salud', 'hogar'], null],
  [/\b(bebe|bebes)\b/, ['juguetes', 'mascotas'], 'juguetes-bebes'],
  [/\b(juguetes?|juegos)\b/, ['juguetes', 'deporte', 'mascotas'], null],
  [/\b(deportes?|aire libre|fitness|camping)\b/, ['deporte', 'salud', 'jardin'], null],
  [/\b(mascotas?|animales)\b/, ['mascotas'], null],
  [/\b(jardin|exterior|terraza)\b/, ['jardin', 'bricolaje', 'hogar'], null],
  [/\b(bricolaje|herramientas?|ferreteria)\b/, ['bricolaje', 'jardin', 'hogar', 'coche'], null],
  [/\b(coche|moto|motor|automovil)\b/, ['coche'], null],
  [/\b(oficina|papeleria|manualidades)\b/, ['papeleria'], null],
  [/\b(ropa|moda|zapatos|calzado|complementos|equipaje|joyeria|bisuteria|relojes)\b/, ['moda', 'juguetes', 'hogar'], null],
  [/\b(sexo|sensualidad|erotic\w*)\b/, ['salud'], 'salud-masaje'],
];

// Sin subcategoría clara: dónde va por defecto (solo donde la auditoría lo pide)
const SUB_POR_DEFECTO: Record<string, string> = { belleza: 'belleza-piel' };

export interface Clasificacion {
  categoriaId: string;
  subcategoriaId: string | null;
  // Para revisar: el nombre y el proveedor no encajan, o ha caído en 'otros'
  dudosa: boolean;
  // De dónde sale: 'nombre' | 'proveedor' | 'ninguno'
  origen: 'nombre' | 'proveedor' | 'ninguno';
}

/** Clasifica un producto por su nombre y la categoría del proveedor (texto). */
export function clasificar(nombre: string, categoriaProveedor?: string | null): Clasificacion {
  const n = normalizar(nombre ?? '');
  const prov = categoriaProveedor ? PROVEEDOR.find(([re]) => re.test(normalizar(categoriaProveedor))) : undefined;
  const regla = REGLAS_NOMBRE.find(([, , re]) => re.test(n));

  let categoriaId: string;
  let sub: string | null = null;
  let origen: Clasificacion['origen'];
  if (regla) {
    categoriaId = regla[0];
    sub = regla[1];
    origen = 'nombre';
  } else if (prov) {
    categoriaId = prov[1][0];
    origen = 'proveedor';
  } else {
    categoriaId = 'otros';
    origen = 'ninguno';
  }
  if (!sub) sub = REGLAS_SUB[categoriaId]?.find(([, re]) => re.test(n))?.[0] ?? null;
  if (!sub && prov?.[2] && categoriaDeSub(prov[2]) === categoriaId) sub = prov[2];
  if (!sub) sub = SUB_POR_DEFECTO[categoriaId] ?? null;

  const dudosa = categoriaId === 'otros' || (!!regla && !!prov && !prov[1].includes(categoriaId));
  return { categoriaId, subcategoriaId: sub, dudosa, origen };
}

/** Compatibilidad: solo la categoría principal. */
export function traducirCategoria(...nombres: (string | undefined | null)[]): IdCategoria {
  const [primero, ...resto] = nombres.filter((x): x is string => !!x);
  // Antes se llamaba (categoríaProveedor, nombre); el nombre es el último
  const nombre = resto.length ? resto[resto.length - 1] : primero ?? '';
  const proveedor = resto.length ? primero : undefined;
  return clasificar(nombre, proveedor).categoriaId;
}
