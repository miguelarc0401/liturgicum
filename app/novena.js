/* =========================================== la Novena de Aguinaldos
 *
 * La novena que se reza del 16 al 24 de diciembre, del cuadernillo en PDF
 * que trajo el usuario el 2026-12-16 (Enchiridion/src/novena.py la pasa a
 * datos/novena.json, con las erratas del cuadernillo corregidas y
 * nombradas allí).
 *
 * El cuadernillo da las oraciones de todos los días una vez, las nueve
 * consideraciones aparte y los villancicos al final; quien la reza va y
 * viene por las páginas. Aquí cada día sale entero, en el orden en que se
 * reza —el que dio el usuario, que el cuadernillo no trae—:
 *
 *   oración para todos los días (y tres Glorias)
 *   la consideración del día
 *   oración a la Santísima Virgen (y las avemarías)
 *   oración a san José (Padrenuestro, Avemaría y Gloria)
 *   los gozos, con su estribillo
 *   oración al Niño Jesús
 *   los villancicos, plegados: se cantan los que se quieran
 *
 * El día lo da la fecha: el 16 de diciembre es el primero y el 24 el
 * noveno; fuera de esos días se abre en el primero. Arriba, la tira de los
 * nueve días, y la fecha con sus flechas pasa de un día a otro.
 *
 * Va montado encima de app.js sin tocarlo, como parvo.js: reasigna
 * `verDevocionario`, `cargaDevocionario`, `loQueSeLee` y `conCarril`, y
 * recoge antes que app.js las flechas de la fecha, «Hoy» y la tira. Se
 * carga después de parvo.js, así que envuelve también al Parvo.
 */

const NV_ID = 'novena-aguinaldos';
const NV_ORDINAL = ['primero', 'segundo', 'tercero', 'cuarto', 'quinto',
  'sexto', 'séptimo', 'octavo', 'noveno'];

/* -------------------------------------------------------- los datos */

let nvPidiendo = null;
async function nvCarga() {
  if (E.novenaDatos) return;
  if (!nvPidiendo) {
    nvPidiendo = json('novena.json').catch((err) => {
      nvPidiendo = null;
      throw err;
    });
  }
  E.novenaDatos = await nvPidiendo;
}

/** Lo que se recuerda en el aparato: qué villancicos se dejaron abiertos. */
function nvCfg() {
  if (E.novenaCfg) return E.novenaCfg;
  let c = {};
  try { c = JSON.parse(localStorage.getItem('novena') || '{}') || {}; } catch (_) {}
  E.novenaCfg = { abre: c.abre && typeof c.abre === 'object' ? c.abre : {} };
  return E.novenaCfg;
}

function nvGuardaCfg() {
  try { localStorage.setItem('novena', JSON.stringify(E.novenaCfg)); } catch (_) {}
}

/* -------------------------------------------------------- las fechas */

/** El día de la novena que cae en `iso` (1 a 9), o 0 si no es de ella. */
function nvDiaDe(iso) {
  const md = (iso || '').slice(5);
  return md >= '12-16' && md <= '12-24' ? +md.slice(3) - 15 : 0;
}

/** El que se abre sin decir cuál: el de hoy, y fuera de sus días, el primero. */
function nvDiaPorOmision() { return nvDiaDe(hoyISO()) || 1; }

/** La fecha de un día de la novena, la de este año. */
function nvFecha(d) { return hoyISO().slice(0, 4) + '-12-' + (15 + d); }

function nvRuta(d) {
  return '#/oraciones/novena' + (d === nvDiaPorOmision() ? '' : '/' + d);
}

const nvNombreDia = (d) => 'Día ' + NV_ORDINAL[d - 1];

function nvActiva() {
  return E.vista === 'devocionario' && !!E.novena && !!E.novena.dia;
}

/* ---------------------------------------------------- lo que se pinta */

/** Un párrafo de los datos: prosa, rúbrica, estrofa o estribillo. La
 *  rúbrica va como en las Horas, `rub`, y la voz no la dice; el estribillo
 *  sí se dice, que lo dicen todos. */
function nvParrafo(par) {
  const [k, t] = par;
  if (k === 'r') {
    return '<p class="estrofa-h nv-r"><span class="ln solo-rub"><b class="rub">'
      + esc(t) + '</b></span></p>';
  }
  const cl = k === 'c' ? ' nv-coro' : k === 'e' ? ' nv-estrofa' : '';
  return '<p class="estrofa-h' + cl + '">' + t.split('\n').map((l) =>
    '<span class="ln">' + esc(l) + '</span>').join('') + '</p>';
}

function nvSeccion(cl, nombre, lt, verso, cuerpo) {
  return '<section class="hora-sec nv-sec ' + (verso ? 'en-verso' : 'prosa')
    + '" data-cl="' + cl + '"><div class="sec-cab"><h2 class="rotulo">'
    + '<span class="vs">' + esc(nombre) + '</span>'
    + (lt ? ' <span class="llano nv-lt">' + esc(lt) + '</span>' : '')
    + '</h2></div>' + cuerpo + '</section>';
}

/** Los villancicos, cada uno plegado bajo su título: se cantan los que se
 *  quieran, y lo plegado ni se ve ni lo dice la voz. Lo que se abre se
 *  queda abierto para los demás días. */
function nvVillancicos(vs) {
  const abre = nvCfg().abre;
  return vs.map((v) => {
    const k = plano(v.t);
    const a = !!abre[k];
    return '<div class="nv-vill"><button type="button" class="pliega nv-vill-cab" '
      + 'data-nv-vill="' + esc(k) + '" aria-expanded="' + a + '">'
      + '<span class="nv-vill-t">' + esc(v.t) + '</span>'
      + (v.a ? '<span class="nv-vill-a">' + esc(v.a) + '</span>' : '')
      + '</button><div class="cuerpo"' + (a ? '' : ' hidden') + '>'
      + v.ps.map(nvParrafo).join('') + '</div></div>';
  }).join('');
}

/** El día entero, en el orden en que se reza. `secs` es lo que el carril y
 *  la voz saben de cada sección. */
function nvCompone(d) {
  const D = E.novenaDatos;
  const P = D.partes;
  const dia = D.dias[d - 1];
  const secs = [];
  const out = [];
  const parte = (cl, p, nombre, lt) => {
    secs.push({ cl: cl, nombre: nombre || p.t });
    out.push(nvSeccion(cl, nombre || p.t, lt, !!p.v, p.ps.map(nvParrafo).join('')));
  };
  parte('todos', P.todos);
  parte('dia', dia, dia.t, nvNombreDia(d));
  parte('virgen', P.virgen);
  parte('jose', P.jose);
  parte('gozos', P.gozos, P.gozos.t, P.gozos.st);
  parte('nino', P.nino);
  secs.push({ cl: 'villancicos', nombre: 'Villancicos' });
  out.push(nvSeccion('villancicos', 'Villancicos', '', true,
    nvVillancicos(D.villancicos)));
  return { secs: secs, html: out.join('') };
}

function nvChips(d) {
  const f = $('#formularios');
  f.className = 'chips finos nv-dias';
  f.innerHTML = NV_ORDINAL.map((o, i) => '<button type="button" data-nv-dia="'
    + (i + 1) + '"' + (i + 1 === d ? ' class="sel"' : '') + ' aria-label="Día '
    + o + '">' + (i + 1 === d ? 'Día ' + (i + 1) : i + 1) + '</button>').join('');
}

/** El día de la novena. */
async function nvVer(d) {
  const ruta = location.hash;
  E.vista = 'devocionario';
  E.devoPieza = null;
  E.parvo = null;
  E.ultimaDevo = ruta;
  marcaBarra('devocionario');
  d = Math.min(9, Math.max(1, parseInt(d, 10) || nvDiaPorOmision()));
  E.novena = { dia: d, secciones: [] };
  const hoy = hoyISO();
  const iso = nvFecha(d);
  $('#cabecera').classList.remove('compacta', 'portada');
  limpiaCabExtra();
  // «Hoy» sólo lleva a algún sitio en los días de la novena
  marcaHoy(nvDiaDe(hoy) ? iso : hoy);
  ponFecha(iso);
  $('#celebraciones').innerHTML = '';
  ponColor('morado');                     // es Adviento
  $('#titulo-dia').textContent = nvNombreDia(d);
  $('#subtitulo-dia').textContent = 'Novena de Aguinaldos';
  const nota = nvDiaDe(hoy) ? '' : 'Se reza del 16 al 24 de diciembre, '
    + 'un día cada uno.';
  $('#nota-dia').textContent = nota;
  $('#nota-dia').style.display = nota ? '' : 'none';
  nvChips(d);
  if (!E.novenaDatos) vista.innerHTML = '<p class="aviso cargando">Abriendo la novena…</p>';
  try {
    await nvCarga();
  } catch (err) {
    vista.innerHTML = '<p class="aviso">No he podido abrir la novena ('
      + esc(err.message) + ').</p>';
    return;
  }
  if (location.hash !== ruta) return;       // se fue a otra parte mientras
  $('#cab-zoom').innerHTML = botonVoz() + controlZoom();
  nvPinta();
  cabeceraFija(true);
  colocaPosicion();
  vozTrasPintar();
}

function nvPinta() {
  const c = nvCompone(E.novena.dia);
  E.novena.secciones = c.secs;
  vista.innerHTML = '<a class="pv-atras" href="#/oraciones">' + ICONO.izq
    + 'Devocionario</a>' + c.html
    + '<p class="nv-pie">Del cuadernillo «Novena de Aguinaldos» (2016), con '
    + 'sus erratas corregidas.</p>';
  pintaCarril(E.novena);
}

/* ------------------------------------------- en el devocionario, una pieza
 * Para que salga donde se busca —en «El año litúrgico», en Adviento, junto
 * a la Pedida de posada; entre las novenas, en el buscador, en las
 * favoritas— entra en el libro como una pieza más, y abrirla lleva al día
 * que toca. Sólo en castellano: con la burbuja «Latín» no sale. */
function nvMeteEnElDevocionario() {
  const d = E.devoTodo;
  if (!d || d.piezas.some((p) => p.id === NV_ID)) return;
  const tes = 'Novena de Aguinaldos';
  const p = { id: NV_ID, src: 'novena', c: 'anio', s: 'Adviento', f: 'novena',
    tla: '', b: [], tes: tes, es: [[[[0, tes]]]],
    fes: { obra: 'Cuadernillo de 2016', oficial: false },
    k: plano([tes, 'novena de navidad aguinaldo gozos villancicos '
      + 'consideracion nino jesus dulce jesus mio ven a nuestras almas '
      + 'benignisimo dios'].join(' ')) };
  // al final de Adviento, después de la Pedida de posada
  let i = -1;
  d.piezas.forEach((x, j) => { if (x.c === 'anio' && x.s === 'Adviento') i = j; });
  if (i < 0) i = d.piezas.findIndex((x) => x.c === 'anio') - 1;
  if (i < -1) d.piezas.push(p);
  else d.piezas.splice(i + 1, 0, p);
  E.devoDe.set(NV_ID, p);
  devoAplica();
}

/** La puerta, en la portada del devocionario, sólo en sus nueve días. */
function nvPonPuerta() {
  const d = nvDiaDe(hoyISO());
  if (!d || vista.querySelector('.nv-puerta')) return;
  const t = document.createElement('div');
  t.innerHTML = '<a class="devo-destacada nv-puerta" href="#/oraciones/novena">'
    + '<span class="devo-destacada-ojo">Novena de Aguinaldos</span>'
    + '<span class="devo-destacada-t">' + esc(nvNombreDia(d)) + '</span>'
    + '<span class="devo-destacada-p">Las oraciones de cada día, la '
    + 'consideración de hoy, los gozos y los villancicos.</span>'
    + '<span class="devo-destacada-ir">' + ICONO.der + '</span></a>';
  const a = t.firstChild;
  // delante de la del Oficio Parvo, que está todo el año
  const pv = vista.querySelector('.pv-puerta');
  const res = $('#devo-res');
  const busca = vista.querySelector('.devo-busca');
  const lenguas = vista.querySelector('.devo-lenguas');
  if (pv) pv.before(a);
  else if (res) res.before(a);
  else if (busca) busca.after(a);
  else if (lenguas) lenguas.after(a);
  else vista.prepend(a);
}

/* --------------------------------------------------- montado encima */

const nvAntes = {
  verDevocionario: verDevocionario,
  cargaDevocionario: cargaDevocionario,
  loQueSeLee: loQueSeLee,
  conCarril: conCarril
};

verDevocionario = async function (que, cual, mas) {
  if (que === 'novena') return nvVer(cual);
  if (que === 'o' && cual === NV_ID) return nvVer(null);
  E.novena = null;
  await nvAntes.verDevocionario(que, cual, mas);
  if (!que && E.vista === 'devocionario') nvPonPuerta();
};

cargaDevocionario = async function () {
  await nvAntes.cargaDevocionario();
  nvMeteEnElDevocionario();
};

loQueSeLee = function () {
  if (nvActiva()) {
    return { v: 'novena', k: 'n|' + E.novena.dia, secs: E.novena.secciones,
      rot: 'Novena', nada: 'No hay nada que decir en este día.' };
  }
  return nvAntes.loQueSeLee();
};

conCarril = function () { return nvActiva() || nvAntes.conCarril(); };

/* Abrir o plegar un villancico: sin repintar —el texto ya está,
 * escondido—, y como se deje se queda para los demás días. La voz se
 * rehace, que lo abierto se dice y lo plegado no. */
vista.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-nv-vill]');
  if (!b || !nvActiva()) return;
  const k = b.dataset.nvVill;
  const c = nvCfg();
  c.abre = Object.assign({}, c.abre, { [k]: !c.abre[k] });
  if (!c.abre[k]) delete c.abre[k];
  nvGuardaCfg();
  const cuerpo = b.parentNode.querySelector(':scope > .cuerpo');
  if (cuerpo) cuerpo.hidden = !c.abre[k];
  b.setAttribute('aria-expanded', String(!!c.abre[k]));
  rearmaVoz();
});

/* Las flechas de la fecha, «Hoy» y la tira son de app.js, que las lleva a
 * las Horas: dentro de la novena se recogen antes, en la captura. Las
 * flechas pasan de un día de la novena al otro y se paran en el primero y
 * en el noveno. */
document.addEventListener('click', (ev) => {
  if (!nvActiva()) return;
  const b = ev.target.closest('#anterior, #siguiente, #ir-hoy, '
    + '#formularios button[data-nv-dia]');
  if (!b) return;
  ev.stopPropagation();
  const d = E.novena.dia;
  let a = d;
  if (b.id === 'anterior') a = Math.max(1, d - 1);
  else if (b.id === 'siguiente') a = Math.min(9, d + 1);
  else if (b.id === 'ir-hoy') a = nvDiaDe(hoyISO()) || d;
  else a = +b.dataset.nvDia;
  if (a !== d) {
    if (b.id === 'anterior' || b.id === 'siguiente') {
      E.entraDesde = b.id === 'siguiente' ? 'izq' : 'der';
    }
    location.hash = nvRuta(a);
  } else {
    window.scrollTo({ top: 0, behavior: suave() });
  }
}, true);

/* La fecha elegida en el calendario de la cabecera: si es de la novena,
 * a su día; si no, se queda donde estaba. */
document.addEventListener('change', (ev) => {
  if (!nvActiva() || ev.target.id !== 'selector-fecha') return;
  ev.stopPropagation();
  const a = nvDiaDe(ev.target.value);
  if (a && a !== E.novena.dia) location.hash = nvRuta(a);
  else ev.target.value = nvFecha(E.novena.dia);
}, true);

/* El dedo pasa de un día al siguiente, como en las Horas de una hora a
 * otra, y se para en los extremos. El toque que esconde la cabecera sigue
 * siendo de app.js. */
let nvDedo = null;
document.addEventListener('touchstart', (ev) => {
  nvDedo = null;
  if (!nvActiva() || ev.touches.length !== 1) return;
  if (ev.target.closest('.chips, .alterna, .carril, #cabecera, #barra, '
    + '#voz, input, select, a, button, summary, label')) return;
  const t = ev.touches[0];
  nvDedo = { x: t.clientX, y: t.clientY, t: Date.now() };
}, { passive: true });

document.addEventListener('touchend', (ev) => {
  const d = nvDedo;
  nvDedo = null;
  if (!d || E.cfg.gestos === 'no' || !nvActiva()) return;
  const t = ev.changedTouches[0];
  const dx = t.clientX - d.x;
  const dy = t.clientY - d.y;
  if (Math.abs(dx) < 65 || Math.abs(dx) < Math.abs(dy) * 1.8) return;
  if (Date.now() - d.t > 700) return;
  const a = E.novena.dia + (dx < 0 ? 1 : -1);
  if (a < 1 || a > 9) return;
  document.body.classList.remove('pantalla-limpia');
  E.entraDesde = dx < 0 ? 'izq' : 'der';
  location.hash = nvRuta(a);
}, { passive: true });
