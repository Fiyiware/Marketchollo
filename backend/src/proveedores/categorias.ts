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
// Es "dudosa" (para revisar en el panel) si la categoría que sale NO es la
// que corresponde a la del proveedor (category_id de Dropea), o si acaba en
// 'otros': todo lo incierto queda para revisar.
//
// Plurales: siempre "palabra(es)?" cuando el singular acaba en consonante
// ("destornillador(es)?", no "destornilladores?", que exige la e). Nunca se mueve nada a mano por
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
      { id: 'belleza-bucal', nombre: 'Higiene bucal' },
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

// El 4.º campo, si está, exige que la categoría del proveedor sea esa (la nuestra que le corresponde)
type Regla = [categoria: string, sub: string | null, re: RegExp, soloSiProveedor?: string];

/**
 * Productos para adultos. Van a Salud › Masaje y relajación y, además, el
 * panel los marca para revisar (curacion/calidad.ts usa esta misma lista).
 * «Para adultos» suelto no basta (puzzles, juegos de mesa...): tiene que
 * venir con una palabra del ámbito íntimo o ser «juguete para adultos».
 */
export const RE_ADULTOS =
  /\b(sensual(es)?|erotic\w*|sexual(es)?|sexo|vibrador(es|a|as)?|succionador(es|a|as)? (de clitoris|clitorial|para mujer)|succionador(es)? sexual(es)?|consolador(es)?|masturbador(es)?|plug anal|bolas chinas|lubricantes? (intimos?|sexual(es)?|anal(es)?)|juguetes? (sexual(es)?|eroticos?|para adultos)|satisfyer|lenceria erotica|estimulador(es)? (de clitoris|clitorial|del punto g)|punto g)\b|(?=.*\b(intim[oa]s?|parejas?|placer|estimulacion|clitoris|lenceria)\b).*\bpara adultos\b/;

// Reglas por nombre del producto, EN ORDEN: la primera que coincide manda.
// Texto ya normalizado (sin tildes). Siempre con \b: nada de trozos de palabra.
const REGLAS_NOMBRE: Regla[] = [
  // Para adultos: Salud › Masaje (y "para revisar" en el panel, ver curacion/calidad.ts)
  ['salud', 'salud-masaje', RE_ADULTOS],

  // Casos que alguna regla posterior cogería mal
  ['coche', null, /\bgato hidraulico\b/],
  // Coches de juguete (Coche Stunt, Coche Aire, por gestos, RC...): Juguetes, no Coche y moto
  ['juguetes', 'juguetes-drones', /\b(coches?|camion(es)?|barcos?|helicopteros?|avion(es)?|vehiculos?|todoterreno)\b.{0,60}\b(teledirigid\w*|radiocontrol|rc|gestos?|stunt|drift|acrobati\w*|acrobacias|anticaidas?|giros? (de )?360)\b|\bteledirigid\w*|\bradiocontrol\b|\bdron(es)?\b|\bdrones?\b/],
  // Láser, control remoto o mando a distancia también los tienen soportes, cargadores o parasoles
  // de coche: solo cuentan como juguete si Dropea dice Juguetes
  ['juguetes', 'juguetes-drones', /\b(coches?|vehiculos?|todoterreno)\b.{0,60}\b(laser|control remoto|mando a distancia)\b/, 'juguetes'],
  ['juguetes', 'juguetes-juguetes', /^coches? (aire|stunt|drift|robot|tipcart|anticaidas?|transforma\w*)\b|\bcoches? (de juguete|para (ninos|ninas|bebes?))\b|\bcoches? .{0,40}\b(para ninos|para ninas|infantil(es)?)\b/],
  // Ropa de abrigo para casa: una manta con mangas o con capucha se lleva puesta
  // (si no, "manta" o "termica" la mandarían a Hogar o a Salud)
  ['moda', 'moda-ropa', /\bmantas? (con mangas?|con capucha|ponibles?|sudadera)\b|\b(sudaderas?|batas?)[ -]mantas?\b/],
  // Leggins y medias térmicos: Ropa (las "rodilleras termicas" siguen en Salud)
  ['moda', 'moda-ropa', /\b(leggins|leggings|medias|pantys?|pantis)\b.{0,40}\btermic\w*|\btermic\w*.{0,40}\b(leggins|leggings|medias|pantys?|pantis)\b/],
  // Corrector postural: Salud (si no, "corrector" lo mandaría a Maquillaje)
  ['salud', 'salud-masaje', /\bcorrector(es)? (de )?postur\w*|\bpostural(es)?\b/],
  // Higiene bucal: Belleza (no Hogar › Baño)
  ['belleza', 'belleza-bucal', /\b(cepillos? (de )?dientes|cepillos? dental(es)?|irrigador(es)? dental(es)?|limpiador(es)? dental(es)?|blanqueamiento dental|blanqueador(es)? dental(es)?|hilo dental|higiene (bucal|dental))\b/],
  // Secador iónico/supersónico: Cabello solo si Dropea lo tiene en Belleza o Salud y cuidado personal
  ['belleza', 'belleza-cabello', /\bsecador(es)? (ionicos?|supersonicos?)\b/, 'belleza'],
  // Brochas y rodillos de pintar: Bricolaje (las de maquillaje, más abajo)
  ['bricolaje', null, /\b(brochas?|rodillos?|pincel(es)?) (de |para )?(pintar|pintura|pared(es)?|barniz|esmalte de pared)\b|\bpintura (de|para) (pared(es)?|exterior(es)?|interior(es)?)\b|\bpintura plastica\b/],
  ['belleza', 'belleza-piel', /\b(masajead\w*|masaje|limpiador|cepillo) (facial|de cara|de ojos|para (la )?cara|para (los )?ojos)\b|\blimpieza facial\b/],

  // Mascotas
  ['mascotas', null, /\b(mascotas?|perros?|perritos?|gatos?|cachorros?|acuarios?|pecera|arenero|rascador|correa para perro|comedero|bebedero|collar antipulgas|antipulgas)\b/],

  // Juguetes y bebés
  ['juguetes', 'juguetes-consolas', /\b(consolas?|videojuegos?|gameboy|game boy|retro game|gamepad|mandos? (de|para) (juegos?|consolas?)|joysticks?|arcade)\b/],
  ['juguetes', 'juguetes-bebes', /\b(bebes?|biberon(es)?|chupetes?|cuna|carrito de bebe|vigilabebes|recien nacido)\b/],
  ['juguetes', 'juguetes-juguetes', /\b(juguetes?|infantil(es)?|para ninos|peluches?|puzzles?|rompecabezas|munecas? (de juguete|bebe|reborn)|barbie|bloques de construccion|de inercia|de juguete|juegos? de (mesa|cartas|habilidad|construccion)|slime|pompas)\b/],

  // Belleza
  ['belleza', 'belleza-perfumes', /\b(perfumes?|eau de (parfum|toilette|cologne)|fragancias?|colonias?|pour (femme|homme))\b/],
  ['belleza', 'belleza-maquillaje', /\b(maquillaje|maquillar|pintalabios|labial(es)?|sombras? de ojos|paletas? de (sombras|maquillaje)|brochas? (de |para )?(maquillaje|maquillar|base|polvos|colorete|sombras?|ojos|cara|cejas|kabuki)|kabuki|(set|kit|juego) de (\d+ )?brochas|limpia ?brochas|pestanas?|rimel|mascara de pestanas|corrector|colorete|delineador|esmalte)\b/],
  ['belleza', 'belleza-depilacion', /\b(depilad\w*|depilacion|afeitad\w*|\bipl\b|cera (caliente|depilatoria)|calentador(es)? de cera|barbas?|maquinillas? de afeitar|recortador(a|as|es)?)\b/],
  ['belleza', 'belleza-cabello', /\b(rizador(a|es)?|alisador(a|es)?|planchas? (para|de) (el )?(cabello|pelo)|secador(es)? (de|para) (el )?(pelo|cabello)|cepillos? (alisador|secador|moldeador|de pelo|para el pelo)|moldeador(es)? (de |para )?(el )?(pelo|cabello|rizos)|estilismo|estilizador|cortapelos?|maquinillas? (de )?cortapelos?|maquinas? (de )?cortar (el )?pelo|maquina cortapelos?|corte de pelo|champu|tinte|cabello|pelo)\b/],
  ['belleza', 'belleza-piel', /\b(cosmetic\w*|serum|cremas? (facial|solar|hidratante|antiarrugas|corporal|de manos|de ojos|antiedad)|protector(es)? solar(es)?|spf ?\d+|mascarillas? (facial|de cara)|facial(es)?|unas|manicura|pedicura|lima de unas|exfoliante|antiarrugas|antimanchas)\b/],

  // Salud y bienestar
  ['salud', 'salud-aparatos', /\b(presion arterial|tensiometros?|glucosa|glucometros?|pulsioximetros?|oximetros?|termometros?|electroestimulad\w*|electroestimulacion|\btens\b|nebulizador(es)?)\b/],
  ['salud', 'salud-masaje', /\b(masajes?|masajead\w*|pistolas? de masaje|acupresion|postural|corrector(es)? de postura|ortopedic\w*|rodilleras?|tobilleras?|antironquidos|neuropat\w*|alivio del dolor)\b/],

  // Gafas de vista o de sol (si no, "con luz LED" las mandaría a Iluminación)
  ['moda', 'moda-gafas', /\bgafas (de (sol|lectura|aumento|presbicia|ciclismo)|graduadas|polarizadas|multifocales)\b/],

  // Deporte y aire libre
  ['deporte', 'deporte-camping', /\b(camping|tiendas? de campana|sacos? de dormir|senderismo|pesca|playa|neveras? portatil(es)?|hamacas?)\b/],
  ['deporte', 'deporte-fitness', /\b(fitness|yoga|pilates|abdominal(es)?|mancuernas?|gimnasio|boxeo|pesas?|combas?|bandas? (de resistencia|elasticas?|de velocidad)|bicicletas?|patinetes?|running|balon(es)?|futbol|padel|tenis|natacion|entrenamiento)\b/],

  // Coche y moto
  ['coche', null, /\b(balizas?|arranque|arrancador(es)?|neumaticos?|parasol(es)?|coches?|automovil(es)?|motos?|salpicadero|maletero|volante|retrovisor(es)?|dashcam|limpiaparabrisas|obd2?|aspiradoras? (de|para) coche)\b/],

  // Electrónica clara (si no, otra regla posterior la cogería)
  ['electronica', 'electronica-movil', /\b(power ?bank|powerbanks?|bateria externa|banco de energia|anillo de luz|aro de luz|luz de relleno|palo selfie|selfie|tripodes?|estabilizador|gimbal|cargador(es)? (inalambric\w*|rapidos?|magneticos?)|cargador(es)? \d en 1)\b/],
  ['electronica', 'electronica-relojes', /\b(smartwatch|smart watch|reloj inteligente|pulsera (de actividad|inteligente)|anillo (inteligente|de actividad)|anillo .{0,12}actividad|reloj(es)? (\w+ ){0,3}(smart|watch|inteligentes?)|smartband)\b/],
  ['electronica', 'electronica-audio', /\b(auricular(es)?|cascos|altavoz|altavoces|barras? de sonido|tws|earbuds|microfonos?)\b/],
  ['electronica', 'electronica-tv', /\b(proyector(es)?|antenas?|tdt|receptor(es)?|television(es)?|televisor(es)?|smart tv|tv box|dongle|chromecast)\b/],
  ['electronica', 'electronica-gadgets', /\b(gafas (vr|de realidad virtual))\b/],

  // Jardín y exterior
  ['jardin', 'jardin-solar', /\b(focos?|lamparas?|luz|luces|farolas?|apliques?|guirnaldas?|balizas?|linternas?|estacas?)( \w+){0,3} solar(es)?\b|\bsolar(es)? (de|para) (exterior|jardin)\b/],
  ['jardin', 'jardin-riego', /\b(pala|rastrillo|manguera|riego|aspersor(es)?|cesped|podar|poda|jardin(es)?|jardineria|maceteros?|semillas?|invernaderos?)\b/],

  // Hogar: organización y ropa (antes que bricolaje: "perchero sin taladro")
  ['hogar', 'hogar-organizacion', /\b(zapateros?|percheros?|armarios?|estanterias?|organizador(es)?|cajas? de almacenaje|bolsas? de vacio|colgador(es)?|perchas?|ropa sucia|cestos?|zapatilleros?)\b/],
  ['hogar', 'hogar-ropa', /\b(planchas? (de|para) (la )?ropa|planchas? de vapor|plancha vertical|centro de planchado|secadoras? (de|para) (la )?ropa|secadoras?|tendederos?|quitapelusas|quita pelusas|desmanchador|lavadoras?|vaporizador(es)? (de|para) (la )?ropa)\b/],

  // Bricolaje y herramientas
  ['bricolaje', null, /\b(destornillador(es)?|atornillador(es)?|motosierras?|taladros?|alicates?|(kit|juego|set|caja|maletin) de (herramientas|puntas|brocas|llaves|destornilladores)|llaves? (inglesa|dinamometrica|de vaso|allen)|martillos?|nivel(es)? laser|soldador(es)?|amoladoras?|lijadoras?|sierras?|cintas? metricas?|multimetros?|brocas?|pistolas? de (silicona|calor|pegamento)|herramientas?)\b/],

  // Hogar y cocina (resto)
  ['hogar', 'hogar-electro', /\b(air ?fryers?|freidoras?|batidoras?|picador(a|es)?|molinillos?|sandwicheras?|tostadoras?|cafeteras?|hervidor(es)?|cocedor(es)?|robots? de cocina|licuadoras?|exprimidor(es)?|yogurteras?|envasadoras?|empaquetadoras? (al|de) vacio|gofreras?|creperas?|hornos?|microondas|vaporeras?|basculas? de cocina)\b/],
  ['hogar', 'hogar-limpieza', /\b(mopas?|fregonas?|aspirador(a|as|es)?|robots? aspirador(es)?|plumeros?|limpiacristales|escobas?|limpieza|vaporetas?|recogedor(es)?|cubos? de (la )?basura|papeleras?)\b/],
  ['hogar', 'hogar-clima', /\b(calefactor(es)?|estufas?|radiador(es)?|ventilador(es)?|aire acondicionado|climatizador(es)?|humidificador(es)?|deshumidificador(es)?|difusor(es)?|ambientador(es)?|mantas? (electricas?|termicas?)|bolsas? de agua caliente|calientapies)\b/],
  ['hogar', 'hogar-bano', /\b(duchas?|alcachofas?|mamparas?|inodoros?|\bwc\b|bano|toallas?|alfombrillas? de bano|dispensador(es)? (automatico )?(de )?(jabon|pasta de dientes|gel|champu))\b/],
  ['hogar', 'hogar-iluminacion', /\b(lamparas?|bombillas?|tiras? led|luz led|luces led|plafon(es)?|apliques?|flexos?|luz nocturna|luces nocturnas|sensor(es)? de movimiento)\b/],
  ['hogar', 'hogar-cocina', /\b(sarten(es)?|ollas?|cazos?|cuchillos?|tablas? de cortar|menaje|utensilios de cocina|cocina|vasos?|tazas?|termos?|fiambreras?|tuppers?|dispensador(es)?)\b/],

  // Moda y complementos
  ['moda', 'moda-calzado', /\b(zapatillas?|zapatos?|botas?|botin(es)?|sandalias?|chanclas?|calzado|plantillas?)\b/],
  ['moda', 'moda-bolsos', /\b(mochilas?|bandoleras?|bolsos?|carteras?|rinoneras?|maletas?|equipaje|neceser(es)?|monederos?)\b/],
  ['moda', 'moda-joyeria', /\b(joyeros?|joyas?|joyeria|collar(es)?|pulseras?|anillos?|pendientes?|bisuteria|colgantes?)\b/],
  // Un "Reloj X" sin más pistas lo decide la categoría del proveedor (moda o smartwatch)
  ['moda', 'moda-gafas', /\b(gafas( de sol)?|reloj(es)? (de pulsera|analogicos?|de (mujer|hombre|caballero|senora)|clasicos?|de acero))\b/],
  ['moda', 'moda-paraguas', /\b(paraguas)\b/],
  ['moda', 'moda-ropa', /\b(fajas?|leggings|leggins|medias|pantys?|pantis|batas?|sujetador(es)?|bragas?|calcetin(es)?|camisetas?|sudaderas?|chaquetas?|abrigos?|pijamas?|vestidos?|pantalon(es)?|bufandas?|gorros?|guantes?|lenceria|ropa interior|bikinis?|banador(es)?|tangas?|calzoncillos?|boxers?)\b/],

  // Electrónica general
  ['electronica', 'electronica-movil', /\b(cargador(es)?|cables? (usb|de carga|lightning|tipo c)|fundas? (de|para) (movil|iphone|samsung)|protector(es)? de pantalla|soportes? (de|para) (movil|telefono|tablet)|magsafe|(para|de|del|con) (el |tu )?movil|smartphone)\b/],
  ['electronica', 'electronica-informatica', /\b(teclados?|raton|ratones|router(s|es)?|repetidor(es)?|wifi|hub usb|pendrives?|discos? duros?|tarjetas? (sd|de memoria)|ordenador(es)?|webcams?|monitor(es)?|impresoras?|alfombrillas? de raton)\b/],
  ['electronica', 'electronica-gadgets', /\b(despertador(es)?|timbres?|camaras?|gps|walkies?|radios?|mp3|enchufes? inteligentes?|tomas? de corriente|regletas?|localizador(es)?|bluetooth|usb|electronic\w*)\b/],

  // Papelería y manualidades
  ['papeleria', null, /\b(rotulador(es)?|marcador(es)?|boligrafos?|lapices|lapiz|cuadernos?|libretas?|agendas?|pegatinas?|manualidades|acuarelas?|pinturas? acrilicas?|papeleria|oficina|grapadoras?|calculadoras?|pizarras?)\b/],
];

// Subcategoría dentro de la categoría ya decidida (cuando la regla que mandó
// no la trae, p. ej. porque la categoría salió del proveedor).
const REGLAS_SUB: Record<string, [string, RegExp][]> = Object.fromEntries(
  ARBOL.map((c) => [c.id, REGLAS_NOMBRE.filter(([cat, sub]) => cat === c.id && sub).map(([, sub, re]) => [sub!, re] as [string, RegExp])]),
);

// La categoría del proveedor → la nuestra que le corresponde (la primera, que
// se usa si el nombre no dice nada) y las pocas que también COINCIDEN con
// ella. Si la del nombre es otra, el producto queda "dudoso" para revisar.
// Por palabras completas del nombre de SU categoría (Dropea: "Hogar y cocina",
// "pae", "Salud y cuidado personal"...).
const PROVEEDOR: [RegExp, string[], string | null][] = [
  [/\b(sexo|sensualidad|erotic\w*|adultos)\b/, ['salud'], 'salud-masaje'],
  // La iluminación solar de exterior es de Jardín, pero sigue siendo iluminación
  [/\b(iluminacion)\b/, ['hogar', 'jardin'], 'hogar-iluminacion'],
  [/\b(utensilios de cocina)\b/, ['hogar'], 'hogar-cocina'],
  [/\b(pae|pequenos? electrodomesticos?|electrodomesticos?)\b/, ['hogar'], 'hogar-electro'],
  [/\b(hogar|cocina|alimentacion|bebidas|decoracion)\b/, ['hogar'], null],
  // "Salud y cuidado personal": las dos nuestras le corresponden (sin más pistas, Belleza)
  [/\b(salud)\b/, ['belleza', 'salud'], null],
  [/\b(belleza|cosmetica|cuidado personal|perfumeria)\b/, ['belleza'], null],
  [/\b(informatica)\b/, ['electronica'], 'electronica-informatica'],
  [/\b(electronica|tecnologia|telefonia|audio)\b/, ['electronica'], null],
  [/\b(bebes?)\b/, ['juguetes'], 'juguetes-bebes'],
  [/\b(juguetes?|juegos?)\b/, ['juguetes'], null],
  [/\b(deportes?|aire libre|fitness|camping)\b/, ['deporte'], null],
  [/\b(mascotas?|animales)\b/, ['mascotas'], null],
  [/\b(jardin(es)?|exterior(es)?|terrazas?)\b/, ['jardin'], null],
  [/\b(bricolaje|herramientas?|ferreteria)\b/, ['bricolaje'], null],
  [/\b(coches?|motos?|motor|automovil(es)?)\b/, ['coche'], null],
  [/\b(oficina|papeleria|manualidades)\b/, ['papeleria'], null],
  [/\b(ropa|moda|zapatos|calzado|complementos|equipaje|joyeria|bisuteria|relojes)\b/, ['moda'], null],
];

// Sin subcategoría clara: dónde va por defecto (solo donde la auditoría lo pide)
const SUB_POR_DEFECTO: Record<string, string> = { belleza: 'belleza-piel' };

export interface Clasificacion {
  categoriaId: string;
  subcategoriaId: string | null;
  // Para revisar: no es la categoría que corresponde a la del proveedor, o ha caído en 'otros'
  dudosa: boolean;
  // De dónde sale: 'nombre' | 'proveedor' | 'ninguno'
  origen: 'nombre' | 'proveedor' | 'ninguno';
}

/** Clasifica un producto por su nombre y la categoría del proveedor (texto). */
export function clasificar(nombre: string, categoriaProveedor?: string | null): Clasificacion {
  const n = normalizar(nombre ?? '');
  const prov = categoriaProveedor ? PROVEEDOR.find(([re]) => re.test(normalizar(categoriaProveedor))) : undefined;
  const regla = REGLAS_NOMBRE.find(([, , re, solo]) => (!solo || prov?.[1][0] === solo) && re.test(n));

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

  // Cualquier desacuerdo con la categoría del proveedor (category_id de Dropea) queda para revisar
  // y también si la decide solo "Salud y cuidado personal" (¿Salud o Belleza?). Iluminación
  // también vale para dos nuestras, pero ahí Hogar › Iluminación es la buena: no se marca.
  const saludOBelleza = !!prov && prov[1].includes('salud') && prov[1].includes('belleza');
  const dudosa = categoriaId === 'otros' || (!!prov && !prov[1].includes(categoriaId)) || (origen === 'proveedor' && saludOBelleza);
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
