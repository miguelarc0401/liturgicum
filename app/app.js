/* Leccionario latino — la app entera, en un fichero y sin dependencias.
 *
 * No calcula nada del leccionario: todo viene resuelto y auditado desde el
 * proyecto (datos/lecturas_*.json, datos/indice.json, datos/calendario.json).
 * Aquí sólo se elige qué mostrar y se maqueta.
 *
 * Una nota sobre los acentos: el texto se empaqueta acentuado, porque quitar
 * un agudo es trivial y ponerlo costó toda una fase del proyecto. Apagar la
 * acentuación es descomponer en NFD y borrar el U+0301, lo que respeta la
 * diéresis (Israël) y la ligadura (æ), que no son acento.
 */
'use strict';

const RUTA_DATOS = 'datos/';
const POR_OMISION = {
  fuente: 'es', acentos: true, numeros: true, tam: 100, tema: 'auto',
  epifania: 'domingo', ascension: 'domingo', corpus: 'jueves',
  memorias: 'santo', inicio: 'menu', hLibre: 'santo', hComun: 'comun',
  hAntFinal: '', calAbre: 'misa',
  // la misa: el Ordinario intercalado, y lo que se elige en él
  ordinario: 'plegado', latinBi: 'clementina', ordoOps: {},
  // qué se enseña del formulario (Ajustes, «Qué se enseña de la misa»)
  misaVer: 'breve', misaSecs: null,
  // el formato del texto (Ajustes, «Formato del texto»)
  // el interlineado es un numero: el alto del renglon en centesimas del
  // cuerpo de la letra (162 son 1,62), y se mueve de cinco en cinco
  letra: 'serif', interlinea: 135, medida: 'ancha', justifica: 'si',
  particion: 'no', cruces: 'si', despierto: false,
  // y el de cada sección por su cuenta, cuando uno para todas no basta:
  // `fmt` es grupo -> {justifica, interlinea, particion}, y lo que un grupo
  // no diga lo sigue diciendo el general
  fmtUno: 'si', fmt: {},
  // el color de la app: el litúrgico del día, o uno fijo; y el tono de
  // cada color, color -> {claro, oscuro}, donde no se quiera el de siempre
  color: 'dia', tonos: {},
  // al rezar (Ajustes, «Liturgia de las Horas»)
  carril: 'si', gestos: 'si', rezadas: 'no',
  // y al rezar en alta voz: la voz del sistema (vacío: la que haya),
  // la velocidad en centésimas, y lo que se dice de más
  voz: '', vozVel: 100, vozRotulos: 'si', vozPausa: 'normal',
  vozSigue: 'no', vozMotor: 'piper',
  // la voz de Piper: el modelo y, si trae varios hablantes, cuál. Mexicana,
  // como la traducción que se reza (ver VOCES_PIPER)
  vozPiper: 'es_MX-claude-high',
  // cómo se ve el índice del devocionario (Ajustes, «Devocionario»; lo
  // pintan devo-vistas.js y devo-vistas.css)
  devoVista: 'sereno',
  // y cómo se compone la oración: como un misal o como el breviario
  // (`devoCompone`)
  devoFormato: 'misal',
  // y de qué color va el Oficio Parvo (parvo.js): el azul de la Virgen o
  // el de Ajustes y el devocionario
  parvoColor: 'azul',
  // y si lleva sus rúbricas e indicaciones, o sólo el texto que se reza
  parvoRubricas: 'si'
};

const E = {              // todo el estado de la app
  cfg: Object.assign({}, POR_OMISION),
  indice: null, cal: null, lecturas: null,
  lecturasEs: null,      // la pareja castellana, en el bilingüe
  misa: null, latino: null, prefacios: null, ordinario: null,
  rubrica: null,         // nº de rúbrica -> la rúbrica del Ordo
  misaVista: null,       // el formulario que se está leyendo, ya armado
  lects: null,           // las lecturas compuestas del día: {pares, ops, …}
  slugMisa: null,        // la celebración cuyo formulario se está viendo
  celsMisa: null,        // todas las celebraciones de esa fecha
  misaOps: {},           // lo elegido en cada misa (el prefacio, las lecturas)
  pliegues: {},          // lo que está plegado: el Ordinario, la reseña
  horas: null, horasDias: null, hora: null,
  oficio: null,          // la hora que se está rezando, con sus opciones
  horasCel: null,        // la celebración elegida, cuando hay donde elegir
  elecciones: {},        // lo elegido en cada sección, mientras dura la sesión
  diaDe: new Map(),      // slug -> día del índice
  diaDeClave: new Map(), // clave de formulario -> día
  colorDe: new Map(),    // slug -> color litúrgico
  busqueda: null,
  sitios: {},           // fecha|hora -> dónde se dejó esa hora, y cuándo
  rezadas: null,        // las horas que ya se han rezado hoy
  entraDesde: null,     // por qué lado entra la vista nueva, al deslizar
  vista: 'hoy',
  pos: {},               // vista -> {k, y}: dónde se dejó cada una
  claveVista: null,      // qué se está leyendo, para saber si es lo mismo
  ultimaMisa: null,      // la ruta de la misa que se leía
  ultimaDevo: null,      // la ruta del devocionario que se leía
  calQ: '',             // lo que se busca en el calendario
  calAHoy: false,        // el calendario que se abre, a centrar en hoy
  devoQ: '',             // lo que se busca en el devocionario
  devoVuelta: null,      // la lista del devocionario de la que se viene
  devoPieza: null,       // la oración del devocionario que está abierta
  devoFav: [],           // las oraciones marcadas, la última delante
  devoTodo: null,        // el devocionario entero, como viene del fichero
  devoLengua: 'todo',    // la burbuja de la portada: 'todo', 'la' o 'es'
  devoVer: null,         // {id, l}: en qué lengua se ve la oración abierta
  editor: null           // lo quitado y lo agregado, si lo sirve editar.py
};

const $ = (s) => document.querySelector(s);
const vista = $('#vista');

/* Los iconos, de trazo, del mismo juego que los de la barra (index.html):
 * un glifo de texto cambia de un teléfono a otro, un trazo no. */
const svg = (d) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>';
const ICONO = {
  buscar: svg('<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>'),
  estrella: svg('<path d="M12 3.8l2.5 5.1 5.6.8-4.05 3.95.95 5.6L12 16.6'
    + 'l-5 2.65.95-5.6L3.9 9.7l5.6-.8Z"/>'),
  cerrar: svg('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>'),
  izq: svg('<path d="M14.5 5.5 8 12l6.5 6.5"/>'),
  der: svg('<path d="M9.5 5.5 16 12l-6.5 6.5"/>'),
  // la cruz del altar, el breviario abierto con su cinta y las manos
  // juntas (el rosario, un aro con la cruz debajo, era el signo de mujer)
  misa: svg('<path d="M12 3v18M6.5 8.2h11"/>'),
  devocionario: svg('<path d="M12 3.2c-1.5 1.3-2.6 3.6-2.6 6.3v4.6L5.6 18'
    + 'l2.6 2.6L12 17"/><path d="M12 3.2c1.5 1.3 2.6 3.6 2.6 6.3v4.6l3.8 '
    + '3.9-2.6 2.6L12 17"/><path d="M12 3.2V17"/>'),
  horas: svg('<path d="M12 7.3C10.2 5.9 7.4 5.5 4 5.9v12.4c3.4-.4 6.2.1 8 '
    + '1.5 1.8-1.4 4.6-1.9 8-1.5V5.9c-3.4-.4-6.2 0-8 1.4Z"/>'
    + '<path d="M12 7.3v12.5"/><path d="M15.2 5.6v5l1.6-1.3 1.6 1.3v-5"/>')
};

/* ------------------------------------------------------------ utilidades */
function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

/** Quita el acento agudo y deja intactas diéresis y ligaduras. */
function sinAcento(t) {
  return t.normalize('NFD').replace(/́/g, '').normalize('NFC');
}

/** Clave de búsqueda: sin ningún diacrítico, con æ/œ desatadas. */
function plano(t) {
  return t.normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/æ/g, 'ae').replace(/Æ/g, 'AE')
    .replace(/œ/g, 'oe').replace(/Œ/g, 'OE').toLowerCase();
}

/** Como plano(), pero guardando de qué letra del original sale cada letra.
 *  Hace falta para resaltar: «quaesumus» tiene una letra más que «quǽsumus»,
 *  así que la posición en el texto llano no sirve en el texto acentuado. */
function planoConMapa(t) {
  let p = '';
  const pos = [];
  for (let i = 0; i < t.length; i++) {
    const c = plano(t[i]);
    for (let k = 0; k < c.length; k++) pos.push(i);
    p += c;
  }
  pos.push(t.length);
  return [p, pos];
}

function tx(t) { return E.cfg.acentos ? t : sinAcento(t); }

/** La lengua en que se está leyendo, para nombrarla donde hace falta. */
function lengua() {
  return E.cfg.fuente === 'es' ? 'el castellano' : 'el latín';
}

/** El nombre de la versión que se está leyendo, para decirlo en un aviso. */
function nombreFuente() {
  return { clementina: 'la Vulgata Clementina', nova: 'la Nova Vulgata',
    lect1977: 'el Misal con lecturas de 1977',
    es: 'el castellano', bi: 'el bilingüe' }[E.cfg.fuente] || E.cfg.fuente;
}

function hoyISO() {
  const d = new Date();
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()]
    .map((n, i) => i ? String(n).padStart(2, '0') : n).join('-');
}

function suma(iso, n) {
  const d = new Date(iso + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()]
    .map((v, i) => i ? String(v).padStart(2, '0') : v).join('-');
}

function fechaLarga(iso, semana) {
  const d = new Date(iso + 'T12:00:00');
  const s = d.toLocaleDateString('es', {
    weekday: semana || 'long', day: 'numeric', month: 'long', year: 'numeric'
  });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** La fecha abreviada —«jue, 1 oct»— para la cabecera resumida, que la
 *  lleva en un solo renglón con la hora y la celebración. */
function fechaCorta(iso) {
  const d = new Date(iso + 'T12:00:00');
  const o = { weekday: 'short', day: 'numeric', month: 'short' };
  if (iso.slice(0, 4) !== hoyISO().slice(0, 4)) o.year = 'numeric';
  return d.toLocaleDateString('es', o).replace(/\.(?=,|$| )/g, '');
}

/** La fecha de la cabecera, entera: el botón «Hoy» ya no le quita sitio
 *  —flota sobre el texto—, así que no hay que abreviarla nunca. */
function rotuloFecha(iso) { return fechaLarga(iso); }

/** El rótulo de la fecha, con su forma corta a cuestas (la usa la cabecera
 *  resumida, que la saca con `content: attr(data-corta)`). */
function ponFecha(iso) {
  const r = $('#rotulo-fecha');
  r.textContent = rotuloFecha(iso);
  r.dataset.corta = fechaCorta(iso);
  $('#selector-fecha').value = iso;
}

/* --------------------------------------------- volver donde se estaba
 * Quien sale de Laudes al calendario y vuelve, vuelve al mismo renglón. Se
 * recuerda una posición por vista, con la clave de lo que se leía en ella:
 * otro día, otra hora u otra celebración la cambian, y entonces se empieza
 * arriba. Vive en memoria, así que cerrar la app la olvida. */
function claveVista() {
  if (E.vista === 'horas') {
    return [E.fecha, E.hora, E.oficio ? E.oficio.op.id : ''].join('|');
  }
  return location.hash;
}

/** Antes de cambiar de vista: lo que se deja, dónde se deja. */
function guardaPosicion() {
  if (E.vista && E.claveVista) {
    E.pos[E.vista] = { k: E.claveVista, y: window.scrollY };
  }
  E.donde = dondeIba();
  guardaSitioHora();
}

/* Cada hora guarda el suyo: volver a Laudes es volver donde se dejó
 * Laudes, no a lo que en Vísperas quedaba a la misma altura. Se olvida al
 * cambiar de día —cada día es otro oficio— y al cabo de un minuto sin
 * volver a ella, que entonces ya no se está siguiendo el mismo rezo. */
const OLVIDO = 60000;

function guardaSitioHora() {
  if (E.vista !== 'horas' || !E.fecha || !E.hora) return;
  E.sitios[E.fecha + '|' + E.hora] = { y: window.scrollY, t: Date.now() };
}

function vuelveAlSitioHora(iso, hora) {
  const s = E.sitios[iso + '|' + hora];
  if (!s || Date.now() - s.t > OLVIDO) return false;
  window.scrollTo(0, s.y);
  return true;
}

/* Pasar de Laudes a Vísperas, o del oficio del santo al de la feria, no es
 * empezar de nuevo: es seguir rezando. Así que no se vuelve al principio,
 * se vuelve al mismo sitio —a la misma sección y a la misma altura dentro
 * de ella—, que es donde estaba el ojo. */
function dondeIba() {
  if (E.vista !== 'horas') return null;
  const corte = $('#cabecera').getBoundingClientRect().bottom;
  let cual = null;
  document.querySelectorAll('#vista .hora-sec').forEach((x) => {
    if (x.getBoundingClientRect().top <= corte + 4) cual = x;
  });
  if (!cual) return null;
  return { fecha: E.fecha, hora: E.hora, cl: cual.dataset.cl,
    dentro: corte - cual.getBoundingClientRect().top };
}

function vuelveADonde(d) {
  if (!d || d.fecha !== E.fecha || d.hora !== E.hora) return false;
  const s = document.querySelector('#vista .hora-sec[data-cl="' + d.cl + '"]');
  if (!s) return false;
  const corte = $('#cabecera').getBoundingClientRect().bottom;
  window.scrollTo(0, Math.max(0, window.scrollY
    + s.getBoundingClientRect().top - corte + d.dentro));
  return true;
}

/** La vista nueva entra subiendo un pelo. Se reinicia el animación a mano
 *  —quitar la clase, forzar el reflujo, volver a ponerla— porque el elemento
 *  es siempre el mismo y el navegador, si no, no vuelve a arrancarla. */
function entraVista() {
  const dir = E.entraDesde;
  E.entraDesde = null;
  vista.classList.remove('entra', 'entra-izq', 'entra-der');
  void vista.offsetWidth;
  vista.classList.add(dir ? 'entra-' + dir : 'entra');
}

/** Después de pintar una vista: si es la misma que se dejó, al mismo sitio;
 *  si no, arriba (o donde diga `siNo`, que devuelve false si no hizo nada). */
function colocaPosicion(siNo) {
  entraVista();
  E.claveVista = claveVista();
  const p = E.pos[E.vista];
  if (p && p.k === E.claveVista) {
    window.scrollTo(0, p.y);
    return;
  }
  if (!siNo || siNo() === false) window.scrollTo(0, 0);
}

/* -------------------------------------------------------------- ajustes */
function cargaCfg() {
  try {
    Object.assign(E.cfg, JSON.parse(localStorage.getItem('cfg') || '{}'));
  } catch (_) { /* almacenamiento bloqueado: se usan los valores de fábrica */ }
  // El Corpus era en domingo por omisión, y en México es el jueves. Los
  // ajustes se guardan todos a la vez en cuanto se toca uno, así que el
  // «domingo» guardado no dice que alguien lo eligiera: se pasa al jueves una
  // vez, y quien lo quiera en domingo lo vuelve a poner.
  if (!E.cfg.corpusMx) {
    E.cfg.corpus = 'jueves';
    E.cfg.corpusMx = 1;
  }
  // de las siete letras de antes quedan cuatro: la que se fue, a la que
  // más se le parece de las que quedan
  E.cfg.letra = { antigua: 'garamond', gruesa: 'serif', periodico: 'times',
    humanista: 'sans', ancha: 'sans' }[E.cfg.letra] || E.cfg.letra;
  // la voz de un servicio en línea ya no está: la clave que se escribió y
  // el audio que se trajo no se quedan guardados (y la voz pasa a Piper
  // con los valores de fábrica, aquí debajo)
  if (E.cfg.vozLinea) {
    delete E.cfg.vozLinea;
    guardaCfg();
    try { caches.delete('voz-en-linea').catch(() => {}); } catch (_) {}
  }
  // la vista del devocionario se elegía en una tira de pruebas que la
  // guardaba aparte: la que se dejó puesta allí pasa a los ajustes
  try {
    const p = localStorage.getItem('devoPrueba');
    if (p) {
      E.cfg.devoVista = { actual: 'clasica', a: 'sereno', b: 'mosaico',
        c: 'arbol', d: 'hoy' }[p] || E.cfg.devoVista;
      guardaCfg();
      localStorage.removeItem('devoPrueba');
    }
  } catch (_) {}
  // Los valores de fábrica cambiaron el 2026-10-31, y por lo mismo que el
  // Corpus lo guardado no dice que alguien lo eligiera: los que entonces se
  // fijaron se ponen una vez, y lo que se cambie después se queda. Los que
  // no se fijaron —el tamaño de la letra, las memorias, la voz del
  // teléfono— siguen como estuvieran.
  if (!E.cfg.fabrica) {
    ['fmtUno', 'interlinea', 'justifica', 'particion', 'cruces', 'medida',
      'letra', 'tema', 'color', 'vozMotor', 'vozVel', 'vozPausa', 'vozSigue',
      'fuente', 'acentos', 'numeros', 'misaVer', 'rezadas', 'devoVista',
      'epifania', 'ascension', 'corpus']
      .forEach((k) => { E.cfg[k] = POR_OMISION[k]; });
  } else if (E.cfg.fabrica < 2 && E.cfg.interlinea === 120) {
    // y el renglón de fábrica pasó al día siguiente de 1,20 a 1,35: quien
    // se quedó en el de entonces, al de ahora
    E.cfg.interlinea = POR_OMISION.interlinea;
  }
  E.cfg.fabrica = 2;
  // quien eligió en la paleta uno de los rojos rosados de antes, a su pareja
  // de ahora, que si no se le quedaría como «a tu gusto» y rosado
  for (const c of ['rojo', 'neutro']) {
    const t = (E.cfg.tonos || {})[c];
    if (t && ROJOS_DE_ANTES[t.oscuro]) t.oscuro = ROJOS_DE_ANTES[t.oscuro];
  }
  numeraInterlineado();
}
function guardaCfg() {
  try { localStorage.setItem('cfg', JSON.stringify(E.cfg)); } catch (_) {}
}

/* El interlineado fueron cuatro nombres y ahora es un numero. Lo que quedo
 * guardado con un nombre se convierte al abrir, y con los numeros que la
 * hoja de estilo le daba entonces: quien tenia «holgado» sigue viendo
 * exactamente el renglon que tenia, y a partir de ahi lo mueve. Vale igual
 * para el general y para lo que diga cada seccion por su cuenta. */
const RENGLON_NOMBRE = { compacto: 142, normal: 162, holgado: 188,
  suelto: 215 };
const RENGLON_MIN = 120, RENGLON_MAX = 260, RENGLON_PASO = 5;

function numeraInterlineado() {
  const n = (v) => (typeof v === 'number' ? v : RENGLON_NOMBRE[v]);
  E.cfg.interlinea = n(E.cfg.interlinea) || POR_OMISION.interlinea;
  const fmt = {};
  for (const g of Object.keys(E.cfg.fmt || {})) {
    const f = Object.assign({}, E.cfg.fmt[g]);
    if ('interlinea' in f) {
      const v = n(f.interlinea);
      if (v) f.interlinea = v; else delete f.interlinea;
    }
    fmt[g] = f;
  }
  E.cfg.fmt = fmt;
}
function aplicaCfg() {
  const b = document.body.dataset;
  b.tema = E.cfg.tema;
  b.letra = E.cfg.letra;
  b.medida = E.cfg.medida;
  b.justifica = E.cfg.justifica;
  b.particion = E.cfg.particion;
  b.cruces = E.cfg.cruces;
  // el interlineado es un numero y no uno de cuatro nombres, asi que no
  // cuelga de un atributo del <body> sino de la variable misma
  const est = document.documentElement.style;
  const [r, rv] = renglones(E.cfg.interlinea);
  est.setProperty('--interlinea', r);
  est.setProperty('--interlinea-verso', rv);
  est.setProperty('--cuerpo', (E.cfg.tam / 100 * 1.0625).toFixed(3) + 'rem');
  aplicaFormatoSecs();
  aplicaTonos();
  ponColor(null);
  velaPantalla();
  barrasDelSistema();
}

/* -------------------------------------------- el color, y el de cada día
 *
 * El color litúrgico tiñe la cabecera, las rúbricas y los controles, y
 * cambia al pasar de un día a otro. Quien no lo quiera cambiando puede
 * fijar uno en Ajustes, y entonces manda ése en toda la app; el del día se
 * sigue guardando, porque es el que vuelve en cuanto se deja de fijar. El
 * calendario no entra en el trato: allí el color de cada día es lo que se
 * está leyendo, no un adorno.
 */
function ponColor(c) {
  if (c) E.colorDia = c;
  document.body.dataset.color = E.cfg.color === 'dia'
    ? (E.colorDia || 'neutro') : E.cfg.color;
}

/* Cada color, en varios tonos: el verde puede ser de bosque o de oliva, y
 * el de quien reza es el que él elija. Uno para el papel claro y otro para
 * el oscuro, porque un verde de tinta sobre negro no se lee: todos los de
 * cada columna pasan de 5:1 sobre su papel (el claro medido contra la
 * sepia, que es el más oscuro de los claros). El primero de cada lista es
 * el de siempre, y elegirlo es dejar de elegir.
 *
 * Los rojos y los granates del oscuro llegan a 5:1 con saturación y no con
 * luz: un rojo aclarado hasta leerse sobre negro, con la mitad de color, ya
 * no es rojo sino rosa (así eran hasta el 2026-11-01; ver ROJOS_DE_ANTES).
 *
 * Lo elegido va al <html> como variable (`--tono-verde-claro`…), y la hoja
 * de estilo la toma donde antes ponía el color fijo: vale en la cabecera,
 * en las rúbricas, en los controles y en el calendario, que es el mismo
 * color el día que toque. Nombre, tono claro, tono oscuro. */
const TONOS = {
  verde: [
    ['Bosque', '#23492f', '#5aa876'],
    ['Esmeralda', '#1a7048', '#5abe90'],
    ['Oliva', '#4c5e21', '#9cb366'],
    ['Pino', '#19574d', '#55b4a4'],
    ['Musgo', '#456336', '#8caa7d'],
    ['Botella', '#144323', '#79c392'],
    ['Jade', '#296d57', '#79b9a4']
  ],
  rojo: [
    ['Carmesí', '#7a1414', '#e45757'],
    ['Escarlata', '#af211d', '#ef4d3f'],
    ['Rubí', '#8d1b38', '#e05a67'],
    ['Bermellón', '#a13217', '#e95537'],
    ['Vino', '#5f1c27', '#cd686e'],
    ['Ladrillo', '#7e352a', '#cf6a58'],
    ['Cereza', '#8a0f19', '#ec5057']
  ],
  morado: [
    ['Obispo', '#4c2a63', '#b99bd6'],
    ['Violeta', '#693597', '#bea6d3'],
    ['Ciruela', '#6a2f6a', '#cba5cb'],
    ['Amatista', '#873fa6', '#ceb5d9'],
    ['Berenjena', '#411f47', '#bd97c4'],
    ['Uva', '#493172', '#bdb1d3'],
    ['Malva', '#85477a', '#cbafc6']
  ],
  blanco: [
    ['Oro viejo', '#7a5c17', '#d9b65e'],
    ['Ocre', '#865a18', '#c89e5f'],
    ['Bronce', '#774a22', '#c09672'],
    ['Ámbar', '#7f5c0a', '#d1a848'],
    ['Miel', '#725d1d', '#c7b275'],
    ['Mostaza', '#716114', '#c1ad49'],
    ['Latón', '#645c26', '#b9b179']
  ],
  azul: [
    ['Mariano', '#1f4e79', '#93bcdf'],
    ['Cobalto', '#2154ab', '#96afda'],
    ['Marino', '#162d5a', '#92a8d3'],
    ['Añil', '#313881', '#afb2d5'],
    ['Celeste', '#18658b', '#7eb6d3'],
    ['Pizarra', '#3f5469', '#9fadbc'],
    ['Turquesa', '#0d6573', '#4cbbcd']
  ],
  neutro: [
    ['Granate', '#6b1220', '#d86263'],
    ['Burdeos', '#631d34', '#cd6877'],
    ['Caoba', '#673422', '#c76f57'],
    ['Tierra', '#60462e', '#bea793'],
    ['Tinta', '#30251d', '#c0b0a5'],
    ['Pizarra', '#3d4452', '#b0b5bf'],
    ['Ciprés', '#2a4638', '#8daf9e']
  ]
};
const MODOS_TONO = ['claro', 'oscuro'];
// los tonos del oscuro de antes, rosados, con el que les tocó (cargaCfg)
const ROJOS_DE_ANTES = {
  '#d07676': '#e45757', '#d98f8c': '#ef4d3f', '#d78ea0': '#e05a67',
  '#d89483': '#e95537', '#d6a3ac': '#cd686e', '#ca9891': '#cf6a58',
  '#e09096': '#ec5057', '#d9a0a0': '#d86263', '#d6a3b4': '#cd6877',
  '#ca9f91': '#c76f57'
};

function aplicaTonos() {
  const est = document.documentElement.style;
  const t = E.cfg.tonos || {};
  for (const c of Object.keys(TONOS)) {
    for (const m of MODOS_TONO) {
      const v = (t[c] || {})[m];
      if (v) est.setProperty('--tono-' + c + '-' + m, v);
      else est.removeProperty('--tono-' + c + '-' + m);
    }
  }
}

/* El de fábrica de cada color en cada papel es el primero de su lista, con
 * una salvedad: el neutro —el de Ajustes y el devocionario— va en caoba con
 * papel oscuro, que así lo quiso el usuario el 2026-11-06; con papel claro
 * sigue en granate. Las hojas de estilo llevan el mismo de respaldo
 * (`--lit-neutro` y `--rubrica` del oscuro). */
const TONO_DE_FABRICA = { neutro: { oscuro: 'Caoba' } };

function tonoDeFabrica(c, m) {
  const n = (TONO_DE_FABRICA[c] || {})[m];
  return (n && TONOS[c].find((x) => x[0] === n)) || TONOS[c][0];
}

/** El tono puesto de un color en un papel: [nombre, claro, oscuro]. Si no
 *  es ninguno de la lista, es uno de la barra. */
function tonoPuesto(c, m) {
  const v = ((E.cfg.tonos || {})[c] || {})[m];
  const i = MODOS_TONO.indexOf(m) + 1;
  if (!v) return tonoDeFabrica(c, m);
  return TONOS[c].find((x) => x[i] === v) || [A_TU_GUSTO, v, v];
}

/* Y, al final de cada paleta, una barra con todos los tonos del color, de
 * un extremo a otro: a la izquierda el color en su punto más vivo —un
 * amarillo de yema, un rojo de amapola, un verde de hoja nueva— y a la
 * derecha casi negro, y en medio todo lo que va de uno a otro. Se escoge
 * el que se quiera deslizando la flecha.
 *
 * Aquí la app no protege la lectura, como hacen los puntos: un amarillo
 * vivo sobre papel claro no se lee, ni un verde casi negro sobre el oscuro,
 * y la barra los deja elegir igual. Lo que hace es avisar, bajo la barra,
 * cuando el tono elegido no llega a 4,5:1 sobre ese papel.
 *
 * Cada color, sus dos extremos en matiz, saturación y luz; entre ellos se
 * va en línea recta, y el matiz gira un poco: el dorado vivo es amarillo y
 * el oscuro, pardo. */
const A_TU_GUSTO = 'A tu gusto';
const BARRA = {
  verde: [[115, 1, 0.45], [150, 0.6, 0.07]],
  rojo: [[360, 1, 0.5], [350, 0.75, 0.08]],
  morado: [[285, 1, 0.58], [270, 0.6, 0.08]],
  blanco: [[52, 1, 0.5], [32, 0.8, 0.08]],
  azul: [[200, 1, 0.5], [228, 0.7, 0.08]],
  neutro: [[345, 1, 0.47], [345, 0.6, 0.06]]
};
const BARRA_PASOS = 1000;
// el papel de cada fila, para el aviso
const PAPEL_TONO = { claro: '#fbf8f1', oscuro: '#13110e' };

function hslHex(h, s, l) {
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const k = (n + h / 30) % 12;
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return '#' + [0, 8, 4].map((n) =>
    Math.round(f(n) * 255).toString(16).padStart(2, '0')).join('');
}

function luzDe(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

function contraste(a, b) {
  const [x, y] = [luzDe(a), luzDe(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** El tono de la barra en una posición (0 a BARRA_PASOS). */
function tonoDeBarra(c, pos) {
  const [x, y] = BARRA[c];
  const t = pos / BARRA_PASOS;
  const v = (i) => x[i] + (y[i] - x[i]) * t;
  return hslHex(v(0) % 360, v(1), v(2));
}

/** Y al revés: dónde cae un tono en la barra. Se busca el punto que más
 *  se le parece; uno de los puntos de la paleta cae donde cae su pariente. */
function posDeTono(c, hex) {
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const a = rgb(hex);
  let mejor = 0, dist = Infinity;
  for (let pos = 0; pos <= BARRA_PASOS; pos += 5) {
    const d = rgb(tonoDeBarra(c, pos)).reduce((n, v, i) => n + (v - a[i]) ** 2, 0);
    if (d < dist) { dist = d; mejor = pos; }
  }
  return mejor;
}

/** Si el tono no se lee bien sobre su papel, lo que se dice debajo. */
function avisoTono(hex, m) {
  return contraste(hex, PAPEL_TONO[m]) < 4.5
    ? 'Se lee poco sobre este papel' : '';
}

/** La barra pintada: trece paradas, cada una el tono de su punto. */
function gradienteBarra(c) {
  const paradas = [];
  for (let i = 0; i <= 12; i++) {
    paradas.push(tonoDeBarra(c, BARRA_PASOS * i / 12) + ' '
      + (i * 100 / 12).toFixed(1) + '%');
  }
  return 'linear-gradient(90deg, ' + paradas.join(', ') + ')';
}

/* --------------------------------------------- el formato, sección a sección
 *
 * La alineación, el interlineado y la partición de palabras se pueden decir
 * una vez para todo —que es lo que la app traía— o sección por sección: un
 * salmo y una lectura no se leen igual, y quien justifica la lectura no
 * tiene por qué justificar el salmo.
 *
 * Las secciones se agrupan por lo que son y no por el libro en que salen:
 * la primera lectura de la misa y la lectura breve de Vísperas son la misma
 * clase de texto, y quien las quiere a la izquierda las quiere las dos. Lo
 * que no cae en ningún grupo —la reseña del día, la invocación, la
 * conclusión, el examen de conciencia— sigue el formato general, y eso es
 * deliberado: son renglones sueltos, no secciones que se lean seguidas.
 *
 * Cada grupo es una clase en su `<section>` (`fmt-salmos`, `fmt-lecturas`…)
 * y lo que se haya dicho de él vive en una hoja de estilo que se rehace al
 * cambiarlo: un grupo que no dice nada no sale de ella, y entonces hereda
 * del <body> lo que diga el general.
 *
 * El cuarto campo es la forma de su muestra en Ajustes, que no es un dibujo
 * sino el mismo texto con las mismas clases.
 */
const GRUPO_FMT = [
  ['lecturas', 'Lecturas',
    'Las de la misa —la primera, la segunda y el Evangelio— y las del '
    + 'Oficio: la bíblica, la patrística y la lectura breve de las demás '
    + 'horas.', 'prosa'],
  ['salmos', 'Salmos y cánticos',
    'El salmo responsorial de la misa y la aclamación antes del Evangelio; '
    + 'la salmodia de cada hora, el invitatorio y el cántico evangélico.',
    'verso'],
  ['himnos', 'Himnos',
    'El de cada hora, los que se pueden escoger y el Te Deum del Oficio de '
    + 'lectura.', 'verso'],
  ['antifonas', 'Antífonas',
    'Las de entrada y de comunión de la misa, y la antífona final de la '
    + 'Virgen en Completas.', 'ant'],
  ['oraciones', 'Oraciones',
    'La colecta, la oración sobre las ofrendas, la de después de la '
    + 'comunión, la oración sobre el pueblo y la oración de cada hora.',
    'prosa'],
  ['preces', 'Preces y responsorios',
    'La oración de los fieles de la misa, las preces de Laudes y Vísperas y '
    + 'los responsorios del Oficio y de las horas menores.', 'preces'],
  ['ordinario', 'El Ordinario de la misa',
    'Las 146 rúbricas del Ordo intercaladas donde van, con el prefacio y la '
    + 'plegaria eucarística.', 'ordo']
];

/* De qué grupo es cada sección. Las claves son las de la hora
 * (`horas.json`, el orden de cada hora) y las de la misa (`ROTULO_SEC`). */
const FMT_DE_SEC = {
  lectura1: 'lecturas', lectura2: 'lecturas', lectura12: 'lecturas',
  lectura_breve: 'lecturas', conm_lectura: 'lecturas',
  salmodia: 'salmos', salmodia2: 'salmos', cantico_evangelico: 'salmos',
  invitatorio: 'salmos',
  himno: 'himnos', himno2: 'himnos',
  antifona_final: 'antifonas', entrada: 'antifonas', comunion: 'antifonas',
  oracion: 'oraciones', oracion2: 'oraciones', oracion3: 'oraciones',
  colecta: 'oraciones', ofrendas: 'oraciones', poscomunion: 'oraciones',
  pueblo: 'oraciones',
  preces: 'preces', responsorio: 'preces', responsorio2: 'preces',
  responsorio_breve: 'preces', conm_resp: 'preces', fieles: 'preces',
  // el prefacio es del día, pero se lee como el Ordinario en que va metido
  prefacio: 'ordinario'
};

/* Las lecturas de la misa no son una sección fija sino las que traiga el
 * día, así que su grupo sale de su clase (`claseLectura`). */
const FMT_DE_LECTURA = {
  'lect:lectura': 'lecturas', 'lect:evangelio': 'lecturas',
  'lect:salmo': 'salmos', 'lect:aleluya': 'salmos'
};

/* La tabla manda sobre el Ordinario, y no al revés: la oración de los fieles
 * va en el Ordo —el Misal pone ahí su rúbrica y no las intenciones—, pero
 * quien ajusta las preces espera que ésa vaya con ellas. */
function grupoFmt(s) {
  if (s.k) return FMT_DE_LECTURA[s.k] || 'lecturas';
  // el comienzo de la hora es de los salmos cuando se dice el invitatorio,
  // y de ningún grupo cuando es la invocación: dos renglones y la doxología
  if (s.formas) return s.modo === 'invitatorio' ? 'salmos' : '';
  return FMT_DE_SEC[s.cl] || (s.ordo ? 'ordinario' : '');
}

/** La clase que lleva la sección, o nada si no es de ningún grupo. */
function claseFmt(g) { return g ? ' fmt-' + g : ''; }

/* El interlineado, en los dos números que la hoja necesita: el de la prosa
 * y el de los versos, que van más apretados —un renglón de salmo es corto y
 * el aire lo pone el renglón siguiente, no el espacio entre líneas—.
 *
 * El segundo sale del primero y no de una tabla, porque el primero ya no es
 * uno de cuatro escalones sino cualquier número: lo que se guarda es la
 * proporción que tenían esos cuatro (1,62 de prosa iban con 1,50 de verso),
 * de modo que quien no toque nada siga viendo lo mismo y quien lo mueva se
 * lleve los dos renglones a la vez. */
function renglones(n) {
  const p = n / 100;
  return [p.toFixed(2), (1 + (p - 1) * 0.806).toFixed(2)];
}

/** El interlineado en cifras de leer: «1,62», y entre paréntesis cuando es
 *  prestado del general y no de la sección. */
function cifraRenglon(v, heredada) {
  const t = (v / 100).toFixed(2).replace('.', ',');
  return heredada ? '(' + t + ')' : t;
}

/** Lo que se haya dicho de cada grupo, en una hoja de estilo que se rehace
 *  entera al cambiarlo. Con un solo formato para todas no se escribe nada:
 *  manda el <body> y no hay nada que pisar. */
function aplicaFormatoSecs() {
  let css = '';
  if (E.cfg.fmtUno !== 'si') {
    for (const g of GRUPO_FMT) {
      const f = (E.cfg.fmt || {})[g[0]] || {};
      const d = [];
      if (f.interlinea) {
        const r = renglones(f.interlinea);
        d.push('--interlinea:' + r[0], '--interlinea-verso:' + r[1]);
      }
      if (f.justifica) {
        d.push('--alinea:' + (f.justifica === 'no' ? 'left' : 'justify'));
      }
      if (f.particion) {
        d.push('--parte:' + (f.particion === 'no' ? 'manual' : 'auto'));
      }
      if (d.length) css += '.fmt-' + g[0] + '{' + d.join(';') + '}\n';
    }
  }
  let h = document.getElementById('fmt-secs');
  if (!h) {
    h = document.createElement('style');
    h.id = 'fmt-secs';
    document.head.appendChild(h);
  }
  h.textContent = css;
}

/* La pantalla, despierta mientras se reza: un oficio son diez o quince
 * minutos de lectura sin tocar nada, y el teléfono se apaga a la mitad. El
 * permiso lo da el sistema y se pierde al pasar la app a segundo plano, así
 * que se vuelve a pedir al volver. Donde no exista, el ajuste no se ofrece. */
let _vela = null;
async function velaPantalla() {
  // en el APK no hay wakeLock: se le dice a la ventana (PantallaPlugin.java),
  // que lo mantiene mientras la app esté delante
  if (conPlugin('Pantalla')) {
    NATIVO.llama('Pantalla', 'despierta', { si: !!E.cfg.despierto })
      .catch(() => {});
    return;
  }
  if (!('wakeLock' in navigator)) return;
  if (E.cfg.despierto && !_vela && !document.hidden) {
    try {
      _vela = await navigator.wakeLock.request('screen');
      _vela.addEventListener('release', () => { _vela = null; });
    } catch (_) { _vela = null; }
  } else if (!E.cfg.despierto && _vela) {
    try { await _vela.release(); } catch (_) { /* ya estaba suelto */ }
    _vela = null;
  }
}

/* --------------------------------------------------------------- datos */
async function json(nombre) {
  const r = await fetch(RUTA_DATOS + nombre, { cache: 'no-cache' });
  if (!r.ok) throw new Error(nombre + ': ' + r.status);
  return r.json();
}

/* El bilingüe son dos leccionarios a la vez: el latino que se estuviera
 * leyendo —el que se elija en Ajustes queda recordado, así que quien prefiere
 * la Nova la sigue teniendo— y el castellano. Los dos traen los mismos
 * bloques en el mismo orden para las mismas claves (comprobado: 1 035 claves
 * y ni una desigual), así que la pareja de cada lectura es la que ocupa su
 * mismo sitio. `E.lecturas` sigue siendo el latino, que es sobre el que se
 * busca. */
async function cargaLecturas(fuente) {
  const la = fuente === 'bi' ? (E.cfg.latinBi || 'clementina') : fuente;
  if (!E.lecturas || E.lecturas.fuente !== la) {
    E.lecturas = await json('lecturas_' + la + '.json');
    E.busqueda = null;
  }
  if (fuente === 'bi' && !E.lecturasEs) {
    E.lecturasEs = await json('lecturas_es.json');
  }
}

function indexaIndice() {
  for (const sec of E.indice.secciones) {
    for (const g of sec.g) {
      for (const d of g.d) {
        d._sec = sec.t; d._grp = g.t;
        E.diaDe.set(d.s, d);
        // el santoral trae su propio color (rojo los mártires, los apóstoles
        // y la Santa Cruz); el tiempo, el de su sección
        E.colorDe.set(d.s, d.c || sec.c);
        for (const b of d.b) if (!E.diaDeClave.has(b.k)) E.diaDeClave.set(b.k, d);
      }
    }
  }
}

/* ------------------------------------------------- el calendario del año */
/** Celebraciones de una fecha, con los parches regionales ya aplicados.
 *  {c: [[slug, bloque, meta], …], o: [{t, g}, …]}  — 'o', lo que se omite. */
function entradasDe(iso) {
  let e = E.cal.fechas[iso];
  for (const p of Object.values(E.cal.parches)) {
    if (E.cfg[p.opcion] === p.valor && Object.prototype.hasOwnProperty
      .call(p.fechas, iso)) e = p.fechas[iso];
  }
  return (e && e.c && e.c.length) ? e : null;
}

let _anios = null;
function anioDe(iso) {
  if (!_anios) {
    _anios = Object.entries(E.cal.anios)
      .map(([a, m]) => Object.assign({ anio: +a }, m))
      .sort((x, y) => x.inicio < y.inicio ? -1 : 1);
  }
  let hallado = null;
  for (const a of _anios) { if (a.inicio <= iso) hallado = a; else break; }
  return hallado;
}

/* ------------------------------------------------- maquetar un formulario */
/* Los tramos son los trozos que el leccionario escoge de un capítulo: `Mt
 * 5,1-12a.17-19` son dos. En el salmo cada tramo es una estrofa, va en su
 * párrafo y entre medias se canta la respuesta, que es `sep`. En la lectura
 * no: el texto va **de corrido**, en un solo párrafo. Lo que se salta ya lo
 * dice la cita de arriba, y lo dicen los números de versículo cuando están
 * puestos; un aviso de omisión entre párrafos partía en pedazos lo que en la
 * misa se lee de una sola vez. */
function versos(tramos, sep, castellano, incipit) {
  const t = (s) => esc(castellano ? s : tx(s));
  // los apéndices traen algún texto sin número de versículo (las antífonas
  // «O», las aclamaciones) y alguno en castellano (las respuestas
  // salmódicas, que el leccionario da sin cita y no hay de dónde traducir)
  const num = (n) => ((E.cfg.numeros && n) ? '<sup>' + esc(n) + '</sup>' : '');
  /* El salmo del Misal de 1977 viene partido en renglones, y los cortes van
   * dentro del texto de cada versículo. Donde los hay, la estrofa se compone
   * en renglones y no de corrido: cada uno en su `span` de bloque, con
   * sangría francesa, como la salmodia del Oficio y como el Ordo, para que
   * la continuación de un renglón largo no se confunda con el siguiente. Un
   * versículo de un solo renglón dentro de una estrofa en verso es un
   * renglón más, y no un párrafo aparte. */
  const trozos = tramos.map((tr) => {
    const verso = tr.some((v) => v[1].indexOf('\n') >= 0);
    return { verso: verso, h: tr.map(([n, s]) => (verso
      ? s.split('\n').map((x, i) => '<span class="ln">' + (i ? '' : num(n))
        + t(x) + '</span>').join('')
      : num(n) + t(s))).join(verso ? '' : ' ') };
  });
  // El íncipit litúrgico va pegado al primer versículo y en el mismo tipo,
  // que es como lo imprime el leccionario: no es una rúbrica sino texto que
  // se lee en voz alta, y lo que hace es que la perícopa se entienda suelta
  // («In illo témpore», «Fratres»).
  const abre = incipit ? incipit + ' ' : '';
  if (!sep) {
    return '<p class="texto' + (trozos.some((x) => x.verso) ? ' verso' : '')
      + '">' + abre + trozos.map((x) => x.h).join(' ') + '</p>';
  }
  return trozos.map((x, i) => '<p class="estrofa' + (x.verso ? ' verso' : '')
    + '">' + (i ? '' : abre) + x.h + '</p>').join(sep);
}

/** Una lectura, y en el bilingüe su pareja al lado. Los dos leccionarios
 *  dan los mismos bloques en el mismo orden, así que la pareja es la que
 *  ocupa su mismo sitio: no hay que casar nada. */
function pintaLectura(l, l2) {
  // el grupo del formato: un salmo y una lectura no se leen igual, y en
  // Ajustes se puede decir de cada uno
  const g = claseFmt(FMT_DE_LECTURA[claseLectura(l)] || 'lecturas');
  if (!l2) {
    return '<section class="lect' + g + '">' + cuerpoLectura(l) + '</section>';
  }
  return '<section class="lect' + g + '"><div class="bi">'
    + '<div class="bi-la" lang="la">' + cuerpoLectura(l) + '</div>'
    + '<div class="bi-es">' + cuerpoLectura(l2) + '</div></div></section>';
}

function cuerpoLectura(l) {
  const h = [];
  // La acentuación litúrgica es del latín: es un agudo que se le pone a la
  // vocal tónica para recitar, y quitárselo al castellano sería estropearle
  // la ortografía. `l.es` lo dice pieza por pieza, no la fuente entera,
  // porque el leccionario latino trae alguna cosa en castellano.
  const t = (s) => esc(l.es ? s : tx(s));
  if (l.t) h.push('<h3 class="rubrica">' + t(l.t) + '</h3>');
  // La cita es la del leccionario. Cuando el misalito imprime el texto con
  // otros versículos del mismo capítulo —el leccionario de México escoge a
  // veces otras estrofas del mismo salmo— el texto que se lee abajo es el de
  // la cita castellana, no el de la latina, y eso se dice: `l.ces`.
  const cita = esc(l.c) + (l.ces
    ? '<span class="cita-es"> · en castellano, ' + esc(l.ces) + '</span>'
    : '');
  if (l.f) {
    h.push('<p class="formula">' + t(l.f)
      + '<span class="cita">' + cita + '</span></p>');
  } else if (l.c) {
    h.push('<p class="formula"><span class="cita">' + cita
      + '</span></p>');
  }
  // Lo que el misalito no imprimió en los nueve años: se dice y no se tapa,
  // y no se traduce del latín. El latín está a un cambio de ajuste.
  if (l.sin) {
    return h.join('') + '<p class="omision">No disponible en castellano. '
      + 'En latín, sí.</p>';
  }
  if (l.s) h.push('<p class="sumario">' + t(l.s) + '</p>');
  if (l.k === 'salmo' || l.k === 'aleluya') {
    if (l.r) h.push('<p class="antifona">℟. ' + t(l.r) + '</p>');
    else if (l.rr) h.push('<p class="antifona">℟. (' + esc(l.rr) + ')</p>');
  }
  if (l.k === 'salmo') {
    // la respuesta entera después de cada estrofa, no sólo su signo: es lo
    // que se canta, y así no hay que subir a buscarla al acabar cada una.
    // Donde el leccionario no la da con letra —239 salmos latinos traen
    // nada más la cita— se queda el signo solo, que es lo que hay.
    const resp = '<p class="resp">℟.' + (l.r ? ' ' + t(l.r) : '') + '</p>';
    h.push(versos(l.g, resp, l.es));
    h.push(resp);
  } else {
    h.push(versos(l.g, null, l.es, l.i ? t(l.i) : ''));
    // el cierre: el castellano lo trae por lectura, porque cambia («Palabra
    // de Dios» en la lectura y «Palabra del Señor» en el evangelio); el
    // latino es uno para todo el libro y vive en la cabecera del fichero
    const z = l.z || (l.k === 'lectura' && !l.es ? E.lecturas.cierre : '');
    if (z) h.push('<p class="cierre">' + t(z) + '</p>');
    if (l.rz) h.push('<p class="resp">' + t(l.rz) + '</p>');
    else if (l.r && l.k === 'aleluya') {
      h.push('<p class="resp">℟. ' + t(l.r) + '</p>');
    }
  }
  return h.join('');
}

/** Las celebraciones de una fecha, ya ordenadas por preferencia.
 *
 *  El orden viene hecho de casa: lo calcula src/18_santoral.py con la Tabla de
 *  los días litúrgicos, que es la que resuelve la concurrencia. Aquí sólo se
 *  aplica la única preferencia que es del lector y no del libro: si en las
 *  memorias quiere la lectura continua de la feria (que es lo que prescribe el
 *  Ordo lectionum Missae, n. 82, salvo lecturas propias) o la del santo.
 */
function celebracionesDe(val, iso) {
  const cs = [];
  val.c.forEach(([slug, bloque, m], i) => {
    const d = E.diaDe.get(slug);
    if (d) cs.push({ slug: slug, bloque: bloque, dia: d, m: m, orden: i });
  });
  if (cabeSantaMariaMisa(iso, cs)) {
    const d = E.diaDe.get(COMUN_SMV);
    if (d) {
      cs.push({ slug: COMUN_SMV, bloque: 0, dia: d, orden: 99,
        m: { t: SMV.t, g: 'Memoria libre', k: 's', smv: 1,
          n: 'los sábados del tiempo ordinario en que no hay memoria '
            + 'obligatoria puede celebrarse la memoria de Santa María '
            + 'Virgen, con las lecturas del Común de la Virgen' } });
    }
  }
  if (E.cfg.memorias === 'feria' && cs.length > 1
      && cs[0].m.k === 's' && cs[0].m.r >= 10) {
    const i = cs.findIndex((c) => c.m.f && !c.m.z);
    if (i > 0) cs.unshift(cs.splice(i, 1)[0]);
  }
  return cs;
}

/* El sábado de Santa María, también en la misa: el Misal la pone los
 * sábados del tiempo ordinario libres de memoria obligatoria, y sus
 * lecturas son las del Común de la Virgen, que es a donde lleva. */
const COMUN_SMV = 'lv_5224comsvi';

function cabeSantaMariaMisa(iso, cs) {
  if (!iso || !cs.length || new Date(iso + 'T12:00:00').getDay() !== 6) {
    return false;
  }
  if (cs[0].m.k !== 't' || cs[0].dia._sec !== 'TIEMPO ORDINARIO') return false;
  return !cs.some((c) => c.m.k === 's' && /^memoria$/i.test(c.m.g || ''));
}

/** Nombre corto para el chip: lo que va antes de la primera coma. */
/* El color de las fiestas de la Virgen. El libro dice blanco, pero la
 * costumbre —y en México la de Guadalupe sobre todas— lo quiere azul, y la
 * Santa Sede lo concede a España y a sus antiguos reinos. Se reconoce por
 * el nombre, con una lista cerrada: «santa María Magdalena» empieza igual
 * que «santa María Virgen» y no es de la Virgen. */
/* El título ha de **empezar** por el nombre de la celebración mariana, con
 * su artículo o sin él. Nombrar a la Virgen no es ser de la Virgen: «San
 * José, esposo de santa María Virgen» es de san José y va de blanco, y lo
 * mismo «Santos Joaquín y Ana, padres de la Santísima Virgen María» y los
 * Siervos de santa María. Son los cuatro títulos del índice que decían azul
 * sin serlo; los quince que sí lo son siguen diciéndolo. */
const DE_LA_VIRGEN = new RegExp('^(?:(?:el|la|los|las) )?(?:' + [
  'santisima virgen maria', 'nuestra senora', 'santa maria virgen',
  'santa maria madre', 'inmaculada concepcion', 'inmaculado corazon',
  'la asuncion de la', 'la natividad de la santisima',
  'la visitacion de la santisima', 'la presentacion de la santisima',
  'maria madre de la iglesia', 'la virgen maria', 'santa maria en sabado'
].join('|') + ')');

function esDeLaVirgen(titulo) {
  return DE_LA_VIRGEN.test(plano(titulo || ''));
}

function corto(t) {
  const s = t.split(/,| · /)[0];
  return s.length > 34 ? s.slice(0, 33) + '…' : s;
}

function pintaChipsCelebraciones(cels, slug) {
  const c = $('#celebraciones');
  if (cels.length < 2) { c.innerHTML = ''; return; }
  c.innerHTML = cels.map((o) =>
    '<button aria-pressed="' + (o.slug === slug) + '"'
    + (o.m.z ? ' class="apagado"' : '')
    + ' data-slug="' + esc(o.slug) + '" data-bloque="' + o.bloque + '">'
    + esc(corto(o.m.t))
    + (o.m.g ? '<small>' + esc(o.m.g) + '</small>' : '')
    + (o.m.z ? '<small>no se celebra</small>' : '')
    + '</button>').join('');
}

/* ------------------------------------------- las lecturas que hoy se leen
 *
 * **En una memoria no se leen las lecturas del santo: se lee la feria.** Lo
 * manda el Ordo lectionum Missae (n. 83) y lo repite la Instrucción general
 * del Misal (n. 357): «In memoriis Sanctorum, nisi habeantur propriae,
 * leguntur de more lectiones feriae assignatae». Lo que la página del santo
 * imprime son, en 149 de las 162 memorias, las sugerencias del Común a las
 * que ella misma remite —«Del Común de pastores»—, y el mismo n. 83 dice
 * qué son: «Agitur tamen de suggestionibus».
 *
 * Cuándo sí manda el santo lo dice la fuente **expresamente**, y el n. 83
 * promete que lo dirá: «Quoties de huiusmodi lectionibus agitur in memoria,
 * id in hoc Ordine expresse suo loco indicatur». Son diez celebraciones, y
 * son **las mismas diez** en el leccionario castellano («el evangelio de
 * esta memoria es propio») y en el Ordo latino de 1981 («Evangelium huius
 * memoriae est proprium»). Dos libros que dicen lo mismo es lo que
 * convierte esto en dato; viene resuelto en el índice (`ld` y `lp`).
 *
 * Y una cosa que no está en los libros y sí en las fuentes diarias, medida
 * sobre los cien misalitos y los once años del sitio: **la pieza que
 * acompaña se va con la que manda.** El salmo va con la primera lectura y
 * la aclamación con el Evangelio, porque así los compone el leccionario. El
 * 29 de julio de 2023, Santa Marta, el misalito imprimió la primera lectura
 * y el salmo de la feria y la aclamación y el evangelio de la santa.
 *
 * Las cifras, de 3 942 días cotejados contra lo que la fuente imprimió:
 *
 *   memorias que remiten al Común   feria 306/352 · 297/350 · 283/346 · 326/362
 *   memorias con lecturas apropiadas feria  70/70 ·  68/70 ·  62/66 ·  58/73
 *   las diez, en la ranura declarada santo, y la acompañante con ella
 */
const ACOMPANA = { l1: 'lect:salmo', ev: 'lect:aleluya' };
const RANURA_CLASE = { l1: 'lect:lectura', l2: 'lect:lectura',
  ev: 'lect:evangelio' };

/** El bloque que el calendario eligió para una celebración de la fecha. */
function bloqueDe(cel) {
  const d = cel && cel.dia;
  if (!d || !d.b || !d.b.length) return null;
  const i = (cel.bloque >= 0 && cel.bloque < d.b.length) ? cel.bloque : 0;
  return d.b[i];
}

/** Los pares [clave, índice] de un bloque entero, en su orden. */
function paresDe(k) {
  return ((E.lecturas.bloques || {})[k] || []).map((_, i) => [k, i]);
}

/** Las lecturas de un par, en la fuente que esté puesta. */
function lecturaDePar(p) {
  return ((E.lecturas.bloques || {})[p[0]] || [])[p[1]] || null;
}

/** Compone las lecturas del día: cuáles se leen y qué se puede elegir.
 *
 *  Devuelve `{pares, ops, i, nota}`. `ops` son las opciones que de verdad
 *  hay —y sólo las hay cuando la celebración tiene algo suyo, que es lo que
 *  pedía el encargo: no ofrecer «otra lectura» donde el libro no la da—.
 */
function composicionLecturas(slug, cels, clave) {
  const cel = (cels || []).find((o) => o.slug === slug);
  const d = E.diaDe.get(slug);
  const propias = paresDe(clave);
  if (!cel || !d) return { pares: propias, ops: null, i: 0, nota: '' };
  const esMemoria = /^memoria/i.test((cel.m && cel.m.g) || d.g || '');
  const feria = (cels || []).find((o) => o.m && o.m.f && o.slug !== slug);
  const kFeria = feria && (bloqueDe(feria) || {}).k;
  // `ld` sólo lo lleva el santoral, y sin él no se sabe de dónde son las
  // lecturas de esa celebración: entonces no se toca nada. Es lo que deja
  // fuera a la misa de **Santa María en sábado**, que no es una entrada del
  // santoral sino el Común de la Virgen abierto a propósito, y cuyas
  // lecturas son las de ese Común —así lo dice su propia rúbrica—.
  if (!esMemoria || !d.ld || !kFeria
      || !(E.lecturas.bloques || {})[kFeria]) {
    return { pares: propias, ops: null, i: 0, nota: '' };
  }

  // la feria, que es lo que se lee, con lo que el libro declara propio
  // puesto en su sitio
  const deFeria = paresDe(kFeria);
  const lp = d.lp || [];
  let pares = deFeria;
  if (lp.indexOf('*') >= 0) {
    pares = propias;
  } else if (lp.length) {
    const quita = new Set();
    for (const r of lp) {
      if (RANURA_CLASE[r]) quita.add(RANURA_CLASE[r]);
      if (ACOMPANA[r]) quita.add(ACOMPANA[r]);
    }
    const mete = propias.filter((p) => {
      const l = lecturaDePar(p);
      return l && quita.has(claseLectura(l));
    });
    // Si la celebración no trae nada de esa clase, no se quita nada: antes
    // que dejar al día sin Evangelio, se deja el de la feria.
    if (!mete.length) {
      pares = deFeria;
    } else {
      // en el sitio de la primera que sustituye, y en el orden del libro
      pares = [];
      let puesto = false;
      for (const p of deFeria) {
        const l = lecturaDePar(p);
        if (l && quita.has(claseLectura(l))) {
          if (!puesto) { pares = pares.concat(mete); puesto = true; }
          continue;
        }
        pares.push(p);
      }
      if (!puesto) pares = pares.concat(mete);
    }
  }

  // el rótulo del botón no lleva el nombre de la celebración: cortado por
  // la primera coma deja «De Santos Cirilo» y «De Dedicación de las
  // basílicas de Sa…». El nombre entero va en el título, que es donde cabe.
  const ops = [];
  ops.push({ id: 'dia', rot: 'De la feria', tit: feria.m.t });
  if (d.ld === 'propias' || d.ld === 'apropiadas') {
    ops.push({ id: 'santo', rot: 'De la memoria', tit: d.t });
  }
  let nota = '';
  if (lp.indexOf('*') >= 0) {
    nota = 'Las lecturas de esta memoria son propias: se leen en lugar de '
      + 'las de la feria.';
  } else if (lp.length) {
    const q = lp.indexOf('l1') >= 0 ? 'la primera lectura, y con ella el '
      + 'salmo,' : 'el Evangelio, y con él la aclamación,';
    nota = 'En esta memoria ' + q + ' es propio: se lee en lugar del de la '
      + 'feria. Lo demás es de la feria.';
  } else if (d.ld === 'apropiadas') {
    nota = 'Las lecturas del día son las de la feria. Esta memoria tiene '
      + 'además lecturas apropiadas, que pueden tomarse si una razón '
      + 'pastoral lo aconseja (OLM 83).';
  } else {
    nota = 'Las lecturas del día son las de la feria: esta memoria no '
      + 'tiene lecturas propias, y las que su formulario ofrece son las '
      + 'del ' + (d.b[1] ? (d.b[1].e || '').toLowerCase() : 'Común')
      + ', a las que el leccionario remite (IGMR 357).';
  }

  let i = 0;
  if (ops.length > 1) {
    const q = (E.misaOps[clave] || {}).lecturas;
    i = Math.max(0, ops.findIndex((o) => o.id === q));
    if (i > 0) pares = propias;
  }
  return { pares: pares, ops: ops.length > 1 ? ops : null, i: i, nota: nota };
}

/* ------------------------------------------- las oraciones que hoy se dicen
 *
 * Dos reglas de la Instrucción general del Misal, las dos sobre lo mismo:
 * qué se puede tomar de otro sitio y qué no.
 *
 * **n. 363**, en las memorias: «dicitur collecta propria vel, si deest, de
 * Communi congruenti; orationes vero super oblata et post Communionem, nisi
 * sint propriae, sumi possunt aut e Communi aut e feriis temporis
 * currentis». La colecta es siempre del santo —y así sale ya, en 152 de las
 * 163 memorias es la suya—; las otras dos, cuando **no** son propias, se
 * pueden tomar de la feria. Son 23 ofrendas y 13 poscomuniones.
 *
 * **n. 355 a)**, en las ferias privilegiadas: en el Adviento del 17 al 24,
 * en la octava de Navidad y en las ferias de Cuaresma, «dicitur Missa de
 * die liturgico occurrente; de memoria autem in calendario generali eo die
 * forte inscripta sumi potest collecta». La misa es del día y del santo
 * sólo se puede tomar **la colecta**. Son 522 días del calendario, y hasta
 * ahora la app no decía ni que el santo estuviera ahí.
 *
 * El rango 9 de la Tabla de los días litúrgicos es exactamente ese
 * conjunto: el Miércoles de Ceniza y las ferias de la Semana Santa, que el
 * n. 355 exceptúa, son de rango 2 y no entran.
 */
function composicionOraciones(slug, cels, clave) {
  const vacio = { ops: null, nota: '', claveOtra: null };
  const cel = (cels || []).find((o) => o.slug === slug);
  const d = E.diaDe.get(slug);
  if (!cel || !d || !E.misa) return vacio;
  const f = E.misa.formularios[clave];
  const m = cel.m || {};

  // la conmemoración: la misa es de la feria y del santo sólo la colecta
  if (m.k === 't' && m.r === 9) {
    const san = (cels || []).find((o) => o.m && o.m.k === 's' && !o.m.z);
    const k = san && (bloqueDe(san) || {}).k;
    if (!san || !k || !E.misa.formularios[k]) return vacio;
    return { claveOtra: k, otra: san, porOmision: { colecta: 'dia' },
      ops: { colecta: [{ id: 'dia', rot: 'De la feria', tit: d.t },
        { id: 'otra', rot: 'De la memoria', tit: san.m.t }] },
      nota: 'Hoy la misa es del día. De ' + corto(san.m.t) + ' ('
        + (san.m.g || 'memoria').toLowerCase() + ') puede tomarse la '
        + 'colecta, y sólo ella (IGMR 355 a).' };
  }

  // la memoria: lo que no es propio puede venir de la feria
  if (!f || !/^memoria/i.test(m.g || d.g || '')) return vacio;
  const feria = (cels || []).find((o) => o.m && o.m.f && o.slug !== slug);
  const k = feria && (bloqueDe(feria) || {}).k;
  if (!k || !E.misa.formularios[k]) return vacio;
  const ops = {};
  const porOmision = {};
  for (const ran of ['ofrendas', 'poscomunion']) {
    const p = (f.p || {})[ran];
    const q = (E.misa.formularios[k].p || {})[ran];
    if (!q || (p && p.via === 'celebración')) continue;
    ops[ran] = [{ id: 'dia', rot: p ? 'Del común' : 'No la trae',
      tit: 'Como la trae el formulario de la memoria' },
    { id: 'otra', rot: 'De la feria', tit: feria.m.t }];
    // si la memoria no trae nada en esa ranura, lo que se dice es la feria:
    // dejar la ranura en blanco sería enseñar un hueco donde hay texto
    porOmision[ran] = p ? 'dia' : 'otra';
  }
  if (!Object.keys(ops).length) return vacio;
  return { claveOtra: k, otra: feria, ops: ops, porOmision: porOmision,
    nota: 'La oración sobre las ofrendas y la de después de la comunión, '
      + 'cuando no son propias de la memoria, pueden tomarse del común o de '
      + 'la feria (IGMR 363).' };
}

/* En el común, la colecta es la del santo si la tiene (IGMR 363). El
 * formulario del Común de pastores que la app ofrece como alternativa traía
 * la de san Martín de Tours —la imprimía así el misalito, con el nombre
 * puesto—, y la decía en san Carlos Borromeo, san Juan de Capistrano y
 * otros treinta. Si el formulario que se reza no trae colecta en
 * castellano, se toma la del formulario propio del santo, con su latín. */
function colectaDelSanto(clave) {
  const d = E.slugMisa && E.diaDe.get(E.slugMisa);
  if (!d) return null;
  for (const b of d.b) {
    const g = b.k !== clave && E.misa.formularios[b.k];
    if (g && ((g.p || {}).colecta || {}).t) {
      return { f: g, lat: g.la ? (E.latino.formularios[g.la] || null) : null };
    }
  }
  return null;
}

/** El formulario del que sale una ranura, con la opción elegida. */
function formularioDe(ranura, f, lat, clave) {
  const O = E.oraciones;
  if (!O || !O.ops || !O.ops[ranura]) return { f: f, lat: lat };
  const q = (E.misaOps[clave] || {})['or_' + ranura]
    || (O.porOmision || {})[ranura] || 'dia';
  if (q !== 'otra') return { f: f, lat: lat };
  const g = E.misa.formularios[O.claveOtra];
  return { f: g || f, lat: (g && g.la) ? (E.latino.formularios[g.la] || null)
    : null };
}

/* El ciclo ferial no se elige: lo pone el calendario. Las ferias del tiempo
 * ordinario tienen dos formularios en el leccionario —el del año I, de los
 * impares, y el del año II, de los pares—, y el día ya dice cuál es el
 * suyo: ofrecer los dos en la tira era dar a elegir lo que no se elige, y
 * dejar a mano las lecturas que este año no se leen. Con fecha se esconden;
 * desde el índice, que se hojea sin fecha y sin año que mande, siguen
 * estando, porque allí son la única manera de llegar al otro.
 *
 * Se mira que **todos** los rótulos sean de año: la tira sirve también para
 * lo que de verdad se elige —las tres misas de Navidad, el Común de un
 * santo—, y eso no se toca. */
const ROT_ANIO_FERIAL = /^Año\s+I{1,2}\b/i;

function pintaChipsFormularios(d, bloque, conDia) {
  const c = $('#formularios');
  c.className = 'chips finos';
  const bs = d ? d.b : [];
  const porElAnio = conDia && bs.length > 1
    && bs.every((b) => ROT_ANIO_FERIAL.test(b.e || ''));
  if (bs.length < 2 || porElAnio) { c.innerHTML = ''; return; }
  c.innerHTML = bs.map((b, i) =>
    '<button aria-pressed="' + (i === bloque) + '" data-slug="' + esc(d.s)
    + '" data-bloque="' + i + '">' + esc(b.e || ('Formulario ' + (i + 1)))
    + '</button>').join('');
}

function pintaNota(cel, val) {
  const n = [];
  if (cel && cel.m) {
    if (cel.m.x) n.push('Trasladada del ' + fechaLarga(cel.m.x).toLowerCase()
      + ', impedida por una celebración de mayor precedencia.');
    if (cel.m.n) n.push(cel.m.n.charAt(0).toUpperCase() + cel.m.n.slice(1)
      + '.');
    if (cel.m.z) n.push('Este año no se celebra: lo impide '
      + 'una celebración de mayor precedencia. Sus lecturas se muestran '
      + 'porque son las del ciclo.');
  }
  if (val && val.o && val.o.length) {
    n.push('Se omite este año: ' + val.o.map((x) =>
      x.t + (x.g ? ' (' + x.g.toLowerCase() + ')' : '')).join('; ') + '.');
  }
  const p = $('#nota-dia');
  p.innerHTML = n.map(esc).join(' ');
  p.style.display = n.length ? '' : 'none';
}

function pintaFormulario(slug, bloque, iso, cels, val) {
  // la fecha del formulario que se está viendo, que no siempre es `E.fecha`:
  // desde el índice se abre un formulario sin día, y entonces no hay fecha
  // que mirar. La usan los propios de la plegaria para saber si es domingo.
  E.isoMisa = iso || null;
  E.celMisa = null;
  // se borra aquí y no al componerla: si el formulario no llega a pintarse,
  // lo que quede de la misa anterior pintaría sus lecturas en ésta
  E.lects = null;
  E.slugMisa = null;
  E.celsMisa = null;
  const d = E.diaDe.get(slug);
  if (!d) { vista.innerHTML = '<p class="aviso">No encuentro ese día.</p>'; return; }
  if (bloque >= d.b.length || bloque < 0) bloque = 0;
  const b = d.b[bloque];
  const cel = (cels || []).find((o) => o.slug === slug);
  // y la celebración misma, con su rango de la Tabla de los días
  // litúrgicos: el Gloria y el Credo lo necesitan (`feriaSinGloriaNiCredo`)
  E.celMisa = (cel && cel.m) || null;
  ponColor(((cel && cel.m.smv) || esDeLaVirgen(d.t))
    ? 'azul' : E.colorDe.get(slug) || 'neutro');
  // el común se titula a sí mismo «Leccionario V…»: cuando se abre como la
  // misa de Santa María en sábado, el título es el de la celebración
  $('#titulo-dia').textContent = (cel && cel.m.smv) ? cel.m.t : d.t;
  const sec = d._sec.toLowerCase();
  const partes = [];
  if (d.g) partes.push(d.g);
  partes.push(sec.charAt(0).toUpperCase() + sec.slice(1));
  if (iso) {
    const a = anioDe(iso);
    if (a) partes.push('Ciclo ' + a.ciclo + ' · Año ' + a.ferial);
  }
  if (d.b.length === 1 && d.b[0].e && d.b[0].e !== 'Propio') {
    partes.push(d.b[0].e);
  }
  $('#subtitulo-dia').textContent = partes.join(' · ');
  // el tamaño de la letra y el altavoz, también en la misa: el formulario
  // se lee y se reza igual que la hora, y la cabecera es la que se queda
  // arriba al bajar
  $('#cab-zoom').innerHTML = botonVoz() + controlZoom();
  pintaChipsCelebraciones(cels || [], slug);
  pintaChipsFormularios(d, bloque, !!iso);
  pintaNota(cel, val);
  // Qué lecturas se leen hoy, que en una memoria no son las del santo.
  //
  // Se compone **antes** de rendirse: el 31 de enero la fuente castellana
  // no imprime las lecturas propias de san Juan Bosco —ni las de él ni las
  // de otros ocho santos, porque ese día reza por la feria—, y la app decía
  // «este formulario no está en castellano» teniendo delante las de la
  // feria, que son justo las que hoy se leen.
  E.slugMisa = slug;
  E.celsMisa = cels || [];
  E.lects = composicionLecturas(slug, E.celsMisa, b.k);
  const hoy = E.lects.pares.map(lecturaDePar).filter(Boolean);
  if (!hoy.length) {
    vista.innerHTML = '<p class="aviso">Este formulario no está en '
      + esc(nombreFuente()) + '.</p>';
    return;
  }
  pintaCuerpoMisa(b.k, hoy);
  if (iso) { E.ultimaMisa = location.hash; cabeceraFija(true); }
  colocaPosicion();
  // y la voz, si venía diciendo: contra la página nueva
  vozTrasPintar();
}

/* El cuerpo de la misa: el formulario entero si los cuatro ficheros del
 * Misal ya están, y las lecturas solas mientras no estén. Son 3,8 MB que no
 * se precachean, así que la primera misa de la sesión se abre por las
 * lecturas —que es lo que se busca— y el formulario entra cuando llega. */
function pintaCuerpoMisa(clave, lects) {
  E.claveMisa = clave;
  const entero = E.misa ? pintaMisaEntera(clave, lects) : null;
  if (entero) {
    vista.innerHTML = entero;
    pintaCarril(E.misaVista);
    aprietaCabeceras();
    return;
  }
  E.misaVista = null;
  limpiaCarril();
  vista.innerHTML = lects.map((l, i) =>
    pintaLectura(l, parejaEs(clave, i))).join('')
    + (E.misa ? '' : '<p class="aviso cargando">Abriendo el formulario…</p>');
  if (E.misa) return;
  cargaMisa().then((bien) => {
    if (E.vista !== 'hoy' || E.claveMisa !== clave) return;
    if (bien) {
      const h = pintaMisaEntera(clave, lects);
      if (h) {
        vista.innerHTML = h;
        pintaCarril(E.misaVista);
        aprietaCabeceras();
        // las lecturas solas se han vuelto el formulario entero: lo que la
        // voz tenía armado ya no está en la página
        vozTrasPintar();
        return;
      }
    }
    const aviso = vista.querySelector('.aviso.cargando');
    if (!aviso) return;
    aviso.classList.remove('cargando');
    aviso.textContent = bien
      ? 'De esta misa el Misal no trae formulario: sólo sus lecturas.'
      : 'No he podido abrir el formulario de la misa. Es lo único de la app '
        + 'que no viene guardado de antemano —son 3,8 MB—: la primera vez '
        + 'hace falta conexión, y después queda en el teléfono.';
  });
}

/* ========================================================= la misa entera
 *
 * La sección «Misa» enseñaba las lecturas; lo que el Misal imprime es el
 * formulario entero. Aquí se arma: los propios en su sitio, las lecturas
 * dentro, el Ordinario intercalado donde va —plegado, porque no se lee cada
 * día, pero cuando se busca se busca ahí— y lo que queda a elegir.
 *
 * Aquí no se decide nada, igual que con las lecturas: `datos/misa.json` trae
 * cada pieza ya resuelta y auditada por el módulo Missale —de qué
 * celebración sale, por qué camino y con cuántos testigos—,
 * `misal_latino.json` el Misal de 2002 por su propio nombre,
 * `prefacios.json` los dos juegos emparejados por número de rúbrica y
 * `ordinario.json` las 146 rúbricas del Ordo en las dos lenguas. Son 3,8 MB
 * que el service worker no precachea a propósito —serían 3,8 MB inútiles en
 * el teléfono de quien sólo lee las lecturas—, pero que sí guarda en cuanto
 * se piden: la primera misa necesita conexión y de ahí en adelante no. Si no
 * llegan, las lecturas se enseñan igual y se dice qué es lo que falta.
 */
let _pidiendoMisa = null;

async function cargaMisa() {
  if (E.misa) return true;
  if (!_pidiendoMisa) {
    _pidiendoMisa = Promise.all([json('misa.json'), json('misal_latino.json'),
      json('prefacios.json'), json('ordinario.json')]).then(([m, l, p, o]) => {
      E.misa = m; E.latino = l; E.prefacios = p; E.ordinario = o;
      E.rubrica = new Map(o.rubricas.map((r) => [String(r.n), r]));
      return true;
    }, () => { _pidiendoMisa = null; return false; });
  }
  return _pidiendoMisa;
}

/* La lengua del formulario es la misma que la de las lecturas, que es la que
 * se elige en Ajustes: el castellano es la traducción de México cosechada
 * del misalito, el latín el Misal típico de 2002, y en bilingüe van los dos.
 * Se emparejan rúbrica a rúbrica, que es lo que los dos libros comparten:
 * el Ordinario de México numera como el latino. */
function conLatin() { return E.cfg.fuente !== 'es'; }
function conCastellano() { return E.cfg.fuente === 'es' || E.cfg.fuente === 'bi'; }

/* Los rótulos de sección que el Ordinario imprime pegados al final de la
 * rúbrica anterior —el libro los compone como un titulillo y el volcado los
 * deja donde caen—: «PLEGARIA EUCARÍSTICA» al final de la oración sobre las
 * ofrendas, «Fórmula II» al final del Yo confieso, «Ritus conclusionis» al
 * final de la poscomunión. Se quitan por el texto, uno por uno y nombrados:
 * si la fuente cambia una letra, no se quita nada. */
const ROTULO_PEGADO = new Set([
  'Acto Penitencial', 'Actus pænitentialis *',
  'Fórmula I', 'Fórmula II', 'Fórmula III',
  'Liturgia verbi', 'Liturgia eucharistica',
  'PLEGARIA EUCARÍSTICA', 'PREX EUCHARISTICA', 'PREX EUCHARISTICA II',
  'PREX EUCHARISTICA III', 'PREX EUCHARISTICA IV',
  'PRÆFATIO I DE ADVENTU', 'De duobus adventibus Christi',
  'Ritus communionis', 'Ritus conclusionis'
]);

function textoLinea(ln) { return ln.map((tr) => tr[1]).join('').trim(); }

/** Una línea del Ordinario castellano: viene en tiradas, y el rojo es la
 *  rúbrica (así la marca el PDF del Ordinario de México). */
function lineaEs(ln) {
  return '<span class="ln">' + ln.map((tr) => tr[0]
    ? '<i class="rub">' + esc(tr[1]) + '</i>' : esc(tr[1])).join('')
    + '</span>';
}

/** Los párrafos de un lado del Ordo, en su lengua. El latín pasa por `tx()`
 *  porque su acentuación es la litúrgica y se puede apagar en Ajustes; el
 *  castellano va tal cual, que quitarle las tildes sería estropearlo. */
function ordoBloques(bs, lado) {
  const h = [];
  for (const b of bs || []) {
    const lns = (b.t || []).filter((ln) => !ROTULO_PEGADO.has(
      lado === 'es' ? textoLinea(ln) : String(ln).trim()));
    if (!lns.length) continue;
    // La rúbrica es prosa y sus renglones son los del PDF: se juntan, que
    // partidos no dicen nada. Lo que se reza va por renglones, que así lo
    // compone el Misal —en unidades de sentido, para recitarlo— y así se
    // lee: con sangría francesa, como los salmos.
    if (b.r) {
      const t = lado === 'es'
        ? lns.map(textoLinea).join(' ')
        : lns.map((ln) => String(ln).trim()).join(' ');
      h.push('<p class="ordo-p ordo-rub"><span class="ln">'
        + esc(lado === 'es' ? t : tx(t)) + '</span></p>');
      continue;
    }
    h.push('<p class="ordo-p">' + lns.map((ln) => lado === 'es'
      ? lineaEs(ln) : '<span class="ln">' + esc(tx(ln)) + '</span>')
      .join('') + '</p>');
  }
  return h.join('');
}

/** Renglones llanos —los prefacios, las bendiciones del apéndice—, que no
 *  vienen en tiradas sino en texto seguido. Van en un solo párrafo: lo que
 *  el Misal parte son unidades de sentido, no párrafos. */
function ordoLlano(xs, lado) {
  if (!(xs || []).length) return '';
  return '<p class="ordo-p">' + xs.map((s) => '<span class="ln">'
    + esc(lado === 'la' ? tx(s) : s) + '</span>').join('') + '</p>';
}

/** Las dos lenguas, enfrentadas. En una pantalla estrecha no caben dos
 *  columnas, así que van una debajo de otra y el latín lleva su filete. */
function bilingue(hla, hes) {
  if (!hla) return hes || '';
  if (!hes) return hla;
  return '<div class="bi"><div class="bi-la" lang="la">' + hla + '</div>'
    + '<div class="bi-es">' + hes + '</div></div>';
}

/* ------------------------------------------------------ lo que se elige
 *
 * Qué bloques de una rúbrica son de cada alternativa, medido sobre el
 * fichero y escrito aquí uno por uno. No se deduce, y no se puede: los dos
 * libros no ordenan igual sus alternativas —el latino dice «Dóminus
 * vobíscum» en tercer lugar y el castellano «El Señor esté con ustedes» en
 * el primero—, el latino da una sola invitación al acto penitencial donde el
 * castellano da cuatro, y en el Misterio de la fe la numeración de la fuente
 * no coincide con las tres aclamaciones, porque las dos primeras fórmulas
 * comparten la respuesta del pueblo.
 *
 * `com` son los bloques que van siempre —la rúbrica que introduce, la
 * respuesta del pueblo, lo que sigue—; cada opción añade los suyos, y se
 * imprimen en el orden del libro. Una rúbrica que no esté aquí se imprime
 * entera, con sus alternativas seguidas, igual que el libro las imprime: no
 * se pierde nada por no estar.
 */
const ELIGE = {
  saludo: { rot: 'Saludo', n: '2',
    com: { es: [0, 4, 5, 6, 7], la: [0, 4, 5, 6, 7] },
    ops: [['I', [1], [3]], ['II', [2], [1]], ['III', [3], [2]]] },
  penit_inv: { rot: 'Invitación', n: '4', com: { es: [0], la: [0] },
    ops: [['I', [1], [1]], ['II', [2], [1]], ['III', [3], [1]],
      ['IV', [4], [1]]] },
  oren: { rot: 'Oren, hermanos', n: '29',
    com: { es: [0, 4, 5], la: [0, 2, 3] },
    ops: [['I', [1], [1]], ['II', [2], [1]], ['III', [3], [1]]] },
  padrenuestro: { rot: 'Invitación', n: '124',
    com: { es: [0, 5, 6], la: [0, 2, 3] },
    ops: [['I', [1], [1]], ['II', [2], [1]], ['III', [3], [1]],
      ['IV', [4], [1]]] },
  paz: { rot: 'Invitación a la paz', n: '128',
    com: { es: [0, 5], la: [0, 2] },
    ops: [['I', [1], [1]], ['II', [2], [1]], ['III', [3], [1]],
      ['IV', [4], [1]]] },
  antes_com: { rot: 'Antes de comulgar', n: '131',
    com: { es: [0], la: [0] }, ops: [['I', [1], [1]], ['II', [2], [2]]] },
  despedida: { rot: 'Despedida', n: '144',
    com: { es: [0, 7, 8], la: [0, 2, 3] },
    ops: [['I', [1], [1]], ['II', [2], [1]], ['III', [3], [1]],
      ['IV', [4], [1]], ['V', [5, 6], [1]]] },
  // el Misterio de la fe vive dentro de cada plegaria, y cambia de rúbrica
  // con ella (91, 104, 112 y 121): las cuatro traen los mismos bloques
  misterio: { rot: 'Misterio de la fe', com: { es: [], la: [] },
    ops: [['I', [0, 1, 2, 3, 4], [0, 1, 2, 3]],
      ['II', [0, 5, 6, 7, 8], [0, 1, 2, 4]],
      ['III', [0, 9, 10, 11], [0, 1, 2, 5]]] }
};

/** La elección que lleva cada rúbrica, para que `ordoUna()` la encuentre. */
const ELIGE_DE_RUBRICA = { 2: 'saludo', 4: 'penit_inv', 29: 'oren',
  124: 'padrenuestro', 128: 'paz', 131: 'antes_com', 144: 'despedida',
  91: 'misterio', 104: 'misterio', 112: 'misterio', 121: 'misterio' };

/* Las tres fórmulas del acto penitencial no son tres alternativas de una
 * rúbrica: son tres rúbricas. La primera va pegada detrás de las cuatro
 * invitaciones de la rúbrica 4, y las otras dos son las rúbricas 5 y 6
 * enteras menos su encabezamiento, porque el latino repite la invitación en
 * cada una y el castellano la dice una sola vez. */
const PENITENCIAL = [['I', '4', 5, 2], ['II', '5', 0, 2], ['III', '6', 0, 2]];

/* El símbolo tampoco: el niceno-constantinopolitano es la rúbrica 18 y el de
 * los apóstoles la 19. */
const SIMBOLO = [['Niceno', '18', 'Símbolo niceno-constantinopolitano'],
  ['Apóstoles', '19', 'Símbolo de los apóstoles']];

/** Lo elegido en cada sitio. Lo del Ordinario —el saludo, la despedida, la
 *  plegaria— es de quien celebra y no del día, así que se recuerda con los
 *  demás ajustes; el prefacio es del día y va con la sesión. */
function elegido(id, cuantas) {
  const v = (E.cfg.ordoOps || {})[id];
  const i = typeof v === 'number' ? v : parseInt(v, 10);
  return (i >= 0 && i < cuantas) ? i : 0;
}

function guardaElegido(id, v) {
  if (!E.cfg.ordoOps) E.cfg.ordoOps = {};
  E.cfg.ordoOps[id] = v;
  guardaCfg();
}

/** Los bloques de una rúbrica que tocan, con la opción elegida. */
function bloquesElegidos(r, lado, e, i) {
  const bs = r[lado] || [];
  if (!e) return bs;
  const op = e.ops[i] || e.ops[0];
  const quiero = new Set((e.com[lado] || []).concat(
    lado === 'es' ? op[1] : op[2]));
  return bs.filter((_, j) => quiero.has(j));
}

/** Los párrafos castellanos de una rúbrica de la plegaria que el día pide.
 *
 *  La fase 6 marcó con `p` los que son propios de un día o de una misa
 *  ritual; los que no llevan marca son la plegaria misma y van siempre. Se
 *  quita lo que hoy no se dice, y se deja lo que sí.
 *
 *  **Sólo el castellano.** El Misal latino no imprime estos propios donde el
 *  Ordinario de México los imprime —la rúbrica 105 latina trae el «Meménto»
 *  de difuntos donde la castellana trae los seis «Acuérdate»—, y los dos
 *  libros están alineados por número de rúbrica y no por párrafo. Llevar la
 *  clasificación de uno al otro sería meter la composición de un libro en el
 *  otro, que es justo lo que el informe de la fase 6 mide y rechaza. El latín
 *  se enseña como el Misal lo imprime. */
function bloquesDelDia(bs) {
  if (!_fMisa || !bs.some((b) => b.p)) return bs;
  const cuales = propiosQueTocan(bs.map((b) => b.p), _fMisa);
  return bs.filter((b) => !b.p || cuales.has(b.p.q));
}

/** Cuáles de unos propios toca decir hoy, por su `cual`.
 *
 *  Los del tiempo se emparejan por la unidad del Misal —`tri/cena` es el
 *  Jueves Santo, `pas/oct/3` el miércoles de la octava de Pascua—, y el del
 *  domingo no lleva unidad porque el domingo no es una temporada sino un día
 *  de la semana. **Y va el último**, porque así lo manda su propia rúbrica:
 *  «en los domingos, cuando no hay otro recuerdo más propio». La Navidad, la
 *  Epifanía, la Pascua, la Ascensión y Pentecostés caen en domingo y traen el
 *  suyo; si entra alguno de ésos, el del domingo no.
 *
 *  Los rituales no los decide el día —un bautismo o un funeral caen en
 *  cualquiera—, así que nunca entran por aquí: la tira de detrás los ofrece
 *  juntos y plegados, que es donde quien celebra los busca. */
function propiosQueTocan(ps, f) {
  const fuera = new Set();
  let domingo = null;
  for (const q of ps) {
    if (!q || q.c !== 'tiempo') continue;
    if (!q.u && !q.d) { domingo = q; continue; }
    if ((q.u || []).indexOf(f.u) >= 0 || enTramo(q.d)) fuera.add(q.q);
  }
  if (domingo && !fuera.size && esDomingo(f)) fuera.add(domingo.q);
  return fuera;
}

/** Si el día que se está viendo cae en un tramo de fechas `['12-25','01-01']`.
 *
 *  Hace falta para la octava de Navidad y sólo para ella: dentro caen san
 *  Esteban el 26, san Juan el 27 y los Santos Inocentes el 28, cuyo
 *  formulario es del santoral y no de Navidad, de modo que la unidad del
 *  Misal no los alcanza y el Misal manda el «Reunidos en comunión» de la
 *  Natividad los ocho días. El tramo cruza el año, así que se compara en mes
 *  y día y se admite la vuelta. Sin fecha —el formulario abierto desde el
 *  índice— no se puede decir, y entonces manda la unidad sola. */
function enTramo(d) {
  if (!d || !E.isoMisa) return false;
  const hoy = E.isoMisa.slice(5);
  return d[0] <= d[1] ? (hoy >= d[0] && hoy <= d[1])
    : (hoy >= d[0] || hoy <= d[1]);
}

/** Una rúbrica del Ordo, en las lenguas que toquen. */
function ordoUna(n) {
  const r = E.rubrica.get(String(n));
  if (!r || r.pref) return '';
  const id = ELIGE_DE_RUBRICA[n];
  const e = id ? ELIGE[id] : null;
  const i = e ? elegido(id, e.ops.length) : 0;
  return bilingue(
    conLatin() ? ordoBloques(bloquesElegidos(r, 'la', e, i), 'la') : '',
    conCastellano()
      ? ordoBloques(bloquesDelDia(bloquesElegidos(r, 'es', e, i)), 'es') : '');
}

/* El día que no tiene misa no tiene Ordinario, ni suelto ni pegado a un
 * propio: lo pone `armaMisa` al empezar a armar el formulario. */
let _sinOrdo = false;

/* Y el formulario que se está armando, por la misma razón: las rúbricas
 * numeradas de la plegaria eucarística llevan dentro propios del tiempo —las
 * seis variantes del «Acuérdate, Señor, de tu Iglesia» en la 105, el «Hanc
 * ígitur» del Jueves Santo y de la Pascua en la 87—, y para saber cuál toca
 * hay que saber qué día se está viendo. `ordoUna` no lo recibe: pinta una
 * rúbrica por su número y la llaman desde doce sitios. */
let _fMisa = null;

/* Si las rúbricas del Ordinario se pintan. El día que no hay misa no las
 * tiene. Y el ajuste del Ordinario decide en el modo entero, que es el que
 * trae el Ordo completo se pida o no; en el modo breve y en el propio la
 * decisión ya está tomada pieza por pieza —el Gloria y la oración de los
 * fieles son rúbricas suyas, y se piden por su nombre—, así que allí no
 * manda. */
function hayOrdinario() {
  if (_sinOrdo) return false;
  return E.cfg.misaVer !== 'todo' || E.cfg.ordinario !== 'no';
}

/** Varias rúbricas seguidas. */
function ordo(ns) {
  if (!hayOrdinario()) return '';
  return ns.map(ordoUna).filter(Boolean).join('');
}

/* Las rúbricas del Ordo que caen dentro de una sección que no es suya —la
 * de la colecta antes de la colecta, la de la comunión alrededor de la
 * antífona— también se pliegan: si no, la rúbrica se lleva media pantalla y
 * el texto que se busca queda debajo. Van bajo un rótulo menudo, para que se
 * vea que están y no estorben. */
function ordoPlegado(ns, id) {
  // y sólo en el modo entero: una rúbrica suelta no es una de las piezas
  // que se eligen, y quien pidió unas piezas pidió ésas y no sus bordes
  if (E.cfg.misaVer !== 'todo') return '';
  const h = ordo(ns);
  if (!h || E.cfg.ordinario === 'abierto') return h;
  const abierta = !!E.pliegues[id];
  return '<div class="plegable"><button type="button" class="pliega menuda" '
    + 'data-pliega="' + esc(id) + '" aria-expanded="' + abierta + '">'
    + 'Rúbricas</button><div class="cuerpo"' + (abierta ? '' : ' hidden')
    + '>' + (abierta ? h : '') + '</div></div>';
}

/** Una rúbrica desde cierto bloque hasta el final, que es como se toman las
 *  fórmulas del acto penitencial. */
function ordoDesde(n, des, dla) {
  const r = E.rubrica.get(String(n));
  if (!r) return '';
  return bilingue(
    conLatin() ? ordoBloques((r.la || []).slice(dla), 'la') : '',
    conCastellano()
      ? ordoBloques(bloquesDelDia((r.es || []).slice(des)), 'es') : '');
}

/** Las primeras palabras de un texto: con eso se reconoce una alternativa
 *  sin leerla entera, y es lo que va en el título del botón. */
function primeras(t, n) {
  const p = String(t || '').replace(/\s+/g, ' ').trim().split(' ');
  const c = n || 7;
  return p.slice(0, c).join(' ') + (p.length > c ? '…' : '');
}

/** El primer texto —no rúbrica— de una alternativa, para nombrarla. */
function incipitOpcion(n, id, i) {
  const r = E.rubrica.get(String(n));
  const e = ELIGE[id];
  if (!r || !e) return '';
  for (const lado of ['es', 'la']) {
    if (!r[lado]) continue;
    for (const b of bloquesElegidos(r, lado, e, i)) {
      if (b.r || !b.t.length) continue;
      return primeras(lado === 'es' ? textoLinea(b.t[0]) : b.t[0]);
    }
  }
  return '';
}

/* -------------------------------------------------- los propios del día
 *
 * De dónde salió el texto castellano. La mayoría viene de la celebración o
 * de otra del mismo formulario del Misal, y eso no hace falta decirlo; los
 * caminos más flojos sí se dicen, que es la regla del proyecto: lo que no se
 * pudo resolver del todo se escribe, no se disimula.
 */
const POR_DONDE = {
  'día': ['del día', 'No se pudo atribuir a la celebración: es lo que el '
    + 'misalito imprimió esos días, y todos los días de la celebración que '
    + 'traen algo aquí traen lo mismo'],
  'común': ['del común', 'Del común que el santoral ofrece a esta '
    + 'celebración'],
  'suelto': ['del común', 'De un texto de los comunes que cae entero en '
    + 'este formulario del Misal'],
  'gemela': ['otra misa', 'El misalito no imprimió esta oración aquí, pero '
    + 'el Misal latino da en esta misa la misma oración que en otra que sí '
    + 'está en castellano, y es la que se enseña']
};

/** Una pieza propia del formulario: la antífona de entrada, la colecta, la
 *  oración sobre las ofrendas, la de comunión, la de después. */
function pintaPieza(f, lat, ranura) {
  const p = (f.p || {})[ranura];
  const l = lat && lat.p ? lat.p[ranura] : null;
  if (!p && !l) return '';
  let hes = '';
  if (conCastellano()) {
    if (p) {
      const d = POR_DONDE[p.via];
      hes = '<p class="texto">' + esc(p.t) + '</p>' + (d
        ? '<p class="testigo" title="' + esc(d[1] + '. ' + (p.n || 1)
          + (p.n === 1 ? ' testigo' : ' testigos') + ' en los cien '
          + 'misalitos') + '">' + esc(d[0]) + '</p>' : '');
    } else {
      hes = '<p class="omision">No disponible en castellano. '
        + 'En latín, sí.</p>';
    }
  }
  let hla = '';
  if (conLatin()) {
    if (l) {
      hla = '<p class="texto" lang="la">' + esc(tx((l.t || []).join(' ')))
        + '</p>' + (l.c ? '<p class="formula"><span class="cita">'
          + esc(l.c) + '</span></p>' : '');
    } else if (!conCastellano()) {
      hla = '<p class="omision">El Misal latino no trae esta pieza en este '
        + 'formulario.</p>';
    }
  }
  return bilingue(hla, hes);
}

/* --------------------------------------------------------- los prefacios */

/** Un prefacio, venga del juego castellano, de los propios cosechados del
 *  misalito o de los que sólo existen en el Misal latino. */
function pintaPrefacio(id) {
  const P = E.prefacios;
  const p = P.prefacios[id] || P.propios[id] || P.solo_latino[id];
  if (!p) return '<p class="omision">No encuentro ese prefacio.</p>';
  const soloLa = !!P.solo_latino[id];
  const cosechado = !!P.propios[id];
  let hes = '';
  if (conCastellano()) {
    hes = soloLa
      ? '<p class="omision">No disponible en castellano: este prefacio sólo '
        + 'está en el Misal latino.</p>'
      : '<h3 class="rubrica">' + esc(p.t) + '</h3>'
        + (p.ep ? '<p class="epigrafe">' + esc(p.ep) + '</p>' : '')
        // el prefacio es un solo bloque de renglones, no un párrafo por
        // renglón: lo que el Misal parte son unidades de sentido
        + (cosechado ? ordoLlano(p.tx, 'es')
          : ordoBloques([{ o: 0, r: false, t: p.tx || [] }], 'es'))
        + (p.rub ? '<p class="ordo-p ordo-rub">' + esc(p.rub.join(' '))
          + '</p>' : '');
  }
  let hla = '';
  if (conLatin()) {
    const tl = soloLa ? p.tx : p.tx_la;
    hla = tl
      ? '<h3 class="rubrica" lang="la">' + esc(tx(p.t_la || p.t)) + '</h3>'
        + (p.ep_la ? '<p class="epigrafe" lang="la">' + esc(tx(p.ep_la))
          + '</p>' : '') + ordoLlano(tl, 'la')
      : (conCastellano() ? '' : '<p class="omision">Este prefacio no está en '
        + 'el Misal latino.</p>');
    if (!tl && conCastellano()) {
      hla = '<p class="omision">Sin pareja en el Misal latino.</p>';
    }
  }
  return bilingue(hla, hes);
}

/** Los prefacios que el día marca, con el propio cosechado primero. */
function prefaciosDe(clave, f) {
  const P = E.prefacios;
  const ops = [];
  const mete = (id) => {
    if (!id || ops.some((o) => o.id === id)) return;
    const p = P.prefacios[id] || P.propios[id] || P.solo_latino[id];
    if (p) ops.push({ id: id, t: p.t });
  };
  mete(f.ppd);
  for (const id of f.pr || []) mete(id);
  for (const [id, p] of Object.entries(P.prefacios)) {
    if ((p.cuando || []).includes(clave)) mete(id);
  }
  return ops;
}

/* Cuando el Misal no marca prefacio —y en los domingos del tiempo ordinario
 * no lo marca, porque los ocho están a elección— no se inventa uno: se
 * ofrece el juego del tiempo, que es lo que el libro manda tomar, y se dice
 * que la elección es libre dentro de él. Lo que no cae en un tiempo va a los
 * comunes, que es lo que su propia rúbrica dice: «se dice en las misas que
 * carecen de prefacio propio y no deben tomar un prefacio del tiempo». */
const GRUPO_DEL_TIEMPO = {
  'TIEMPO DE ADVIENTO': 'adviento', 'TIEMPO DE NAVIDAD': 'navidad',
  'TIEMPO DE CUARESMA': 'cuaresma',
  'TRIDUO PASCUAL Y TIEMPO DE PASCUA': 'pascua',
  'PROPIO DE LOS SANTOS': 'santos', 'COMÚN DE LOS SANTOS': 'santos',
  'OTROS FORMULARIOS DEL PROPIO DE LOS SANTOS': 'santos'
};

function grupoDelTiempo(f) {
  if (f.s === 'TIEMPO ORDINARIO' && /^Ciclo/.test(f.e || '')) return 'domingos';
  return GRUPO_DEL_TIEMPO[f.s] || 'comun';
}

function prefaciosDelTiempo(f) {
  const g = grupoDelTiempo(f);
  return Object.entries(E.prefacios.prefacios)
    .filter(([, p]) => p.grupo === g).map(([id, p]) => ({ id: id, t: p.t }));
}

const GRUPO_PREF = [['adviento', 'Adviento'], ['navidad', 'Navidad'],
  ['cuaresma', 'Cuaresma'], ['pascua', 'Pascua'],
  ['domingos', 'Domingos del tiempo ordinario'],
  ['maria', 'Santa María Virgen'], ['santos', 'Santos'],
  ['sacramentos', 'Sacramentos'], ['difuntos', 'Difuntos'],
  ['comun', 'Comunes']];

const GRUPO_PREF_ROT = {};
for (const [g, rot] of GRUPO_PREF) GRUPO_PREF_ROT[g] = rot.toLowerCase();

/** El selector del prefacio. Son 67 castellanos, 28 propios cosechados y 39
 *  que sólo existen en latín: eso no cabe en una burbuja de botones. */
function selectorPrefacio(cual, arriba, rotArriba) {
  const P = E.prefacios;
  const op = (id, t) => '<option value="' + esc(id) + '"'
    + (id === cual ? ' selected' : '') + '>' + esc(t) + '</option>';
  const h = ['<select class="elige" data-elige="prefacio" '
    + 'aria-label="Elegir el prefacio">'];
  if ((arriba || []).length) {
    h.push('<optgroup label="' + esc(rotArriba) + '">');
    for (const o of arriba) h.push(op(o.id, o.t));
    h.push('</optgroup>');
  }
  const por = {};
  for (const [id, p] of Object.entries(P.prefacios)) {
    (por[p.grupo] = por[p.grupo] || []).push([id, p.t]);
  }
  for (const [g, rot] of GRUPO_PREF) {
    if (!por[g]) continue;
    h.push('<optgroup label="' + esc(rot) + '">');
    for (const [id, t] of por[g]) h.push(op(id, t));
    h.push('</optgroup>');
  }
  h.push('<optgroup label="Propios, cosechados del misalito">');
  for (const [id, p] of Object.entries(P.propios)) h.push(op(id, p.t));
  h.push('</optgroup><optgroup label="Sólo en el Misal latino">');
  for (const [id, p] of Object.entries(P.solo_latino)) h.push(op(id, p.t));
  return h.join('') + '</optgroup></select>';
}

/* --------------------------------------------------------- las plegarias */

/** Las que se ofrecen: las cuatro del Ordinario, en las dos lenguas y
 *  numeradas rúbrica a rúbrica, y las seis que sólo trae el Misal latino
 *  —las dos de la reconciliación y las cuatro de diversas necesidades—. */
function plegariasDe() {
  const O = E.ordinario;
  const ops = Object.entries(O.plegarias).map(([id, p]) =>
    ({ id: id, t: p.t }));
  for (const [id, p] of Object.entries(O.plegarias_la)) {
    if (/^prex-eucharistica-i{1,3}$|^prex-eucharistica-iv$/.test(id)) continue;
    ops.push({ id: id, t: p.t, soloLa: true });
  }
  return ops;
}

/* --------------------------------- los propios de la plegaria eucarística
 *
 * Cada plegaria lleva detrás una tira de propios: el «Reunidos en comunión»
 * de la primera y las «Intercesiones particulares» de las otras tres. El
 * Ordinario los imprime todos seguidos, cada uno con la rúbrica que dice
 * cuándo se usa —«En el Jueves Santo:», «En la misa del matrimonio:»—, porque
 * el libro se lee con el dedo y quien celebra salta al que le toca. Una app
 * no se lee con el dedo, y enseñarlos todos es enseñar en un martes del
 * Tiempo Ordinario lo que se dice en la Vigilia Pascual.
 *
 * Así que la fase 6 los clasificó por su rúbrica y aquí se escoge el del día.
 * Dos clases, porque no dependen de lo mismo:
 *
 *   `tiempo`  lo decide el día litúrgico, y el día se sabe: la unidad del
 *             Misal que la fase 5 dio al formulario —`tri/cena` es el Jueves
 *             Santo, `pas/oct/3` el miércoles de la octava de Pascua— y, para
 *             los domingos, el día de la semana.
 *   `ritual`  lo decide la misa que se celebra y no el día: un bautismo, una
 *             confirmación, una primera comunión, una boda, un funeral. El
 *             calendario no lo sabe y la app no se lo inventa: no se esconden
 *             por el día, van juntos y plegados, rotulados por lo que son.
 *
 * Y el domingo va detrás de los demás porque así lo manda su propia rúbrica:
 * «cuando no hay otro Reunidos en comunión propio». La Navidad, la Epifanía,
 * la Pascua, la Ascensión y Pentecostés caen en domingo y traen el suyo; si
 * alguno de ésos entra, el del domingo no.
 */

/** Si el formulario que se está viendo es de un domingo.
 *
 *  La fecha lo dice cuando la hay, y es el camino bueno: se mira a mediodía,
 *  que a medianoche el huso puede correr el día. Cuando no la hay —el
 *  formulario abierto desde el índice, sin fecha— lo dice el propio
 *  formulario: en el Tiempo Ordinario el leccionario le pone al domingo la
 *  etiqueta del ciclo dominical y a las ferias la del año ferial, y en las
 *  temporadas la unidad del Misal acaba en el día de la semana, `/0` el
 *  domingo. */
function esDomingo(f) {
  if (E.isoMisa) return new Date(E.isoMisa + 'T12:00:00').getDay() === 0;
  if (f.s === 'TIEMPO ORDINARIO' && /^Ciclo/.test(f.e || '')) return true;
  return /^(adv|cua|pas)\/\d+\/0$/.test(f.u || '');
}

/** Los propios de una tira que el día pide, y los rituales aparte.
 *
 *  Devuelve `{ dia: [...], ritual: [...] }`: lo primero se enseña, lo segundo
 *  se pliega. Lo que la fase 6 marcó `sigue` no es propio de nada —es el
 *  final de la intercesión de la plegaria IV, que el volcado del PDF arrastró
 *  a esta tira— y va siempre. */
function propiosDelDia(ps, f) {
  const cuales = propiosQueTocan((ps || []).map((q) =>
    ({ c: q.clase, q: q.cual, u: q.u, d: q.d })), f);
  const dia = [];
  const ritual = [];
  for (const q of ps || []) {
    if (q.clase === 'ritual') ritual.push(q);
    else if (q.clase === 'sigue' || cuales.has(q.cual)) dia.push(q);
  }
  // Una tirada que sigue y no reza nada es una indicación de gesto que cierra
  // el propio anterior —la plegaria II acaba sus intercesiones particulares
  // con un «Junta las manos.»—: si hoy no se dice ninguna, tampoco se hace el
  // gesto, y dejarla sola bajo el rótulo de la tira sería un título sin
  // nada debajo. La que sí reza —el final de la intercesión de la plegaria
  // IV— va siempre, que es texto de la plegaria y no propio de nadie.
  const reza = (q) => (q.bs || []).some((b) => !b.r);
  if (!dia.some((q) => q.clase !== 'sigue' || reza(q))) {
    return { dia: dia.filter(reza), ritual: ritual };
  }
  return { dia: dia, ritual: ritual };
}

/** Un propio pintado: su rúbrica y su texto, como vienen del Ordinario. */
function pintaPropio(q) {
  return ordoBloques(q.bs, 'es');
}

function pintaPropias(p, f) {
  if (!conCastellano()) return '';
  const h = [];
  for (const [rot, ps] of Object.entries(p.propias || {})) {
    const { dia, ritual } = propiosDelDia(ps, f);
    const cuerpo = dia.map(pintaPropio).join('');
    if (cuerpo) {
      h.push('<div class="sub"><h3 class="rubrica">'
        + esc(bonitoRotulo(rot)) + '</h3>' + cuerpo + '</div>');
    }
    if (!ritual.length) continue;
    // las rituales, plegadas y nombradas: el día no las puede decidir, pero
    // quien celebra un bautismo o un funeral las busca aquí
    const id = 'r-pleg-ritual';
    const abierta = !!E.pliegues[id];
    h.push('<div class="sub"><div class="plegable"><button type="button" '
      + 'class="pliega menuda" data-pliega="' + id + '" aria-expanded="'
      + abierta + '">' + esc(ritual.map((q) => q.rot).join(' · '))
      + '</button><div class="cuerpo"' + (abierta ? '' : ' hidden') + '>'
      + (abierta ? '<p class="ordo-p ordo-rub"><span class="ln">'
        + esc('Estos propios no los decide el día, sino la misa que se '
          + 'celebra, y eso el calendario no lo sabe.') + '</span></p>'
        + ritual.map(pintaPropio).join('') : '')
      + '</div></div></div>');
  }
  return h.join('');
}

function pintaPlegaria(id, f) {
  const O = E.ordinario;
  const p = O.plegarias[id];
  if (p) {
    const ns = [];
    for (let n = p.desde; n <= p.hasta; n++) ns.push(String(n));
    return ns.map(ordoUna).filter(Boolean).join('') + pintaPropias(p, f);
  }
  const l = O.plegarias_la[id];
  if (!l) return '<p class="omision">No encuentro esa plegaria.</p>';
  return (conLatin() ? '<h3 class="rubrica" lang="la">' + esc(tx(l.t))
    + '</h3>' + (l.rub ? ordoBloques([{ o: 0, r: true, t: l.rub }], 'la') : '')
    + ordoBloques(l.tx, 'la') : '')
    + (conCastellano() ? '<p class="omision">No disponible en castellano: '
      + 'el Ordinario de México sólo trae las cuatro plegarias del Misal; '
      + 'ésta está en latín.</p>' : '');
}

/** «REUNIDOS EN COMUNIÓN PROPIOS» es como lo rotula la fuente. */
function bonitoRotulo(t) {
  const s = String(t).toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/* ------------------------------ la bendición solemne y sobre el pueblo
 * El Ordinario de México no las trae y el misalito sólo imprime la oración
 * sobre el pueblo de la Cuaresma —ésa va en su sitio, como un propio más—.
 * Las veinte bendiciones solemnes y las veintiocho oraciones sobre el pueblo
 * del apéndice del Misal están en latín, y así se ofrecen. */
function bendicionesDe() {
  const L = E.latino;
  const ops = [['', 'La bendición sencilla']];
  for (const p of (L.bendiciones || {}).piezas || []) {
    ops.push(['b' + p.n, 'Solemne ' + p.n + ' · ' + (p.t || '')]);
  }
  for (const p of (L.super_populum || {}).piezas || []) {
    ops.push(['s' + p.n, 'Super populum ' + p.n + ' · '
      + primeras((p.tx || [])[0], 5)]);
  }
  return ops;
}

function pintaBendicion(id) {
  if (!id || !conLatin()) return '';
  const L = E.latino;
  const caja = id[0] === 'b' ? L.bendiciones : L.super_populum;
  const p = (caja.piezas || []).find((x) => String(x.n) === id.slice(1));
  if (!p) return '';
  return '<div class="sub" lang="la">'
    + (p.t ? '<h3 class="rubrica">' + esc(tx(p.t)) + '</h3>' : '')
    + ordoBloques([{ o: 0, r: true, t: caja.rubrica || [] },
      { o: 0, r: false, t: p.tx || [] }], 'la') + '</div>';
}

/* -------------------------------------------------- armar el formulario */

/** Dónde van las rúbricas del Ordo entre las lecturas. */
function ordoDeLectura(l, i) {
  if (i === 0) return ['10'];
  if (l.k === 'salmo') return ['11'];
  if (l.k === 'aleluya') return ['13'];
  if (l.k === 'lectura' && /evangeli/i.test(l.t || '')) return ['14', '15'];
  return ['12'];
}

const ROTULO_SEC = {
  resena: 'Reseña', laslecturas: 'Las lecturas',
  lasoraciones: 'Las oraciones',
  entrada: 'Antífona de entrada',
  inicio: 'Ritos iniciales', penitencial: 'Acto penitencial',
  gloria: 'Gloria', colecta: 'Oración colecta',
  tras_evangelio: 'Después del Evangelio', credo: 'Profesión de fe',
  fieles: 'Oración de los fieles',
  ofertorio: 'Preparación de las ofrendas',
  ofrendas: 'Oración sobre las ofrendas', prefacio: 'Prefacio',
  plegaria: 'Plegaria eucarística', comunion_rito: 'Rito de comunión',
  comunion: 'Antífona de comunión',
  poscomunion: 'Oración después de la comunión',
  pueblo: 'Oración sobre el pueblo', conclusion: 'Rito de conclusión'
};

/* ------------------------------------------------ qué se enseña del misal
 *
 * El formulario entero son veintidós piezas, y tres cuartas partes de lo
 * que ocupan son el Ordinario. Quien se sabe la misa no necesita leerlo: le
 * basta lo que cambia cada día. Así que hay tres modos, y los tres salen de
 * esta misma lista —el entero, que la pasa toda; el breve, que pasa lo que
 * cambia y se dice; y el propio, que pasa lo que se haya marcado en
 * Ajustes— y `armaMisa` sólo decide aquí si una pieza entra, nunca en qué
 * orden: el orden es el del formulario y lo pone el Misal.
 *
 * Las lecturas no son una pieza fija sino las que traiga el día, y por eso
 * se eligen por su clase. El Evangelio se reconoce por el rótulo, igual que
 * en `ordoDeLectura`, porque el leccionario lo marca ahí y no en `k`: para
 * el fichero de lecturas un Evangelio es una lectura más.
 *
 * El tercer campo dice que la pieza es del Ordinario, y la lista de Ajustes
 * lo advierte: son las que no cambian de un día para otro.
 */
const MISA_PIEZAS = [
  ['resena', 'Reseña del día'],
  ['entrada', 'Antífona de entrada'],
  ['inicio', 'Ritos iniciales', 1],
  ['penitencial', 'Acto penitencial', 1],
  ['gloria', 'Gloria'],
  ['colecta', 'Oración colecta'],
  ['lect:lectura', 'Primera lectura, y segunda'],
  ['lect:salmo', 'Salmo responsorial'],
  ['lect:aleluya', 'Aclamación antes del Evangelio'],
  ['lect:evangelio', 'Evangelio'],
  ['tras_evangelio', 'Después del Evangelio', 1],
  ['credo', 'Profesión de fe'],
  ['fieles', 'Oración de los fieles'],
  ['ofertorio', 'Preparación de las ofrendas', 1],
  ['ofrendas', 'Oración sobre las ofrendas'],
  ['prefacio', 'Prefacio'],
  ['plegaria', 'Plegaria eucarística', 1],
  ['comunion_rito', 'Rito de comunión', 1],
  ['comunion', 'Antífona de comunión'],
  ['poscomunion', 'Oración después de la comunión'],
  ['pueblo', 'Oración sobre el pueblo'],
  ['conclusion', 'Rito de conclusión', 1]
];

/* El modo breve. El Gloria está en la lista, pero que salga o no no lo
 * decide esta lista: lo decide el nivel litúrgico del día, con la marca
 * `gl` del formulario y la enmienda de `feriaSinGloriaNiCredo`. Estar aquí
 * sólo quiere decir que el modo breve no lo tapa.
 *
 * La profesión de fe no entra: no se pidió. Y la oración sobre el pueblo
 * tampoco: es una bendición del rito de conclusión, no la oración que
 * cierra el formulario, que es la de después de la comunión. */
const MISA_BREVE = ['entrada', 'gloria', 'colecta', 'lect:lectura',
  'lect:salmo', 'lect:aleluya', 'lect:evangelio', 'fieles', 'ofrendas',
  'comunion', 'poscomunion'];

/* Lo que no se quita nunca, porque no es una pieza de la misa: el selector
 * de cuál de las misas del día se lee, el de dónde son las lecturas de hoy
 * —que en una memoria son las de la feria, y conviene decirlo esté puesto
 * el modo que esté— y el aviso del Viernes Santo de que hoy no hay misa. */
const MISA_SIEMPRE = ['lamisa', 'laslecturas', 'lasoraciones', 'sinmisa'];

/** La clase con la que se elige una lectura. El Evangelio va aparte: es lo
 *  que se busca cuando se busca una sola. */
function claseLectura(l) {
  return 'lect:' + (l.k === 'lectura' && /evangeli/i.test(l.t || '')
    ? 'evangelio' : (l.k || 'lectura'));
}

/** Las piezas que toca enseñar, o `null` en el modo entero, que no mide. */
function piezasPuestas() {
  if (E.cfg.misaVer === 'breve') return MISA_BREVE;
  if (E.cfg.misaVer === 'propio') {
    return Array.isArray(E.cfg.misaSecs) ? E.cfg.misaSecs
      : MISA_PIEZAS.map((x) => x[0]);
  }
  return null;
}

/* El Gloria y la profesión de fe los marca el formulario del Misal —`gl` y
 * `cr`, cosechados del misalito—, pero el formulario no siempre es del día:
 * las ferias del tiempo ordinario toman el del domingo de su semana, y con
 * él se traían su Gloria y su Credo. Una feria no dice ninguno de los dos
 * (IGMR 53 y 68: los domingos fuera de Adviento y Cuaresma, las
 * solemnidades, las fiestas y las celebraciones peculiares más solemnes),
 * así que la feria los quita.
 *
 * Qué es feria no lo cuenta la app: lo trae resuelto el calendario del
 * proyecto —`f` en la celebración— con su rango de la Tabla de los días
 * litúrgicos. Y se mira el rango 13, que son las ferias de Adviento hasta
 * el 16 de diciembre, las de Navidad desde el 2 de enero, las de Pascua y
 * las del tiempo ordinario, ninguna de las cuales los dice. Las del rango 9
 * no se tocan: ahí están los días de la octava de Navidad, que sí los
 * dicen, y ésos el formulario los acierta porque es suyo.
 *
 * Sin día —un formulario abierto desde el índice— no hay rango que mirar, y
 * entonces se enseña como el Misal lo imprime. */
function feriaSinGloriaNiCredo() {
  const m = E.celMisa;
  return !!(m && m.k === 't' && m.f && m.r === 13);
}

/** Si una pieza del formulario entra. */
function quierePieza(id) {
  if (MISA_SIEMPRE.indexOf(id) >= 0) return true;
  const ps = piezasPuestas();
  return !ps || ps.indexOf(id) >= 0;
}

/** El rótulo de una lectura, para el carril. */
function rotuloCorto(l) {
  const t = (l.t || '').replace(/\s+/g, ' ').trim();
  if (!t) return 'Lectura';
  const c = t.charAt(0) + t.slice(1).toLowerCase();
  return c.length > 22 ? c.slice(0, 21) + '…' : c;
}

/* Las otras misas del mismo día. El leccionario numera las que tienen
 * lecturas propias —las tres de Navidad son tres formularios suyos, y salen
 * en la tira de arriba—; las que no numera viven en `otros` colgando de la
 * misma unidad del Misal con un sufijo: la vespertina de la vigilia de san
 * Juan Bautista y de los Apóstoles, y la segunda y la tercera de Difuntos.
 * Cambian los propios y no las lecturas, así que se eligen aquí dentro. */
function otrasMisas(f) {
  const ops = [{ id: '', rot: 'Del día', tit: 'La misa del día' }];
  const pre = f.u + '#';
  for (const [k, v] of Object.entries(E.misa.otros || {})) {
    if (k.indexOf(pre) !== 0) continue;
    const nombre = bonitoRotulo(String(v.cel || k).split('#')[1]
      .replace(/-/g, ' '));
    ops.push({ id: k, rot: bonitoRotulo(nombre.replace(/^Misa /i, '')),
      tit: nombre });
  }
  return ops.length > 1 ? ops : null;
}

/* El Viernes Santo no se celebra la misa, y el Ordinario no pinta nada ahí:
 * poner detrás de sus lecturas el acto penitencial y la plegaria eucarística
 * sería decir que se reza lo que la Iglesia hoy no reza. Va por la unidad del
 * Misal, que es el nombre estable que le dio la fase 5, y nombrado: lo demás
 * del día —la poscomunión, la oración sobre el pueblo— es suyo y se queda.
 * La razón la da el propio misalito en la reseña de ese día. */
const SIN_MISA = {
  'tri/pasion': 'Hoy no se celebra la misa: la Iglesia omite por completo '
    + 'el sacrificio eucarístico, y el Ordinario no entra aquí. Lo que se '
    + 'hace es la celebración de la Pasión del Señor.'
};

/** El formulario entero, sección por sección. */
function armaMisa(clave, lects) {
  let f = E.misa.formularios[clave] || (E.misa.otros || {})[clave];
  if (!f) return null;
  const lat = f.la ? (E.latino.formularios[f.la] || null) : null;
  const otras = f.u ? otrasMisas(f) : null;
  let iMisa = 0;
  if (otras) {
    const quiere = (E.misaOps[clave] || {}).misa;
    iMisa = Math.max(0, otras.findIndex((o) => o.id === quiere));
    if (iMisa > 0) {
      // la otra misa cambia los propios; el latín, las lecturas y lo que el
      // día manda siguen siendo los del formulario
      f = Object.assign({}, f, { p: E.misa.otros[otras[iMisa].id].p || {} });
    }
  }
  // Las celebraciones del propio de México (Guadalupe, san Juan Diego, san
  // Rafael Guízar…) no tienen formulario en el leccionario, que es el de
  // España, y la misa sale del común que les toca. Pero el Misal mexicano sí
  // trae sus propios, y la fase 6 los guarda en `otros`, por la celebración:
  // van por encima del común. No tienen original latino en el Misal Romano,
  // así que no se emparejan con el latín del común, que sería otra oración.
  const mx = (!iMisa && E.slugMisa)
    ? (E.misa.otros || {})['st/' + E.slugMisa] : null;
  let latDe = lat;
  if (mx && mx.p && Object.keys(mx.p).length && mx.u !== f.u) {
    f = Object.assign({}, f, { p: Object.assign({}, f.p, mx.p),
      t: mx.t || f.t });
    latDe = mx.la ? (E.latino.formularios[mx.la] || null) : null;
  }
  const sinMisa = SIN_MISA[f.u];
  _sinOrdo = !!sinMisa;
  _fMisa = f;
  // qué oraciones se pueden tomar de otro sitio. Se calcula aquí y no al
  // pintar el formulario porque necesita `misa.json`, que llega aparte.
  E.oraciones = (E.slugMisa && !iMisa)
    ? composicionOraciones(E.slugMisa, E.celsMisa || [], clave)
    : { ops: null, nota: '', claveOtra: null };
  const ORA = E.oraciones;
  /** Una pieza propia, con la opción elegida y su selector. */
  /* Una pieza propia, con la opción elegida.
   *
   * Cuando no está en ninguna de las dos lenguas, `pintaPieza` devuelve
   * vacío y la sección salía con su rótulo y la rúbrica del Ordo debajo,
   * sin una palabra: parecía rota. Se dice lo que pasa, que es lo que se
   * hace en todo lo demás. Son 74 ranuras de formularios que el calendario
   * alcanza —las ferias del 2 al 7 de enero, sobre todo, que la fase 1 dejó
   * sin latín—, y la oración sobre el pueblo, que no entra aquí porque sólo
   * la tiene la Cuaresma y su sección no se pinta si no hay nada. */
  const pieza = (ran) => {
    let o = formularioDe(ran, f,
      (mx && mx.p && mx.p[ran]) ? latDe : lat, clave);
    if (ran === 'colecta' && !((o.f.p || {}).colecta || {}).t) {
      o = colectaDelSanto(clave) || o;
    }
    const h = pintaPieza(o.f, o.lat, ran);
    if (h || ran === 'pueblo') return h;
    return '<p class="omision">El Misal no trae esta oración en este '
      + 'formulario, ni en castellano ni en latín.</p>';
  };
  const eligeOra = (ran) => {
    if (!ORA.ops || !ORA.ops[ran]) return {};
    const alts = ORA.ops[ran];
    const q = (E.misaOps[clave] || {})['or_' + ran]
      || (ORA.porOmision || {})[ran] || 'dia';
    return { elige: 'or_' + ran, alts: alts,
      i: Math.max(0, alts.findIndex((x) => x.id === q)) };
  };
  const hayOrdo = hayOrdinario();
  const S = [];
  // la pieza que el modo no quiere no se arma: aquí se decide si entra, y
  // el orden sigue siendo el del formulario
  const sec = (cl, cuerpo, extra) => {
    if (!cuerpo || !quierePieza(cl)) return;
    S.push(Object.assign({ cl: cl, rot: ROTULO_SEC[cl] || cl,
      cuerpo: cuerpo }, extra || {}));
  };
  const ordoSec = (cl, cuerpo, extra) => {
    if (hayOrdo) sec(cl, cuerpo, Object.assign({ ordo: true }, extra || {}));
  };
  const alterna = (id, n) => {
    const e = ELIGE[id];
    const i = elegido(id, e.ops.length);
    return { elige: id, i: i, alts: e.ops.map((o, j) =>
      ({ id: String(j), rot: o[0], tit: incipitOpcion(n, id, j) })) };
  };

  if (otras) {
    sec('lamisa', '<p class="ordo-p ordo-rub"><span class="ln">'
      + esc('Este día tiene más de una misa, y el Misal les da propios '
        + 'distintos. Las lecturas son las mismas.') + '</span></p>',
    { elige: 'misa_variante', i: iMisa, alts: otras, rot: 'La misa' });
  }
  if (sinMisa) {
    sec('sinmisa', '<p class="ordo-p ordo-rub"><span class="ln">'
      + esc(sinMisa) + '</span></p>', { rot: 'La celebración de hoy' });
  }
  // de dónde son las lecturas de hoy, y lo que se puede elegir. Sale sólo
  // cuando hay algo que decir: en un domingo o una fiesta las lecturas son
  // las del formulario y no hay nada que advertir.
  const L = E.lects || {};
  if (L.nota && (lects || []).length) {
    sec('laslecturas', '<p class="ordo-p ordo-rub"><span class="ln">'
      + esc(L.nota) + '</span></p>',
    Object.assign({ rot: 'Las lecturas' },
      L.ops ? { elige: 'lecturas', i: L.i, alts: L.ops } : {}));
  }
  if (f.r) sec('resena', '<p class="texto">' + esc(f.r) + '</p>');
  // lo que las rúbricas dejan tomar de otro formulario: la colecta del
  // santo en una feria privilegiada, y en una memoria lo que no es propio
  if (ORA.nota) {
    sec('lasoraciones', '<p class="ordo-p ordo-rub"><span class="ln">'
      + esc(ORA.nota) + '</span></p>', { rot: 'Las oraciones' });
  }
  sec('entrada', pieza('entrada'));
  ordoSec('inicio', ordo(['1', '2', '3']), alterna('saludo', '2'));
  if (hayOrdo) {
    const iF = elegido('penit_form', PENITENCIAL.length);
    const F = PENITENCIAL[iF];
    sec('penitencial', ordoUna('4')
      + subCab('penit_form', 'Fórmula', PENITENCIAL.map((x, j) =>
        ({ id: String(j), rot: x[0], tit: '' })), iF)
      + ordoDesde(F[1], F[2], F[3]) + ordo(['7']),
    Object.assign({ ordo: true }, alterna('penit_inv', '4')));
  }
  if (f.gl && !feriaSinGloriaNiCredo()) ordoSec('gloria', ordo(['8']));
  sec('colecta', ordoPlegado(['9'], 'r-colecta') + pieza('colecta'),
    eligeOra('colecta'));

  (lects || []).forEach((l, i) => {
    if (!quierePieza(claseLectura(l))) return;
    const l2 = parejaEs(clave, i);
    S.push({ cl: 'lect' + i, rot: null, lectura: true, nombre: rotuloCorto(l),
      k: claseLectura(l),
      cuerpo: ordoPlegado(ordoDeLectura(l, i), 'r-lect' + i)
        + pintaLectura(l, l2) });
  });
  if ((lects || []).length) ordoSec('tras_evangelio', ordo(['16', '17']));
  if (f.cr && !feriaSinGloriaNiCredo()) {
    const i = elegido('simbolo', SIMBOLO.length);
    ordoSec('credo', ordoUna(SIMBOLO[i][1]), { elige: 'simbolo', i: i,
      alts: SIMBOLO.map((x, j) =>
        ({ id: String(j), rot: x[0], tit: x[2] })) });
  }
  ordoSec('fieles', ordo(['20']));
  ordoSec('ofertorio', ordo(['21', '22', '23', '24', '25', '26', '27', '28',
    '29']), alterna('oren', '29'));
  sec('ofrendas', pieza('ofrendas')
    + ordoPlegado(['30'], 'r-ofrendas'), eligeOra('ofrendas'));

  // el prefacio es del día, así que se da aunque el Ordinario esté apagado;
  // el día que no hay misa no tiene prefacio ni plegaria
  if (!sinMisa) {
    const marcados = prefaciosDe(clave, f);
    const prefs = marcados.length ? marcados : prefaciosDelTiempo(f);
    const guardado = (E.misaOps[clave] || {}).prefacio;
    const idPref = guardado || (prefs[0] ? prefs[0].id : 'prefacio-comun-i');
    sec('prefacio', ordoPlegado(['31'], 'r-prefacio')
      + (marcados.length ? '' : '<p class="ordo-p ordo-rub"><span class="ln">'
        + esc('El Misal no marca prefacio para esta misa: se toma uno de los '
          + (grupoDelTiempo(f) === 'comun' ? 'comunes'
            : 'de ' + GRUPO_PREF_ROT[grupoDelTiempo(f)]) + ', a elección.')
        + '</span></p>')
      + pintaPrefacio(idPref)
      + (f.pp && !f.ppd ? '<p class="testigo" title="El misalito dice que '
        + 'esta misa tiene prefacio propio, pero no llegó a imprimirlo en '
        + 'los cien números">tiene prefacio propio, y no está</p>' : ''),
    // los del tiempo no se repiten arriba: ya están en su grupo, y una
    // opción repetida en un <select> deja el marcado en la última
    { selPref: selectorPrefacio(idPref, marcados, 'El que marca el día') });
  }

  const plegs = plegariasDe();
  const quiere = (E.cfg.ordoOps || {}).plegaria;
  const idPleg = plegs.some((x) => x.id === quiere) ? quiere
    : 'plegaria-eucaristica-ii';
  ordoSec('plegaria', pintaPlegaria(idPleg, f),
    { selPleg: plegs, idPleg: idPleg,
      rot: (plegs.find((x) => x.id === idPleg) || {}).t
        || ROTULO_SEC.plegaria });

  ordoSec('comunion_rito', ordo(['124', '125', '126', '127', '128', '129',
    '130', '131', '132', '133', '134', '135', '136']),
  alterna('padrenuestro', '124'));
  sec('comunion', pieza('comunion'));
  sec('poscomunion', ordoPlegado(['137', '138', '139'], 'r-poscomunion')
    + pieza('poscomunion')
    + ordoPlegado(['139b'], 'r-poscomunion2'), eligeOra('poscomunion'));
  sec('pueblo', pieza('pueblo'));
  const idBen = (E.cfg.ordoOps || {}).bendicion || '';
  ordoSec('conclusion', ordo(['140', '141', '142', '143'])
    + pintaBendicion(idBen) + ordoUna('144') + ordo(['145', '146']),
  Object.assign({ selBen: bendicionesDe(), idBen: idBen },
    alterna('despedida', '144')));
  return { clave: clave, f: f, lat: lat, secciones: S };
}

/** La lectura castellana que hace pareja con la latina, en el bilingüe.
 *
 *  Los dos leccionarios dan los mismos bloques en el mismo orden, así que
 *  la pareja es la que ocupa su mismo sitio. Lo que ya no vale es contar
 *  desde el principio del formulario: en una memoria las lecturas vienen de
 *  dos bloques distintos —el de la feria y el del santo—, y la pareja hay
 *  que buscarla en el bloque de donde salió cada una. Eso es `E.lects.pares`. */
function parejaEs(clave, i) {
  if (E.cfg.fuente !== 'bi' || !E.lecturasEs) return null;
  const p = (E.lects && E.lects.pares) ? E.lects.pares[i] : null;
  const k = p ? p[0] : clave;
  const j = p ? p[1] : i;
  return (E.lecturasEs.bloques[k] || [])[j] || null;
}

/** Un selector de los pequeños, dentro del cuerpo de una sección. */
function subCab(id, rot, alts, i) {
  return '<div class="sub-cab"><span class="sub-rot">' + esc(rot) + '</span>'
    + '<div class="alterna" data-elige="' + esc(id) + '" role="group" '
    + 'aria-label="' + esc(rot) + '">'
    + alts.map((a, j) => '<button type="button" aria-pressed="' + (j === i)
      + '" data-op="' + esc(a.id) + '"'
      + (a.tit ? ' title="' + esc(a.tit) + '"' : '') + '>' + esc(a.rot)
      + '</button>').join('') + '</div></div>';
}

function selectorLargo(id, rot, ops, cual) {
  return '<div class="sub-cab"><span class="sub-rot">' + esc(rot) + '</span>'
    + '<select class="elige" data-elige="' + esc(id) + '" aria-label="'
    + esc(rot) + '">' + ops.map(([v, t]) => '<option value="' + esc(v) + '"'
      + (v === cual ? ' selected' : '') + '>' + esc(t) + '</option>').join('')
    + '</select></div>';
}

function pintaMisaSec(s) {
  const h = [];
  const sel = s.elige
    ? '<div class="alterna" data-elige="' + esc(s.elige) + '" role="group" '
      + 'aria-label="' + esc((ELIGE[s.elige] || {}).rot || s.rot || 'Elegir')
      + '">'
      + s.alts.map((a, j) => '<button type="button" aria-pressed="'
        + (j === s.i) + '" data-op="' + esc(a.id) + '"'
        + (a.tit ? ' title="' + esc(a.tit) + '" aria-label="'
          + esc(a.rot + ': ' + a.tit) + '"' : '') + '>' + esc(a.rot)
        + '</button>').join('') + '</div>'
    : '';
  // plegado sólo en el modo entero: el Ordinario entra ahí se pida o no, y
  // si no se plegara taparía los propios. En los otros dos modos la pieza
  // se pidió por su nombre, y una pieza plegada es sólo un rótulo
  const plegable = !!s.ordo && E.cfg.misaVer === 'todo'
    && E.cfg.ordinario !== 'abierto';
  const abierta = !plegable || !!E.pliegues[s.cl];
  if (s.rot) {
    h.push('<div class="sec-cab"><h2 class="rotulo">'
      + (plegable ? '<button type="button" class="pliega" data-pliega="'
        + esc(s.cl) + '" aria-expanded="' + abierta + '">' : '')
      + '<span class="vs">' + esc(s.rot) + '</span>'
      + (plegable ? '</button>' : '') + '</h2>' + sel + '</div>');
  } else if (sel) {
    h.push('<div class="sec-cab"><h2 class="rotulo"></h2>' + sel + '</div>');
  }
  const cuerpo = [];
  if (s.selPref) {
    cuerpo.push('<div class="sub-cab"><span class="sub-rot">El prefacio'
      + '</span>' + s.selPref + '</div>');
  }
  if (s.selPleg) {
    cuerpo.push(selectorLargo('plegaria', 'La plegaria',
      s.selPleg.map((p) => [p.id, p.t + (p.soloLa ? ' · sólo en latín' : '')]),
      s.idPleg));
  }
  cuerpo.push(s.cuerpo);
  if (s.selBen) {
    cuerpo.push(selectorLargo('bendicion', 'Bendición final', s.selBen,
      s.idBen));
  }
  // lo que está plegado no se mete en la página: el Ordinario entero son
  // tres cuartas partes del formulario, y pasar de día pintándolo para
  // tenerlo escondido cuesta más que pintarlo cuando se abra
  h.push('<div class="cuerpo"' + (abierta ? '' : ' hidden') + '>'
    + (abierta ? cuerpo.join('') : '') + '</div>');
  return '<section class="hora-sec misa-sec' + (s.ordo ? ' es-ordo' : '')
    + claseFmt(grupoFmt(s))
    + '" data-cl="' + esc(s.cl) + '">' + h.join('') + '</section>';
}

/** El formulario entero, pintado. Devuelve null si esa clave no está en
 *  `misa.json`, y entonces se enseñan las lecturas solas. */
function pintaMisaEntera(clave, lects) {
  const o = armaMisa(clave, lects);
  E.misaVista = o;
  if (!o) return null;
  return o.secciones.map(pintaMisaSec).join('');
}

/** Las lecturas que hoy se leen de una clave, ya compuestas: en una memoria
 *  no son las del bloque del santo sino las de la feria. */
function lecturasPuestas(clave) {
  if (E.lects && E.lects.pares) {
    return E.lects.pares.map(lecturaDePar).filter(Boolean);
  }
  return (E.lecturas.bloques || {})[clave] || [];
}

/** Repintar una sección sola: cambiar el saludo no ha de mover el resto. */
function repintaMisaSec(cl) {
  const v = E.misaVista;
  if (!v) return;
  const nuevo = armaMisa(v.clave, lecturasPuestas(v.clave));
  if (!nuevo) return;
  E.misaVista = nuevo;
  const s = nuevo.secciones.find((x) => x.cl === cl);
  const caja = document.querySelector('#vista .misa-sec[data-cl="' + cl
    + '"]');
  if (!s || !caja) return;
  const t = document.createElement('template');
  t.innerHTML = pintaMisaSec(s);
  const nueva = t.content.firstElementChild;
  nueva.classList.add('cambia');
  caja.replaceWith(nueva);
  const cab = nueva.querySelector('.sec-cab');
  if (cab) aprietaCabecera(cab);
  // la sección es otra: si la voz venía diciendo, se rehace el guión
  rearmaVoz();
}

/** Tocar en la misa: plegar una sección del Ordinario, o elegir. */
function alTocarMisa(ev) {
  if (E.vista !== 'hoy' || !E.misaVista) return;
  const pl = ev.target.closest('.pliega');
  if (pl) {
    const cl = pl.dataset.pliega;
    E.pliegues[cl] = !E.pliegues[cl];
    guardaPliegues();
    const sec = pl.closest('.misa-sec');
    const arriba = sec.getBoundingClientRect().top;
    repintaMisaSec(sec.dataset.cl);
    // la sección crece hacia abajo: el renglón donde está el dedo se queda
    // donde estaba, que si no el texto da un salto al abrirse
    const nueva = document.querySelector('#vista .misa-sec[data-cl="'
      + sec.dataset.cl + '"]');
    if (nueva) {
      window.scrollBy(0, nueva.getBoundingClientRect().top - arriba);
      const b2 = nueva.querySelector('[data-pliega="' + cl + '"]');
      if (b2) b2.focus({ preventScroll: true });
    }
    return;
  }
  const b = ev.target.closest('.alterna button');
  if (!b) return;
  const grupo = b.closest('.alterna');
  const id = grupo.dataset.elige;
  const sec = b.closest('.misa-sec');
  if (!id || !sec) return;
  // la otra misa del día cambia todos los propios, no una sección: se
  // repinta el formulario entero y se vuelve donde se estaba
  if (id === 'misa_variante' || id === 'lecturas') {
    const c = E.misaVista.clave;
    E.misaOps[c] = Object.assign({}, E.misaOps[c],
      id === 'lecturas' ? { lecturas: b.dataset.op }
        : { misa: b.dataset.op });
    guardaMisaOps();
    const y = window.scrollY;
    // de dónde son las lecturas cambia las lecturas y nada más, pero son
    // varias secciones: se repinta el formulario entero
    if (id === 'lecturas' && E.celsMisa) {
      E.lects = composicionLecturas(E.slugMisa, E.celsMisa, c);
    }
    pintaCuerpoMisa(c, lecturasPuestas(c));
    window.scrollTo(0, y);
    return;
  }
  // de dónde sale una oración es del día, no de quien celebra: va con la
  // sesión, como el prefacio, y no con los ajustes
  if (id.indexOf('or_') === 0) {
    const c = E.misaVista.clave;
    const x = {}; x[id] = b.dataset.op;
    E.misaOps[c] = Object.assign({}, E.misaOps[c], x);
    guardaMisaOps();
    repintaMisaSec(sec.dataset.cl);
    return;
  }
  guardaElegido(id, +b.dataset.op);
  repintaMisaSec(sec.dataset.cl);
}

/** Los selectores largos: el prefacio, la plegaria, la bendición. */
function alElegirEnMisa(ev) {
  const s = ev.target.closest('select.elige');
  if (!s || E.vista !== 'hoy' || !E.misaVista) return;
  const id = s.dataset.elige;
  if (id === 'prefacio') {
    const c = E.misaVista.clave;
    E.misaOps[c] = Object.assign({}, E.misaOps[c], { prefacio: s.value });
    guardaMisaOps();
  } else {
    guardaElegido(id, s.value);
  }
  const sec = s.closest('.misa-sec');
  if (sec) repintaMisaSec(sec.dataset.cl);
}

function cargaMisaOps() {
  try {
    E.misaOps = JSON.parse(sessionStorage.getItem('misaOps') || '{}');
  } catch (_) { E.misaOps = {}; }
  // y qué partes del Ordinario se dejaron abiertas: quien sigue la misa las
  // abre una vez, no una por día
  try {
    E.pliegues = JSON.parse(sessionStorage.getItem('pliegues') || '{}');
  } catch (_) { E.pliegues = {}; }
}

function guardaPliegues() {
  try {
    sessionStorage.setItem('pliegues', JSON.stringify(E.pliegues));
  } catch (_) { /* sin almacenamiento: vale para esta vista */ }
}

function guardaMisaOps() {
  try {
    sessionStorage.setItem('misaOps', JSON.stringify(E.misaOps));
  } catch (_) { /* sin almacenamiento: vale para esta vista */ }
}

/** El botón «Hoy» sale sólo cuando se está en otro día. */
function marcaHoy(iso) {
  $('#ir-hoy').hidden = !iso || iso === hoyISO();
}

/* En el calendario el mismo botón hace lo mismo con otra medida: ahí no se
 * está en un día, se está en un año entero, así que sale cuando el renglón
 * de hoy no se ve —otro año, otro mes, o un filtro que lo esconde— y lo
 * trae a la pantalla. */
function marcaHoyCalendario() {
  const b = $('#ir-hoy');
  const a = +hoyISO().slice(0, 4);
  if (a < E.cal.rango[0] || a > E.cal.rango[1]) { b.hidden = true; return; }
  const el = document.getElementById('cal-hoy');
  const mes = el && el.closest('.cal-mes');
  if (!el || el.hidden || (mes && mes.hidden)) { b.hidden = false; return; }
  const r = el.getBoundingClientRect();
  b.hidden = r.bottom > $('#cabecera').offsetHeight
    && r.top < window.innerHeight;
}

/** Del año que se esté hojeando, de vuelta al renglón de hoy. */
function vaAHoyCalendario() {
  const hoy = hoyISO();
  // un filtro puesto esconde casi todo el año, hoy incluido: estorba
  if (E.calQ) {
    const q = $('#cal-q');
    if (q) q.value = '';
    filtraCalendario('');
  }
  const anio = +(location.hash.split('/')[2] || 0);
  if (anio !== +hoy.slice(0, 4)) {
    // el año nuevo se pinta entero y se centra en hoy, no donde se dejó
    E.calAHoy = true;
    location.hash = '#/calendario/' + hoy.slice(0, 4);
    return;
  }
  const el = document.getElementById('cal-hoy');
  if (!el) return;
  // De un mes al de al lado, moviéndose, que así se ve de dónde se viene;
  // de enero a octubre, de un salto: media hoja de calendario pasando a
  // toda prisa no enseña nada, y hoy va marcado en su renglón.
  const lejos = Math.abs(el.getBoundingClientRect().top)
    > window.innerHeight * 4;
  el.scrollIntoView({ block: 'center',
    behavior: lejos ? 'auto' : suave() });
  marcaHoyCalendario();
}

/* ------------------------------------------------------------ las vistas */
function verDia(iso, slug, bloque) {
  E.vista = 'hoy';
  marcaBarra('hoy');
  $('#cabecera').classList.remove('compacta', 'portada');
  limpiaCabExtra();
  ponFecha(iso);
  E.fecha = iso;
  marcaHoy(iso);
  const val = entradasDe(iso);
  if (!val) {
    ponColor('neutro');
    $('#titulo-dia').textContent = 'Sin formulario';
    $('#subtitulo-dia').textContent = '';
    $('#celebraciones').innerHTML = '';
    $('#formularios').innerHTML = '';
    $('#nota-dia').style.display = 'none';
    vista.innerHTML = '<p class="aviso">Esta fecha cae fuera del calendario '
      + 'que trae la app (' + E.cal.rango[0] + '–' + E.cal.rango[1] + ').</p>';
    return;
  }
  const cels = celebracionesDe(val, iso);
  if (!cels.length) { vista.innerHTML = '<p class="aviso">Nada que mostrar.</p>'; return; }
  let s = slug, b = bloque;
  const cel = cels.find((o) => o.slug === s);
  if (!cel) { s = cels[0].slug; b = cels[0].bloque; }
  else if (b === undefined) b = cel.bloque;
  pintaFormulario(s, b, iso, cels, val);
}

/** Lo que una vista deja en la cabecera —la barra resumida del calendario,
 *  el renglón resumido de las horas— no es de las demás: se quita al
 *  entrar en cualquiera. */
function limpiaCabExtra() {
  $('#cab-extra').innerHTML = '';
  $('#cab-zoom').innerHTML = '';
  $('#cabecera').classList.remove('con-mandos');
  $('#cabecera').classList.remove('cal-pegada');
  cabeceraFija(false);
  limpiaCarril();
}

/* --------------------------------------------- la cabecera, al bajar
 * La cabecera se pliega siguiendo el dedo. `--pliegue` va de 0 a 1 según lo
 * que se lleve bajado, y con esa variable la hoja de estilo calcula todo lo
 * que la cabecera mide: no hay dos estados y un salto entre ellos, sino un
 * movimiento, y al subir vuelve por donde vino.
 *
 * Mientras eso puede pasar, la cabecera va `fixed` y su sitio lo guarda un
 * relleno del <body> del alto de la cabecera entera. Así cambiar de alto no
 * cambia el flujo, y el texto que se está leyendo no da un salto a media
 * oración (que es lo que haría con la cabecera pegada: al encogerse, todo
 * lo de debajo subiría de golpe). */
const PLIEGUE = 130;        // píxeles de dedo que la pliegan del todo
let _altoCab = 0, _ultimoY = 0, _plegado = 0, _midiendoCab = false;

function ponPliegue(p) {
  _plegado = p;
  $('#cabecera').style.setProperty('--pliegue', p.toFixed(3));
}

/** Los dos altos de la cabecera, entera y plegada: el primero guarda su
 *  sitio en el <body>, el segundo le dice al carril dónde dejar la sección
 *  a la que salta. Se mide sin transiciones, para que medir no se vea. */
function mideCabecera() {
  const cab = $('#cabecera');
  const est = document.documentElement.style;
  const antes = _plegado;
  cab.classList.add('midiendo');
  ponPliegue(0);
  // El alto propio de cada tira. `scrollHeight` lo da aunque el alto
  // impuesto la recorte, que es justamente lo que hay que medir: con tres
  // celebraciones posibles la tira lleva dos renglones y antes se cortaba.
  for (const [id, v] of [['celebraciones', '--alto-celebraciones'],
    ['formularios', '--alto-formularios'], ['nota-dia', '--alto-nota']]) {
    const el = document.getElementById(id);
    est.setProperty(v, (el ? el.scrollHeight : 0) + 'px');
  }
  _altoCab = cab.offsetHeight;
  ponPliegue(1);
  const altoMin = cab.offsetHeight;
  ponPliegue(antes);
  cab.classList.remove('midiendo');
  est.setProperty('--alto-cab', _altoCab + 'px');
  est.setProperty('--alto-cab-min', altoMin + 'px');
}

/** Enciende o apaga el pliegue. Se llama con la cabecera ya pintada: su
 *  alto entero es el que guarda el sitio. */
function cabeceraFija(si) {
  const cab = $('#cabecera');
  if (!si) {
    document.body.classList.remove('cab-fija');
    cab.style.removeProperty('--pliegue');
    document.documentElement.style.removeProperty('--alto-cab');
    document.documentElement.style.removeProperty('--alto-cab-min');
    _altoCab = 0; _plegado = 0;
    return;
  }
  document.body.classList.add('cab-fija');
  ponPliegue(0);
  mideCabecera();
  _ultimoY = Math.max(0, window.scrollY);
  alDesplazarCabecera();
}

/** Al bajar se pliega, al subir se despliega, y en la misma proporción en
 *  que se mueve el dedo. Nunca más plegada de lo que da lo bajado, para que
 *  al principio de la página no se abra un hueco entre ella y el texto. */
function alDesplazarCabecera() {
  // Y de paso, los marcos escondidos: si ya no cabe esconderlos —se ha
  // puesto de pie, o se ha salido a una vista que no se lee— vuelven. El
  // giro avisa por su cuenta, pero no todos los teléfonos lo cuentan igual,
  // y esto cuesta una comparación por desplazamiento.
  if (document.body.classList.contains('pantalla-limpia')
      && !cabeSinMarcos()) {
    document.body.classList.remove('pantalla-limpia');
  }
  if (!document.body.classList.contains('cab-fija') || _midiendoCab) return;
  _midiendoCab = true;
  requestAnimationFrame(() => {
    _midiendoCab = false;
    if (!document.body.classList.contains('cab-fija')) return;
    const y = Math.max(0, window.scrollY);
    const d = y - _ultimoY;
    _ultimoY = y;
    if (Date.now() < _saltoHasta) return;
    const p = Math.max(0, Math.min(1, _plegado + d / PLIEGUE, y / PLIEGUE));
    if (Math.abs(p - _plegado) > 0.002) ponPliegue(p);
  });
}

/* ---------------------------------------------- la pantalla, sin marcos
 * Con el teléfono de lado caben diez renglones, y de ellos la cabecera y la
 * barra se llevan tres. Un toque en el texto las esconde del todo —fuera de
 * la pantalla, no atenuadas— y otro las devuelve: mientras se lee no se
 * necesita ninguna de las dos, y el alto que sobra es justo el que falta.
 *
 * De lado o de pie, en las dos: el alto falta más tumbado, pero el que lee
 * de pie tampoco necesita los marcos, y de pie es como se lee casi siempre.
 * Lo que sigue mandando es la vista: sólo las que se leen —la hora y el
 * formulario de la misa, que son las que pliegan la cabecera—, porque en el
 * calendario y en los paneles la barra es la única manera de salir, y
 * esconderla sería dejar a quien toca sin puerta.
 *
 * El relleno del <body> que guardaba el sitio de la cabecera se va con ella,
 * de modo que el texto subiría de golpe. No sube: se repone el renglón que
 * se estaba leyendo, igual que al cambiar el cuerpo de la letra, y lo que se
 * gana sale por arriba —los renglones que la cabecera tapaba— sin que nada
 * se mueva debajo del ojo.
 */

/** Si esconderlas tiene sentido aquí y ahora. */
function cabeSinMarcos() {
  return document.body.classList.contains('cab-fija');
}

function ponPantallaLimpia(si) {
  const b = document.body;
  if (si && !cabeSinMarcos()) return;
  if (si === b.classList.contains('pantalla-limpia')) return;
  const ancla = anclaDeLectura();
  b.classList.toggle('pantalla-limpia', si);
  if (ancla) reponeAncla(ancla);
  else if (_altoCab) {
    // sin un bloque de texto donde anclarse, el relleno a mano
    window.scrollTo(0, Math.max(0,
      window.scrollY + (si ? -_altoCab : _altoCab)));
  }
  _ultimoY = Math.max(0, window.scrollY);
  _saltoHasta = Date.now() + 400;
}

function alternaPantallaLimpia() {
  if (!cabeSinMarcos()) return;
  ponPantallaLimpia(!document.body.classList.contains('pantalla-limpia'));
}

function modoPanel(titulo) {
  $('#cabecera').classList.add('compacta');
  $('#cabecera').classList.remove('portada');
  limpiaCabExtra();
  marcaHoy(null);
  $('#titulo-dia').textContent = titulo;
  $('#subtitulo-dia').textContent = '';
  $('#celebraciones').innerHTML = '';
  $('#formularios').innerHTML = '';
  $('#nota-dia').style.display = 'none';
  // el devocionario y Ajustes no son de ningún tiempo: van de granate
  // siempre, aunque «El del día» tiña lo demás (2026-11-03). Un color
  // fijado en Ajustes sigue mandando también aquí
  ponColor(E.vista === 'devocionario' || E.vista === 'ajustes'
    ? 'neutro' : colorDeHoy());
}

/** El color litúrgico de hoy, para lo que no es de ningún día —la portada,
 *  el calendario, el índice—: con «El del día» puesto, la app es del color
 *  de hoy también ahí, y no granate. El de la celebración que gana hoy, y
 *  el azul si es de la Virgen. */
function colorDeHoy() {
  const val = E.cal && entradasDe(hoyISO());
  const cels = val ? celebracionesDe(val) : [];
  if (!cels.length) return 'neutro';
  const dia = E.diaDe.get(cels[0].slug);
  return esDeLaVirgen(dia && dia.t) ? 'azul'
    : E.colorDe.get(cels[0].slug) || 'neutro';
}

function verIndice() {
  E.vista = 'indice';
  // el índice se abre desde el calendario, y es allí donde se vuelve
  marcaBarra('calendario');
  modoPanel('Índice del leccionario');
  // el buscador salió de la barra de abajo: es cosa del leccionario, y
  // aquí está a mano de quien lo hojea. Busca en la lengua que se esté
  // leyendo, que es la que el lector tiene en la cabeza
  const h = ['<a class="enlace-buscar" href="#/buscar">' + ICONO.buscar
    + 'Buscar en ' + lengua() + ' del leccionario</a>'];
  // todas las secciones plegadas: así lo primero que se ve es el índice de
  // los índices —los ocho leccionarios y los apéndices—, y no la lista
  // entera del primero
  E.indice.secciones.forEach((sec) => {
    h.push('<details class="sec"><summary>' + esc(sec.t) + '</summary>');
    for (const g of sec.g) {
      h.push('<div class="grupo">');
      if (g.t) h.push('<h3>' + esc(g.t) + '</h3>');
      h.push('<div class="dias">' + g.d.map((d) =>
        '<a href="#/f/' + encodeURIComponent(d.s) + '">' + esc(d.i)
        + '</a>').join('') + '</div></div>');
    }
    h.push('</details>');
  });
  vista.innerHTML = h.join('');
  colocaPosicion();
}

/* ------------------------------------------------- el calendario del año
 * Lo que se celebra cada día del año civil, con su grado, del mismo
 * calendario que siguen la misa y las horas (precedencia ya resuelta en
 * src/18_santoral.py, parches regionales de Ajustes aplicados). Un toque en
 * un día lo abre en la misa o en las horas, lo que se haya elegido arriba. */
const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio',
  'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const DSEM = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

/** El grado de una celebración. Los santos lo traen; el de los días del
 *  tiempo se deduce de su lugar en la Tabla de los días litúrgicos. */
function gradoCal(m) {
  if (m.g) return m.g;
  const r = m.r || 99, t = m.t || '';
  if (r === 1) return 'Triduo pascual';
  if ((r === 2 || r === 6) && /^(Domingo|Segundo domingo)/i.test(t)) return 'Domingo';
  if (r <= 4) {
    if (/Ceniza/i.test(t)) return 'Feria privilegiada';
    if (/octava de Pascua/i.test(t)) return 'Octava de Pascua';
    if (/Santo\b|Semana Santa/i.test(t)) return 'Semana Santa';
    return 'Solemnidad';
  }
  if (r <= 8) return 'Fiesta';
  if (r === 9) {
    if (/octava/i.test(t)) return 'Octava de Navidad';
    if (/diciembre/i.test(t)) return 'Feria mayor de Adviento';
    return 'Feria de Cuaresma';
  }
  if (/Adviento/i.test(t)) return 'Feria de Adviento';
  if (/Pascua/i.test(t)) return 'Feria de Pascua';
  if (/enero|Epifan|Navidad/i.test(t)) return 'Feria de Navidad';
  return 'Feria';
}

/** La clase del grado, para el color de su rótulo. */
function claseGrado(g) {
  if (/^(Solemnidad|Triduo|Octava de Pascua|Conmemoración)/.test(g)) return 's';
  if (/^Fiesta/.test(g)) return 'f';
  if (/^Domingo/.test(g)) return 'd';
  if (g === 'Memoria') return 'm';
  if (g === 'Memoria libre') return 'ml';
  if (/privilegiada|mayor|Cuaresma|Semana Santa|Octava/.test(g)) return 'fp';
  return 'fe';
}

/** El nombre del día para el calendario: el de la celebración, salvo cuando
 *  el leccionario lo nombra por la misa («Misa del día»). */
function tituloCal(slug, m) {
  const d = E.diaDe.get(slug);
  if (/^Vigilia pascual/.test(m.t)) return 'Sábado santo · Vigilia pascual';
  if (/^Misa\b/.test(m.t)) {
    if (/Pascua/.test(m.t)) return 'Domingo de Pascua de la Resurrección del Señor';
    if (d && d._grp) return d._grp;
  }
  // «7 de enero — Lunes después de Epifanía»: lo que dice qué día es va
  // detrás; «Jueves Santo — Misa Crismal»: va delante
  const p = m.t.split(/\s+—\s+/);
  return p.length > 1 && /^\d+ de \w+$/.test(p[0]) ? p[1] : p[0];
}

function filaCal(iso, hoy) {
  const val = entradasDe(iso);
  const d = new Date(iso + 'T12:00:00');
  const ds = d.getDay();
  const abre = E.cfg.calAbre === 'horas' ? '#/h/' : '#/d/';
  const num = '<span class="cal-num">' + d.getDate() + '<small>'
    + DSEM[ds] + '</small></span>';
  if (!val) {
    return '<div class="cal-dia vacio">' + num + '<span class="cal-txt">'
      + '<span class="cal-t">—</span></span></div>';
  }
  // las que se celebran, sin repetir el día (Navidad trae tres misas)
  const vistas = new Set();
  const cs = [];
  let vigilia = null;
  for (const [slug, , m] of val.c) {
    if (m.z) continue;
    // la misa vespertina de la vigilia (Nochebuena) no es el día: el 24 es
    // feria de Adviento, y la Natividad empieza por la tarde
    if (/^Misa de la vigilia/.test(m.t) && val.c.length > 1) {
      const d = E.diaDe.get(slug);
      vigilia = d && d._grp ? d._grp : m.t;
      continue;
    }
    const t = tituloCal(slug, m);
    if (vistas.has(t)) continue;
    vistas.add(t);
    cs.push({ slug: slug, m: m, t: t, g: gradoCal(m) });
  }
  if (!cs.length) return '';
  const p = cs[0];
  // el azul de la Virgen, como al abrir el día: el libro dice blanco, pero
  // la costumbre —y en México la de Guadalupe sobre todas— lo quiere azul
  const color = (p.m.smv || esDeLaVirgen(p.t)) ? 'azul'
    : E.colorDe.get(p.slug) || 'neutro';
  // lo que encuentra el buscador: todo lo que se celebra o se puede
  // celebrar ese día, y lo que se omite, sin acentos
  const q = plano(cs.map((o) => o.t + ' ' + o.g).concat(
    (val.o || []).map((x) => x.t), vigilia ? [vigilia] : []).join(' · '));
  const h = ['<a class="cal-dia' + (ds === 0 ? ' domingo' : '')
    + (iso === hoy ? ' hoy' : '') + '"' + (iso === hoy ? ' id="cal-hoy"' : '')
    + ' href="' + abre + iso + '" data-color="' + color + '" data-q="'
    + esc(q) + '">', num,
    '<span class="cal-txt"><span class="cal-t">' + esc(p.t) + '</span>',
    '<span class="cal-g g-' + claseGrado(p.g) + '">'
    + esc(p.g) + '</span>'];
  // Lo que se puede elegir en vez de lo primero: en una memoria libre, las
  // otras memorias libres o la feria; en una feria privilegiada, la memoria
  // sólo como conmemoración. Una memoria obligatoria no deja elegir.
  if (p.g === 'Memoria libre') {
    const otras = cs.slice(1, 4).map((o) => o.t + ' · ' + o.g.toLowerCase());
    if (otras.length) {
      h.push('<span class="cal-o">o ' + otras.map(esc).join('; o ') + '</span>');
    }
  } else if (p.m.k === 't' && p.m.r === 9) {
    const cm = cs.slice(1).filter((o) => o.m.k === 's');
    if (cm.length) {
      h.push('<span class="cal-o">Conmemoración: ' + cm.map((o) =>
        esc(o.t)).join('; ') + '</span>');
    }
  }
  if (vigilia) {
    h.push('<span class="cal-o">Por la tarde, misa de la vigilia: '
      + esc(vigilia) + '</span>');
  }
  if (val.o && val.o.length) {
    h.push('<span class="cal-o omite">Se omite: ' + val.o.map((x) => esc(x.t)
      + (x.g ? ' (' + esc(x.g.toLowerCase()) + ')' : '')).join('; ') + '</span>');
  }
  h.push('</span></a>');
  return h.join('');
}

function verCalendario(anio) {
  E.vista = 'calendario';
  marcaBarra('calendario');
  const hoy = hoyISO();
  const [min, max] = E.cal.rango;
  anio = Math.min(max, Math.max(min, +anio || +hoy.slice(0, 4)));
  modoPanel('Calendario litúrgico');
  // el ciclo dominical y el año ferial cambian el primer domingo de Adviento
  const ciclos = [];
  for (const iso of [anio + '-01-01', anio + '-12-31']) {
    const a = anioDe(iso);
    if (a && !ciclos.some((c) => c.inicio === a.inicio)) ciclos.push(a);
  }
  const diaYMes = (iso) => {
    const d = new Date(iso + 'T12:00:00');
    return d.getDate() + ' de ' + MESES[d.getMonth()].toLowerCase();
  };
  const ciclo = ciclos.map((a, i) => (i ? 'desde el ' + diaYMes(a.inicio)
    + ': ' : (ciclos.length > 1 ? 'hasta el ' + diaYMes(suma(ciclos[1].inicio, -1)) + ': ' : ''))
    + 'ciclo ' + a.ciclo + ', año ' + a.ferial).join(' · ');
  const h = [
    '<div class="cal-cab">',
    '<div class="cal-anio">',
    anio > min ? '<button type="button" data-anio="' + (anio - 1)
      + '" aria-label="Año anterior">‹</button>' : '<span></span>',
    '<h2>' + anio + '</h2>',
    anio < max ? '<button type="button" data-anio="' + (anio + 1)
      + '" aria-label="Año siguiente">›</button>' : '<span></span>',
    '</div>',
    '<p class="cal-ciclo">' + esc(ciclo.charAt(0).toUpperCase() + ciclo.slice(1))
      + '</p>',
    '<label class="cal-busca">' + ICONO.buscar
      + '<input type="search" id="cal-q" autocomplete="off" '
      + 'enterkeyhint="search" spellcheck="false" '
      + 'placeholder="Buscar un santo o una fiesta" '
      + 'aria-label="Buscar una celebración en el calendario" value="'
      + esc(E.calQ) + '">'
      + '<button type="button" class="cal-borra" data-borra="1" '
      + 'aria-label="Borrar la búsqueda">' + ICONO.cerrar + '</button></label>',
    '<p class="cal-res" id="cal-res" aria-live="polite"></p>',
    '<div class="cal-ctl"><span class="cal-et">Al tocar un día, abrir</span>'
      + '<div class="alterna" role="group" aria-label="Al tocar un día, abrir">'
      + [['misa', 'Misa'], ['horas', 'Horas']].map(([v, t]) =>
        '<button type="button" data-abre="' + v + '" aria-pressed="'
        + (E.cfg.calAbre === v) + '">' + t + '</button>').join('')
      + '</div></div>',
    '<nav class="cal-meses" aria-label="Meses">' + MESES.map((m, i) =>
      '<button type="button" data-mes="' + i + '">' + m.slice(0, 3)
      + '</button>').join('') + '</nav>',
    '</div>'
  ];
  for (let mes = 0; mes < 12; mes++) {
    h.push('<section class="cal-mes" id="cal-mes-' + mes + '"><h3>'
      + MESES[mes] + ' <small>' + anio + '</small></h3>');
    const dias = new Date(anio, mes + 1, 0).getDate();
    for (let dia = 1; dia <= dias; dia++) {
      h.push(filaCal(anio + '-' + String(mes + 1).padStart(2, '0') + '-'
        + String(dia).padStart(2, '0'), hoy));
    }
    h.push('</section>');
  }
  h.push('<p class="aviso cal-nada" id="cal-nada" hidden></p>');
  h.push('<p class="pie cal-pie">Calendario general romano y latinoamericano, '
    + 'con la concurrencia resuelta por la Tabla de los días litúrgicos. '
    + '<a href="#/indice">Índice del leccionario</a> (formularios, apéndices, '
    + 'misas votivas y rituales).</p>');
  vista.innerHTML = h.join('');
  pintaBarraCal(anio, min, max);
  // los rótulos de mes se quedan pegados bajo la cabecera, que también lo está
  document.documentElement.style.setProperty('--alto-cabecera',
    $('#cabecera').offsetHeight + 'px');
  if (E.calQ) filtraCalendario(E.calQ);
  // quien ha tocado «Hoy» quiere hoy, no el renglón en que dejó este año
  if (E.calAHoy) { E.calAHoy = false; E.pos.calendario = null; }
  colocaPosicion(() => {
    const marcado = !E.calQ && document.getElementById('cal-hoy');
    if (!marcado) return false;
    marcado.scrollIntoView({ block: 'center' });
  });
  alDesplazarCalendario();
}

/* La cabecera del calendario se queda arriba al bajar por el año, pero
 * resumida: el año con sus flechas, los meses en una tira y la lupa. Ocupa
 * el sitio del título, que a esa altura ya no dice nada, de modo que la
 * cabecera no cambia de alto y la página no salta. */
function pintaBarraCal(anio, min, max) {
  const flecha = (a, dir) => (a < min || a > max)
    ? '<span class="mini-hueco"></span>'
    : '<button type="button" data-anio="' + a + '" aria-label="Año '
      + (dir < 0 ? 'anterior' : 'siguiente') + '">'
      + (dir < 0 ? ICONO.izq : ICONO.der) + '</button>';
  $('#cab-extra').innerHTML = '<div class="mini-cal" aria-label="Calendario '
    + anio + '">'
    + '<div class="mini-anio">' + flecha(anio - 1, -1) + '<span>' + anio
    + '</span>' + flecha(anio + 1, 1) + '</div>'
    + '<div class="mini-meses">' + MESES.map((m, i) => '<button type="button" '
      + 'data-mes="' + i + '" aria-label="' + m + '">' + m.slice(0, 3)
      + '</button>').join('') + '</div>'
    + '<button type="button" class="mini-lupa" data-lupa="1" '
    + 'aria-label="Buscar en el calendario">' + ICONO.buscar + '</button>'
    + '</div>';
}

/** Al bajar: se pega la barra resumida cuando la cabecera grande ya no se
 *  ve, y se marca en ella el mes que se está leyendo. */
let _desplazando = false;
function alDesplazarCalendario() {
  if (E.vista !== 'calendario' || _desplazando) return;
  _desplazando = true;
  requestAnimationFrame(() => {
    _desplazando = false;
    if (E.vista !== 'calendario') return;
    marcaHoyCalendario();
    const cab = document.querySelector('.cal-cab');
    const alto = $('#cabecera').offsetHeight;
    if (!cab) return;
    $('#cabecera').classList.toggle('cal-pegada',
      cab.getBoundingClientRect().bottom < alto);
    let mes = -1;
    document.querySelectorAll('.cal-mes').forEach((s, i) => {
      if (!s.hidden && s.getBoundingClientRect().top <= alto + 48) mes = i;
    });
    const tira = document.querySelector('.mini-meses');
    if (!tira) return;
    tira.querySelectorAll('button').forEach((b) => {
      const es = +b.dataset.mes === mes;
      if (es && !b.classList.contains('actual')) {
        // la tira se corre sola para que el mes se vea, sin mover la página
        const x = b.getBoundingClientRect().left - tira.getBoundingClientRect().left;
        tira.scrollLeft += x - (tira.clientWidth - b.offsetWidth) / 2;
      }
      b.classList.toggle('actual', es);
      if (es) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
    });
  });
}

/* El buscador del calendario: filtra el año que se ve, que es donde están
 * las fechas que importan. Ignora acentos y mayúsculas, y basta con que
 * estén todas las palabras («teresa jesus» encuentra las dos Teresas). */
let _temporizadorCal = null;
function filtraCalendario(q) {
  E.calQ = q;
  const palabras = plano(q.trim()).split(/\s+/).filter(Boolean);
  const activo = palabras.length > 0;
  let n = 0;
  document.querySelectorAll('.cal-mes').forEach((s) => {
    let visibles = 0;
    s.querySelectorAll('.cal-dia').forEach((a) => {
      const ok = !activo || (a.dataset.q
        && palabras.every((p) => a.dataset.q.includes(p)));
      a.hidden = !ok;
      if (ok && activo && a.dataset.q) visibles++;
    });
    s.hidden = activo && !visibles;
    n += visibles;
  });
  vista.classList.toggle('filtrando', activo);
  const res = $('#cal-res'), nada = $('#cal-nada');
  const anio = location.hash.split('/')[2] || hoyISO().slice(0, 4);
  if (res) {
    res.textContent = !activo ? '' : n === 1 ? 'Un día en ' + anio
      : n ? n + ' días en ' + anio : '';
  }
  if (nada) {
    nada.hidden = !activo || n > 0;
    nada.textContent = 'Nada con «' + q.trim() + '» en ' + anio + '. Prueba '
      + 'con una sola palabra del nombre, sin «san» ni «santa» («Francisco», '
      + '«Guadalupe», «Ángeles»).';
  }
}

function alEscribirCalendario(ev) {
  if (E.vista !== 'calendario' || ev.target.id !== 'cal-q') return;
  clearTimeout(_temporizadorCal);
  const v = ev.target.value;
  _temporizadorCal = setTimeout(() => {
    filtraCalendario(v);
    // los resultados empiezan bajo el buscador
    const cab = document.querySelector('.cal-cab');
    if (cab && window.scrollY > cab.offsetTop + cab.offsetHeight) {
      window.scrollTo(0, 0);
    }
    alDesplazarCalendario();
  }, 140);
}

function alTocarCalendario(ev) {
  if (E.vista !== 'calendario') return;
  const b = ev.target.closest('button');
  if (!b) return;
  if (b.dataset.anio) {
    location.hash = '#/calendario/' + b.dataset.anio;
  } else if (b.dataset.abre) {
    E.cfg.calAbre = b.dataset.abre;
    guardaCfg();
    const y = window.scrollY;
    verCalendario(location.hash.split('/')[2]);
    window.scrollTo(0, y);
  } else if (b.dataset.mes) {
    if (E.calQ) {                      // un mes entero: fuera el filtro
      const q = $('#cal-q');
      if (q) q.value = '';
      filtraCalendario('');
    }
    const s = document.getElementById('cal-mes-' + b.dataset.mes);
    if (s) s.scrollIntoView({ block: 'start', behavior: suave() });
  } else if (b.dataset.lupa) {
    window.scrollTo({ top: 0, behavior: suave() });
    const q = $('#cal-q');
    if (q) q.focus({ preventScroll: true });
  } else if (b.dataset.borra) {
    const q = $('#cal-q');
    q.value = '';
    filtraCalendario('');
    q.focus();
  }
}

/** Movimiento suave, salvo para quien ha pedido menos movimiento. */
function suave() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ? 'auto' : 'smooth';
}

function construyeBusqueda() {
  if (E.busqueda) return E.busqueda;
  const filas = [];
  for (const [clave, lects] of Object.entries(E.lecturas.bloques)) {
    const dia = E.diaDeClave.get(clave);
    if (!dia) continue;
    const bloque = Math.max(0, dia.b.findIndex((b) => b.k === clave));
    for (const l of lects) {
      // en castellano hay lecturas sin texto —las que el misalito no imprimió
      // en nueve años—, y van sin tramos: no se indexan, pero su cita sí
      // los renglones del salmo se deshacen para buscar: lo que se teclea
      // es una frase seguida, y el corte de renglón cae en mitad de ella
      const t = (l.g || []).map((tr) => tr.map((v) => v[1]).join(' '))
        .join(' ').replace(/\n/g, ' ');
      filas.push({ dia: dia, bloque: bloque, cita: l.c, texto: t,
        plano: plano(t), planoCita: plano(l.c + ' ' + (l.q || '')) });
    }
  }
  E.busqueda = filas;
  return filas;
}

function verBusqueda(q) {
  E.vista = 'buscar';
  // se llega desde el índice, que cuelga del calendario
  marcaBarra('calendario');
  modoPanel('Buscar en ' + lengua());
  vista.innerHTML = '<input class="campo" id="q" type="search" '
    + 'placeholder="' + (E.cfg.fuente === 'es' ? 'Palabra o cita (Is 2,1)'
      : 'Palabra latina o cita (Is 2,1)') + '" value="' + esc(q || '')
    + '" autocomplete="off"><div id="res"></div>';
  const campo = $('#q');
  let temporizador = null;
  campo.addEventListener('input', () => {
    clearTimeout(temporizador);
    temporizador = setTimeout(() => {
      const v = campo.value.trim();
      // se guarda en la URL para poder volver, pero sin repintar la vista:
      // repintarla arrancaría el foco del campo en cada tecla
      const destino = '#/buscar/' + encodeURIComponent(v);
      if (location.hash !== destino) {
        E.ignoraHash = true;
        location.replace(destino);
      }
      pintaResultados(v);
    }, 220);
  });
  pintaResultados(q || '');
  if (!q) campo.focus();
}

function pintaResultados(q) {
  const caja = $('#res');
  if (!caja) return;
  if (q.length < 2) {
    caja.innerHTML = '<p class="aviso">Escribe al menos dos letras. La '
      + 'búsqueda ignora acentos y desata æ/œ, así que «quaesumus» encuentra '
      + '«quǽsumus».</p>';
    return;
  }
  const p = plano(q);
  // «Salmo 121» no es subcadena de «Sal 121»: cuando la frase entera no
  // aparece, basta con que todas sus palabras estén en la cita, que es un
  // campo corto y por tanto no se dispara de falsos positivos.
  const palabras = p.split(/\s+/).filter(Boolean);
  const porPalabras = palabras.length > 1;
  const filas = construyeBusqueda();
  const hallados = [];
  const porCita = [];
  for (const f of filas) {
    const k = f.plano.indexOf(p);
    if (k >= 0) hallados.push([f, k]);
    else if (f.planoCita.indexOf(p) >= 0) porCita.push([f, -1]);
    else if (porPalabras && palabras.every((t) => f.planoCita.includes(t))) {
      porCita.push([f, -1]);
    }
    if (hallados.length + porCita.length >= 300) break;
  }
  hallados.push(...porCita);
  if (!hallados.length) {
    caja.innerHTML = '<p class="aviso">Nada con «' + esc(q) + '».</p>';
    return;
  }
  caja.innerHTML = '<p class="aviso">' + hallados.length
    + (hallados.length === 300 ? '+' : '') + ' lecturas.</p>'
    + hallados.map(([f, k]) => {
      let frag;
      if (k < 0) {                       // el hallazgo está en la cita
        frag = esc(tx(f.texto.slice(0, 130))) + '…';
      } else {
        // del texto llano al acentuado: la posición no se traslada sola
        const [, pos] = planoConMapa(f.texto);
        const a = pos[k], b = pos[k + p.length];
        const desde = Math.max(0, a - 45);
        frag = (desde ? '…' : '')
          + esc(tx(f.texto.slice(desde, a)))
          + '<mark>' + esc(tx(f.texto.slice(a, b))) + '</mark>'
          + esc(tx(f.texto.slice(b, b + 90))) + '…';
      }
      return '<a class="resultado" href="#/f/'
        + encodeURIComponent(f.dia.s) + '/' + f.bloque + '">'
        + '<span class="donde">' + esc(f.dia.t) + ' · ' + esc(f.cita)
        + '</span><span class="frag">' + frag + '</span></a>';
    }).join('');
}

/* La muestra de Ajustes: un trozo de salmo y otro de lectura, con las
 * mismas clases que el oficio de verdad —`en-verso` con sangría francesa,
 * `prosa` justificada y partida— de modo que lo que se ve es exactamente lo
 * que se verá rezando, y no una imitación que podría mentir. La lectura es
 * de las más largas que hay en una lectura breve, para que el justificado
 * tenga renglones de sobra donde lucirse.
 *
 * Y como el formato se puede decir sección por sección, cada trozo lleva
 * además la clase de su grupo: el salmo, la del salmo; la lectura, la de la
 * lectura. Así la muestra de cada pestaña enseña su propio formato. */
const LN_M = (t, cl) => '<span class="ln' + (cl ? ' ' + cl : '') + '">'
  + t + '</span>';
const RUB_M = (t) => '<b class="rub">' + esc(t) + '</b>';

const PROSA_M = 'Hermanos: Estad siempre alegres en el Señor; os lo repito, '
  + 'estad alegres. Que vuestra mesura la conozcan todos los hombres. El '
  + 'Señor está cerca. Nada os preocupe; sino que, en toda ocasión, en la '
  + 'oración y en la súplica, con acción de gracias, vuestras peticiones '
  + 'sean presentadas a Dios.';

function muestraVerso(cl) {
  return '<section class="hora-sec en-verso' + cl + '">'
    + '<p class="estrofa-h">'
    + LN_M(RUB_M('Ant.') + ' ' + esc('El Señor es mi pastor') + ' ' + CRUZ,
      'sigla')
    + '</p><p class="estrofa-h">'
    + LN_M(RUB_M('SALMO 22') + esc('   El buen pastor'), 'tit')
    + LN_M(esc('El Señor es mi pastor, nada me falta:'))
    + LN_M(CRUZ + ' ' + esc('en verdes praderas me hace recostar;'))
    + LN_M(esc('me conduce hacia fuentes tranquilas'))
    + LN_M(esc('y repara mis fuerzas.'))
    + '</p></section>';
}

function muestraProsa(cl, rot) {
  return '<section class="hora-sec prosa' + cl + '">'
    + (rot ? '<div class="sec-cab"><h2 class="rotulo">' + esc(rot)
      + '</h2></div>' : '')
    + '<p class="estrofa-h">' + LN_M(esc(PROSA_M)) + '</p></section>';
}

function muestraFormato() {
  return '<div class="muestra" aria-hidden="true">'
    + muestraVerso(claseFmt('salmos'))
    + muestraProsa(claseFmt('lecturas'), 'Lectura breve')
    + '</div>';
}

/** La muestra de un grupo, con su clase puesta: cada pestaña enseña su
 *  propio formato y no una imitación del general. */
function muestraGrupo(g, forma) {
  const cl = claseFmt(g);
  const caja = (h) => '<div class="muestra chica" aria-hidden="true">' + h
    + '</div>';
  if (forma === 'verso') return caja(muestraVerso(cl));
  if (forma === 'prosa') return caja(muestraProsa(cl, ''));
  if (forma === 'ant') {
    return caja('<section class="lect' + cl + '">'
      + '<p class="antifona">℟. '
      + esc('El Señor es mi pastor, nada me falta.') + '</p>'
      + '<p class="texto">' + esc('Cantad al Señor un cántico nuevo, '
        + 'porque ha hecho maravillas.') + '</p></section>');
  }
  if (forma === 'preces') {
    return caja('<section class="hora-sec prosa' + cl + '">'
      + '<p class="estrofa-h">'
      + LN_M(RUB_M('—') + ' ' + esc('Para que tu Iglesia dé testimonio de '
        + 'tu amor delante de todos los hombres, te rogamos, Señor.'))
      + LN_M(RUB_M('R.') + ' ' + esc('Escúchanos, Señor.'), 'prez-r')
      + '</p></section>');
  }
  // el Ordinario: su rúbrica y lo que se reza, con la sangría del Misal
  return caja('<section class="hora-sec misa-sec' + cl + '">'
    + '<p class="ordo-p ordo-rub">'
    + LN_M(esc('El sacerdote, con las manos juntas, prosigue:')) + '</p>'
    + '<p class="ordo-p">'
    + LN_M(esc('Santo, Santo, Santo es el Señor, Dios del universo.'))
    + LN_M(esc('Llenos están el cielo y la tierra de tu gloria.'))
    + '</p></section>');
}

/* ------------------------------------------- el interlineado, al paso
 * El renglón no tiene cuatro medidas: tiene todas las de en medio, y la que
 * se busca no se sabe de antemano —depende del cuerpo de la letra, de la
 * fuente que el teléfono sirva y de la vista de quien lee—. Así que no es
 * una lista de nombres sino un número: menos, la cifra y más, y la muestra
 * justo encima para ver el renglón mientras se aprieta.
 *
 * `grupo` es la sección cuando el mando es de una sección, y entonces el
 * número puede estar sin decir: se enseña el del general entre paréntesis y
 * en gris —es prestado— y el primer toque parte de ahí.
 */
function pasoInterlinea(grupo) {
  const propio = grupo
    ? (((E.cfg.fmt || {})[grupo] || {}).interlinea || 0) : 0;
  const v = propio || E.cfg.interlinea;
  const boton = (d, rot) => '<button type="button" data-paso="' + d + '"'
    + (grupo ? ' data-grupo="' + grupo + '"' : '')
    + ' aria-label="' + rot + ' interlineado"'
    + ((d < 0 ? v <= RENGLON_MIN : v >= RENGLON_MAX) ? ' disabled' : '')
    + '>' + (d < 0 ? '−' : '+') + '</button>';
  return '<div class="paso" role="group" aria-label="Interlineado"'
    + (grupo ? ' data-grupo="' + grupo + '"' : '') + '>'
    + boton(-RENGLON_PASO, 'Menos')
    + '<span class="cifra' + (grupo && !propio ? ' heredada' : '')
    + '" aria-live="polite">' + cifraRenglon(v, !!grupo && !propio)
    + '</span>'
    + boton(RENGLON_PASO, 'Más') + '</div>';
}

/** El mando, al día: la cifra, los dos topes y el botón que devuelve la
 *  sección al general. Se toca lo que cambia y no se repinta Ajustes, que
 *  cerraría la pestaña y dejaría al dedo buscando el botón. */
function refrescaPaso(grupo) {
  const caja = document.querySelector(grupo
    ? '.paso[data-grupo="' + grupo + '"]' : '.paso:not([data-grupo])');
  if (!caja) return;
  const propio = grupo
    ? (((E.cfg.fmt || {})[grupo] || {}).interlinea || 0) : 0;
  const v = propio || E.cfg.interlinea;
  const prestado = !!grupo && !propio;
  const c = caja.querySelector('.cifra');
  c.textContent = cifraRenglon(v, prestado);
  c.classList.toggle('heredada', prestado);
  caja.querySelectorAll('[data-paso]').forEach((b) => {
    b.disabled = Number(b.dataset.paso) < 0 ? v <= RENGLON_MIN
      : v >= RENGLON_MAX;
  });
  const vg = document.querySelector('.vuelve-general[data-grupo="'
    + grupo + '"]');
  if (vg) vg.disabled = !propio;
}

/** Todos los mandos a la vez: al mover el general se mueve también la cifra
 *  prestada de las secciones que no dicen nada. */
function refrescaPasos() {
  refrescaPaso('');
  for (const g of GRUPO_FMT) refrescaPaso(g[0]);
}

/* Un toque en «menos» o en «más» mueve el número cinco centésimas; «Igual
 * que todas» borra lo que la sección decía, y entonces vuelve a seguir al
 * general. Lo que se ve cambia en el sitio —la muestra está encima— y
 * Ajustes no se repinta. */
function alTocarPaso(ev) {
  const b = ev.target.closest('[data-paso], .vuelve-general');
  if (!b || E.vista !== 'ajustes') return;
  const grupo = b.dataset.grupo || '';
  const propio = grupo
    ? (((E.cfg.fmt || {})[grupo] || {}).interlinea || 0) : 0;
  const base = propio || E.cfg.interlinea;
  let v = 0;
  if (b.dataset.paso) {
    v = Math.max(RENGLON_MIN,
      Math.min(RENGLON_MAX, base + Number(b.dataset.paso)));
    if (v === base && (propio || !grupo)) return;   // ya estaba en el tope
  } else if (!propio) {
    return;                            // no decía nada: nada que deshacer
  }
  if (grupo) {
    const f = Object.assign({}, (E.cfg.fmt || {})[grupo]);
    if (v) f.interlinea = v; else delete f.interlinea;
    const fmt = Object.assign({}, E.cfg.fmt);
    fmt[grupo] = f;
    E.cfg.fmt = fmt;
    guardaCfg();
    aplicaFormatoSecs();
  } else {
    E.cfg.interlinea = v;
    guardaCfg();
    aplicaCfg();
  }
  refrescaPasos();
  refrescaResumenes();
}

/* Una pestaña por sección, con su muestra y sus tres mandos. «Igual que
 * todas» no guarda nada: es la ausencia de valor, y entonces manda el
 * formato general. */
function bloqueFmt(g) {
  // una tira por campo, con «igual que todas» delante: es lo que vale
  // mientras la sección no diga nada, y así se ve que es lo que vale
  const tiraFmt = (campo, etiqueta, ops) => {
    const v = (((E.cfg.fmt || {})[g[0]] || {})[campo]) || '';
    return '<div class="ajuste apilado" role="radiogroup" aria-label="'
      + etiqueta + '"><span class="eti">' + etiqueta + '</span>'
      + '<div class="tira">' + ops.map(([x, t]) => '<label><input '
        + 'type="radio" name="aj-f-' + g[0] + '-' + campo + '" data-fmt="'
        + g[0] + '" data-campo="' + campo + '" value="' + x + '"'
        + (v === x ? ' checked' : '') + '><span>' + t + '</span></label>')
        .join('') + '</div></div>';
  };
  return '<details class="fmt-grupo"><summary>' + esc(g[1]) + '</summary>'
    + '<div class="fmt-cuerpo"><p class="pista-g">' + esc(g[2]) + '</p>'
    + muestraGrupo(g[0], g[3])
    + tiraFmt('justifica', 'Alineación', [['', 'Igual que todas'],
      ['si', 'Justificado'], ['no', 'A la izquierda']])
    + '<div class="ajuste apilado"><span class="eti">Interlineado</span>'
    + '<div class="mandos-paso">' + pasoInterlinea(g[0])
    + '<button type="button" class="vuelve-general" data-grupo="' + g[0]
    + '"' + ((((E.cfg.fmt || {})[g[0]] || {}).interlinea) ? '' : ' disabled')
    + '>Igual que todas</button></div></div>'
    + tiraFmt('particion', 'Partir las palabras', [['', 'Igual que todas'],
      ['si', 'Sí'], ['no', 'No']])
    + '</div></details>';
}

/* La lista de piezas del modo propio: casillas en el orden del formulario,
 * las del Ordinario dichas, que son las que no cambian de un día para otro
 * y casi todo el bulto. El rótulo es el mismo que llevará la sección al
 * pintarse, para que se reconozca lo que se marca. */
function piezasDeLaMisa() {
  const puestas = piezasPuestas() || [];
  return '<div class="ajuste apilado piezas"><span class="eti">Las piezas</span>'
    + '<p class="pista">En el orden de la misa. El Gloria y la profesión '
    + 'de fe salen sólo los días que el Misal los manda, aunque aquí estén '
    + 'marcados: eso lo dice el formulario del día y no se toca desde '
    + 'aquí.</p><div class="casillas">'
    + MISA_PIEZAS.map(([id, rot, deOrdo]) =>
      '<label class="casilla"><input type="checkbox" data-pieza="' + esc(id)
      + '"' + (puestas.indexOf(id) >= 0 ? ' checked' : '') + '><span>'
      + esc(rot) + (deOrdo ? '<em>del Ordinario</em>' : '')
      + '</span></label>').join('')
    + '</div></div>';
}

/* Qué pestaña de Ajustes estaba abierta. La vista se rehace entera al
 * cambiar la versión o el modo de la misa, y una pestaña que se cierra sola
 * deja al dedo buscando dónde estaba. Se recuerda para ese repintado y se
 * gasta en él: al volver a Ajustes manda otra vez la de siempre. */
let _ajustesAbiertas = null;

function recuerdaAjustes() {
  const t = {};
  document.querySelectorAll('.ajustes-sec').forEach((d) => {
    t[d.dataset.sec] = d.open;
  });
  _ajustesAbiertas = t;
}

/* ------------------------------------------------- los mandos de Ajustes
 * Cada ajuste lleva el mando que le va a lo que se elige, y no una lista
 * desplegable para todo: la lista esconde las opciones hasta que se abre, y
 * lo que aquí se elige se entiende mejor viéndolo.
 *
 *  · sí o no: un interruptor, que se lee de lejos.
 *  · dos, tres o cuatro opciones cortas: una tira, todas a la vista.
 *  · opciones que hay que explicar —la versión, qué se enseña de la misa,
 *    la voz—: una tarjeta cada una, con lo que trae.
 *  · la letra, el papel y el color: la muestra misma, que es lo que se
 *    elige.
 *  · las listas largas —las voces del teléfono—: la lista de siempre.
 *
 * Todos van con el prefijo `aj-` y los oye `alCambiarAjuste`. El
 * interruptor dice qué vale encendido y qué apagado (`data-si`, `data-no`),
 * y las opciones de una tira o de unas tarjetas dicen de qué ajuste son
 * (`data-aj`): son varias, y no pueden llevar todas el mismo `id`. */

/** Las opciones con nombre, para los mandos y para el resumen que cada
 *  pestaña lleva bajo su título. El tercer campo, donde lo hay, es lo que
 *  trae esa opción, y va dentro de su tarjeta. */
const AJ_OPS = {
  fuente: [
    ['clementina', 'Vulgata Clementina', 'La Vulgata de siempre, con su '
      + '<i>j</i> y sus ligaduras, y la fórmula con que el leccionario '
      + 'presenta cada lectura.'],
    ['nova', 'Nova Vulgata', 'El latín de los libros litúrgicos vigentes. '
      + 'Numera los salmos a la hebrea, y la cita dice entre corchetes dónde '
      + 'queda el salmo en ella.'],
    ['lect1977', 'Misal con lecturas · Roma, 1977', 'La Nova en el Nuevo '
      + 'Testamento y en los salmos, y la Clementina en el Antiguo: es lo '
      + 'que aquel libro lee, y de él se toma la decisión, no la letra. '
      + 'Suyos son el íncipit («In illo témpore», «Fratres») y la fórmula; '
      + 'el salmo en estrofas y renglones, como él lo imprime; y la '
      + 'aclamación antes del Evangelio, que en Cuaresma no es el Allelúia '
      + 'sino el «Versus ante Evangelium».'],
    ['es', 'Castellano · misalito de México', 'La traducción litúrgica '
      + 'aprobada para México, cosechada del misalito mensual de 2018 a '
      + '2026: dos de cada tres lecturas la tienen, y lo que no se imprimió '
      + 'nunca lo dice en su sitio.'],
    ['bi', 'Bilingüe · latín y castellano', 'El castellano enfrentado a uno '
      + 'de los tres latines, el que se diga aquí debajo: en el teléfono, '
      + 'uno encima de otro; en una pantalla ancha, a dos columnas.']
  ],
  latinBi: [['clementina', 'Clementina'], ['nova', 'Nova Vulgata'],
    ['lect1977', 'Misal de 1977']],
  misaVer: [
    ['todo', 'Todo, en el orden de la misa', 'El formulario entero, con el '
      + 'Ordinario intercalado donde va.'],
    ['breve', 'Lo breve: lo que cambia y se dice', 'Antífona de entrada, el '
      + 'Gloria los días que lo lleva, la colecta, las lecturas con su salmo '
      + 'y su aclamación, la oración de los fieles, la de las ofrendas, la '
      + 'antífona de comunión y la oración después de la comunión.'],
    ['propio', 'Lo que yo elija', 'Una casilla por pieza, en el orden de la '
      + 'misa. La lista empieza por lo que se estuviera viendo.']
  ],
  ordinario: [['plegado', 'Plegado'], ['abierto', 'Abierto'],
    ['no', 'Sin él']],
  letra: [['serif', 'De libro'], ['garamond', 'Garamond'],
    ['times', 'Times New Roman'], ['pluma', 'Alegreya'],
    ['sans', 'De pantalla']],
  tema: [['auto', 'Según el teléfono'], ['claro', 'Claro'],
    ['sepia', 'Sepia'], ['oscuro', 'Oscuro'], ['noche', 'De noche']],
  color: [['dia', 'El del día'], ['verde', 'Verde'], ['rojo', 'Rojo'],
    ['morado', 'Morado'], ['blanco', 'Dorado'], ['azul', 'Azul'],
    ['neutro', 'Granate']],
  medida: [['normal', 'Estrecha, como un libro'],
    ['ancha', 'Toda la pantalla']],
  inicio: [['menu', 'Preguntar'], ['misa', 'La misa'],
    ['horas', 'Las horas']],
  epifania: [['domingo', 'Domingo entre el 2 y el 8'],
    ['6enero', 'Siempre el 6 de enero']],
  ascension: [['domingo', 'Trasladada al domingo'],
    ['jueves', 'Jueves, a los 40 días']],
  corpus: [['jueves', 'Jueves, como en México'], ['domingo', 'Trasladado al domingo']],
  memorias: [
    ['santo', 'Las del santo', 'Lo que pone la Tabla de los días '
      + 'litúrgicos, que deja la memoria por encima de la feria.'],
    ['feria', 'La lectura continua de la feria', 'Lo que manda el Ordo '
      + 'lectionum Missae (n. 82), salvo que el santo tenga lecturas '
      + 'propias.']
  ],
  hLibre: [['santo', 'El oficio del santo'], ['feria', 'El de la feria']],
  hComun: [['comun', 'Del común'], ['dia', 'Del día']],
  vozMotor: [
    ['sistema', 'La del teléfono', 'Viene con el sistema y habla sin '
      + 'conexión. Lee bien, pero es voz de máquina.'],
    ['piper', 'Piper · neuronal, en el teléfono', 'Suena a persona. Se baja '
      + 'una vez, vive en el teléfono y habla sin conexión y sin cuenta.']
  ],
  vozVel: [[85, 'Despacio'], [100, 'Normal'], [115, 'Deprisa'],
    [130, 'Muy deprisa']],
  vozPausa: [['corta', 'Poco'], ['normal', 'Normal'], ['larga', 'Mucho']],
  devoVista: [
    ['sereno', 'Índice sereno', 'El índice con poca tinta: los capítulos en '
      + 'cuatro grupos, cada grupo en su caja, y arriba el camino de dónde se '
      + 'está.'],
    ['mosaico', 'Mosaico', 'Una tesela con su icono por capítulo, de un color '
      + 'por grupo. Dentro, las secciones en pestañas.'],
    ['arbol', 'Árbol plegable', 'Todo en una página: cada capítulo se abre en '
      + 'su sitio, y su nombre se queda arriba mientras se baja por él.'],
    ['hoy', 'Para hoy', 'Empieza por lo de este momento —la hora del día, el '
      + 'día de la semana, el tiempo o el mes—; debajo, las de siempre y el '
      + 'índice entero.'],
    ['clasica', 'La primera', 'El índice de los capítulos con su número, lo '
      + 'que es cada oración en rojo en su fila y los filtros a la vista.']
  ],
  devoFormato: [
    ['misal', 'Misal', 'Capitular roja al empezar, ℣ y ℟ de imprenta y los '
      + 'rótulos centrados entre filetes, como un libro de altar.'],
    ['breviario', 'Breviario', 'La letra de la Liturgia de las Horas de la '
      + 'app: «V.» y «R.» en rojo, sin capitular, y los títulos en rojo a la '
      + 'izquierda.']
  ],
  parvoColor: [
    ['azul', 'Azul', 'El de la Virgen, como en las Horas sus fiestas y sus '
      + 'memorias.'],
    ['neutro', 'El de Ajustes', 'El mismo que Ajustes y el devocionario: '
      + 'granate con papel claro y caoba con oscuro, o el tono que le hayas '
      + 'puesto.']
  ]
};

function nombreOp(id, v) {
  const o = (AJ_OPS[id] || []).find((x) => String(x[0]) === String(v));
  return o ? o[1] : '';
}

/* El icono de cada pestaña, del mismo juego de trazo que los de la barra:
 * el renglón, el papel a medias, los dos bocadillos de las dos lenguas, la
 * lista con sus marcas, el reloj, el altavoz, el calendario y la puerta. */
const ICONO_AJ = {
  formato: svg('<path d="M4 6.5h16M4 10.5h16M4 14.5h16M4 18.5h9.5"/>'),
  aspecto: svg('<circle cx="12" cy="12" r="8"/>'
    + '<path d="M12 4a8 8 0 0 0 0 16Z" fill="currentColor"/>'),
  lengua: svg('<path d="M4.5 5.5h9.5v7H9l-3.2 2.7v-2.7H4.5z"/>'
    + '<path d="M14 9.5h5.5v7h-1.3v2.7L15 16.5h-4.5v-2"/>'),
  misa: svg('<path d="M9.5 7H20M9.5 12H20M9.5 17H20"/>'
    + '<path d="m3.8 7 1.1 1.1L7 6M3.8 12l1.1 1.1L7 11M3.8 17l1.1 1.1L7 16"/>'),
  horas: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  calendario: svg('<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/>'
    + '<path d="M3.5 10h17M8 3v4M16 3v4"/>'),
  abrir: svg('<path d="M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 '
    + '1.5H14"/><path d="M4 12h10M10.5 8.5 14 12l-3.5 3.5"/>')
};

/** Lo que cada pestaña tiene puesto, en un renglón bajo su título: así se
 *  ve sin abrirla, y se aprende qué hay dentro antes de ir a buscarlo. */
function resumenAjustes(k) {
  const c = E.cfg;
  const junta = (xs) => xs.filter(Boolean).join(' · ');
  if (k === 'formato') {
    return junta([c.tam + ' %', 'renglón ' + cifraRenglon(c.interlinea),
      c.justifica === 'si' ? 'justificado' : 'a la izquierda',
      c.fmtUno === 'si' ? '' : 'cada sección el suyo']);
  }
  if (k === 'aspecto') {
    return junta([nombreOp('letra', c.letra),
      { auto: 'papel según el teléfono', claro: 'papel claro',
        sepia: 'papel sepia', oscuro: 'papel oscuro',
        noche: 'de noche' }[c.tema],
      c.color === 'dia' ? 'el color del día'
        : 'color ' + nombreOp('color', c.color).toLowerCase()
          + (tonoPuesto(c.color, 'claro') !== tonoDeFabrica(c.color, 'claro')
            ? ' ' + tonoPuesto(c.color, 'claro')[0].toLowerCase() : '')]);
  }
  if (k === 'lengua') {
    const latin = { clementina: 'la Clementina', nova: 'la Nova',
      lect1977: 'el Misal de 1977' };
    return junta([c.fuente === 'bi'
      ? 'Bilingüe, con ' + (latin[c.latinBi] || 'la Clementina')
      : nombreOp('fuente', c.fuente).split(' · ')[0],
    c.acentos ? 'con acentos' : 'sin acentos',
    c.numeros ? 'con versículos' : 'sin versículos']);
  }
  if (k === 'misa') {
    if (c.misaVer === 'breve') return 'Lo breve: lo que cambia y se dice';
    if (c.misaVer === 'propio') {
      const n = (piezasPuestas() || []).length;
      return 'Lo que yo elija · ' + n + (n === 1 ? ' pieza' : ' piezas');
    }
    return 'Todo · ' + ({ abierto: 'el Ordinario abierto',
      no: 'sin el Ordinario' }[c.ordinario] || 'el Ordinario plegado');
  }
  if (k === 'horas') {
    return junta([c.hLibre === 'feria' ? 'La feria en las memorias libres'
      : 'El santo en las memorias libres',
    c.hComun === 'dia' ? 'lo no propio, del día' : 'lo no propio, del común']);
  }
  if (k === 'voz') {
    return junta([c.vozMotor === 'piper' ? 'Piper' : 'La voz del teléfono',
      nombreOp('vozVel', c.vozVel).toLowerCase(),
    c.vozSigue === 'si' ? 'sigue con la hora siguiente' : '']);
  }
  if (k === 'calendario') {
    const dom = ['epifania', 'ascension', 'corpus']
      .filter((x) => c[x] === 'domingo').length;
    return junta([dom === 3 ? 'Epifanía, Ascensión y Corpus, en domingo'
      : junta([c.epifania === 'domingo' ? 'Epifanía en domingo'
        : 'Epifanía el 6 de enero',
      c.ascension === 'domingo' ? 'Ascensión en domingo'
        : 'Ascensión en jueves',
      c.corpus === 'domingo' ? 'Corpus en domingo' : 'Corpus en jueves']),
    c.memorias === 'feria' ? 'en las memorias, la feria'
      : 'en las memorias, el santo']);
  }
  if (k === 'devocionario') {
    return junta([nombreOp('devoVista', c.devoVista),
      'oración de ' + nombreOp('devoFormato', c.devoFormato).toLowerCase(),
      c.parvoColor === 'neutro' ? 'Oficio parvo del color de Ajustes'
        : 'Oficio parvo en azul',
      c.parvoRubricas === 'no' ? 'sin rúbricas' : '']);
  }
  if (k === 'abrir') {
    return { misa: 'Abre la misa de hoy',
      horas: 'Abre la hora que toca' }[c.inicio] || 'Pregunta qué libro abrir';
  }
  return '';
}

/** El resumen, al día: se toca un ajuste y cambia el renglón de su
 *  pestaña sin repintar nada más. Y con él, el botón de restablecer, que
 *  sólo está vivo mientras haya algo distinto de lo de fábrica. */
function refrescaResumenes() {
  document.querySelectorAll('.ajustes-sec[data-clave]').forEach((d) => {
    const r = d.querySelector('.aj-resumen');
    if (r) r.textContent = resumenAjustes(d.dataset.clave);
    const b = d.querySelector('[data-restablece]');
    if (b) b.disabled = deFabrica(d.dataset.clave);
  });
}

/* -------------------------------------------- restablecer una pestaña
 * Al pie de cada pestaña, un botón que la deja como viene de fábrica: todo
 * lo que se elige en ella, también lo que no se ve —el formato de cada
 * sección, los tonos afinados, las piezas de la misa—, y nada de las
 * demás. Lo que se elige fuera de Ajustes —qué abre el calendario, la
 * antífona final— no es de ninguna pestaña y no se toca. */
const AJ_SECCION = {
  formato: ['tam', 'fmtUno', 'fmt', 'interlinea', 'justifica', 'particion',
    'cruces', 'medida'],
  aspecto: ['letra', 'tema', 'color', 'tonos', 'despierto'],
  voz: ['vozMotor', 'voz', 'vozPiper', 'vozVel', 'vozRotulos', 'vozPausa',
    'vozSigue'],
  lengua: ['fuente', 'latinBi', 'acentos', 'numeros'],
  misa: ['misaVer', 'misaSecs', 'ordinario'],
  horas: ['hLibre', 'hComun', 'carril', 'gestos', 'rezadas'],
  devocionario: ['devoVista', 'devoFormato', 'parvoColor', 'parvoRubricas'],
  calendario: ['epifania', 'ascension', 'corpus', 'memorias'],
  abrir: ['inicio']
};

/** Si la pestaña tiene ya todo como de fábrica. Se compara en JSON porque
 *  hay tablas —`fmt`, `tonos`— y una lista, la de las piezas. */
function deFabrica(clave) {
  return (AJ_SECCION[clave] || []).every((k) =>
    JSON.stringify(E.cfg[k]) === JSON.stringify(POR_OMISION[k]));
}

function botonRestablecer(clave) {
  return '<div class="aj-restablece"><button type="button" '
    + 'class="restablece" data-restablece="' + clave + '"'
    + (deFabrica(clave) ? ' disabled' : '') + '>Restablecer valores'
    + '</button></div>';
}

/* Un toque perdido al bajar por la pestaña no ha de borrar los tonos
 * afinados uno a uno: el primero pregunta, en el botón mismo, y el segundo
 * restablece. Si no llega el segundo, el botón vuelve a lo que era. */
const RESTABLECE = 'Restablecer valores';

function alRestablecer(ev) {
  const b = ev.target.closest('[data-restablece]');
  if (!b || b.disabled || E.vista !== 'ajustes') return;
  if (!b.classList.contains('seguro')) {
    b.classList.add('seguro');
    b.textContent = 'Toca otra vez para restablecer';
    setTimeout(() => {
      b.classList.remove('seguro');
      b.textContent = RESTABLECE;
    }, 4000);
    return;
  }
  restableceSeccion(b.dataset.restablece);
}

/** La pestaña, a lo de fábrica, y Ajustes repintado con ella abierta y el
 *  botón donde estaba, bajo el dedo: lo que cambia por encima —las
 *  secciones del formato que se van, la lista de las piezas— no ha de
 *  mover la página. Si cambia la versión, se cargan sus lecturas. */
async function restableceSeccion(clave) {
  const ojo = vista.querySelector('[data-restablece="' + clave + '"]');
  const y = ojo ? ojo.getBoundingClientRect().top : 0;
  const version = E.cfg.fuente + '|' + E.cfg.latinBi;
  AJ_SECCION[clave].forEach((k) => {
    E.cfg[k] = JSON.parse(JSON.stringify(POR_OMISION[k]));
  });
  guardaCfg();
  aplicaCfg();
  PIPER.prueba = null;
  _tonoAbierto = null;
  recuerdaAjustes();
  if (E.cfg.fuente + '|' + E.cfg.latinBi !== version) {
    vista.innerHTML = '<p class="aviso">Cambiando de versión…</p>';
    await cargaLecturas(E.cfg.fuente);
  }
  verAjustes();
  const n = vista.querySelector('[data-restablece="' + clave + '"]');
  if (n) window.scrollBy(0, n.getBoundingClientRect().top - y);
}

/* La paleta del color: debajo de las pastillas, la del que se haya
 * elegido —o, con «El del día», la del que se quiera afinar, que se escoge
 * en una tira—. Dos filas, cada una sobre su papel, para que el tono se
 * vea donde se va a leer. */
let _tonoAbierto = null;

function colorDePaleta() {
  if (E.cfg.color !== 'dia') return E.cfg.color;
  return _tonoAbierto || (TONOS[E.colorDia] ? E.colorDia : 'verde');
}

function paletaTonos(abre) {
  const c = colorDePaleta();
  const fila = (m) => {
    const i = MODOS_TONO.indexOf(m) + 1;
    const puesto = tonoPuesto(c, m);
    const propio = puesto[0] === A_TU_GUSTO;
    return '<div class="tonos-fila" data-modo="' + m + '">'
      + '<span class="tonos-modo">Con papel ' + m
      + ' · <b class="tonos-nombre">' + esc(puesto[0]) + '</b></span>'
      + '<div class="tonos-puntos tema-' + m + '" role="radiogroup" '
      + 'aria-label="Tono con papel ' + m + '">'
      + TONOS[c].map((x) => '<label class="tono" title="' + esc(x[0]) + '">'
        + '<input type="radio" name="aj-tono-' + m + '" data-tono="' + c
        + '" data-modo="' + m + '" value="' + x[i] + '" aria-label="'
        + esc(x[0]) + '"' + (x === puesto ? ' checked' : '') + '>'
        + '<span class="tono-punto" style="background:' + x[i]
        + '" aria-hidden="true"></span></label>').join('')
      + '</div>'
      + '<div class="tonos-barra tema-' + m + (propio ? ' puesta' : '') + '">'
      + '<label class="tonos-barra-eti" for="aj-barra-' + m + '">'
      + A_TU_GUSTO + '</label>'
      + '<input type="range" id="aj-barra-' + m + '" min="0" max="'
      + BARRA_PASOS + '" step="1" value="' + posDeTono(c, puesto[i])
      + '" data-barra="' + c + '" data-modo="' + m + '" style="--barra:'
      + gradienteBarra(c) + '" aria-describedby="aj-aviso-' + m + '">'
      + '<p class="tonos-aviso" id="aj-aviso-' + m + '" aria-live="polite">'
      + (propio ? avisoTono(puesto[i], m) : '') + '</p></div></div>';
  };
  const afina = E.cfg.color === 'dia'
    ? '<div class="tira tonos-de" role="radiogroup" aria-label="Color que se '
      + 'afina">' + Object.keys(TONOS).map((x) => '<label><input type="radio" '
        + 'name="aj-afina" data-afina="' + x + '" value="' + x + '"'
        + (x === c ? ' checked' : '') + '><span>' + nombreOp('color', x)
        + '</span></label>').join('') + '</div>'
    : '';
  return '<div class="ajuste apilado tonos' + (abre ? ' abre' : '')
    + '" id="aj-tonos"><span class="eti">'
    + (E.cfg.color === 'dia' ? 'El tono de cada color'
      : 'Los tonos del ' + nombreOp('color', c).toLowerCase())
    + '</span><p class="pista">' + (E.cfg.color === 'dia'
      ? 'Cada color litúrgico, en el tono que se quiera: el que se elija sale '
        + 'los días de ese color, en la cabecera, las rúbricas y el calendario.'
      : 'El que se elija vale en toda la app: la cabecera, las rúbricas, los '
        + 'controles, y el calendario los días de ese color.')
    + ' Uno para el papel claro y otro para el oscuro.</p>'
    + afina + fila('claro') + fila('oscuro') + '</div>';
}

/** Repinta la paleta sola, sin la vista: se está tocando ahí. El foco
 *  vuelve al mismo mando, que si no se va al principio de la página. */
function repintaTonos(abre) {
  const viejo = $('#aj-tonos');
  if (!viejo) return;
  const a = document.activeElement;
  const dentro = a && viejo.contains(a);
  const foco = dentro ? a.name : '';
  const id = dentro ? a.id : '';
  viejo.outerHTML = paletaTonos(abre);
  const n = foco ? $('#aj-tonos input[name="' + foco + '"]:checked')
    : id ? document.getElementById(id) : null;
  if (n) n.focus();
}

/** Al deslizar la flecha: el tono se pone mientras se mueve, sin repintar
 *  nada —repintar soltaría la flecha de debajo del dedo—, y al soltarla se
 *  guarda. En la fila, ningún punto queda elegido: lo elegido es la barra. */
function ponBarra(el, guarda) {
  const c = el.dataset.barra, m = el.dataset.modo;
  const hex = tonoDeBarra(c, +el.value);
  const t = Object.assign({}, E.cfg.tonos);
  t[c] = Object.assign({}, t[c], { [m]: hex });
  E.cfg.tonos = t;
  aplicaTonos();
  const fila = el.closest('.tonos-fila');
  if (fila) {
    fila.querySelectorAll('input[type="radio"]').forEach((r) => {
      r.checked = false;
    });
    const nom = fila.querySelector('.tonos-nombre');
    if (nom) nom.textContent = A_TU_GUSTO;
    el.closest('.tonos-barra').classList.add('puesta');
    const av = fila.querySelector('.tonos-aviso');
    if (av) av.textContent = avisoTono(hex, m);
  }
  if (guarda) guardaCfg();
}

function verAjustes() {
  E.vista = 'ajustes';
  marcaBarra('ajustes');
  modoPanel('Ajustes');
  const pista = (t) => (t ? '<p class="pista">' + t + '</p>' : '');
  const puesto = (id, v) => String(E.cfg[id]) === String(v);
  // la lista de siempre, para lo que no cabe a la vista
  const sel = (id, etiqueta, p, ops) =>
    '<div class="ajuste apilado"><label class="eti" for="aj-' + id + '">'
    + etiqueta + '</label>' + pista(p) + '<select id="aj-' + id + '">'
    + ops.map(([v, t]) => '<option value="' + v + '"'
      + (puesto(id, v) ? ' selected' : '') + '>' + t + '</option>').join('')
    + '</select></div>';
  // sí o no: el nombre a la izquierda y el interruptor a la derecha, y la
  // pista debajo, a todo lo ancho, que apretada al lado de un mando no se lee
  const interruptor = (id, etiqueta, p, si, no) => {
    const s = si === undefined ? 'si' : si;
    const n = no === undefined ? 'no' : no;
    return '<div class="ajuste"><label class="eti" for="aj-' + id + '">'
      + etiqueta + '</label><input type="checkbox" role="switch" '
      + 'class="interruptor" id="aj-' + id + '" data-si="' + s
      + '" data-no="' + n + '"' + (puesto(id, s) ? ' checked' : '') + '>'
      + pista(p) + '</div>';
  };
  // las opciones de un grupo: un botón de radio cada una, con lo que lleva
  // dentro, y el nombre del grupo para quien no las ve
  const opcion = (id, v, dentro, clase) => '<label'
    + (clase ? ' class="' + clase + '"' : '') + '><input type="radio" name="aj-'
    + id + '" data-aj="' + id + '" value="' + v + '"'
    + (puesto(id, v) ? ' checked' : '') + '>' + dentro + '</label>';
  const grupo = (id, etiqueta, p, clase, opciones) =>
    '<div class="ajuste apilado" role="radiogroup" aria-labelledby="aj-' + id
    + '-eti"><span class="eti" id="aj-' + id + '-eti">' + etiqueta + '</span>'
    + pista(p) + '<div class="' + clase + '">' + opciones.join('')
    + '</div></div>';
  const tira = (id, etiqueta, p) => grupo(id, etiqueta, p, 'tira',
    AJ_OPS[id].map(([v, t]) => opcion(id, v, '<span>' + t + '</span>')));
  const tarjetas = (id, etiqueta, p) => grupo(id, etiqueta, p, 'opciones',
    AJ_OPS[id].map(([v, t, d]) => opcion(id, v,
      '<span class="opcion-t">' + t + '</span>'
      + (d ? '<span class="opcion-p">' + d + '</span>' : ''), 'opcion')));
  // la letra se elige viéndola: cada una pinta sus aes con la suya
  const letras = grupo('letra', 'Tipo de letra',
    'Ninguna se descarga: Garamond, Times y Alegreya van dentro de la app, '
    + 'y las otras dos las pone el teléfono. Alegreya es la de pluma, la más '
    + 'parecida a Aldhabi que se puede llevar dentro. La de pantalla, mejor '
    + 'con la letra muy pequeña o muy grande.',
    'letras', AJ_OPS.letra.map(([v, t]) => opcion('letra', v,
      '<span class="letra-aa" style="font-family:var(--' + v + ')" '
      + 'aria-hidden="true">Aa</span><span class="letra-n">' + t + '</span>',
      'letra')));
  // y el papel, con una hoja de cada uno: su papel, su tinta y su rúbrica
  const hoja = (t) => '<span class="tema-cara ' + ({ claro: 'tema-claro',
    sepia: 'tema-claro tema-sepia', oscuro: 'tema-oscuro',
    noche: 'tema-noche' }[t]) + '"><i></i><i></i><i></i><i></i></span>';
  const temas = grupo('tema', 'Color del papel',
    '«Según el teléfono» es claro de día y oscuro de noche, si el teléfono '
    + 'lo cambia. «De noche» es para Completas a oscuras: ámbar sobre negro, '
    + 'sin un gramo de azul.',
    'temas', AJ_OPS.tema.map(([v, t]) => opcion('tema', v,
      '<span class="tema-hoja" aria-hidden="true">'
      + (v === 'auto' ? hoja('claro') + hoja('oscuro') : hoja(v)) + '</span>'
      + '<span class="tema-n">' + t + '</span>', 'tema')));
  const colores = grupo('color', 'El color de la app',
    'El litúrgico tiñe la cabecera, las rúbricas y los controles, y cambia '
    + 'de un día a otro: verde en el tiempo ordinario, morado en Adviento y '
    + 'Cuaresma, rojo en los mártires. Quien prefiera uno quieto lo dice '
    + 'aquí; el calendario sigue enseñando el de cada día, porque allí el '
    + 'color es lo que se lee.',
    'colores', AJ_OPS.color.map(([v, t]) => opcion('color', v,
      '<span class="color-punto color-' + v + '" aria-hidden="true"></span>'
      + '<span class="color-n">' + t + '</span>', 'color'))) + paletaTonos();
  // Cada sección, una tarjeta que se abre: la lista entera de un tirón son
  // cuatro pantallas de deslizar para cambiar una cosa. Todas vienen
  // plegadas, de modo que lo primero que se ve es de qué se puede hablar y
  // lo que cada una tiene puesto; sólo se queda abierta la que lo estuviera
  // cuando la vista se rehace sola (al cambiar de versión, o el modo de la
  // misa).
  const seccion = (clave, titulo, icono, partes) =>
    '<details class="ajustes-sec" data-sec="' + esc(titulo) + '" data-clave="'
    + clave + '"' + ((_ajustesAbiertas && _ajustesAbiertas[titulo])
      ? ' open' : '') + '><summary>'
    + '<span class="aj-icono">' + icono + '</span>'
    + '<span class="aj-cab"><span class="aj-t">' + titulo + '</span>'
    + '<span class="aj-resumen">' + esc(resumenAjustes(clave)) + '</span>'
    + '</span><span class="aj-flecha" aria-hidden="true"></span></summary>'
    + '<div class="ajustes-cuerpo">' + partes.join('') + botonRestablecer(clave)
    + '</div></details>';
  const rotulo = (t) => '<h2 class="aj-grupo">' + t + '</h2>';

  vista.innerHTML = [
    '<p class="aj-intro">Lo que se elige aquí vale desde ese momento y se '
    + 'queda guardado en este teléfono: no hay que guardar nada. Bajo el '
    + 'nombre de cada pestaña va lo que tiene puesto.</p>',

    rotulo('Cómo se lee'),
    seccion('formato', 'Formato del texto', ICONO_AJ.formato, [
      muestraFormato(),
      '<div class="ajuste apilado"><label class="eti con-valor" '
      + 'for="aj-tam">Tamaño de letra<span id="aj-tam-pct" class="aj-valor">'
      + E.cfg.tam + '%</span></label>'
      + '<span class="deslizador"><span class="a-chica" aria-hidden="true">'
      + 'A</span><input type="range" id="aj-tam" min="80" max="200" step="5" '
      + 'value="' + E.cfg.tam + '"><span class="a-grande" aria-hidden="true">'
      + 'A</span></span>'
      + pista('Lo de arriba es el texto de verdad, con las mismas reglas: lo '
        + 'que se vea ahí es lo que se verá rezando. Rezando se cambia también '
        + 'con las dos aes de la cabecera.') + '</div>',
      interruptor('fmtUno', 'Un solo formato para todo',
        'La alineación, el interlineado y la partición de palabras, los '
        + 'mismos en toda la app. Apagado, cada sección puede llevar el suyo '
        + '—los salmos de una manera y las lecturas de otra—, y lo que una '
        + 'sección no diga lo sigue diciendo el general.'),
      E.cfg.fmtUno === 'si' ? ''
        : '<p class="aj-nota">Lo que sigue vale para toda la app; cada '
          + 'sección, más abajo, puede decir otra cosa.</p>',
      '<div class="ajuste"><span class="eti">Interlineado</span>'
      + pasoInterlinea('')
      + pista('El alto del renglón, en veces el cuerpo de la letra. No hay '
        + 'cuatro medidas sino todas: se mueve de cinco en cinco centésimas, '
        + 'y la muestra de arriba es el renglón de verdad.') + '</div>',
      interruptor('justifica', 'Lecturas justificadas',
        'Las lecturas, los responsorios, las preces y la oración, a caja, '
        + 'como en el libro; apagado, a la izquierda. Los himnos, los salmos '
        + 'y los cánticos van siempre por renglones, con sangría francesa.'),
      interruptor('particion', 'Partir las palabras',
        'Con guiones al final del renglón. Sin partirlas, el justificado '
        + 'abre más espacio entre palabras.'),
      interruptor('cruces', 'La cruz del salmo',
        'Donde el salmo empieza repitiendo su antífona, una cruz dice dónde '
        + 'seguir: «El Señor es mi pastor †».'),
      tira('medida', 'Ancho de la columna',
        'En una tableta o en el ordenador, un renglón corto se lee mejor que '
        + 'uno que cruza la pantalla.'),
      E.cfg.fmtUno === 'si' ? ''
        : '<h2 class="seccion">El formato de cada sección</h2>'
          + GRUPO_FMT.map((g) => bloqueFmt(g)).join('')
    ]),
    seccion('aspecto', 'Aspecto', ICONO_AJ.aspecto, [
      letras, temas, colores,
      'wakeLock' in navigator || conPlugin('Pantalla')
        ? interruptor('despierto', 'No apagar la pantalla',
          'Un oficio son diez o quince minutos de lectura sin tocar nada, y '
          + 'el teléfono se apaga a la mitad. Mientras la app esté delante, '
          + 'la pantalla se queda encendida.', true, false)
        : ''
    ]),
    seccion('voz', 'Rezar en alta voz', ICONO_VOZ.voz, [
      bloqueVoz(),
      tarjetas('vozMotor', 'Qué voz', ''),
      E.cfg.vozMotor === 'piper' ? camposDePiper(sel)
        : sel('voz', 'La voz del teléfono', vocesQueHay(),
          [['', 'La que haya']].concat(vocesDeLaVoz()
            .map((v) => [v.voiceURI, v.name + ' · ' + v.lang]))),
      tira('vozVel', 'Velocidad',
        'Rezada, no leída: despacio se entiende, y de camino se agradece.'),
      interruptor('vozRotulos', 'Nombrar cada sección',
        'Dice «Himno», «Salmodia», «Lectura breve» —y en la misa «Colecta», '
        + '«Evangelio»— antes de cada una: con la pantalla apagada es lo '
        + 'único que sitúa.'),
      tira('vozPausa', 'Silencio entre secciones',
        'Dentro de una sección el silencio lo pone la puntuación del texto, '
        + 'que la dice el motor de corrido: por eso no se corta con la '
        + 'pantalla apagada.'),
      interruptor('vozSigue', 'Al acabar, la hora siguiente',
        'Sólo en las horas: empieza la siguiente sin tocar nada, hasta '
        + 'Completas. Para un viaje largo. Una misa no sigue en otra, y de '
        + 'una oración del devocionario no se pasa sola a la de al lado.')
    ]),

    rotulo('La misa'),
    seccion('lengua', 'La lengua de la misa', ICONO_AJ.lengua, [
      tarjetas('fuente', 'Versión',
        'Tres latines y un castellano. Son textos distintos y no tres '
        + 'maneras de imprimir el mismo, y lo que cada uno trae de suyo no se '
        + 've con sólo cambiar de versión: por eso va dicho.'),
      // el mando del latín del bilingüe sólo sale con el bilingüe puesto:
      // con una versión latina a solas, el latín es ésa y no hay nada que
      // elegir
      E.cfg.fuente === 'bi'
        ? tira('latinBi', 'El latín de la doble columna',
          'Cuál de los tres va enfrentado al castellano. Cambia también al '
          + 'leer una versión latina a solas: el bilingüe se queda con la '
          + 'última que se haya leído.')
        : '',
      interruptor('acentos', 'Acentuación litúrgica',
        'El acento tónico marcado, como en los libros de coro: '
        + '«Dóminus vobíscum».', true, false),
      interruptor('numeros', 'Números de versículo', '', true, false)
    ]),
    seccion('misa', 'Qué se enseña de la misa', ICONO_AJ.misa, [
      tarjetas('misaVer', 'Del formulario, enseñar',
        'Tres cuartas partes del formulario son el Ordinario, que no cambia '
        + 'de un día para otro.'),
      E.cfg.misaVer === 'propio' ? piezasDeLaMisa() : '',
      // el ajuste del Ordinario sólo manda en el modo entero: en los otros
      // dos lo que entra se decide pieza por pieza, y ofrecerlo ahí sería
      // ofrecer un mando que no mueve nada
      E.cfg.misaVer === 'todo'
        ? tira('ordinario', 'El Ordinario de la misa',
          'El Ordo Missæ intercalado donde va, con sus 146 rúbricas en las '
          + 'dos lenguas. No se lee cada día, pero cuando se busca se busca '
          + 'ahí: plegado, se abre tocando su rótulo; sin él, quedan sólo los '
          + 'propios y las lecturas.')
        : ''
    ]),

    rotulo('Las horas'),
    seccion('horas', 'Liturgia de las Horas', ICONO_AJ.horas, [
      tira('hLibre', 'En las memorias libres, rezar',
        'Una memoria libre se puede celebrar o dejar. Las dos opciones salen '
        + 'siempre arriba: esto sólo decide cuál viene marcada.'),
      tira('hComun', 'En las memorias, lo que no es propio',
        'Las rúbricas dejan tomarlo del común o del día, y cada sección '
        + 'lleva su selector: esto sólo decide cuál viene marcado.'),
      interruptor('carril', 'Índice al borde',
        'Las cintas del breviario: una raya por sección al borde de la caja, '
        + 'más larga la de donde vas. Tocar una lleva a su sección. Sirve '
        + 'igual para la hora y para el formulario de la misa.'),
      interruptor('gestos', 'Deslizar para cambiar de hora',
        'Arrastrar sobre el texto pasa a la hora siguiente o a la anterior, '
        + 'y de Completas al Oficio de lectura del día siguiente.'),
      interruptor('rezadas', 'Marcar lo ya rezado hoy',
        'Una rayita bajo las horas de hoy que ya has rezado. No hay que decir '
        + 'nada: queda marcada aquella cuyo final has llegado a leer.')
    ]),
    rotulo('El devocionario'),
    seccion('devocionario', 'Devocionario', ICONO.devocionario, [
      tarjetas('devoVista', 'Cómo se ve',
        'La portada y los capítulos. Las oraciones se leen igual con '
        + 'cualquiera, y las burbujas de la lengua van en todas.'),
      tarjetas('devoFormato', 'Cómo se compone la oración',
        'Las dos ponen la respuesta de la letanía debajo de su invocación y '
        + 'el salmo partido en su asterisco, y en las dos la voz calla las '
        + 'siglas y los números.'),
      tarjetas('parvoColor', 'El color del Oficio Parvo',
        'La cabecera, las rúbricas y los controles de sus horas. Si en '
        + '«Aspecto» has fijado un color para toda la app, manda ése.'),
      interruptor('parvoRubricas', 'Rúbricas en el Oficio Parvo',
        'Lo que el libro indica en rojo: de pie, de rodillas, en secreto, si '
        + 'sigue otra hora. Apagadas, queda sólo el texto que se reza, con sus '
        + 'títulos y las siglas V. y R., sin las etiquetas de quién dice cada '
        + 'cosa. La guía las '
        + 'sigue explicando.')
    ]),
    rotulo('El año y la app'),
    seccion('calendario', 'Calendario', ICONO_AJ.calendario, [
      tira('epifania', 'Epifanía',
        'En España se celebra el 6 de enero; en gran parte de América, el '
        + 'domingo entre el 2 y el 8.'),
      tira('ascension', 'Ascensión', ''),
      tira('corpus', 'Corpus Christi', ''),
      tarjetas('memorias', 'En las memorias, leer',
        'Las dos opciones se ofrecen siempre: esto sólo decide cuál sale '
        + 'primero.')
    ]),
    seccion('abrir', 'Al abrir la app', ICONO_AJ.abrir, [
      tira('inicio', 'Abrir por',
        'La app lleva dentro dos libros. Si siempre vas al mismo, dilo aquí y '
        + 'no se te vuelve a preguntar.')
    ]),

    editorAjustes(),

    // el colofón, como en un libro: de dónde sale lo que se lee
    '<footer class="colofon"><span class="colofon-cruz" aria-hidden="true">'
    + ICONO.misa + '</span><p class="colofon-t">Liturgicum</p>'
    + '<p>' + esc(E.lecturas.cabecera) + '</p>'
    + (E.cfg.fuente === 'bi' && E.lecturasEs
      ? '<p>' + esc(E.lecturasEs.cabecera) + '</p>' : '')
    + (E.misa ? '<p>' + esc(E.misa.cabecera) + '</p>' : '')
    + '<p>Calendario general romano y latinoamericano, con el propio y el '
    + 'común de los santos (leccionario V), las misas por diversas '
    + 'necesidades y votivas (VI) y las rituales y de difuntos (VIII). La '
    + 'concurrencia de celebraciones se resuelve con la Tabla de los días '
    + 'litúrgicos. El leccionario IX (misas con niños) no está incluido. '
    + 'Calendario de ' + E.cal.rango[0] + ' a ' + E.cal.rango[1] + '.</p>'
    + '</footer>'
  ].join('');

  _ajustesAbiertas = null;
  colocaPosicion();
}

/** Un solo oyente para todos los ajustes: la vista se repinta a menudo y
 *  colgar oyentes en cada repintado los iría acumulando. Los controles van
 *  con el prefijo `aj-` para no chocar con los `id` de la página. Hecho el
 *  cambio, se pone al día el resumen de cada pestaña. */
async function alCambiarAjuste(ev) {
  if (E.vista !== 'ajustes') return;
  await cambiaAjuste(ev);
  if (E.vista === 'ajustes') refrescaResumenes();
}

async function cambiaAjuste(ev) {
  // las casillas del modo propio no son un ajuste con nombre sino una
  // lista, y se guarda en el orden del formulario para que `armaMisa` no
  // tenga que ordenarla después
  const pieza = ev.target.dataset.pieza;
  if (pieza) {
    const puestas = piezasPuestas() || [];
    const quedan = ev.target.checked ? puestas.concat([pieza])
      : puestas.filter((x) => x !== pieza);
    E.cfg.misaSecs = MISA_PIEZAS.map((x) => x[0])
      .filter((x) => quedan.indexOf(x) >= 0);
    guardaCfg();
    return;
  }
  // el formato de una sección tampoco es un ajuste con nombre, sino una
  // casilla de la tabla `fmt`: sin valor, se borra, y entonces esa sección
  // vuelve a seguir al general
  const grupo = ev.target.dataset.fmt;
  if (grupo) {
    const f = Object.assign({}, (E.cfg.fmt || {})[grupo]);
    if (ev.target.value) f[ev.target.dataset.campo] = ev.target.value;
    else delete f[ev.target.dataset.campo];
    const fmt = Object.assign({}, E.cfg.fmt);
    fmt[grupo] = f;
    E.cfg.fmt = fmt;
    guardaCfg();
    aplicaFormatoSecs();
    return;
  }
  // la barra de tonos, al soltar la flecha
  if (ev.target.dataset.barra) {
    ponBarra(ev.target, true);
    return;
  }
  // el tono de un color tampoco: es una casilla de la tabla `tonos`, y el
  // de fábrica, el de siempre, la borra
  const tono = ev.target.dataset.tono;
  if (tono) {
    const m = ev.target.dataset.modo;
    const t = Object.assign({}, E.cfg.tonos);
    const uno = Object.assign({}, t[tono]);
    if (ev.target.value === tonoDeFabrica(tono, m)[MODOS_TONO.indexOf(m) + 1]) delete uno[m];
    else uno[m] = ev.target.value;
    if (Object.keys(uno).length) t[tono] = uno; else delete t[tono];
    E.cfg.tonos = t;
    guardaCfg();
    aplicaTonos();
    repintaTonos();
    return;
  }
  // con «El del día», de qué color se ve la paleta
  const afina = ev.target.dataset.afina;
  if (afina) {
    _tonoAbierto = afina;
    repintaTonos(true);
    return;
  }
  // una opción de una tira o de unas tarjetas dice de qué ajuste es; un
  // interruptor, qué vale encendido y qué apagado
  const id = ev.target.dataset.aj || (ev.target.id || '').replace(/^aj-/, '');
  if (!(id in E.cfg)) return;
  let v = ev.target.type === 'checkbox'
    ? (ev.target.checked ? ev.target.dataset.si : ev.target.dataset.no)
    : ev.target.value;
  if (v === 'true' || v === 'false') v = (v === 'true');
  if (id === 'misaVer') {
    // al pasar a elegir, la lista empieza por lo que se estaba viendo: no
    // ha de quitar ni añadir nada, sólo dejar tocarlo
    if (v === 'propio') {
      E.cfg.misaSecs = (piezasPuestas()
        || MISA_PIEZAS.map((x) => x[0])).slice();
    }
    E.cfg.misaVer = v;
    guardaCfg();
    recuerdaAjustes();
    verAjustes();      // aparece la lista, y el Ordinario deja de mandar
    return;
  }
  E.cfg[id] = (id === 'tam' || id === 'vozVel') ? +v : v;
  guardaCfg();
  aplicaCfg();
  // elegir la otra voz cambia lo que sale debajo —la lista de las del
  // teléfono o las de Piper—; y otra de Piper, si está bajada o no
  if (id === 'vozMotor' || id === 'vozPiper') {
    PIPER.prueba = null;
    recuerdaAjustes();
    verAjustes();
    return;
  }
  if (id === 'fmtUno') {
    recuerdaAjustes();
    verAjustes();      // aparecen, o se van, las pestañas de cada sección
    return;
  }
  // otro color abre su paleta
  if (id === 'color') {
    _tonoAbierto = null;
    repintaTonos(true);
  }
  if (id === 'tam') {
    const pct = $('#aj-tam-pct');
    if (pct) pct.textContent = E.cfg.tam + '%';
  }
  if (id === 'fuente') {
    // el latín elegido se recuerda, para que el bilingüe ponga el que se
    // estaba leyendo y no uno a la fuerza
    if (v !== 'es' && v !== 'bi') E.cfg.latinBi = v;
    guardaCfg();
    recuerdaAjustes();
    vista.innerHTML = '<p class="aviso">Cambiando de versión…</p>';
    await cargaLecturas(v);
    verAjustes();
  }
  if (id === 'latinBi') {
    recuerdaAjustes();
    vista.innerHTML = '<p class="aviso">Cambiando de versión…</p>';
    await cargaLecturas('bi');
    verAjustes();
  }
}

/* El último hueco de la barra es de Ajustes, salvo desde que se entra al
 * devocionario: entonces es suyo, para volver a la oración que se rezaba
 * desde la misa o las horas. Lo devuelve a Ajustes volver a Inicio, o
 * tocarlo estando dentro, que lleva allí. */
function marcaBarra(cual) {
  if (cual === 'devocionario' || cual === 'portada' || cual === 'ajustes') {
    $('#barra [data-ir="devocionario"]').hidden = cual !== 'devocionario';
    $('#barra [data-ir="ajustes"]').hidden = cual === 'devocionario';
  }
  document.querySelectorAll('#barra button').forEach((b) =>
    b.classList.toggle('activo', b.dataset.ir === cual));
}

/* ---------------------------------------------------------------- portada
 * La app lleva dentro dos libros distintos —el leccionario de la misa y el
 * oficio divino— y el que se quiere a cada hora no lo sabe nadie más que
 * quien abre. Así que se pregunta, en vez de suponer; y quien siempre va al
 * mismo sitio lo dice una vez en Ajustes y no se le vuelve a preguntar. */
/** La hora por la que abre la portada: la que toca por el reloj y, si ésa
 *  ya se rezó hoy, la primera de las siguientes que no se haya rezado. */
function horaDeLaPortada() {
  const hoy = hoyISO();
  const ya = (cl) => !!(E.cfg.rezadas !== 'no' && E.rezadas
    && E.rezadas.d === hoy && E.rezadas.h[cl]);
  const i = Math.max(0, HORAS.findIndex((x) => x[0] === horaSugerida()));
  if (!ya(HORAS[i][0])) return { i: i, rotulo: 'Ahora', ya: ya };
  for (let j = i + 1; j < HORAS.length; j++) {
    if (!ya(HORAS[j][0])) return { i: j, rotulo: 'Sigue', ya: ya };
  }
  return { i: i, rotulo: 'Ahora', ya: ya, todas: true };
}

function verPortada() {
  E.vista = 'portada';
  // entrar otra vez al devocionario desde aquí es empezar, no volver
  E.devoQ = '';
  E.devoVuelta = null;
  marcaBarra('portada');
  const iso = hoyISO();
  E.fecha = iso;
  modoPanel('');
  $('#cabecera').classList.add('portada');
  $('#titulo-dia').textContent = 'Liturgicum';

  const val = entradasDe(iso);
  const cels = val ? celebracionesDe(val) : [];
  const dia = cels.length ? E.diaDe.get(cels[0].slug) : null;
  const anio = anioDe(iso);
  const h = horaDeLaPortada();
  // el color del día ya lo ha puesto modoPanel, como en las dos vistas a las
  // que lleva

  const tira = HORAS.map(([cl, , nombre, breve], i) => {
    const marcas = (i === h.i ? ' ahora' : '') + (h.ya(cl) ? ' rezada' : '');
    return '<a href="#/h/' + iso + '/' + cl + '"' + (marcas ? ' class="'
      + marcas.trim() + '"' : '') + ' aria-label="' + esc(nombre)
      + (h.ya(cl) ? ', rezada' : '') + '">' + esc(breve) + '</a>';
  }).join('');

  vista.innerHTML = [
    avisoDelApk(),
    '<p class="portada-fecha">' + esc(fechaLarga(iso)) + '</p>',
    dia ? '<p class="portada-dia">' + esc(dia.t)
      + (cels[0].m && cels[0].m.g ? '<small>' + esc(cels[0].m.g) + '</small>'
        : '') + '</p>' : '',
    '<div class="portada-elige">',
    '<a class="tarjeta" href="#/d/' + iso + '">',
    '<span class="tarjeta-icono">' + ICONO.misa + '</span>',
    '<span class="tarjeta-t">Lecturas de la Misa</span>',
    '<span class="tarjeta-p">El leccionario romano en '
    + (E.cfg.fuente === 'es' ? 'castellano' : 'latín')
    + (anio ? ' · Ciclo ' + anio.ciclo + ' · Año ' + anio.ferial : '')
    + '</span>',
    '</a>',
    // la de las horas lleva pegadas las siete, con la que toca marcada y
    // una rayita bajo las que ya se han rezado hoy: la pregunta de quien
    // abre la app a media tarde es por dónde iba, no cuál de los dos libros
    '<a class="tarjeta con-tira" href="#/h/' + iso + '/' + HORAS[h.i][0] + '">',
    '<span class="tarjeta-icono">' + ICONO.horas + '</span>',
    '<span class="tarjeta-t">Liturgia de las Horas</span>',
    '<span class="tarjeta-p">' + (h.todas
      ? 'Hoy las has rezado todas · ' + esc(HORAS[h.i][1])
      : h.rotulo + ', ' + esc(HORAS[h.i][1])) + '</span>',
    '</a>',
    '<nav class="portada-horas" aria-label="Las horas de hoy">' + tira + '</nav>',
    // el devocionario no es del día: es el libro de las oraciones que se
    // rezan cuando se quiere, y por eso va sin fecha y sin tira
    '<a class="tarjeta" href="#/oraciones">',
    '<span class="tarjeta-icono">' + ICONO.devocionario + '</span>',
    '<span class="tarjeta-t">Devocionario</span>',
    '<span class="tarjeta-p">Las oraciones de la Iglesia en latín, '
    + 'con su castellano donde lo hay</span>',
    '</a>',
    '</div>',
    '<nav class="portada-menudo">',
    '<a href="#/calendario">Calendario</a>',
    '<a href="#/indice">Índice del leccionario</a>',
    '<a href="#/ajustes">Ajustes</a>',
    '</nav>'
  ].join('');
  colocaPosicion();
}

/* ------------------------------------------------------------ devocionario
 * El tercer libro de la app, y el único que no va por fechas: el tesoro de
 * oraciones latinas de Michael Martin (preces-latinae.org), 461 piezas
 * puestas en ortografía eclesiástica —con su jota, su ligadura y su acento,
 * como las imprimen los libros litúrgicos— y con la traducción castellana
 * donde se ha podido verificar de dónde sale. Cada oración dice su
 * procedencia, y las que aún no tienen castellano se rezan en latín.
 *
 * Pesa 1 MB y no hace falta para nada más, así que no se carga hasta que se
 * abre, como las horas.
 *
 * Se ve en lo que diga la burbuja de arriba: «Todo», el libro entero, con
 * el título latino donde lo hay y el castellano debajo; en latín, las que
 * tienen latín, con su título latino; en español, las que tienen
 * castellano, con el suyo. `E.devoTodo` es el libro entero y `E.devo` lo
 * que se ve con la burbuja puesta, con las cuentas de capítulos, secciones
 * y formas hechas sobre eso, de modo que todo lo que pinta el devocionario
 * pinta ya lo de esa burbuja. */
async function cargaDevocionario() {
  if (E.devoTodo) return;
  const d = await json('devocionario.json');
  await miraEditor();
  E.devoTodo = d;
  cargaLengua();
  // la oración se abre por su id en cualquier lengua —una favorita, un
  // enlace—, y en el editor también la quitada, para poder devolverla
  E.devoDe = new Map(d.piezas.map((p) => [p.id, p]));
  if (E.editor) {
    for (const p of E.editor.quitadas) {
      if (!E.devoDe.has(p.id)) E.devoDe.set(p.id, p);
    }
  }
  devoAplica();
  cargaFavoritas();
  escuchaDevocionario();
}

/** Si tiene lo que la burbuja pide: latín o castellano; con «Todo», todas. */
function devoTiene(p, l) {
  if (l === 'todo') return true;
  return l === 'es' ? !!p.es : !!(p.b && p.b.length);
}

/** El número del salmo, para que en castellano sigan en su orden. */
function devoNumSalmo(p) {
  const m = /^psalmus\s+([ivxlcdm]+)/i.exec(p.tla || '');
  if (!m) return 0;
  const v = { i: 1, v: 5, x: 10, l: 50, c: 100, d: 500, m: 1000 };
  let n = 0;
  let previo = 0;
  for (const c of m[1].toLowerCase().split('').reverse()) {
    n += v[c] < previo ? -v[c] : v[c];
    previo = Math.max(previo, v[c]);
  }
  return n;
}

/** Lo que se ve en la lengua puesta, con sus cuentas. En español, además:
 *  las dos ediciones latinas de un salmo tienen el mismo castellano, y se
 *  queda una; y dentro de cada sección van por el título castellano, que es
 *  el que se lee, salvo los salmos, que van por su número. */
function devoAplica() {
  const d = E.devoTodo;
  const l = E.devoLengua;
  let piezas = d.piezas.filter((p) => devoTiene(p, l));
  if (l === 'es') {
    const vistos = new Set();
    piezas = piezas.filter((p) => {
      if (!p.col) return true;
      const k = p.col + '|' + JSON.stringify(p.es);
      if (vistos.has(k)) return false;
      vistos.add(k);
      return true;
    });
    const grupo = new Map();
    const partes = new Map();
    for (const p of piezas) {
      const g = p.c + '|' + (p.s || '');
      if (!grupo.has(g)) grupo.set(g, grupo.size);
      if (p.col) partes.set(p.col, (partes.get(p.col) || 0) + 1);
    }
    // una colección va por su nombre, para que sus partes no se separen
    const nombre = (p) => (partes.get(p.col) > 1 ? p.colt : p.tes) || '';
    piezas = piezas.map((p, i) => ({ p: p, i: i,
      g: grupo.get(p.c + '|' + (p.s || '')), n: devoNumSalmo(p), t: nombre(p) }))
      .sort((a, b) => a.g - b.g || a.n - b.n
        || a.t.localeCompare(b.t, 'es', { sensitivity: 'base' })
        || (a.p.coli || 0) - (b.p.coli || 0) || a.i - b.i)
      .map((x) => x.p);
  }
  const caps = [];
  for (const c of d.caps) {
    const dentro = piezas.filter((p) => p.c === c.c);
    if (!dentro.length) continue;
    const secs = [];
    for (const p of dentro) {
      if (p.s && !secs.some((s) => s.s === p.s)) {
        secs.push({ s: p.s, n: dentro.filter((x) => x.s === p.s).length });
      }
    }
    caps.push(Object.assign({}, c, { n: dentro.length, secs: secs }));
  }
  const cuenta = new Map();
  for (const p of piezas) cuenta.set(p.f, (cuenta.get(p.f) || 0) + 1);
  const formas = d.formas.filter((x) => cuenta.has(x.f))
    .map((x) => Object.assign({}, x, { n: cuenta.get(x.f) }))
    .sort((a, b) => b.n - a.n);
  E.devo = Object.assign({}, d, { caps: caps, formas: formas, piezas: piezas });
  E.devoVis = new Set(piezas.map((p) => p.id));
  E.devoCap = new Map(caps.map((c) => [c.c, c]));
  // las devociones de varias partes: la novena de san Benito son nueve
  // piezas y una sola devoción, y en la lista ocupan una fila. La que en
  // esta lengua se queda con una parte sola ya no es colección: es esa parte
  E.devoCol = new Map();
  for (const p of piezas) {
    if (!p.col) continue;
    if (!E.devoCol.has(p.col)) E.devoCol.set(p.col, []);
    E.devoCol.get(p.col).push(p);
  }
  for (const [k, v] of E.devoCol) if (v.length < 2) E.devoCol.delete(k);
}

/** La burbuja que se puso la última vez, en este aparato. Con dos burbujas
 *  se guardaba en `devoLengua`, y lo que ahí se eligió era latín o español,
 *  no latín en vez de «Todo»: se tira, y se empieza otra vez por «Todo». */
function cargaLengua() {
  try {
    localStorage.removeItem('devoLengua');
    const l = localStorage.getItem('devoBurbuja');
    if (l === 'todo' || l === 'la' || l === 'es') E.devoLengua = l;
  } catch (_) {}
}

function ponLengua(l) {
  E.devoLengua = l;
  try { localStorage.setItem('devoBurbuja', l); } catch (_) {}
  devoAplica();
}

/** El nombre de una pieza en una lengua: en castellano, su título
 *  castellano; en latín, el latino, que pasa por `tx()`. La que no tiene
 *  título en esa lengua se llama con el de la otra. */
function devoTit(p, l) {
  if ((l || E.devoLengua) === 'es' && p.tes) return p.tes;
  return p.tla ? tx(p.tla) : (p.tes || '');
}

/** En qué lengua está ese nombre, para el atributo `lang`. */
function devoLangTit(p, l) {
  return ((l || E.devoLengua) === 'es' && p.tes) || !p.tla ? 'es' : 'la';
}

/** Si una pieza es de una colección que en esta lengua sigue siéndolo. */
function devoEnCol(p) { return !!(p.col && E.devoCol.has(p.col)); }

/** Las tres burbujas de la lengua, arriba de la portada. */
function devoBurbujas() {
  const una = (l, rot) => '<button type="button" class="devo-lengua" '
    + 'role="radio" data-devo-lengua="' + l + '" aria-checked="'
    + (E.devoLengua === l) + '">' + rot + '</button>';
  return '<div class="devo-lenguas" role="radiogroup" '
    + 'aria-label="La lengua de las oraciones">' + una('todo', 'Todo')
    + una('la', 'Latín') + una('es', 'Español') + '</div>';
}

/* Lo que se toca dentro de las listas del devocionario —las burbujas y, en
 * el editor, quitar y devolver—, escuchado una vez para todas las vistas:
 * las pinta tanto app.js como las pruebas de diseño, y así da igual quién. */
let devoEscuchando = false;
function escuchaDevocionario() {
  if (devoEscuchando) return;
  devoEscuchando = true;
  vista.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-devo-lengua]');
    if (b) {
      if (b.dataset.devoLengua === E.devoLengua) return;
      ponLengua(b.dataset.devoLengua);
      E.devoVuelta = null;
      E.devoVer = null;
      enruta();
      return;
    }
    const q = ev.target.closest('[data-quita], [data-devuelve], [data-original]');
    if (!q || !(E.editor || (q.dataset.original && llaveEditor()))) return;
    // el botón va dentro de la fila, que es un enlace: no se abre la oración
    ev.preventDefault();
    ev.stopPropagation();
    if (q.dataset.quita) devoQuita(q.dataset.quita, q);
    else if (q.dataset.original) devoOriginal(q.dataset.original);
    else devoDevuelve(q.dataset.devuelve);
  });
  vista.addEventListener('keydown', (ev) => {
    if ((ev.key === 'Enter' || ev.key === ' ')
        && ev.target.matches('[data-quita], [data-devuelve]')) {
      ev.target.click();
      ev.preventDefault();
    }
  });
}

/* Las favoritas: las oraciones que se marcan con la estrella para tenerlas
 * a mano, arriba de la portada. Se guardan en este teléfono y por su id,
 * que sale de la página de la fuente y del sitio de la pieza en ella, así
 * que no cambia al rehacer el devocionario. */
function cargaFavoritas() {
  E.devoFav = [];
  try {
    const f = JSON.parse(localStorage.getItem('devoFav') || '[]');
    if (Array.isArray(f)) E.devoFav = f.filter((x) => typeof x === 'string');
  } catch (_) { /* sin almacenamiento: se marcan sólo en esta sesión */ }
}

function esFavorita(id) { return E.devoFav.indexOf(id) >= 0; }

/** Marca o desmarca, y dice cómo queda. La recién marcada va delante. */
function cambiaFavorita(id) {
  const i = E.devoFav.indexOf(id);
  if (i >= 0) E.devoFav.splice(i, 1);
  else E.devoFav.unshift(id);
  try {
    localStorage.setItem('devoFav', JSON.stringify(E.devoFav));
  } catch (_) {}
  return i < 0;
}

/** Las favoritas que el devocionario de ahora todavía tiene, en la lengua
 *  puesta. La que ya no está no se borra de lo guardado: se calla, por si
 *  vuelve, o por si se vuelve a la otra lengua. */
function devoFavoritas() {
  return E.devoFav.filter((id) => E.devoVis.has(id))
    .map((id) => E.devoDe.get(id)).filter(Boolean);
}

/* ------------------------------------------------------ el editor del libro
 * Lo que se quita y se agrega no se decide en el teléfono de cada uno: lo
 * decide el editor del devocionario para todos, y vive en el repositorio
 * (Enchiridion/datos/seleccion.json). Para eso la app tiene que poder
 * escribir, y sólo puede cuando la sirve Enchiridion/src/editar.py en el
 * ordenador; entonces, y sólo entonces, aparecen la caja del editor en la
 * portada, el botón de quitar en cada fila y en cada oración, y la página
 * para agregar. Publicada, nada de esto existe: la app ni lo pregunta. */
async function miraEditor() {
  if (E.editor !== null) return;
  E.editor = false;
  const h = location.hostname;
  if (enElApk() || location.protocol !== 'http:'
      || (h !== '127.0.0.1' && h !== 'localhost')) return;
  try {
    const r = await fetch('/__editor/estado', { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: '{}' });
    if (!r.ok) return;
    const d = await r.json();
    if (d && d.ok && d.estado && d.estado.editor === 'enchiridion') {
      E.editor = d.estado;
    }
  } catch (_) { /* un servidor cualquiera: no es el editor */ }
}

/* Las erratas, en cambio, se corrigen también desde el teléfono de quien
 * edita el libro, sin el ordenador: con su llave de GitHub guardada aquí
 * (Ajustes › Editor del libro), la app carga el corrector (erratas.js), y lo
 * corregido va al repositorio, donde un proceso de GitHub lo aplica a los
 * datos y vuelve a publicar la app (.github/workflows/erratas.yml). La llave
 * vive sólo en este teléfono; sin ella, nada de esto existe. */
const REPO = 'miguelarc0401/liturgicum';

function llaveEditor() {
  try {
    return localStorage.getItem('editorLlave') || '';
  } catch (_) {
    return '';
  }
}

/** El cuadro de texto con formato para agregar y corregir oraciones
 *  (editor-texto.js): sólo lo pide la app servida por editar.py, o la del
 *  teléfono que tiene la llave. */
let _editorTexto = null;
function cargaEditorTexto() {
  if (!_editorTexto) {
    _editorTexto = new Promise((listo) => {
      document.head.insertAdjacentHTML('beforeend',
        '<link rel="stylesheet" href="editor-texto.css">');
      const s = Object.assign(document.createElement('script'),
        { src: 'editor-texto.js' });
      s.onload = listo;
      s.onerror = listo;
      document.head.appendChild(s);
    });
  }
  return _editorTexto;
}

function cargaErratas() {
  if (document.querySelector('script[src="erratas.js"]')) return;
  document.head.insertAdjacentHTML('beforeend',
    '<link rel="stylesheet" href="erratas.css">');
  document.head.appendChild(Object.assign(
    document.createElement('script'), { src: 'erratas.js' }));
}

/** La pestaña de Ajustes del editor: la llave, puesta o por poner. Va la
 *  última y plegada, que a quien no edita el libro no le dice nada. */
function editorAjustes() {
  const llave = llaveEditor();
  const abierta = _ajustesAbiertas && _ajustesAbiertas['Editor del libro'];
  // sin data-clave: su resumen no es de un ajuste, y refrescaResumenes()
  // lo dejaría en blanco
  return '<details class="ajustes-sec" data-sec="Editor del libro"'
    + (abierta ? ' open' : '') + '><summary>'
    + '<span class="aj-icono">' + svg('<path d="M4 20h4L19 9a2.83 2.83 0 0 0'
      + '-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>') + '</span>'
    + '<span class="aj-cab"><span class="aj-t">Editor del libro</span>'
    + '<span class="aj-resumen">' + (E.editor ? 'Corriges desde este ordenador'
      : llave ? 'Corriges erratas desde este teléfono'
        : 'Sólo para quien corrige el libro') + '</span></span>'
    + '<span class="aj-flecha" aria-hidden="true"></span></summary>'
    + '<div class="ajustes-cuerpo">'
    + (llave
      ? '<p class="pista">Con la llave puesta, deja el dedo sobre cualquier '
        + 'palabra y toca «Corregir». Lo corregido va a GitHub, que lo aplica '
        + 'y vuelve a publicar la app: lo ven todos en un par de minutos. Cómo '
        + 'va cada una lo dice «Ver las corregidas», o la pastilla «Erratas» '
        + 'que sale abajo a la izquierda mientras hay algo seleccionado. Y en '
        + 'el devocionario, «Corregir» en la ficha de cada oración abre su '
        + 'texto con formato: cursiva, negrita, sangría, tablas…</p>'
        + '<div class="aj-restablece"><button type="button" class="restablece" '
        + 'data-editor="lista">Ver las corregidas</button>'
        + '<button type="button" class="restablece" '
        + 'data-editor="quita">Quitar la llave de este teléfono</button></div>'
      : '<p class="pista">Para corregir erratas desde este teléfono: pega '
        + 'aquí la llave de GitHub del repositorio (README, «Corregir desde el '
        + 'teléfono»). Se guarda sólo en este teléfono.</p>'
        + '<div class="ajuste apilado"><label class="eti" for="aj-llave">'
        + 'Llave de GitHub</label><input class="campo" id="aj-llave" '
        + 'type="password" autocomplete="off" autocapitalize="off" '
        + 'spellcheck="false" placeholder="github_pat_…"></div>'
        + '<p class="pista" id="aj-llave-msg" role="status"></p>'
        + '<div class="aj-restablece"><button type="button" class="restablece" '
        + 'data-editor="pon">Guardar la llave</button></div>')
    + '</div></details>';
}

/** Ajustes otra vez, con la llave puesta o quitada, sin moverse de donde
 *  se estaba: la pestaña del editor es la última. */
function rehaceAjustes() {
  const y = window.scrollY;
  recuerdaAjustes();
  verAjustes();
  window.scrollTo(0, y);
}

/** Poner la llave: se prueba antes con GitHub, que una llave mal pegada no
 *  se descubra al ir a corregir. */
async function alTocarEditor(ev) {
  const b = ev.target.closest('[data-editor]');
  if (!b || E.vista !== 'ajustes') return;
  if (b.dataset.editor === 'lista') {
    if (window.Erratas && window.Erratas.verLista) window.Erratas.verLista();
    return;
  }
  if (b.dataset.editor === 'quita') {
    try { localStorage.removeItem('editorLlave'); } catch (_) {}
    rehaceAjustes();
    devoAvisa('Llave quitada. Al volver a abrir la app ya no saldrá «Corregir».');
    return;
  }
  const llave = ($('#aj-llave').value || '').trim();
  const msg = $('#aj-llave-msg');
  if (!llave) { msg.textContent = 'Pega primero la llave.'; return; }
  b.disabled = true;
  msg.textContent = 'Probando la llave con GitHub…';
  try {
    const r = await fetch('https://api.github.com/repos/' + REPO, {
      cache: 'no-store', headers: { Authorization: 'Bearer ' + llave,
        Accept: 'application/vnd.github+json' } });
    if (!r.ok) {
      throw new Error(r.status === 401 ? 'GitHub no reconoce esa llave: '
        + 'cópiala otra vez entera.' : r.status === 404 ? 'Esa llave no '
        + 'tiene acceso al repositorio ' + REPO + '.' : 'GitHub contesta '
        + r.status + '.');
    }
    localStorage.setItem('editorLlave', llave);
  } catch (err) {
    b.disabled = false;
    msg.textContent = err instanceof TypeError
      ? 'Sin conexión: hace falta red para probar la llave.' : err.message;
    return;
  }
  cargaErratas();
  cargaEditorTexto();
  rehaceAjustes();
  devoAvisa('Llave guardada: ya puedes corregir desde este teléfono.');
}

/** Manda una orden al editor y, si sale bien, vuelve a cargar el
 *  devocionario, que la fase 5 acaba de rehacer. */
async function devoEdita(orden, cuerpo) {
  const r = await fetch('/__editor/' + orden, { method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo || {}) });
  let d = {};
  try { d = await r.json(); } catch (_) {}
  if (!r.ok || !d.ok) throw new Error(d.error || ('el editor contesta ' + r.status));
  E.editor = d.estado;
  E.devoTodo = null;
  await cargaDevocionario();
  return d;
}

function devoQuitada(p) {
  return !!(E.editor && p && E.editor.quitadas.some((x) => x.id === p.id));
}

function devoNuevaDe(id) {
  return E.editor ? E.editor.nuevas.find((n) => n.id === id) : null;
}

/** Lo que el editor cambió en una de la fuente con el cuadro con formato
 *  (seleccion.json, `corregidas`): el texto de cada lengua que cambió. */
function devoCorregida(id) {
  return E.editor && E.editor.corregidas ? E.editor.corregidas[id] || null
    : null;
}

/** Guarda la corrección con formato de una de la fuente —o la quita, con
 *  `original`— y devuelve con qué se deshace: lo que había justo antes, que
 *  puede ser otra corrección o el texto de la fuente. */
async function devoFormatoGuarda(id, cuerpo) {
  const antes = devoCorregida(id);
  const vuelta = antes ? { id: id, la: 'la' in antes ? antes.la : null,
    es: 'es' in antes ? antes.es : null } : { id: id, original: true };
  await devoEdita('formato', Object.assign({ id: id }, cuerpo));
  return async () => {
    try {
      await devoEdita('formato', vuelta);
    } catch (err) {
      devoAvisa('No se ha deshecho: ' + err.message);
      return;
    }
    if (location.hash.startsWith('#/oraciones')) await devoRepinta();
    devoAvisa('Deshecho.');
  };
}

/** «Volver al original», desde la oración abierta: la fuente otra vez, sin
 *  lo que se cambió en el cuadro (la fe de erratas sigue puesta). */
async function devoOriginal(id) {
  let r;
  try {
    r = E.editor ? { deshaz: await devoFormatoGuarda(id, { original: true }),
      aviso: 'De vuelta al original.' }
      : await devoFormatoTelefono(E.devoDe.get(id), { original: true });
  } catch (err) {
    devoAvisa('No ha vuelto al original: ' + err.message);
    return;
  }
  await devoRepinta();
  devoAvisa(r.aviso, 'Deshacer', r.deshaz);
}

/* El cuadro con formato, desde el teléfono (sin editar.py). Lo cambiado se
 * ve aquí en el acto: se compone con EditorTexto.aBloques, que es lo mismo
 * que hará la fase 5. Y va a GitHub como un pedido, igual que las erratas
 * (erratas.js, Erratas.formato): allí lo aplica Enchiridion/src/seleccion.py
 * y la app se vuelve a publicar. Para deshacerlo, el pedido lleva consigo
 * cada lengua como estaba: su texto, si ya era del editor; null, si era el
 * de la fuente. Las piezas de la fuente que el editor cambió llevan `corr`
 * (1 el latín, 2 el castellano). */
const DEVO_CAMPOS = ['b', 'pal', 'es', 'tes', 'fes', 'corr'];

function devoFotoDe(p) {
  const f = {};
  for (const k of DEVO_CAMPOS) if (k in p) f[k] = p[k];
  return f;
}

function devoPonFoto(p, f) {
  for (const k of DEVO_CAMPOS) {
    if (k in f) p[k] = f[k];
    else delete p[k];
  }
  devoAplica();
}

/** Lo que el cuadro manda, puesto ya en la pieza cargada: como corrige_pieza
 *  y pieza_nueva de la fase 5, salvo el rótulo de una agregada, que sabe
 *  GitHub. */
function devoComponAqui(p, cuerpo) {
  const X = window.EditorTexto;
  if (typeof cuerpo.la === 'string') {
    p.b = X.aBloques(cuerpo.la, true);
    if (!p.nueva) p.corr = (p.corr || 0) | 1;
  }
  if (typeof cuerpo.es === 'string') {
    const es = X.aBloques(cuerpo.es, false);
    if (!p.es) {
      p.tes = p.nueva && p.tes ? p.tes : X.rotuloEs(es);
      if (!p.nueva || !p.fes) p.fes = { obra: null, oficial: false };
    }
    p.es = es;
    if (!p.nueva) p.corr = (p.corr || 0) | 2;
  }
  p.pal = X.palabras(p.b && p.b.length ? p.b : p.es || []);
  devoAplica();
}

/** Guarda desde el teléfono —el texto de las lenguas que cambiaron, o
 *  `original`— y dice qué avisar y con qué se deshace. `antes`, lo que el
 *  cuadro tenía al abrirse. */
async function devoFormatoTelefono(p, cuerpo, antes) {
  if (!p) throw new Error('esa oración ya no está.');
  await cargaEditorTexto();
  const X = window.EditorTexto;
  const Er = window.Erratas;
  if (!X || !X.aBloques || !Er || !Er.formato) {
    throw new Error('el corrector no se ha cargado; prueba otra vez en un '
      + 'momento.');
  }
  const foto = devoFotoDe(p);
  const vuelta = {};
  if (cuerpo.original) {
    if (p.corr & 1) vuelta.la = X.deBloques(p.b || []);
    if (p.corr & 2) vuelta.es = X.deBloques(p.es || []);
  } else {
    for (const k of Object.keys(cuerpo)) {
      const era = p.nueva || (p.corr & (k === 'la' ? 1 : 2));
      vuelta[k] = era && antes && antes[k] ? antes[k] : null;
    }
  }
  // el original no lo tiene el teléfono: está en GitHub, y si no se puede
  // leer ahora, aquí se verá al publicarse
  let aqui = true;
  if (cuerpo.original) {
    let o = null;
    try {
      o = await Er.original(p.id);
    } catch (_) { /* sin conexión */ }
    if (o && o.b) {
      p.b = o.b;
      p.pal = o.pal || 0;
      for (const k of ['es', 'tes', 'fes']) {
        if (k in o) p[k] = o[k];
        else delete p[k];
      }
      delete p.corr;
      devoAplica();
    } else {
      aqui = false;
    }
  } else {
    devoComponAqui(p, cuerpo);
  }
  const r = await Er.formato(p, cuerpo, vuelta);
  const sale = r.motivo ? ', pero no ha salido: ' + r.motivo
    : r.salio ? '; GitHub lo publica en un par de minutos.'
      : '; se manda en cuanto haya conexión.';
  const aviso = cuerpo.original
    ? (aqui ? 'De vuelta al original' + sale
      : r.salio ? 'GitHub la vuelve al original; aquí se verá al publicarse.'
        : 'Vuelve al original en cuanto haya conexión.')
    : 'Guardada en este teléfono' + sale;
  const deshaz = async () => {
    devoPonFoto(p, foto);
    let d;
    try {
      d = await Er.deshazFormato(r.id);
    } catch (err) {
      devoAvisa('No se ha deshecho: ' + err.message);
      return;
    }
    if (location.hash.startsWith('#/oraciones')) await devoRepinta();
    devoAvisa(d === 'aqui' ? 'Deshecho: no había salido del teléfono.'
      : 'Deshecho aquí; GitHub lo deshace en un par de minutos.');
  };
  return { aviso: aviso, deshaz: deshaz };
}

/** Un aviso abajo, que se va solo, con una acción si la hay: «Deshacer». */
let devoAvisoReloj = null;
function devoAvisa(texto, accion, hace) {
  let a = $('#devo-aviso');
  if (!a) {
    a = document.createElement('div');
    a.id = 'devo-aviso';
    a.className = 'devo-aviso';
    a.setAttribute('role', 'status');
    document.body.appendChild(a);
  }
  a.innerHTML = '<span>' + esc(texto) + '</span>'
    + (accion ? '<button type="button">' + esc(accion) + '</button>' : '');
  a.hidden = false;
  if (accion) {
    a.querySelector('button').addEventListener('click', () => {
      a.hidden = true;
      hace();
    });
  }
  clearTimeout(devoAvisoReloj);
  devoAvisoReloj = setTimeout(() => { a.hidden = true; }, accion ? 7000 : 4000);
}

/** Quitar desde una fila: la fila se va en el acto, y el libro se rehace
 *  detrás. Desde la oración abierta, la oración se queda a la vista con su
 *  aviso de quitada, por si fue sin querer. */
async function devoQuita(id, boton) {
  const p = E.devoDe.get(id);
  const fila = boton && boton.closest('a');
  if (fila) fila.classList.add('devo-yendose');
  try {
    await devoEdita('quitar', { id: id });
  } catch (err) {
    if (fila) fila.classList.remove('devo-yendose');
    devoAvisa('No se ha quitado: ' + err.message);
    return;
  }
  if (fila) fila.remove();
  else await devoRepinta();
  devoAvisa('Quitada: ' + (p ? devoTit(p) : id), 'Deshacer',
    () => devoDevuelve(id));
}

async function devoDevuelve(id) {
  const p = E.devoDe.get(id);
  try {
    await devoEdita('devolver', { id: id });
  } catch (err) {
    devoAvisa('No se ha devuelto: ' + err.message);
    return;
  }
  // lo que se ve cambia de sitio —vuelve una fila—, así que se repinta
  await devoRepinta();
  devoAvisa('Devuelta: ' + (p ? devoTit(p) : id));
}

/** Vuelve a pintar lo que se está viendo, sin moverse de donde se estaba:
 *  por la vista entera, que en las pruebas de diseño es otra función. */
async function devoRepinta() {
  const y = window.scrollY;
  await verDevocionario.apply(null, location.hash.slice(2).split('/').slice(1)
    .map(decodeURIComponent));
  window.scrollTo(0, y);
}

/** El botón del editor dentro de una fila: quitar, o devolver si ya está
 *  quitada. Va dentro del enlace de la fila, y el oyente de la vista lo
 *  coge antes de que la fila se abra. */
function devoBotonEditor(p) {
  if (!E.editor) return '';
  if (devoQuitada(p)) {
    return '<span class="devo-ed devolver" role="button" tabindex="0" '
      + 'data-devuelve="' + esc(p.id) + '">Devolver</span>';
  }
  return '<span class="devo-ed" role="button" tabindex="0" data-quita="'
    + esc(p.id) + '" title="Quitar del libro" aria-label="Quitar del libro">'
    + ICONO.cerrar + '</span>';
}

/** La caja del editor, en la portada, debajo del buscador. */
function devoEditorCaja() {
  if (!E.editor) return '';
  const n = E.editor.quitadas.length;
  const nuevas = E.editor.nuevas.length;
  return '<section class="devo-editor"><p class="devo-editor-ojo">Editor del '
    + 'libro · sólo en este ordenador</p><p class="devo-editor-p">La × de cada '
    + 'fila quita la oración del devocionario. Lo que quites o agregues se '
    + 'guarda en <code>' + esc(E.editor.fichero) + '</code>, y lo verán todos '
    + 'cuando publiques.</p><div class="devo-chips envuelve">'
    + '<a class="devo-chip activo" href="#/oraciones/n">Agregar una oración</a>'
    + '<a class="devo-chip" href="#/oraciones/q">Quitadas <span>' + n
    + '</span></a>' + (nuevas ? '<span class="devo-editor-n">' + nuevas
      + (nuevas === 1 ? ' agregada' : ' agregadas') + '</span>' : '')
    + '</div></section>';
}

/** Las quitadas: se abren para leerlas y se devuelven. */
function pintaQuitadas() {
  if (!E.editor) return pintaDevocionario();
  const piezas = E.editor.quitadas.map((p) => E.devoDe.get(p.id) || p);
  modoPanel('Quitadas del libro');
  $('#subtitulo-dia').textContent = piezas.length
    + (piezas.length === 1 ? ' oración' : ' oraciones');
  const ids = piezas.map((p) => p.id);
  vista.innerHTML = devoAtras('#/oraciones', 'Devocionario')
    + '<p class="devo-lede">Las que no salen en el devocionario publicado. '
    + 'Siguen en el volcado de la fuente: «Devolver» las pone otra vez en su '
    + 'sitio.</p>'
    + (piezas.length ? piezas.map((p) => devoFila(p, devoDondeVive(p), null,
      true)).join('') : '<p class="aviso">No has quitado ninguna.</p>');
  E.devoVuelta = { ids: ids, href: '#/oraciones/q', rot: 'Quitadas' };
  colocaPosicion();
}

/** Lo que dice debajo del cuadro del texto. */
const DEVO_PISTA_TEXTO = 'Se escribe como en un procesador de textos, y se '
  + 've como saldrá. La barra da negrita, cursiva y rúbrica —en rojo, y la '
  + 'voz no la lee—, sangría (también con Tab), centrado, títulos, ℣ y ℟, '
  + 'tablas y columnas. Un renglón vacío separa los párrafos. Al pegar de '
  + 'Word o de una página se queda el formato que el libro sabe poner.';

/** Agregar una oración, o corregir una agregada. Se escribe como se reza:
 *  un renglón vacío separa los párrafos, y con el formato a la vista
 *  (editor-texto.js; sin él, el mismo texto con sus marcas). Basta con una
 *  lengua; con las dos, la burbuja de cada una la enseña en la suya. */
function pintaNueva(id) {
  if (!E.editor) {
    // en el teléfono con la llave, sólo el texto, con su formato: el título
    // y el sitio de una agregada se cambian en el ordenador
    const p = id && llaveEditor() ? E.devoDe.get(id) : null;
    return p ? pintaFormato(p) : pintaDevocionario();
  }
  const n = id ? devoNuevaDe(id) : null;
  const deFuente = id && !n ? E.devoDe.get(id) : null;
  if (deFuente && !deFuente.nueva) return pintaFormato(deFuente);
  if (id && !n) {
    vista.innerHTML = '<p class="aviso">Esa oración agregada ya no está.</p>';
    return;
  }
  const v = n || { c: '', s: '', f: 'oración' };
  modoPanel(n ? 'Corregir la oración' : 'Agregar una oración');
  $('#subtitulo-dia').textContent = 'Editor del devocionario';
  const opcion = (val, rot, sel) => '<option value="' + esc(val) + '"'
    + (sel ? ' selected' : '') + '>' + esc(rot) + '</option>';
  const formas = E.devoTodo.formas.map((x) => x.f);
  if (formas.indexOf(v.f) < 0) formas.push(v.f);
  const campo = (k, rot, pista) => '<label class="devo-form-campo">'
    + '<span class="devo-form-eti">' + rot + '</span>'
    + '<input class="campo" name="' + k + '" value="' + esc(v[k] || '')
    + '" autocomplete="off">'
    + (pista ? '<span class="devo-form-pista">' + pista + '</span>' : '')
    + '</label>';
  // el texto no va en un <label>: dentro lleva botones y un cuadro que se
  // escribe, y la etiqueta se llevaría los toques al <textarea> escondido
  const texto = (k, rot) => '<div class="devo-form-campo">'
    + '<span class="devo-form-eti" id="devo-eti-' + k + '">' + rot + '</span>'
    + '<textarea class="campo" name="' + k + '" rows="8" aria-labelledby='
    + '"devo-eti-' + k + '">' + esc(v[k] || '') + '</textarea>'
    + '<span class="devo-form-pista">' + DEVO_PISTA_TEXTO + '</span></div>';
  vista.innerHTML = devoAtras(n ? '#/oraciones/o/' + esc(n.id) : '#/oraciones',
    n ? 'La oración' : 'Devocionario')
    + '<form class="devo-form" novalidate>'
    + '<fieldset><legend>Dónde va</legend>'
    + '<label class="devo-form-campo"><span class="devo-form-eti">Capítulo</span>'
    + '<select class="campo" name="c">' + opcion('', 'Elige el capítulo…', !v.c)
    + E.devoTodo.caps.map((c) => opcion(c.c, c.t, c.c === v.c)).join('')
    + '</select></label>'
    + '<label class="devo-form-campo"><span class="devo-form-eti">Sección</span>'
    + '<input class="campo" name="s" list="devo-secs" value="' + esc(v.s || '')
    + '" autocomplete="off"><datalist id="devo-secs"></datalist>'
    + '<span class="devo-form-pista">Una de las del capítulo, o una nueva. '
    + 'Vacía, va suelta al principio.</span></label>'
    + '<label class="devo-form-campo"><span class="devo-form-eti">Qué es</span>'
    + '<select class="campo" name="f">' + formas.map((f) => opcion(f, f,
      f === v.f)).join('') + '</select></label></fieldset>'
    + '<fieldset><legend>En latín</legend>'
    + campo('tla', 'Título latino', 'Con sus acentos, como los demás: '
      + '«Orátio ad sanctum Ioseph».')
    + texto('la', 'Texto latino')
    + campo('fla', 'De dónde sale el latín', 'Opcional: el libro o el sitio.')
    + '</fieldset>'
    + '<fieldset><legend>En castellano</legend>'
    + campo('tes', 'Título castellano', 'Vacío, se toma el primer renglón.')
    + texto('es', 'Texto castellano')
    + campo('fes', 'De dónde sale el castellano', 'La obra, y si la hay, '
      + 'la autoridad que la aprueba.')
    + campo('url', 'Enlace', 'Opcional.')
    + '<label class="devo-form-marca"><input type="checkbox" name="oficial"'
    + (v.oficial ? ' checked' : '') + '> Es traducción aprobada</label>'
    + '</fieldset>'
    + '<p class="devo-form-error" hidden></p>'
    + '<div class="devo-form-botones"><button type="submit" class="devo-chip '
    + 'activo">' + (n ? 'Guardar los cambios' : 'Agregar al devocionario')
    + '</button>' + (n ? '<button type="button" class="devo-chip" '
      + 'data-borra>Borrar del todo</button>' : '') + '</div></form>';
  const form = vista.querySelector('.devo-form');
  const el = form.elements;
  const secs = () => {
    const c = E.devoTodo.caps.find((x) => x.c === el.c.value);
    $('#devo-secs').innerHTML = (c ? c.secs : []).map((s) =>
      '<option value="' + esc(s.s) + '">').join('');
  };
  el.c.addEventListener('change', secs);
  secs();
  // el cuadro con formato encima de cada texto; el <textarea> se queda
  // debajo, escondido y con las marcas al día, y es lo que se manda
  cargaEditorTexto().then(() => {
    if (!form.isConnected || !window.EditorTexto) return;
    EditorTexto.monta(el.la, { lengua: 'la', vacio: 'El texto en latín…' });
    EditorTexto.monta(el.es, { lengua: 'es', vacio: 'El texto en castellano…' });
  });
  const error = form.querySelector('.devo-form-error');
  const dice = (t) => { error.textContent = t; error.hidden = !t; };
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const pieza = { id: n ? n.id : null, oficial: el.oficial.checked };
    for (const k of ['c', 's', 'f', 'tla', 'la', 'fla', 'tes', 'es', 'fes', 'url']) {
      pieza[k] = el[k].value;
    }
    if (!pieza.c) return dice('Falta elegir el capítulo.');
    if (!pieza.la.trim() && !pieza.es.trim()) {
      return dice('Falta el texto, en latín o en castellano.');
    }
    if (pieza.la.trim() && !pieza.tla.trim()) {
      return dice('La oración en latín necesita su título latino.');
    }
    dice('');
    const boton = form.querySelector('[type="submit"]');
    boton.disabled = true;
    try {
      const r = await devoEdita('guardar', { pieza: pieza });
      // que se vea en la lengua en que se escribió, si en la puesta no está
      const p = E.devoDe.get(r.id);
      if (p && !devoTiene(p, E.devoLengua)) {
        ponLengua(E.devoLengua === 'es' ? 'la' : 'es');
      }
      E.devoVuelta = null;
      location.hash = '#/oraciones/o/' + r.id;
      devoAvisa(n ? 'Guardada.' : 'Agregada al devocionario.');
    } catch (err) {
      boton.disabled = false;
      dice(err.message);
    }
  });
  const borra = form.querySelector('[data-borra]');
  if (borra) {
    borra.addEventListener('click', async () => {
      if (!confirm('¿Borrar del todo «' + (n.tla || n.tes) + '»? No se puede '
        + 'devolver.')) return;
      try {
        await devoEdita('borrar', { id: n.id });
        location.hash = '#/oraciones';
        devoAvisa('Borrada.');
      } catch (err) {
        dice(err.message);
      }
    });
  }
  colocaPosicion();
}

/** Corregir una de la fuente en el cuadro con formato. Se abre el texto que
 *  se publica —el de la fuente, o el ya corregido, con la fe de erratas
 *  puesta— pasado a marcas (editor-texto.js, deBloques), y sólo se manda la
 *  lengua que cambió: la otra sigue siendo la de la fuente. El título y el
 *  sitio de la oración no se tocan aquí: son los de la fuente. */
function pintaFormato(p) {
  // en el teléfono, sin editar.py: lo guardado va a GitHub
  const tel = !E.editor;
  const corr = tel ? !p.nueva && p.corr : devoCorregida(p.id);
  modoPanel('Corregir la oración');
  $('#subtitulo-dia').textContent = 'Editor del devocionario';
  const texto = (k, rot, pista) => '<div class="devo-form-campo">'
    + '<span class="devo-form-eti" id="devo-eti-' + k + '">' + rot + '</span>'
    + '<textarea class="campo" name="' + k + '" rows="8" aria-labelledby='
    + '"devo-eti-' + k + '" disabled></textarea>'
    + '<span class="devo-form-pista">' + pista + '</span></div>';
  const lede = tel
    ? '«' + esc(devoTit(p)) + '» ' + (p.nueva ? 'es de las agregadas: aquí '
      + 'cambias su texto; el título y el sitio, desde el ordenador.'
      : 'viene de la fuente.') + ' Lo que guardes se ve aquí en el acto y va '
      + 'a GitHub, que lo aplica y vuelve a publicar la app: lo ven todos en '
      + 'un par de minutos.' + (p.nueva ? '' : ' «Volver al original» lo '
      + 'quita y la deja como viene.')
    : '«' + esc(devoTit(p)) + '» viene de la fuente. Lo que cambies aquí se '
      + 'guarda aparte, en <code>' + esc(E.editor.fichero) + '</code>, y '
      + 'manda sobre la fuente cada vez que se rehace el libro. «Volver al '
      + 'original» lo quita y la deja como viene.';
  vista.innerHTML = devoAtras('#/oraciones/o/' + esc(p.id), 'La oración')
    + '<p class="devo-lede">' + lede + '</p>'
    + '<form class="devo-form" novalidate>'
    + '<fieldset><legend>En latín</legend>'
    + texto('la', 'Texto latino', DEVO_PISTA_TEXTO) + '</fieldset>'
    + '<fieldset><legend>En castellano</legend>'
    + texto('es', 'Texto castellano', p.es ? DEVO_PISTA_TEXTO
      : (p.nueva ? 'No lo tiene' : 'La fuente no lo trae') + ': lo que '
        + 'escribas aquí será su castellano, y el primer renglón, su título en '
        + 'la lista.')
    + '</fieldset>'
    + '<p class="devo-form-error" hidden></p>'
    + '<div class="devo-form-botones"><button type="submit" class="devo-chip '
    + 'activo" disabled>Guardar los cambios</button>'
    + (corr ? '<button type="button" class="devo-chip" data-vuelve>Volver al '
      + 'original</button>' : '') + '</div></form>';
  const form = vista.querySelector('.devo-form');
  const el = form.elements;
  const boton = form.querySelector('[type="submit"]');
  const error = form.querySelector('.devo-form-error');
  const dice = (t) => { error.textContent = t; error.hidden = !t; };
  // lo que había al abrir, ya pasado por el cuadro: lo que no cambie de
  // esto no se manda
  const orig = {};
  cargaEditorTexto().then(() => {
    if (!form.isConnected) return;
    if (!window.EditorTexto) {
      dice('No se ha podido cargar el cuadro con formato (editor-texto.js).');
      return;
    }
    el.la.value = EditorTexto.deBloques(p.b || []);
    el.es.value = p.es ? EditorTexto.deBloques(p.es) : '';
    for (const [k, vacio] of [['la', 'El texto en latín…'],
      ['es', 'El texto en castellano…']]) {
      el[k].disabled = false;
      EditorTexto.monta(el[k], { lengua: k, vacio: vacio });
      orig[k] = el[k].value;
    }
    boton.disabled = false;
  });
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const cuerpo = {};
    for (const k of ['la', 'es']) {
      if (el[k].value !== orig[k]) cuerpo[k] = el[k].value;
    }
    if (!Object.keys(cuerpo).length) return dice('No has cambiado nada.');
    if ('la' in cuerpo && !cuerpo.la.trim()) {
      return dice('El texto latino no puede quedar vacío' + (tel ? '.'
        : ': para que no salga la oración está «Quitar del libro».'));
    }
    if ('es' in cuerpo && !cuerpo.es.trim()) {
      return dice('El texto castellano no puede quedar vacío.');
    }
    dice('');
    boton.disabled = true;
    try {
      const r = tel ? await devoFormatoTelefono(p, cuerpo, orig)
        : { deshaz: await devoFormatoGuarda(p.id, cuerpo), aviso: 'Guardada.' };
      // que se vea en la lengua en que se escribió, si en la puesta no está
      // (en el ordenador la pieza es otra: el libro se ha vuelto a cargar)
      if (!devoTiene(E.devoDe.get(p.id) || p, E.devoLengua)) {
        ponLengua(E.devoLengua === 'es' ? 'la' : 'es');
      }
      location.hash = '#/oraciones/o/' + p.id;
      devoAvisa(r.aviso, 'Deshacer', r.deshaz);
    } catch (err) {
      boton.disabled = false;
      dice(err.message);
    }
  });
  const vuelve = form.querySelector('[data-vuelve]');
  if (vuelve) {
    vuelve.addEventListener('click', async () => {
      vuelve.disabled = true;
      try {
        const r = tel ? await devoFormatoTelefono(p, { original: true })
          : { deshaz: await devoFormatoGuarda(p.id, { original: true }),
            aviso: 'De vuelta al original.' };
        location.hash = '#/oraciones/o/' + p.id;
        devoAvisa(r.aviso, 'Deshacer', r.deshaz);
      } catch (err) {
        vuelve.disabled = false;
        dice(err.message);
      }
    });
  }
  colocaPosicion();
}

/** El plural de cada forma, que es como se rotula una lista de ellas. */
const DEVO_PLURAL = {
  'oración': 'oraciones', 'himno': 'himnos', 'letanía': 'letanías',
  'salmo': 'salmos', 'fórmula': 'fórmulas',
  'conmemoración': 'conmemoraciones', 'súplica': 'súplicas',
  'oficio parvo': 'oficios parvos', 'jaculatoria': 'jaculatorias',
  'novena': 'novenas', 'colección': 'colecciones', 'acto': 'actos',
  'preces': 'preces', 'antífona': 'antífonas', 'cántico': 'cánticos',
  'credo': 'credos', 'secuencia': 'secuencias', 'vía crucis': 'vía crucis',
  'ofrecimiento': 'ofrecimientos', 'salterio': 'salterios',
  'rosario': 'rosarios', 'bendición': 'bendiciones',
  'acción de gracias': 'acciones de gracias', 'aclamación': 'aclamaciones',
  'ejercicio': 'ejercicios', 'pregón': 'pregones',
  'responsorio': 'responsorios', 'rito': 'ritos'
};
function devoPlural(f) { return DEVO_PLURAL[f] || f; }

/** Una línea de tiradas: 1 es rúbrica —roja y en cursiva, como en el
 *  libro— y 2 es la cursiva del original, que marca lo que sólo se dice en
 *  ciertos casos. El latín pasa por `tx()`, que es lo que apaga los acentos
 *  de quien los tiene apagados en Ajustes. */
function devoLinea(ln, enLatin) {
  return '<span class="ln">' + ln.map((tr) =>
    dvTr(tr[0], esc(enLatin ? tx(tr[1]) : tr[1]))).join('') + '</span>';
}

/** Una tirada con su formato. `k` es la suma de 1 rúbrica, 2 cursiva y 4
 *  negrita: la fuente sólo trae 0, 1 y 2, y el editor del libro (su cuadro
 *  de texto, editor-texto.js) puede juntarlas. La rúbrica va por fuera, que
 *  es lo que la voz calla. */
function dvTr(k, t) {
  if (k & 2) t = '<i>' + t + '</i>';
  if (k & 4) t = '<b>' + t + '</b>';
  if (k & 1) t = '<i class="rub">' + t + '</i>';
  return t;
}

/* ------------------------------------------ la oración, como en un misal
 * La fuente no trae la composición marcada: la trae en la hechura del
 * texto. La «V.» y la «R.» al principio del renglón, el número y el
 * asterisco del verso del salmo, la palabra en mayúsculas con que el libro
 * abre una oración —«DEUS, qui corda fidélium»—. Se lee de ahí y se compone
 * como un misal:
 *
 *  · capitular roja y la primera palabra en versalitas al empezar;
 *  · ℣ y ℟ de imprenta, en rojo;
 *  · el salmo partido en su asterisco, con el número al margen;
 *  · los rótulos —«Témpore Pascháli», «IV. Státio»— centrados entre
 *    filetes;
 *  · y la respuesta de la letanía como en el breviario: debajo de su
 *    invocación, pegada a ella y entrada, que se vea de un vistazo qué dice
 *    quien guía y qué responden todos.
 *
 * Lo que es marca y no palabra —la sigla, el número del verso, el
 * asterisco— va como rúbrica, y así la voz lo calla, igual que en las
 * horas: antes el devocionario decía «uve» y «erre» en cada versículo.
 *
 * La capitular va al principio de la oración, y además en la palabra en
 * mayúsculas que abre una oración suelta —la colecta tras el «Orémus»—;
 * pero no donde el libro abre así párrafo tras párrafo, como el Benedícite
 * o las tres partes del Gloria, que una capitular en cada verso ya no
 * marca nada. Es capitular elevada: sube sobre su renglón y no baja al
 * segundo, que hundida se le metía encima. */
const DV_SIG = /^\s*([VR])\.\s+/;
const DV_NUM = /^\s*(\d{1,3})\s+(?=\S)/;
const DV_VERSAL = /^([A-ZÁÉÍÓÚÆŒ]{2,})(?=[\s,.;:!?])/;
const DV_ROMANO = /^[IVXLCDM]+$/;
const DV_FIN_R = /\s+R\.\s*$/;
const DV_R_DENTRO = /\sR\.\s(?=\S)/g;
const DV_ELIPSIS = /,?\s*\.{3,}\s*$/;
// el asterisco va pegado a la palabra de antes —que no empiece él solo un
// renglón—, y detrás deja una marca por donde se parte el verso del salmo
const DV_AST = /(\S+)\s\*\s/g;
const DV_CORTE = '\u0001';

/* Se compone de una de dos maneras, a elegir en Ajustes › Devocionario
 * (`devoFormato`): como un misal, que es lo de arriba, o como el breviario,
 * que es la letra de las horas de la app —«V.» y «R.» en rojo, sin
 * capitular ni versalitas al empezar, los títulos en rojo a la izquierda y
 * la rúbrica como rúbrica—. Lo demás es de las dos: la letanía, el salmo,
 * el «℟.» pegado a su «℣.», lo que calla la voz. `devoCompone` dice cuál
 * toca al empezar cada oración. */
let dvMisal = true;

/** La sigla, roja; el espacio de detrás no se parte, que la sigla no se
 *  quede sola al final del renglón. */
function dvSigla(v) {
  const s = dvMisal ? (v === 'V' ? '℣.' : '℟.') : v + '.';
  return '<b class="rub dv-sg">' + s + '</b>&nbsp;';
}

/** Las tiradas de un renglón, sin el renglón: para el título y el rótulo. */
function dvTiradas(ln, enLatin) {
  return ln.map((tr) => dvTr(tr[0], esc(enLatin ? tx(tr[1]) : tr[1])))
    .join('');
}

/** Un renglón, leído: su sigla, el número de su verso, si acaba en la «R.»
 *  del estribillo, y sus tiradas sin nada de eso. */
function dvLee(ln, enLatin) {
  const tr = ln.map((x) => [x[0], enLatin ? tx(x[1]) : x[1]]);
  const o = { sig: '', num: '', tr: tr, finR: false, versal: '' };
  if (tr.length && tr[0][0] === 0) {
    let m = DV_SIG.exec(tr[0][1]);
    if (m) { o.sig = m[1]; tr[0][1] = tr[0][1].slice(m[0].length); }
    m = DV_NUM.exec(tr[0][1]);
    if (m && /\s\*\s/.test(tr.map((x) => x[1]).join(''))) {
      o.num = m[1];
      tr[0][1] = tr[0][1].slice(m[0].length);
    }
    // la palabra en mayúsculas; un número romano —«II. Mystéria
    // Luminósa»— no lo es
    m = DV_VERSAL.exec(tr[0][1]);
    if (m && !DV_ROMANO.test(m[1])) o.versal = m[1];
  }
  const u = tr[tr.length - 1];
  if (u && u[0] === 0) {
    if (DV_FIN_R.test(u[1])) {
      o.finR = true;
      u[1] = u[1].replace(DV_FIN_R, '');
    }
    u[1] = u[1].replace(DV_ELIPSIS, '…');
  }
  o.crudo = tr.map((x) => x[1]).join('');
  return o;
}

/** El texto de un renglón leído: la rúbrica y la cursiva, el «R. Amen» que
 *  viene seguido, el asterisco, y la palabra en mayúsculas en versalitas.
 *  Con `primera`, la primera palabra va en versalitas aunque no venga en
 *  mayúsculas: es la que abre la oración, la de la capitular. */
function dvCuerpo(o, primera) {
  return o.tr.map((x, i) => {
    let t = esc(x[1]);
    if (x[0]) return dvTr(x[0], t);
    t = t.replace(DV_R_DENTRO, () => ' ' + dvSigla('R'))
      .replace(DV_AST, '<span class="dv-junto">$1 <b class="rub dv-ast">*'
        + '</b></span>' + DV_CORTE);
    if (i === 0 && o.versal) {
      t = '<span class="dv-vs">' + o.versal.charAt(0)
        + o.versal.slice(1).toLowerCase() + '</span>'
        + t.slice(o.versal.length);
    } else if (i === 0 && primera) {
      const w = /^[^\s,.;:!?&<]+/.exec(t);
      if (w) t = '<span class="dv-vs">' + w[0] + '</span>' + t.slice(w[0].length);
    }
    return t;
  }).join('');
}

/* El canto de dos coros que se turnan, como la Pedida de posada: los
 * peregrinos afuera y los posaderos adentro. En el texto cada estrofa abre
 * con un renglón que es todo rúbrica, el nombre de quien la canta, y así se
 * lee bien en cualquier versión de la app. Aquí se reconoce por esa hechura
 * —dos nombres, siempre turnándose— y se compone como en los cuadernillos
 * de las posadas: dos columnas enfrentadas, con el nombre arriba de cada
 * una. Donde no caben —en el teléfono de pie no caben—, una sola, con el
 * nombre en cada estrofa y la segunda voz entrada, para que de un vistazo
 * se vea cuál es de afuera y cuál de adentro (estilos.css, .dv-dlg-caja).
 * Sin capitular: no es una oración que empieza, son dos coros. */
function dvVoces(bs) {
  if (bs.length < 4 || bs.some((b) => b.k !== 'p')) return null;
  const rot = bs.map((b) => (b.t.length > 1 && b.t[0].length
    && b.t[0].every((x) => x[0] & 1)
    ? b.t[0].map((x) => x[1]).join('').trim() : ''));
  if (!rot[0] || !rot[1] || rot[0] === rot[1]) return null;
  return rot.every((r, i) => r === rot[i % 2]) ? rot.slice(0, 2) : null;
}

function dvDialogo(bs, la) {
  const leidos = bs.map((b) => b.t.map((ln) => dvLee(ln, la)));
  // el nombre arriba de la columna, y lo que va entre paréntesis —dónde
  // está el coro— debajo y más chico, como en la imagen del cuadernillo
  const cab = (i) => {
    const r = leidos[i][0].crudo.trim().replace(/[:.]\s*$/, '');
    const m = /^(.*?)\s*\(([^)]*)\)$/.exec(r);
    return '<div class="dv-dlg-cab dv-dlg-' + (i ? 'b' : 'a')
      + '"><span class="rub">' + esc(m ? m[1] : r) + '</span>'
      + (m ? '<i class="rub">(' + esc(m[2]) + ')</i>' : '') + '</div>';
  };
  const h = [cab(0), cab(1)];
  leidos.forEach((os, i) => {
    h.push('<p class="ordo-p dv-dlg-' + (i % 2 ? 'b' : 'a') + '">'
      + os.map((o, k) => '<span class="ln' + (k ? '' : ' dv-dlg-rot') + '">'
        + (o.sig ? dvSigla(o.sig) : '')
        + dvCuerpo(o, false).split(DV_CORTE).join(' ') + '</span>').join('')
      + '</p>');
  });
  return '<div class="dv-dlg-caja"><div class="dv-dialogo">' + h.join('')
    + '</div></div>';
}

/** Un bloque de los datos, con su clase. El latín los trae como objetos
 *  —título, epígrafe, rúbrica, párrafo— y el castellano como renglones
 *  sueltos; lo que el editor del libro compuso con formato, en las dos
 *  lenguas como objeto: el párrafo con la marca de cada renglón (`m`), la
 *  tabla y las columnas (Enchiridion/src/5_app.py, «el texto con formato»). */
function dvBloque(b) {
  if (Array.isArray(b)) return { k: 'p', t: b };
  if (b.tabla) return { k: 'tabla', filas: b.tabla, enc: !!b.enc };
  if (b.cols) return { k: 'cols', cols: b.cols };
  return { k: b.h === 1 ? 'tit' : b.h === 2 ? 'epi' : b.r ? 'rub' : 'p',
    t: b.t, m: b.m && b.m.some(Boolean) ? b.m : null };
}

/** La oración en una lengua, compuesta. El latín trae título, epígrafe y
 *  rúbrica en bloques aparte; el castellano, párrafos y nada más. */
function devoCompone(p, l) {
  dvMisal = E.cfg.devoFormato !== 'breviario';
  const la = l !== 'es';
  const bs = ((la ? p.b : p.es) || []).map(dvBloque);
  if (dvVoces(bs)) return dvDialogo(bs, la);
  return dvPinta(bs, la, false);
}

/** Un renglón suelto, colgado de su sigla: el de la tabla y el que el
 *  editor marcó con sangría o centrado. */
function dvRenglon(o, clases, vs) {
  let t = dvCuerpo(o, vs).split(DV_CORTE).join(' ');
  if (o.finR) t += ' ' + dvSigla('R').replace('&nbsp;', '');
  if (o.sig) t = dvSigla(o.sig) + t;
  return '<span class="ln' + clases + (o.sig ? ' sigla' : '') + '">' + t
    + '</span>';
}

/** La tabla que compuso el editor. Cada casilla lleva su párrafo, que es lo
 *  que la voz lee —fila a fila, como se lee una tabla—; la de títulos va en
 *  la cabecera. Sin capitular: no es la oración que empieza. */
function dvTabla(b, la) {
  const casilla = (c, tag) => {
    const os = c.map((ln) => dvLee(ln, la));
    return '<' + tag + '>' + (os.length ? '<p class="ordo-p dv-celda">'
      + os.map((o) => dvRenglon(o, '', false)).join('') + '</p>' : '')
      + '</' + tag + '>';
  };
  const fila = (f, tag) => '<tr>' + f.map((c) => casilla(c, tag)).join('')
    + '</tr>';
  const cuerpo = b.enc ? b.filas.slice(1) : b.filas;
  return '<div class="dv-tabla-caja"><table class="dv-tabla">'
    + (b.enc && b.filas.length ? '<thead>' + fila(b.filas[0], 'th')
      + '</thead>' : '')
    + '<tbody>' + cuerpo.map((f) => fila(f, 'td')).join('') + '</tbody>'
    + '</table></div>';
}

/** Las columnas que compuso el editor: lado a lado donde caben, y en el
 *  teléfono de pie una debajo de otra (estilos.css, .dv-cols-caja). Cada una
 *  se compone como la oración, sin capitular. */
function dvColumnas(b, la) {
  return '<div class="dv-cols-caja"><div class="dv-cols dv-cols-'
    + Math.min(b.cols.length, 3) + '">' + b.cols.map((c) => '<div class="dv-col">'
      + dvPinta(c.map(dvBloque), la, true) + '</div>').join('')
    + '</div></div>';
}

/** Los bloques, compuestos. `dentro` es la columna, donde no va capitular. */
function dvPinta(bs, la, dentro) {
  // los párrafos de texto, leídos de antemano: la capitular de la palabra
  // en mayúsculas mira si el de antes y el de después abren igual
  const leidos = bs.map((b) => (b.k === 'p' ? b.t.map((ln) => dvLee(ln, la))
    : null));
  const abreVersal = (j) => !!(leidos[j] && leidos[j][0]
    && leidos[j][0].versal);
  const vecino = (i, d) => {
    for (let j = i + d; j >= 0 && j < bs.length; j += d) {
      if (leidos[j]) return abreVersal(j);
    }
    return false;
  };
  let empezada = dentro;
  // el «℣.» y su «℟.» vienen en párrafos aparte, y son una sola cosa
  // partida en dos: el «℟.» que sigue a un «℣.» va pegado a él
  let traeV = false;
  const h = [];
  bs.forEach((b, i) => {
    const eraV = traeV;
    traeV = false;
    if (b.k === 'tabla') {
      h.push(dvTabla(b, la));
      empezada = true;
      return;
    }
    if (b.k === 'cols') {
      h.push(dvColumnas(b, la));
      empezada = true;
      return;
    }
    if (b.k === 'tit') {
      // el título entre filetes; si trae un segundo renglón —el de la
      // estación del vía crucis—, debajo y en letra de texto
      const lns = b.t.map((ln) => dvTiradas(ln, la));
      h.push('<h3 class="devo-tit dv-tit"><span class="dv-filete"><span>'
        + lns[0] + '</span></span>' + lns.slice(1).map((x) =>
          '<span class="dv-tit-sub">' + x + '</span>').join('') + '</h3>');
      return;
    }
    if (b.k === 'epi') {
      h.push('<p class="devo-epi">' + b.t.map((ln) => devoLinea(ln, la))
        .join('') + '</p>');
      return;
    }
    if (b.k === 'rub') {
      // el rótulo corto —«Per annum», «Ad grana majóra»— entre filetes; la
      // rúbrica que da una indicación —«hic moráre ad…», «A Septuagésima
      // usque ad Pascha…»— se queda como estaba, que no es un rótulo. En el
      // breviario, todas como rúbrica
      const txt = b.t.map((ln) => ln.map((x) => x[1]).join('')).join(' ')
        .replace(/:\s*$/, '').trim();
      if (dvMisal && txt.length <= 40 && /^\p{Lu}/u.test(txt)) {
        h.push('<p class="ordo-rub dv-rot"><span>' + esc(la ? tx(txt) : txt)
          + '</span></p>');
      } else {
        h.push('<p class="ordo-p ordo-rub">' + b.t.map((ln) =>
          devoLinea(ln, la)).join('') + '</p>');
      }
      return;
    }
    const os = leidos[i];
    if (!os.length) return;
    const primero = !empezada;
    empezada = true;
    // la capitular y la primera palabra en versalitas son del misal
    const vs = dvMisal && primero && !os[0].sig;
    const cap = dvMisal && !os[0].sig && (primero
      || (abreVersal(i) && !vecino(i, -1) && !vecino(i, 1)));

    // lo que el editor marcó —sangría, centrado— manda: se compone como lo
    // dejó, sin adivinar la letanía ni el salmo
    if (b.m) {
      const lns = os.map((o, k) => {
        const mk = b.m[k] || '';
        return dvRenglon(o, (mk === '^' ? ' dv-centro'
          : mk ? ' dv-s' + mk.length : '')
          + (k === 0 && cap && mk !== '^' ? ' dv-cap' : ''), k === 0 && vs);
      });
      h.push('<p class="ordo-p">' + lns.join('') + '</p>');
      return;
    }

    // la letanía, como en el breviario: la respuesta debajo de su
    // invocación, pegada a ella y entrada
    if (os.length === 2 && !os[0].sig && os[1].sig === 'R') {
      h.push('<p class="ordo-p"><span class="ln' + (cap ? ' dv-cap' : '')
        + '">' + dvCuerpo(os[0], vs).split(DV_CORTE).join(' ')
        + '</span><span class="ln dv-resp">' + dvSigla('R')
        + dvCuerpo(os[1], false).split(DV_CORTE).join(' ') + '</span></p>');
      return;
    }

    // el verso del salmo: el número al margen y partido en su asterisco
    if (os.length === 1 && /\s\*\s/.test(os[0].crudo)) {
      const o = os[0];
      const partes = dvCuerpo(o, vs).split(DV_CORTE);
      h.push('<p class="ordo-p dv-salmo">'
        + (o.num ? '<span class="rub dv-vnum">' + o.num + '</span>' : '')
        + partes.map((t, k) => '<span class="ln'
          + (k ? ' dv-mitad' : cap ? ' dv-cap' : '')
          + '">' + (k === 0 && o.sig ? dvSigla(o.sig) : '') + t
          + (k === partes.length - 1 && o.finR ? ' ' + dvSigla('R') : '')
          + '</span>').join('') + '</p>');
      return;
    }

    // lo demás, renglón a renglón, colgado de su sigla
    const solo = os.length === 1 ? os[0].sig : '';
    traeV = solo === 'V';
    const lns = os.map((o, k) => dvRenglon(o, k === 0 && cap ? ' dv-cap' : '',
      k === 0 && vs));
    h.push('<p class="ordo-p' + (eraV && solo === 'R' ? ' dv-pegado' : '')
      + '">' + lns.join('') + '</p>');
  });
  return h.join('');
}

/** Qué es cada forma, en un renglón. La página de las formas lo pone junto
 *  a su nombre, y el filtro de una forma, debajo del título: «letanía» no le
 *  dice nada a quien no ha rezado ninguna, y un devocionario es también para
 *  aprender a rezar. */
const DEVO_QUE = {
  'oración': 'Una plegaria en prosa, dicha de una vez: la forma más común.',
  'himno': 'Poesía en estrofas medidas, para cantarse; los del Breviario '
    + 'abren cada hora.',
  'letanía': 'Una cadena de invocaciones, cada una con la misma respuesta: '
    + '«ora pro nobis», «miserére nobis».',
  'salmo': 'Uno de los ciento cincuenta del Salterio, la oración de Israel '
    + 'que la Iglesia hizo suya.',
  'fórmula': 'Lo que se aprende de memoria: los mandamientos, las '
    + 'bienaventuranzas, los frutos del Espíritu.',
  'conmemoración': 'Antífona, versículo y oración de un misterio o de un '
    + 'santo, que se añaden a otra oración.',
  'súplica': 'Una petición confiada, más larga que una jaculatoria, para un '
    + 'momento o una necesidad.',
  'oficio parvo': 'Un oficio breve, con sus horas como el Breviario, que no '
    + 'cambia de un día a otro.',
  'jaculatoria': 'Una frase breve que se lanza —eso dice su nombre: '
    + '«iaculum» es el dardo— a lo largo del día.',
  'novena': 'Nueve días seguidos de oración, por una intención o para '
    + 'preparar una fiesta.',
  'colección': 'Varias oraciones que la tradición reúne bajo un nombre, como '
    + 'las de antes de la misa repartidas por la semana.',
  'acto': 'Una declaración breve de fe, de esperanza, de caridad o de '
    + 'contrición: decirla es hacerla.',
  'preces': 'Versículos y respuestas que se alternan, con su oración al '
    + 'final, como el Ángelus.',
  'antífona': 'Un canto breve: el que enmarca un salmo, o el saludo a la '
    + 'Virgen con que acaba el día.',
  'cántico': 'Un canto de la Escritura que no está en el Salterio: el '
    + 'Magníficat, el Benedictus, el Nunc dimittis.',
  'credo': 'Un símbolo de la fe: el de los Apóstoles, el de Nicea, el '
    + '«Quicúmque».',
  'secuencia': 'Un poema que en ciertas fiestas se canta en la misa antes '
    + 'del Evangelio: Víctimæ pascháli, Lauda Sion.',
  'vía crucis': 'Las estaciones del camino de Cristo al Calvario, cada una '
    + 'con su meditación y su oración.',
  'ofrecimiento': 'Se pone en manos de Dios el día, la obra o uno mismo.',
  'salterio': 'Salmos escogidos que se rezan seguidos: los siete '
    + 'penitenciales, los graduales.',
  'rosario': 'Los misterios de la vida de Cristo, meditados al paso de las '
    + 'cuentas.',
  'bendición': 'Se pide el favor de Dios sobre algo: aquí, sobre la mesa, '
    + 'antes y después de comer.',
  'acción de gracias': 'Lo que se dice después de recibir un don.',
  'aclamación': 'Un grito breve de alabanza: el Sanctus, las alabanzas '
    + 'divinas.',
  'ejercicio': 'Una devoción guiada paso a paso, con su orden de oraciones.',
  'pregón': 'El anuncio solemne de la Pascua, que se canta en la Vigilia.',
  'responsorio': 'Un canto de respuesta: un versículo y la parte que se '
    + 'repite tras él.',
  'rito': 'Una ceremonia de la Iglesia con sus palabras: aquí, la '
    + 'recomendación del alma.'
};

/** Y de cada familia de formas, de dónde le viene el nombre. */
const DEVO_FAMILIA = {
  'De la Escritura': 'Lo que se reza con las palabras mismas de la Biblia.',
  'Del canto': 'Lo que nació para cantarse.',
  'Del rezo en coro': 'Lo que se dice a dos voces: uno propone y todos '
    + 'responden.',
  'De la devoción': 'Ejercicios de piedad con su propio orden, de varios '
    + 'días o de varias partes.',
  'De la liturgia': 'La oración en prosa, al modo de la liturgia, y las '
    + 'bendiciones.',
  'De lo que uno dice': 'Lo que se dice en primera persona, con palabras '
    + 'propias de quien reza.',
  'De la doctrina': 'Lo que se aprende para saberlo: los credos y las '
    + 'fórmulas del catecismo.',
  'Varias en una': 'Series de oraciones que la tradición reza juntas.'
};

/** Los capítulos van numerados como en un libro, en romanos. */
function romano(n) {
  let r = '';
  for (const [v, l] of [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) {
    while (n >= v) { r += l; n -= v; }
  }
  return r;
}

function mayuscula(t) { return t.charAt(0).toUpperCase() + t.slice(1); }

/** Cuántas son y cuántas tienen ya castellano: lo que se encuentra al abrir
 *  un capítulo, dicho antes de bajar por él. */
function devoCuenta(piezas) {
  const n = piezas.length;
  const es = piezas.filter((p) => p.es).length;
  // en español todas lo tienen, y decirlo sería decir nada
  if (E.devoLengua === 'es') return n + (n === 1 ? ' oración' : ' oraciones');
  return n + (n === 1 ? ' oración' : ' oraciones') + ' · '
    + (es ? es + ' con castellano'
      : (n === 1 ? 'sólo en latín' : 'todas sólo en latín'));
}

/** De dónde sale lo que se está leyendo. El latín, del sitio; el
 *  castellano, de donde diga su ficha; y la hora, del Breviario. Va como una
 *  ficha de biblioteca: el nombre de cada dato arriba y el dato debajo. */
function devoProcedencia(p) {
  const f = p.fes || null;
  let la = '<dt>Latín</dt><dd>Texto tradicional, transcrito del '
    + '<i>Thesaurus Precum Latinarum</i> de Michael Martin'
    + (p.anio ? ' (la fuente fecha esta versión en ' + esc(p.anio) + ')' : '')
    + '. Ortografía eclesiástica y acentuación puestas aquí'
    + (p.orto ? ', salvo la ortografía, que es la de la ' + esc(p.orto) : '')
    + '.</dd>';
  // la que agregó el editor no viene del Thesaurus: dice lo que él dijo
  if (p.nueva) {
    la = '<dt>Latín</dt><dd>' + (!devoTiene(p, 'la')
      ? 'Esta oración no tiene texto latino.'
      : 'Agregada al devocionario por su editor'
        + (p.fla ? '. Sale de ' + esc(p.fla) : '') + '.') + '</dd>';
  }
  const h = [la];
  if (f) {
    h.push('<dt>Castellano</dt><dd><span class="devo-sello'
      + (f.oficial ? ' oficial' : '') + '">'
      + (f.oficial ? 'traducción aprobada' : 'versión no oficial')
      + (f.territorio ? ' · ' + esc(f.territorio) : '') + '</span>'
      + esc(f.obra || (p.nueva ? 'Agregada al devocionario por su editor' : ''))
      + (f.autoridad ? ' · ' + esc(f.autoridad) : '')
      + (f.que_es ? ' · ' + esc(f.que_es) : '') + '.'
      + (f.aviso ? '<br>' + esc(f.aviso) : '')
      + (f.url ? '<br><a href="' + esc(f.url) + '" target="_blank" '
        + 'rel="noreferrer">' + esc(f.url) + '</a>' : '') + '</dd>');
  } else {
    h.push('<dt>Castellano</dt><dd>Todavía no. No significa que no exista '
      + 'traducción: significa que aquí no se ha verificado cuál es ni de '
      + 'dónde sale.</dd>');
  }
  if (p.hora) {
    h.push('<dt>La hora</dt><dd>El Breviario la canta en ' + esc(p.hora)
      + (p.dia ? ' del ' + esc(p.dia) : '')
      + (p.tpo ? ' en ' + esc(p.tpo) : '')
      + '. Lo dice el Breviario de Divinum Officium'
      + (p.hsrc ? ', en «' + esc(p.hsrc) + '»' : '') + '.</dd>');
  }
  if (p.comp) {
    h.push('<dt>Del Compendio</dt><dd>Es la número ' + p.comp + ' del '
      + 'apéndice de oraciones comunes del Compendio del Catecismo de la '
      + 'Iglesia Católica.</dd>');
  }
  return '<details class="devo-fuente"><summary>De dónde sale esto'
    + '</summary><dl>' + h.join('') + '</dl></details>';
}

/** A qué hora la canta el Breviario, cuando lo dice. */
function devoHora(p) {
  return p.hora ? p.hora + (p.dia ? ' del ' + p.dia
    : (p.tpo ? ' · ' + p.tpo : '')) : '';
}

/** Lo que la fila dice de una pieza sin abrirla: qué es —en versalitas y
 *  en rojo, como la rúbrica que la anunciaría en el libro—, a qué hora se
 *  canta si el Breviario lo dice, y si todavía no tiene castellano. */
function devoSena(p) {
  const s = ['<span class="devo-forma">' + esc(p.f) + '</span>'];
  if (p.hora) s.push(esc(devoHora(p)));
  if (!p.es && E.devoLengua !== 'es') s.push('<i>sólo en latín</i>');
  return '<small class="devo-sena">' + s.join(' · ') + '</small>';
}

/** Una fila de la lista. `ctx` es de dónde viene la pieza, y se pone en las
 *  listas que atraviesan el libro —un filtro, una búsqueda—, donde sin eso
 *  no se sabría en qué capítulo vive. `num` es su número en una lista que
 *  tiene orden propio: la del Compendio.
 *
 *  En latín, el título latino y el castellano debajo; en español, sólo el
 *  castellano, y sin lo que distingue dos versiones latinas, que en
 *  castellano no se distinguen por eso. */
function devoFila(p, ctx, num, sinEstrella) {
  const es = E.devoLengua === 'es';
  return '<a class="devo-fila" href="#/oraciones/o/' + esc(p.id) + '">'
    + (num ? '<span class="devo-num">' + num + '</span>' : '')
    + '<span class="devo-fila-cuerpo">'
    + (ctx ? '<span class="devo-ctx">' + esc(ctx) + '</span>' : '')
    + '<span class="devo-la" lang="' + devoLangTit(p) + '">'
    + esc(devoTit(p)) + '</span>'
    // la estrella de la favorita, en las listas que no son la de ellas
    + (!sinEstrella && esFavorita(p.id) ? '<span class="devo-estrella" '
      + 'title="Favorita">' + ICONO.estrella + '</span>' : '')
    + (p.comp && !num ? '<span class="devo-marca">Compendio</span>' : '')
    + (p.dist && !es ? '<span class="devo-dist">' + esc(p.dist) + '</span>' : '')
    // el castellano debajo del latín; la que no tiene latín ya lo lleva
    // arriba, y repetido sería decir dos veces lo mismo
    + (p.tes && p.tla && !es ? '<span class="devo-es">' + esc(p.tes)
      + '</span>' : '')
    + devoSena(p) + '</span>' + devoBotonEditor(p) + '</a>';
}

/** La fila de una devoción de varias partes: se abre y dentro están. */
function devoFilaCol(partes) {
  const p = partes[0];
  return '<a class="devo-fila devo-fila-col" href="#/oraciones/k/'
    + encodeURIComponent(p.col) + '"><span class="devo-fila-cuerpo">'
    + '<span class="devo-la">' + esc(p.colt) + '</span>'
    + '<small class="devo-sena"><span class="devo-forma">' + partes.length
    + ' ' + esc(p.colq || 'partes') + '</span>'
    // no se dice dos veces lo mismo: «3 letanías», no «3 letanías · letanías»
    + (devoPlural(p.f) === p.colq ? '' : ' · ' + esc(devoPlural(p.f)))
    + (partes.some((x) => x.es) ? '' : ' · <i>sólo en latín</i>')
    + '</small></span></a>';
}

/** Una lista de piezas, con las colecciones plegadas en una fila. Cuando
 *  pasa de doce, se corta por lo que es cada pieza: en una lista larga lo
 *  que el ojo busca es «las letanías», no la letra con que empiezan.
 *
 *  `ids`, si se da, se llena con las oraciones sueltas en el orden en que
 *  salen: es la lista que se recorre luego con «anterior» y «siguiente». */
function devoLista(piezas, opc) {
  const o = opc || {};
  const vistas = new Set();
  const filas = [];
  for (const p of piezas) {
    if (devoEnCol(p) && !o.sinPlegar) {
      if (vistas.has(p.col)) continue;
      vistas.add(p.col);
      filas.push({ col: p.col, f: p.f, partes: E.devoCol.get(p.col) });
    } else filas.push({ p: p });
  }
  if (!filas.length) return '<p class="aviso">Aquí no hay nada todavía.</p>';
  const fila = (x) => {
    if (x.col) return devoFilaCol(x.partes);
    if (o.ids) o.ids.push(x.p.id);
    return devoFila(x.p, o.ctx && o.ctx(x.p), null, o.sinEstrella);
  };
  if (filas.length <= 12 || o.sinCortes) return filas.map(fila).join('');
  const por = new Map();
  for (const x of filas) {
    const f = x.col ? x.f : x.p.f;
    if (!por.has(f)) por.set(f, []);
    por.get(f).push(x);
  }
  const orden = E.devo.formas.map((x) => x.f);
  const claves = [...por.keys()].sort(
    (a, b) => orden.indexOf(a) - orden.indexOf(b));
  return claves.map((f) => '<h3 class="devo-sub">' + esc(devoPlural(f))
    + ' <span class="devo-n">' + por.get(f).length + '</span></h3>'
    + por.get(f).map(fila).join('')).join('');
}

function devoAtras(href, rotulo) {
  return '<a class="devo-atras" href="' + href + '">' + ICONO.izq
    + esc(rotulo) + '</a>';
}

/** Una entrada del índice, como en un libro: el número, el título, los
 *  puntos guía y, donde iría la página, cuántas oraciones; y debajo, de qué
 *  trata. */
function devoEntrada(href, titulo, pista, n, num) {
  return '<a class="devo-entrada" href="' + href + '">'
    + (num ? '<span class="devo-entrada-num">' + num + '</span>' : '')
    + '<span class="devo-entrada-cuerpo"><span class="devo-entrada-linea">'
    + '<span class="devo-entrada-t">' + esc(titulo) + '</span>'
    + '<span class="devo-entrada-guia" aria-hidden="true"></span>'
    + '<span class="devo-entrada-n">' + n + '</span></span>'
    + (pista ? '<span class="devo-entrada-p">' + esc(pista) + '</span>' : '')
    + '</span></a>';
}

/* Los filtros. No son carpetas: una pieza vive en un solo capítulo, y esto
 * atraviesa el libro entero para juntar lo que es de la misma clase. En la
 * portada van envueltos, que se vean todos; en una lista filtrada, en una
 * tira que se desliza, para no comerse la pantalla. */
function devoEnlaceFiltro(f, l) {
  return '#/oraciones/f/' + encodeURIComponent(f || '-') + (l ? '/' + l : '');
}

function devoChipsForma(forma, lengua, envuelve) {
  const h = ['<div class="devo-chips' + (envuelve ? ' envuelve' : '') + '">'];
  for (const x of E.devo.formas.slice(0, 12)) {
    const act = x.f === forma;
    h.push('<a class="devo-chip' + (act ? ' activo' : '') + '" href="'
      + devoEnlaceFiltro(act ? null : x.f, lengua) + '"'
      + (act ? ' aria-current="true"' : '') + '>' + esc(devoPlural(x.f))
      + ' <span>' + x.n + '</span></a>');
  }
  h.push('<a class="devo-chip devo-chip-mas" href="#/oraciones/f">'
    + 'todas las formas…</a></div>');
  return h.join('');
}

/** Con castellano o sólo en latín, y cuántas hay de cada, contadas dentro
 *  de la forma que esté puesta. */
function devoChipsLengua(forma, lengua, envuelve) {
  const base = E.devo.piezas.filter((p) => !forma || p.f === forma);
  const es = base.filter((p) => p.es).length;
  const chip = (l, rot, n) => '<a class="devo-chip'
    + (lengua === l ? ' activo' : '') + '" href="'
    + devoEnlaceFiltro(forma, lengua === l ? null : l) + '"'
    + (lengua === l ? ' aria-current="true"' : '') + '>' + rot
    + ' <span>' + n + '</span></a>';
  return '<div class="devo-chips' + (envuelve ? ' envuelve' : '') + '">'
    + chip('es', 'con castellano', es)
    + chip('la', 'sólo en latín', base.length - es) + '</div>';
}

function devoDondeVive(p) {
  const c = E.devoCap.get(p.c);
  return (c ? c.t : 'Devocionario') + (p.s ? ' · ' + p.s : '');
}

/** La lista de la que se ha llegado a una oración, para volver a ella y
 *  para pasar a la de al lado sin volver. Si se vino de una lista —un
 *  capítulo, un filtro, una búsqueda, las del Compendio— es ésa, que es la
 *  que se estaba recorriendo; si se llegó de fuera, la de su sitio en el
 *  libro. */
function devoListaDe(p) {
  const v = E.devoVuelta;
  if (v && v.ids.indexOf(p.id) >= 0) return v;
  if (devoEnCol(p)) {
    return { ids: E.devoCol.get(p.col).map((x) => x.id),
      href: '#/oraciones/k/' + encodeURIComponent(p.col), rot: p.colt };
  }
  const ids = E.devo.piezas.filter((x) => x.c === p.c && !devoEnCol(x)
    && (x.s || null) === (p.s || null)).map((x) => x.id);
  if (p.s) {
    return { ids: ids, rot: p.s, href: '#/oraciones/s/'
      + encodeURIComponent(p.c) + '/' + encodeURIComponent(p.s) };
  }
  const c = E.devoCap.get(p.c);
  return { ids: ids, href: '#/oraciones/c/' + encodeURIComponent(p.c),
    rot: c ? c.t : 'Devocionario' };
}

/** Al pie de la oración, la de antes y la de después en la misma lista: una
 *  novena se reza de corrido, y volver al índice entre parte y parte es
 *  perder el hilo. */
function devoPasa(l, i) {
  if (i < 0 || l.ids.length < 2) return '';
  const una = (k, cual) => {
    const q = E.devoDe.get(l.ids[k]);
    if (!q) return '<span></span>';
    return '<a class="devo-pasa-' + cual + '" href="#/oraciones/o/'
      + esc(q.id) + '"><small>'
      + (cual === 'antes' ? ICONO.izq + 'Anterior' : 'Siguiente' + ICONO.der)
      + '</small><span lang="' + devoLangTit(q) + '">' + esc(devoTit(q))
      + '</span></a>';
  };
  return '<nav class="devo-pasa" aria-label="Otras oraciones de esta lista">'
    + '<p class="devo-pasa-donde">' + (i + 1) + ' de ' + l.ids.length + ' · '
    + esc(l.rot) + '</p>'
    + (i > 0 ? una(i - 1, 'antes') : '<span></span>')
    + (i < l.ids.length - 1 ? una(i + 1, 'luego') : '<span></span>')
    + '</nav>';
}

function pintaOracion(id) {
  const p = E.devoDe.get(id);
  if (!p) {
    vista.innerHTML = '<p class="aviso">No encuentro esa oración.</p>';
    return;
  }
  E.devoPieza = p;
  // Se ve en una lengua cada vez: la de la burbuja, si la oración la tiene
  // —con «Todo», el latín, que es la del libro—, y si tiene las dos, un
  // cuadrito arriba pasa a la otra sin salir de ella
  const hay = { la: devoTiene(p, 'la'), es: devoTiene(p, 'es') };
  let ver = E.devoVer && E.devoVer.id === p.id ? E.devoVer.l
    : (E.devoLengua === 'es' ? 'es' : 'la');
  if (!hay[ver]) ver = ver === 'es' ? 'la' : 'es';
  E.devoVer = { id: p.id, l: ver };
  modoPanel(devoTit(p, ver));
  const l = devoListaDe(p);
  // la ficha: qué es —y un toque lleva a las demás de su clase—, si es del
  // Compendio, a qué hora la canta el Breviario y en qué lenguas está
  const ficha = [
    devoBotonFav(p),
    '<a class="devo-insignia enlace" href="' + devoEnlaceFiltro(p.f) + '">'
    + esc(p.f) + '</a>',
    p.comp ? '<a class="devo-insignia enlace" href="#/oraciones/p">'
      + 'Compendio · ' + p.comp + '</a>' : '',
    p.hora ? '<span class="devo-insignia">' + esc(devoHora(p)) + '</span>'
      : '',
    hay.la && hay.es ? '' : '<span class="devo-insignia apagada">'
      + (hay.la ? 'sólo en latín' : 'sólo en castellano') + '</span>'
  ];
  // en el editor, quitarla; y si es de las agregadas, corregirla
  if (E.editor && !devoQuitada(p)) {
    ficha.push('<button type="button" class="devo-insignia devo-quitar" '
      + 'data-quita="' + esc(p.id) + '">' + ICONO.cerrar
      + '<span>Quitar del libro</span></button>');
  }
  if (E.editor && p.nueva && devoNuevaDe(p.id)) {
    ficha.push('<a class="devo-insignia enlace" href="#/oraciones/e/'
      + esc(p.id) + '">Corregir</a>');
  }
  // y si es de la fuente, corregirla en el cuadro con formato, y volverla a
  // como viene si ya se cambió; en el teléfono con la llave, también, y
  // también las agregadas, aunque allí sólo su texto
  if ((E.editor && !p.nueva && !devoQuitada(p)) || (!E.editor && llaveEditor())) {
    ficha.push('<a class="devo-insignia enlace" href="#/oraciones/e/'
      + esc(p.id) + '">Corregir</a>');
    if (!p.nueva && (E.editor ? devoCorregida(p.id) : p.corr)) {
      ficha.push('<button type="button" class="devo-insignia devo-original" '
        + 'data-original="' + esc(p.id) + '" title="Quitar lo que cambiaste: '
        + 'el texto vuelve a como viene de la fuente">Volver al original'
        + '</button>');
    }
  }
  // La oración va en una caja de las que se rezan, la misma que la hora y
  // el formulario: con eso se dice en alta voz y se sigue con los mandos,
  // sin que el reproductor sepa que esto es el devocionario.
  vista.innerHTML = devoAtras(l.href, l.rot)
    + (devoQuitada(p) ? '<p class="devo-quitada">Esta oración está quitada '
      + 'del libro: no sale en el devocionario publicado. <span class="devo-ed '
      + 'devolver" role="button" tabindex="0" data-devuelve="' + esc(p.id)
      + '">Devolver</span></p>' : '')
    + '<p class="devo-ficha">' + ficha.join('') + '</p>'
    + (hay.la && hay.es ? devoCuadritos(ver) : '')
    + '<section class="hora-sec devo-sec" data-cl="oracion">'
    + '<div class="devo">' + devoTexto(p, ver) + '</div></section>'
    + devoProcedencia(p) + devoPasa(l, l.ids.indexOf(p.id));
  devoTituloOracion(p, ver);
  const fav = $('#devo-fav');
  fav.addEventListener('click', () => {
    const si = cambiaFavorita(p.id);
    fav.classList.toggle('activa', si);
    fav.setAttribute('aria-pressed', si);
    fav.querySelector('span').textContent = devoRotuloFav(si);
  });
  // el cuadrito cambia la lengua de esta oración, y sólo de ésta: la de al
  // lado se abre otra vez en la de la burbuja
  vista.querySelectorAll('[data-ver]').forEach((b) =>
    b.addEventListener('click', () => {
      if (b.dataset.ver === E.devoVer.l) return;
      E.devoVer = { id: p.id, l: b.dataset.ver };
      vista.querySelector('.devo').innerHTML = devoTexto(p, b.dataset.ver);
      vista.querySelectorAll('[data-ver]').forEach((x) =>
        x.setAttribute('aria-checked', String(x === b)));
      devoTituloOracion(p, b.dataset.ver);
      vozTrasPintar();
    }));
  // y la letra y el altavoz a la mano: la cabecera se queda arriba al bajar,
  // así que las dos aes están a mano a media oración y no sólo al empezar.
  // El panel esconde el renglón de abajo —en una página sin fecha no dice
  // nada— y aquí vuelve, que es donde van los mandos y el título castellano.
  $('#cab-zoom').innerHTML = botonVoz() + controlZoom();
  $('#cabecera').classList.add('con-mandos');
  cabeceraFija(true);
  colocaPosicion();
  vozTrasPintar();
}

/** El texto de la oración en una lengua. */
function devoTexto(p, l) {
  const h = devoCompone(p, l);
  return '<div lang="' + (l === 'es' ? 'es' : 'la') + '" class="'
    + (dvMisal ? 'dv-misal' : 'dv-brev') + '">' + h + '</div>';
}

/** Arriba, el nombre en la lengua en que se lee, y debajo el de la otra. */
function devoTituloOracion(p, l) {
  $('#titulo-dia').textContent = devoTit(p, l);
  $('#subtitulo-dia').textContent = l === 'es' ? (p.tla ? tx(p.tla) : '')
    : (p.tes || '');
}

/** Los dos cuadritos de la oración que está en las dos lenguas, justo
 *  encima del texto, que es lo que cambian. */
function devoCuadritos(l) {
  const uno = (k, rot) => '<button type="button" class="devo-cuadrito" '
    + 'role="radio" data-ver="' + k + '" aria-checked="' + (l === k) + '">'
    + rot + '</button>';
  return '<div class="devo-cuadritos" role="radiogroup" aria-label="Leerla '
    + 'en">' + uno('la', 'Latín') + uno('es', 'Español') + '</div>';
}

/** La estrella de la oración abierta, que la marca o la desmarca. */
function devoBotonFav(p) {
  const si = esFavorita(p.id);
  return '<button type="button" id="devo-fav" class="devo-insignia devo-fav'
    + (si ? ' activa' : '') + '" aria-pressed="' + si + '">'
    + ICONO.estrella + '<span>' + devoRotuloFav(si) + '</span></button>';
}

function devoRotuloFav(si) { return si ? 'Favorita' : 'Marcar favorita'; }

/** Un capítulo. Abre con su portadilla —el número en romanos y de qué
 *  trata—, y luego: si tiene muchas secciones y mucha pieza, se enseñan las
 *  secciones y se entra en una; si es corto, se enseña entero con sus
 *  secciones por dentro, y arriba una tira para saltar a cada una. */
function pintaCapitulo(clave) {
  const c = E.devoCap.get(clave);
  if (!c) return pintaDevocionario();
  modoPanel(c.t);
  $('#subtitulo-dia').textContent = c.n + (c.n === 1 ? ' oración · '
    : ' oraciones · ') + c.p;
  const piezas = E.devo.piezas.filter((p) => p.c === clave);
  const ids = [];
  const h = [devoAtras('#/oraciones', 'Devocionario'),
    '<header class="devo-portadilla"><span class="devo-portadilla-num">'
    + romano(E.devo.caps.indexOf(c) + 1) + '</span>'
    + '<p class="devo-portadilla-p">' + esc(c.p) + '</p>'
    + '<p class="devo-portadilla-n">' + devoCuenta(piezas) + '</p></header>'];
  if (c.secs.length > 3 && c.n > 40) {
    h.push('<div class="devo-indice">' + c.secs.map((s) => devoEntrada(
      '#/oraciones/s/' + encodeURIComponent(clave) + '/'
      + encodeURIComponent(s.s), s.s, null, s.n)).join('') + '</div>');
  } else if (!c.secs.length) {
    h.push(devoLista(piezas, { ids: ids }));
  } else {
    if (c.secs.length > 1) {
      h.push('<nav class="devo-chips devo-salta" aria-label="Secciones">'
        + c.secs.map((s, i) => '<button type="button" class="devo-chip" '
          + 'data-salta="' + i + '">' + esc(s.s) + '</button>').join('')
        + '</nav>');
    }
    const sueltas = piezas.filter((p) => !p.s);
    if (sueltas.length) {
      h.push(devoLista(sueltas, { sinCortes: true, ids: ids }));
    }
    c.secs.forEach((s, i) => {
      h.push('<h3 class="devo-sub" id="devo-sec-' + i + '">' + esc(s.s)
        + ' <span class="devo-n">' + s.n + '</span></h3>');
      h.push(devoLista(piezas.filter((p) => p.s === s.s),
        { sinCortes: true, ids: ids }));
    });
  }
  E.devoVuelta = { ids: ids, rot: c.t,
    href: '#/oraciones/c/' + encodeURIComponent(clave) };
  vista.innerHTML = h.join('');
  vista.querySelectorAll('[data-salta]').forEach((b) =>
    b.addEventListener('click', () => {
      const t = $('#devo-sec-' + b.dataset.salta);
      if (t) t.scrollIntoView({ behavior: suave(), block: 'start' });
    }));
  colocaPosicion();
}

function pintaSeccion(clave, sec) {
  const c = E.devoCap.get(clave);
  if (!c) return pintaDevocionario();
  const piezas = E.devo.piezas.filter((p) => p.c === clave && p.s === sec);
  if (!piezas.length) return pintaCapitulo(clave);
  modoPanel(sec);
  $('#subtitulo-dia').textContent = c.t + ' · ' + piezas.length
    + (piezas.length === 1 ? ' oración' : ' oraciones');
  const ids = [];
  vista.innerHTML = devoAtras('#/oraciones/c/' + encodeURIComponent(clave),
    c.t) + '<p class="devo-cuenta">' + devoCuenta(piezas) + '</p>'
    + devoLista(piezas, { ids: ids });
  E.devoVuelta = { ids: ids, rot: sec, href: '#/oraciones/s/'
    + encodeURIComponent(clave) + '/' + encodeURIComponent(sec) };
  colocaPosicion();
}

/** Una devoción de varias partes, por dentro. */
function pintaColeccion(col) {
  const partes = E.devoCol.get(col);
  if (!partes || !partes.length) return pintaDevocionario();
  const p = partes[0];
  const c = E.devoCap.get(p.c);
  modoPanel(p.colt);
  $('#subtitulo-dia').textContent = partes.length + ' partes · '
    + devoDondeVive(p);
  const vuelta = p.s
    ? ['#/oraciones/s/' + encodeURIComponent(p.c) + '/'
      + encodeURIComponent(p.s), p.s]
    : ['#/oraciones/c/' + encodeURIComponent(p.c), c ? c.t : 'Devocionario'];
  const ids = [];
  vista.innerHTML = devoAtras(vuelta[0], vuelta[1])
    + '<p class="devo-cuenta">' + partes.length + ' partes · '
    + esc(devoDondeVive(p)) + '</p>'
    + devoLista(partes, { sinPlegar: true, sinCortes: true, ids: ids });
  E.devoVuelta = { ids: ids, rot: p.colt,
    href: '#/oraciones/k/' + encodeURIComponent(col) };
  colocaPosicion();
}

/** Todas las formas, por familias: de dónde le viene a cada una su nombre,
 *  y qué es cada una. Veintiocho en una lista plana no se leen; agrupadas y
 *  dichas se leen de una vez, y además se entiende por qué un salmo y una
 *  jaculatoria no son lo mismo aunque las dos se recen. */
function pintaFormas() {
  modoPanel('Qué es cada oración');
  $('#subtitulo-dia').textContent = E.devo.formas.length + ' formas';
  const fam = (E.devo.familias || []).map((t) => ({ t: t, formas: [] }));
  for (const x of E.devo.formas) {
    let y = fam.find((z) => z.t === x.fam);
    if (!y) { y = { t: x.fam, formas: [] }; fam.push(y); }
    y.formas.push(x);
  }
  vista.innerHTML = devoAtras('#/oraciones', 'Devocionario')
    + '<p class="devo-lede">Cada oración vive en un capítulo, por cuándo y a '
    + 'quién se reza; pero además es algo: un himno, una letanía, una '
    + 'novena. Aquí están todas las formas, por familias y con lo que es '
    + 'cada una. Tocar una junta las de su clase de todo el libro.</p>'
    + fam.filter((y) => y.formas.length).map((y) =>
      '<section class="devo-familia"><h3 class="devo-sub">' + esc(y.t)
      + '</h3>' + (DEVO_FAMILIA[y.t]
        ? '<p class="devo-familia-p">' + esc(DEVO_FAMILIA[y.t]) + '</p>' : '')
      + '<div class="devo-indice">' + y.formas.map((x) => devoEntrada(
        devoEnlaceFiltro(x.f), mayuscula(devoPlural(x.f)), DEVO_QUE[x.f],
        x.n)).join('') + '</div></section>').join('');
  colocaPosicion();
}

/** El filtro: lo que es de una misma clase, de todo el libro. Debajo del
 *  título, qué es esa forma. */
function pintaFiltro(forma, lengua) {
  const f = (forma && forma !== '-') ? forma : null;
  // con la burbuja del español puesta todas tienen castellano: el filtro
  // de la lengua no tiene nada que separar
  if (E.devoLengua === 'es') lengua = null;
  const hay = E.devo.piezas.filter((p) =>
    (!f || p.f === f) && (!lengua || (lengua === 'es' ? !!p.es : !p.es)));
  const dicho = [];
  if (f) dicho.push(devoPlural(f));
  if (lengua) dicho.push(lengua === 'es' ? 'con castellano' : 'sólo en latín');
  const titulo = dicho.length ? mayuscula(dicho.join(' · '))
    : 'Todo el devocionario';
  modoPanel(titulo);
  $('#subtitulo-dia').textContent = hay.length
    + (hay.length === 1 ? ' oración' : ' oraciones');
  const ids = [];
  vista.innerHTML = devoAtras('#/oraciones', 'Devocionario')
    + (f && DEVO_QUE[f] ? '<p class="devo-lede">' + esc(DEVO_QUE[f]) + '</p>'
      : '')
    + devoChipsForma(f, lengua)
    + (E.devoLengua !== 'es' ? devoChipsLengua(f, lengua) : '')
    + '<p class="devo-cuenta">' + devoCuenta(hay) + '</p>'
    + devoLista(hay, {
      sinPlegar: true,
      sinCortes: !!f,
      ctx: (p) => devoDondeVive(p),
      ids: ids
    });
  E.devoVuelta = { ids: ids, rot: titulo, href: location.hash };
  // el chip encendido puede estar fuera de la pantalla, porque la tira se
  // desliza: se trae a la vista para que se vea qué filtro está puesto
  vista.querySelectorAll('.devo-chip.activo').forEach((act) => {
    act.parentElement.scrollLeft = Math.max(0, act.offsetLeft - 64);
  });
  colocaPosicion();
}

/** Las del Compendio, en su orden: la puerta de quien empieza. */
function pintaCompendio() {
  const piezas = E.devo.piezas.filter((p) => p.comp)
    .sort((a, b) => a.comp - b.comp);
  modoPanel('Las oraciones del Compendio');
  $('#subtitulo-dia').textContent = piezas.length + ' oraciones comunes';
  vista.innerHTML = devoAtras('#/oraciones', 'Devocionario')
    + '<p class="devo-lede">El Compendio del Catecismo de la Iglesia Católica '
    + '(2005) termina con un apéndice de oraciones comunes. Son éstas, en su '
    + 'orden: las primeras que se aprenden y las que se rezan en común.</p>'
    + '<p class="devo-cuenta">' + devoCuenta(piezas) + '</p>'
    + piezas.map((p) => devoFila(p, null, p.comp)).join('');
  E.devoVuelta = { ids: piezas.map((p) => p.id), href: '#/oraciones/p',
    rot: 'Las del Compendio' };
  colocaPosicion();
}

/** Todas las favoritas, la última marcada delante. */
function pintaFavoritas() {
  const piezas = devoFavoritas();
  modoPanel('Favoritas');
  $('#subtitulo-dia').textContent = piezas.length
    + (piezas.length === 1 ? ' oración marcada' : ' oraciones marcadas');
  const ids = [];
  vista.innerHTML = devoAtras('#/oraciones', 'Devocionario')
    + (piezas.length ? '<p class="devo-cuenta">' + devoCuenta(piezas) + '</p>'
      + devoLista(piezas, { sinPlegar: true, sinCortes: true,
        sinEstrella: true, ctx: (p) => devoDondeVive(p), ids: ids })
      : '<p class="aviso">Todavía no hay ninguna. Al abrir una oración, la '
      + 'estrella de arriba la marca, y aquí se queda a mano.</p>');
  E.devoVuelta = { ids: ids, href: '#/oraciones/m', rot: 'Favoritas' };
  colocaPosicion();
}

/** Las favoritas en la portada, lo primero: son las que se vienen a buscar.
 *  Van las cinco últimas marcadas, y si hay más, un enlace a todas. */
const DEVO_FAV_PORTADA = 5;
function devoFavPortada(ids) {
  const favs = devoFavoritas();
  if (!favs.length) return '';
  const mas = favs.length > DEVO_FAV_PORTADA;
  // se ven cinco, pero «anterior» y «siguiente» las recorren todas
  for (const p of favs) ids.push(p.id);
  return '<h2 class="devo-h devo-h-fav">Favoritas<small>las marcadas con la '
    + 'estrella</small></h2>'
    + devoLista(favs.slice(0, DEVO_FAV_PORTADA), { sinPlegar: true,
      sinCortes: true, sinEstrella: true, ctx: (p) => devoDondeVive(p) })
    + (mas ? '<a class="devo-todas" href="#/oraciones/m">Todas las favoritas'
      + ' <span>' + favs.length + '</span>' + ICONO.der + '</a>' : '');
}

/** La portada del devocionario: el buscador, la puerta de quien empieza, el
 *  índice de los capítulos y, debajo, los filtros por lo que es cada pieza
 *  y por la lengua. Lo que se buscaba se recuerda mientras se anda por el
 *  devocionario, para volver de una oración a la misma búsqueda. */
function pintaDevocionario() {
  modoPanel('Devocionario');
  const total = E.devo.piezas.length;
  const comp = E.devo.piezas.filter((p) => p.comp).length;
  const es = E.devoLengua === 'es';
  $('#subtitulo-dia').textContent = total + ({ es: ' oraciones en castellano',
    la: ' oraciones en latín' }[E.devoLengua] || ' oraciones');
  // la raya de cierre, pegada a su palabra: sola al principio de un
  // renglón no se lee como cierre
  const orto = 'la ortografía de los libros litúrgicos —con su jota, su '
    + 'ligadura y su acento⁠—';
  const idsFav = [];
  const portada = [
    devoFavPortada(idsFav),
    es ? '<p class="devo-lede">Las oraciones del devocionario que ya tienen '
      + 'su castellano, con el de dónde sale cada una. Las que también están '
      + 'en latín llevan arriba un cuadrito para leerlas en latín. '
      + devoCuenta(E.devo.piezas) + '.</p>'
    : E.devoLengua === 'la' ? '<p class="devo-lede">Las oraciones de la '
      + 'Iglesia en latín, en ' + orto + ', y con el castellano de cada una '
      + 'donde se ha podido verificar de dónde sale. '
      + devoCuenta(E.devo.piezas) + '.</p>'
    : '<p class="devo-lede">Todo el devocionario: el latín en ' + orto
      + ', y el castellano donde se ha podido verificar de dónde sale. '
      + devoCuenta(E.devo.piezas) + '.</p>',
    comp ? '<a class="devo-destacada" href="#/oraciones/p">'
      + '<span class="devo-destacada-ojo">Para empezar</span>'
      + '<span class="devo-destacada-t">Las oraciones del Compendio</span>'
      + '<span class="devo-destacada-p">Las ' + comp + ' oraciones comunes '
      + 'del Catecismo, de la señal de la cruz al acto de contrición, en su '
      + 'orden.</span><span class="devo-destacada-ir">' + ICONO.der
      + '</span></a>' : '',
    '<h2 class="devo-h">Índice<small>por cuándo y a quién se reza</small></h2>',
    '<div class="devo-indice">' + E.devo.caps.map((c, i) => devoEntrada(
      '#/oraciones/c/' + encodeURIComponent(c.c), c.t, c.p, c.n,
      romano(i + 1))).join('') + '</div>',
    '<h2 class="devo-h">Por lo que son<small>un filtro que atraviesa el '
    + 'libro</small></h2>',
    devoChipsForma(null, null, true)
  ].join('');
  // arriba de todo, las burbujas de la lengua: deciden qué se ve en
  // todo lo demás, y por eso van antes que el buscador
  vista.innerHTML = devoBurbujas() + '<div class="devo-busca">' + ICONO.buscar
    + '<input class="campo" id="devo-q" type="search" '
    + 'placeholder="' + (es ? 'Buscar una oración por su título'
      : 'Buscar por el título, en latín o en castellano') + '" '
    + 'aria-label="Buscar una oración" autocomplete="off"></div>'
    + devoEditorCaja() + '<div id="devo-res">' + portada + '</div>';
  const campo = $('#devo-q');
  const busca = () => {
    E.devoQ = campo.value;
    const q = plano(campo.value.trim());
    const caja = $('#devo-res');
    if (q.length < 2) {
      caja.innerHTML = portada;
      E.devoVuelta = vueltaFav;
      return;
    }
    const hay = E.devo.piezas.filter((p) => p.k.includes(q)).slice(0, 60);
    const ids = [];
    caja.innerHTML = hay.length
      ? '<p class="devo-cuenta">' + (hay.length === 60 ? 'Las 60 primeras'
        : devoCuenta(hay)) + '</p>'
        + devoLista(hay, { sinPlegar: true, sinCortes: true,
          ctx: (p) => devoDondeVive(p), ids: ids })
      : '<p class="aviso">Ninguna oración se llama así. La búsqueda '
      + 'ignora acentos y desata æ/œ, así que «quaesumus» encuentra '
      + '«quǽsumus», y entiende lo que la pieza es: «letanía», «himno», '
      + '«novena».</p>';
    E.devoVuelta = { ids: ids, href: '#/oraciones', rot: 'La búsqueda' };
  };
  // de una favorita de la portada se pasa a la de al lado entre ellas
  const vueltaFav = { ids: idsFav, href: '#/oraciones', rot: 'Favoritas' };
  E.devoVuelta = vueltaFav;
  campo.addEventListener('input', busca);
  if (E.devoQ) { campo.value = E.devoQ; busca(); }
  colocaPosicion();
}

async function verDevocionario(que, cual, mas) {
  E.vista = 'devocionario';
  // la oración abierta, sólo mientras lo esté: es lo que la voz lee aquí
  E.devoPieza = null;
  E.ultimaDevo = location.hash;
  marcaBarra('devocionario');
  modoPanel('Devocionario');
  if (!E.devo) vista.innerHTML = '<p class="aviso">Abriendo…</p>';
  try {
    await cargaDevocionario();
  } catch (err) {
    vista.innerHTML = '<p class="aviso">No he podido abrir el devocionario ('
      + esc(err.message) + ').</p>';
    return;
  }
  if (que === 'o' && cual) return pintaOracion(cual);
  if (que === 'c' && cual) return pintaCapitulo(cual);
  if (que === 's' && cual && mas) return pintaSeccion(cual, mas);
  if (que === 'k' && cual) return pintaColeccion(cual);
  if (que === 'f' && cual) return pintaFiltro(cual, mas);
  if (que === 'f') return pintaFormas();
  if (que === 'p') return pintaCompendio();
  if (que === 'm') return pintaFavoritas();
  if (que === 'q') return pintaQuitadas();
  if (que === 'n') return pintaNueva(null);
  if (que === 'e' && cual) return pintaNueva(cual);
  // las direcciones viejas eran por grupo; se entra por la portada
  pintaDevocionario();
}

/* ----------------------------------------------- la liturgia de las horas
 * Las horas van en ficheros aparte y no se cargan hasta que se piden: son
 * 25 MB, y quien sólo venga a las lecturas no tiene por qué esperarlos.
 *
 * [clave, título de la cabecera, nombre en la tira, abreviatura]: en la
 * tira de las horas sólo la elegida lleva su nombre, y las demás tres
 * letras, para que las siete se vean de golpe y no haya que deslizarla. */
const HORAS = [
  ['oficio', 'Oficio de Lectura', 'Oficio', 'Ofi'],
  ['laudes', 'Laudes', 'Laudes', 'Lau'],
  ['tercia', 'Tercia', 'Tercia', 'Ter'],
  ['sexta', 'Sexta', 'Sexta', 'Sex'],
  ['nona', 'Nona', 'Nona', 'Non'],
  ['visperas', 'Vísperas', 'Vísperas', 'Vís'],
  ['completas', 'Completas', 'Completas', 'Com']
];

async function cargaHoras() {
  if (E.horas) return;
  const [libro, dias] = await Promise.all(
    [json('horas.json'), json('horas_dias.json')]);
  E.horas = libro;
  E.horasDias = dias;
  // Santa María en sábado no es un santo del calendario —no tiene día— y su
  // oficio sale entero del Común de la Virgen: se le da ese común como si
  // lo fuera, y la cascada de siempre hace el resto
  libro.comun_de[SMV.id] = [COMUN_VIRGEN];
}

/* --------------------------------------------------- lo que se puede elegir
 * El oficio de un día no siempre es uno solo. Las rúbricas del Ordinario de
 * la Liturgia de las Horas dejan elegir en dos niveles, y la app ofrece los
 * dos sin decidir por nadie:
 *
 *  · la celebración: una memoria libre se puede celebrar o dejar, y en las
 *    ferias privilegiadas una memoria sólo puede hacerse como conmemoración.
 *    Se elige arriba, con los chips de la cabecera.
 *  · cada sección: en las memorias, lo que el santo no tiene propio «puede
 *    elegirse del Común o de la feria». Se elige en la sección misma, con un
 *    selector discreto junto a su rótulo.
 *
 * Qué se celebra cada día, y con qué grado, viene resuelto de casa
 * (horas_dias.json, con la precedencia del calendario); aquí sólo se
 * aplican las rúbricas de cada sección. */

// En las memorias, sección por sección:
//   elige  «si no tiene propio, puede elegirse el del Común o el de la
//          feria»: el invitatorio, el himno, y en Laudes y Vísperas de la
//          lectura breve a las preces
//   santo  del Propio o del Común, nunca de la feria: la lectura
//          hagiográfica del Oficio y la oración
//   biblica  «la primera lectura, con su responsorio, se toma del Oficio
//          corriente, es decir, del tiempo», salvo que el santo tenga la
//          suya. Medido, ninguna memoria de la fuente la tiene: lo que
//          parecía propio era la lectura corrida del otro año del ciclo, o
//          el responsorio de la lectura hagiográfica numerado como el
//          primero los años en que faltaba la bíblica (san Policarpo, san
//          Ireneo…). La regla se queda por si algún día la hay
//   (lo demás) del salterio, «excepto cuando tienen propios esos
//          elementos»: la salmodia
const EN_MEMORIA = {
  invitatorio: 'elige', himno: 'elige', lectura_breve: 'elige',
  responsorio_breve: 'elige', cantico_evangelico: 'elige', preces: 'elige',
  lectura2: 'santo', responsorio2: 'santo', oracion: 'santo',
  lectura1: 'biblica', responsorio: 'biblica'
};

/* Lo que va en pareja se elige una vez: la lectura breve manda sobre su
 * responsorio breve, y la lectura bíblica del Oficio sobre el suyo. Tomar
 * la del santo y responderle con la de la feria no tiene sentido. */
const LIGADAS = { responsorio: 'lectura1',
  responsorio_breve: 'lectura_breve' };
// «En la Hora intermedia nunca se hace mención de las memorias de los
// santos», y Completas se toman siempre del salterio.
const SIN_MEMORIAS = ['tercia', 'sexta', 'nona', 'completas'];

function bonito(g) { return g ? g.charAt(0) + g.slice(1).toLowerCase() : ''; }

/* «Los sábados del tiempo ordinario en que no ocurra una memoria
 * obligatoria, puede hacerse la memoria libre de Santa María Virgen»
 * (Normas universales sobre el año litúrgico, n. 15). Todo su oficio se
 * toma del Común de la Virgen, y de Vísperas no tiene: las del sábado son
 * siempre las primeras del domingo. */
const COMUN_VIRGEN = 'santisima virgen maria';
// La memoria del sábado no pasa de Laudes: en la Hora intermedia no se hace
// mención de las memorias, y las vísperas del sábado son las primeras del
// domingo. Así que sólo se ofrece donde se puede rezar.
const HORAS_SMV = ['oficio', 'laudes'];
const SMV = {
  id: 'smv', t: 'Santa María Virgen en sábado', g: 'MEMORIA LIBRE',
  modo: 'memoria', smv: 1
};

function cabeSantaMaria(d, hora) {
  return HORAS_SMV.includes(hora) && d.d === 6 && d.t === 'Ordinario' && !d.cm
    && !(d.c || []).some((c) => !/LIBRE/.test(c[3] || ''));
}

/** Qué oficios puede rezar quien abre el día, y cuál sale primero. */
function celebracionesHoras(d, hora) {
  const feria = { id: 'feria', t: d.tt, g: '', modo: 'feria' };
  const cs = (d.c || []).map((c) => ({
    id: c[0], t: c[2], g: c[3], cel: c,
    modo: d.cm ? 'conmemoracion'
      : /^MEMORIA/.test(c[3]) ? 'memoria' : 'entero'
  }));
  if (d.cm) return { ops: [feria].concat(cs), def: 'feria' };
  if (cs.length && d.w && cs[0].g !== 'MEMORIA LIBRE') {
    return { ops: [cs[0]], def: cs[0].id };
  }
  // memorias libres: cualquiera de ellas, la de la Virgen si es sábado del
  // tiempo ordinario, o la feria
  const libres = cabeSantaMaria(d, hora) ? cs.concat([SMV]) : cs;
  return {
    ops: libres.concat([feria]),
    def: cs.length && E.cfg.hLibre !== 'feria' ? cs[0].id : 'feria'
  };
}

/* En el Oficio, algunos días la fuente da el invitatorio con otra forma
 * («Si el Oficio de lectura es la primera oración del día…») y lo llama de
 * otra manera: es la misma pieza, y va en el mismo sitio. */
function pieza(tabla, prefijo, hora, cl) {
  return tabla[prefijo + hora + '/' + cl]
    || (hora === 'oficio' && cl === 'invitatorio'
      && tabla[prefijo + hora + '/preambulo']) || null;
}

/** Lo del día: el propio del tiempo, el salterio y el ordinario.
 *
 *  La lectura bíblica del Oficio sigue el ciclo de dos años: el libro
 *  guarda la de un año en `tiempo` y la del otro en `tiempo_anio`, y el año
 *  ferial (I los impares, II los pares) lo dice el calendario. Las antífonas
 *  del Benedictus y del Magníficat del domingo salen de su evangelio y
 *  cambian con el ciclo A, B o C (`tiempo_ciclo`).
 *
 *  Del 17 al 24 de diciembre, en la octava de Navidad y del 2 de enero al
 *  Bautismo el propio va por fecha y no por semana (`d.kf`, «Adviento/@/17
 *  de diciembre»): se busca ahí primero, y lo que no está —la salmodia, las
 *  Completas, lo del domingo— en la casilla de la semana. */
function delDia(d, hora, cl) {
  const L = E.horas;
  for (const k of vaPorFecha(d, hora, cl) ? [d.kf, d.k] : [d.k]) {
    const h = k + '/' + hora + '/' + cl;
    const otroAnio = (L.tiempo_anio || {})[h];
    if (otroAnio && otroAnio[d.a]) return otroAnio[d.a];
    const ciclo = (L.tiempo_ciclo || {})[h];
    if (ciclo && ciclo[d.ci]) return ciclo[d.ci];
    const c = pieza(L.tiempo, k + '/', hora, cl);
    if (c && cl === 'salmodia' && k === d.kf) return salmosDelDia(c, d, hora);
    if (c) return c;
  }
  return (cl === 'salmodia' && d.p
      && L.salterio[d.t + '/' + d.p + '/' + d.d + '/' + hora])
    || L.ordinario[d.t + '/' + hora + '/' + cl]
    || L.ordinario['@/' + hora + '/' + cl] || null;
}

/* La salmodia que va por fecha, la del 24 de diciembre, trae los salmos del
 * día de la semana en que cayó el año que la fuente más veces la publicó, y
 * cada año cae en otro. Medido en la fuente, año tras año: en Laudes y en
 * la Hora intermedia las antífonas son de la fecha y los salmos, del
 * salterio de hoy; en el Oficio, todo es del salterio; y las vísperas y las
 * Completas son las de Navidad, con sus salmos. */
function salmosDelDia(c, d, hora) {
  if (hora === 'visperas' || hora === 'completas' || !d.p) return c;
  const sal = E.horas.salterio[d.t + '/' + d.p + '/' + d.d + '/' + hora];
  if (!sal) return c;
  if (hora === 'oficio') return sal;
  const ants = despieza(c.l).ants, salmos = despieza(sal.l).salmos;
  if (!ants.length || !salmos.length) return c;
  return Object.assign({}, c, { l: compone(ants, salmos) });
}

/** Si esta sección de este día va por fecha: la misma regla con que la fase
 *  3 guardó el libro (Breviarium/src/breviario.py, `va_por_fecha`). Entre
 *  semana, todo menos las Completas; el domingo IV de Adviento, sólo la
 *  antífona del Magníficat, que del 17 al 23 es la «Oh» de la fecha; el 24,
 *  las vísperas y Completas de Navidad; y las vísperas del sábado son las
 *  primeras del domingo, que no son de la fecha —en diciembre, salvo la
 *  antífona «Oh»—. */
function vaPorFecha(d, hora, cl) {
  const m = d.kf && /(\d+) de (diciembre|enero)$/.exec(d.kf);
  if (!m) return false;
  const dia = +m[1], diciembre = m[2] === 'diciembre';
  if (diciembre && dia === 24 && (hora === 'visperas' || hora === 'completas')) {
    return true;
  }
  if (hora === 'completas') return false;
  if (d.d === 0 || (d.d === 6 && hora === 'visperas')) {
    return d.t === 'Adviento' && hora === 'visperas'
      && cl === 'cantico_evangelico';
  }
  return true;
}

/* Lo del santo y lo de su común no es lo mismo todo el año: en Pascua el
 * libro trae otras lecturas breves, otros responsorios, otras antífonas y
 * hasta otros himnos, y lo demás lleva su aleluya («T. P. Aleluya»). Esa
 * forma va aparte (`santoral_pascua`, `comunes_pascua`) y se toma en Pascua;
 * fuera de ella, la de todo el año.
 *
 * Y una celebración, Cristo Rey, trae la primera lectura del Oficio por
 * años, como el tiempo: «Año I: Apocalipsis…; Año II: Daniel 7» (tomo IV).
 * La del año que no es la de `santoral` va en `santoral_anio`, con su
 * responsorio, y la elige el año ferial. */
function delSanto(op, hora, cl, d) {
  if (!op.cel) return null;          // la de la Virgen en sábado no tiene día
  const L = E.horas, pre = op.cel[1] + '/' + op.cel[0] + '/';
  const otroAnio = d && (L.santoral_anio || {})[pre + hora + '/' + cl];
  if (otroAnio && otroAnio[d.a]) return otroAnio[d.a];
  const p = (d && d.t === 'Pascua' && pieza(L.santoral_pascua || {}, pre, hora, cl))
    || pieza(L.santoral, pre, hora, cl);
  // «La oración como en las Laudes»: en la Hora intermedia de una fiesta la
  // fuente no siempre la da (santa María Magdalena, que allá es memoria),
  // y sin ella salía la de la feria
  if (p || cl !== 'oracion' || !INTERMEDIAS.includes(hora)) return p;
  return delSanto(op, 'laudes', cl, d) || delSanto(op, 'oficio', cl, d);
}

function deSusComunes(op, hora, cl, d) {
  const L = E.horas;
  const ops = [];
  const enPascua = d && d.t === 'Pascua';
  for (const k of L.comun_de[op.id] || []) {
    const c = (enPascua && pieza(L.comunes_pascua || {}, k + '/', hora, cl))
      || pieza(L.comunes, k + '/', hora, cl);
    if (!c) continue;
    const rot = L.rotulo_comun[k] || 'Común';
    ops.push({ id: 'c:' + k, rot: rot, c: c });
    // Un común ofrece más de una lectura patrística, y se escoge: van
    // detrás de la suya, numeradas (el Común de la Virgen trae dos).
    ((L.otras_lecturas || {})[k + '/' + hora + '/' + cl] || []).forEach(
      (otra, j) => ops.push({ id: 'c:' + k + ':' + (j + 2),
        rot: rot + ' ' + ROMANOS[j + 1], tit: incipit(otra), c: otra }));
  }
  return ops;
}

/** Sin repetir: dos comunes que dan el mismo texto son una sola opción. */
function distintas(ops) {
  const textos = new Set(), rotulos = new Set();
  return ops.filter((o) => {
    const k = JSON.stringify(o.c.l);
    if (textos.has(k) || rotulos.has(o.rot)) return false;
    textos.add(k); rotulos.add(o.rot);
    return true;
  });
}

const ROMANOS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

/* La burbuja de las opciones no pasa de la mitad del renglón —la otra mitad
 * es del rótulo, que también hay que leerlo—, y dentro de esa mitad tienen
 * que verse todas: una opción que no se ve no sirve. Para que quepan se
 * abrevian, en dos grados. El primero es el de siempre, el que se lee sin
 * pensar («Past.», «Ss. varones»); el segundo, para cuando ni ése basta, es
 * lo más corto que todavía se reconoce («Ss. var.», «Día»). De cuál se usa
 * en cada sección decide la app al pintar, midiendo. */
const ABREVIA = [
  [/^Santos varones$/, 'Ss. varones'], [/^Santas mujeres$/, 'Stas. mujeres'],
  [/^Santa María$/, 'Sta. María'], [/^Un mártir$/, 'Un márt.'],
  [/^Mártires$/, 'Márt.'], [/^Apóstoles$/, 'Apóst.'],
  [/^Doctores$/, 'Doct.'], [/^Pastores$/, 'Past.'],
  [/^Vírgenes$/, 'Vírg.'], [/^Propio$/, 'Prop.'],
  [/^Complementaria$/, 'Compl.'], [/^Común$/, 'Com.'],
  [/^Dedicación$/, 'Dedic.'], [/^Del día$/, 'Del día']
];

const ABREVIA_MIN = [
  [/^Santos varones$/, 'Ss. var.'], [/^Santas mujeres$/, 'Stas. muj.'],
  [/^Santa María$/, 'Sta. M.'], [/^Un mártir$/, 'Márt.'],
  [/^Mártires$/, 'Márt.'], [/^Apóstoles$/, 'Ap.'],
  [/^Doctores$/, 'Doct.'], [/^Pastores$/, 'Past.'],
  [/^Vírgenes$/, 'Vírg.'], [/^Propio$/, 'Prop.'],
  [/^Complementaria$/, 'Compl.'], [/^Común$/, 'Com.'],
  [/^Dedicación$/, 'Dedic.'], [/^Del día$/, 'Día']
];

function abreviaCon(tabla, rot) {
  for (const [rx, c] of tabla) if (rx.test(rot)) return c;
  // «Pastores II», «Santa María II»: la lectura segunda de un común
  const m = /^(.+?) ([IVX]+)$/.exec(rot);
  return m ? abreviaCon(tabla, m[1]) + ' ' + m[2] : rot;
}
const abrevia = (rot) => abreviaCon(ABREVIA, rot);
const abreviaMin = (rot) => abreviaCon(ABREVIA_MIN, rot);

/** Las primeras palabras de un texto: el nombre con que se conoce un himno
 *  o una antífona, para el título del botón que lo elige. */
function incipit(c) {
  for (const ln of (c && c.l) || []) {
    const t = ln.filter((tr) => !tr[0]).map((tr) => tr[1]).join('').trim();
    if (t) return t.length > 48 ? t.slice(0, 47) + '…' : t;
  }
  return '';
}
function claveIncipit(c) {
  return incipit(c).toLowerCase().normalize('NFD').replace(/[^a-z ]/g, '')
    .split(/\s+/).slice(0, 5).join(' ');
}

/* «En el Oficio dominical y ferial, se dice el himno que se indica en el
 * Salterio […]. Pueden usarse también otros cantos oportunos» (Ordinario).
 * Del himno del día se ofrecen los otros que el libro da para ese mismo día;
 * en Completas, los del tiempo, que se turnan. Van numerados, como en el
 * libro, y el primero es siempre el del día. */
/** El grupo de himnos al que pertenece un día: su tiempo, y en el ordinario
 *  la mitad que le toca —hasta la semana XVII o desde la XVIII, que es el
 *  corte de los tomos III y IV—. Las dos solemnidades del Señor sin semana
 *  numerada (la Trinidad y el Corpus) caen en la primera. */
function grupoHimnos(d) {
  if (d.t !== 'Ordinario') return d.t;
  return 'Ordinario/' + (+d.k.split('/')[1] > 17 ? 2 : 1);
}

function otrosHimnos(d, hora, base) {
  const L = E.horas;
  let pool = [];
  if (INTERMEDIAS.includes(hora)) {
    // la Hora intermedia: los del tiempo, y en el ordinario los de su
    // mitad; el Triduo y Pentecostés traen el suyo, y entonces sólo ése
    const H = L.himnos_intermedia || {};
    pool = (vaPorFecha(d, hora, 'himno') && H[d.kf + '/' + hora])
      || H[d.k + '/' + hora] || H[grupoHimnos(d) + '/' + hora] || [];
  } else if (hora === 'completas') {
    // Completas: los del tiempo, y en el ordinario los de su mitad. Cada
    // tiempo tiene los suyos —medido, dos por grupo, que se turnan—, así
    // que no se le añaden los de ningún otro.
    pool = (L.himnos_completas || {})[grupoHimnos(d)] || [];
  } else {
    const O = L.otros_himnos || {};
    pool = (vaPorFecha(d, hora, 'himno') && O[d.kf + '/' + hora + '/himno'])
      || O[d.k + '/' + hora + '/himno'] || [];
  }
  const vistos = new Set([claveIncipit(base)]);
  return pool.filter((c) => {
    const k = claveIncipit(c);
    if (!k || vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
}

/* La antífona final de la Virgen: «se dice una de las siguientes», y en
 * Pascua, «Reina del cielo». Las cuatro van en el orden del Ordinario. */
function antifonasFinales(d) {
  const A = E.horas.antifonas_finales || {};
  return (A[d.t] || A.Ordinario || []).map((c, j) => ({
    id: 'af' + j, rot: ROMANOS[j], tit: incipit(c), c: c
  }));
}

/** Las opciones de una sección, cada una con su rótulo para el selector.
 *  Una sola, casi siempre; dos o tres, donde las rúbricas dejan elegir. */
function opcionesSeccion(d, op, hora, cl) {
  if (cl === 'antifona_final') {
    const af = antifonasFinales(d);
    if (af.length) return af;
  }
  const alts = opcionesSeccionBase(d, op, hora, cl);
  const i = alts.findIndex((o) => o.id === 'dia');
  // Las antífonas propias de una celebración van delante de la salmodia de
  // su común: san Mateo reza en Laudes las suyas sobre los salmos del
  // domingo I, no las del Común de apóstoles. (Lo que el santo tiene entero
  // en el santoral, `propio`, manda sobre las dos.)
  if (cl === 'salmodia' && !alts.some((o) => o.id === 'propio')) {
    const dia = i >= 0 ? alts[i].c : delDia(d, hora, cl);
    const propias = dia && antifonasPropias(d, op, hora, dia);
    if (propias) return propias;
  }
  if (cl === 'salmodia' && i >= 0 && alts.length === 1) {
    const sal = salmodiaIntermedia(d, hora, alts[i].c);
    if (sal) return sal;
  }
  if (cl === 'salmodia' && INTERMEDIAS.includes(hora) && op.modo === 'entero'
      && !/^(FIESTA|SOLEMNIDAD)/.test(op.g || '') && alts.length && i < 0) {
    const sal = salmodiaIntermediaPropia(d, op, hora, alts[0].c);
    if (sal) return sal;
  }
  // En las fiestas, la Hora intermedia dice los salmos del día —«cuando se
  // dice sólo una Hora, se toma la salmodia habitual del Salterio, incluso
  // en las fiestas»— o la complementaria, con la antífona propia o del
  // común (Ordinario). La fuente guarda la salmodia entera del año que la
  // publicó, con los salmos del día de aquel año: de ella sólo vale la
  // antífona. (Las solemnidades sí llevan siempre la complementaria.)
  if (cl === 'salmodia' && INTERMEDIAS.includes(hora) && op.g === 'FIESTA'
      && alts.length && i < 0) {
    const ants = despieza(alts[0].c.l).ants;
    // (las de la octava de Navidad no tienen otra salmodia debajo que la
    // suya: la antífona es la de Navidad y los salmos, los de la feria)
    const sal = ants.length && salmodiaIntermedia(d, hora,
      delDia(d, hora, cl) || (d.pi ? alts[0].c : null));
    if (sal) {
      return sal.map((o) => ({ id: o.id, rot: o.rot,
        tit: o.tit + ', con la antífona de la fiesta',
        c: { r: o.c.r, l: compone(ants, despieza(o.c.l).salmos),
          f: alts[0].c.f } }));
    }
    // La fiesta en domingo que no tiene salterio debajo —el Bautismo del
    // Señor, que cierra la Navidad— dice los salmos del domingo, y la
    // fuente los pone en una sola hora (Sexta): se reparten como los suyos.
    if (ants.length && d.d === 0) {
      const suya = salmodiaIntermediaPropia(d, op, hora, alts[0].c);
      if (suya) return suya;
    }
  }
  // «En las solemnidades, los salmos se toman de la salmodia complementaria,
  // a no ser que caigan en domingo, pues en este caso se toman de la semana
  // I del Salterio» (Ordinario), y se reparten como los de cualquier
  // domingo: «en una de las Horas se toma el salmo del domingo de la semana
  // I; si se reza alguna de las otras Horas, la salmodia complementaria»
  // (Cristo Rey, tomo IV). La Epifanía trae los suyos —«en una de las Horas
  // se dicen los siguientes salmos», el 46, el 85 y el 97— y hacen de los
  // del día. La fuente reza las tres horas y pone esos salmos en una sola,
  // la que le parece (Cristo Rey, la Trinidad y la Epifanía, en Tercia), o
  // en ninguna, si guarda la del año en que la solemnidad cayó entre
  // semana. Así que en cada hora se rehacen las dos, con la antífona de la
  // solemnidad, y se elige como cualquier domingo: la del día en Sexta.
  if (cl === 'salmodia' && INTERMEDIAS.includes(hora) && op.g === 'SOLEMNIDAD'
      && d.d === 0 && alts.length && i < 0) {
    const suya = despieza(alts[0].c.l);
    const numeros = (p) => p.salmos.map((s) => +((s[0][0][1].match(/\d+/) || [])[0]));
    const complementaria = (ns) => ns.every((n) => n >= 119 && n <= 131);
    const nums = numeros(suya);
    const S = E.horas.salterio, I = E.horas.intermedia || { dia: {}, comp: {} };
    let dom = I.dia[d.t + '/1/0'] || I.dia['Ordinario/1/0'];
    if (typeof dom === 'string') {
      dom = S[d.t + '/1/0/' + dom] || S['Ordinario/1/0/' + dom];
    }
    // los del día: los que la solemnidad trae en alguna de las tres horas
    // y no son los graduales; si no trae ninguno, los del domingo I
    const propia = INTERMEDIAS.map((h) => delSanto(op, h, 'salmodia', d))
      .find((p) => p && !complementaria(numeros(despieza(p.l))));
    const delDiaC = propia || dom;
    const comp = I.comp[hora];
    const esDom = dom && delDiaC
      && numeros(despieza(delDiaC.l)).join() === numeros(despieza(dom.l)).join();
    // y lo de esta hora tiene que ser una de las dos cosas: si no, no se toca
    const conocida = complementaria(nums) || (delDiaC
      && nums.join() === numeros(despieza(delDiaC.l)).join());
    if (suya.ants.length && nums.length && conocida && delDiaC && comp) {
      const con = (c) => ({ r: alts[0].c.r, f: alts[0].c.f,
        l: compone(suya.ants, despieza(c.l).salmos) });
      return [
        { id: 'sal-dia', rot: 'Del día',
          tit: (esDom ? 'Salmos del domingo I' : 'Salmos propios')
            + ', con la antífona de la solemnidad',
          c: con(delDiaC) },
        { id: 'sal-comp', rot: 'Complementaria',
          tit: 'Salmodia complementaria, con la antífona de la solemnidad',
          c: con(comp) }
      ];
    }
  }
  // Y al revés: la solemnidad entre semana dice la complementaria. La fuente
  // guarda la del año en que cayó en domingo, con los salmos del domingo I
  // (el 117), y el Corpus, que en México es el jueves, la rezaba así. Las
  // antífonas de la solemnidad van sobre la complementaria de la hora.
  if (cl === 'salmodia' && INTERMEDIAS.includes(hora) && op.g === 'SOLEMNIDAD'
      && d.d !== 0 && alts.length && i < 0) {
    const suya = despieza(alts[0].c.l);
    const nums = suya.salmos.map((s) => +((s[0][0][1].match(/\d+/) || [])[0]));
    const comp = (E.horas.intermedia || { comp: {} }).comp[hora];
    if (suya.ants.length && nums.length && nums.every((n) => n === 117)
        && comp) {
      return [{ id: 'propio', rot: 'Propio',
        tit: 'Salmodia complementaria, con la antífona de la solemnidad',
        c: { r: alts[0].c.r, f: alts[0].c.f,
          l: compone(suya.ants, despieza(comp.l).salmos) } }];
    }
  }
  // los himnos que se pueden escoger se cuelgan del «del día»
  if (cl === 'himno' && i >= 0) {
    const otros = otrosHimnos(d, hora, alts[i].c);
    if (otros.length) {
      const solo = alts.length === 1;
      alts[i].rot = solo ? 'I' : alts[i].rot;
      alts[i].tit = incipit(alts[i].c);
      alts.splice(i + 1, 0, ...otros.map((c, j) => ({
        id: 'dia' + (j + 2), rot: ROMANOS[j + 1], tit: incipit(c), c: c
      })));
      if (solo && d.d === 0) ponDelante(alts, i, HIMNO_DOMINGO[hora]);
    }
  }
  return alts;
}

/* El himno de la Hora intermedia, los domingos.
 *
 * La fuente da primero el himno del día y detrás el juego del tiempo, y lo
 * que da por «del día» es lo que aquel año imprimió la web: de los treinta
 * y un domingos del tiempo ordinario, en dieciséis puso en Sexta «Cuando la
 * luz del día está en su cumbre» y en quince «Este mundo del hombre, en que
 * él se afana», que es de los de entre semana —los otros dos de ese juego
 * cantan al trabajo, y éste al Señor—. El libro lo señala para el domingo,
 * así que el domingo sale el primero y los demás detrás, en su orden.
 *
 * No se quita nada: el himno del día sigue estando, con su número, y quien
 * lo quiera lo toca. Y donde ese himno no se ofrece —la Cuaresma tiene los
 * suyos y no lo trae—, esto no mueve nada.
 */
const HIMNO_DOMINGO = { sexta: 'cuando la luz del dia esta en su cumbre' };

/** Pone delante del grupo de himnos el que empieza así, y renumera. */
function ponDelante(alts, i, incipitLlano) {
  if (!incipitLlano) return;
  const k = alts.findIndex((a, j) => j > i
    && plano(incipit(a.c)).startsWith(incipitLlano));
  if (k < 0) return;
  alts.splice(i, 0, alts.splice(k, 1)[0]);
  for (let j = i; j < alts.length; j++) alts[j].rot = ROMANOS[j - i];
}

function opcionesSeccionBase(d, op, hora, cl) {
  const dia = delDia(d, hora, cl);
  const soloDia = dia ? [{ id: 'dia', rot: 'Del día', c: dia }] : [];
  // el sábado, las vísperas son las primeras del domingo (lo dice `v`); y de
  // la memoria de la Virgen en sábado, que es de sábado, nunca son
  const cedeVisperas = (d.v || op.smv)
    && (hora === 'visperas' || hora === 'completas');
  let regla = 'dia';
  if (op.modo === 'entero' && !cedeVisperas) regla = 'entero';
  if (op.modo === 'memoria' && !cedeVisperas && !SIN_MEMORIAS.includes(hora)) {
    regla = EN_MEMORIA[cl] || 'salterio';
  }
  if (regla === 'dia') return soloDia;
  // La antífona del Benedictus y del Magníficat: en las memorias y las
  // fiestas de los santos se ofrece también la del día, detrás de la del
  // santo (propia o del común), que es la que sale marcada.
  const yDelDia = (ops) => (cl === 'cantico_evangelico'
    && /^(MEMORIA|FIESTA)/.test(op.g || '')) ? distintas(ops.concat(soloDia))
    : ops;
  const propio = delSanto(op, hora, cl, d);
  // El Oficio de difuntos da su himno para la Hora intermedia, la que se
  // rece, y «para las otras Horas se puede decir un himno propio de la
  // Hora» (tomo IV). La fuente lo puso en Tercia, y en Sexta y Nona salía
  // sólo el del tiempo: va delante en las tres, y detrás el de la hora.
  if (cl === 'himno' && INTERMEDIAS.includes(hora) && regla === 'entero') {
    const suyo = propio
      || INTERMEDIAS.map((h) => delSanto(op, h, cl, d)).find(Boolean);
    if (suyo) return [{ id: 'propio', rot: 'Propio', c: suyo }].concat(soloDia);
  }
  if (regla === 'biblica') {
    return propio ? distintas(
      [{ id: 'propio', rot: 'Propio', c: propio }].concat(soloDia)) : soloDia;
  }
  if (propio) return yDelDia([{ id: 'propio', rot: 'Propio', c: propio }]);
  if (regla === 'salterio') return soloDia;
  // La Hora intermedia de una fiesta dice los salmos de la feria con sus
  // antífonas, salvo que la fiesta traiga las suyas (la Natividad de la
  // Virgen sí; la Visitación, san Lucas o la Cátedra de san Pedro, no). Las
  // del común son para las solemnidades.
  if (cl === 'salmodia' && INTERMEDIAS.includes(hora) && op.g === 'FIESTA') {
    return soloDia;
  }
  const comunes = deSusComunes(op, hora, cl, d);
  // lo propio del santo —aquí, lo de su común— va siempre delante, y lo
  // del día detrás: el orden de los botones es el mismo en toda la hora
  if (regla === 'elige') return distintas(comunes.concat(soloDia));
  // solemnidades, fiestas y lo que en las memorias es del santo: del
  // propio o del común, y del día sólo si no hay otra cosa
  return comunes.length ? yDelDia(distintas(comunes)) : soloDia;
}

/* ---------------------------------------------------- la Hora intermedia
 * «Quien reza una sola hora intermedia toma la salmodia del día; quien reza
 * más de una, en las otras toma la complementaria» (Ordinario): los salmos
 * graduales, 119-121 en Tercia, 122-124 en Sexta y 125-127 en Nona. Aquí la
 * del día va por omisión en Sexta y la complementaria en Tercia y Nona, y
 * las tres dejan cambiar.
 *
 * La fuente reza las tres y pone la del día donde le parece, así que la
 * otra se rehace: los salmos de una con las antífonas de la otra. En el
 * tiempo ordinario cada salmo lleva la suya, que va con él; en Adviento,
 * Navidad, Cuaresma y Pascua cada hora tiene una sola para toda la
 * salmodia, y ésa se queda aunque cambien los salmos. */
const INTERMEDIAS = ['tercia', 'sexta', 'nona'];

const esAntifona = (ln) => ln.length > 0 && ln[0][0] && /^\s*Ant/.test(ln[0][1]);
// el título del salmo viene a veces en mayúsculas y a veces no
const esTituloSalmo = (ln) => ln.length > 0 && ln[0][0]
  && /^\s*(salmo|c[áa]ntico)/i.test(ln[0][1]);
const negro = (ln) => ln.filter((tr) => !tr[0]).map((tr) => tr[1]).join('').trim();

/** Una salmodia en sus piezas: las antífonas, sin la repetición del final,
 *  y cada salmo, del título a la gloria. */
function despieza(lineas) {
  const ants = [], salmos = [];
  let salmo = null;
  for (const ln of lineas) {
    if (esAntifona(ln)) {
      salmo = null;
      // «Ant 1.», «Ant 2.»… abren; «Ant.» a secas repite la de antes, salvo
      // si va antes del primer salmo: ahí abre, y la fuente se dejó el
      // número (la Sexta de san Felipe de Jesús)
      if (/^\s*Ant\.?\s*\d/.test(ln[0][1])
          || (!ants.length && !salmos.length)) ants.push(negro(ln));
    } else if (esTituloSalmo(ln)) {
      salmos.push(salmo = [ln]);
    } else if (salmo) {
      salmo.push(ln);
    }
  }
  for (const s of salmos) while (s.length && !s[s.length - 1].length) s.pop();
  return { ants: ants, salmos: salmos };
}

/** Y al revés: una antífona por salmo, o una sola para todos. */
function compone(ants, salmos) {
  const l = [[]];
  const ant = (n, t) => l.push([[1, n ? 'Ant ' + n + '. ' : 'Ant. '], [0, t]], []);
  if (ants.length > 1 && ants.length === salmos.length) {
    salmos.forEach((s, i) => { ant(i + 1, ants[i]); l.push(...s, []); ant(0, ants[i]); });
  } else {
    ant(1, ants[0]);
    salmos.forEach((s) => l.push(...s, []));
    ant(0, ants[0]);
  }
  return l;
}

/* Lo que una celebración tiene propio en la salmodia son sus antífonas: los
 * salmos son los del salterio que toque ese día, y por eso la misma fiesta
 * sale con unos salmos u otros según el año. Se componen las dos cosas —las
 * antífonas del santo sobre los salmos del día— y se ofrece también la
 * salmodia tal cual, por si quien reza prefiere las del salterio.
 *
 * Medido sobre ocho años: 36 casillas las tienen (san Mateo, san Andrés,
 * los Arcángeles, los Ángeles Custodios, la Inmaculada…). En Pascua llevan
 * su aleluya (`ap`). */
const DIAS_SEM = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves',
  'viernes', 'sábado'];

function antifonasPropias(d, op, hora, dia) {
  const L = E.horas;
  const e = op.cel
    && (L.antifonas || {})[op.cel[1] + '/' + op.cel[0] + '/' + hora];
  if (!e || !e.a || !e.a.length) return null;
  const ants = (d.t === 'Pascua' && e.ap) || e.a;
  // De dónde salen los salmos lo dice el libro impreso con una rúbrica que
  // la fuente no escribe, porque la aplica: «se toma la salmodia del
  // domingo I», «los salmos, del Común de pastores», o los escribe enteros
  // porque son suyos. Las tres formas se reconocen —`l` los propios, `s` la
  // casilla del salterio, `c` el común—, y el texto sale siempre de la
  // fuente. Si no dice nada, son los del día.
  let fuente = dia, rotulo = 'Con los salmos del día';
  if (e.l) {
    fuente = { l: e.l };
    rotulo = 'Con sus salmos propios';
  } else if (e.s) {
    const [sem, ds] = e.s.split('/');
    const otra = L.salterio[d.t + '/' + e.s + '/' + hora]
      || L.salterio['Ordinario/' + e.s + '/' + hora];
    if (otra) {
      fuente = otra;
      rotulo = 'Salmos del ' + DIAS_SEM[+ds] + ' ' + ROMANOS[+sem - 1];
    }
  } else if (e.c) {
    const otra = L.comunes[e.c + '/' + hora + '/salmodia'];
    if (otra) {
      fuente = otra;
      rotulo = 'Salmos del Común de '
        + (L.rotulo_comun[e.c] || '').toLowerCase();
    }
  }
  const piezas = despieza(fuente.l);
  if (!piezas.salmos.length) return null;
  // la rúbrica del libro, tal como la escribe, cuando la hay
  const tit = e.r ? e.r.replace(/\s*\.\s*$/, '')
    : 'Antífonas propias · ' + rotulo;
  return [
    { id: 'propio', rot: 'Propio', tit: tit,
      c: { r: dia.r || 'SALMODIA', l: compone(ants, piezas.salmos), f: e.f } },
    { id: 'dia', rot: 'Del día', tit: 'La salmodia del día', c: dia }
  ];
}

const numeroDeSalmo = (s) => +((s[0][0][1].match(/\d+/) || [])[0]);
// los graduales, con los que la complementaria pone en lugar de otros
const sonGraduales = (salmos) => salmos.length > 0
  && salmos.every((s) => numeroDeSalmo(s) >= 119 && numeroDeSalmo(s) <= 131);

/** De dónde salen los salmos del día de la Hora intermedia, según de dónde
 *  venga la salmodia de esta hora (`dia`, la que da `delDia`):
 *   · del salterio: los que la fase 4 midió para ese día (`intermedia.dia`);
 *   · por fecha, el 24 de diciembre: la antífona es de la fecha y los
 *     salmos, del salterio de hoy (`salmosDelDia`), así que también ésos;
 *   · del propio del tiempo —los domingos de Adviento, Cuaresma y Pascua, la
 *     Semana Santa, la octava de Pascua, la Natividad, la Sagrada Familia—:
 *     la fuente reza las tres horas y pone los del día en una sola, la que
 *     le parece (el domingo I de Adviento, en Tercia; el III, en Nona). Son
 *     los que no son graduales. Si las tres traen graduales, no hay del
 *     día que ofrecer;
 *   · de la octava de Navidad, sus fiestas incluidas: «los salmos se toman
 *     de la feria correspondiente», con la antífona de Navidad de cada
 *     hora. La semana la dice `d.pi` (`salterio_de_la_octava`, en la fase
 *     4), y los que la fuente guardó son los de otro año, que no valen.
 *  Devuelve también las vísperas del día, que deciden la complementaria. */
function salmosIntermediaDelDia(d, hora, dia) {
  const L = E.horas, I = L.intermedia;
  const base = d.p ? d.t + '/' + d.p + '/' + d.d : null;
  const medida = () => {
    const c = I.dia[base];
    return typeof c === 'string' ? L.salterio[base + '/' + c] : c;
  };
  if (d.pi) {
    // Del salterio del tiempo ordinario, que tiene las cuatro semanas: los
    // días de Navidad no tienen el lunes I ni la semana IV, y su martes I y
    // su miércoles I son los del único año que la fuente los publicó, 2024,
    // cuando puso «Salterio I» y rezó la II (118, 49-56 por 118, 1-8).
    const b = 'Ordinario/' + d.pi + '/' + d.d, c = I.dia[b];
    return c ? { dia: typeof c === 'string' ? L.salterio[b + '/' + c] : c,
      visperas: pieza(L.tiempo, d.k + '/', 'visperas', 'salmodia') } : null;
  }
  if (base && dia === L.salterio[base + '/' + hora]) return { dia: medida() };
  if (base && vaPorFecha(d, hora, 'salmodia')
      && pieza(L.tiempo, d.kf + '/', hora, 'salmodia')) {
    return { dia: medida() };
  }
  const pre = d.k + '/';
  if (dia !== pieza(L.tiempo, pre, hora, 'salmodia')) return null;
  const suya = INTERMEDIAS.map((h) => pieza(L.tiempo, pre, h, 'salmodia'))
    .find((p) => p && !sonGraduales(despieza(p.l).salmos));
  return suya ? { dia: suya, visperas: pieza(L.tiempo, pre, 'visperas', 'salmodia') }
    : null;
}

/* «En lugar del salmo 121 se dice el 128»: cuando las vísperas del día
 * dicen uno de los graduales, la complementaria lo cambia por otro. La
 * fuente lo hace donde reza la complementaria —el Común de la Virgen, la
 * Inmaculada, Guadalupe (121 → 128 en Tercia, 126 → 130 en Nona), san
 * Pedro y san Pablo (125 → 128 en Nona), la Nona de la Sagrada Familia—, y
 * aquí se hace igual donde la complementaria se rehace. Sólo los cambios
 * que la fuente atestigua; el texto del salmo nuevo, de donde ella lo trae.
 * Las vísperas del salterio no cuentan: la fuente no cambia nada por ellas
 * (el lunes III dice el 122 y el 123, y la Sexta los repite). */
const SUSTITUTOS_GRADUALES = { tercia: { 121: 128 }, nona: { 125: 128, 126: 130 } };
let _salmosGraduales = null;

function salmoGradual(n) {
  if (!_salmosGraduales) {
    _salmosGraduales = {};
    const L = E.horas;
    for (const tabla of [L.comunes, L.santoral, L.tiempo]) {
      for (const [k, c] of Object.entries(tabla || {})) {
        if (!/\/(tercia|sexta|nona)\/salmodia$/.test(k)) continue;
        for (const s of despieza(c.l).salmos) {
          const m = numeroDeSalmo(s);
          if (m >= 119 && m <= 131 && !_salmosGraduales[m]) _salmosGraduales[m] = s;
        }
      }
    }
  }
  return _salmosGraduales[n] || null;
}

function complementariaDe(hora, visperas) {
  const salmos = despieza(E.horas.intermedia.comp[hora].l).salmos;
  const cambia = SUSTITUTOS_GRADUALES[hora];
  if (!cambia || !visperas) return salmos;
  const dichos = new Set(despieza(visperas.l).salmos.map(numeroDeSalmo));
  return salmos.map((s) => {
    const n = numeroDeSalmo(s);
    return (cambia[n] && dichos.has(n) && salmoGradual(cambia[n])) || s;
  });
}

/** La antífona de la Hora intermedia en las ferias de enero, del 2 al
 *  Bautismo del Señor: el Ordinario da una «hasta la Epifanía» y otra
 *  «desde la Epifanía», y la casilla del salterio va por semana y no sabe
 *  si la Epifanía ha pasado (el lunes II de 2027 es de después; el de 2023,
 *  de antes). Lo dice la casilla por fecha: las del 7 al 12 de enero son
 *  las de después, y la del 7 de antes lleva otro nombre. */
function antifonaDeEnero(d, hora) {
  const m = d.d !== 0 && /^Navidad\/@\/(antes de la Epifanía, )?(\d+) de enero$/
    .exec(d.kf || '');
  const A = m && E.horas.intermedia.ant;
  return (A && A[!m[1] && +m[2] >= 7 ? 'epifania' : 'navidad'][hora]) || null;
}

function salmodiaIntermedia(d, hora, dia) {
  const L = E.horas, I = L.intermedia;
  if (!I || !dia || !INTERMEDIAS.includes(hora)) return null;
  const de = salmosIntermediaDelDia(d, hora, dia);
  const delDiaC = de && de.dia;
  const compC = I.comp[hora];
  if (!delDiaC || !compC) return null;
  const aqui = despieza(dia.l);
  if (!aqui.ants.length || !aqui.salmos.length) return null;
  const esComp = sonGraduales(aqui.salmos);
  // la de antes o la de después de la Epifanía, si la casilla trae la otra
  const suya = antifonaDeEnero(d, hora);
  const otra = !!suya && (aqui.ants.length > 1 || aqui.ants[0] !== suya);
  if (otra) aqui.ants = [suya];
  // una antífona para toda la salmodia: la de esta hora, con cualquier salmo
  const unica = aqui.ants.length === 1 && aqui.salmos.length > 1;
  const rehecha = (c) => unica ? compone(aqui.ants, despieza(c.l).salmos) : c.l;
  const comp = () => unica ? compone(aqui.ants, complementariaDe(hora, de.visperas))
    : compC.l;
  return [
    { id: 'sal-dia', rot: 'Del día',
      tit: d.pi ? 'Salmos del ' + DIAS_SEM[d.d] + ' ' + ROMANOS[d.pi - 1]
        : 'Salmodia del día',
      c: { r: 'SALMODIA', l: esComp || d.pi || otra ? rehecha(delDiaC) : dia.l } },
    { id: 'sal-comp', rot: 'Complementaria', tit: 'Salmodia complementaria',
      c: { r: 'SALMODIA COMPLEMENTARIA', l: esComp && !otra ? dia.l : comp() } }
  ];
}

/* El Oficio de difuntos trae para la Hora intermedia una sola salmodia —los
 * salmos 69, 84 y 85, con la antífona de cada hora— y «para las otras
 * Horas, la salmodia complementaria» (tomo IV). La fuente la reza en las
 * tres y puso la suya en Tercia, así que Sexta, que es la que la app abre
 * por omisión, salía con los graduales. Se reparte como la de cualquier
 * día: la suya, que hace de la del día, y la complementaria, cada una con
 * la antífona de la hora. Las fiestas y solemnidades tienen sus reglas. */
function salmodiaIntermediaPropia(d, op, hora, suya) {
  const comp = (E.horas.intermedia || { comp: {} }).comp[hora];
  const ants = despieza(suya.l).ants;
  const gradual = (s) => {
    const n = +((s[0][0][1].match(/\d+/) || [])[0]);
    return n >= 119 && n <= 131;
  };
  const propios = INTERMEDIAS.map((h) => {
    const p = delSanto(op, h, 'salmodia', d);
    return p ? despieza(p.l).salmos : [];
  }).find((salmos) => salmos.length && !salmos.every(gradual));
  if (!comp || !ants.length || !propios) return null;
  const con = (r, salmos) => ({ r: r, f: suya.f, l: compone(ants, salmos) });
  return [
    { id: 'sal-dia', rot: 'Del día', tit: 'Salmodia del día',
      c: con(suya.r || 'SALMODIA', propios) },
    { id: 'sal-comp', rot: 'Complementaria', tit: 'Salmodia complementaria',
      c: con('SALMODIA COMPLEMENTARIA', despieza(comp.l).salmos) }
  ];
}

/* --------------------------------------------- el comienzo de la hora
 * Las dos horas que pueden abrir el día empiezan de dos maneras, y cuál
 * toca lo sabe quien reza, no el calendario: si ésta es la primera oración
 * del día, con el invitatorio —«Señor, abre mis labios», la antífona del
 * día y el salmo 94, con la antífona repetida después de cada estrofa—; y
 * si antes se ha rezado ya alguna otra Hora, con la invocación inicial,
 * «Dios mío, ven en mi auxilio». El libro imprime las dos, cada una bajo su
 * rúbrica; la app las separa y las pone a elegir al comienzo de la hora,
 * con la invocación marcada: el invitatorio se dice una vez al día, y la
 * otra de las dos horas empieza ya por la invocación.
 *
 * Ninguna de las dos formas está entera en su sitio. De las 1.097 piezas de
 * invitatorio que trae el libro —567 del Oficio y 530 de Laudes—:
 *  · el salmo está en las 530 de Laudes y en ninguna del Oficio, que lo
 *    deja dicho en una rúbrica («Se añade el Salmo del Invitatorio con la
 *    siguiente antífona»);
 *  · la invocación está en las 567 del Oficio y en ninguna de Laudes;
 *  · la apertura está en 1.022, y las 75 que le faltan son todas de Laudes,
 *    las mismas a las que les falta la antífona repetida del final.
 * Y lo que se repite es palabra por palabra lo mismo: el cuerpo del salmo
 * en las 530 que lo traen, el «Señor, abre mis labios» en las 1.022 y la
 * rúbrica de la invocación en las 469 que la escriben sin nombrar al
 * Oficio. Así que esas tres piezas se toman del libro una vez y se reponen
 * donde falten; el «Aleluya» con que acaba la invocación lo pone el tiempo
 * —en Cuaresma no se dice—, y la antífona es siempre la del día, de su
 * propia pieza.
 */
const RX_PRIMERA = /^\s*Si\s+[ée]sta\s+es\s+la\s+primera\s+oraci[óo]n/i;
const RX_OTRA_HORA = /^\s*Si\s+antes\s+se\s+ha\s+rezado/i;
const RX_LABIOS = /abre\s+mis\s+labios/i;
const RX_SALMO_INV = /^\s*Salmo\s+94\b/;

const crudoLn = (ln) => ln.map((tr) => tr[1]).join('');
const vaciaLn = (ln) => !crudoLn(ln).trim();

/** La apertura de un invitatorio: su rúbrica y «Señor, abre mis labios»,
 *  que el libro imprime siempre en dos renglones seguidos. */
function aperturaDe(l) {
  const i = l.findIndex((ln) => RX_LABIOS.test(crudoLn(ln)));
  const r = l.findIndex((ln) => RX_PRIMERA.test(crudoLn(ln)));
  if (i < 0 || r < 0 || r > i) return null;
  return [l[r], []].concat(l.slice(i, i + 2));
}

/** El salmo del invitatorio, por estrofas: su título y los bloques que el
 *  libro separa con un renglón en blanco, el «Gloria al Padre» el último.
 *  La antífona que va detrás no entra aquí: la repone `armaInvitatorio()`
 *  después de cada estrofa, que es como se reza. */
function salmoInvitatorio(l) {
  const i = l.findIndex((ln) => RX_SALMO_INV.test(crudoLn(ln)));
  if (i < 0) return null;
  const estrofas = [];
  let b = [];
  for (const ln of l.slice(i + 1)) {
    if (esAntifona(ln)) break;
    if (vaciaLn(ln)) {
      if (b.length) { estrofas.push(b); b = []; }
      continue;
    }
    b.push(ln);
  }
  if (b.length) estrofas.push(b);
  return estrofas.length ? { tit: l[i], estrofas: estrofas } : null;
}

/* Las tres piezas que el libro repite igual todos los días se toman de él
 * una vez, la primera que hagan falta, y se guardan. */
let _partesInv = null;

function partesInvitatorio() {
  if (_partesInv) return _partesInv;
  const p = { abre: null, salmo: null, rub: null };
  for (const k of Object.keys(E.horas.tiempo)) {
    if (!/\/(invitatorio|preambulo)$/.test(k)) continue;
    const l = (E.horas.tiempo[k] || {}).l;
    if (!l) continue;
    if (!p.abre) p.abre = aperturaDe(l);
    if (!p.salmo) p.salmo = salmoInvitatorio(l);
    if (!p.rub) p.rub = l.find((ln) => RX_OTRA_HORA.test(crudoLn(ln))) || null;
    if (p.abre && p.salmo && p.rub) break;
  }
  _partesInv = p;
  return p;
}

/** El invitatorio de un día, armado: la apertura, la antífona del día y el
 *  salmo con la antífona repetida después de cada estrofa.
 *
 *  La antífona es la primera de la pieza: un jueves de la semana VIII del
 *  tiempo ordinario la fuente dejó al final del salmo otra distinta, de un
 *  santo, y la del día es la de arriba. */
function armaInvitatorio(c) {
  const ant = (c.l || []).find(esAntifona);
  if (!ant) return c;
  const P = partesInvitatorio();
  const abre = aperturaDe(c.l) || P.abre;
  const salmo = salmoInvitatorio(c.l) || P.salmo;
  if (!abre || !salmo) return c;
  const l = abre.concat([[], ant, [], salmo.tit]);
  for (const e of salmo.estrofas) l.push([], ...e, [], ant);
  return Object.assign({}, c, { r: c.r || 'INVITATORIO', l: l });
}

/** La invocación inicial. El cuerpo es el del tiempo, que es quien dice si
 *  se acaba en «Aleluya» —en Cuaresma no—, y la rúbrica, la que el libro
 *  imprime al pie del invitatorio del Oficio. */
function invocacionInicial(d) {
  const L = E.horas.ordinario;
  const c = L[d.t + '/visperas/invocacion'] || L[d.t + '/tercia/invocacion'];
  if (!c) return null;
  const rub = partesInvitatorio().rub;
  return { r: c.r || 'INVOCACIÓN INICIAL',
    l: (rub ? [rub, []] : []).concat(c.l.filter((ln) => !vaciaLn(ln))) };
}

/** El comienzo de la hora: una sección con las dos formas dentro, y la
 *  invocación marcada. Devuelve la fila de secciones con las dos piezas
 *  sueltas —el invitatorio y la invocación— cambiadas por ella. */
function comienzoDeHora(secs, iso, d, op, hora) {
  const inv = secs.find((s) => s.cl === 'invitatorio');
  // El domingo de Pascua, en el sitio del invitatorio del Oficio la fuente
  // pone la nota de la Vigilia pascual —«este Oficio empieza directamente
  // con las lecturas»—, que no es una pieza que se rece ni que se elija:
  // ese día la hora empieza como viene.
  const esInv = !!inv && inv.alts.some((a) => (a.c.l || []).some(esAntifona));
  if (inv && !esInv) return secs;
  const voc = invocacionInicial(d);
  if (!voc) return secs;
  const formas = {
    invocacion: { alts: [{ id: 'voc', rot: '', c: voc }], i: 0 }
  };
  if (esInv) {
    inv.alts = inv.alts.map((a) => Object.assign({}, a,
      { c: armaInvitatorio(a.c) }));
    // de dónde se toma el invitatorio se recuerda con la sección nueva, que
    // es donde se elige
    const g = E.elecciones[claveEleccion(iso, op.id, hora, 'apertura')];
    const j = inv.alts.findIndex((a) => a.id === g);
    formas.invitatorio = { alts: inv.alts, i: j < 0 ? inv.i : j };
  }
  const guardado = E.elecciones[claveEleccion(iso, op.id, hora, 'comienzo')];
  const modo = guardado === 'invitatorio' && formas.invitatorio
    ? 'invitatorio' : 'invocacion';
  return [{ cl: 'apertura', formas: formas, modo: modo,
    alts: formas[modo].alts, i: formas[modo].i }]
    .concat(secs.filter((s) => s.cl !== 'invitatorio'
      && s.cl !== 'invocacion'));
}

/* Lo que se elige en cada sección se recuerda mientras dura la sesión,
 * para que pasar de Laudes a Vísperas y volver no lo deshaga. */
function claveEleccion(iso, idCel, hora, cl) {
  return [iso, idCel, hora, cl].join('|');
}
function cargaElecciones() {
  try {
    E.elecciones = JSON.parse(sessionStorage.getItem('elecciones') || '{}');
  } catch (_) { E.elecciones = {}; }
}
function guardaElecciones() {
  try {
    sessionStorage.setItem('elecciones', JSON.stringify(E.elecciones));
  } catch (_) { /* sin almacenamiento: vale para esta vista */ }
}
function eleccionDe(iso, idCel, hora, cl, alts, d) {
  const guardada = E.elecciones[claveEleccion(iso, idCel, hora, cl)];
  let i = alts.findIndex((o) => o.id === guardada);
  if (i < 0 && cl === 'antifona_final') {
    // la que se eligió la última noche; si no, la que trae el día
    i = alts.findIndex((o) => claveIncipit(o.c) === E.cfg.hAntFinal);
    if (i < 0) {
      const delDiaK = claveIncipit(delDia(d, hora, cl));
      i = alts.findIndex((o) => claveIncipit(o.c) === delDiaK);
    }
  }
  // la salmodia del día, en Sexta; la complementaria, en Tercia y Nona
  if (i < 0 && cl === 'salmodia' && alts.some((o) => o.id === 'sal-dia')) {
    i = alts.findIndex((o) => o.id === (hora === 'sexta' ? 'sal-dia' : 'sal-comp'));
  }
  // lo propio del santo, si lo tiene, va siempre delante de lo del día
  if (i < 0) i = alts.findIndex((o) => o.id === 'propio');
  // Del común o del día: sólo donde hay las dos cosas. Los himnos
  // numerados de la Hora intermedia son todos «del día», y ahí este ajuste
  // no tiene nada que escoger: manda el orden en que se ofrecen, que el
  // domingo pone delante el himno del domingo.
  if (i < 0 && alts.some((o) => !o.id.startsWith('dia'))) {
    i = alts.findIndex((o) => E.cfg.hComun === 'dia'
      ? o.id === 'dia' : !o.id.startsWith('dia'));
  }
  return Math.max(0, i);
}

/** El orden de las secciones. La invocación inicial va delante (el orden
 *  recuperado del volcado la dejaba al final de Laudes), y el preámbulo
 *  del Oficio es el invitatorio con otra forma, que ya ocupa su sitio. */
/* Lo que la cosecha dejó de más y la hora no lleva.
 *
 * La fuente publica por fechas, y una página no siempre trae una sola hora.
 * Detrás de las Vísperas del día imprime a veces la cabecera y la oración
 * de las primeras vísperas de la solemnidad que entra —«LA EPIFANÍA DEL
 * SEÑOR», «de la Asunción de la Santísima Virgen María»—; y detrás del
 * Oficio de lectura, la oración de la feria los días que llevan memoria, o
 * la misma otra vez. Al cosechar, aquello quedó como `preambulo`,
 * `oracion2` y `oracion3` de ese día, y pintarlo es poner una segunda
 * oración después de la conclusión: en la memoria de Nuestra Señora del
 * Rosario salían la de la Virgen y detrás la del tiempo ordinario. Son
 * veinte piezas en todo el año y ninguna se reza donde sale.
 *
 * En el Oficio, `preambulo` es además otra cosa —la segunda forma del
 * invitatorio—, y por eso `pieza()` lo busca por su clave: aquí sólo se
 * quita de la fila, no del libro.
 */
const DE_MAS = ['preambulo', 'oracion2', 'oracion3'];

function ordenDe(hora) {
  let o = (E.horas.orden[hora] || []).slice()
    .filter((cl) => !DE_MAS.includes(cl));
  // el invitatorio abre el día, y el día lo abren el Oficio o Laudes: en
  // Vísperas es otro resto de la misma clase
  if (hora !== 'oficio' && hora !== 'laudes') {
    o = o.filter((cl) => cl !== 'invitatorio');
  }
  // El Te Deum: la fuente lo rotula «Himno: Señor, Dios eterno» y el libro
  // lo guarda como un segundo himno, que el orden recuperado dejaba detrás
  // de la conclusión. Va después del segundo responsorio (Ordinario).
  if (hora === 'oficio' && o.includes('himno2')) {
    o = o.filter((cl) => cl !== 'himno2');
    const r = o.indexOf('responsorio2');
    o.splice(r < 0 ? o.length : r + 1, 0, 'himno2');
  }
  // Un sábado del año la fuente dejó la primera lectura bíblica en una
  // casilla de más, `lectura12`, con la suya vacía; el orden la mandaba
  // detrás de la conclusión. Va donde va: delante de su responsorio.
  if (hora === 'oficio' && o.includes('lectura12')) {
    o = o.filter((cl) => cl !== 'lectura12');
    const r = o.indexOf('responsorio');
    o.splice(r < 0 ? o.length : r, 0, 'lectura12');
  }
  if (o.includes('invocacion')) {
    o = ['invocacion'].concat(o.filter((cl) => cl !== 'invocacion'));
  }
  return o;
}

/** Una sección que no se elige: la que añade la conmemoración. `f` es la
 *  marca de lo que viene de los tomos impresos («ed. española»), que se
 *  pierde si no se pasa: la pieza se rehace aquí. */
function fija(cl, rotulo, lineas, f) {
  const c = { r: rotulo, l: lineas };
  if (f) c.f = f;
  return { cl: cl, alts: [{ id: 'propio', rot: '', c: c }], i: 0 };
}

/** La conmemoración (Principios y normas generales, nn. 238-239): el oficio
 *  es entero de la feria, y del santo se añade, en el Oficio de lectura, la
 *  lectura hagiográfica con su responsorio y la oración; en Laudes y
 *  Vísperas, después de la oración, la antífona y la oración del santo. */
function conmemora(secs, op, hora, d) {
  const L = E.horas;
  const delSantoOComun = (cl) => delSanto(op, hora, cl, d)
    || (deSusComunes(op, hora, cl, d)[0] || {}).c || null;
  const rub = (t) => [[1, t]];
  const tras = (cl) => {
    const i = secs.findIndex((s) => s.cl === cl);
    return i < 0 ? secs.length : i + 1;
  };
  const orac = delSantoOComun('oracion');
  if (hora === 'oficio') {
    const lec = delSantoOComun('lectura2');
    if (!lec) return;
    const resp = delSantoOComun('responsorio2');
    const extra = [fija('conm', 'Conmemoración: ' + op.t,
      [rub('Después de la lectura patrística se añade la del santo, con su '
        + 'responsorio, y se concluye con su oración.')]),
    fija('conm_lectura', lec.r, lec.l, lec.f)];
    if (resp) extra.push(fija('conm_resp', resp.r, resp.l, resp.f));
    secs.splice(tras(secs.some((s) => s.cl === 'responsorio2')
      ? 'responsorio2' : 'lectura2'), 0, ...extra);
    const o = secs.find((s) => s.cl === 'oracion');
    if (o && orac) o.alts = [{ id: 'propio', rot: '', c: orac }];
  } else if ((hora === 'laudes' || hora === 'visperas') && orac) {
    const cant = delSantoOComun('cantico_evangelico');
    const ant = cant ? cant.l.filter((ln) => ln.length && ln[0][0]
      && /^Ant/.test(ln[0][1])).slice(0, 1) : [];
    secs.splice(tras('oracion'), 0, fija('conm', 'Conmemoración: ' + op.t,
      [rub('Se omite la conclusión de la oración del día, y se añade:'), []]
        .concat(ant, [[]], orac.l),
      (cant && cant.f) || orac.f));
  }
}

/* Las primeras vísperas de lo que entra mañana. La fuente las publica en la
 * víspera, y las de las solemnidades que se mueven —la Trinidad, el Corpus,
 * el Sagrado Corazón, la Sagrada Familia, el Bautismo— caían cada año en una
 * casilla distinta, cuya mayoría era la de un sábado o un jueves cualquiera.
 * La fase 3 las guarda además con su día, como hora `visperas1`. Cuando
 * hoy son ya las primeras vísperas de mañana (`cualVisperas`) y mañana las
 * tiene, cada sección que trae se toma de ahí; lo que no trae —la
 * invocación, la conclusión— es lo de todos los días. */
function primerasDelQueEntra(secs, iso, d, op) {
  const vis = cualVisperas(iso, 'visperas', d, op);
  if (!vis || vis.n !== 1 || !E.horasDias.dias[vis.iso]) return secs;
  const anio = anioDe(vis.iso) || {};
  const dm = Object.assign({ a: anio.ferial, ci: anio.ciclo },
    E.horasDias.dias[vis.iso]);
  const cm = celebracionesHoras(dm, 'visperas');
  const opm = cm.ops.find((o) => o.id === cm.def);
  const L = E.horas;
  const pre = opm && opm.cel ? opm.cel[1] + '/' + opm.cel[0] + '/' : null;
  const de = (cl) => (pre && ((dm.t === 'Pascua'
      && pieza(L.santoral_pascua || {}, pre, 'visperas1', cl))
      || pieza(L.santoral, pre, 'visperas1', cl)))
    || [dm.kf, dm.k].filter(Boolean)
      .map((k) => L.tiempo[k + '/visperas1/' + cl]).find(Boolean) || null;
  if (!de('oracion')) return secs;
  const nuevas = [];
  for (const cl of ordenDe('visperas')) {
    const c = de(cl);
    const s = secs.find((x) => x.cl === cl);
    if (c) nuevas.push({ cl: cl, alts: [{ id: 'propio', rot: 'Propio', c: c }], i: 0 });
    else if (s) nuevas.push(s);
  }
  return nuevas;
}

/* Las Completas de las solemnidades. «Después de las primeras vísperas del
 * domingo se dicen las Completas del domingo I, y después de las segundas,
 * las del domingo II»; y lo mismo en las solemnidades que caen entre semana
 * (PNLH 88). La fuente no lo aplicaba —la Inmaculada, san José, el Corpus,
 * el Sagrado Corazón, san Juan Bautista o san Pedro y san Pablo rezaban las
 * del día de la semana—, así que se hace aquí: la víspera de la solemnidad,
 * las del sábado de esa semana, que son las del domingo I; el día, las de su
 * domingo, que son las del domingo II. Los días que van por fecha (la octava
 * de Navidad, el 24 de diciembre) y los que no tienen semana ya traen las
 * suyas. */
const FERIA_COMPLETAS = { id: 'feria', modo: 'feria', t: '', g: '' };

function completasDelDomingo(iso, d, op) {
  if ((d.kf && op.modo !== 'entero') || !/\/\d+\/\d$/.test(d.k || '')) {
    return null;
  }
  const vis = cualVisperas(iso, 'visperas', d, op);
  let dia = null;
  if (vis && vis.n === 1 && d.d !== 6) dia = 6;
  // la solemnidad, también en domingo: la fuente da a veces las de un año
  // en que cayó entre semana, con «Visita, Señor», y en domingo es la suya
  else if (op.g === 'SOLEMNIDAD' && !(vis && vis.n === 1)) dia = 0;
  if (dia === null) return null;
  let k = d.k.replace(/\/\d$/, '/' + dia);
  // La casilla de ese domingo puede no tener sus Completas: el II de Pascua
  // la fuente lo guarda sin semana («domingo de la octava de Pascua»), y la
  // Anunciación trasladada al lunes siguiente se quedaba con las del lunes.
  // Las Completas del domingo son las mismas todas las semanas del tiempo:
  // se toman de otra.
  if (!E.horas.tiempo[k + '/completas/oracion']) {
    k = null;
    for (let n = 1; n <= 34 && !k; n++) {
      const otra = d.t + '/' + n + '/' + dia;
      if (E.horas.tiempo[otra + '/completas/oracion']) k = otra;
    }
    if (!k) return null;
  }
  return Object.assign({}, d, { d: dia, k: k, v: dia === 6 ? 1 : d.v });
}

/* El Te Deum: «después de la segunda lectura con su responsorio, los
 * domingos, excepto en Cuaresma, en los días de las octavas de Pascua y de
 * Navidad, en las solemnidades y en las fiestas» (PNLH 68). Lo ponía lo que
 * la fuente imprimió cada día, y se lo saltaba en san José, la Anunciación o
 * un domingo del tiempo ordinario que casi nunca cae como tal. Ahora va por
 * la rúbrica, con el texto que la fuente da. */
function pideTeDeum(iso, d, op) {
  if (op.modo === 'entero') return /^(SOLEMNIDAD|FIESTA)/.test(op.g || '');
  if (op.modo !== 'feria') return false;
  const md = iso.slice(5);
  if (md >= '12-25' || md === '01-01') return true;
  if (/octava de pascua|domingo de pascua/.test(d.k || '')) return true;
  return d.d === 0 && d.t !== 'Cuaresma';
}

function conTeDeum(secs, iso, d, op) {
  const pide = pideTeDeum(iso, d, op);
  const hay = secs.some((s) => s.cl === 'himno2');
  if (!pide && hay) return secs.filter((s) => s.cl !== 'himno2');
  const td = E.horas.ordinario['@/oficio/te_deum'];
  if (!pide || hay || !td) return secs;
  const tras = ['responsorio2', 'lectura2'].map((cl) =>
    secs.findIndex((s) => s.cl === cl)).find((i) => i >= 0);
  const s = { cl: 'himno2', alts: [{ id: 'dia', rot: '', c: td }], i: 0 };
  return tras === undefined ? secs.concat([s])
    : secs.slice(0, tras + 1).concat([s], secs.slice(tras + 1));
}

/* El Padre nuestro. Las preces de Laudes y de Vísperas acaban en la
 * invitación a rezarlo —«…por eso nos atrevemos a decir:»—, y el libro
 * imprime detrás «Padre nuestro.»; a la app no llegaba —la fase 3b lo quita
 * del libro impreso a propósito—, así que la invitación se quedaba en sus
 * dos puntos y se pasaba a la oración. Se repone al armar la hora, en el renglón de la
 * invitación, para todas las preces de las dos horas: lo que se pinta y lo
 * que lee la voz salen de aquí. Las pocas que no acaban en dos puntos se
 * tratan igual («…enseñó a los apóstoles. Padre nuestro.»), y si lo último
 * es una rúbrica —el miércoles de la V semana de Pascua la fuente perdió la
 * invitación—, va en su renglón debajo. Donde ya está puesto, porque se
 * añadió a mano por la fe de erratas, no se repite: se deja como queda
 * aquí, con su mayúscula. Los datos no se tocan: se hace una copia. */
const PADRE_NUESTRO = 'Padre nuestro.';
const RX_PN_PUESTO = /(:)\s*padre\s+nuestro\.?\s*$/i;
const RX_PN_SOLO = /^\s*padre\s+nuestro\.?\s*$/i;

function conPadreNuestro(c) {
  const l = c.l.slice();
  const lleno = (tr) => tr[1].trim();
  let i = l.length - 1;
  while (i >= 0 && !l[i].some(lleno)) i--;
  if (i < 0) return c;
  const ln = l[i].slice();
  let j = ln.length - 1;
  while (j >= 0 && !lleno(ln[j])) j--;
  if (ln[j][0]) {
    // una rúbrica no lleva el Padre nuestro pegado: va en su renglón
    l.splice(i + 1, 0, [], [[0, PADRE_NUESTRO]]);
  } else if (RX_PN_SOLO.test(ln[j][1])) {
    ln[j] = [0, PADRE_NUESTRO];
    l[i] = ln;
  } else {
    const antes = ln[j][1].replace(RX_PN_PUESTO, '$1').replace(/\s+$/, '');
    ln.splice(j, 1, [0, antes + ' ' + PADRE_NUESTRO]);
    l[i] = ln;
  }
  return Object.assign({}, c, { l: l });
}

function padreNuestroEnPreces(secciones) {
  for (const s of secciones) {
    if (s.cl !== 'preces') continue;
    s.alts = s.alts.map((a) =>
      Object.assign({}, a, { c: conPadreNuestro(a.c) }));
  }
}

/** Las secciones de una hora, con sus opciones. La cascada es la del libro
 *  —lo propio del santo; si no lo tiene, lo de su común; si no, lo del
 *  tiempo; la salmodia, del salterio; lo que no cambia, del ordinario—,
 *  pero ahora cada sección sabe además si se puede tomar de otro sitio. */
function armaHora(iso, hora, idCel) {
  if (!E.horasDias.dias[iso]) return null;
  // el año ferial (I o II), para la lectura bíblica del Oficio, y el ciclo
  // dominical (A, B o C), para las antífonas evangélicas del domingo
  const anio = anioDe(iso) || {};
  const d = Object.assign({ a: anio.ferial, ci: anio.ciclo },
    E.horasDias.dias[iso]);
  const cels = celebracionesHoras(d, hora);
  const op = cels.ops.find((o) => o.id === idCel)
    || cels.ops.find((o) => o.id === cels.def);
  let secciones = [];
  // las Completas de una solemnidad son las del domingo (ver abajo)
  const dom = hora === 'completas' ? completasDelDomingo(iso, d, op) : null;
  for (const cl of ordenDe(hora)) {
    const alts = dom ? opcionesSeccion(dom, FERIA_COMPLETAS, hora, cl)
      : opcionesSeccion(d, op, hora, cl);
    if (alts.length) {
      secciones.push({ cl: cl, alts: alts,
        i: eleccionDe(iso, op.id, hora, cl, alts, d) });
    }
  }
  if (dom && dom.d === 0 && d.d !== 0) {
    // «Después de las segundas vísperas de las solemnidades que no coinciden
    // en domingo: Visita, Señor, esta habitación…» (la del domingo habla de
    // «los misterios de la resurrección»)
    const o = E.horas.ordinario['@/completas/oracion_solemnidad'];
    const s = secciones.find((x) => x.cl === 'oracion');
    if (o && s) { s.alts = [{ id: 'dia', rot: '', c: o }]; s.i = 0; }
  }
  if (hora === 'visperas') secciones = primerasDelQueEntra(secciones, iso, d, op);
  if (hora === 'oficio') secciones = conTeDeum(secciones, iso, d, op);
  // La reseña del santo o de la fiesta: el libro la trae delante de todo el
  // oficio, y aquí va pegada a la segunda lectura, que es la que cuenta su
  // vida —de él, si es hagiográfica; del misterio que se celebra, si es
  // patrística—. Se pliega: se lee una vez, y después está de más.
  if (hora === 'oficio' && op.cel) {
    const r = delSanto(op, 'oficio', 'resena');
    if (r) {
      const s = fija('resena', null, r.l);
      if (r.f) s.alts[0].c.f = r.f;
      // encabezada por el nombre, como en el libro: la reseña se lee suelta,
      // lejos del título de la hora, y sin él no se sabe de quién habla
      s.titulo = op.t;
      const i = secciones.findIndex((x) => x.cl === 'lectura2');
      secciones.splice(i < 0 ? 0 : i, 0, s);
    }
  }
  // El comienzo del Oficio y de Laudes: el invitatorio o la invocación
  // inicial, que son la misma cosa dicha de dos maneras y se eligen
  if (hora === 'oficio' || hora === 'laudes') {
    secciones = comienzoDeHora(secciones, iso, d, op, hora);
  } else if (secciones.some((s) => s.cl === 'invitatorio')) {
    secciones = secciones.filter((s) => s.cl !== 'invocacion');
  }
  if (op.modo === 'conmemoracion') conmemora(secciones, op, hora, d);
  if (hora === 'laudes' || hora === 'visperas') {
    padreNuestroEnPreces(secciones);
  }
  for (const [resp, lect] of Object.entries(LIGADAS)) {
    const l = secciones.find((x) => x.cl === lect);
    const r = secciones.find((x) => x.cl === resp);
    if (l && r && r.alts.length > 1) {
      r.ligada = lect;
      sigueALaLectura(l, r);
    }
  }
  return { iso: iso, hora: hora, dia: d, cels: cels, op: op,
    secciones: secciones };
}

/* ------------------------------------------------- rótulos y versalitas
 * En el libro van en versalitas los rótulos que estructuran la hora, y sólo
 * ellos: la palabra que nombra la pieza. Lo que la acompaña —la cita de la
 * lectura breve, el nombre del salmo, el comienzo del himno— va en letra
 * normal. La fuente escribe esos nombres en mayúsculas, que es su manera de
 * marcarlos en un HTML sin estilos; aquí se les devuelve su caja, que es la
 * que se lee, y las versalitas quedan para lo que de verdad las lleva.
 *
 * La fuente tampoco acentúa las mayúsculas («ORACION», «ANTIFONA»): al
 * bajarlas a minúsculas la tilde hace falta, así que se repone. */
const TILDES = [
  ['ANTIFONA', 'ANTÍFONA'], ['SANTISIMA', 'SANTÍSIMA'],
  ['ORACION', 'ORACIÓN'], ['CANTICO', 'CÁNTICO'],
  ['EVANGELICO', 'EVANGÉLICO'], ['BENDICION', 'BENDICIÓN'],
  ['INVOCACION', 'INVOCACIÓN'], ['CONCLUSION', 'CONCLUSIÓN'],
  ['MARIA', 'MARÍA'], ['ULTIMA', 'ÚLTIMA']
];

/* Lo que no baja del todo: los nombres de Dios y los propios, que vuelven a
 * su caja —«CRISTO» se lee «Cristo», no a gritos—, y las letras y cifras que
 * son de la cita («Salmo 18 A», «I», «II»), que no se tocan. Van sin tildes
 * y sin eñe: se comparan contra plano(), que se las quita. */
const MAYUSCULA = new Set(('dios senor cristo jesus jesucristo espiritu padre '
  + 'hijo verbo mesias cordero trinidad virgen maria iglesia israel jerusalen '
  + 'sion egipto juda sinai david moises abraham isaac jacob samuel elias '
  + 'pedro pablo juan mateo marcos lucas andres santiago tomas felipe '
  + 'esteban zacarias simeon isabel ana jose miguel gabriel rafael benedictus '
  + 'magnificat pascua navidad adviento cuaresma pentecostes epifania '
  + 'resurreccion ascension sabado domingo').split(' '));

function esMayuscula(p) {
  const l = p.replace(/[^A-Za-zÁÉÍÓÚÜÑ]/g, '');
  return l.length > 0 && l === l.toUpperCase();
}

/** La inicial en alta, si la palabra no la trae ya. */
const mayusculaInicial = (p) => /\p{Lu}/u.test(p) ? p
  : p.replace(/\p{Ll}/u, (c) => c.toUpperCase());

/** Una palabra en mayúsculas, devuelta a su caja: a minúscula, o a su
 *  inicial en alta si es un nombre propio. `trasCifra` dice si la palabra
 *  de antes era un número: «Salmo 18 A» lleva ahí una letra de la cita, y
 *  «el siervo doliente Y Cristo», la conjunción, que sí baja. */
function bajaPalabra(p, trasCifra) {
  const n = plano(p).replace(/[^a-z]/g, '');
  if (!n) return p;
  if (MAYUSCULA.has(n)) return mayusculaInicial(p.toLowerCase());
  // «I», «II»: los números romanos son de la cita y no se tocan
  if (/^[IVX]+$/.test(p.replace(/[^A-Za-z]/g, ''))) return p;
  // «18 A», «9 B»: la letra que numera un salmo tampoco
  if (n.length < 2 && trasCifra) return p;
  return p.toLowerCase();
}

/** Las mayúsculas de una rúbrica, devueltas a su caja: minúsculas, con la
 *  primera en alta y los nombres propios intactos. Lo que ya viene en caja
 *  mixta no se toca, que entonces la fuente ya lo escribió como se lee. */
function cajaNormal(t) {
  if (!t) return '';
  let s = t;
  for (const [de, a] of TILDES) s = s.split(de).join(a);
  let primera = true, anterior = '';
  return s.split(/(\s+)/).map((p) => {
    if (!p.trim()) return p;
    const prev = anterior;
    anterior = p;
    if (!esMayuscula(p)) return p;
    const b = bajaPalabra(p, /\d/.test(prev));
    if (b === p) return p;
    // la primera que baja abre la frase, y abre con mayúscula
    const r = primera ? mayusculaInicial(b) : b;
    primera = false;
    return r;
  }).join('');
}

/* Las palabras que van en versalitas, y cómo se escriben: todas las que
 * nombran una pieza de la hora, que son las que en el libro las llevan. Lo
 * que las acompaña —la cita de la lectura breve, el comienzo del himno— va
 * detrás en letra normal. El orden importa: «RESPONSORIO BREVE» antes que
 * «RESPONSORIO», y «LECTURA BREVE» antes que nada más que empiece igual. */
const VERSALITAS = [
  [/^INVOCACI[ÓO]N\s+INICIAL/i, 'Invocación inicial'],
  [/^INVITATORIO/i, 'Invitatorio'],
  [/^EXAMEN\s+DE\s+CONCIENCIA/i, 'Examen de conciencia'],
  [/^HIMNO\s*:?/i, 'Himno:'],
  [/^SALMODIA/i, 'Salmodia'],
  [/^PRIMERA\s+LECTURA/i, 'Primera lectura'],
  [/^SEGUNDA\s+LECTURA/i, 'Segunda lectura'],
  [/^LECTURA\s+BREVE/i, 'Lectura breve'],
  [/^RESPONSORIO\s+BREVE/i, 'Responsorio breve'],
  [/^RESPONSORIO/i, 'Responsorio'],
  [/^C[ÁA]NTICO\s+EVANG[ÉE]LICO/i, 'Cántico evangélico'],
  [/^PRECES/i, 'Preces'],
  [/^ORACI[ÓO]N\s*\.?/i, 'Oración'],
  [/^BENDICI[ÓO]N/i, 'Bendición'],
  // de este rótulo sólo nombra la pieza «Antífona final»; lo que sigue es
  // de quién es, y va en letra normal y en su caja, que la fuente lo
  // escribe todo en mayúsculas
  [/^ANT[ÍI]FONA\s+FINAL\s+DE\s+LA\s+SANT[ÍI]SIMA\s+VIRGEN/i,
    'Antífona final', ' de la Santísima Virgen'],
  [/^ANT[ÍI]FONA\s+FINAL/i, 'Antífona final'],
  [/^CONCLUSI[ÓO]N/i, 'Conclusión']
];

/* Y dentro de la salmodia, el título de cada salmo y de cada cántico: la
 * palabra en versalitas y el nombre en letra normal. */
const VERSALITAS_TIT = [
  [/^SALMO\b/i, 'Salmo'],
  [/^C[ÁA]NTICO\s+DE\s+(\S+?)\s*\.?(?=\s|$)/i,
    (m) => 'Cántico de ' + mayusculaInicial(cajaNormal(m[1])) + '.'],
  [/^C[ÁA]NTICO\s*:?/i, 'Cántico:']
];

/** Un rótulo, partido en lo que va en versalitas y lo que no. */
function enVersalitas(t, tabla) {
  const s = (t || '').trim();
  for (const [rx, como, resto] of tabla) {
    const m = rx.exec(s);
    if (!m) continue;
    // lo que acompaña al rótulo —la cita, el comienzo del himno, el nombre
    // del salmo— va en letra normal, pero no más grande que las versalitas:
    // nombra menos y no tiene por qué pesar más
    const llano = (resto || '')
      + cajaNormal(s.slice(m[0].length)).replace(/^\s+/, ' ');
    return '<span class="vs">' + esc(typeof como === 'function'
      ? como(m) : como) + '</span>'
      + (llano ? '<span class="llano">' + esc(llano) + '</span>' : '');
  }
  // y el rótulo que no nombra ninguna pieza —«Los salmos y el cántico se
  // toman del Común de un mártir»— es una rúbrica entera: va en letra
  // normal, y del mismo cuerpo que las versalitas
  return '<span class="llano">' + esc(cajaNormal(s)) + '</span>';
}

/* Las dos formas de empezar, en el orden en que el libro las imprime. */
const COMIENZOS = [['invitatorio', 'Invitatorio'],
  ['invocacion', 'Invocación inicial']];

/* El texto va tal cual: la acentuación que se puede apagar en Ajustes es la
 * del latín, y quitarle las tildes al castellano sería estropearlo. */
function pintaSeccionHora(s) {
  const o = s.alts[s.i];
  const h = [];
  // lo que no está en la fuente y se tomó de los tomos impresos (la
  // traducción española) lo dice, en pequeño, junto al rótulo
  const ed = o.c.f === 'pdf'
    ? '<span class="ed-pdf" title="No está en la fuente de la app: se toma '
      + 'de la Liturgia de las Horas de la Conferencia Episcopal Española">'
      + 'ed. española</span>' : '';
  // La reseña se pliega, que se lee una vez: el rótulo menudo queda puesto
  // y el cuerpo se guarda debajo. Viene abierta, que es como estaba.
  if (s.cl === 'resena') {
    const abierta = !E.pliegues.resenaCerrada;
    return '<section class="hora-sec resena prosa" data-cl="resena">'
      + '<div class="sec-cab"><h2 class="rotulo"><button type="button" '
      + 'class="pliega menuda" data-pliega="resena" aria-expanded="'
      + abierta + '">Reseña</button></h2></div>'
      + '<div class="cuerpo"' + (abierta ? '' : ' hidden') + '>'
      + (abierta ? (s.titulo ? '<p class="resena-nombre">' + esc(s.titulo)
        + '</p>' : '')
        + o.c.l.filter((ln) => ln.length).map((ln) => '<p>'
        + esc(ln.map((tr) => tr[1]).join('')) + '</p>').join('') + ed : '')
      + '</div></section>';
  }
  // El comienzo de la hora, con sus dos formas delante del rótulo: dos
  // botones como los de las secciones, pero en su renglón, que no eligen de
  // dónde se toma una pieza sino cuál de las dos se dice.
  if (s.formas && s.formas.invitatorio) {
    h.push('<div class="alterna comienzo" role="group" aria-label="C\u00f3mo '
      + 'empieza la hora">'
      + COMIENZOS.map(([m, rot]) => '<button type="button" data-modo="' + m
        + '" aria-pressed="' + (m === s.modo) + '">' + rot + '</button>')
        .join('') + '</div>');
  }
  // el responsorio breve no lleva selector: va con el de su lectura breve
  const selector = s.alts.length < 2 || s.ligada ? ''
    : '<div class="alterna" role="group" aria-label="'
      + (s.cl === 'himno' || s.cl === 'antifona_final'
        ? 'Elegir otro texto' : 'De dónde se toma') + '">'
      + s.alts.map((a, j) => {
        const cor = abrevia(a.rot), min = abreviaMin(a.rot);
        // el rótulo entero y sus dos abreviaturas van los tres puestos: cuál
        // se ve lo decide el CSS, según lo que la app haya medido. Y el
        // nombre accesible es siempre el largo, se vea o no.
        return '<button type="button" aria-pressed="'
        + (j === s.i) + '" data-op="' + esc(a.id) + '"'
        + ' title="' + esc(a.tit || a.rot) + '" aria-label="'
        + esc(a.tit ? a.rot + ': ' + a.tit : a.rot) + '"'
        + '>' + (cor === a.rot && min === a.rot ? esc(a.rot)
          : '<span class="largo">' + esc(a.rot) + '</span>'
            + '<span class="corto">' + esc(cor) + '</span>'
            + '<span class="minimo">' + esc(min) + '</span>')
        + '</button>';
      }).join('') + '</div>';
  if (o.c.r || selector || ed) {
    h.push('<div class="sec-cab"><h2 class="rotulo">'
      + enVersalitas(o.c.r, VERSALITAS)
      + ed + '</h2>' + selector + '</div>');
  }
  h.push(pintaLineas(o.c.l, PROSA.test(s.cl), s.cl));
  return '<section class="hora-sec' + (/^conm/.test(s.cl) ? ' conm' : '')
    + (PROSA.test(s.cl) ? ' prosa' : ' en-verso') + claseFmt(grupoFmt(s))
    + '" data-cl="' + esc(s.cl) + '">' + h.join('') + '</section>';
}

/* Lo que se lee —las lecturas, los responsorios, las preces, la oración—
 * va justificado, como en el libro. Lo que se canta o se recita en versos
 * —himnos, salmos, cánticos— va por renglones, con sangría francesa: si la
 * letra crece y un renglón se parte, la continuación entra y se sigue
 * viendo dónde empieza el siguiente. */
const PROSA = /^(lectura|responsorio|oracion|preces|examen|conm)/;

/** Palabras sin acentos ni signos, para comparar antífona y salmo. */
function palabrasDe(t) {
  return t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .match(/[a-z0-9]+/g) || [];
}

/* Cuando el salmo empieza con las mismas palabras que su antífona (con o sin
 * el «aleluya» del final), una cruz al final de la antífona y otra al
 * comienzo del renglón que sigue a lo repetido: dicha la antífona, se sigue
 * desde ahí. Medido en el libro, la antífona acaba siempre en fin de
 * renglón; si alguna acabara a media línea, no se marca. */
function cruces(lineas) {
  const fin = new Set(), ini = new Set();
  const salta = (n) => {            // renglones vacíos y rúbricas (títulos)
    while (n < lineas.length && (!lineas[n].length || lineas[n][0][0])) {
      if (esAntifona(lineas[n])) return -1;
      n++;
    }
    return n < lineas.length ? n : -1;
  };
  lineas.forEach((ln, i) => {
    if (!esAntifona(ln)) return;
    let j = i + 1;
    while (j < lineas.length && !lineas[j].length) j++;
    if (j >= lineas.length || !esTituloSalmo(lineas[j])) return;
    const a = palabrasDe(negro(ln));
    while (a.length && a[a.length - 1] === 'aleluya') a.pop();
    if (a.length < 2) return;
    let k = 0;
    for (let n = salta(j + 1); n >= 0; n = salta(n + 1)) {
      for (const w of palabrasDe(negro(lineas[n]))) {
        if (k >= a.length || w !== a[k]) return;   // otra cosa, o a media línea
        k++;
      }
      if (k === a.length) {
        const sigue = salta(n + 1);
        if (sigue >= 0) { fin.add(i); ini.add(sigue); }
        return;
      }
    }
  });
  return { fin: fin, ini: ini };
}

/* Cada prez son dos partes: la petición de quien preside y la respuesta de
 * todos. La fuente las separa con un renglón en blanco —dos líneas por
 * bloque— y los tomos impresos abren la respuesta con una raya; las dos
 * formas se reconocen, y la respuesta se marca para pegarla a su petición y
 * sangrarla entera. */
function respuestas(lineas) {
  const r = new Set();
  let n = 0;
  const cierra = (fin) => {
    if (n === 2) r.add(fin - 1);       // petición y respuesta: la segunda
    n = 0;
  };
  lineas.forEach((ln, i) => {
    if (!ln.length || !ln.some((tr) => tr[1].trim())) { cierra(i); return; }
    n++;
    if (/^\s*[—–-]\s/.test(ln.map((tr) => tr[1]).join(''))) r.add(i);
  });
  cierra(lineas.length);
  return r;
}

/* Las preces son dos partes: la invitación de quien preside, que acaba en
 * dos puntos, y la respuesta de todos, que va detrás y se repite después de
 * cada prez. A media prez el libro deja sitio para las intenciones libres,
 * y quien reza, al llegar allí, ya no tiene la respuesta a la vista: se ha
 * quedado arriba. Se repone debajo de la rúbrica, en cursiva y sangrada,
 * para que se vea que es la misma y no una prez más. */
const LIBRES = /se pueden a[ñn]adir algunas intenciones/i;

function respuestaGeneral(lineas) {
  const bloques = [];
  let b = [];
  for (const ln of lineas) {
    const t = ln.map((tr) => tr[1]).join('').trim();
    if (t) { b.push(t); continue; }
    if (b.length) { bloques.push(b); b = []; }
    if (bloques.length > 1) break;
  }
  if (b.length) bloques.push(b);
  if (bloques.length < 2 || bloques[1].length !== 1) return '';
  if (!/:\s*$/.test(bloques[0].join(' '))) return '';
  return bloques[1][0];
}

const CRUZ = '<span class="cruz" aria-hidden="true">†</span>';

/* La «N.» de las preces es el hueco de un nombre —el del papa, el del
 * obispo del lugar—, no una palabra del texto: va del color del día, como
 * las rúbricas, para que al llegar a ella se vea que ahí se dice un nombre
 * y no una letra. Se marca sobre el texto ya escapado, y sólo cuando va
 * suelta: «N.» entre letras es otra cosa. */
const RX_NOMBRE = /(^|[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ])N\./g;
const marcaNombre = (h) => h.replace(RX_NOMBRE, '$1<b class="rub">N.</b>');

function pintaLineas(lineas, prosa, seccion) {
  const marcas = cruces(lineas);
  const resp = seccion === 'preces' ? respuestas(lineas) : null;
  const respG = seccion === 'preces' ? respuestaGeneral(lineas) : '';
  const bloques = [];
  let actual = [];
  const cierra = () => {
    if (actual.length) bloques.push(actual);
    actual = [];
  };
  lineas.forEach((ln, i) => {
    const crudo = ln.map((tr) => tr[1]).join('');
    if (!crudo.trim()) { cierra(); return; }
    let cl = 'ln';
    const tit = esTituloSalmo(ln);
    const soloRub = !tit && ln.every((tr) => tr[0] || !tr[1].trim());
    if (tit) cl += ' tit';
    else if (soloRub) cl += ' solo-rub';
    // los «V.» y los «R.» cuelgan de su sigla; la antífona no, que es un
    // texto seguido y la sangría le partía el renglón sin falta
    else if (ln[0][0] && /^\s*Ant/.test(ln[0][1])) cl += ' ant';
    else if (ln[0][0] && /^\s*(V\.|R\.)/.test(ln[0][1])) cl += ' sigla';
    if (resp && resp.has(i)) cl += ' prez-r';
    // El título del salmo y los titulillos de la lectura son rúbrica
    // entera: de ellos sólo «Salmo» o «Cántico» va en versalitas, y el
    // nombre en su caja. Lo demás va tirada a tirada, con su rojo.
    const t = tit
      ? '<b class="rub">' + enVersalitas(crudo, VERSALITAS_TIT) + '</b>'
      : soloRub
        ? '<b class="rub">' + esc(cajaNormal(crudo)) + '</b>'
        : ln.map((tr) => tr[0]
          ? '<b class="rub">' + esc(tr[1]) + '</b>'
          : marcaNombre(esc(tr[1]))).join('');
    actual.push({ sigla: cl.includes(' sigla'), tit: tit,
      h: '<span class="' + cl + '">'
        + (marcas.ini.has(i) ? CRUZ + ' ' : '') + t
        + (marcas.fin.has(i) ? ' ' + CRUZ : '') + '</span>' });
    // Al llegar a las intenciones libres, la respuesta de todos se ha
    // quedado quince renglones más arriba: se repone aquí debajo, con su
    // «R.» delante —del color del día, como las demás siglas— para que se
    // lea como lo que es, la respuesta, y no como una prez más.
    if (respG && soloRub && LIBRES.test(crudo)) {
      actual.push({ h: '<span class="ln prez-libre">'
        + '<b class="rub">R.</b> ' + marcaNombre(esc(respG)) + '</span>' });
    }
  });
  cierra();
  return bloques.map((b) => {
    // El examen de conciencia es lo único de la prosa que trae una oración
    // escrita en renglones de sentido —el «Yo confieso»—, y ésa no se
    // justifica: partida en trozos cortos, el justificado la llena de ríos
    // de blanco. Va como los versos, a la izquierda y con sangría francesa.
    // Su primer párrafo, que sí es prosa seguida, es bloque de un renglón.
    const sentido = seccion === 'examen' && b.length > 1 && !b[0].sigla;
    // El título del salmo viene en un párrafo suyo —la fuente deja un
    // renglón en blanco antes de la primera estrofa—, pero no se separa de
    // ella como una estrofa de otra: es su encabezamiento.
    const deTit = b.every((x) => x.tit);
    return '<p class="estrofa-h' + (sentido ? ' sentido' : '')
      + (deTit ? ' de-tit' : '') + '">'
      + b.map((x) => x.h).join('') + '</p>';
  }).join('');
}

/** El responsorio breve, de donde salga la lectura breve: la misma opción
 *  si la tiene, y si no, la primera. */
function sigueALaLectura(lectura, resp) {
  const i = resp.alts.findIndex((o) => o.id === lectura.alts[lectura.i].id);
  resp.i = i >= 0 ? i : 0;
}

/** Al tocar una opción se repinta sólo esa sección: repintar la hora
 *  entera devolvería la página arriba, a media oración. */
function alElegirOpcion(ev) {
  if (E.vista !== 'horas' || !E.oficio) return;
  const pl = ev.target.closest('.pliega');
  if (pl) { pliegaResena(pl); return; }
  const m = ev.target.closest('.comienzo button');
  if (m) { cambiaComienzo(m.dataset.modo); return; }
  const b = ev.target.closest('.alterna button');
  if (!b) return;
  const sec = b.closest('.hora-sec');
  const s = E.oficio.secciones.find((x) => x.cl === sec.dataset.cl);
  const i = s ? s.alts.findIndex((a) => a.id === b.dataset.op) : -1;
  if (i < 0 || i === s.i) return;
  s.i = i;
  const o = E.oficio;
  E.elecciones[claveEleccion(o.iso, o.op.id, o.hora, s.cl)] = s.alts[i].id;
  guardaElecciones();
  // la antífona de la Virgen que se elige una noche sale marcada la siguiente
  if (s.cl === 'antifona_final') {
    E.cfg.hAntFinal = claveIncipit(s.alts[i].c);
    guardaCfg();
  }
  // el que se acaba de tocar, no el de arriba: en el comienzo de la hora
  // hay dos burbujas, y la de las formas va antes que la del rótulo
  const nueva = repintaSeccion(sec, s);
  const foco = nueva.querySelector('.sec-cab [aria-pressed="true"]')
    || nueva.querySelector('[aria-pressed="true"]');
  if (foco) foco.focus({ preventScroll: true });
  // y con la lectura se mueve su responsorio
  const rb = E.oficio.secciones.find((x) => x.ligada === s.cl);
  const caja = rb && document.querySelector('.hora-sec[data-cl="'
    + rb.cl + '"]');
  if (caja) { sigueALaLectura(s, rb); repintaSeccion(caja, rb); }
  rearmaVoz();
}

/** La otra forma de empezar. La que se deja se queda como estaba —si el
 *  invitatorio se tomaba del común, sigue tomándose de allí—, y lo elegido
 *  dura lo que la sesión, como lo demás que se elige. */
function cambiaComienzo(modo) {
  const s = E.oficio.secciones.find((x) => x.formas);
  if (!s || !s.formas[modo] || modo === s.modo) return;
  s.formas[s.modo].i = s.i;
  s.modo = modo;
  s.alts = s.formas[modo].alts;
  s.i = s.formas[modo].i;
  const o = E.oficio;
  E.elecciones[claveEleccion(o.iso, o.op.id, o.hora, 'comienzo')] = modo;
  guardaElecciones();
  const caja = document.querySelector('#vista .hora-sec[data-cl="apertura"]');
  if (!caja) return;
  const nueva = repintaSeccion(caja, s);
  const b = nueva.querySelector('.comienzo [aria-pressed="true"]');
  if (b) b.focus({ preventScroll: true });
  // la cinta nombra la sección por la forma que se dice
  pintaCarril(o);
  rearmaVoz();
}

/** Plegar o abrir la reseña. La sección crece hacia abajo, así que el
 *  renglón donde está el dedo se queda donde estaba. */
function pliegaResena(b) {
  const s = E.oficio.secciones.find((x) => x.cl === 'resena');
  const sec = b.closest('.hora-sec');
  if (!s || !sec) return;
  E.pliegues.resenaCerrada = !E.pliegues.resenaCerrada;
  guardaPliegues();
  const arriba = sec.getBoundingClientRect().top;
  const nueva = repintaSeccion(sec, s);
  window.scrollBy(0, nueva.getBoundingClientRect().top - arriba);
  const b2 = nueva.querySelector('[data-pliega]');
  if (b2) b2.focus({ preventScroll: true });
  rearmaVoz();
}

/* Las opciones de una sección se ven todas o no sirven: antes se metían en
 * una tira que se deslizaba, y lo que no cabía no existía. La burbuja no
 * pasa de la mitad del renglón —la otra mitad es del rótulo, que también
 * hay que leerlo—, y ése es su límite siempre, baje o no a su renglón.
 *
 * Son dos aprietos distintos y se resuelven por separado. Primero la
 * burbuja, dentro de su mitad: se abrevian las opciones que no están
 * elegidas, se achica la letra de los botones, se abrevia también la
 * elegida y, en el último extremo, todas van en lo más corto que se
 * reconoce. Después el rótulo, en la mitad que le queda: un punto menos, y
 * otro; y si ni así entra, se lleva el renglón entero y la burbuja baja
 * debajo, pegada a la derecha. Hace falta medirlo —el ancho de un texto no
 * se sabe hasta que está puesto—, así que se hace al pintar. */
function aprietaCabeceras() {
  document.querySelectorAll('#vista .sec-cab').forEach(aprietaCabecera);
}

function aprietaCabecera(c) {
  const r = c.querySelector('.rotulo');
  const a = c.querySelector('.alterna');
  if (!r || !a) return;
  const cabeBurbuja = () => a.scrollWidth <= a.clientWidth + 1;
  const cabeRotulo = () => r.scrollWidth <= r.clientWidth + 1;
  c.classList.remove('apretado', 'muy-apretado', 'parte');
  a.classList.remove('cortas', 'menuda', 'cortas-todas', 'minimas',
    'desborda');
  // La burbuja, en su mitad: se cede lo menos que haga falta, y en este
  // orden, que es el que menos estorba a quien lee. Cada grado de
  // abreviatura sustituye al anterior —son tres maneras de escribir lo
  // mismo, no tres capas—; la letra menuda va aparte, que es otro eje.
  const grado = (cl) => {
    a.classList.remove('cortas', 'cortas-todas', 'minimas');
    a.classList.add(cl);
  };
  if (!cabeBurbuja()) {
    grado('cortas');
    if (!cabeBurbuja()) {
      a.classList.add('menuda');
      if (!cabeBurbuja()) {
        grado('cortas-todas');
        if (!cabeBurbuja()) grado('minimas');
      }
    }
  }
  // Y si ni en lo más corto cabe —cuatro opciones de rótulo largo—, se le
  // da el renglón entero: la mitad es la regla mientras sirva para que se
  // vean todas, que es para lo que está; rota no serviría de nada.
  if (!cabeBurbuja()) {
    a.classList.add('desborda');
    c.classList.add('parte');
  }
  // y el rótulo, en la que le queda
  if (cabeRotulo()) return;
  c.classList.add('apretado');
  if (cabeRotulo()) return;
  c.classList.add('muy-apretado');
  if (cabeRotulo()) return;
  // Ni así —un rótulo largo no entra en media pantalla de teléfono—:
  // entonces el rótulo se lleva su renglón entero y la burbuja baja debajo,
  // pegada a la derecha. La burbuja se queda como estaba: su mitad es la
  // misma arriba que abajo, y lo que ya cabía en ella sigue cabiendo.
  c.classList.remove('apretado', 'muy-apretado');
  c.classList.add('parte');
}

/** Cambia una sección por su versión nueva, sin tocar el resto de la hora. */
function repintaSeccion(caja, s) {
  const t = document.createElement('template');
  t.innerHTML = pintaSeccionHora(s);
  const nueva = t.content.firstElementChild;
  nueva.classList.add('cambia');
  caja.replaceWith(nueva);
  aprietaCabecera(nueva.querySelector('.sec-cab'));
  return nueva;
}

function pintaChipsCelebracionesHoras(o) {
  const c = $('#celebraciones');
  if (o.cels.ops.length < 2) { c.innerHTML = ''; return; }
  c.innerHTML = o.cels.ops.map((x) =>
    '<button aria-pressed="' + (x.id === o.op.id) + '" data-cel="'
    + esc(x.id) + '">' + esc(corto(x.t)) + '<small>'
    + esc(x.modo === 'feria' ? 'feria'
      : x.modo === 'conmemoracion' ? 'conmemoración' : bonito(x.g))
    + '</small></button>').join('');
}

/** La entrada del calendario que corresponde al oficio que se reza: la de
 *  su mismo título y, si no la hay, la del tiempo. De ella salen el color
 *  del día y su grado. */
function entradaDelOficio(iso, titulo) {
  const val = entradasDe(iso);
  if (!val) return null;
  return val.c.find((x) => x[2] && x[2].t === titulo)
    || val.c.find((x) => x[2] && x[2].k === 't') || val.c[0];
}

/** El color del día, del calendario de la misa: el del santo si se reza
 *  su oficio, el del tiempo si no. */
function colorHoras(iso, titulo, op) {
  if (op && op.smv) return 'azul';
  if (esDeLaVirgen(titulo)) return 'azul';
  const e = entradaDelOficio(iso, titulo);
  if (!e) return 'neutro';
  return E.colorDe.get(e[0]) || 'neutro';
}

/* ------------------------------------------ primeras y segundas vísperas
 *
 * Un domingo y una solemnidad tienen dos vísperas: las primeras, la tarde
 * de antes, y las segundas, la suya. Cuál de las dos se canta esa tarde no
 * se decide aquí: lo decide la Tabla de los días litúrgicos, y el n. 61 de
 * los Principios y normas lo dice con todas las letras — «si coinciden las
 * II Vísperas del oficio del día corriente y las I Vísperas del día
 * siguiente, prevalecen las vísperas de la celebración que ocupa el lugar
 * superior en la tabla; en caso de igualdad, las del día corriente»—. Así
 * que se comparan los dos rangos, que es lo que el calendario del proyecto
 * guarda en `r`, y gana el menor; el empate, para hoy.
 *
 * Una misa de vigilia no es una celebración con vísperas: el 24 de
 * diciembre el calendario del leccionario pone ahí la misa de la vigilia de
 * Navidad, con su rango 2, y si contara, las primeras vísperas de Navidad
 * —que son justamente las de esa tarde— empatarían consigo mismas y se
 * perderían. Se pasa de largo, y el rango del día lo pone la celebración
 * que viene detrás: el 24 de diciembre, feria mayor de Adviento. Salvo que
 * no haya otra: el Sábado santo, cuya única entrada es la Vigilia pascual,
 * es un día de rango 1 por sí mismo y así se queda —y entonces el empate
 * con la Pascua deja sus vísperas, que es lo que manda el libro—.
 *
 * El rótulo y el color son una cosa, y los textos, otra, y la segunda se
 * mide (ver `conTextosDeManana`). La fuente publica por fechas, así que en
 * la víspera de una solemnidad publica sus primeras vísperas y al
 * cosecharla fueron a parar a la casilla de ese día: las del domingo, a la
 * del sábado —medido: el sábado de la semana VII de Pascua trae el himno
 * «Ven, Creador» y la antífona «Ven, Espíritu Santo», que son las de
 * Pentecostés—, y las de una solemnidad de entre semana, al santo de la
 * víspera —el 14 de agosto, san Maximiliano María Kolbe guarda las primeras
 * vísperas de la Asunción, y así todos los años, porque el santoral va por
 * fecha—. Pero no siempre: la víspera de la Inmaculada, del 8 de diciembre,
 * trae las vísperas de san Ambrosio y de las de la solemnidad sólo la
 * oración, y lo mismo la de san José. Cuando eso pasa, el rótulo y el color
 * se ponen igual, porque son los que corresponden a la hora que se reza, y
 * la nota del día lo advierte.
 */
const VIGILIA = /^(misa de la vigilia|vigilia)\b/i;

/** La celebración que gana un día, saltándose la misa de vigilia —que es de
 *  la solemnidad del día siguiente, no del día en que se imprime— mientras
 *  quede otra detrás. */
function celebracionDelDia(iso) {
  const val = entradasDe(iso);
  if (!val) return null;
  return val.c.find((x) => x[2] && !VIGILIA.test(x[2].t || '')) || val.c[0];
}

/** El lugar que ocupa en la Tabla: cuanto menor, más manda. */
function rangoDeLaTabla(e) { return (e && e[2] && e[2].r) || 99; }

/** ¿Tiene ese día primeras vísperas? Las tienen los domingos y las
 *  solemnidades (PNLH 61); y lo que gana un domingo está por encima de él
 *  —una fiesta del Señor, el Domingo de Pascua—, así que también. */
function conPrimerasVisperas(iso, e) {
  if (!e || !e[2] || VIGILIA.test(e[2].t || '')) return false;
  return new Date(iso + 'T12:00:00').getDay() === 0
    || gradoCal(e[2]) === 'Solemnidad';
}

function cualVisperas(iso, hora, d, op) {
  if (hora !== 'visperas') return null;
  const cuales = (e, num, cuando, textos) => ({
    n: num, rot: num === 1 ? 'Primeras vísperas' : 'Segundas vísperas',
    iso: cuando, m: e[2], t: tituloCal(e[0], e[2]), g: gradoCal(e[2]),
    textos: textos
  });
  // ¿gana el día que entra?
  const man = suma(iso, 1);
  const e1 = celebracionDelDia(man);
  // el sábado de la octava de Pascua los dos días son del n. 2 de la Tabla,
  // y la tarde es ya del domingo II: sus primeras vísperas
  const pas = (anioDe(iso) || {}).pascua;
  const octava = pas && iso > pas && iso <= suma(pas, 6);
  if (conPrimerasVisperas(man, e1)
      && (rangoDeLaTabla(e1) < rangoDeLaTabla(celebracionDelDia(iso))
        || (octava && new Date(man + 'T12:00:00').getDay() === 0))) {
    // en la casilla del sábado están de verdad las vísperas del domingo;
    // las de una solemnidad de entre semana, no, y eso se dice debajo
    return cuales(e1, 1, man, d.d === 6 && /\/\d+\//.test(d.k));
  }
  // si no, son las segundas de hoy, cuando hoy las tiene. La conmemoración
  // no cambia el oficio, que sigue siendo de la feria.
  const conm = !!(op && op.modo === 'conmemoracion');
  const e2 = entradaDelOficio(iso, conm ? d.tt : (op && op.t));
  if (!e2 || !e2[2] || VIGILIA.test(e2[2].t || '')) return null;
  return (d.d === 0 || gradoCal(e2[2]) === 'Solemnidad')
    ? cuales(e2, 2, iso, true) : null;
}

/** La oración de una hora, en bruto: el testigo de a qué celebración
 *  pertenece, porque la oración es la de la celebración y de nadie más. */
function oracionDe(o) {
  const s = o && o.secciones.find((x) => x.cl === 'oracion');
  return s ? JSON.stringify(s.alts[s.i].c.l) : '';
}

/* ¿Lo que se enseña esta tarde es ya el oficio del día siguiente? No se
 * supone: se mide, y el testigo es la oración de las Laudes de hoy. Si la
 * de Vísperas es la misma, las vísperas son del día que acaba; si es otra,
 * el día ya ha cambiado de celebración y lo que hay delante son las
 * primeras vísperas de mañana.
 *
 * Se descartó comparar con la oración de mañana, que parecía lo obvio: no
 * vale, porque una solemnidad con vigilia tiene **dos** oraciones, la de la
 * vigilia y la del día —la Asunción, sin ir más lejos—, y el testigo daba
 * negativo justo donde los textos sí eran los suyos. */
function conTextosDeManana(o, vis) {
  if (!vis || vis.n !== 1 || vis.textos) return;
  const tarde = oracionDe(o);
  const manana = oracionDe(armaHora(o.iso, 'laudes', o.op.id));
  vis.textos = !!tarde && !!manana && tarde !== manana;
}

function notaHoras(o, vis) {
  const n = [], d = o.dia;
  // el rótulo dice «Primeras vísperas» y el color es el del día que entra,
  // pero el texto de debajo no siempre es el suyo: cuando la fuente no dio
  // las primeras vísperas de esa solemnidad, se enseña lo del día que
  // acaba, y más vale decirlo que dejar que se note rezando
  if (vis && vis.n === 1 && !vis.textos) {
    n.push('Esta tarde son ya las primeras vísperas de ' + vis.t + ', y así '
      + 'se titulan; pero la fuente no guarda aquí sus textos, así que el '
      + 'oficio que sigue es el del día que acaba.');
  }
  if (d.x) {
    const g = bonito(d.x[1]).toLowerCase();
    n.push(d.x[0] + (d.x[0].toLowerCase().includes(g) ? '' : ' (' + g + ')')
      + ': no tengo sus textos, y el oficio sale de la feria.');
  }
  if (o.op.modo === 'conmemoracion') {
    n.push('En este tiempo la memoria sólo puede hacerse como '
      + 'conmemoración: en el Oficio de lectura se añade su lectura, y en '
      + 'Laudes y Vísperas, su antífona y su oración.');
  } else if (o.op.modo === 'memoria'
      && ['tercia', 'sexta', 'nona'].includes(o.hora)) {
    n.push('En la Hora intermedia no se hace mención de la memoria.');
  }
  if (o.op.cel && d.v && o.hora === 'visperas') {
    n.push('Las vísperas de hoy son las primeras del domingo.');
  }
  if (E.horasCel === SMV.id && !o.op.smv) {
    n.push('La memoria de Santa María en sábado no pasa de Laudes: en la '
      + 'Hora intermedia no se hace mención de las memorias, y las vísperas '
      + 'del sábado son las primeras del domingo.');
  }
  if (o.op.smv) {
    n.push('Memoria libre de Santa María Virgen en sábado: su oficio se '
      + 'toma del Común de la Virgen.');
    if (o.hora === 'visperas' || o.hora === 'completas') {
      n.push('No tiene vísperas: las del sábado son las primeras del '
        + 'domingo.');
    }
  }
  const p = $('#nota-dia');
  p.textContent = n.join(' ');
  p.style.display = n.length ? '' : 'none';
}

function pintaChipsHoras(iso, hora) {
  const hoy = iso === hoyISO() && E.cfg.rezadas !== 'no' && E.rezadas;
  // la tira de las horas ocupa el renglón entero, repartido; la de los
  // formularios de la misa, no: allí los rótulos son largos y se desliza
  $('#formularios').className = 'chips finos horas';
  $('#formularios').innerHTML = HORAS.map(([cl, , nombre, breve]) => {
    const es = cl === hora;
    const ya = hoy && E.rezadas.h[cl];
    const clases = (es ? 'sel' : '') + (ya ? ' rezada' : '');
    return '<button data-hora="' + cl + '"'
      + (clases.trim() ? ' class="' + clases.trim() + '"' : '')
      + ' aria-label="' + esc(nombre) + (ya ? ', rezada' : '') + '"'
      + '>' + esc(es ? nombre : breve) + '</button>';
  }).join('');
}

async function verHoras(iso, hora, idCel) {
  E.vista = 'horas';
  marcaBarra('horas');
  E.fecha = iso;
  E.hora = hora = hora || horaSugerida();
  $('#cabecera').classList.remove('compacta', 'portada');
  limpiaCabExtra();
  marcaHoy(iso);
  ponFecha(iso);
  $('#celebraciones').innerHTML = '';
  $('#nota-dia').style.display = 'none';
  vista.innerHTML = '<p class="aviso cargando">Abriendo el oficio…</p>';
  try {
    await cargaHoras();
  } catch (err) {
    vista.innerHTML = '<p class="aviso">No he podido cargar las horas ('
      + esc(err.message) + ').</p>';
    return;
  }
  const o = E.oficio = armaHora(iso, hora, idCel);
  pintaChipsHoras(iso, hora);
  if (!o) {
    E.horasCel = null;
    ponColor('neutro');
    $('#titulo-dia').textContent = 'Sin oficio';
    $('#subtitulo-dia').textContent = '';
    vista.innerHTML = '<p class="aviso">Esta fecha cae fuera del calendario '
      + 'que trae la app (' + E.horasDias.rango[0] + '–'
      + E.horasDias.rango[1] + ').</p>';
    return;
  }
  // La celebración elegida viaja con la hora: pasar de Laudes a Vísperas no
  // debe devolver a quien reza al oficio que no escogió. Y si esta hora no
  // puede rezar la que se pidió —la Virgen del sábado no pasa de Laudes—,
  // se recuerda igual, que al volver a Laudes se sigue queriendo aquélla.
  E.horasCel = idCel && !o.cels.ops.some((x) => x.id === idCel) ? idCel
    : (o.cels.ops.length > 1 ? o.op.id : null);
  pintaChipsCelebracionesHoras(o);
  const d = o.dia;
  // Vísperas no es siempre sólo «Vísperas»: cuando son las primeras o las
  // segundas de un domingo o de una solemnidad, se dice, y las primeras son
  // ya del día siguiente —suyo el color, y suyo el nombre de debajo—. Se
  // calcula antes que la nota, que es la que avisa cuando el texto no
  // acompaña al rótulo.
  const vis = cualVisperas(iso, hora, d, o.op);
  conTextosDeManana(o, vis);
  notaHoras(o, vis);
  // la conmemoración no cambia el oficio, que sigue siendo de la feria: ni
  // su título ni su color
  const conm = o.op.modo === 'conmemoracion';
  // Completas van con las vísperas de esa tarde: si fueron las primeras de
  // un domingo o de una solemnidad, el día que entra ya ha empezado, y suyos
  // son el color y el nombre de debajo —como suyos son los textos (ver
  // completasDelDomingo)—. El título sigue siendo «Completas».
  const v1 = hora === 'completas' ? cualVisperas(iso, 'visperas', d, o.op) : vis;
  const entra = v1 && v1.n === 1 ? v1 : null;
  ponColor(entra ? colorHoras(entra.iso, entra.m.t, null)
    : colorHoras(iso, conm ? d.tt : o.op.t, o.op));
  $('#titulo-dia').textContent = vis ? vis.rot
    : HORAS.find((x) => x[0] === hora)[1];
  const partes = [entra ? entra.t : (conm ? d.tt : o.op.t)];
  if (entra) {
    // «Domingo XXXI · Domingo» no dice nada: el grado sólo cuando añade
    if (entra.g !== 'Domingo') partes.push(entra.g);
  } else if (o.op.g && !conm) partes.push(bonito(o.op.g));
  // en la octava de Navidad la semana sólo cuenta en la Hora intermedia
  const salterio = d.p || (INTERMEDIAS.includes(hora) && d.pi);
  if (salterio) {
    partes.push('Salterio ' + ['', 'I', 'II', 'III', 'IV'][salterio]);
  }
  $('#subtitulo-dia').textContent = partes.join(' · ');
  // el tamaño de la letra, en la cabecera: es la que se queda arriba al
  // bajar, así que las dos aes están a mano a media hora y no sólo al
  // empezar, y no le quitan sitio al selector de la sección
  $('#cab-zoom').innerHTML = botonVoz() + controlZoom();
  vista.innerHTML = o.secciones.length
    ? o.secciones.map((x) => pintaSeccionHora(x)).join('')
    : '<p class="aviso">No tengo los textos de esta hora para este día.</p>';
  cabeceraFija(true);
  pintaCarril(o);
  // después del carril: es él quien estrecha la caja, y el rótulo se mide
  // contra el ancho que de verdad le queda
  aprietaCabeceras();
  // el mismo oficio en otra forma —del santo, de la feria— se sigue donde
  // se iba; otra hora, donde se dejó aquélla
  colocaPosicion(() => vuelveADonde(E.donde) || vuelveAlSitioHora(iso, hora));
  // y la voz, si venía diciendo: contra la página nueva
  vozTrasPintar();
}

/* ---------------------------------------------- el tamaño, a la mano
 * Que la letra se ve chica se nota rezando, no en Ajustes: dos aes en la
 * cabecera, discretas y al final del renglón donde se lee lo que se celebra.
 * Van ahí y no sobre el primer rótulo porque la cabecera es la que se queda
 * arriba al bajar: así están a mano a media hora y no sólo al empezar, y no
 * le quitan sitio al selector de la sección. Es el mismo ajuste de siempre,
 * así que queda puesto para todo. */
function controlZoom() {
  // sin el tanto por ciento: comparte renglón con el título de la hora, y
  // no cabe un número más. Lo que se cambia se ve solo.
  return '<div class="zoom" role="group" aria-label="Tamaño de la letra">'
    + '<button type="button" data-zoom="-5" aria-label="Letra más pequeña">'
    + 'A</button>'
    + '<button type="button" data-zoom="5" aria-label="Letra más grande">'
    + 'A</button></div>';
}

/* ------------------------------------------- el renglón, donde estaba
 * Cambiar el cuerpo de la letra cambia el alto de todo lo que va por encima
 * del renglón que se está leyendo, y entonces ese renglón se va de la
 * pantalla: con la letra más grande, hacia abajo; con la más chica, hacia
 * arriba. Y se va justo cuando más estorba, que es a media oración.
 *
 * Así que antes de tocar nada se toma nota de dónde está el primer bloque de
 * texto que asoma por debajo de la cabecera y de cuánto le falta para llegar
 * a ella; después se repone ahí. No es el alto de la página lo que se
 * conserva —ése cambia a propósito— sino el sitio de ese bloque, que es lo
 * que el ojo está mirando.
 */
const ANCLAS = '.estrofa-h, .ordo-p, .texto, .antifona, .cita, .cierre, '
  + '.sec-cab';

function anclaDeLectura() {
  const cab = $('#cabecera');
  const arriba = document.body.classList.contains('cab-fija')
    ? Math.max(0, cab.getBoundingClientRect().bottom) : 0;
  const els = vista.querySelectorAll(ANCLAS);
  for (const el of els) {
    const r = el.getBoundingClientRect();
    if (r.bottom > arriba + 4) return { el: el, y: r.top };
  }
  return null;
}

function reponeAncla(a) {
  if (!a || !a.el.isConnected) return;
  const d = a.el.getBoundingClientRect().top - a.y;
  if (Math.abs(d) < 1) return;
  window.scrollTo(0, Math.max(0, Math.round(window.scrollY + d)));
}

function alTocarZoom(ev) {
  const b = ev.target.closest('[data-zoom]');
  if (!b) return;
  const v = Math.min(200, Math.max(80, E.cfg.tam + Number(b.dataset.zoom)));
  if (v === E.cfg.tam) return;
  E.cfg.tam = v;
  guardaCfg();
  const plegado = _plegado;
  const ancla = anclaDeLectura();
  aplicaCfg();
  aprietaCabeceras();
  if (document.body.classList.contains('cab-fija')) {
    mideCabecera();
    // La letra cambia de cuerpo y la página de alto, y al acortarse le mueve
    // el desplazamiento a quien está leyendo. Eso no es un dedo subiendo: la
    // cabecera se queda como estaba —plegada, si lo estaba— y vuelve a
    // desplegarse cuando de verdad se suba. Sin esto, achicar la letra a
    // media hora abría la cabecera entera y tapaba el renglón.
    ponPliegue(plegado);
  }
  // y el renglón que se estaba leyendo vuelve a donde estaba: medir la
  // cabecera le ha cambiado el relleno al <body>, así que esto va al final
  reponeAncla(ancla);
  _ultimoY = Math.max(0, window.scrollY);
  _saltoHasta = Date.now() + 400;
}

/* ------------------------------------------------- el carril de la hora
 * Un breviario lleva cintas, y quien reza las usa: para volver a la
 * salmodia, para adelantar a la lectura. Aquí son una tira de rayas al
 * borde de la caja, una por sección; la de donde se va leyendo es más
 * larga y del color del día, y tocar cualquiera lleva a la suya. */
const NOMBRE_SEC = {
  resena: 'Reseña', invocacion: 'Invocación', invitatorio: 'Invitatorio',
  examen: 'Examen de conciencia', himno: 'Himno', himno2: 'Te Deum',
  salmodia: 'Salmodia', salmodia2: 'Salmodia', lectura1: 'Primera lectura',
  responsorio: 'Responsorio', lectura2: 'Segunda lectura',
  responsorio2: 'Responsorio', lectura12: 'Lectura',
  lectura_breve: 'Lectura breve', responsorio_breve: 'Responsorio breve',
  cantico_evangelico: 'Cántico evangélico', preces: 'Preces',
  oracion: 'Oración', oracion2: 'Oración', oracion3: 'Oración',
  conclusion: 'Conclusión', bendicion: 'Bendición',
  antifona_final: 'Antífona final', conm: 'Conmemoración',
  conm_lectura: 'Lectura del santo', conm_resp: 'Responsorio del santo'
};

/** El carril sirve a las dos cosas largas que tiene la app: la hora y, desde
 *  que la misa se enseña entera, el formulario. */
function conCarril() {
  return E.vista === 'horas' || (E.vista === 'hoy' && !!E.misaVista);
}

function nombreSeccion(s) {
  // la misa trae su nombre puesto; la hora lo saca de su rótulo
  if (s.nombre || s.rot) return s.nombre || s.rot;
  // y el comienzo, de la forma que se haya elegido
  if (s.formas) {
    return s.modo === 'invitatorio' ? 'Invitatorio' : 'Invocación inicial';
  }
  if (NOMBRE_SEC[s.cl]) return NOMBRE_SEC[s.cl];
  const r = (s.alts[s.i].c.r || '').split(':')[0].trim();
  return r ? r.charAt(0) + r.slice(1).toLowerCase() : 'Sección';
}

function pintaCarril(o) {
  // con tres secciones la hora cabe de un vistazo y la cinta sobra
  if (E.cfg.carril === 'no' || !o || o.secciones.length < 4) {
    limpiaCarril();
    return;
  }
  const c = $('#carril');
  c.innerHTML = o.secciones.map((s) => {
    const n = esc(nombreSeccion(s));
    return '<button type="button" data-nombre="' + n + '" aria-label="Ir a '
      + n + '"></button>';
  }).join('');
  c.hidden = false;
  document.body.classList.add('con-carril');
  actualizaCarril();
}

function limpiaCarril() {
  const c = $('#carril');
  if (!c.hidden) { c.hidden = true; c.innerHTML = ''; }
  document.body.classList.remove('con-carril');
}

/** La raya de la sección que se está leyendo: la última que ha pasado por
 *  debajo de la cabecera; y al final del todo, la última de la hora. */
function actualizaCarril() {
  const c = $('#carril');
  if (c.hidden) return;
  const corte = $('#cabecera').getBoundingClientRect().bottom + 24;
  const secs = document.querySelectorAll('#vista .hora-sec');
  let n = 0;
  secs.forEach((s, i) => { if (s.getBoundingClientRect().top <= corte) n = i; });
  if (window.scrollY + window.innerHeight
      >= document.documentElement.scrollHeight - 4) n = secs.length - 1;
  c.querySelectorAll('button').forEach((b, i) => {
    if (i === n) b.setAttribute('aria-current', 'true');
    else b.removeAttribute('aria-current');
  });
}

/* Mientras dura el salto no se toca la cabecera: subir a una sección
 * anterior la haría crecer, y la sección quedaría debajo de ella. */
let _saltoHasta = 0;

function vaASeccion(i, animado) {
  const sec = document.querySelectorAll('#vista .hora-sec')[i];
  if (!sec) return;
  // se salta a un sitio lejano del texto: la cabecera se queda plegada,
  // que es como está al bajar, y el renglón cae justo debajo de ella
  ponPliegue(1);
  _saltoHasta = Date.now() + (animado ? 800 : 400);
  sec.scrollIntoView({ block: 'start', behavior: animado ? suave() : 'auto' });
  if (animado) {
    setTimeout(() => { _saltoHasta = 0; alDesplazarCabecera(); }, 820);
  }
}

/* Con el teclado el botón se activa y se va a su sección; el dedo y el ratón
 * pasan por los punteros, más abajo, que es donde se recoge el arrastre. */
function alTocarCarril(ev) {
  const b = ev.target.closest('button');
  if (!b || !conCarril() || ev.detail) return;
  vaASeccion(Array.prototype.indexOf.call($('#carril').children, b), true);
}

/* ------------------------------------------------- el carril, arrastrando
 * Las cintas de un breviario se buscan con el pulgar sin levantarlo: se
 * recorre el canto hasta dar con la que se quería. Aquí igual: el dedo baja
 * por la tira y la hora va pasando por debajo, con el nombre de la sección
 * en que va a la vista. Tocar una raya sigue llevando a la suya, con su
 * movimiento; arrastrando no, que entonces el movimiento va detrás del dedo
 * y lo que se busca no se ve nunca. */
let _arrastra = null;

/** La raya que le toca a una altura de la pantalla: la más cercana, para
 *  que el dedo no tenga que acertar y los extremos respondan. */
function rayaDelCarril(y) {
  let n = -1, cerca = Infinity;
  Array.from($('#carril').children).forEach((b, i) => {
    const r = b.getBoundingClientRect();
    const d = Math.abs((r.top + r.bottom) / 2 - y);
    if (d < cerca) { cerca = d; n = i; }
  });
  return n;
}

function marcaRaya(n) {
  $('#carril').querySelectorAll('button').forEach((b, i) =>
    b.classList.toggle('en', i === n));
}

function alEmpezarCarril(ev) {
  const c = $('#carril');
  if (c.hidden || !conCarril() || ev.button > 0) return;
  _arrastra = { n: rayaDelCarril(ev.clientY), movido: false,
    id: ev.pointerId };
  c.classList.add('arrastrando');
  marcaRaya(_arrastra.n);
  try { c.setPointerCapture(ev.pointerId); } catch (e) { /* da igual */ }
}

function alMoverCarril(ev) {
  if (!_arrastra) return;
  ev.preventDefault();
  const n = rayaDelCarril(ev.clientY);
  if (n < 0 || n === _arrastra.n) return;
  _arrastra.n = n;
  _arrastra.movido = true;
  marcaRaya(n);
  vaASeccion(n, false);
}

function alSoltarCarril() {
  const d = _arrastra;
  if (!d) return;
  _arrastra = null;
  const c = $('#carril');
  c.classList.remove('arrastrando');
  marcaRaya(-1);
  try { c.releasePointerCapture(d.id); } catch (e) { /* da igual */ }
  if (d.movido) {
    _saltoHasta = 0;
    alDesplazarCabecera();
    actualizaCarril();
  } else if (d.n >= 0) {
    vaASeccion(d.n, true);
  }
}

/* --------------------------------------------------- deslizar de hora
 * El dedo pasa de una hora a la siguiente y se para en los extremos: del
 * Oficio de lectura no se sale hacia atrás ni de Completas hacia delante.
 * Cambiar de día es cosa de las flechas de la fecha, que es donde se ve lo
 * que se hace. El gesto no se recoge donde ya hay algo que se desliza a
 * dedo —las tiras de la cabecera, los selectores, el carril—. */
let _dedo = null;

/* El dedo se apunta siempre, no sólo cuando los gestos están puestos: de un
 * mismo apunte salen dos cosas distintas —el arrastre que cambia de hora y
 * el toque que esconde la cabecera y la barra—, y cada una pone sus
 * condiciones al soltar. Lo que no se apunta es lo que se toca para algo:
 * un botón, un enlace, una tira de la cabecera. */
function alEmpezarGesto(ev) {
  _dedo = null;
  if (ev.touches.length !== 1) return;
  if (ev.target.closest('.chips, .alterna, .carril, #cabecera, #barra, '
    + '#voz, input, select, a, button, summary, label')) return;
  const t = ev.touches[0];
  _dedo = { x: t.clientX, y: t.clientY, t: Date.now(),
    sy: Math.max(0, window.scrollY) };
}

function alAcabarGesto(ev) {
  const d = _dedo;
  _dedo = null;
  if (!d) return;
  const t = ev.changedTouches[0];
  const dx = t.clientX - d.x;
  const dy = t.clientY - d.y;
  const sel = window.getSelection();
  // Un toque: el dedo no se ha movido, la página tampoco —no era un
  // arrastre corto que la deslizó—, no se ha quedado quieto encima (eso es
  // alguien eligiendo texto) y no hay nada elegido. Esconde la cabecera y
  // la barra, de lado o de pie, en la hora y en la misa.
  if (Math.abs(dx) < 12 && Math.abs(dy) < 12 && Date.now() - d.t < 350
      && Math.abs(Math.max(0, window.scrollY) - d.sy) < 4
      && !(sel && sel.toString())) {
    alternaPantallaLimpia();
    return;
  }
  if (E.cfg.gestos === 'no' || E.vista !== 'horas' || !E.oficio) return;
  // ancho de sobra, más ancho que alto, y de una vez: un arrastre lento
  // es alguien buscando dónde poner el dedo, no un gesto
  if (Math.abs(dx) < 65 || Math.abs(dx) < Math.abs(dy) * 1.8) return;
  if (Date.now() - d.t > 700) return;
  otraHora(dx < 0 ? 1 : -1);
}

function otraHora(n) {
  const i = HORAS.findIndex((x) => x[0] === E.hora) + n;
  if (i < 0 || i >= HORAS.length) return;
  // los marcos vuelven al cambiar de hora: la hora que entra se presenta en
  // la cabecera, y es ahí donde se ve a cuál se ha pasado. Se quita la clase
  // y nada más —sin reponer el renglón—, que la hora nueva se pinta de
  // arriba y coloca ella su sitio.
  document.body.classList.remove('pantalla-limpia');
  E.entraDesde = n > 0 ? 'izq' : 'der';
  location.hash = '#/h/' + (E.fecha || hoyISO()) + '/' + HORAS[i][0]
    + (E.horasCel ? '/' + encodeURIComponent(E.horasCel) : '');
}

/* --------------------------------------------------- lo ya rezado hoy
 * Un punto discreto en las horas que ya se han rezado hoy. No hay que
 * decírselo a la app: cuenta como rezada aquella cuyo final se ha llegado
 * a leer. Se guarda sólo el día de hoy, y cambiar de día lo olvida. */
function cargaRezadas() {
  E.rezadas = { d: hoyISO(), h: {} };
  try {
    const r = JSON.parse(localStorage.getItem('rezadas') || '{}');
    if (r && r.d === hoyISO() && r.h) E.rezadas = r;
  } catch (_) { /* sin almacenamiento: se marcan sólo en esta sesión */ }
}

function marcaRezada(hora) {
  if (E.cfg.rezadas === 'no' || !hora || E.fecha !== hoyISO()) return;
  if (E.rezadas.d !== hoyISO()) E.rezadas = { d: hoyISO(), h: {} };
  if (E.rezadas.h[hora]) return;
  E.rezadas.h[hora] = 1;
  try {
    localStorage.setItem('rezadas', JSON.stringify(E.rezadas));
  } catch (_) {}
  pintaChipsHoras(E.fecha, E.hora);
}

/* El carril y la marca de lo rezado miran dónde va la página, y mirarlo
 * cuesta un reflujo: se hace una vez por cuadro y no una por cada aviso de
 * desplazamiento, que en un dedo largo son decenas. */
let _enDesplazamiento = false;
function alDesplazarHoras() {
  manoEnLaVoz();
  if (!conCarril() || _enDesplazamiento) return;
  _enDesplazamiento = true;
  requestAnimationFrame(() => {
    _enDesplazamiento = false;
    actualizaCarril();
    miraSiSeAcabo();
  });
}

/** Al llegar al final de la hora, queda rezada. */
function miraSiSeAcabo() {
  if (E.vista !== 'horas' || E.cfg.rezadas === 'no') return;
  if (window.scrollY + window.innerHeight
      >= document.documentElement.scrollHeight - 120) marcaRezada(E.hora);
}

/** A qué hora del día corresponde la hora del reloj. */
function horaSugerida() {
  const h = new Date().getHours();
  if (h < 6) return 'oficio';
  if (h < 9) return 'laudes';
  if (h < 12) return 'tercia';
  if (h < 15) return 'sexta';
  if (h < 17) return 'nona';
  if (h < 21) return 'visperas';
  return 'completas';
}

/* ======================================================= rezar en alta voz
 *
 * Se reza de viaje: al volante, andando, con el teléfono en el bolsillo y
 * la pantalla apagada. Eso manda sobre todo lo demás en esta parte, y lo
 * que manda no es la voz —ésa la pone el sistema— sino que no se calle.
 *
 *  · La pantalla se apaga al medio minuto, y con ella el navegador le quita
 *    la cuerda a los temporizadores de una página escondida: la hora se
 *    cortaría en el primer salmo. Lo que la mantiene despierta es que esté
 *    sonando algo, así que suena: un audio en bucle de un solo bit de
 *    amplitud, que ningún oído alcanza y que al navegador le basta para
 *    tratar la página como lo que es, un reproductor.
 *  · Al volante no se toca la pantalla. Los mandos van al volante y a los
 *    auriculares por el MediaSession: siguiente pasa de sección, anterior
 *    vuelve a la suya, y el del medio para y sigue.
 *  · Dentro de una sección no hay ni un temporizador: los trozos se meten
 *    todos de golpe en el motor y es él quien los va diciendo, sin que la
 *    página tenga que despertarse a empujarlos. Sólo al pasar de sección
 *    hay que contar un silencio, y son siete u ocho en toda la hora.
 *  · Y lo que no se dice en voz alta no se dice: la rúbrica se calla, que
 *    es una indicación y no una oración. Las siglas de los versículos
 *    («V.», «R.»), los rótulos de las antífonas y los títulos de los
 *    salmos van marcados como rúbrica en la fuente —se midió: 20 242 veces
 *    la sigla, ni una suelta—, así que callar la rúbrica los calla todos.
 *
 * Lo que se dice no se saca de los datos sino de la página ya pintada, y
 * es a propósito: así se dice exactamente lo que se está viendo —la opción
 * elegida en cada sección, la forma del comienzo, la reseña sólo si está
 * abierta— y cada trozo sabe qué renglón tiene que ir resaltando.
 */

const V = {
  guion: null,          // los trozos que hay que decir, en orden
  i: 0,                 // el trozo que suena
  estado: 'parada',     // parada | diciendo | pausada
  que: null,            // de qué página es el guión armado (ver loQueSeLee)
  silencio: null,       // el audio mudo que mantiene viva la página
  audio: null,          // el <audio> de Piper
  url: null,            // su blob, para soltarlo al acabar
  pasa: null,           // el temporizador del silencio entre secciones
  hasta: 0,             // hasta qué trozo va metido en el motor
  saltando: false,      // pasando sola a la hora siguiente: no se para
  manos: 0,             // hasta cuándo manda la mano que ha desplazado
  aviso: '',            // lo que la barra tiene que decir, si algo
  motor: 'sistema',     // el que se está usando de verdad, no el elegido
  fallos: 0,            // seguidos, de Piper
  gen: 0,               // de qué tanda es lo que suena (ver callaElMotor)
  eligiendo: null,      // las voces que se ofrecen antes de empezar, si se está eligiendo
  voces: null, vocesPedidas: false,
  oyendoMandos: false,  // en el APK, si ya se escucha al servicio de la voz
  mandosDichos: ''      // lo último que se le ha dicho, para no repetírselo
};

/* Los trozos no pasan de esta medida, y la medida la pone un defecto
 * conocido: hay versiones de Chrome que cortan por su cuenta una locución
 * que pase de unos quince segundos. En castellano eso son unos doscientos
 * caracteres, así que doscientos veinte y nunca más. Partir de más no
 * cuesta nada —van todos encolados de una vez, no hay un temporizador por
 * trozo—, y de menos costaría quedarse a media estrofa sin saber por qué. */
const LARGO_TROZO = 220;

const PAUSA = { corta: 0.55, normal: 1, larga: 1.7 };

const ICONO_VOZ = {
  voz: svg('<path d="M4 9.3h3L11.5 5.6v12.8L7 14.7H4z"/>'
    + '<path d="M15.2 9.2a3.9 3.9 0 0 1 0 5.6"/>'
    + '<path d="M17.9 6.6a7.6 7.6 0 0 1 0 10.8"/>'),
  dale: svg('<path d="M8.5 5.6 18 12l-9.5 6.4z"/>'),
  pausa: svg('<path d="M9.5 6v12M14.5 6v12"/>'),
  atras: svg('<path d="M6.5 6v12M16.5 6.6 8.8 12l7.7 5.4z"/>'),
  luego: svg('<path d="M17.5 6v12M7.5 6.6 15.2 12l-7.7 5.4z"/>')
};

/* ------------------------------------------------- qué se dice y qué no
 * El texto que llega a la voz es el de la página menos lo que allí no se
 * lee en alta voz: la rúbrica, la cruz del flexo —que es una marca, no una
 * palabra—, el rotulito de la edición española y la cita, que en la misa va
 * dentro de la fórmula que sí se dice: de «Lectura del libro de los Hechos
 * de los Apóstoles · Hch 2, 1-11» se dice lo primero y no lo segundo. */
function textoDicho(el) {
  let t = '';
  el.childNodes.forEach((n) => {
    if (n.nodeType === 3) { t += n.nodeValue; return; }
    if (n.nodeType !== 1) return;
    // el número del versículo es una marca del libro, no una palabra: sin
    // esto, la lectura de la misa empieza diciendo «once en aquel tiempo»
    if (n.tagName === 'SUP') return;
    if (n.classList.contains('rub') || n.classList.contains('cruz')
      || n.classList.contains('ed-pdf')
      || n.classList.contains('cita')) return;
    t += textoDicho(n);
  });
  return t;
}

/* Y lo que queda se allana. Nada de esto es cosmética: cada regla tapa una
 * manera que tiene el motor de decir en alto algo que en la página no se
 * lee. Las comillas angulares las nombra; los corchetes son del editor y no
 * del salmo; la raya con que los tomos abren la respuesta de las preces
 * saldría «guión»; y la «N.» del hueco del nombre —«Protege al papa N.»—
 * saldría «ene», que es la única que no se puede dejar pasar: ahí no hay
 * una palabra, hay un sitio donde se dice un nombre. Se quita, y la frase
 * cierra entera. */
function diLlano(t) {
  return t
    .replace(/[«»“”„]/g, '')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/^\s*[—–-]\s*/, '')
    .replace(/(^|[^\p{L}])N\.(?=$|[^\p{L}])/gu, '$1')
    .replace(/\s*\*\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Los cortes de un texto en trozos que no pasen de la medida, siempre en
 *  final de frase mientras haya uno donde cortar. Devuelve pares [de, a). */
function cortaPorFrases(t, max) {
  const cortes = [];
  let a = 0;
  while (a < t.length) {
    if (t.length - a <= max) { cortes.push([a, t.length]); break; }
    let b = -1;
    const rx = /[.;:?!][»”')\]]*(?:\s|$)/g;
    rx.lastIndex = a;
    let m;
    while ((m = rx.exec(t))) {
      const fin = m.index + m[0].length;
      if (fin - a > max) break;
      b = fin;
    }
    if (b <= a) {                     // una frase más larga que la medida
      b = t.lastIndexOf(' ', a + max);
      if (b <= a) b = a + max;
    }
    cortes.push([a, b]);
    a = b;
    while (a < t.length && /\s/.test(t[a])) a++;
  }
  return cortes;
}

/* Una estrofa —o un párrafo de prosa— se junta en un texto seguido y se
 * parte después por frases. Juntarla primero es lo que hace que la voz no
 * se pare donde se paró la columna del libro: el renglón de la prosa acaba
 * donde se acabó el papel, y decirlo renglón a renglón suena a telegrama.
 * En verso, en cambio, el renglón es la unidad de sentido y se conserva:
 * van separados por un salto, que el motor respeta como una coma larga.
 *
 * La tabla de renglones viaja con todos los trozos de la estrofa: de ella
 * sale, en cada aviso de palabra del motor, cuál es el renglón que se está
 * diciendo. */
function trozosDeEstrofa(j, cl, lineas, prosa, pausa) {
  const sep = prosa ? ' ' : '\n';
  let texto = '';
  const tabla = [];
  for (const l of lineas) {
    tabla.push({ off: texto ? texto.length + sep.length : 0, nodo: l.nodo });
    texto += (texto ? sep : '') + l.t;
  }
  const cortes = cortaPorFrases(texto, LARGO_TROZO);
  return cortes.map(([a, b], k) => ({
    sec: j, cl: cl, texto: texto.slice(a, b), base: a, tabla: tabla,
    pausa: k === cortes.length - 1 ? pausa : 0
  }));
}

/** El renglón que le toca a una posición del trozo: el último que empieza
 *  antes de ella. */
function renglonEn(tz, idx) {
  const abs = tz.base + (idx || 0);
  let n = null;
  for (const r of tz.tabla) {
    if (r.off > abs) break;
    n = r.nodo;
  }
  return n || (tz.tabla[0] && tz.tabla[0].nodo) || null;
}

/** Los renglones de un párrafo: los `span.ln` si los trae —el verso y la
 *  prosa de la hora—, y si no, el párrafo entero, que es como va la reseña. */
function renglonesDe(p) {
  const lineas = [];
  const lns = p.querySelectorAll('span.ln');
  if (lns.length) {
    lns.forEach((ln) => {
      const t = diLlano(textoDicho(ln));
      if (t) lineas.push({ nodo: ln, t: t });
    });
    return lineas;
  }
  const t = diLlano(textoDicho(p));
  if (t) lineas.push({ nodo: p, t: t });
  return lineas;
}

/* ------------------------------------------ qué página se está leyendo
 * La voz empezó en las horas, y la misa y el devocionario se leen igual:
 * una página de cajas con renglones. Lo poco que cambia de una a otra va
 * aquí —quién es, de dónde salen los nombres de sus secciones, cómo se
 * llama lo que se lee y qué pasa al acabar—, y el resto del reproductor no
 * vuelve a preguntar en qué libro está.
 *
 * `k` dice quién es, y con eso se sabe, después de pintar, si lo que hay
 * delante sigue siendo aquello de lo que se armó el guión: pasar a otra
 * hora, a otro formulario o a otra oración para la voz; elegir otra opción
 * dentro de la misma página, no. */
function loQueSeLee() {
  if (E.vista === 'horas' && E.oficio) {
    return { v: 'horas', k: 'h|' + E.fecha + '|' + E.hora + '|'
      + E.oficio.op.id, secs: E.oficio.secciones, rot: 'Oficio',
      nada: 'No hay nada que decir en esta hora.' };
  }
  if (E.vista === 'hoy') {
    // el formulario entero trae sus secciones armadas; mientras el Misal no
    // está, la misa son sus lecturas, y cada lectura es una caja que no
    // tiene sección detrás: su nombre se lee de la página
    return { v: 'misa', k: 'm|' + (E.claveMisa || '')
      + (E.misaVista ? '|formulario' : '|lecturas'),
      secs: E.misaVista ? E.misaVista.secciones : [], rot: 'Misa',
      nada: 'No hay nada que decir en este formulario.' };
  }
  if (E.vista === 'devocionario' && E.devoPieza) {
    return { v: 'devo', k: 'd|' + E.devoPieza.id,
      secs: [{ cl: 'oracion', nombre: devoTit(E.devoPieza,
        E.devoVer ? E.devoVer.l : null) }], rot: 'Oración',
      nada: 'No hay nada que decir en esta oración.' };
  }
  return null;
}

/** Las cajas que se dicen: la hora, el formulario y la oración las pintan de
 *  la misma hechura, y las lecturas solas de la misa van cada una en la
 *  suya. Hijas de la vista y no descendientes: la misa entera mete las
 *  lecturas dentro de sus secciones, y no se han de contar dos veces. */
const SEC_VOZ = '#vista > .hora-sec, #vista > .lect';

/** Los párrafos que se dicen de una caja: las estrofas de la hora, si las
 *  trae, y si no todos, menos los que en la página no se rezan:
 *
 *  · el latín que tiene su castellano enfrente. La columna latina del
 *    bilingüe no se dice —la voz es española y lo mismo está al lado en
 *    castellano—, pero el latín solo sí: en una versión latina a secas, y en
 *    la oración del devocionario que no está traducida, es lo único que hay;
 *  · la rúbrica, que en la misa es un párrafo entero y no una tirada;
 *  · lo que dice de dónde sale la pieza —«del día», el epigrafe del
 *    prefacio— y los avisos de la app, que son de la app y no del libro;
 *  · y lo que está plegado dentro de la caja. */
function parrafosDichos(caja) {
  const est = caja.querySelectorAll('p.estrofa-h');
  const ps = est.length ? est : caja.querySelectorAll('p');
  const CALLA = ['ordo-rub', 'testigo', 'epigrafe', 'omision', 'aviso'];
  return Array.prototype.filter.call(ps, (p) => !p.closest('.bi-la')
    && !p.closest('.cuerpo[hidden]')
    && !CALLA.some((c) => p.classList.contains(c)));
}

/** Cómo se llama una caja: su sección armada lo sabe, y donde no hay
 *  sección —las lecturas solas— se lee el rótulo que lleve puesto. */
function nombreDeCaja(s, caja) {
  if (s) return nombreSeccion(s);
  const r = caja.querySelector('.rubrica, .sec-cab .vs, h3');
  const t = (r ? r.textContent : '').trim();
  return t ? t.charAt(0) + t.slice(1).toLowerCase() : '';
}

/** El guión de la página que está en la pantalla. */
function guionDeLaPagina() {
  const guion = [];
  const q = loQueSeLee();
  const secs = document.querySelectorAll(SEC_VOZ);
  const pausa = PAUSA[E.cfg.vozPausa] || 1;
  secs.forEach((caja, j) => {
    // Lo plegado no se ve, y lo que no se ve no se dice. Su propio cuerpo y
    // no cualquiera de dentro: en la misa cada sección lleva plegadas las
    // rúbricas del Ordo que la rodean, y por una rúbrica escondida no se ha
    // de callar la colecta que está debajo, a la vista.
    const propio = caja.querySelector(':scope > .cuerpo');
    if (propio && propio.hidden) return;
    const s = q && q.secs[j];
    const prosa = caja.classList.contains('prosa');
    const suyos = [];
    parrafosDichos(caja).forEach((p) => {
      const lineas = renglonesDe(p);
      if (!lineas.length) return;
      for (const tz of trozosDeEstrofa(j, s ? s.cl : '', lineas, prosa,
        Math.round(320 * pausa))) suyos.push(tz);
    });
    if (!suyos.length) return;      // una caja sin nada que decir se salta
    // el rótulo, delante: con la pantalla apagada es lo único que dice por
    // dónde va la hora
    if (E.cfg.vozRotulos !== 'no') {
      const n = nombreDeCaja(s, caja);
      if (n) {
        guion.push({ sec: j, cl: '@rotulo', texto: n + '.', base: 0,
          tabla: [{ off: 0, nodo: caja.querySelector('.sec-cab') || caja }],
          pausa: Math.round(420 * pausa) });
      }
    }
    for (const tz of suyos) guion.push(tz);
    // el silencio de verdad va al cambiar de sección, no entre estrofas
    guion[guion.length - 1].pausa = Math.round(1100 * pausa);
  });
  if (guion.length) guion[guion.length - 1].pausa = 0;
  return guion;
}

/* ------------------------------------------------------ la voz del sistema
 * Las voces no están puestas en cuanto se pregunta: el navegador las carga
 * cuando le parece y avisa. Se piden al entrar en la hora, para que Ajustes
 * tenga la lista hecha. */
function pideVoces() {
  if (!('speechSynthesis' in window)) return [];
  const v = speechSynthesis.getVoices();
  if (v.length) V.voces = v;
  if (!V.voces && !V.vocesPedidas) {
    V.vocesPedidas = true;
    speechSynthesis.addEventListener('voiceschanged', () => {
      V.voces = speechSynthesis.getVoices();
      if (E.vista === 'ajustes') { recuerdaAjustes(); verAjustes(); }
    });
  }
  return V.voces || [];
}

/** Las que sirven para el castellano, y si no hay ninguna, todas: en un
 *  teléfono recién puesto puede no haber voz española, y entonces vale más
 *  una italiana leyendo castellano que el silencio. */
function vocesDeLaVoz() {
  const v = pideVoces().slice();
  const es = v.filter((x) => /^es/i.test(x.lang));
  return es.length ? es : v;
}

function vozElegida() {
  const v = pideVoces();
  if (!v.length) return null;
  return v.find((x) => x.voiceURI === E.cfg.voz)
    || v.find((x) => /^es-ES/i.test(x.lang))
    || v.find((x) => /^es/i.test(x.lang))
    || null;
}

/* ---------------------------------------------- el audio que no se oye
 * Un WAV de medio segundo a 8 kHz con la onda más pequeña que cabe: un bit
 * de los dieciséis, treinta mil veces por debajo de lo que da un altavoz de
 * teléfono. No es silencio exacto a propósito —un silencio exacto hay
 * navegadores que lo descartan, y entonces no cuenta como estar
 * reproduciendo nada—, y no se oye en ningún caso. */
function wavMudo() {
  const hz = 8000, n = hz / 2;
  const b = new ArrayBuffer(44 + n * 2);
  const d = new DataView(b);
  const pon = (p, s) => {
    for (let i = 0; i < s.length; i++) d.setUint8(p + i, s.charCodeAt(i));
  };
  pon(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); pon(8, 'WAVEfmt ');
  d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
  d.setUint32(24, hz, true); d.setUint32(28, hz * 2, true);
  d.setUint16(32, 2, true); d.setUint16(34, 16, true);
  pon(36, 'data'); d.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) d.setInt16(44 + i * 2, i % 2 ? 1 : -1, true);
  return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
}

function arrancaSilencio() {
  // en el APK el audio mudo lo pone el servicio de la voz (VozServicio.java)
  if (conPlugin('Voz')) return;
  if (!V.silencio) {
    V.silencio = new Audio(wavMudo());
    V.silencio.loop = true;
  }
  // tiene que salir del toque que arranca la voz: un audio que empieza solo
  // no lo deja ningún navegador
  V.silencio.play().catch(() => { /* sin él se corta al apagar la pantalla */ });
}

/* ------------------------------------------------ los mandos de fuera
 * Lo que hace que esto sirva de verdad al volante: el botón del volante y
 * el de los auriculares. El navegador los entrega por aquí mientras haya
 * algo sonando —y lo hay, el audio mudo—, así que funcionan con la pantalla
 * apagada y sin tocar el teléfono. */
function ponMandos() {
  if (conPlugin('Voz')) { oyeLosMandosDelTelefono(); return; }
  const ms = navigator.mediaSession;
  if (!ms) return;
  const pon = (n, f) => {
    try { ms.setActionHandler(n, f); } catch (_) { /* ése no lo tiene */ }
  };
  pon('play', () => sigueVoz());
  pon('pause', () => pausaVoz());
  pon('stop', () => paraVoz());
  pon('nexttrack', () => otraSeccionVoz(1));
  pon('previoustrack', () => otraSeccionVoz(-1));
  pon('seekforward', () => vaATrozo(V.i + 1));
  pon('seekbackward', () => vaATrozo(V.i - 1));
}

function nombraEnLosMandos() {
  const tz = V.guion && V.guion[V.i];
  const s = tz && E.oficio && E.oficio.secciones[tz.sec];
  if (conPlugin('Voz')) { nombraEnElTelefono(s); return; }
  const ms = navigator.mediaSession;
  if (!ms) return;
  if (window.MediaMetadata) {
    try {
      ms.metadata = new MediaMetadata({
        title: s ? nombreSeccion(s) : ($('#titulo-dia').textContent || 'Oficio'),
        artist: $('#titulo-dia').textContent || '',
        album: $('#subtitulo-dia').textContent || '',
        artwork: [{ src: 'icono-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icono-512.png', sizes: '512x512', type: 'image/png' }]
      });
    } catch (_) { /* sin rótulo en la pantalla de bloqueo: se oye igual */ }
  }
  ms.playbackState = V.estado === 'diciendo' ? 'playing'
    : V.estado === 'pausada' ? 'paused' : 'none';
}

/* En el APK los mandos de fuera no llegan por navigator.mediaSession, que
 * el WebView no trae, sino por el servicio de la voz (VozServicio.java): la
 * notificación, la pantalla de bloqueo, el volante y los auriculares. Ese
 * servicio es también lo que mantiene la app en marcha con la pantalla
 * apagada, así que se pone con la voz y se quita al pararla. */
function oyeLosMandosDelTelefono() {
  if (V.oyendoMandos) return;
  V.oyendoMandos = true;
  NATIVO.oye('Voz', 'mando', (d) => {
    const a = d && d.accion;
    if (a === 'sigue') sigueVoz();
    else if (a === 'pausa') pausaVoz();
    else if (a === 'para') paraVoz();
    else if (a === 'siguiente') otraSeccionVoz(1);
    else if (a === 'anterior') otraSeccionVoz(-1);
    else if (a === 'adelante') vaATrozo(V.i + 1);
    else if (a === 'atras') vaATrozo(V.i - 1);
  });
}

/** Lo que dice el aviso del servicio. Se le dice sólo cuando cambia: a cada
 *  trozo se rehace el aviso, y el rótulo cambia de sección en sección. */
function nombraEnElTelefono(s) {
  const estado = V.estado === 'diciendo' ? 'sonando'
    : V.estado === 'pausada' ? 'pausada' : 'parada';
  const m = {
    titulo: s ? nombreSeccion(s) : ($('#titulo-dia').textContent || 'Oficio'),
    artista: $('#titulo-dia').textContent || '',
    estado: estado
  };
  const llave = JSON.stringify(m);
  if (llave === V.mandosDichos) return;
  V.mandosDichos = estado === 'parada' ? '' : llave;
  NATIVO.llama('Voz', 'mandos', m).catch(() => { V.mandosDichos = ''; });
}

/* ------------------------------------------------------- el reproductor */

let _vozDesplaza = 0;

/** Resalta el renglón que suena y lo trae a la vista, salvo que la mano
 *  acabe de desplazar: entonces manda la mano, y se le deja un rato. */
function resalta(nodo) {
  document.querySelectorAll('#vista .diciendo').forEach((x) =>
    x.classList.remove('diciendo'));
  if (!nodo || !nodo.classList || !nodo.isConnected) return;
  nodo.classList.add('diciendo');
  if (Date.now() < V.manos) return;
  _vozDesplaza = Date.now();
  try {
    nodo.scrollIntoView({ block: 'center', behavior: suave() });
  } catch (_) { nodo.scrollIntoView(); }
}

/* Volver a mirar el teléfono. Con la pantalla apagada hay sistemas que le
 * quitan la voz a una página escondida —Android lo hace según la versión y
 * según el motor de voz que esté puesto—, y entonces la hora se queda a
 * medias sin avisar. Al volver a primer plano se mira si el motor sigue
 * hablando, y si se ha callado se le vuelve a dar lo que le quedaba desde
 * el trozo donde iba. Peor que no cortarse es cortarse y no seguir. */
function miraSiLaHanCallado() {
  if (document.hidden || V.estado !== 'diciendo' || !V.guion) return;
  if (!hablaElSistema()) {
    // con audio no hace falta: el navegador lo reanuda él, y si no, el
    // propio elemento avisa de que acabó
    if (V.audio && V.audio.paused && V.audio.currentTime < V.audio.duration) {
      V.audio.play().catch(() => {});
    }
    return;
  }
  if (speechSynthesis.speaking || speechSynthesis.pending) return;
  // callada del todo y nadie lo ha pedido: se repone donde iba
  arrancaSilencio();
  vaATrozo(V.i);
}

/** La mano que desplaza a media hora dicha para el seguimiento unos
 *  segundos: alguien está mirando otra cosa, y no hay que pelearle la
 *  página. Lo que la voz desplaza sola no cuenta. */
function manoEnLaVoz() {
  if (V.estado === 'parada') return;
  if (Date.now() - _vozDesplaza > 700) V.manos = Date.now() + 9000;
}

function hablaElSistema() {
  return V.motor !== 'piper';
}

/* Dentro de una sección los trozos se meten todos de golpe: el motor los
 * dice uno detrás de otro sin que la página tenga que despertarse a
 * empujarlos, y eso es lo que aguanta con la pantalla apagada. La cola se
 * para en el final de la sección, que es donde hay que contar el silencio.
 * El precio es que entre estrofas manda el punto del texto y no el ajuste
 * de la pausa, que gobierna los cambios de sección. */
function encolaHastaElFinDeLaSeccion() {
  const gui = V.guion;
  // En el APK el motor de Android sabe callar dentro de su cola (nativo.js):
  // se le da la hora entera, con el silencio de cada sección dentro, y no
  // hace falta que la página despierte entre una sección y otra
  const entera = hayVozDelSistema()
    && typeof speechSynthesis.silencio === 'function';
  while (V.hasta < gui.length
    && (entera || !(V.hasta > V.i && gui[V.hasta - 1].pausa > 600))) {
    if (entera && V.hasta > V.i && gui[V.hasta - 1].pausa > 600) {
      speechSynthesis.silencio(gui[V.hasta - 1].pausa);
    }
    encolaEnElSistema(V.hasta++);
  }
}

function encolaEnElSistema(k) {
  const tz = V.guion[k];
  const g = V.gen;
  const u = new SpeechSynthesisUtterance(tz.texto);
  const voz = vozElegida();
  if (voz) { u.voice = voz; u.lang = voz.lang; } else u.lang = 'es-ES';
  u.rate = Math.max(0.5, Math.min(2, (E.cfg.vozVel || 100) / 100));
  u.onstart = () => { if (g === V.gen) suena(k, 0); };
  u.onboundary = (ev) => {
    if (g === V.gen && V.i === k) resalta(renglonEn(tz, ev.charIndex));
  };
  u.onend = () => { if (g === V.gen) acabo(k); };
  u.onerror = (ev) => {
    // «interrupted» y «canceled» son lo que pasa al callarla a propósito
    if (g !== V.gen || ev.error === 'interrupted'
      || ev.error === 'canceled') return;
    acabo(k);
  };
  speechSynthesis.speak(u);
}

function suena(k, idx) {
  V.i = k;
  V.estado = 'diciendo';
  resalta(renglonEn(V.guion[k], idx));
  nombraEnLosMandos();
  pintaBarraVoz();
}

/** Acabado un trozo: o le sigue el siguiente, o se cuenta el silencio de la
 *  sección, o se acabó la hora. */
function acabo(k) {
  if (V.estado !== 'diciendo' || k !== V.i || !V.guion) return;
  const tz = V.guion[k];
  if (k + 1 >= V.guion.length) { seAcabo(); return; }
  // el motor del sistema trae por delante toda la sección: si queda cola,
  // sigue él solo y aquí no hay nada que hacer
  if (hablaElSistema() && k + 1 < V.hasta) { V.i = k + 1; return; }
  esperaY(tz.pausa, () => {
    V.i = k + 1;
    V.hasta = V.i;
    if (hablaElSistema()) encolaHastaElFinDeLaSeccion();
    else diceConPiper(V.i);
  });
}

function esperaY(ms, f) {
  clearTimeout(V.pasa);
  V.pasa = setTimeout(f, Math.max(60, ms || 60));
}

function seAcabo() {
  resalta(null);
  // encadenar es cosa de las horas: una misa no sigue en otra, y de una
  // oración del devocionario no se pasa a la de al lado sin pedirlo
  const q = loQueSeLee();
  if (!q || q.v !== 'horas') { paraVoz(); return; }
  marcaRezada(E.hora);
  // de viaje se encadena: acabada una hora empieza la siguiente sin tocar
  // nada. De Completas no se pasa, que ahí se acaba el día.
  const i = HORAS.findIndex((x) => x[0] === E.hora);
  if (E.cfg.vozSigue === 'si' && i >= 0 && i < HORAS.length - 1) {
    V.saltando = true;
    V.estado = 'parada';
    pintaBarraVoz();
    otraHora(1);
    return;
  }
  paraVoz();
}

/* --------------------------------------------------------- los mandos */

/** El trozo por donde va la vista: quien ha leído hasta media hora y se
 *  pone en marcha quiere seguir desde ahí, no empezar de nuevo. */
function trozoALaVista() {
  if (!V.guion || !V.guion.length) return 0;
  const corte = $('#cabecera').getBoundingClientRect().bottom + 24;
  const secs = document.querySelectorAll(SEC_VOZ);
  let n = 0;
  secs.forEach((s, i) => {
    if (s.getBoundingClientRect().top <= corte) n = i;
  });
  const k = V.guion.findIndex((tz) => tz.sec >= n);
  return k < 0 ? 0 : k;
}

/** Si hay voz del sistema: en Chrome casi siempre; en el APK, la del motor
 *  de Android que pone nativo.js, y que un APK viejo no trae. Sin ella
 *  todavía se puede rezar con Piper. */
function hayVozDelSistema() {
  return 'speechSynthesis' in window;
}

function arrancaVoz(desde) {
  if (!hayVozDelSistema() && !enElApk()) {
    V.aviso = 'Este navegador no sabe leer en alta voz.';
    pintaBarraVoz();
    return;
  }
  const q = loQueSeLee();
  V.guion = guionDeLaPagina();
  V.que = q ? q.k : null;
  V.motor = E.cfg.vozMotor === 'piper' ? 'piper' : 'sistema';
  V.fallos = 0;
  V.aviso = '';
  // sabido ya que la de Piper no está bajada, se dice antes de empezar y no
  // después de tres trozos callados
  if (V.motor === 'piper' && PIPER.hay[vozPiper().voz] === false) {
    V.motor = 'sistema';
    V.aviso = 'La voz de Piper no está bajada: se baja en Ajustes. '
      + (hayVozDelSistema() ? 'Sigue la del teléfono.' : '');
  }
  if (V.motor === 'sistema' && !hayVozDelSistema()) {
    V.aviso = V.aviso || 'Esta versión del APK no trae la voz del teléfono: '
      + 'instala el APK nuevo, o baja una voz de Piper en Ajustes.';
    V.guion = null;
    pintaBarraVoz();
    return;
  }
  V.manos = 0;
  if (!V.guion.length) {
    V.aviso = (q && q.nada) || 'No hay nada que decir aquí.';
    pintaBarraVoz();
    return;
  }
  arrancaSilencio();
  ponMandos();
  vaATrozo(typeof desde === 'number' ? desde : trozoALaVista());
}

/** Ir a un trozo y decirlo. Es el único camino: callar lo que suena y
 *  empezar de ahí. Callar y volver a encolar en vez de usar pause() y
 *  resume() es a propósito —hay motores donde resume() no vuelve nunca—, y
 *  cuesta lo que cuesta: que al seguir se repite el trozo desde su
 *  principio. Rezando, repetir medio versículo no estorba. */
function vaATrozo(k) {
  if (!V.guion || !V.guion.length) return;
  clearTimeout(V.pasa);
  callaElMotor();
  V.i = Math.max(0, Math.min(V.guion.length - 1, k));
  V.estado = 'diciendo';
  V.hasta = V.i;
  // los mandos antes que la cola: en el APK ponerlos arranca el servicio que
  // mantiene la voz con la pantalla apagada, y Android sólo deja arrancarlo
  // con la app delante, que es ahora, al tocar
  nombraEnLosMandos();
  if (hablaElSistema()) encolaHastaElFinDeLaSeccion();
  else diceConPiper(V.i);
  pintaBarraVoz();
}

/* Callar no es instantáneo: el motor avisa de que ha acabado lo que estaba
 * diciendo, y ese aviso llega cuando ya se le ha dado otra cosa. Si llegara
 * a tiempo de pasar por `acabo`, adelantaría un trozo por su cuenta y se
 * oirían dos a la vez. Cada vez que se calla se cambia de tanda, y lo que
 * avise de una tanda vieja no se atiende. */
function callaElMotor() {
  V.gen++;
  if ('speechSynthesis' in window) {
    try { speechSynthesis.cancel(); } catch (_) { /* nada que callar */ }
  }
  if (V.audio) {
    V.audio.pause();
    V.audio.removeAttribute('src');
    V.audio = null;
  }
  if (V.url) { URL.revokeObjectURL(V.url); V.url = null; }
}

function pausaVoz() {
  if (V.estado !== 'diciendo') return;
  clearTimeout(V.pasa);
  callaElMotor();
  V.estado = 'pausada';
  nombraEnLosMandos();
  pintaBarraVoz();
}

function sigueVoz() {
  if (V.estado === 'pausada') { arrancaSilencio(); vaATrozo(V.i); return; }
  if (V.estado === 'parada') arrancaVoz();
}

function paraVoz() {
  clearTimeout(V.pasa);
  callaElMotor();
  if (V.silencio) V.silencio.pause();
  V.estado = 'parada';
  V.guion = null;
  V.hasta = 0;
  V.aviso = '';
  V.eligiendo = null;
  PIPER.audios.clear();
  resalta(null);
  if (conPlugin('Voz')) nombraEnElTelefono(null);
  else if (navigator.mediaSession) navigator.mediaSession.playbackState = 'none';
  pintaBarraVoz();
}

/** Al volante, el botón de siguiente del volante: la sección de al lado, no
 *  el versículo. */
function otraSeccionVoz(n) {
  if (!V.guion || !V.guion.length) return;
  // una página de una sola caja —una oración del devocionario— no tiene
  // secciones que saltar: allí el mando pasa de trozo, que es lo que hay
  if (V.guion.every((tz) => tz.sec === V.guion[0].sec)) {
    if (n > 0 && V.i + 1 >= V.guion.length) { seAcabo(); return; }
    vaATrozo(V.i + n);
    return;
  }
  const hoy = V.guion[V.i].sec;
  if (n > 0) {
    const k = V.guion.findIndex((tz, j) => j > V.i && tz.sec > hoy);
    if (k < 0) { seAcabo(); return; }
    vaATrozo(k);
    return;
  }
  // atrás: al principio de ésta si ya se ha empezado, y si no, a la anterior
  const ini = V.guion.findIndex((tz) => tz.sec === hoy);
  if (V.i > ini + 1) { vaATrozo(ini); return; }
  const ant = V.guion.filter((tz) => tz.sec < hoy).pop();
  vaATrozo(ant ? V.guion.findIndex((tz) => tz.sec === ant.sec) : 0);
}

/* Con audio no hay avisos de palabra: el renglón se sigue por la regla de
 * tres entre lo que va sonando y lo que mide el texto. No es exacto al
 * carácter, pero para ir señalando el renglón sobra. */
async function diceConPiper(k) {
  const tz = V.guion && V.guion[k];
  if (!tz) return;
  const g = V.gen;
  let blob;
  try {
    const pide = audioPiper(tz.texto);
    // Piper va haciendo lo que viene detrás de éste mientras suena
    adelantaPiper();
    blob = await pide;
    V.fallos = 0;
    if (V.aviso) { V.aviso = ''; pintaBarraVoz(); }
  } catch (err) {
    V.fallos++;
    // sin la voz bajada no hay nada que reintentar
    if (PIPER.hay[vozPiper().voz] === false) V.fallos = 3;
    if (V.fallos >= 3) {
      V.motor = 'sistema';
      // con el motivo delante, que sin decirlo nadie sabe qué arreglar
      V.aviso = (err && err.message ? err.message
        : 'La voz de Piper no responde') + '. Sigue la del teléfono.';
    }
    if (g === V.gen && V.estado === 'diciendo' && V.i === k
        && !hayVozDelSistema()) {
      // sin voz del teléfono que la sustituya: tres fallos y se para, con el
      // motivo; antes, se vuelve a intentar el mismo trozo
      if (V.fallos >= 3) {
        callaElMotor();
        V.estado = 'parada';
        V.guion = null;
        V.aviso = (err && err.message ? err.message : 'La voz no responde')
          + '. No hay otra voz en esta versión del APK.';
        resalta(null);
        nombraEnLosMandos();
        pintaBarraVoz();
      } else {
        esperaY(800, () => { if (g === V.gen && V.i === k) diceConPiper(k); });
      }
      return;
    }
    if (g === V.gen && V.estado === 'diciendo' && V.i === k) {
      V.hasta = k;
      // uno solo mientras se siga pidiendo a Piper: si se encolara la
      // sección entera, al acabar el primero volvería a pedirse el
      // siguiente y se oiría dos veces
      if (hablaElSistema()) encolaHastaElFinDeLaSeccion();
      else encolaEnElSistema(k);
      pintaBarraVoz();
    }
    return;
  }
  if (g !== V.gen || V.estado !== 'diciendo' || V.i !== k) return;
  if (V.url) URL.revokeObjectURL(V.url);
  V.url = URL.createObjectURL(blob);
  const a = new Audio(V.url);
  V.audio = a;
  a.addEventListener('timeupdate', () => {
    if (g !== V.gen || V.i !== k || !a.duration) return;
    resalta(renglonEn(tz, Math.floor(tz.texto.length * a.currentTime
      / a.duration)));
  });
  a.addEventListener('ended', () => { if (g === V.gen) acabo(k); });
  a.addEventListener('error', () => { if (g === V.gen) acabo(k); });
  suena(k, 0);
  a.play().catch(() => acabo(k));
  // y lo que sigue se va haciendo mientras éste suena, que así no se nota
  adelantaPiper();
}

/* ------------------------------------------------------- la voz de Piper
 * Una voz neuronal que vive en el teléfono: el motor está en piper.js, que
 * corre aparte en un worker, y aquí sólo se le piden trozos y se le
 * escucha. Da el audio hecho y suena por un <audio>, que es lo que el
 * sistema respeta con la pantalla apagada:
 *  · No pide nada a la red al decir. Se baja una vez, desde Ajustes, y
 *    después habla sin conexión; y el texto no sale del teléfono.
 *  · Hace la voz al momento, y eso se paga en tiempo. En el PC donde se
 *    midió, la voz media hace once segundos de voz en tres y medio; pero
 *    con la página escondida el navegador la frena —se midió: casi al
 *    ritmo de lo que dice—, y con la pantalla apagada pasará lo mismo. Por
 *    eso no se hace el siguiente trozo y basta, sino todos los que se
 *    pueda por delante mientras la pantalla está encendida: lo ganado al
 *    principio es lo que cubre después.
 *
 * Lo hecho se guarda sólo en memoria y sólo mientras suena la hora. En
 * disco serían cien megas al día —es WAV, que el navegador no sabe
 * comprimir—, y rehacerlo no cuesta nada más que tiempo. */
const PIPER = {
  w: null, n: 0, esperan: new Map(),
  hay: {},          // voz -> true | false: si está bajada (sin mirar: falta)
  bajando: null,    // la voz que se está bajando, y cómo va
  progreso: null,
  prueba: null,     // lo medido con «Probar», para decirlo en Ajustes
  disco: undefined, // { usado, blindada } del navegador (sin mirar: falta)
  audios: new Map(),   // llave -> promesa del audio de un trozo
  adelantando: false
};

/* Las voces, con lo que pesan: el motor son 29 MB más, la primera vez, que
 * comparten todas.
 *
 * Las mexicanas van primero y una de ellas viene puesta, porque es la
 * lengua del libro: el castellano de la app es la traducción litúrgica de
 * México y el calendario es el de allá. Y no es sólo el acento: a espeak se
 * le pide `es-419` en vez de `es`, así que sesean —«grasia», no «graθia»—,
 * que es como se reza esto. Las de España distinguen la c y la z.
 *
 * La de sharvard son dos hablantes en un mismo modelo, y se baja una vez
 * para los dos. Las italianas son la pronunciación eclesiástica del latín;
 * las horas están en castellano, así que hoy lo que hacen es leerlo con
 * acento de Roma, y están para cuando haya latín que decir. */
const VOCES_PIPER = [
  ['es_MX-claude-high', 'México · mujer · 63 MB'],
  ['es_MX-ald-medium', 'México · hombre · 63 MB'],
  ['es_MX-ald-x_low', 'México · hombre, ligera y rápida · 21 MB'],
  ['es_ES-sharvard-medium:F', 'España · mujer · 77 MB'],
  ['es_ES-sharvard-medium:M', 'España · hombre · la misma descarga'],
  ['es_ES-davefx-medium', 'España · hombre (2) · 63 MB'],
  ['es_ES-carlfm-x_low', 'España · hombre, la más rápida · 28 MB'],
  ['it_IT-paola-medium', 'Italiana · mujer · para el latín · 64 MB'],
  ['it_IT-riccardo-x_low', 'Italiana · hombre, ligera · 28 MB']
];

/* Para la prueba, algo de lo que de verdad se reza. */
const PRUEBA_PIPER = {
  es: 'Bendito sea el Señor, Dios de Israel,\nporque ha visitado y '
    + 'redimido a su pueblo,\nsuscitándonos una fuerza de salvación\nen la '
    + 'casa de David, su siervo.',
  it: 'Pater noster, qui es in caelis,\nsanctificetur nomen tuum.\nAdveniat '
    + 'regnum tuum.\nFiat voluntas tua, sicut in caelo et in terra.'
};

function vozPiper() {
  const id = VOCES_PIPER.some((x) => x[0] === E.cfg.vozPiper)
    ? E.cfg.vozPiper : VOCES_PIPER[0][0];
  const [voz, hablante] = id.split(':');
  return { id: id, voz: voz, hablante: hablante || '' };
}

function trabajadorPiper() {
  if (PIPER.w) return PIPER.w;
  PIPER.w = new Worker('piper.js');
  // uno nuevo no sabe dónde están los archivos del APK: se le vuelven a dar
  PIPER_ARCH.dadas = {};
  PIPER.w.onmessage = (ev) => {
    const d = ev.data || {};
    const e = PIPER.esperan.get(d.id);
    if (!e) return;
    if (d.progreso) { if (e.avisa) e.avisa(d.progreso); return; }
    PIPER.esperan.delete(d.id);
    if (d.ok) e.res(d); else e.rej(new Error(d.error || 'Piper ha fallado'));
  };
  // el worker mismo se ha caído —no ha podido cargar lo que trae de fuera—:
  // se contesta que no a todo lo que esperaba, y el siguiente es uno nuevo
  PIPER.w.onerror = (ev) => {
    const msg = (ev && ev.message) || 'Piper no ha arrancado';
    PIPER.esperan.forEach((e) => e.rej(new Error(msg)));
    PIPER.esperan.clear();
    PIPER.w.terminate();
    PIPER.w = null;
  };
  return PIPER.w;
}

function pideAlTrabajador(q, avisa) {
  return new Promise((res, rej) => {
    const id = ++PIPER.n;
    PIPER.esperan.set(id, { res: res, rej: rej, avisa: avisa });
    trabajadorPiper().postMessage(Object.assign({ id: id }, q));
  });
}

/* Dentro del APK, lo que es de disco —si está bajada, bajarla, quitarla— lo
 * hace el teléfono («Piper en archivos», abajo), y el worker sólo dice. */
async function pidePiper(q, avisa) {
  if (conPlugin('Archivos')) {
    if (q.tipo === 'hay') return { ok: true, hay: (await enArchivos(q.voz)).hay.every(Boolean) };
    if (q.tipo === 'baja') { await bajaAArchivos(q.voz, avisa); return { ok: true }; }
    if (q.tipo === 'borra') await borraDeArchivos(q.voz);
    if (q.tipo === 'di') await daLosArchivos(q.voz);
  }
  return pideAlTrabajador(q, avisa);
}

/* ------------------------------------------------- Piper en archivos
 * En el APK las piezas de Piper no van a la caché del navegador, que las
 * puede tirar para hacer sitio, sino a archivos de la app
 * (ArchivosPlugin.java), que Android no toca: sólo se van si se quitan aquí
 * o se desinstala la app. El worker no puede hablar con el teléfono, así
 * que las baja el teléfono, y al worker se le dan las direcciones de los
 * archivos ya bajados para que los lea como leería la caché. */
const PIPER_ARCH = {
  piezas: {},       // voz -> las direcciones de lo que pide, según piper.js
  dadas: {}         // voz -> true: el worker ya sabe dónde están sus archivos
};

function nombreDePieza(url) {
  return url.split('/').pop();
}

async function piezasDePiper(voz) {
  if (!PIPER_ARCH.piezas[voz]) {
    PIPER_ARCH.piezas[voz] = (await pideAlTrabajador({ tipo: 'piezas', voz: voz })).urls;
  }
  return PIPER_ARCH.piezas[voz];
}

async function enArchivos(voz) {
  const urls = await piezasDePiper(voz);
  const r = await NATIVO.llama('Archivos', 'hay',
    { nombres: urls.map(nombreDePieza) });
  return { urls: urls, hay: r.hay || [], uri: r.uri };
}

async function bajaAArchivos(voz, avisa) {
  const a = await enArchivos(voz);
  const miden = (await pideAlTrabajador({ tipo: 'mide', voz: voz })).miden || [];
  let total = 0;
  a.urls.forEach((u, i) => { if (!a.hay[i]) total += miden[i] || 0; });
  let antes = 0;
  const oido = NATIVO.oye('Archivos', 'progreso', (d) => {
    if (avisa && d) avisa({ hecho: antes + (d.hecho || 0), total: total });
  });
  try {
    for (let i = 0; i < a.urls.length; i++) {
      if (a.hay[i]) continue;
      const r = await NATIVO.llama('Archivos', 'baja',
        { url: a.urls[i], nombre: nombreDePieza(a.urls[i]) });
      antes += r.bytes || 0;
    }
  } finally {
    oido.remove();
  }
  delete PIPER_ARCH.dadas[voz];
  // lo que hubiera quedado en la caché del navegador de antes ya no se lee
  try { await caches.delete('voz-piper'); } catch (_) { /* no había */ }
}

async function borraDeArchivos(voz) {
  const urls = await piezasDePiper(voz);
  // sólo la voz: el motor lo comparten todas, como en la caché
  await NATIVO.llama('Archivos', 'borra',
    { nombres: urls.slice(-2).map(nombreDePieza) });
  delete PIPER_ARCH.dadas[voz];
}

async function daLosArchivos(voz) {
  if (PIPER_ARCH.dadas[voz]) return;
  const a = await enArchivos(voz);
  const mapa = {};
  a.urls.forEach((u, i) => {
    if (a.hay[i]) mapa[u] = NATIVO.archivo(a.uri + nombreDePieza(u));
  });
  await pideAlTrabajador({ tipo: 'locales', mapa: mapa });
  PIPER_ARCH.dadas[voz] = true;
}

function velVoz() {
  return Math.max(0.5, Math.min(2, (E.cfg.vozVel || 100) / 100));
}

function llavePiper(texto) {
  return vozPiper().id + '|' + velVoz() + '|' + texto;
}

function audioPiper(texto) {
  const llave = llavePiper(texto);
  let p = PIPER.audios.get(llave);
  if (p) return p;
  const v = vozPiper();
  p = pidePiper({ tipo: 'di', voz: v.voz, hablante: v.hablante, texto: texto,
    vel: velVoz() })
    .then((r) => new Blob([r.wav], { type: 'audio/wav' }));
  p.catch((err) => {
    PIPER.audios.delete(llave);
    if (/no está bajada/.test(err.message)) PIPER.hay[v.voz] = false;
  });
  PIPER.audios.set(llave, p);
  return p;
}

/* Cuántos trozos se hacen por delante del que suena. Cuarenta son unos ocho
 * o nueve minutos de voz —una hora entera, casi siempre— y unos veinte
 * megas de memoria, que un teléfono lleva sin notarlo. */
const PIPER_DELANTE = 40;

/** Va haciendo, de uno en uno y por orden, los trozos que vienen detrás del
 *  que suena; y suelta los que ya quedaron atrás. Se le llama a cada trozo,
 *  y si ya está en marcha no hace nada: la vuelta en curso se entera sola
 *  de por dónde va la hora. */
async function adelantaPiper() {
  if (PIPER.adelantando) return;
  PIPER.adelantando = true;
  try {
    for (;;) {
      if (V.motor !== 'piper' || V.estado === 'parada' || !V.guion) break;
      const hasta = Math.min(V.guion.length, V.i + PIPER_DELANTE);
      const vivas = new Set();
      for (let j = Math.max(0, V.i - 1); j < hasta; j++) {
        vivas.add(llavePiper(V.guion[j].texto));
      }
      for (const ll of PIPER.audios.keys()) {
        if (!vivas.has(ll)) PIPER.audios.delete(ll);
      }
      let k = -1;
      for (let j = V.i; j < hasta; j++) {
        if (!PIPER.audios.has(llavePiper(V.guion[j].texto))) { k = j; break; }
      }
      if (k < 0) break;
      try { await audioPiper(V.guion[k].texto); } catch (_) { break; }
    }
  } finally {
    PIPER.adelantando = false;
  }
}

/* ------------------------------------------- Piper en Ajustes
 * La voz se elige, se baja, se prueba y se quita desde aquí. La prueba es
 * la medida que importa: cuánto más deprisa hace la voz este teléfono de
 * lo que tarda en decirla. */
function camposDePiper(sel) {
  return '<p class="aj-nota">'
    + 'Una voz neuronal que vive en el teléfono. Se baja una vez —mejor con '
    + 'wifi: el motor son 29 MB, comunes a todas, y la voz de 28 a 77 más— '
    + 'y desde entonces habla sin conexión, sin cuenta y sin que el texto '
    + 'salga del teléfono. Va haciendo la voz mientras reza, y lo que tarda '
    + 'en hacerla depende del teléfono: «Probar» lo mide.'
    + '</p>'
    + sel('vozPiper', 'La voz de Piper', '', VOCES_PIPER)
    + '<div class="ajuste ancho piper" id="piper-estado">' + estadoPiper()
    + '</div>';
}

function estadoPiper() {
  const v = vozPiper();
  const hay = PIPER.hay[v.voz];
  const boton = (que, rot) => '<button type="button" class="piper-boton" '
    + 'data-piper="' + que + '">' + rot + '</button>';
  if (PIPER.bajando === v.voz) {
    const p = PIPER.progreso || { hecho: 0, total: 0 };
    const mb = (n) => (n / 1048576).toFixed(0);
    return '<p class="pista-g">Bajando… ' + mb(p.hecho) + ' MB'
      + (p.total > p.hecho ? ' de ' + mb(p.total) : '') + '</p>';
  }
  if (hay === undefined) {
    miraSiHayPiper(v.voz);
    return '<p class="pista-g">Mirando si está bajada…</p>';
  }
  if (!hay) {
    return '<p class="pista-g">' + (PIPER.prueba && PIPER.prueba.error
      ? esc(PIPER.prueba.error) + '. ' : '')
      + 'Esta voz no está bajada todavía.</p>'
      + '<p>' + boton('baja', 'Bajar la voz') + '</p>';
  }
  const pr = PIPER.prueba;
  let medida = '';
  if (pr && pr.voz === v.id) {
    if (pr.error) medida = 'La prueba ha fallado: ' + esc(pr.error) + '.';
    else if (pr.haciendo) medida = 'Haciendo la prueba…';
    else {
      const x = pr.segundos / (pr.ms / 1000);
      const coma = (n) => n.toFixed(1).replace('.', ',');
      medida = 'Medido en este aparato: hace ' + coma(pr.segundos)
        + ' segundos de voz en ' + coma(pr.ms / 1000) + ' (' + coma(x)
        + ' veces más deprisa de lo que se dice). '
        + (x >= 3 ? 'Va sobrada.'
          : x >= 1.5 ? 'Va bien con la pantalla encendida, que es cuando se '
            + 'adelanta; con la pantalla apagada el teléfono la frena, y si '
            + 'en el camino se queda callada entre trozos, la ligera va más '
            + 'deprisa.'
          : 'Va justa: es fácil que se quede callada entre trozos. La '
            + 'ligera va casi el doble de deprisa.');
    }
  }
  return '<p class="pista-g">Bajada: habla sin conexión.'
    + (medida ? ' ' + medida : '') + '</p>'
    + '<p>' + boton('prueba', 'Probar') + ' ' + boton('quita', 'Quitarla')
    + '</p>' + estadoDisco(boton);
}

/* Lo que ocupa la app y si el navegador la ha blindado. Sin blindar, el
 * navegador puede tirar la caché de la voz cuando le falta sitio, sin
 * avisar —y es lo que hacía pedir la voz otra vez—; blindada, sólo se va
 * si se quita aquí o se borran los datos del navegador. Blindarla no lo
 * decide la app sino el navegador: Chrome lo concede casi siempre a la app
 * instalada en la pantalla de inicio. */
function estadoDisco(boton) {
  const d = PIPER.disco;
  if (d === undefined) {
    PIPER.disco = null;     // mientras se mira, que no se pida dos veces
    miraDisco();
    return '';
  }
  if (!d) return '';
  if (d.apk) {
    return '<p class="pista-g">Las voces ocupan ' + Math.round(d.usado / 1048576)
      + ' MB en archivos de la app: Android no las borra para hacer sitio, y '
      + 'sólo se van si las quitas aquí o desinstalas la app.</p>';
  }
  const mb = d.usado == null ? ''
    : 'La app ocupa ' + Math.round(d.usado / 1048576) + ' MB en el teléfono, '
      + 'con la voz. ';
  if (d.blindada) {
    return '<p class="pista-g">' + mb + 'El navegador la tiene blindada: no '
      + 'la borra para hacer sitio, y sólo se va si la quitas aquí o borras '
      + 'los datos del navegador.</p>';
  }
  return '<p class="pista-g">' + mb + 'El navegador no la ha blindado: si el '
    + 'teléfono se queda sin espacio, puede borrar la voz sin avisar. Lo '
    + 'concede casi siempre con la app instalada en la pantalla de inicio y '
    + 'abierta desde ese icono.</p>'
    + '<p>' + boton('blinda', 'Pedir que la guarde') + '</p>';
}

async function miraDisco(pide) {
  // en el APK no hay nada que blindar: los archivos son de la app
  if (conPlugin('Archivos')) {
    try {
      const r = await NATIVO.llama('Archivos', 'ocupa');
      PIPER.disco = { usado: r.bytes || 0, blindada: true, apk: true };
    } catch (_) {
      PIPER.disco = null;
    }
    repintaPiper();
    return;
  }
  const s = navigator.storage;
  if (!s || !s.persisted) { PIPER.disco = null; repintaPiper(); return; }
  try {
    let blindada = await s.persisted();
    // con la voz bajada se pide cada vez que se mira: el navegador puede
    // negarlo hoy y concederlo mañana, cuando la app ya está instalada
    if (!blindada && s.persist && (pide || PIPER.hay[vozPiper().voz])) {
      blindada = await s.persist();
    }
    const e = s.estimate ? await s.estimate() : {};
    PIPER.disco = { usado: e.usage == null ? null : e.usage, blindada: blindada };
  } catch (_) {
    PIPER.disco = null;
  }
  repintaPiper();
}

function repintaPiper() {
  const c = $('#piper-estado');
  if (c) c.innerHTML = estadoPiper();
}

async function miraSiHayPiper(voz) {
  try {
    const r = await pidePiper({ tipo: 'hay', voz: voz });
    PIPER.hay[voz] = !!r.hay;
  } catch (_) {
    PIPER.hay[voz] = false;
  }
  repintaPiper();
}

async function alTocarPiper(ev) {
  const b = ev.target.closest && ev.target.closest('[data-piper]');
  if (!b || E.vista !== 'ajustes') return;
  const v = vozPiper();
  const que = b.dataset.piper;
  if (que === 'baja') {
    // que el navegador no la tire para hacer sitio: son muchos megas, y
    // volver a bajarlos en el coche no es una opción
    try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); }
    catch (_) { /* sin permiso: se guarda igual, sólo que no blindada */ }
    PIPER.bajando = v.voz;
    PIPER.progreso = null;
    PIPER.prueba = null;
    repintaPiper();
    try {
      await pidePiper({ tipo: 'baja', voz: v.voz }, (p) => {
        PIPER.progreso = p;
        repintaPiper();
      });
      PIPER.hay[v.voz] = true;
    } catch (err) {
      PIPER.hay[v.voz] = false;
      PIPER.prueba = { voz: v.id, error: 'No se ha podido bajar ('
        + (err.message || 'sin red') + ')' };
    }
    PIPER.bajando = null;
    PIPER.disco = undefined;
    repintaPiper();
  } else if (que === 'blinda') {
    await miraDisco(true);
  } else if (que === 'prueba') {
    const texto = PRUEBA_PIPER[v.voz.slice(0, 2)] || PRUEBA_PIPER.es;
    PIPER.prueba = { voz: v.id, haciendo: true };
    repintaPiper();
    try {
      // dos veces: la primera carga la voz en memoria, y eso no es lo que
      // tarda rezando, que la voz ya está cargada
      await pidePiper({ tipo: 'di', voz: v.voz, hablante: v.hablante,
        texto: texto, vel: velVoz() });
      const r = await pidePiper({ tipo: 'di', voz: v.voz,
        hablante: v.hablante, texto: texto, vel: velVoz() });
      PIPER.prueba = { voz: v.id, segundos: r.segundos, ms: r.ms };
      const url = URL.createObjectURL(new Blob([r.wav], { type: 'audio/wav' }));
      const a = new Audio(url);
      a.addEventListener('ended', () => URL.revokeObjectURL(url));
      a.play().catch(() => URL.revokeObjectURL(url));
    } catch (err) {
      PIPER.prueba = { voz: v.id, error: err.message || 'sin respuesta' };
    }
    repintaPiper();
  } else if (que === 'quita') {
    try { await pidePiper({ tipo: 'borra', voz: v.voz }); } catch (_) { /* */ }
    PIPER.hay[v.voz] = false;
    PIPER.prueba = null;
    PIPER.disco = undefined;
    repintaPiper();
  }
}

/* --------------------------------------------------------- la barra
 * Mandos de coche: pocos, grandes y en el mismo sitio siempre. Se queda
 * puesta aunque se escondan la cabecera y la barra de abajo —de viaje es lo
 * único que hay que poder tocar— y dice en qué sección va, que es lo que
 * contesta «¿por dónde vamos?» sin tener que leer. */
function pintaBarraVoz() {
  const c = $('#voz');
  if (!c) return;
  const b = $('#dale-voz');
  if (b) b.setAttribute('aria-pressed', V.estado !== 'parada' || !!V.eligiendo);
  if (V.eligiendo) {
    c.hidden = false;
    c.classList.remove('con-aviso');
    c.classList.add('eligiendo');
    c.innerHTML = barraEligiendo();
    document.body.classList.add('con-voz');
    return;
  }
  c.classList.remove('eligiendo');
  if (V.estado === 'parada' && !V.aviso) {
    c.hidden = true;
    c.innerHTML = '';
    document.body.classList.remove('con-voz');
    return;
  }
  const tz = V.guion && V.guion[V.i];
  const q = loQueSeLee();
  const caja = tz ? document.querySelectorAll(SEC_VOZ)[tz.sec] : null;
  const nom = caja ? nombreDeCaja(q && q.secs[tz.sec], caja) : '';
  const dice = V.estado === 'diciendo';
  c.hidden = false;
  // con un aviso puesto, el renglon se parte en dos: un motivo de fallo no
  // cabe en una linea cortada con puntos suspensivos, y es justo lo que hay
  // que poder leer
  c.classList.toggle('con-aviso', !!V.aviso);
  c.innerHTML = '<button type="button" data-voz="atras" '
    + 'aria-label="Sección anterior">' + ICONO_VOZ.atras + '</button>'
    + '<button type="button" class="grande" data-voz="'
    + (dice ? 'pausa' : 'sigue') + '" aria-label="'
    + (dice ? 'Pausa' : 'Seguir') + '">'
    + (dice ? ICONO_VOZ.pausa : ICONO_VOZ.dale) + '</button>'
    + '<button type="button" data-voz="luego" '
    + 'aria-label="Sección siguiente">' + ICONO_VOZ.luego + '</button>'
    + '<span class="voz-que">'
    + esc(V.aviso || nom || (q && q.rot) || 'Oficio')
    + (V.estado === 'pausada' && !V.aviso ? ' · en pausa' : '') + '</span>'
    + '<button type="button" data-voz="para" aria-label="Dejar de leer">'
    + ICONO.cerrar + '</button>';
  document.body.classList.add('con-voz');
}

function alTocarVoz(ev) {
  const b = ev.target.closest('button[data-voz]');
  if (!b) return;
  const q = b.dataset.voz;
  if (q === 'dale') {
    if (V.eligiendo) paraVoz();
    else if (V.estado === 'parada') eligeVoz();
    else paraVoz();
    return;
  }
  if (q === 'con') return empiezaCon(b.dataset.cual);
  if (q === 'pausa') return pausaVoz();
  if (q === 'sigue') return sigueVoz();
  if (q === 'atras') return otraSeccionVoz(-1);
  if (q === 'luego') return otraSeccionVoz(1);
  if (q === 'para') return paraVoz();
}

/** El botón que la pone en marcha, en la cabecera: al lado de las dos aes,
 *  que es lo que se queda a la vista al bajar. Sale en las tres páginas que
 *  se rezan —la hora, la misa y la oración del devocionario—. */
function botonVoz() {
  // en el APK sale siempre: un APK viejo no trae la voz del teléfono, pero
  // Piper habla igual, y si no hay ninguna, al tocarlo se dice qué falta
  if (!hayVozDelSistema() && !enElApk()) return '';
  pideVoces();
  return '<button type="button" id="dale-voz" class="dale-voz" data-voz="dale"'
    + ' aria-pressed="' + (V.estado !== 'parada') + '"'
    + ' aria-label="Leer en alta voz">' + ICONO_VOZ.voz + '</button>';
}

/* ------------------------------------------------ con qué voz, al empezar
 * El botón del altavoz no arranca a la primera: pregunta con cuál de las
 * voces que hay bajadas se quiere rezar esta vez, y la que se elige se
 * queda puesta en Ajustes, como si se hubiera elegido allí. Sólo se ofrecen
 * las de Piper que están en el teléfono —una sin bajar no puede hablar en
 * el coche— y, siempre, la del sistema. La que está puesta va primero y
 * señalada, para que repetir sea un toque en el mismo sitio. Si no hay
 * nada entre qué elegir, no se pregunta. Los botones del volante y de los
 * auriculares no preguntan: siguen con la que haya. */
async function eligeVoz() {
  const bases = [...new Set(VOCES_PIPER.map((x) => x[0].split(':')[0]))];
  V.eligiendo = [];
  V.aviso = '';
  pintaBarraVoz();
  await Promise.all(bases.filter((b) => PIPER.hay[b] === undefined)
    .map((b) => pidePiper({ tipo: 'hay', voz: b })
      .then((r) => { PIPER.hay[b] = !!r.hay; })
      .catch(() => { PIPER.hay[b] = false; })));
  if (!V.eligiendo) return;      // se cerró mientras miraba
  const puesta = E.cfg.vozMotor === 'piper' ? 'piper:' + vozPiper().id
    : 'sistema';
  const ops = VOCES_PIPER.filter((x) => PIPER.hay[x[0].split(':')[0]])
    .map((x) => ['piper:' + x[0],
      x[1].replace(/ · (\d+ MB|la misma descarga)$/, '')]);
  if (hayVozDelSistema()) ops.push(['sistema', 'La del teléfono']);
  // sin la del teléfono —un APK viejo— y con una sola de Piper, ésa, aunque
  // en Ajustes estuviera puesta la del teléfono
  if (ops.length === 1 && ops[0][0] !== 'sistema') { empiezaCon(ops[0][0]); return; }
  if (ops.length < 2) { V.eligiendo = null; arrancaVoz(); return; }
  const k = ops.findIndex((o) => o[0] === puesta);
  if (k > 0) ops.unshift(ops.splice(k, 1)[0]);
  V.eligiendo = ops.map((o) => ({ cual: o[0], rot: o[1], puesta: o[0] === puesta }));
  pintaBarraVoz();
}

function barraEligiendo() {
  const ops = V.eligiendo.length
    ? V.eligiendo.map((o) => '<button type="button" class="voz-opcion'
      + (o.puesta ? ' puesta' : '') + '" data-voz="con" data-cual="'
      + esc(o.cual) + '">' + esc(o.rot) + '</button>').join('')
    : '<span class="voz-que">Mirando qué voces hay bajadas…</span>';
  return '<span class="voz-que">¿Con qué voz?</span>'
    + '<button type="button" data-voz="para" aria-label="No leer">'
    + ICONO.cerrar + '</button>'
    + '<div class="voz-opciones">' + ops + '</div>';
}

function empiezaCon(cual) {
  V.eligiendo = null;
  if (cual.startsWith('piper:')) {
    E.cfg.vozMotor = 'piper';
    E.cfg.vozPiper = cual.slice(6);
  } else {
    E.cfg.vozMotor = 'sistema';
  }
  PIPER.prueba = null;
  guardaCfg();
  arrancaVoz();
}

/* ------------------------------------------------------- en Ajustes
 * Lo que hay que advertir antes de nada, porque no depende de la app: qué
 * voces trae el teléfono. Donde no hay ninguna española la lista sale vacía
 * y conviene decir dónde se ponen, que se ponen en el sistema y no aquí. */
function bloqueVoz() {
  const hay = vocesDeLaVoz().length;
  const es = pideVoces().filter((v) => /^es/i.test(v.lang)).length;
  return '<p class="aj-nota">'
    + 'La hora, la misa y las oraciones del devocionario se dicen en alta '
    + 'voz desde el botón del altavoz, arriba a la derecha, y se gobiernan '
    + 'con los mandos de abajo. Está hecho para rezar de camino: el botón '
    + 'del volante o el de los auriculares pasa de sección y para, sin '
    + 'tocar la pantalla. '
    + (conPlugin('Voz')
      ? 'Con la pantalla apagada sigue: mientras suena, la app se queda en '
        + 'marcha con su aviso en la barra de notificaciones, que trae '
        + 'también los mandos. '
      : 'Con la pantalla apagada sigue mientras el teléfono la deje —eso lo '
        + 'decide él, no la app—, y si la corta, al volver a mirarlo sigue '
        + 'por donde iba. ')
    + 'Donde la página trae las dos '
    + 'lenguas enfrentadas dice el castellano; el latín, sólo cuando no hay '
    + 'traducción al lado.'
    + (hay && !es
      ? '<br><br>Este teléfono no trae ninguna voz española. Con la que haya '
        + 'se entiende, pero el castellano suena a extranjero: las voces se '
        + 'añaden en los ajustes del sistema, no aquí.'
      : !hay && conPlugin('Voz')
        ? '<br><br>El teléfono no da ninguna voz. Se ponen en los ajustes de '
          + 'Android, en Accesibilidad · Salida de texto a voz (el nombre '
          + 'cambia un poco de un teléfono a otro), bajando la española del '
          + 'motor de Google.'
      : !hay && !enElApk()
        ? '<br><br>Este navegador no da ninguna voz. En Windows se añaden en '
          + 'Configuración · Hora e idioma · Voz; en Android y en iPhone '
          + 'vienen puestas.'
        : '')
    + lineaDelApk()
    + '</p>';
}

/* La versión del APK, en Ajustes. Con uno viejo la voz del teléfono no
 * está —la pone un plugin que él no trae—, y es lo primero que hay que
 * saber cuando el altavoz no habla como se espera. */
const APK_NUEVO = 'https://github.com/miguelarc0401/liturgicum/releases/download/apk/liturgicum.apk';

function lineaDelApk() {
  if (!enElApk()) return '';
  if (E.infoApk === undefined) {
    E.infoApk = null;           // mientras se pregunta, que no se pida dos veces
    window.Capacitor.nativePromise('App', 'getInfo', {}).then((r) => {
      E.infoApk = r || {};
      if (E.vista === 'ajustes') { recuerdaAjustes(); verAjustes(); }
    }).catch(() => { E.infoApk = {}; });
  }
  const v = E.infoApk && E.infoApk.version ? ' ' + esc(E.infoApk.version) : '';
  if (conPlugin('Voz')) {
    return '<br><br>Versión del APK' + v + '.' + (E.apkNuevo
      ? ' Hay uno nuevo, el 1.' + E.apkNuevo.numero + ': <a href="' + APK_NUEVO
        + '">se baja de aquí</a> y se instala encima, sin perder los ajustes.'
      : '');
  }
  return '<br><br>Esta versión del APK' + v + ' no trae la voz del teléfono: '
    + 'con ella sólo habla Piper. <a href="' + APK_NUEVO + '">El APK nuevo</a> '
    + 'se baja de ahí y se instala encima, sin perder los ajustes.';
}

/** La pista de la lista de voces: cuántas hay y de dónde salen. */
function vocesQueHay() {
  const n = vocesDeLaVoz().length;
  if (!n) return 'No hay ninguna todavía.';
  return n + (n === 1 ? ' voz' : ' voces') + ' en este aparato. Las que '
    + 'dicen «red» en su nombre hablan sólo con conexión; las demás, '
    + 'siempre.';
}

/** La hora se ha vuelto a pintar. Pasando sola de hora, empieza la nueva
 *  por el principio; repintada la misma, se rehace el guión contra la
 *  página nueva y se sigue; y si lo que se ve ya no es lo que suena, se
 *  calla. */
function vozTrasPintar() {
  if (V.saltando) {
    V.saltando = false;
    arrancaVoz(0);
    return;
  }
  if (V.estado === 'parada') return;
  const q = loQueSeLee();
  if (q && q.k === V.que) { rearmaVoz(); return; }
  paraVoz();
}

/** Repintada una sección —se ha elegido otra opción—, el guión apunta a
 *  renglones que ya no están en la página. Se rehace, y se sigue por la
 *  sección donde iba. */
function rearmaVoz() {
  if (V.estado === 'parada' || !V.guion) return;
  const sec = V.guion[V.i] ? V.guion[V.i].sec : 0;
  const diciendo = V.estado === 'diciendo';
  clearTimeout(V.pasa);
  callaElMotor();
  V.guion = guionDeLaPagina();
  if (!V.guion.length) { paraVoz(); return; }
  const k = V.guion.findIndex((tz) => tz.sec >= sec);
  V.i = Math.max(0, k);
  V.hasta = V.i;
  if (diciendo) vaATrozo(V.i);
  else { V.estado = 'pausada'; pintaBarraVoz(); }
}

/* ------------------------------------------------------------------ rutas */
function enruta() {
  guardaPosicion();
  tomaSitioTrasRecargar();
  E.hoyAlPintar = hoyISO();   // para ver, a la vuelta, si ha cambiado el día
  E.claveVista = null;        // la pone la vista nueva cuando acaba de pintarse
  const h = location.hash.slice(2);
  const p = h.split('/').map(decodeURIComponent);
  if (p[0] === 'indice') return verIndice();
  if (p[0] === 'oraciones') return verDevocionario(p[1], p[2], p[3]);
  if (p[0] === 'calendario') return verCalendario(p[1]);
  if (p[0] === 'buscar') return verBusqueda(p[1] || '');
  if (p[0] === 'ajustes') return verAjustes();
  if (p[0] === 'f' && p[1]) {
    E.vista = 'hoy';
    marcaBarra('hoy');
    $('#cabecera').classList.remove('compacta', 'portada');
    limpiaCabExtra();
    marcaHoy(null);
    $('#nota-dia').style.display = 'none';
    return pintaFormulario(p[1], +(p[2] || 0), null, null, null);
  }
  if (p[0] === 'menu') return verPortada();
  if (p[0] === 'misa') return verDia(hoyISO());
  if (p[0] === 'h') return verHoras(p[1] || hoyISO(), p[2], p[3]);
  if (p[0] === 'd' && p[1]) return verDia(p[1], p[2], p[3] ? +p[3] : undefined);
  if (E.cfg.inicio === 'misa') return verDia(hoyISO());
  if (E.cfg.inicio === 'horas') return verHoras(hoyISO());
  return verPortada();
}

/* ------------------------------------------------------------- arranque */
async function arranca() {
  cargaCfg();
  cargaElecciones();
  cargaMisaOps();
  cargaRezadas();
  aplicaCfg();
  // servida por Enchiridion/src/editar.py, o en el teléfono de quien edita
  // el libro con su llave, la app trae además el corrector de erratas
  await miraEditor();
  if (E.editor || llaveEditor()) {
    cargaErratas();
    cargaEditorTexto();
  }
  try {
    const [ind, cal] = await Promise.all([json('indice.json'),
      json('calendario.json')]);
    E.indice = ind; E.cal = cal;
    indexaIndice();
    await cargaLecturas(E.cfg.fuente);
  } catch (err) {
    vista.innerHTML = '<p class="aviso">No he podido cargar los textos ('
      + esc(err.message) + '). Si has abierto el fichero con doble clic, '
      + 'el navegador no deja leer los datos: hay que servir la carpeta '
      + '(ver LEEME.md).</p>';
    return;
  }

  window.addEventListener('hashchange', () => {
    if (E.ignoraHash) { E.ignoraHash = false; return; }
    enruta();
  });
  vista.addEventListener('change', alCambiarAjuste);
  vista.addEventListener('change', alElegirEnMisa);
  vista.addEventListener('click', alTocarPaso);
  vista.addEventListener('click', alRestablecer);
  vista.addEventListener('click', alElegirOpcion);
  vista.addEventListener('click', alTocarMisa);
  vista.addEventListener('click', alTocarZoom);
  vista.addEventListener('click', alTocarCalendario);
  vista.addEventListener('click', alTocarPiper);
  vista.addEventListener('click', alTocarAvisoApk);
  vista.addEventListener('click', alTocarEditor);
  vista.addEventListener('input', (ev) => {
    if (ev.target.id === 'aj-tam') alCambiarAjuste(ev);
    else if (E.vista === 'ajustes' && ev.target.dataset.barra) {
      ponBarra(ev.target, false);
    }
  });
  document.querySelectorAll('#barra button').forEach((b) =>
    b.addEventListener('click', () => {
      const ir = b.dataset.ir;
      const fecha = E.fecha || hoyISO();
      // Misa y Horas vuelven a lo que se estaba leyendo: la misma misa, la
      // misma hora con la misma celebración (y, si es el mismo día, al
      // mismo renglón)
      const misa = E.ultimaMisa && E.ultimaMisa.startsWith('#/d/' + fecha)
        ? E.ultimaMisa : '#/d/' + fecha;
      const horas = '#/h/' + fecha + (E.hora ? '/' + E.hora
        + (E.horasCel ? '/' + encodeURIComponent(E.horasCel) : '') : '');
      // el devocionario vuelve también a la oración que se dejó; tocado
      // estando dentro, lleva a Ajustes, cuyo hueco ocupa
      const devo = E.vista === 'devocionario' ? '#/ajustes'
        : E.ultimaDevo || '#/oraciones';
      const destino = ir === 'portada' ? '#/menu'
        : ir === 'hoy' ? misa
        : ir === 'horas' ? horas
        : ir === 'devocionario' ? devo
        : '#/' + ir;
      // tocar la sección en la que ya se está la sube al principio
      if (location.hash === destino) {
        window.scrollTo({ top: 0, behavior: suave() });
      } else {
        location.hash = destino;
      }
    }));
  const otroDia = (n) => {
    const iso = suma(E.fecha || hoyISO(), n);
    location.hash = E.vista === 'horas'
      ? '#/h/' + iso + '/' + (E.hora || '') : '#/d/' + iso;
  };
  $('#anterior').addEventListener('click', () => otroDia(-1));
  $('#siguiente').addEventListener('click', () => otroDia(1));
  const selector = $('#selector-fecha');
  selector.addEventListener('change', () => {
    if (!selector.value) return;
    location.hash = E.vista === 'horas'
      ? '#/h/' + selector.value + '/' + (E.hora || '')
      : '#/d/' + selector.value;
  });
  const alPulsarChip = (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.hora) {
      location.hash = '#/h/' + (E.fecha || hoyISO()) + '/' + b.dataset.hora
        + (E.horasCel ? '/' + encodeURIComponent(E.horasCel) : '');
      return;
    }
    if (b.dataset.cel) {
      location.hash = '#/h/' + (E.fecha || hoyISO()) + '/' + E.hora + '/'
        + encodeURIComponent(b.dataset.cel);
      return;
    }
    const iso = E.vista === 'hoy' ? E.fecha : null;
    location.hash = iso
      ? '#/d/' + iso + '/' + encodeURIComponent(b.dataset.slug) + '/' + b.dataset.bloque
      : '#/f/' + encodeURIComponent(b.dataset.slug) + '/' + b.dataset.bloque;
  };
  $('#celebraciones').addEventListener('click', alPulsarChip);
  $('#formularios').addEventListener('click', alPulsarChip);
  $('#ir-hoy').addEventListener('click', () => {
    if (E.vista === 'calendario') return vaAHoyCalendario();
    const hoy = hoyISO();
    location.hash = E.vista === 'horas'
      ? '#/h/' + hoy + '/' + (E.hora || '') : '#/d/' + hoy;
  });
  // el calendario: su barra resumida vive en la cabecera
  $('#cab-extra').addEventListener('click', alTocarCalendario);
  $('#cab-zoom').addEventListener('click', alTocarZoom);
  // la voz: el botón que la arranca vive con las dos aes, y sus mandos
  // abajo. Lo que la esconde no la calla —de viaje la pantalla se apaga y
  // sigue diciendo—, pero cerrar la pestaña sí: si no, el motor del sistema
  // se queda hablando solo después de que la página se haya ido.
  $('#cab-zoom').addEventListener('click', alTocarVoz);
  $('#voz').addEventListener('click', alTocarVoz);
  window.addEventListener('pagehide', () => paraVoz());
  vista.addEventListener('input', alEscribirCalendario);
  window.addEventListener('scroll', () => {
    alDesplazarCalendario();
    alDesplazarCabecera();
    alDesplazarHoras();
  }, { passive: true });
  $('#carril').addEventListener('click', alTocarCarril);
  $('#carril').addEventListener('pointerdown', alEmpezarCarril);
  $('#carril').addEventListener('pointermove', alMoverCarril);
  $('#carril').addEventListener('pointerup', alSoltarCarril);
  $('#carril').addEventListener('pointercancel', alSoltarCarril);
  document.addEventListener('touchstart', alEmpezarGesto, { passive: true });
  document.addEventListener('touchend', alAcabarGesto, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { alSalir(); return; }
    pasaAlDiaNuevo();
    velaPantalla();
    miraSiLaHanCallado();
  });
  window.addEventListener('resize', () => {
    // girando no se pierde lo escondido —se esconde en las dos
    // orientaciones—, pero saliendo a una vista que no se lee sí: ahí los
    // marcos vuelven, que la barra es la puerta
    if (!cabeSinMarcos()) {
      document.body.classList.remove('pantalla-limpia');
    }
    if (document.body.classList.contains('cab-fija')) mideCabecera();
    if (E.vista !== 'calendario') return;
    document.documentElement.style.setProperty('--alto-cabecera',
      $('#cabecera').offsetHeight + 'px');
    alDesplazarCalendario();
  });

  // La app instalada se quedó clavada en vertical porque el manifiesto lo
  // decía, y el manifiesto se lee al instalarla: cambiarlo no basta para la
  // que ya está puesta. Esto suelta el cierre desde dentro.
  if (screen.orientation && screen.orientation.unlock) {
    try { screen.orientation.unlock(); } catch (_) { /* no deja: paciencia */ }
  }

  recuperaSitio();
  enruta();

  vigilaActualizaciones();
}

/* --------------------------------------------------------- actualizarse
 * La app instalada en el teléfono no se actualiza sola por arte de magia: el
 * service worker guarda todo en caché precisamente para abrir sin conexión.
 * Lo que hace que se entere de un cambio es preguntar —al arrancar y al
 * volver a primer plano— si hay una versión nueva. Cuando la hay, el worker
 * nuevo toma el control (skipWaiting) y aquí se recarga la página una sola
 * vez, para que los datos viejos que ya estaban en memoria no sobrevivan.
 */
function vigilaActualizaciones() {
  // en el APK no hay service worker: la pone al día el actualizador (abajo)
  if (enElApk()) { vigilaElPaquete(); return; }
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('sw.js').then((reg) => {
    // de paso, que el worker acabe de bajar lo que le falte para abrir sin red
    const mira = () => {
      reg.update().catch(() => {});
      if (reg.active) reg.active.postMessage('completa');
    };
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) mira();
    });
    window.addEventListener('online', mira);
    setTimeout(mira, 3000);
  }).catch(() => {});

  // que el navegador no tire la caché para hacer sitio cuando el teléfono
  // va justo de espacio: sin ella no se reza sin cobertura. Sólo instalada,
  // que es cuando Chrome lo concede sin preguntar; Firefox sacaría un aviso
  if (navigator.storage && navigator.storage.persist
      && matchMedia('(display-mode: standalone)').matches) {
    navigator.storage.persist().catch(() => {});
  }

  // con la voz diciendo o a media escritura, la recarga espera a la vuelta
  // siguiente: el worker nuevo ya sirve, y lo de la página aguanta un rato
  let recargando = false, pendiente = false;
  const recarga = () => {
    if (recargando) return;
    if (!puedeRecargar()) { pendiente = true; return; }
    recargando = true;
    guardaSitio();
    location.reload();
  };
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // sólo cuando ya había uno: la primera instalación no necesita recargar
    if (E.controlada) recarga();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && pendiente) recarga();
  });
  E.controlada = !!navigator.serviceWorker.controller;
}

/* ----------------------------------------- al mismo sitio tras recargar
 * Ponerse al día recarga la app —el actualizador en el APK, el worker nuevo
 * en la web—, y recargar es empezar de cero: quien salía un momento de
 * Laudes volvía a la portada. Así que antes se apunta la ruta y la altura,
 * y al arrancar, si es de hace nada, se vuelve allí. En las horas, por la
 * sección y no por la altura: lo publicado puede ser justo ese oficio
 * corregido, y entonces la altura ya no es la misma. */
const SITIO_VALE = 2 * 60 * 1000;

function guardaSitio() {
  try {
    localStorage.setItem('sitioAlRecargar', JSON.stringify({
      t: Date.now(), hash: location.hash, vista: E.vista, k: E.claveVista,
      y: window.scrollY, donde: dondeIba() }));
  } catch (_) { /* sin almacén: se vuelve al principio */ }
}

/** Al arrancar, antes de enruta(): pone la ruta apuntada, y deja en
 *  E.sitioTrasRecargar la altura para que la tome la vista al pintarse. */
function recuperaSitio() {
  let s = null;
  try {
    s = JSON.parse(localStorage.getItem('sitioAlRecargar') || 'null');
    localStorage.removeItem('sitioAlRecargar');
  } catch (_) { return; }
  if (!s || !(Date.now() - s.t < SITIO_VALE)) return;
  if (s.hash !== location.hash) {
    history.replaceState(null, '', location.pathname + location.search
      + (s.hash || ''));
  }
  E.sitioTrasRecargar = s;
}

/** La llama enruta(), después de guardaPosicion(), que la habría pisado. */
function tomaSitioTrasRecargar() {
  const s = E.sitioTrasRecargar;
  if (!s) return;
  E.sitioTrasRecargar = null;
  if (s.vista === 'horas') E.donde = s.donde;
  else if (s.vista && s.k) E.pos[s.vista] = { k: s.k, y: s.y };
}

/* --------------------------------------------------------- el día nuevo
 * «Hoy» se calcula al pintar, así que la app que se queda atrás de un día
 * para otro enseñaba al volver el día de ayer. Si se ha estado fuera un
 * rato largo y entretanto ha cambiado el día, lo que se leía de hoy pasa
 * al día nuevo, como si se abriera de cero; lo de otra fecha, que se buscó
 * a propósito, se queda. Un rato largo, porque las Completas se rezan a
 * veces pasada la medianoche, y salir un momento a mirar un mensaje no
 * puede cambiarlas por la hora del día siguiente. */
const FUERA_PARA_DIA_NUEVO = 60 * 60 * 1000;

function alSalir() { E.fueraDesde = Date.now(); }

function pasaAlDiaNuevo() {
  const antes = E.hoyAlPintar, hoy = hoyISO();
  if (!antes || antes === hoy || !E.fueraDesde
      || Date.now() - E.fueraDesde < FUERA_PARA_DIA_NUEVO
      || V.estado !== 'parada') return;
  const h = location.hash;
  let nueva = null;
  if (/^(#\/?(menu|misa)?)?$/.test(h)) nueva = h;      // ya son las de hoy
  else if (h.startsWith('#/d/' + antes)) nueva = '#/d/' + hoy;
  else if (h.startsWith('#/h/' + antes)) nueva = '#/h/' + hoy;
  if (nueva === null) return;
  if (nueva !== h) {
    history.replaceState(null, '', location.pathname + location.search + nueva);
  }
  enruta();
}

/* --------------------------------------------------------- dentro del APK
 * En el APK de Android (apk/LEEME.md) la app no viene de la red: va dentro
 * del propio APK, y no hay service worker. La pone al día el actualizador
 * de Capgo, al que se le habla por el puente de Capacitor. Se pregunta lo
 * mismo que en la web —al arrancar y al volver a primer plano—, pero a
 * paquete.json, que GitHub Actions deja en GitHub Pages con la huella de
 * todo app/ y la de cada fichero. Si no es la de aquí, se baja lo que haya
 * cambiado —no el paquete entero, que son 15 MB y con datos no acababa
 * nunca— y se estrena en cuanto acaba, sin esperar a otra vuelta: quien
 * corrige un oficio y lo publica quiere que los demás lo vean la próxima
 * vez que miren la app, aunque no la cierren nunca. Estrenar recarga la
 * app, pero vuelve al mismo sitio (guardaSitio). No se estrena con la voz
 * sonando, a media escritura ni con la app atrás: entonces, a la vuelta
 * siguiente. Sin red, lo bajado y sin estrenar se estrena igual.
 *
 * Si la versión nueva no llega a decir que arranca (notifyAppReady), el
 * actualizador vuelve solo a la anterior; aquí se apunta, para no bajarla
 * otra vez en cada arranque mientras no se publique otra. Por eso no se
 * estrena con la app atrás: Android la congela, y el plazo del aviso podría
 * vencer antes de que la página nueva llegue a correr.
 */
const WEB_PUBLICADA = 'https://miguelarc0401.github.io/liturgicum/';

function enElApk() {
  return !!(window.Capacitor && window.Capacitor.isNativePlatform
    && window.Capacitor.isNativePlatform());
}

/** Dentro del APK, y si el APK trae ese plugin nativo (nativo.js). Un APK
 *  viejo puede recibir por el actualizador un app.js nuevo que pide
 *  plugins que él no tiene: entonces esa cosa sigue como en la web, hasta
 *  que se instale el APK nuevo. */
function conPlugin(nombre) {
  return enElApk() && !!window.NATIVO && NATIVO.tiene(nombre);
}

function actualizador(metodo, opciones) {
  return window.Capacitor.nativePromise('CapacitorUpdater', metodo,
    opciones || {});
}

async function vigilaElPaquete() {
  // lo primero, antes de nada que pueda tardar: sin este aviso en treinta
  // segundos el actualizador da la versión por rota y vuelve a la anterior
  actualizador('notifyAppReady').catch(() => {});

  const P = E.paquete = { propia: null, fallidas: [], bajando: false,
    mirando: null, delante: true };
  try {
    P.propia = (await (await fetch('paquete-version.json')).json()).version;
  } catch (_) { /* compilado sin ella: cualquier publicada es nueva */ }
  try {
    P.fallidas = JSON.parse(localStorage.getItem('apkFallidas') || '[]');
    const estrenada = localStorage.getItem('apkEstrenando');
    if (estrenada && estrenada !== P.propia) P.fallidas.push(estrenada);
    localStorage.removeItem('apkEstrenando');
    localStorage.setItem('apkFallidas', JSON.stringify(P.fallidas.slice(-5)));
  } catch (_) { /* sin almacén: como mucho, se vuelve a intentar */ }

  const mira = () => {
    if (!P.mirando) {
      P.mirando = poneAlDia().catch(() => {})
        .finally(() => { P.mirando = null; });
    }
  };
  window.Capacitor.addListener('App', 'appStateChange', (d) => {
    if (!d) return;
    P.delante = !!d.isActive;
    if (!d.isActive) { alSalir(); return; }
    pasaAlDiaNuevo();
    mira();
    miraElApkNuevo();
  });
  mira();
  miraElApkNuevo();
}

/* Lo publicado, bajado si hace falta, y estrenado. Sin red, lo que ya
 * estuviera bajado. */
async function poneAlDia() {
  const pub = await loPublicado();
  if (pub) await bajaLoPublicado(pub);
  await estrenaLoBajado(pub ? pub.version : null);
}

/** paquete.json de GitHub Pages, o null sin red. Con plazo: una red que no
 *  contesta no puede dejar la app sin mirar las vueltas siguientes. */
async function loPublicado() {
  const corta = new AbortController();
  const plazo = setTimeout(() => corta.abort(), 15000);
  try {
    const r = await fetch(WEB_PUBLICADA + 'paquete.json',
      { cache: 'no-store', signal: corta.signal });
    return r.ok ? await r.json() : null;
  } catch (_) {
    return null;
  } finally {
    clearTimeout(plazo);
  }
}

/** Si se puede recargar la app ahora sin estropear nada: ni con la voz
 *  diciendo o en pausa, ni a media escritura —buscando, corrigiendo una
 *  errata—, ni en el recorrido, ni con la app atrás. */
function puedeRecargar() {
  if (V.estado !== 'parada' || document.hidden) return false;
  if (E.paquete && !E.paquete.delante) return false;
  const a = document.activeElement;
  if (a && (a.isContentEditable || (a.matches && a.matches('textarea, '
      + 'input:not([type]), input[type="text"], input[type="search"], '
      + 'input[type="password"], input[type="url"], input[type="email"], '
      + 'input[type="number"]')))) return false;
  if (document.querySelector('.errata-fondo')) return false;
  const rc = document.getElementById('recorrido');
  return !(rc && !rc.hidden);
}

/* --------------------------------------------------------- el APK nuevo
 * Lo de app/ le llega solo al APK; lo nativo no: pide instalar un APK nuevo
 * encima (apk/LEEME.md). La release «apk» lleva en la etiqueta del APK su
 * número —«Liturgicum 1.12»—, que sólo sube cuando cambia lo nativo; aquí
 * se compara con el del APK instalado y, si el publicado es mayor, se avisa
 * arriba de la portada y en Ajustes. A GitHub se le pregunta como mucho una
 * vez cada seis horas, y lo sabido se guarda para decirlo también sin red. */
const RELEASE_APK = 'https://api.github.com/repos/miguelarc0401/liturgicum/releases/tags/apk';
const CADA_CUANTO_APK = 6 * 60 * 60 * 1000;

/** El número del APK instalado (su versionCode). */
async function numeroDelApk() {
  if (!E.infoApk || !E.infoApk.build) {
    try {
      E.infoApk = (await window.Capacitor.nativePromise('App', 'getInfo', {})) || {};
    } catch (_) {
      return 0;
    }
  }
  return parseInt(E.infoApk.build, 10) || 0;
}

async function miraElApkNuevo() {
  const instalado = await numeroDelApk();
  if (!instalado) return;
  let sabido = null;
  let mirado = 0;
  try {
    sabido = JSON.parse(localStorage.getItem('apkNuevo') || 'null');
    mirado = +localStorage.getItem('apkMirado') || 0;
  } catch (_) { /* sin almacén: se pregunta cada vez */ }
  E.apkNuevo = sabido && sabido.numero > instalado ? sabido : null;
  if (Date.now() - mirado >= CADA_CUANTO_APK) {
    try {
      const r = await fetch(RELEASE_APK, { cache: 'no-store',
        headers: { Accept: 'application/vnd.github+json' } });
      if (r.ok) {
        const rel = await r.json();
        const a = (rel.assets || []).find((x) => x.name === 'liturgicum.apk');
        const m = a && /\b1\.(\d+)\b/.exec(a.label || '');
        const numero = m ? +m[1] : 0;
        E.apkNuevo = numero > instalado ? { numero: numero } : null;
        try {
          localStorage.setItem('apkMirado', String(Date.now()));
          localStorage.setItem('apkNuevo', JSON.stringify(E.apkNuevo));
        } catch (_) { /* se volverá a preguntar */ }
      }
    } catch (_) { /* sin red: vale lo sabido */ }
  }
  const c = $('#aviso-apk');
  if (c && E.vista === 'portada') c.outerHTML = avisoDelApk();
}

/** El aviso de arriba de la portada. «Ahora no» lo esconde hasta mañana. */
function avisoDelApk() {
  const n = E.apkNuevo;
  let luego = null;
  try { luego = JSON.parse(localStorage.getItem('apkLuego') || 'null'); } catch (_) { /* */ }
  if (!n || (luego && luego.numero === n.numero && Date.now() < luego.hasta)) {
    return '<div id="aviso-apk" hidden></div>';
  }
  return '<div id="aviso-apk" class="aviso aviso-apk" role="status">'
    + '<p>Hay un APK nuevo, el 1.' + n.numero + '. Trae cosas que no llegan '
    + 'solas con las actualizaciones: se baja y se instala encima de éste, '
    + 'sin perder los ajustes.</p><p>'
    + '<a class="piper-boton" href="' + APK_NUEVO + '">Bajarlo</a>'
    + '<button type="button" class="piper-boton" data-apk="luego">Ahora no'
    + '</button></p></div>';
}

function alTocarAvisoApk(ev) {
  const b = ev.target.closest && ev.target.closest('[data-apk="luego"]');
  if (!b || !E.apkNuevo) return;
  try {
    localStorage.setItem('apkLuego', JSON.stringify({ numero: E.apkNuevo.numero,
      hasta: Date.now() + 24 * 60 * 60 * 1000 }));
  } catch (_) { /* sin almacén: se esconde sólo ahora */ }
  const c = $('#aviso-apk');
  if (c) c.outerHTML = '<div id="aviso-apk" hidden></div>';
}

/* La versión ya bajada, si la hay, se pone ahora: recarga la app, y de
 * set() no se vuelve. Con `version`, sólo ésa —la publicada—; sin ella
 * —sin red—, la última que se bajó. */
async function estrenaLoBajado(version) {
  const P = E.paquete;
  if (!puedeRecargar()) return;
  const { bundles } = await actualizador('list');
  const b = (bundles || [])
    .filter((x) => x.id !== 'builtin'
      && (x.status === 'pending' || x.status === 'success')
      && x.version !== P.propia && !P.fallidas.includes(x.version)
      && (!version || x.version === version))
    .sort((x, y) => (x.downloaded < y.downloaded ? 1 : -1))[0];
  // mientras se pedía la lista ha podido arrancar la voz o irse la app
  if (!b || !puedeRecargar()) return;
  guardaSitio();
  try { localStorage.setItem('apkEstrenando', b.version); } catch (_) {}
  await actualizador('set', { id: b.id });
}

/* Si la versión publicada es otra, la baja. Lo bajado que ya no es lo
 * publicado se tira. */
async function bajaLoPublicado(pub) {
  const P = E.paquete;
  if (P.bajando) return;
  const { bundles } = await actualizador('list');
  let hay = false;
  for (const x of bundles || []) {
    if (x.id === 'builtin' || x.version === P.propia) continue;
    // una que se quedó bajando en otra sesión no va a acabar: fuera también
    // (los ficheros que ya bajó se quedan en la caché del actualizador, y la
    // vez siguiente no se vuelven a pedir)
    const sirve = x.version === pub.version
      && (x.status === 'pending' || x.status === 'success');
    if (sirve) hay = true;
    else actualizador('delete', { id: x.id }).catch(() => {});
  }
  if (hay || pub.version === P.propia || P.fallidas.includes(pub.version)) {
    return;
  }
  P.bajando = true;
  const como = comoBajarlo(pub);
  try {
    await actualizador('download', Object.assign({
      url: new URL(pub.zip, WEB_PUBLICADA).href,
      version: pub.version
    }, como));
    try { localStorage.removeItem('apkFallosLista'); } catch (_) { /* */ }
  } catch (err) {
    console.warn('no se ha podido bajar la versión nueva:', err);
    if (como.manifest) {
      try {
        localStorage.setItem('apkFallosLista', JSON.stringify({
          v: pub.version, n: fallosDeLaLista(pub.version) + 1 }));
      } catch (_) { /* sin almacén: se sigue probando con la lista */ }
    }
  } finally {
    P.bajando = false;
  }
}

/* Con la lista de ficheros de paquete.json (apk/paquete.sh), el actualizador
 * arma la versión nueva fichero a fichero: lo que ya tiene con esa huella
 * —lo que trae el APK, lo bajado otras veces— lo copia, y baja lo demás,
 * los grandes en brotli. Un paquete.json sin lista, de antes, da el zip.
 *
 * Y si la lista falla tres veces seguidas con la misma versión, ésa va por
 * el zip: un corte de la red se arregla solo al reintentar, porque lo bajado
 * se queda, y un fallo de la lista no, y no puede dejar la app sin ponerse
 * al día, ni siquiera con el arreglo. */
const FALLOS_LISTA = 3;

function fallosDeLaLista(version) {
  try {
    const f = JSON.parse(localStorage.getItem('apkFallosLista') || 'null');
    return f && f.v === version ? f.n : 0;
  } catch (_) {
    return 0;
  }
}

function comoBajarlo(pub) {
  if (!Array.isArray(pub.ficheros) || !pub.ficheros.length
      || fallosDeLaLista(pub.version) >= FALLOS_LISTA) {
    return { checksum: pub.sha256 };
  }
  return {
    manifest: pub.ficheros.map((x) => ({
      file_name: x.file_name,
      file_hash: x.file_hash,
      download_url: new URL(x.download_url, WEB_PUBLICADA).href
    }))
  };
}

/* Los iconos de la barra de arriba —la hora, la batería— los pinta Android,
 * y no saben del tema de la app: con el oscuro elegido en Ajustes y el
 * teléfono en claro saldrían negros sobre negro. */
function barrasDelSistema() {
  if (!enElApk()) return;
  const t = E.cfg.tema;
  const noche = matchMedia('(prefers-color-scheme: dark)');
  const oscuro = t === 'oscuro' || t === 'noche'
    || (t === 'auto' && noche.matches);
  window.Capacitor.nativePromise('SystemBars', 'setStyle',
    { style: oscuro ? 'DARK' : 'LIGHT' }).catch(() => {});
  if (!E.barrasAtentas) {
    E.barrasAtentas = true;
    noche.addEventListener('change', barrasDelSistema);
    new MutationObserver(barraDeArriba).observe(document.body,
      { attributes: true, attributeFilter: ['class'] });
    vigilaElHuecoDeArriba();
  }
  barraDeArriba();
}

/* Con la cabecera y la barra escondidas se va también la de arriba de
 * Android —la hora, la señal, el wifi, la batería—, y vuelve con ellas: la
 * pantalla entera para el texto (2026-11-29). Sigue a la clase y no al
 * toque, porque `pantalla-limpia` se quita en varios sitios —al cambiar de
 * hora, al salir a una vista que no se lee, al girar de pie— y la barra
 * tiene que volver con todos. Y al arrancar se pone como diga la clase: lo
 * escondido es de la ventana y no de la página, así que sobrevive a una
 * recarga —la del estreno de una versión nueva— que vuelve con los marcos.
 *
 * Sólo la de arriba. La de abajo es la de volver atrás, y con los tres
 * botones de Android esconderla sería dejar a quien lee sin puerta.
 *
 * Si Android la saca por su cuenta —al tirar de arriba para ver los avisos—,
 * el siguiente par de toques la pone otra vez al paso de los marcos: el
 * primero los devuelve, y el segundo lo esconde todo. */
function barraDeArriba() {
  const limpia = document.body.classList.contains('pantalla-limpia');
  if (limpia === E.barraEscondida) return;
  E.barraEscondida = limpia;
  window.Capacitor.nativePromise('SystemBars', limpia ? 'hide' : 'show',
    { bar: 'StatusBar' }).catch(() => {});
}

/* El alto de la cabecera lleva dentro el de la barra de Android
 * (`safe-area-inset-top`), que cambia al esconderla y al volver sin que la
 * ventana cambie de tamaño: el WebView sólo se lo cuenta a env(), y la
 * cabecera se quedaría con lo medido. Un testigo invisible con ese alto lo
 * cuenta aquí.
 *
 * Con los marcos escondidos no se mide: la cabecera no guarda sitio, y lo
 * medido antes de esconderlos es justo lo que hará falta al volver, de modo
 * que el texto no salta. Se mide al volver y si ha cambiado —se ha girado el
 * teléfono con la barra escondida, y el giro midió sin ella—, reponiendo el
 * renglón que se estaba leyendo. */
function vigilaElHuecoDeArriba() {
  if (!window.ResizeObserver) return;
  const t = document.createElement('div');
  t.setAttribute('aria-hidden', 'true');
  t.style.cssText = 'position:fixed;top:0;left:0;width:1px;'
    + 'height:env(safe-area-inset-top,0px);visibility:hidden;'
    + 'pointer-events:none';
  document.body.appendChild(t);
  let antes = null;
  new ResizeObserver(() => {
    const h = t.offsetHeight;
    if (h === antes) return;
    const primera = antes === null;
    antes = h;
    const b = document.body.classList;
    if (primera || !b.contains('cab-fija') || b.contains('pantalla-limpia')) {
      return;
    }
    const ancla = anclaDeLectura();
    const alto = _altoCab;
    mideCabecera();
    if (_altoCab === alto) return;
    if (ancla) reponeAncla(ancla);
    _ultimoY = Math.max(0, window.scrollY);
    _saltoHasta = Date.now() + 400;
  }).observe(t);
}

arranca();
