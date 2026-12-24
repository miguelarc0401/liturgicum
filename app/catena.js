/* =========================================== la Catena Aurea
 *
 * El comentario seguido a los cuatro evangelios que santo Tomás de Aquino
 * armó con textos de los Padres: debajo de cada pasaje, lo que dijeron de
 * él san Agustín, san Juan Crisóstomo, Orígenes, Beda… La trajo el usuario
 * el 2026-12-22 de la Biblia Clerus, y Catena/src/ la baja y la pasa a
 * datos: datos/catena.json es el índice —qué pasajes hay y cómo empiezan— y
 * datos/catena_{mt,mc,lc,jn}.json, los textos. Los cuatro pesan 6,5 MB, así
 * que se abre primero el índice y de cada evangelio su fichero cuando se
 * entra en él.
 *
 * Es un apartado propio y no una pieza del devocionario: no se reza, se
 * lee, y se busca por el capítulo. Sus páginas:
 *
 *   #/catena            el evangelio de hoy y los cuatro, por capítulos
 *   #/catena/mt         lo mismo, puesto en san Mateo
 *   #/catena/mt/5       los pasajes de un capítulo
 *   #/catena/mt/5-3     un pasaje: el evangelio y, debajo, los comentarios
 *   #/catena/hoy        los pasajes del evangelio de la misa de hoy
 *
 * Y además se abre desde la misa, sin salir de ella: cada Evangelio lleva
 * una puerta que sube los comentarios de su pasaje en una hoja.
 *
 * Va montado encima de app.js sin tocarlo, como parvo.js y novena.js:
 * reasigna `enruta`, `verPortada`, `marcaBarra`, `loQueSeLee`,
 * `pintaLectura` y `puedeRecargar`, y recoge antes que app.js el toque en
 * su botón de la barra. Se carga el último.
 */

/* dos eslabones cogidos por otro: catena es cadena */
const CAT_ICONO = svg('<rect x="2.8" y="8" width="8.4" height="8" rx="4"/>'
  + '<rect x="12.8" y="8" width="8.4" height="8" rx="4"/>'
  + '<path d="M7.8 12h8.4"/>');

/* -------------------------------------------------------- los datos */

let catPidiendo = {};
async function catPide(nombre) {
  if (!catPidiendo[nombre]) {
    catPidiendo[nombre] = json(nombre).catch((err) => {
      delete catPidiendo[nombre];           // que se pueda volver a intentar
      throw err;
    });
  }
  return catPidiendo[nombre];
}

/** El índice: los cuatro evangelios con sus pasajes. */
async function catCarga() {
  if (E.catena) return;
  const d = await catPide('catena.json');
  // cada pasaje, por su dirección: 'mt/5-3'
  E.catDe = new Map();
  for (const ev of d.evs) {
    ev.per.forEach((p, i) => E.catDe.set(ev.k + '/' + p[0], { ev: ev, i: i, p: p }));
  }
  E.catena = d;
}

/** Los textos de un evangelio. */
async function catCargaEv(k) {
  if (!E.catenaEv) E.catenaEv = {};
  if (!E.catenaEv[k]) E.catenaEv[k] = await catPide('catena_' + k + '.json');
  return E.catenaEv[k];
}

const catEv = (k) => E.catena.evs.find((e) => e.k === k);
const catRuta = (ev, p) => '#/catena/' + ev.k + '/' + p[0];
const catEsPrefacio = (p) => p[2][0] === 0;

/** «San Mateo 5,3», o «San Mateo, prefacio»: la cita con el nombre entero,
 *  que es como se titula la página. */
function catTitulo(ev, p) {
  return catEsPrefacio(p) ? ev.t + ', prefacio' : ev.t + p[1].slice(ev.s.length);
}

/** Los pasajes de un capítulo. El que empieza al final de uno y acaba en el
 *  siguiente —Mc 8,34–9,1— sale en los dos. */
function catDelCapitulo(ev, c) {
  return ev.per.filter((p) => (c === 0 ? catEsPrefacio(p)
    : !catEsPrefacio(p) && p[2][0] <= c && p[2][2] >= c));
}

/* ------------------------------------------- de una cita, sus pasajes */

/** «Lc 22,14—23,56», «Mt 1,1-16.18-23», «Jn 20,19-31»: los tramos de una
 *  cita del leccionario, cada uno [capítulo, versículo, capítulo, versículo].
 *  La letra del medio versículo («12a») no cuenta. A san Juan cada
 *  leccionario lo llama a su modo: «Jn» el castellano, «Io» el de la Nova y
 *  «Jo» el de la Clementina. */
function catTramos(cita) {
  const m = /^\s*(Mt|Mc|Lc|Jn|Io|Jo)\s+(.+)$/.exec(cita || '');
  if (!m) return null;
  const tramos = [];
  let cap = 0;
  const punto = (t) => {
    const x = /^(?:(\d+),)?(\d+)[a-z]*$/.exec(t);
    if (!x) return null;
    if (x[1]) cap = +x[1];
    return cap ? [cap, +x[2]] : null;
  };
  for (const s of m[2].replace(/\s+/g, '').split(/[.;]|y/)) {
    if (!s) continue;
    const [a, b] = s.split(/[-–—]/);
    const de = punto(a);
    if (!de) continue;
    const a2 = b ? punto(b) : de;
    if (!a2) continue;
    // la que acaba antes de empezar viene coja de la fuente («Lc 7,19-2»,
    // que será 19-23): vale por donde empieza
    const coja = a2[0] < de[0] || (a2[0] === de[0] && a2[1] < de[1]);
    tramos.push(de.concat(coja ? de : a2));
  }
  if (!tramos.length) return null;
  return { s: /^[IJ]/.test(m[1]) ? 'Jn' : m[1], tramos: tramos };
}

/** Los pasajes de la Catena que tocan una cita, en su orden. */
function catDeCita(cita) {
  const q = catTramos(cita);
  const ev = q && E.catena.evs.find((e) => e.s === q.s);
  if (!ev) return [];
  const n = (c, v) => c * 1000 + v;
  return ev.per.filter((p) => !catEsPrefacio(p) && q.tramos.some((t) =>
    n(p[2][0], p[2][1]) <= n(t[2], t[3]) && n(p[2][2], p[2][3]) >= n(t[0], t[1])))
    .map((p) => ({ ev: ev, p: p }));
}

/** Los evangelios de una celebración, los de sus tres ciclos o sus misas:
 *  cuatro a lo más. */
function catEvangeliosDe(cel, cels) {
  const b = bloqueDe(cel);
  if (!b) return [];
  return composicionLecturas(cel.slug, cels, b.k).pares.map(lecturaDePar)
    .filter((l) => l && claseLectura(l) === 'lect:evangelio');
}

/** El evangelio de la misa de hoy, con sus pasajes. Son varios los días de
 *  más de una misa —la Navidad—; el que ya ha salido, o la forma breve del
 *  que ha salido entero, no se repite.
 *
 *  La celebración que toma las lecturas de un común trae todas las del
 *  común, de siete evangelios a veintinueve, para elegir: ésos no son el
 *  evangelio de hoy, y se dejan en `comunes`, que la página los diga. Lo
 *  que queda es el del día, y siempre queda alguno. */
function catHoy() {
  const iso = hoyISO();
  const val = entradasDe(iso);
  const cels = val ? celebracionesDe(val, iso) : [];
  const vistos = new Set();
  const salen = [];
  salen.comunes = [];
  for (const cel of cels) {
    const ls = catEvangeliosDe(cel, cels);
    if (new Set(ls.map((l) => l.c)).size > 4) {
      salen.comunes.push((cel.m && cel.m.t) || cel.dia.t);
      continue;
    }
    for (const l of ls) {
      const ps = catDeCita(l.c);
      const nuevos = ps.filter((x) => !vistos.has(catRuta(x.ev, x.p)));
      if (!nuevos.length) continue;
      ps.forEach((x) => vistos.add(catRuta(x.ev, x.p)));
      salen.push({ cita: l.c, cel: (cel.m && cel.m.t) || cel.dia.t, ps: ps });
    }
  }
  return salen;
}

/* ------------------------------------------------------ lo que se pinta */

const catCuantos = (n) => n + (n === 1 ? ' comentario' : ' comentarios');

/** El renglón de un pasaje en una lista: la cita, cómo empieza y cuántos
 *  comentarios trae. */
function catEntrada(ev, p) {
  return '<a class="cat-entrada" href="' + catRuta(ev, p) + '">'
    + '<span class="cat-entrada-c">' + esc(p[1]) + '</span>'
    + '<span class="cat-entrada-n">' + catCuantos(p[4]) + '</span>'
    + (p[3] ? '<span class="cat-entrada-i">' + esc(p[3]) + '</span>' : '')
    + '</a>';
}

function catAtras(href, rot) {
  return '<a class="pv-atras" href="' + href + '">' + ICONO.izq + esc(rot) + '</a>';
}

/** Las dos tarjetas del pie, a lo de antes y a lo de después: las del
 *  devocionario, con lo que aquí se pasa. */
function catPasa(rotulo, antes, luego) {
  const una = (x, cual) => (!x ? '<span></span>'
    : '<a class="devo-pasa-' + cual + '" href="' + x.href + '"><small>'
      + (cual === 'antes' ? ICONO.izq + 'Anterior' : 'Siguiente' + ICONO.der)
      + '</small><span>' + esc(x.t) + '</span></a>');
  return '<nav class="devo-pasa" aria-label="' + esc(rotulo) + '">'
    + una(antes, 'antes') + una(luego, 'luego') + '</nav>';
}

function catPie() {
  return '<p class="cat-pie">' + esc(E.catena.fuente) + '.</p>';
}

/** La puerta: el evangelio de hoy y los cuatro, con sus capítulos. */
function catPintaPuerta(k) {
  E.catVuelta = null;
  modoPanel('Catena Aurea');
  ponColor('neutro');                       // no es de ningún tiempo
  const hoy = catHoy();
  const ps = hoy.reduce((s, h) => s.concat(h.ps), []);
  const alHoy = !hoy.length ? ''
    : '<a class="devo-destacada" href="' + (ps.length === 1 && !hoy.comunes.length
      ? catRuta(ps[0].ev, ps[0].p) : '#/catena/hoy') + '">'
      + '<span class="devo-destacada-ojo">El evangelio de hoy</span>'
      + '<span class="devo-destacada-t">' + esc(hoy.map((h) => h.cita).join(' · '))
      + '</span><span class="devo-destacada-p">' + (ps.length === 1
        ? catCuantos(ps[0].p[4]) : ps.length + ' pasajes comentados')
      + (new Set(hoy.map((h) => h.cel)).size === 1 ? ' · ' + esc(hoy[0].cel) : '')
      + '</span><span class="devo-destacada-ir">' + ICONO.der + '</span></a>';
  vista.innerHTML = '<p class="devo-lede">Lo que los Padres de la Iglesia '
    + 'dijeron de los cuatro evangelios, reunido pasaje a pasaje por santo '
    + 'Tomás de Aquino.</p>' + alHoy
    + E.catena.evs.map((ev) => '<h2 class="devo-h cat-h" id="cat-' + ev.k + '">'
      + esc(ev.t) + '<small>' + ev.per.length + ' pasajes</small></h2>'
      + '<nav class="cat-caps" aria-label="Capítulos de ' + esc(ev.t) + '">'
      + ev.per.filter(catEsPrefacio).map((p) => '<a class="cat-cap cat-cap-pref" '
        + 'href="' + catRuta(ev, p) + '">Prefacio</a>').join('')
      + Array.from({ length: ev.caps }, (_, i) => '<a class="cat-cap" href="'
        + '#/catena/' + ev.k + '/' + (i + 1) + '" aria-label="Capítulo '
        + (i + 1) + '">' + (i + 1) + '</a>').join('')
      + '</nav>').join('')
    + catPie();
  colocaPosicion();
  const h = k && document.getElementById('cat-' + k);
  if (h) h.scrollIntoView({ block: 'start' });
}

/** Los pasajes de un capítulo. */
function catPintaCapitulo(ev, c) {
  E.catVuelta = null;
  modoPanel(ev.t + ' ' + c);
  ponColor('neutro');
  // lo que la fuente no trae, dicho donde se echaría de menos
  const faltan = (E.catena.faltan || []).filter((x) => {
    const q = catTramos(x);
    return q && q.s === ev.s && q.tramos[0][0] === c;
  });
  const cap = (n) => (n < 1 || n > ev.caps ? null
    : { href: '#/catena/' + ev.k + '/' + n, t: ev.t + ' ' + n });
  vista.innerHTML = catAtras('#/catena/' + ev.k, 'Catena Aurea')
    + '<div class="cat-lista">'
    + catDelCapitulo(ev, c).map((p) => catEntrada(ev, p)).join('') + '</div>'
    + faltan.map((x) => '<p class="cat-aviso">La fuente no trae el comentario '
      + 'a ' + esc(x) + '.</p>').join('')
    + catPasa('Otros capítulos', cap(c - 1), cap(c + 1));
  colocaPosicion();
}

/** Los pasajes del evangelio de hoy. */
function catPintaHoy() {
  const hoy = catHoy();
  modoPanel('El evangelio de hoy');
  ponColor('neutro');
  E.catVuelta = { href: '#/catena/hoy', rot: 'El evangelio de hoy',
    son: new Set(hoy.reduce((s, h) => s.concat(h.ps.map((x) =>
      catRuta(x.ev, x.p))), [])) };
  vista.innerHTML = catAtras('#/catena', 'Catena Aurea')
    + (hoy.length ? hoy.map((h) => '<h2 class="devo-h cat-h">'
      + '<span class="cat-cita">' + esc(h.cita) + '</span><small>'
      + esc(h.cel) + '</small></h2><div class="cat-lista">'
      + h.ps.map((x) => catEntrada(x.ev, x.p)).join('') + '</div>').join('')
      : '<p class="aviso">No encuentro el evangelio de hoy. Búscalo por su '
        + 'capítulo.</p>')
    + hoy.comunes.map((t) => '<p class="cat-aviso">' + esc(t) + ': el '
      + 'evangelio se elige entre los del común. Búscalo por su capítulo.'
      + '</p>').join('');
  colocaPosicion();
}

/* Las citas de la Escritura que van entre paréntesis dentro del comentario
 * se apagan un punto y la voz no las dice, que en alto cortan la frase: van
 * con la marca de la rúbrica, que es lo que ella se salta. El texto no se
 * toca: lo que se lee en la página es, letra por letra, lo de los datos, y
 * por eso el corrector de erratas lo encuentra. */
const CAT_CITA = new RegExp('\\((?:(?:ver|[Cc]f\\.?) )?(?:(?:[1-4] )?'
  + '[A-ZÁÉÍÓÚ][a-zé]{0,5}\\.? \\d|\\d+,\\d|caps?\\.? |capítulos? \\d'
  + '|vv?\\. \\d)[^()]{0,60}\\)', 'g');

function catTexto(t) {
  return esc(t).replace(CAT_CITA, (m) => '<span class="rub cat-ref">' + m
    + '</span>');
}

const catParrafo = (t, cl) => '<p class="estrofa-h' + (cl ? ' ' + cl : '')
  + '"><span class="ln">' + catTexto(t) + '</span></p>';

/** El pasaje entero. Cada comentario es una caja de las que se dicen, con el
 *  nombre de su autor: así la voz pasa de uno a otro con sus mandos, y dice
 *  de quién es cada uno. */
function catCompone(ev, p, d) {
  const cajas = [];
  let caja = null;
  const abre = (cl, nombre, cab) => {
    caja = { cl: cl, nombre: nombre, cab: cab, ps: [] };
    cajas.push(caja);
  };
  const notas = [];
  const autores = new Set();
  for (const x of d.per[p[0]] || []) {
    const t = x[x.length - 1];
    if (x[0] === 'e') {
      if (!caja || caja.cl !== 'evangelio') {
        abre('evangelio', 'Evangelio', '<div class="sec-cab"><h2 class="rotulo">'
          + '<span class="vs">Evangelio</span> <span class="llano">'
          + esc(p[1]) + '</span></h2></div>');
      }
      caja.ps.push(catParrafo(t));
    } else if (x[0] === 'a') {
      const quien = d.autores[x[1]];
      autores.add(quien);
      abre('comentario', quien, '<h3 class="cat-autor">' + esc(quien)
        + (x[2] ? ' <small>' + esc(x[2]) + '</small>' : '') + '</h3>');
      caja.ps.push(catParrafo(t));
    } else if (x[0] === 'l') {
      // el versículo que se comenta a continuación, cuando la fuente lo dice
      abre('lema', 'Del evangelio', '');
      caja.ps.push(catParrafo(t));
    } else if (x[0] === 'n') {
      notas.push('<p>' + catTexto(t) + '</p>');
    } else {
      // sin autor: sigue lo del anterior, o es el hilo de santo Tomás
      if (!caja || caja.cl !== 'comentario') abre('comentario', 'Comentario', '');
      caja.ps.push(catParrafo(t));
    }
  }
  const pinta = (c) => '<section class="hora-sec prosa cat-sec cat-' + c.cl
    + '" data-cl="' + c.cl + '">' + c.cab + c.ps.join('') + '</section>';
  const hayEv = cajas.length && cajas[0].cl === 'evangelio';
  const n = autores.size;
  const cuenta = '<p class="cat-cuenta">' + catCuantos(p[4])
    + (n > 1 ? ' de ' + n + ' autores' : '') + '</p>';
  const html = (hayEv ? pinta(cajas[0]) : catEsPrefacio(p) ? ''
    : '<p class="cat-aviso">La fuente no imprime aquí el texto del '
      + 'evangelio, ' + esc(p[1]) + ': sólo sus comentarios.</p>')
    + cuenta + cajas.slice(hayEv ? 1 : 0).map(pinta).join('')
    + (notas.length ? '<div class="cat-notas">' + notas.join('') + '</div>' : '');
  return { html: html, secs: cajas.map((c) => ({ cl: c.cl, nombre: c.nombre })) };
}

/** Un pasaje, abierto. */
function catPintaPasaje(q, d) {
  const ev = q.ev;
  const p = q.p;
  modoPanel(catTitulo(ev, p));
  ponColor('neutro');
  $('#subtitulo-dia').textContent = 'Catena Aurea';
  const c = catCompone(ev, p, d);
  E.catPasaje = { ev: ev, i: q.i, p: p, secs: c.secs };
  // de vuelta, a la lista de donde se vino; pasando de uno a otro se puede
  // haber salido de ella, y entonces a la de su capítulo
  const v = E.catVuelta;
  const atras = v && v.son.has(catRuta(ev, p)) ? catAtras(v.href, v.rot)
    : catEsPrefacio(p) ? catAtras('#/catena/' + ev.k, 'Catena Aurea')
      : catAtras('#/catena/' + ev.k + '/' + p[2][0], ev.t + ' ' + p[2][0]);
  const otro = (n) => (ev.per[n]
    ? { href: catRuta(ev, ev.per[n]), t: catTitulo(ev, ev.per[n]) } : null);
  vista.innerHTML = atras + c.html
    + catPasa('Otros pasajes', otro(q.i - 1), otro(q.i + 1)) + catPie();
  $('#cab-zoom').innerHTML = botonVoz() + controlZoom();
  $('#cabecera').classList.add('con-mandos');
  cabeceraFija(true);
  colocaPosicion();
  vozTrasPintar();
}

async function verCatena(k, cual) {
  const ruta = location.hash;
  E.vista = 'catena';
  E.catPasaje = null;
  E.ultimaCatena = ruta;
  marcaBarra('catena');
  const espera = () => {
    modoPanel('Catena Aurea');
    ponColor('neutro');
    vista.innerHTML = '<p class="aviso cargando">Abriendo la Catena Aurea…</p>';
  };
  let q = null;
  let d = null;
  try {
    if (!E.catena) espera();
    await catCarga();
    q = E.catDe.get(k + '/' + cual) || null;
    if (q) {
      if (!E.catenaEv || !E.catenaEv[k]) espera();
      d = await catCargaEv(k);
    }
  } catch (err) {
    if (location.hash !== ruta) return;
    vista.innerHTML = '<p class="aviso">No he podido abrir la Catena Aurea ('
      + esc(err.message) + ').</p>';
    return;
  }
  if (location.hash !== ruta) return;       // se fue a otra parte mientras
  if (q) return catPintaPasaje(q, d);
  if (k === 'hoy') return catPintaHoy();
  const ev = catEv(k);
  const c = /^\d+$/.test(cual || '') ? +cual : 0;
  if (ev && c >= 1 && c <= ev.caps) return catPintaCapitulo(ev, c);
  catPintaPuerta(ev ? k : null);
}

/* ------------------------------------- desde el Evangelio de la misa
 *
 * Lo pidió el usuario el 2026-12-23: que en la Misa, tocando el Evangelio,
 * salgan los comentarios del pasaje que se lee, de manera discreta y fácil
 * de leer. Junto al rótulo del Evangelio va una puerta menuda, y tocarla
 * sube una hoja por encima de la misa, que se queda donde estaba: se lee, se
 * baja, y se sigue por el mismo renglón.
 *
 * La hoja enseña un pasaje cada vez —el Benedictus son doce, y la Pasión
 * veinte—, con su evangelio arriba, y una tira con los versículos para ir a
 * cualquiera. Se cierra tirando de ella hacia abajo, con la equis, tocando
 * fuera, con Escape o con el atrás del teléfono. */

/** La puerta. Va flotando a la derecha del rótulo, en su mismo renglón: no
 *  le quita sitio a la lectura ni se mete entre lo que se dice. */
function catPuerta(cita) {
  return '<button type="button" class="cat-puerta" data-cat-cita="' + esc(cita)
    + '" aria-haspopup="dialog" aria-label="Lo que dicen los Padres de '
    + esc(cita) + ', en la Catena Aurea">' + CAT_ICONO
    + '<span>Catena Aurea</span></button>';
}

let catH = null;        // la hoja abierta
let catSitio = null;    // por dónde se iba en la última, por si se vuelve

/** Lo que de una cita no trae la fuente. */
function catFaltanDe(cita) {
  const q = catTramos(cita);
  const n = (c, v) => c * 1000 + v;
  return (E.catena.faltan || []).filter((x) => {
    const f = catTramos(x);
    return q && f && f.s === q.s && f.tramos.some((a) => q.tramos.some((b) =>
      n(a[0], a[1]) <= n(b[2], b[3]) && n(a[2], a[3]) >= n(b[0], b[1])));
  });
}

async function catAbreHoja(cita) {
  if (catH) return;
  const el = document.createElement('div');
  el.className = 'cat-hoja';
  el.innerHTML = '<div class="cat-hoja-velo" data-cat="cierra"></div>'
    + '<section class="cat-hoja-caja" role="dialog" aria-modal="true" '
    + 'aria-labelledby="cat-hoja-t" tabindex="-1">'
    + '<header class="cat-hoja-cab"><span class="cat-hoja-asa" '
    + 'aria-hidden="true"></span><div class="cat-hoja-fila">'
    + '<div class="cat-hoja-tit"><h2 id="cat-hoja-t">' + esc(cita) + '</h2>'
    + '<p>Catena Aurea</p></div>' + controlZoom()
    + '<button type="button" class="cat-hoja-x" data-cat="cierra" '
    + 'aria-label="Cerrar los comentarios">' + ICONO.cerrar + '</button></div>'
    + '<nav class="cat-hoja-tira chips finos" aria-label="Los pasajes de este '
    + 'evangelio" hidden></nav></header>'
    + '<div class="cat-hoja-texto"><div class="cat-hoja-dentro">'
    + '<p class="aviso cargando">Abriendo los comentarios…</p></div></div>'
    + '</section>';
  const h = { el: el, cita: cita, ruta: location.hash, ps: [], i: 0,
    caja: el.querySelector('.cat-hoja-caja'),
    tira: el.querySelector('.cat-hoja-tira'),
    texto: el.querySelector('.cat-hoja-texto'),
    dentro: el.querySelector('.cat-hoja-dentro') };
  catH = h;
  document.body.appendChild(el);
  catEscuchaHoja(h);
  // una entrada más en la historia, con la misma dirección: así el atrás
  // del teléfono baja la hoja y no se va de la misa
  history.pushState({ catena: 1 }, '');
  h.caja.focus({ preventScroll: true });
  try {
    await catCarga();
    h.ps = catDeCita(cita);
    if (h.ps.length) h.d = await catCargaEv(h.ps[0].ev.k);
  } catch (err) {
    h.dentro.innerHTML = '<p class="aviso">No he podido abrir los comentarios ('
      + esc(err.message) + ').</p>';
    return;
  }
  if (catH !== h) return;                 // se cerró mientras cargaba
  if (!h.ps.length) {
    h.dentro.innerHTML = '<p class="aviso">La Catena Aurea no trae comentario '
      + 'a ' + esc(cita) + '.</p>';
    return;
  }
  // el versículo a secas si todos son del mismo capítulo, y si no, con él
  const caps = new Set(h.ps.reduce((s, x) => s.concat(x.p[2][0], x.p[2][2]), []));
  h.tira.innerHTML = h.ps.map((x, i) => {
    const r = x.p[1].slice(x.ev.s.length + 1);
    return '<button type="button" data-cat-i="' + i + '" aria-label="'
      + esc(x.p[1]) + '">' + esc(caps.size === 1 ? r.replace(/^\d+,/, '') : r)
      + '</button>';
  }).join('');
  h.tira.hidden = h.ps.length < 2;
  const s = catSitio && catSitio.cita === cita ? catSitio : null;
  catPonPasaje(s ? s.i : 0);
  if (s) h.texto.scrollTop = s.y;
}

/** Un pasaje de la hoja. `de` dice por qué lado entra, al pasar de uno a
 *  otro. */
function catPonPasaje(i, de) {
  const h = catH;
  const x = h && h.ps[i];
  if (!x) return;
  h.i = i;
  const otro = (n) => (h.ps[n]
    ? { href: catRuta(h.ps[n].ev, h.ps[n].p), t: h.ps[n].p[1] } : null);
  h.dentro.innerHTML = (i ? '' : catFaltanDe(h.cita).map((f) =>
    '<p class="cat-aviso">La fuente no trae el comentario a ' + esc(f)
    + '.</p>').join(''))
    + catCompone(x.ev, x.p, h.d).html
    + (h.ps.length > 1 ? catPasa('Otros pasajes', otro(i - 1), otro(i + 1)) : '')
    + '<p class="cat-hoja-mas"><a href="' + catRuta(x.ev, x.p) + '" '
    + 'data-cat="libro">Abrir en la Catena Aurea</a></p>';
  h.dentro.classList.remove('entra-izq', 'entra-der');
  if (de) {
    void h.dentro.offsetWidth;            // que la animación vuelva a empezar
    h.dentro.classList.add('entra-' + de);
  }
  h.texto.scrollTop = 0;
  h.tira.querySelectorAll('button').forEach((b, j) => {
    b.classList.toggle('sel', j === i);
    if (j === i) b.setAttribute('aria-current', 'true');
    else b.removeAttribute('aria-current');
  });
  // el elegido, al medio de la tira, sin mover nada más
  const b = h.tira.children[i];
  if (b) {
    h.tira.scrollTo({ behavior: de ? suave() : 'auto',
      left: b.offsetLeft - (h.tira.clientWidth - b.offsetWidth) / 2 });
  }
}

function catOtroPasaje(n) {
  if (catH && catH.ps[catH.i + n]) catPonPasaje(catH.i + n, n > 0 ? 'izq' : 'der');
}

/** Baja la hoja. `porAtras`, si la historia ya ha vuelto ella sola. */
function catCierraHoja(porAtras) {
  const h = catH;
  if (!h) return;
  catH = null;
  if (h.ps.length) catSitio = { cita: h.cita, i: h.i, y: h.texto.scrollTop };
  h.el.classList.add('sale');
  h.caja.style.transform = '';
  setTimeout(() => h.el.remove(), 260);
  if (!porAtras) history.back();
  // el foco vuelve a la puerta de donde se salió, que la misa puede haberse
  // repintado mientras
  const b = Array.prototype.find.call(vista.querySelectorAll('.cat-puerta'),
    (x) => x.dataset.catCita === h.cita);
  if (b) b.focus({ preventScroll: true });
}

/** Del pasaje de la hoja, a su página: allí se dice en alta voz y se sigue
 *  por lo que no se lee hoy. La vuelta, a la misa. */
function catAlLibro() {
  const h = catH;
  const x = h.ps[h.i];
  const misa = location.hash;
  catCierraHoja(true);
  E.catVuelta = { href: misa, rot: 'La misa',
    son: new Set(h.ps.map((y) => catRuta(y.ev, y.p))) };
  // en el sitio de la entrada de la hoja, para que el atrás no la encuentre
  location.replace(catRuta(x.ev, x.p));
}

/** Cambiar la letra en la hoja: el párrafo que se leía se queda donde
 *  estaba, como hace la página con el suyo. */
function catZoom(ev) {
  const h = catH;
  const arriba = h.texto.getBoundingClientRect().top;
  const p = Array.prototype.find.call(h.dentro.querySelectorAll('p, h3'),
    (x) => x.getBoundingClientRect().bottom > arriba + 4);
  const y = p && p.getBoundingClientRect().top;
  alTocarZoom(ev);
  if (p) h.texto.scrollTop += p.getBoundingClientRect().top - y;
}

function catEscuchaHoja(h) {
  h.el.addEventListener('click', (ev) => {
    if (catH !== h) return;
    if (ev.target.closest('[data-zoom]')) return catZoom(ev);
    const t = ev.target.closest('[data-cat]');
    if (t && t.dataset.cat === 'cierra') return catCierraHoja();
    if (t && t.dataset.cat === 'libro') { ev.preventDefault(); return catAlLibro(); }
    const c = ev.target.closest('[data-cat-i]');
    if (c) {
      const i = +c.dataset.catI;
      if (i !== h.i) catPonPasaje(i, i > h.i ? 'izq' : 'der');
      return;
    }
    const a = ev.target.closest('.devo-pasa a');
    if (a) {
      ev.preventDefault();
      catOtroPasaje(a.classList.contains('devo-pasa-luego') ? 1 : -1);
      h.caja.focus({ preventScroll: true });
    }
  });
  h.el.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') { ev.preventDefault(); return catCierraHoja(); }
    if (ev.key === 'ArrowRight') return catOtroPasaje(1);
    if (ev.key === 'ArrowLeft') return catOtroPasaje(-1);
    if (ev.key !== 'Tab') return;
    // el tabulador da la vuelta dentro de la hoja
    const xs = h.caja.querySelectorAll('button, a[href]');
    const fin = ev.shiftKey ? xs[0] : xs[xs.length - 1];
    const a = document.activeElement;
    if (a === fin || (ev.shiftKey && a === h.caja)) {
      ev.preventDefault();
      (ev.shiftKey ? xs[xs.length - 1] : xs[0]).focus();
    }
  });
  // lo que no es el texto no se desplaza, ni arrastra la misa de debajo
  const quieta = (ev) => {
    if (!ev.target.closest('.cat-hoja-texto, .cat-hoja-tira')) ev.preventDefault();
  };
  h.el.addEventListener('wheel', quieta, { passive: false });

  /* Los dedos. De la cabecera se tira hacia abajo para cerrarla; en el
   * texto, a los lados, se pasa de un pasaje a otro. Y nada de esto llega a
   * la página: allí un toque esconde los marcos de la misa. */
  let d = null;
  h.el.addEventListener('touchstart', (ev) => {
    ev.stopPropagation();
    d = null;
    if (ev.touches.length !== 1) return;
    const t = ev.touches[0];
    d = { x: t.clientX, y: t.clientY, t: Date.now(),
      cab: !!ev.target.closest('.cat-hoja-cab')
        && !ev.target.closest('.cat-hoja-tira'),
      texto: !!ev.target.closest('.cat-hoja-texto') };
  }, { passive: true });
  h.el.addEventListener('touchmove', (ev) => {
    ev.stopPropagation();
    quieta(ev);
    if (!d || !d.cab) return;
    const dy = Math.max(0, ev.touches[0].clientY - d.y);
    h.caja.style.transition = 'none';
    h.caja.style.transform = dy ? 'translateY(' + dy + 'px)' : '';
  }, { passive: false });
  const suelta = (ev) => {
    ev.stopPropagation();
    const o = d;
    d = null;
    h.caja.style.transition = '';
    if (!o || catH !== h) return;
    const t = ev.changedTouches[0];
    const dx = t.clientX - o.x;
    const dy = t.clientY - o.y;
    const ms = Date.now() - o.t;
    if (o.cab) {
      // o bien lejos, o bien de un tirón
      if (ev.type === 'touchend' && (dy > 110 || (dy > 35 && dy / ms > .5))) {
        catCierraHoja();
      } else {
        h.caja.style.transform = '';
      }
      return;
    }
    if (ev.type !== 'touchend' || !o.texto || E.cfg.gestos === 'no'
        || ms > 700) return;
    if (Math.abs(dx) < 65 || Math.abs(dx) < Math.abs(dy) * 1.8) return;
    catOtroPasaje(dx < 0 ? 1 : -1);
  };
  h.el.addEventListener('touchend', suelta, { passive: true });
  h.el.addEventListener('touchcancel', suelta, { passive: true });
}

vista.addEventListener('click', (ev) => {
  const b = ev.target.closest('.cat-puerta');
  if (b) catAbreHoja(b.dataset.catCita);
});

window.addEventListener('popstate', () => catCierraHoja(true));

/* --------------------------------------------------- montado encima */

const catAntes = {
  enruta: enruta,
  verPortada: verPortada,
  marcaBarra: marcaBarra,
  loQueSeLee: loQueSeLee,
  pintaLectura: pintaLectura,
  puedeRecargar: puedeRecargar
};

/* La lectura, y si es el Evangelio, con su puerta delante del rótulo; en el
 * bilingüe, delante del castellano, que es la lengua de los comentarios. */
pintaLectura = function (l, l2) {
  const h = catAntes.pintaLectura(l, l2);
  if (claseLectura(l) !== 'lect:evangelio' || !catTramos(l.c)) return h;
  const i = h.lastIndexOf('<h3 class="rubrica">');
  return i < 0 ? h : h.slice(0, i) + catPuerta(l.c) + h.slice(i);
};

/* Con la hoja abierta la app no se recarga sola, que se perdería el sitio. */
puedeRecargar = function () { return !catH && catAntes.puedeRecargar(); };

enruta = function () {
  // si se va a otra página, la hoja se baja; si es la misma que se vuelve a
  // pintar —al deshacer una errata—, se queda, y con el texto al día
  if (catH && location.hash !== catH.ruta) catCierraHoja(true);
  if (catH && catH.d) {
    const y = catH.texto.scrollTop;
    catPonPasaje(catH.i);
    catH.texto.scrollTop = y;
  }
  const p = location.hash.slice(2).split('/').map(decodeURIComponent);
  if (p[0] !== 'catena') return catAntes.enruta();
  // lo mismo que hace enruta antes de mirar a dónde se va
  guardaPosicion();
  tomaSitioTrasRecargar();
  E.hoyAlPintar = hoyISO();
  E.claveVista = null;
  return verCatena(p[1], p[2]);
};

/** La tarjeta de la portada, detrás de la del Devocionario. */
function catPonTarjeta() {
  const devo = vista.querySelector('.portada-elige .tarjeta[href="#/oraciones"]');
  if (!devo || vista.querySelector('.cat-tarjeta')) return;
  devo.insertAdjacentHTML('afterend', '<a class="tarjeta cat-tarjeta" '
    + 'href="#/catena"><span class="tarjeta-icono">' + CAT_ICONO + '</span>'
    + '<span class="tarjeta-t">Catena Aurea</span>'
    + '<span class="tarjeta-p">Los cuatro evangelios comentados por los '
    + 'Padres de la Iglesia, reunidos por santo Tomás de Aquino</span></a>');
}

verPortada = function () {
  catAntes.verPortada();
  catPonTarjeta();
  // entrar otra vez desde Inicio es empezar, no volver a lo que se leía
  E.ultimaCatena = null;
};

/* El último hueco de la barra, el de Ajustes, es del libro en que se está:
 * del devocionario mientras se anda por él, y de la Catena mientras se anda
 * por ella. */
marcaBarra = function (cual) {
  catAntes.marcaBarra(cual);
  const b = $('#barra [data-ir="catena"]');
  if (cual === 'catena') {
    $('#barra [data-ir="devocionario"]').hidden = true;
    $('#barra [data-ir="ajustes"]').hidden = true;
    b.hidden = false;
  } else if (cual === 'devocionario' || cual === 'portada' || cual === 'ajustes') {
    b.hidden = true;
  }
};

loQueSeLee = function () {
  if (E.vista === 'catena') {
    const x = E.catPasaje;
    return x ? { v: 'catena', k: 'c|' + x.ev.k + '|' + x.p[0], secs: x.secs,
      rot: 'Catena Aurea', nada: 'No hay nada que decir en este pasaje.' } : null;
  }
  return catAntes.loQueSeLee();
};

/* Su botón de la barra vuelve al pasaje que se dejó, y tocado estando dentro
 * lleva a Ajustes, cuyo hueco ocupa: como el del devocionario. */
document.addEventListener('click', (ev) => {
  if (!ev.target.closest('#barra [data-ir="catena"]')) return;
  ev.stopPropagation();
  location.hash = E.vista === 'catena' ? '#/ajustes'
    : E.ultimaCatena || '#/catena';
}, true);

/* El dedo pasa de un pasaje al siguiente, como en la Novena de un día a
 * otro, y se para en el primero y en el último del evangelio. */
let catDedo = null;
document.addEventListener('touchstart', (ev) => {
  catDedo = null;
  if (E.vista !== 'catena' || !E.catPasaje || ev.touches.length !== 1) return;
  if (ev.target.closest('#cabecera, #barra, #voz, a, button, input')) return;
  const t = ev.touches[0];
  catDedo = { x: t.clientX, y: t.clientY, t: Date.now() };
}, { passive: true });

document.addEventListener('touchend', (ev) => {
  const d = catDedo;
  catDedo = null;
  if (!d || E.cfg.gestos === 'no' || E.vista !== 'catena' || !E.catPasaje) return;
  const t = ev.changedTouches[0];
  const dx = t.clientX - d.x;
  const dy = t.clientY - d.y;
  if (Math.abs(dx) < 65 || Math.abs(dx) < Math.abs(dy) * 1.8) return;
  if (Date.now() - d.t > 700) return;
  const x = E.catPasaje;
  const p = x.ev.per[x.i + (dx < 0 ? 1 : -1)];
  if (!p) return;
  document.body.classList.remove('pantalla-limpia');
  E.entraDesde = dx < 0 ? 'izq' : 'der';
  location.hash = catRuta(x.ev, p);
}, { passive: true });

/* Si app.js llegó a pintar antes de que esto se cargara, se pone al día. Que
 * ya pintó lo dice `hoyAlPintar`, que lo pone `enruta`: `vista` trae un valor
 * desde el principio, y con el calendario sin cargar no hay qué pintar. */
if (E.hoyAlPintar) {
  if (location.hash.indexOf('#/catena') === 0 || E.vista === 'hoy') enruta();
  else if (E.vista === 'portada') catPonTarjeta();
}
