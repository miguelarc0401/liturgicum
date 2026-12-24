/* =========================================== el Kyriale
 *
 * Los cantos gregorianos con su partitura: el Ordinario de la Misa —las
 * dieciocho misas, la de difuntos y los seis credos— y el repertorio que se
 * canta alrededor de ella, las antífonas de la Virgen, los himnos, las
 * secuencias, las letanías. Los trajo el usuario el 2026-12-24 de Verbum
 * Gloriae; las misas y los credos que allí no están, `gb` en los datos, son
 * de GregoBase. Kyriale/src/ los baja y los pasa a datos/kyriale.json.
 *
 * La partitura no es una imagen: viene en GABC, que es la notación cuadrada
 * escrita en letras, y se dibuja aquí con exsurge (exsurge/, licencia MIT)
 * al ancho que haya y al cuerpo de letra que se tenga puesto. Así en el
 * teléfono se lee sin acercarla, girándolo se vuelve a repartir en
 * renglones, y sobre papel oscuro va en claro. exsurge pesa 300 kB y se
 * carga al abrir el primer canto.
 *
 *   #/kyriale                 lo de estos días, el Ordinario y el índice
 *   #/kyriale/c/<categoría>   los cantos de un tiempo o de una devoción
 *   #/kyriale/<canto>         un canto
 *
 * Va montado encima de app.js sin tocarlo, como catena.js, y detrás de ella:
 * reasigna `enruta`, `verPortada`, `marcaBarra` y `loQueSeLee`. Lo que
 * cambia el cuerpo o la letra lo ve `kyVigila`, que vuelve a dibujar.
 * Las fechas las pone parvo.js (`pvMarcas`, `pvAntifonaDe`).
 */

/* un neuma: el podatus con su plica, sobre dos líneas del tetragrama */
const KY_ICONO = svg('<path d="M3 7.5h18M3 16.5h18"/>'
  + '<path d="M7.2 14.7h4v3.6h-4zM11.2 9.2h4v3.6h-4z"/><path d="M11.2 11v5.5"/>');

/* ---------------------------------------------------------- los datos */

let kyPidiendo = null;
async function kyCarga() {
  if (E.kyriale) return;
  if (!kyPidiendo) {
    kyPidiendo = json('kyriale.json').finally(() => { kyPidiendo = null; });
  }
  const d = await kyPidiendo;
  E.kyDe = new Map();
  for (const c of d.cantos) {
    // por lo que se busca: el título, para qué es y cómo empieza
    c._q = plano([c.t, c.sub || '', (c.et || []).join(' '),
      (c.misa || []).map((x) => x.t).join(' '),
      ((c.la || [])[0] || '').slice(0, 90)].join(' '))
      .replace(/[_{}[\]]/g, '');
    E.kyDe.set(c.k, c);
  }
  E.kyriale = d;
}

let kyMotor = null;
function kyCargaMotor() {
  if (window.exsurge) return Promise.resolve();
  if (!kyMotor) {
    kyMotor = new Promise((bien, mal) => {
      const s = document.createElement('script');
      s.src = 'exsurge/exsurge.min.js';
      s.onload = () => bien();
      s.onerror = () => {
        kyMotor = null;                    // que se pueda volver a intentar
        s.remove();
        mal(new Error('no está lo que dibuja la partitura'));
      };
      document.head.appendChild(s);
    });
  }
  return kyMotor;
}

const KY_ROMANO = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
const kyCat = (k) => E.kyriale.cats.find((c) => c[0] === k);
const kyDeCat = (k) => E.kyriale.cantos.filter((c) => c.cats.includes(k));
const KY_ORDINARIO = ['misas', 'credos', 'aspersion'];
const kyRuta = (c) => '#/kyriale/' + c.k;
const kyCuantos = (n) => n + (n === 1 ? ' canto' : ' cantos');

/* -------------------------------------------------- lo de estos días */

/* Las antífonas mayores, cada una en su día. */
const KY_OES = { '12-17': 'o-sapientia-et-magnificat',
  '12-18': 'o-adonai-et-magnificat', '12-19': 'o-radix-jesse-et-magnificat',
  '12-20': 'o-clavis-david-et-magnificat', '12-21': 'o-oriens-et-magnificat',
  '12-22': 'o-rex-gentium-et-magnificat', '12-23': 'o-emmanuel-et-magnificat' };
/* La de la Virgen que se canta tras las Completas, según el tiempo. */
const KY_MARIANAS = { alma: ['alma-redemptoris-mater-simple',
  'alma-redemptoris-mater-solemne'], ave: ['ave-regina-caelorum-simple',
  'ave-regina-caelorum-solemne'], regina: ['regina-caeli-simple',
  'regina-caeli-solemne'], salve: ['salve-regina-simple',
  'salve-regina-solemne'] };

/** El tiempo de una fecha, por el calendario de hoy, y la carpeta de cantos
 *  que le toca. Las dos semanas de antes de Pascua son las de Pasión, que
 *  también tienen la suya; y en el tiempo ordinario, los días que la tienen:
 *  la Trinidad, el Corpus hasta el Corazón de Jesús, Cristo Rey. */
function kyTiempo(iso) {
  const m = pvMarcas(iso);
  const p = (n) => suma(m.pascua, n);
  const adv1 = suma(m.sabAdv, 1);
  const enero = m.y + '-01-0';
  // el Bautismo del Señor, el domingo después del 6 de enero
  const baut = suma(enero + '7', (7 - pvDiaSem(enero + '7')) % 7);
  const es = (a, b) => iso >= a && iso <= b;
  if (es(adv1, m.y + '-12-24')) return ['Adviento', ['tiempo-adviento']];
  if (iso > m.y + '-12-24' || iso <= baut) return ['Navidad', ['tiempo-navidad']];
  if (es(p(-46), p(-15))) return ['Cuaresma', ['tiempo-cuaresma']];
  if (es(p(-14), p(-1))) {
    return ['Pasión', ['tiempo-pasion', 'tiempo-cuaresma']];
  }
  if (es(p(0), p(38))) return ['Pascua', ['tiempo-pascua']];
  if (es(p(39), p(48))) {
    return ['La Ascensión', ['en-honor-de-la-ascension-de-n-s-j-c',
      'tiempo-pascua']];
  }
  if (es(p(49), p(55))) return ['Pentecostés', ['tiempo-pentecostes']];
  if (es(p(56), p(59))) {
    return ['La Santísima Trinidad', ['en-honor-de-la-santisima-trinidad']];
  }
  if (es(p(60), p(66))) {
    return ['El Corpus', ['honor-santisimo-sacramento']];
  }
  if (es(p(67), p(74))) {
    return ['El Sagrado Corazón', ['en-honor-del-sagrado-corazon-de-jesus']];
  }
  if (es(suma(adv1, -7), suma(adv1, -1))) {
    return ['Cristo Rey', ['en-honor-de-cristo-rey']];
  }
  return ['', []];
}

/* ---------------------------------------------------- lo que se pinta */

/** El renglón de un canto en una lista: cómo se llama, qué es y en qué modo
 *  va, que es lo primero que mira quien lo canta. */
function kyFila(c) {
  const p = c.sub || (c.misa ? c.misa.map((x) =>
    x.t.replace(/ [IVX]+$/, '')).join(', ') : '');
  return '<a class="ky-entrada" href="' + kyRuta(c) + '">'
    + '<span class="ky-entrada-t">' + esc(c.t) + '</span>'
    + (c.m ? '<span class="ky-entrada-m" aria-label="modo ' + KY_ROMANO[c.m]
      + '">' + KY_ROMANO[c.m] + '</span>' : '')
    + (p ? '<span class="ky-entrada-p">' + esc(p) + '</span>' : '') + '</a>';
}

const kyLista = (cs) => '<div class="ky-lista">' + cs.map(kyFila).join('')
  + '</div>';

const kyAtras = (href, rot) => '<a class="pv-atras" href="' + href + '">'
  + ICONO.izq + esc(rot) + '</a>';

/** La portada del libro. */
function kyPintaPuerta() {
  modoPanel('Kyriale');
  ponColor('neutro');
  const hoy = hoyISO();
  const [tiempo, cats] = kyTiempo(hoy);
  const van = [KY_OES[hoy.slice(5)]]
    .concat(KY_MARIANAS[pvAntifonaDe(hoy, 'completas')] || [])
    .map((k) => E.kyDe.get(k)).filter(Boolean);
  const entrada = (k) => {
    const n = kyDeCat(k).length;
    return n ? devoEntrada('#/kyriale/c/' + k, kyCat(k)[1], '', n) : '';
  };
  const cs = E.kyriale.cats.map((c) => c[0])
    .filter((k) => !KY_ORDINARIO.includes(k));
  const tiempos = ['adviento', 'navidad', 'septuagesima', 'cuaresma', 'pasion',
    'pascua', 'pentecostes'].map((x) => 'tiempo-' + x).filter((k) => kyCat(k));
  const vuelta = { href: '#/kyriale', rot: 'Kyriale', ks: van.map((c) => c.k) };
  const portada = '<p class="devo-lede">El canto gregoriano de la Iglesia con '
    + 'su partitura, su latín y su castellano: '
    + kyCuantos(E.kyriale.cantos.length) + '.</p>'
    + '<h2 class="devo-h">Para estos días<small>' + esc(tiempo
      || 'la antífona de la Virgen') + '</small></h2>'
    + kyLista(van) + cats.map(entrada).join('')
    + '<h2 class="devo-h">Ordinario de la Misa</h2>'
    + KY_ORDINARIO.map(entrada).join('')
    + '<h2 class="devo-h">Por el tiempo</h2>' + tiempos.map(entrada).join('')
    + '<h2 class="devo-h">Por lo que se canta</h2>'
    + cs.filter((k) => !tiempos.includes(k)).map(entrada).join('')
    + kyPie();
  vista.innerHTML = '<div class="devo-busca">' + ICONO.buscar
    + '<input class="campo" id="ky-q" type="search" placeholder="Buscar un '
    + 'canto: Salve, himno, comunión…" aria-label="Buscar un canto" '
    + 'autocomplete="off"></div><div id="ky-res">' + portada + '</div>';
  const campo = $('#ky-q');
  const busca = () => {
    E.kyQ = campo.value;
    const q = plano(campo.value.trim()).split(/\s+/).filter(Boolean);
    const caja = $('#ky-res');
    E.kyVuelta = vuelta;
    if (q.join('').length < 2) {
      caja.innerHTML = portada;
      return;
    }
    const hay = E.kyriale.cantos.filter((c) => q.every((x) => c._q.includes(x)));
    caja.innerHTML = hay.length
      ? '<p class="devo-cuenta">' + kyCuantos(hay.length) + '</p>' + kyLista(hay)
      : '<p class="aviso">Ningún canto se llama así. Se busca por el título, '
        + 'por cómo empieza en latín o por lo que es: «himno», «ofertorio», '
        + '«pascua».</p>';
    E.kyVuelta = { href: '#/kyriale', rot: 'La búsqueda', ks: hay.map((c) => c.k) };
  };
  campo.addEventListener('input', busca);
  E.kyVuelta = vuelta;
  if (E.kyQ) { campo.value = E.kyQ; busca(); }
  colocaPosicion();
}

/** Los cantos de una categoría. */
function kyPintaCat(k) {
  const cs = kyDeCat(k);
  const t = kyCat(k)[1];
  modoPanel(t);
  ponColor('neutro');
  $('#subtitulo-dia').textContent = kyCuantos(cs.length);
  E.kyVuelta = { href: '#/kyriale/c/' + k, rot: t, ks: cs.map((c) => c.k) };
  vista.innerHTML = kyAtras('#/kyriale', 'Kyriale')
    + (k === 'misas' ? '<p class="devo-lede">Los días son los que dice el '
      + '<i>Liber Usualis</i> de 1961, con los grados de entonces. El mismo '
      + 'Kyriale deja cantar en una misa lo de otra, menos lo de las ferias.</p>'
      : '') + kyLista(cs);
  colocaPosicion();
}

/** De quién es lo que se ve: de Verbum Gloriae, o la partitura de GregoBase
 *  y los textos de allí; en la portada, las dos cosas. */
function kyPie(c) {
  const fuera = (href, t) => '<a href="' + esc(href) + '" target="_blank" '
    + 'rel="noopener">' + t + '</a>';
  const vg = fuera(E.kyriale.sitio, 'Verbum Gloriae');
  const gb = fuera('https://gregobase.net/', 'GregoBase');
  return '<p class="ky-pie">' + (c && c.gb
    ? 'Partituras de ' + gb + ', de dominio público; textos de ' + vg + ', '
      + 'con licencia copyleft.'
    : 'Cantos, textos y transcripciones de ' + vg + ', que los publica con '
      + 'licencia copyleft.' + (c ? '' : ' Las misas y los credos que allí no '
      + 'están, de ' + gb + ', de dominio público.')) + '</p>';
}

/* Las tres marcas del texto: _rúbrica_, {cursiva} y [negrita]. En los versos
 * de un salmo, la cursiva y la negrita son las sílabas de la cadencia. */
function kyMarcas(t, latin) {
  return esc(latin ? tx(t) : t).replace(/_([^_]+)_/g, '<span class="rub">$1</span>')
    .replace(/\{([^}]+)\}/g, '<i>$1</i>').replace(/\[([^\]]+)\]/g, '<b>$1</b>');
}

const kyParrafo = (t, latin) => '<p class="estrofa-h">' + t.split('\n')
  .map((l) => '<span class="ln">' + kyMarcas(l, latin) + '</span>').join('')
  + '</p>';

/** El castellano y el latín de un canto. En pantalla ancha van en dos
 *  columnas, y si tienen los mismos párrafos, cada uno frente al suyo; en el
 *  teléfono, primero el castellano, que el latín está en la partitura. */
function kyTextos(x) {
  const la = x.la || [];
  const es = x.es || [];
  const col = (rot, ps, latin) => '<div class="ky-col"'
    + (latin ? ' lang="la"' : ' lang="es"') + '><h3 class="ky-rot">' + rot
    + '</h3>' + ps.map((p) => kyParrafo(p, latin)).join('') + '</div>';
  const cols = es.map(([n, ps]) => col('Castellano' + (n ? ' <small>'
    + esc(n.toLowerCase()) + '</small>' : ''), ps, false));
  if (la.length) cols.push(col('Latín', la, true));
  if (!cols.length) return '';
  return '<section class="hora-sec en-verso ky-textos' + (cols.length > 1
    ? ' ky-dos' : '') + '">' + cols.join('') + '</section>';
}

/** La partitura, y entre una y otra los versos que se cantan igual. */
function kyPartes(ps, quien) {
  return ps.map((p, i) => (Array.isArray(p)
    ? '<section class="hora-sec en-verso ky-versos" lang="la">'
      + p.map((t) => kyParrafo(t, true)).join('') + '</section>'
    : '<div class="ky-partitura" data-ky="' + i + '" role="img" '
      + 'aria-label="Partitura de ' + esc(quien) + '"></div>')).join('');
}

function kyDatos(x) {
  const uso = (x.uso || []).map((t) => {
    const m = /^([^:]+):\s*(.*)$/.exec(t);
    return m ? '<p><b>' + esc(m[1]) + '</b> ' + esc(m[2]) + '</p>'
      : '<p>' + esc(t) + '</p>';
  }).join('');
  const nota = (x.nota || []).map((t) => '<p>' + esc(t) + '</p>').join('');
  const lib = (x.libros || []).length ? '<p><b>De los libros</b> '
    + esc(x.libros.join('; ')) + '.</p>' : '';
  const h = nota + uso + lib;
  return h ? '<div class="ky-datos">' + h + '</div>' : '';
}

/** Un canto, abierto; y una misa, que son cinco. */
function kyPintaCanto(c) {
  const v = E.kyVuelta && E.kyVuelta.ks.includes(c.k) ? E.kyVuelta
    : { href: '#/kyriale/c/' + c.cats[0], rot: kyCat(c.cats[0])[1],
      ks: kyDeCat(c.cats[0]).map((x) => x.k) };
  E.kyVuelta = v;
  modoPanel(c.t);
  ponColor('neutro');
  $('#subtitulo-dia').textContent = [c.sub, c.m ? 'modo ' + KY_ROMANO[c.m] : '']
    .filter(Boolean).join(' · ') || 'Ordinario de la Misa';
  E.kyCanto = c;
  const piezas = c.misa || [c];
  const i = v.ks.indexOf(c.k);
  const otro = (n) => {
    const x = v.ks[n] && E.kyDe.get(v.ks[n]);
    return x ? { href: kyRuta(x), t: x.t } : null;
  };
  vista.innerHTML = kyAtras(v.href, v.rot)
    + (c.misa ? '<nav class="ky-saltos chips finos" aria-label="Los cantos de '
      + 'esta misa">' + c.misa.map((x, n) => '<button type="button" '
      + 'data-ky-ir="' + n + '">' + esc(x.t.replace(/ [IVX]+$/, '').replace(' missa est', ''))
      + '</button>').join('') + '</nav>' : '')
    + piezas.map((x, n) => '<article class="ky-canto" data-ky-pieza="' + n
      + '">' + (c.misa ? '<h2 class="devo-h ky-h">' + esc(x.t)
        + (x.m ? '<small>modo ' + KY_ROMANO[x.m] + '</small>' : '') + '</h2>' : '')
      + kyPartes(x.p, x.t) + kyTextos(x) + kyDatos(x) + '</article>').join('')
    + (c.gb ? '' : '<p class="ky-oir"><a href="' + esc(E.kyriale.sitio)
      + 'project/' + esc(c.k) + '/" target="_blank" rel="noopener">Oír la '
      + 'grabación en Verbum Gloriae</a></p>')
    + catPasa('Otros cantos', otro(i - 1), otro(i + 1)) + kyPie(c);
  $('#cab-zoom').innerHTML = controlZoom();
  $('#cabecera').classList.add('con-mandos');
  cabeceraFija(true);
  kyDibujaTodo();
  colocaPosicion();
  kyVigila();
}

/* ------------------------------------------------------- la partitura */

/** Una partitura, en SVG, para ese ancho y ese cuerpo de letra. Las medidas
 *  guardan la proporción de los libros de Solesmes: el espacio entre líneas,
 *  algo menos de media letra. */
function kySvg(p, ancho, cuerpo, familia) {
  const X = window.exsurge;
  const c = new X.ChantContext();
  c.setFont(familia, cuerpo);
  c.setGlyphScaling(cuerpo / 16 * 0.0625);
  c.setRubricColor('var(--rubrica)');
  // el color, el del texto de la página: así vale para los dos papeles
  c.textColor = c.neumeLineColor = c.dividerLineColor = 'currentColor';
  c.staffLineColor = 'var(--ky-linea)';
  for (const k of Object.keys(c.textStyles)) c.textStyles[k].color = 'currentColor';
  c.textStyles.annotation.size = cuerpo * .72;
  c.textStyles.al.size = cuerpo * .8;
  // ℣ y ℟, de la letra que se tenga, que la suya no la trae la app
  c.specialCharProperties = { 'font-family': familia, fill: 'var(--rubrica)' };
  c.specialCharMap = { '℣': '℣', '℟': '℟', V: '℣', R: '℟', '+': '†', '*': '*' };
  const m = X.Gabc.createMappingsFromSource(c, p.g);
  const s = new X.ChantScore(c, m, !p.s);
  if (p.a && !p.s) {
    s.annotation = p.a.length > 1 ? new X.Annotations(c, ...p.a.slice(0, 2))
      : new X.Annotation(c, p.a[0]);
  }
  s.performLayout(c);
  s.layoutChantLines(c, ancho);
  return s.createSvg(c);
}

/** Dibuja las partituras de la página, o las vuelve a dibujar. */
function kyDibujaTodo() {
  const c = E.kyCanto;
  if (!c || !window.exsurge) return;
  for (const art of vista.querySelectorAll('.ky-canto')) {
    const ps = (c.misa || [c])[+art.dataset.kyPieza].p;
    for (const el of art.querySelectorAll('.ky-partitura')) {
      const st = getComputedStyle(el);
      const ancho = Math.floor(el.clientWidth);
      const cuerpo = parseFloat(st.fontSize);
      if (!ancho) continue;
      try {
        el.innerHTML = kySvg(ps[+el.dataset.ky], ancho, cuerpo, st.fontFamily);
      } catch (err) {
        el.innerHTML = '<p class="aviso">No he podido dibujar esta partitura ('
          + esc(err.message) + ').</p>';
      }
      el.dataset.kyAncho = ancho + '|' + cuerpo + '|' + st.fontFamily;
    }
  }
}

/** Por dónde se va de la página: qué partitura o qué párrafo asoma bajo la
 *  cabecera, y cuánto de él ha pasado ya. En una partitura larga no basta
 *  con saber cuál es: al cambiar de cuerpo cambian todos sus renglones. */
function kyAncla() {
  const cab = $('#cabecera').getBoundingClientRect().bottom;
  const arriba = document.body.classList.contains('cab-fija')
    ? Math.max(0, cab) : 0;
  for (const el of vista.querySelectorAll('.ky-partitura, .estrofa-h, .ky-datos')) {
    const r = el.getBoundingClientRect();
    if (r.bottom > arriba + 4) {
      return { el: el, arriba: arriba,
        pasado: Math.max(0, arriba - r.top) / (r.height || 1),
        falta: Math.max(0, r.top - arriba) };
    }
  }
  return null;
}

function kyRepon(a) {
  if (!a || !a.el.isConnected) return;
  const r = a.el.getBoundingClientRect();
  window.scrollBy(0, r.top + a.pasado * r.height - a.arriba - a.falta);
}

/** ¿Hay alguna dibujada para otro ancho, otra letra u otro cuerpo? */
function kyHaCambiado() {
  return Array.prototype.some.call(vista.querySelectorAll('.ky-partitura'),
    (el) => {
      const st = getComputedStyle(el);
      return el.dataset.kyAncho !== undefined && el.clientWidth
        && el.dataset.kyAncho !== Math.floor(el.clientWidth) + '|'
          + parseFloat(st.fontSize) + '|' + st.fontFamily;
    });
}

let kyOjo = null;
/** El teléfono que se gira, la ventana que se ensancha: otra vez a renglones.
 *  Y si la letra de la app todavía venía de camino al dibujar, cuando llega,
 *  que las sílabas se colocan por lo que mide cada una. */
function kyVigila() {
  if (kyOjo) kyOjo.disconnect();
  const c = E.kyCanto;
  let y = null;
  kyOjo = new ResizeObserver(() => {
    if (E.vista !== 'kyriale' || E.kyCanto !== c || !kyHaCambiado()) return;
    y = y || kyAncla();
    kyDibujaTodo();
    kyRepon(y);
    y = null;
  });
  kyOjo.observe(vista);
  if (document.fonts && document.fonts.status !== 'loaded') {
    document.fonts.ready.then(() => {
      if (E.vista !== 'kyriale' || E.kyCanto !== c) return;
      const a = kyAncla();
      kyDibujaTodo();
      kyRepon(a);
    });
  }
}

/* Las dos aes de la cabecera agrandan la partitura con la letra. app.js
 * cambia el cuerpo al oír el toque; antes de que lo haga se toma nota de por
 * dónde se iba, y en cuanto lo ha hecho se dibuja y se vuelve ahí, antes de
 * que la pantalla se pinte. */
$('#cab-zoom').addEventListener('click', (ev) => {
  if (E.vista !== 'kyriale' || !ev.target.closest('[data-zoom]')) return;
  const a = kyAncla();
  requestAnimationFrame(() => {
    if (E.vista !== 'kyriale') return;
    kyDibujaTodo();
    kyRepon(a);
  });
}, true);

/* ------------------------------------------------------------ la vista */

async function verKyriale(que, cual) {
  const ruta = location.hash;
  E.vista = 'kyriale';
  E.kyCanto = null;
  E.ultimaKyriale = ruta;
  marcaBarra('kyriale');
  let c = null;
  try {
    if (!E.kyriale) {
      modoPanel('Kyriale');
      ponColor('neutro');
      vista.innerHTML = '<p class="aviso cargando">Abriendo el Kyriale…</p>';
    }
    await kyCarga();
    c = E.kyDe.get(que) || null;
    if (c && !window.exsurge) await kyCargaMotor();
  } catch (err) {
    if (location.hash !== ruta) return;
    vista.innerHTML = '<p class="aviso">No he podido abrir el Kyriale ('
      + esc(err.message) + ').</p>';
    return;
  }
  if (location.hash !== ruta) return;       // se fue a otra parte mientras
  if (c) return kyPintaCanto(c);
  if (que === 'c' && cual && kyCat(cual)) return kyPintaCat(cual);
  kyPintaPuerta();
}

vista.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-ky-ir]');
  if (!b) return;
  const x = vista.querySelector('[data-ky-pieza="' + b.dataset.kyIr + '"]');
  if (x) x.scrollIntoView({ block: 'start', behavior: suave() });
});

/* --------------------------------------------------- montado encima */

const kyAntes = {
  enruta: enruta,
  verPortada: verPortada,
  marcaBarra: marcaBarra,
  loQueSeLee: loQueSeLee
};

enruta = function () {
  const p = location.hash.slice(2).split('/').map(decodeURIComponent);
  if (p[0] !== 'kyriale') return kyAntes.enruta();
  // lo mismo que hace enruta antes de mirar a dónde se va
  guardaPosicion();
  tomaSitioTrasRecargar();
  E.hoyAlPintar = hoyISO();
  E.claveVista = null;
  return verKyriale(p[1], p[2]);
};

/** La tarjeta de la portada, detrás de la de la Catena Aurea. */
function kyPonTarjeta() {
  const x = vista.querySelector('.portada-elige .cat-tarjeta');
  if (!x || vista.querySelector('.ky-tarjeta')) return;
  x.insertAdjacentHTML('afterend', '<a class="tarjeta ky-tarjeta" '
    + 'href="#/kyriale"><span class="tarjeta-icono">' + KY_ICONO + '</span>'
    + '<span class="tarjeta-t">Kyriale</span>'
    + '<span class="tarjeta-p">El canto gregoriano con su partitura: el '
    + 'Ordinario de la Misa, himnos, antífonas y secuencias</span></a>');
}

verPortada = function () {
  kyAntes.verPortada();
  kyPonTarjeta();
  // entrar otra vez desde Inicio es empezar, no volver a lo que se cantaba
  E.ultimaKyriale = null;
  E.kyQ = '';
};

/* El último hueco de la barra es del libro en que se está. */
marcaBarra = function (cual) {
  kyAntes.marcaBarra(cual);
  const b = $('#barra [data-ir="kyriale"]');
  if (cual === 'kyriale') {
    for (const x of ['devocionario', 'catena', 'ajustes']) {
      $('#barra [data-ir="' + x + '"]').hidden = true;
    }
    b.hidden = false;
  } else if (['devocionario', 'catena', 'portada', 'ajustes'].includes(cual)) {
    b.hidden = true;
  }
};

/* Lo cantado no lo dice la voz: no hay nada que leer en alto. */
loQueSeLee = function () {
  return E.vista === 'kyriale' ? null : kyAntes.loQueSeLee();
};

/* Su botón de la barra vuelve al canto que se dejó, y tocado estando dentro
 * lleva a Ajustes, cuyo hueco ocupa: como el de la Catena. */
document.addEventListener('click', (ev) => {
  if (!ev.target.closest('#barra [data-ir="kyriale"]')) return;
  ev.stopPropagation();
  location.hash = E.vista === 'kyriale' ? '#/ajustes'
    : E.ultimaKyriale || '#/kyriale';
}, true);

/* El dedo pasa de un canto al siguiente de la lista de donde se vino. */
let kyDedo = null;
document.addEventListener('touchstart', (ev) => {
  kyDedo = null;
  if (E.vista !== 'kyriale' || !E.kyCanto || ev.touches.length !== 1) return;
  if (ev.target.closest('#cabecera, #barra, #voz, .ky-saltos, a, button, input')) {
    return;
  }
  const t = ev.touches[0];
  kyDedo = { x: t.clientX, y: t.clientY, t: Date.now() };
}, { passive: true });

document.addEventListener('touchend', (ev) => {
  const d = kyDedo;
  kyDedo = null;
  if (!d || E.cfg.gestos === 'no' || E.vista !== 'kyriale' || !E.kyCanto) return;
  const t = ev.changedTouches[0];
  const dx = t.clientX - d.x;
  const dy = t.clientY - d.y;
  if (Math.abs(dx) < 65 || Math.abs(dx) < Math.abs(dy) * 1.8) return;
  if (Date.now() - d.t > 700) return;
  const ks = E.kyVuelta.ks;
  const k = ks[ks.indexOf(E.kyCanto.k) + (dx < 0 ? 1 : -1)];
  if (!k) return;
  document.body.classList.remove('pantalla-limpia');
  E.entraDesde = dx < 0 ? 'izq' : 'der';
  location.hash = '#/kyriale/' + k;
}, { passive: true });

/* Si app.js llegó a pintar antes de que esto se cargara, se pone al día. */
if (E.hoyAlPintar) {
  if (location.hash.indexOf('#/kyriale') === 0) enruta();
  else if (E.vista === 'portada') kyPonTarjeta();
}
