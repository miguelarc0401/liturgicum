/* ----------------------------------------- el cuadro de texto con formato
 * Al agregar o corregir una oración del devocionario, el texto se escribe
 * como en un procesador de textos: con una barra encima para la negrita, la
 * cursiva, la rúbrica, la sangría, el centrado, los títulos, el ℣ y el ℟,
 * las tablas y las columnas, y viéndolo ya así mientras se escribe.
 *
 * Por debajo, lo que se guarda en Enchiridion/datos/seleccion.json sigue
 * siendo texto, con unas marcas que se leen a simple vista —las explica
 * Enchiridion/src/5_app.py, «el texto con formato», que es quien las lee al
 * rehacer el devocionario—. Este fichero sólo traduce entre las dos cosas:
 * `aDom` pinta las marcas en el cuadro y `aMarcas` las saca de él. Lo que el
 * cuadro no sabe decir con una marca no existe: al pegar de Word o de una
 * página, se queda la negrita, la cursiva, el rojo, los títulos y las
 * tablas, y lo demás se va.
 *
 * Lo que cambia la hechura del texto —la sangría, la tabla, las columnas—
 * se hace sobre las marcas y se vuelve a pintar; por eso el deshacer es
 * propio y no el del navegador, que se pierde en cuanto se repinta. La
 * selección viaja por el texto en dos caracteres privados (INI y FIN), y al
 * repintar se pone donde quedaron.
 *
 * Sólo lo carga la app servida por Enchiridion/src/editar.py, o la del
 * teléfono que tiene puesta la llave de GitHub (app.js, cargaEditorTexto):
 * a los demás ni se les pide. Va en sw.js, que al teléfono le ha de
 * funcionar sin red, y en las firmas del código (src/firma.py y las fases
 * que publican). En el teléfono, además, aBloques compone lo escrito como
 * lo hará la fase 5, para que se vea en el acto. */
(function () {
  'use strict';

  const ESCAPABLES = '\\*_|#>^[';
  const INI = '';
  const FIN = '';
  const RX_MARCADOR = /[]/;
  const RX_MARCADORES = /[]/g;
  // la rúbrica en el cuadro es un <font color>, que es lo que deja
  // execCommand('foreColor'); al quitarla se le pone otro color, que el
  // cuadro pinta como texto y aMarcas no ve
  const ROJO = '#a1100f';
  const LLANO = '#010101';
  const RX_MARCA = /^(##?|\^|>{1,3})[ \t]+(?=\S)/;
  const RX_PREFIJO = /^(##?|\^|>{1,3})[ \t]+/;
  const RX_SEPARA = /^:?-{3,}:?$/;
  const RX_BR = /<br\s*\/?>/i;
  const MARCAS = ['>', '>>', '>>>', '^', '#', '##'];
  const MAX_COLUMNAS = 3;

  const guarda = (s) => s.replace(/\\([\\*_|#>^[])/g,
    (m, c) => String.fromCharCode(0xE000 + ESCAPABLES.indexOf(c)));
  const suelta = (s) => s.replace(/[-]/g,
    (c) => ESCAPABLES[c.charCodeAt(0) - 0xE000]);
  // lo guardado, otra vez escapado: para partir las casillas sin perderlo
  const reescapa = (s) => s.replace(/[-]/g,
    (c) => '\\' + ESCAPABLES[c.charCodeAt(0) - 0xE000]);
  const sinMarcadores = (s) => s.replace(RX_MARCADORES, '');
  const blanco = (c) => c === undefined || /\s/.test(c);
  const escH = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const vacia = (ln) => !sinMarcadores(ln).trim() && !RX_MARCADOR.test(ln);
  const valla = (ln) => ln === '[columnas]' || ln === '[columna]'
    || ln === '[/columnas]';
  const esFila = (ln) => ln !== undefined && guarda(ln).trim().startsWith('|');

  /* ------------------------------------------------- de las marcas al texto
   * Lo mismo que tiradas() de 5_app.py, letra a letra: la rúbrica entre
   * guiones bajos, y dentro y fuera de ella, la negrita y la cursiva. */
  function estrellas(s) {
    const marcas = [];
    for (let i = 0; i < s.length;) {
      if (s[i] === '*') {
        const n = s.startsWith('**', i) ? 2 : 1;
        marcas.push({ i: i, n: n, par: false });
        i += n;
      } else {
        i++;
      }
    }
    const abierta = { 1: null, 2: null };
    for (const m of marcas) {
      const antes = m.i ? s[m.i - 1] : ' ';
      const despues = m.i + m.n < s.length ? s[m.i + m.n] : ' ';
      if (abierta[m.n] && !/\s/.test(antes)) {
        m.par = true;
        abierta[m.n].par = true;
        abierta[m.n] = null;
      } else if (!abierta[m.n] && !/\s/.test(despues)) {
        abierta[m.n] = m;
      }
    }
    const pos = new Map(marcas.filter((m) => m.par).map((m) => [m.i, m]));
    const salida = [];
    let k = 0;
    let buf = '';
    for (let i = 0; i < s.length;) {
      const m = pos.get(i);
      if (m) {
        if (buf) salida.push([k, buf]);
        buf = '';
        k ^= m.n === 2 ? 4 : 2;
        i += m.n;
      } else {
        buf += s[i++];
      }
    }
    if (buf) salida.push([k, buf]);
    return salida;
  }

  function tiradas(ln) {
    const salida = [];
    guarda(ln).split(/_([^_]+)_/).forEach((trozo, i) => {
      if (!trozo) return;
      for (const [k0, t0] of estrellas(trozo)) {
        const k = k0 | (i % 2);
        const t = suelta(t0);
        const u = salida[salida.length - 1];
        if (u && u[0] === k) u[1] += t;
        else salida.push([k, t]);
      }
    });
    return salida;
  }

  function enLinea(ln) {
    return tiradas(ln).map(([k, t]) => {
      let h = escH(t);
      if (k & 2) h = '<i>' + h + '</i>';
      if (k & 4) h = '<b>' + h + '</b>';
      if (k & 1) h = '<font color="' + ROJO + '">' + h + '</font>';
      return h;
    }).join('');
  }

  function celdas(g) {
    let s = g.trim();
    if (s.startsWith('|')) s = s.slice(1);
    if (s.endsWith('|')) s = s.slice(0, -1);
    return s.split('|').map((c) => c.trim());
  }

  const esSeparador = (f) => f.some(Boolean)
    && f.every((c) => !c || RX_SEPARA.test(c));

  function tablaHtml(lineas) {
    let filas = lineas.map((ln) => celdas(guarda(ln)));
    const enc = filas.length > 1 && esSeparador(filas[1]);
    if (enc) filas.splice(1, 1);
    filas = filas.filter((f) => !esSeparador(f));
    if (!filas.length) return '';
    const ancho = Math.max(...filas.map((f) => f.length));
    return '<div class="ed-tabla" contenteditable="false"><table><tbody>'
      + filas.map((f, i) => {
        const tag = enc && i === 0 ? 'th' : 'td';
        const cs = f.concat(Array(ancho - f.length).fill(''));
        return '<tr>' + cs.map((c) => {
          const h = c.split(RX_BR).map((x) => x.trim()).filter(Boolean)
            .map(enLinea).join('<br>');
          return '<' + tag + ' contenteditable="true">' + (h || '<br>')
            + '</' + tag + '>';
        }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>';
  }

  function renglonHtml(ln) {
    const g = guarda(ln.trim());
    const m = RX_MARCA.exec(g);
    const h = enLinea(m ? g.slice(m[0].length) : g);
    return '<div' + (m ? ' data-m="' + m[1] + '"' : '') + '>' + (h || '<br>')
      + '</div>';
  }

  /** Los párrafos de un trozo sin columnas, en piezas: renglones, blancos
   *  entre párrafos y tablas, que son islas. */
  function parrafosEnPiezas(lineas) {
    const piezas = [];
    let parr = [];
    const cierra = () => {
      if (!parr.length) return;
      if (parr.every(esFila)) {
        const h = tablaHtml(parr);
        if (h) piezas.push({ isla: true, h: h });
      } else {
        for (const ln of parr) piezas.push({ h: renglonHtml(ln) });
      }
      piezas.push({ blanco: true });
      parr = [];
    };
    for (const ln of lineas) {
      if (vacia(ln)) cierra();
      else parr.push(ln);
    }
    cierra();
    return piezas;
  }

  /** Las piezas en el cuadro: un blanco entre párrafos, ninguno junto a una
   *  isla —ya se aparta sola— y un renglón donde escribir detrás de la que
   *  queda la última, y delante de la que va la primera. */
  function junta(piezas) {
    const VACIO = '<div><br></div>';
    const h = [];
    let antes = null;
    piezas.forEach((p, i) => {
      if (p.blanco) {
        const sig = piezas.slice(i + 1).find((x) => !x.blanco);
        if (!antes || antes.blanco || antes.isla || !sig || sig.isla) return;
        h.push(VACIO);
        antes = p;
        return;
      }
      if (p.isla && (!antes || antes.isla)) h.push(VACIO);
      h.push(p.h);
      antes = p;
    });
    if (!antes || antes.isla) h.push(VACIO);
    return h.join('');
  }

  /** Las marcas, pintadas en el cuadro. Las columnas se parten antes que
   *  los párrafos, como en la fase 5. */
  function aDom(texto) {
    const trozos = [];
    let fuera = [];
    let cols = null;
    for (const ln of (texto || '').replace(/\r\n?/g, '\n').split('\n')) {
      const v = guarda(ln).trim().toLowerCase();
      if (v === '[columnas]' && !cols) {
        trozos.push({ lineas: fuera });
        fuera = [];
        cols = [[]];
      } else if (v === '[columna]' && cols) {
        cols.push([]);
      } else if (v === '[/columnas]' && cols) {
        trozos.push({ cols: cols });
        cols = null;
      } else if (cols) {
        cols[cols.length - 1].push(ln);
      } else {
        fuera.push(ln);
      }
    }
    if (cols) trozos.push({ cols: cols });
    trozos.push({ lineas: fuera });
    const piezas = [];
    for (const t of trozos) {
      if (t.cols) {
        piezas.push({ isla: true, h: '<div class="ed-cols" contenteditable='
          + '"false" style="--n:' + t.cols.length + '">' + t.cols.map((c) =>
            '<div class="ed-col" contenteditable="true">'
            + junta(parrafosEnPiezas(c)) + '</div>').join('') + '</div>' });
        piezas.push({ blanco: true });
      } else {
        piezas.push(...parrafosEnPiezas(t.lineas));
      }
    }
    return junta(piezas);
  }

  /* ------------------------------------------------- del texto a las marcas
   * Se recorre lo que hay en el cuadro —o lo que se pega— y se saca en
   * renglones de tiradas, tablas y columnas. Lo que no es de aquí (un <p> de
   * Word, un <span style> de una página) se lee por lo que parece: negrita,
   * cursiva, rojo, centrado, sangría, título. */
  const BLOQUES = new Set(['DIV', 'P', 'LI', 'H1', 'H2', 'H3', 'H4', 'H5',
    'H6', 'BLOCKQUOTE', 'PRE', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'UL',
    'OL', 'DL', 'DT', 'DD', 'FIGURE', 'CENTER', 'ADDRESS', 'TR', 'TD', 'TH']);
  const FUERA = new Set(['STYLE', 'SCRIPT', 'TEMPLATE', 'HEAD', 'TITLE', 'META',
    'LINK', 'NOSCRIPT', 'IFRAME', 'OBJECT', 'SVG', 'IMG', 'BUTTON', 'INPUT',
    'SELECT', 'TEXTAREA']);
  const NOMBRES_ROJOS = /^(red|darkred|maroon|firebrick|crimson|brown)$/i;

  function esRojo(c) {
    if (!c) return false;
    c = String(c).trim().toLowerCase();
    if (NOMBRES_ROJOS.test(c)) return true;
    let r;
    let g;
    let b;
    let m = /^#([0-9a-f]{3})$/.exec(c);
    if (m) [r, g, b] = m[1].split('').map((x) => parseInt(x + x, 16));
    m = /^#([0-9a-f]{6})$/.exec(c);
    if (m) [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
    m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/.exec(c);
    if (m) [r, g, b] = m.slice(1, 4).map(Number);
    return r !== undefined && r >= 110 && g <= r * 0.55 && b <= r * 0.55;
  }

  /** Lo que un elemento pone y lo que quita: [pone, quita]. */
  function formatoDe(el) {
    let pone = 0;
    let quita = 0;
    const tag = el.tagName;
    if (tag === 'B' || tag === 'STRONG') pone |= 4;
    if (tag === 'I' || tag === 'EM' || tag === 'CITE') pone |= 2;
    if (tag === 'FONT' && el.hasAttribute('color')) {
      if (esRojo(el.getAttribute('color'))) pone |= 1;
      else quita |= 1;
    }
    const st = el.style;
    if (st) {
      const fw = st.fontWeight;
      if (fw === 'bold' || fw === 'bolder' || +fw >= 600) pone |= 4;
      else if (fw === 'normal' || (fw && +fw < 600)) quita |= 4;
      if (st.fontStyle === 'italic' || st.fontStyle === 'oblique') pone |= 2;
      else if (st.fontStyle === 'normal') quita |= 2;
      if (st.color) {
        if (esRojo(st.color)) pone |= 1;
        else quita |= 1;
      }
    }
    return [pone, quita & ~pone];
  }

  function marcaDe(el, m) {
    const d = el.getAttribute && el.getAttribute('data-m');
    if (d !== null && d !== undefined) return MARCAS.includes(d) ? d : '';
    const tag = el.tagName;
    if (tag === 'H1' || tag === 'H2' || tag === 'H3') return '#';
    const st = el.style || {};
    if (tag === 'CENTER' || (el.getAttribute('align') || '').toLowerCase()
      === 'center' || st.textAlign === 'center') return '^';
    if (tag === 'BLOCKQUOTE' || /^[1-9]/.test(st.marginLeft || '')
      || /^[1-9]/.test(st.paddingLeft || '')) return m && m[0] === '>' ? m : '>';
    return m;
  }

  /** Los renglones de un trozo del cuadro, con la selección donde esté. */
  function recoge(host, sel) {
    const items = [];
    let cur = null;
    const pon = (k, t, m) => {
      if (!cur) {
        cur = { t: 'ln', m: m, runs: [] };
        items.push(cur);
      }
      cur.runs.push([k, t]);
    };
    const marcadores = (nodo, off, k, m) => {
      if (!sel) return;
      if (sel.sc === nodo && sel.so === off) pon(k, INI, m);
      if (!sel.colapsada && sel.ec === nodo && sel.eo === off) pon(k, FIN, m);
    };
    const anda = (nodo, k, m) => {
      if (nodo.nodeType === 3) {
        const t = nodo.data;
        // el cuadro guarda los blancos (pre-wrap), y ahí Chrome parte el
        // renglón con un salto de línea en el texto y no con un <br>
        const trozo = (s) => s.split('\n').forEach((x, i) => {
          if (i) {
            if (!cur) pon(k, '', m);
            cur = null;
          }
          if (x) pon(k, x, m);
        });
        const cortes = [];
        if (sel && sel.sc === nodo) cortes.push([sel.so, INI]);
        if (sel && !sel.colapsada && sel.ec === nodo) cortes.push([sel.eo, FIN]);
        cortes.sort((a, b) => a[0] - b[0]);
        let a = 0;
        for (const [o, c] of cortes) {
          if (o > a) trozo(t.slice(a, o));
          pon(k, c, m);
          a = Math.max(a, o);
        }
        if (a < t.length) trozo(t.slice(a));
        return;
      }
      if (nodo.nodeType !== 1) return;
      const el = nodo;
      const tag = el.tagName;
      if (FUERA.has(tag) || el.hidden) return;
      if (tag === 'BR') {
        if (!cur) pon(k, '', m);
        cur = null;
        return;
      }
      if (tag === 'TABLE' || el.classList.contains('ed-tabla')) {
        cur = null;
        items.push(tabla(el.tagName === 'TABLE' ? el : el.querySelector('table'),
          sel));
        cur = null;
        return;
      }
      if (el.classList.contains('ed-cols')) {
        cur = null;
        items.push({ t: 'cols', cols: Array.from(el.children)
          .filter((c) => c.classList.contains('ed-col'))
          .map((c) => recoge(c, sel)) });
        return;
      }
      const bloque = BLOQUES.has(tag);
      const mm = bloque ? marcaDe(el, m) : m;
      const [pone, quita] = formatoDe(el);
      const k2 = (k | pone) & ~quita;
      if (bloque) cur = null;
      const antes = items.length;
      for (let j = 0; j < el.childNodes.length; j++) {
        marcadores(el, j, k2, mm);
        anda(el.childNodes[j], k2, mm);
      }
      marcadores(el, el.childNodes.length, k2, mm);
      if (bloque) {
        if (items.length === antes) items.push({ t: 'ln', m: mm, runs: [] });
        // el <p> de Word o de una página es un párrafo, salvo que lo haya
        // puesto sin hueco debajo; el <div> del cuadro es un renglón
        if (tag === 'P' && !/margin(-bottom)?\s*:\s*0(?![.\d])/i
          .test(el.getAttribute('style') || '')) {
          items.push({ t: 'ln', m: '', runs: [] });
        }
        cur = null;
      }
    };
    for (let j = 0; j < host.childNodes.length; j++) {
      marcadores(host, j, 0, '');
      anda(host.childNodes[j], 0, '');
    }
    marcadores(host, host.childNodes.length, 0, '');
    return items;
  }

  function tabla(t, sel) {
    const filas = [];
    let enc = false;
    if (t) {
      for (const tr of t.rows) {
        const cs = Array.from(tr.cells);
        if (!filas.length && cs.length && cs.every((c) => c.tagName === 'TH')) {
          enc = true;
        }
        filas.push(cs.map((c) => recoge(c, sel).filter((x) => x.t === 'ln')));
      }
    }
    return { t: 'tabla', filas: filas, enc: enc };
  }

  /** El carácter que haría de marca, escapado. El asterisco suelto entre
   *  blancos —el del salmo— no lo hace, y se queda como está. */
  const escapa = (t) => t.replace(/[\\_|]/g, '\\$&')
    .replace(/\*/g, (m, i, s) => (blanco(s[i - 1]) && blanco(s[i + 1])
      ? '*' : '\\*'));

  /** La negrita y la cursiva de una tanda de tiradas (sin rúbrica): la marca
   *  abre pegada a la letra y cierra pegada a la letra, y el blanco de entre
   *  medias queda fuera, que si no no abriría. */
  function estrellasAMarcas(tanda) {
    const abre = (k) => (k & 4 ? '**' : '') + (k & 2 ? '*' : '');
    const cierra = (k) => (k & 2 ? '*' : '') + (k & 4 ? '**' : '');
    let s = '';
    let cur = 0;
    let pend = '';
    for (const [k0, t] of tanda) {
      const k = k0 & 6;
      const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(t);
      if (!m[2]) {
        pend += t;
        continue;
      }
      s += cierra(cur & ~k) + pend + m[1] + abre(k & ~cur) + escapa(m[2]);
      pend = m[3];
      cur = k;
    }
    return s + cierra(cur) + pend;
  }

  /** Un renglón de tiradas, en marcas: por tandas de rúbrica, y dentro de
   *  cada una, la negrita y la cursiva. */
  function renglon(runs) {
    const rs = [];
    for (const [k, t0] of runs) {
      const t = t0.replace(/ /g, ' ').replace(/[\r\n]+/g, ' ');
      if (!t) continue;
      const u = rs[rs.length - 1];
      if (u && u[0] === k) u[1] += t;
      else rs.push([k, t]);
    }
    let s = '';
    for (let i = 0; i < rs.length;) {
      const r = rs[i][0] & 1;
      const tanda = [];
      while (i < rs.length && (rs[i][0] & 1) === r) tanda.push(rs[i++]);
      const cuerpo = estrellasAMarcas(tanda);
      s += r && sinMarcadores(cuerpo).trim() ? '_' + cuerpo + '_' : cuerpo;
    }
    return s;
  }

  function componer(items, enCols) {
    const L = [];
    for (const it of items) {
      if (it.t === 'ln') {
        let c = renglon(it.runs).replace(/^\s+/, '');
        if (vacia(c)) {
          L.push('');
          continue;
        }
        // lo que al principio del renglón haría de marca, escapado
        if (/^[#>^[]/.test(c)) c = '\\' + c;
        L.push((it.m ? it.m + ' ' : '') + c);
      } else if (it.t === 'tabla') {
        const n = Math.max(0, ...it.filas.map((f) => f.length));
        if (!n) continue;
        L.push('');
        it.filas.forEach((f, i) => {
          const cs = [];
          for (let j = 0; j < n; j++) {
            cs.push((f[j] || []).map((x) => renglon(x.runs).trim())
              .filter((x) => !vacia(x)).join('<br>'));
          }
          L.push('| ' + cs.join(' | ') + ' |');
          if (i === 0 && it.enc) L.push('|' + ' --- |'.repeat(n));
        });
        L.push('');
      } else if (it.t === 'cols') {
        if (enCols) {
          for (const c of it.cols) L.push('', ...componer(c, true), '');
          continue;
        }
        L.push('[columnas]');
        it.cols.forEach((c, i) => {
          if (i) L.push('[columna]');
          L.push(...componer(c, true));
        });
        L.push('[/columnas]');
      }
    }
    return L;
  }

  /** El cuadro en marcas. Con `sel`, la selección va dentro (INI y FIN). Un
   *  renglón en blanco y uno solo entre párrafos, ninguno al empezar ni al
   *  acabar, ni junto a las marcas de las columnas. */
  function aMarcas(host, sel) {
    return enTexto(componer(recoge(host, sel || null), false));
  }

  function enTexto(lineas) {
    const out = [];
    for (const ln of lineas) {
      const u = out[out.length - 1];
      if (ln === '' && (u === undefined || u === '' || u === '[columnas]'
        || u === '[columna]')) continue;
      if ((ln === '[columna]' || ln === '[/columnas]') && u === '') out.pop();
      out.push(ln);
    }
    while (out.length && out[out.length - 1] === '') out.pop();
    return out.join('\n');
  }

  /** Los bloques de los datos del devocionario —los de la fuente o los que
   *  ya hizo la fase 5—, en marcas: lo que se pone en el cuadro para
   *  corregir una oración con formato. Por el mismo camino que el cuadro
   *  (componer), así que sale igual que si se hubiera escrito en él; y la
   *  fase 5 lo vuelve a leer con la misma hechura: el párrafo todo rúbrica
   *  es el bloque de rúbrica, y los renglones de título seguidos, el título
   *  con su subtítulo. */
  function deBloques(bloques) {
    const ln = (runs, m) => ({ t: 'ln', m: m || '', runs: runs });
    const BLANCO = ln([]);
    const items = (bs) => {
      const it = [];
      for (const b of bs || []) {
        if (Array.isArray(b)) {
          it.push(...b.map((r) => ln(r)), BLANCO);
        } else if (b.tabla) {
          it.push({ t: 'tabla', enc: !!b.enc, filas: b.tabla.map((f) =>
            f.map((c) => c.map((r) => ln(r)))) });
        } else if (b.cols) {
          it.push({ t: 'cols', cols: b.cols.map(items) }, BLANCO);
        } else {
          const h = b.h === 1 ? '#' : b.h === 2 ? '##' : '';
          it.push(...b.t.map((r, i) => ln(r, h || (b.m && b.m[i]))), BLANCO);
        }
      }
      return it;
    };
    return enTexto(componer(items(bloques), false));
  }

  /* --------------------------------------------- de las marcas a los bloques
   * Lo mismo que parrafos() de Enchiridion/src/5_app.py, paso a paso: el
   * teléfono, que corrige sin la fase 5, compone aquí lo que GitHub va a
   * publicar, para enseñarlo en el acto. Si las dos se separan, en el
   * teléfono se vería otra cosa hasta que llegue lo publicado; por eso se
   * comprueban la una contra la otra con todo el devocionario. */
  const RX_SEPARA_PY = /^:?-{3,}:?$/;
  const esSep = (c) => RX_SEPARA_PY.test(c);
  // Python: all(... for c in fila if c) vale también para la fila vacía
  const filaSep = (f) => f.filter(Boolean).every(esSep);

  function tablaB(lineas) {
    let filas = lineas.map((ln) => celdas(ln));
    const enc = filas.length > 1 && filaSep(filas[1]);
    if (enc) filas.splice(1, 1);
    filas = filas.filter((f) => !filaSep(f) || !f.some(Boolean));
    const ancho = Math.max(...filas.map((f) => f.length));
    const d = { tabla: filas.map((f) => f.concat(Array(ancho - f.length)
      .fill('')).map((c) => c.split(RX_BR).map((x) => x.trim())
      .filter(Boolean).map((x) => tiradas(x)))) };
    if (enc) d.enc = 1;
    return d;
  }

  function parrafoB(lineas, latin) {
    if (lineas.every((ln) => ln.startsWith('|'))) return [tablaB(lineas)];
    const bloques = [];
    const tanda = [];
    const cierra = () => {
      if (!tanda.length) return;
      const t = tanda.map((x) => x[1]);
      const m = tanda.map((x) => x[0]);
      if (m.some(Boolean)) bloques.push({ t: t, m: m });
      else if (t.every((ln) => ln.length && ln.every((x) => x[0] & 1))) {
        bloques.push({ t: t, r: 1 });
      } else bloques.push(latin ? { t: t } : t);
      tanda.length = 0;
    };
    let seguido = false;
    for (let ln of lineas) {
      let marca = '';
      const m = RX_MARCA.exec(ln);
      if (m) {
        marca = m[1];
        ln = ln.slice(m[0].length);
      }
      if (marca === '#' || marca === '##') {
        cierra();
        const h = marca.length;
        const u = bloques[bloques.length - 1];
        if (u && !Array.isArray(u) && u.h === h && seguido) u.t.push(tiradas(ln));
        else bloques.push({ t: [tiradas(ln)], h: h });
        seguido = true;
      } else {
        tanda.push([marca, tiradas(ln)]);
        seguido = false;
      }
    }
    cierra();
    return bloques;
  }

  function sinColumnasB(texto, latin) {
    const out = [];
    for (const parr of texto.split(/\n[ \t]*\n/)) {
      const lineas = parr.split('\n').map((x) => x.trim()).filter(Boolean);
      if (lineas.length) out.push(...parrafoB(lineas, latin));
    }
    return out;
  }

  const sueltaTodo = (x) => (typeof x === 'string' ? suelta(x)
    : Array.isArray(x) ? x.map(sueltaTodo)
      : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x)
        .map(([k, v]) => [k, sueltaTodo(v)])) : x);

  function aBloques(texto, latin) {
    const g = guarda((texto || '').replace(/\r\n/g, '\n'));
    const out = [];
    let fuera = [];
    let cols = null;
    const hechas = () => cols.map((c) => sinColumnasB(c.join('\n'), latin));
    for (const ln of g.split('\n')) {
      const v = ln.trim().toLowerCase();
      if (v === '[columnas]' && !cols) {
        out.push(...sinColumnasB(fuera.join('\n'), latin));
        fuera = [];
        cols = [[]];
      } else if (v === '[columna]' && cols) {
        cols.push([]);
      } else if (v === '[/columnas]' && cols) {
        const h = hechas();
        if (h.some((c) => c.length)) out.push({ cols: h });
        cols = null;
      } else if (cols) {
        cols[cols.length - 1].push(ln);
      } else {
        fuera.push(ln);
      }
    }
    if (cols) {
      const h = hechas();
      if (h.some((c) => c.length)) out.push({ cols: h });
    }
    out.push(...sinColumnasB(fuera.join('\n'), latin));
    return sueltaTodo(out);
  }

  /** Los renglones de unos bloques, en el orden en que se leen. */
  function renglonesDe(bloques) {
    const out = [];
    for (const b of bloques || []) {
      if (Array.isArray(b)) out.push(...b);
      else if (b.tabla) b.tabla.forEach((f) => f.forEach((c) => out.push(...c)));
      else if (b.cols) b.cols.forEach((c) => out.push(...renglonesDe(c)));
      else out.push(...b.t);
    }
    return out;
  }

  /** Cuántas palabras: la `pal` de la fase 5. */
  const palabras = (bloques) => renglonesDe(bloques).reduce((n, ln) => n
    + ln.map((x) => x[1]).join('').split(/\s+/).filter(Boolean).length, 0);

  /** El rótulo castellano del primer renglón: rotulo_es() de la fase 5. */
  function rotuloEs(bloques) {
    for (const ln of renglonesDe(bloques)) {
      let x = ln.map((y) => y[1]).join('').trim();
      if (x) {
        if (x.length > 58) x = x.slice(0, 57).trimEnd() + '…';
        return x.replace(/[,;:]+$/, '');
      }
    }
    return '';
  }

  /** Lo pegado, en marcas. */
  function deHtml(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const tw = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT
      | NodeFilter.SHOW_COMMENT);
    const quita = [];
    let n;
    while ((n = tw.nextNode())) {
      if (n.nodeType === 8 || (/^\s*$/.test(n.data) && /\n/.test(n.data))) {
        quita.push(n);
      }
    }
    quita.forEach((x) => x.remove());
    // en el HTML de fuera, el salto de línea del código es un blanco: los
    // renglones los dan los <br> y los bloques (salvo en un <pre>)
    const tw2 = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    while ((n = tw2.nextNode())) {
      if (!n.parentElement.closest('pre')) n.data = n.data.replace(/\s*[\r\n]+\s*/g, ' ');
    }
    return aMarcas(doc.body, null);
  }

  /** El texto llano pegado: tal cual, con lo que haría de marca escapado. Si
   *  viene de una hoja de cálculo —renglones partidos por tabuladores—, es
   *  una tabla. */
  function deTexto(t) {
    const L = (t || '').replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n');
    const llenas = L.filter((x) => x.trim());
    if (llenas.length > 1 && llenas.every((x) => x.includes('\t'))) {
      return '\n\n' + llenas.map((x) => '| ' + x.split('\t')
        .map((c) => escapa(c.trim())).join(' | ') + ' |').join('\n') + '\n\n';
    }
    return L.map((x) => {
      const c = escapa(x);
      return /^\s*[#>^[]/.test(c) ? '\\' + c.trimStart() : c;
    }).join('\n');
  }

  /* ------------------------------------------------------------- el cuadro */
  const ic = (d) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>';
  const ICONOS = {
    limpia: ic('<path d="M6 5h11M11.5 5 8 19"/><path d="m14.5 14.5 5 5m0-5-5 5"/>'),
    menos: ic('<path d="M4 5h16M11 10h9M11 14h9M4 19h16M8 9.5 5 12l3 2.5"/>'),
    mas: ic('<path d="M4 5h16M11 10h9M11 14h9M4 19h16M5 9.5 8 12l-3 2.5"/>'),
    centro: ic('<path d="M4 6h16M7.5 10h9M5 14h14M8.5 18h7"/>'),
    titulo: ic('<path d="M5 5h14M12 5v11M8.5 19.5h7"/>'),
    tabla: ic('<rect x="3.5" y="5" width="17" height="14" rx="1.5"/>'
      + '<path d="M3.5 10h17M3.5 14.5h17M12 5v14"/>'),
    columnas: ic('<path d="M4 6h6.5M4 10h6.5M4 14h6.5M4 18h6.5M13.5 6H20'
      + 'M13.5 10H20M13.5 14H20M13.5 18H20"/>'),
    deshaz: ic('<path d="M9 13.5 4.5 9 9 4.5"/><path d="M4.5 9H14a5.5 5.5 0 0 1 '
      + '0 11h-3"/>'),
    rehaz: ic('<path d="m15 13.5 4.5-4.5L15 4.5"/><path d="M19.5 9H10a5.5 5.5 0 0 '
      + '0 0 11h3"/>')
  };
  const B = (acc, titulo, cuerpo, pulsable) => '<button type="button" '
    + 'class="ed-b ed-' + acc.replace(/[+-]/, (x) => (x === '+' ? 'mas' : 'menos'))
    + '" data-ed="' + acc + '" title="' + titulo + '" aria-label="' + titulo + '"'
    + (pulsable ? ' aria-pressed="false"' : '') + '>' + cuerpo + '</button>';
  const SEP = '<span class="ed-sep" aria-hidden="true"></span>';

  const BARRA = '<div class="ed-barra" role="toolbar" aria-label="Formato del '
    + 'texto">'
    + B('negrita', 'Negrita (Ctrl+B)', '<b>N</b>', true)
    + B('cursiva', 'Cursiva (Ctrl+I)', '<i>C</i>', true)
    + B('rubrica', 'Rúbrica: en rojo, y la voz no la lee', '<span>R</span>', true)
    + B('limpia', 'Quitar el formato de lo seleccionado', ICONOS.limpia)
    + SEP
    + B('menos', 'Menos sangría (Mayús+Tab)', ICONOS.menos)
    + B('mas', 'Más sangría (Tab)', ICONOS.mas)
    + B('centro', 'Centrar el renglón', ICONOS.centro, true)
    + B('titulo', 'Título dentro de la oración', ICONOS.titulo, true)
    + SEP
    + B('V', 'Versículo: «V.» al empezar el renglón, que la app pone como ℣',
      '℣')
    + B('R', 'Respuesta: «R.» al empezar el renglón, que la app pone como ℟',
      '℟')
    + SEP
    + B('tabla', 'Insertar una tabla', ICONOS.tabla)
    + B('columnas', 'Poner en columnas lo seleccionado', ICONOS.columnas)
    + SEP
    + B('deshaz', 'Deshacer (Ctrl+Z)', ICONOS.deshaz)
    + B('rehaz', 'Rehacer (Ctrl+Y)', ICONOS.rehaz)
    + '<span class="ed-hueco"></span>'
    + B('marcas', 'Ver el texto con sus marcas, como se guarda', 'Marcas', true)
    + '</div>';

  const CTX_TABLA = '<div class="ed-ctx-g" data-g="tabla"><span class="ed-ctx-t">'
    + 'Tabla</span>'
    + B('fila+', 'Añadir una fila debajo', '+ fila')
    + B('fila-', 'Quitar esta fila', '− fila')
    + B('col+', 'Añadir una columna a la derecha', '+ columna')
    + B('col-', 'Quitar esta columna', '− columna')
    + B('enc', 'La primera fila, de títulos', 'Fila de títulos', true)
    + B('sintabla', 'Quitar la tabla entera', 'Quitar la tabla')
    + '</div>';
  const CTX_COLS = '<div class="ed-ctx-g" data-g="cols"><span class="ed-ctx-t">'
    + 'Columnas</span>'
    + B('columna+', 'Añadir otra columna a la derecha (hasta tres)', '+ columna')
    + B('columna-', 'Quitar esta columna: su texto pasa a la de al lado',
      '− columna')
    + B('sincols', 'Deshacer las columnas: el texto se queda, una tras otra',
      'Quitar las columnas')
    + '</div>';

  /** Pone el cuadro con su barra en lugar del <textarea>, que se queda
   *  escondido debajo con las marcas al día: es lo que lee el formulario. */
  function monta(ta, op) {
    op = op || {};
    const caja = document.createElement('div');
    caja.className = 'ed';
    caja.innerHTML = BARRA + '<div class="ed-ctx" hidden>' + CTX_TABLA + CTX_COLS
      + '</div><div class="ed-area" contenteditable="true" role="textbox" '
      + 'aria-multiline="true" spellcheck="' + (op.lengua === 'es') + '" lang="'
      + (op.lengua || 'es') + '"' + (ta.getAttribute('aria-labelledby')
        ? ' aria-labelledby="' + ta.getAttribute('aria-labelledby') + '"' : '')
      + ' data-vacio="' + escH(op.vacio || '') + '"></div>';
    ta.parentNode.insertBefore(caja, ta);
    caja.appendChild(ta);
    ta.hidden = true;
    ta.classList.add('ed-marcas');
    const area = caja.querySelector('.ed-area');
    const ctx = caja.querySelector('.ed-ctx');
    const boton = (a) => caja.querySelector('[data-ed="' + a + '"]');

    const seleccion = () => {
      const s = document.getSelection();
      if (!s || !s.rangeCount) return null;
      const r = s.getRangeAt(0);
      if (!area.contains(r.startContainer) || !area.contains(r.endContainer)) {
        return null;
      }
      return { sc: r.startContainer, so: r.startOffset, ec: r.endContainer,
        eo: r.endOffset, colapsada: r.collapsed };
    };
    const foto = () => aMarcas(area, seleccion());
    const sincroniza = () => {
      ta.value = aMarcas(area, null);
      caja.classList.toggle('ed-vacio', !ta.value);
    };

    /** Las marcas, otra vez en el cuadro, con la selección donde quedó. */
    function pon(m) {
      area.innerHTML = aDom(m);
      let ini = null;
      let fin = null;
      const tw = document.createTreeWalker(area, NodeFilter.SHOW_TEXT);
      const nodos = [];
      let n;
      while ((n = tw.nextNode())) nodos.push(n);
      for (const t of nodos) {
        let i;
        while ((i = t.data.search(RX_MARCADOR)) >= 0) {
          const c = t.data[i];
          t.deleteData(i, 1);
          if (c === INI) ini = [t, i];
          else fin = [t, i];
        }
      }
      // el renglón que se quedó sin nada lleva su <br>, que el cursor quepa
      area.querySelectorAll('div, td, th').forEach((d) => {
        if (d.classList.contains('ed-tabla') || d.classList.contains('ed-cols')
          || d.classList.contains('ed-col')) return;
        if (!d.textContent && !d.querySelector('br, table')) {
          d.appendChild(document.createElement('br'));
        }
      });
      sincroniza();
      if (ini) {
        const host = ini[0].parentElement.closest('[contenteditable="true"]');
        if (host && document.activeElement !== host) host.focus({ preventScroll: true });
        const r = document.createRange();
        r.setStart(ini[0], ini[1]);
        if (fin) r.setEnd(fin[0], fin[1]);
        else r.collapse(true);
        const s = document.getSelection();
        s.removeAllRanges();
        s.addRange(r);
      }
      estado();
    }

    /* El deshacer: fotos de las marcas con la selección dentro. Escribiendo,
     * una cada medio segundo de pausa; antes y después de cada cambio de la
     * barra, una. Dos fotos que sólo se distinguen en dónde está el cursor
     * son la misma. */
    const pila = [];
    let pos = -1;
    let reloj = null;
    function apunta() {
      clearTimeout(reloj);
      reloj = null;
      if (!ta.hidden) return;
      const f = foto();
      if (pos >= 0 && sinMarcadores(pila[pos]) === sinMarcadores(f)) {
        pila[pos] = f;
        return;
      }
      pila.splice(pos + 1);
      pila.push(f);
      if (pila.length > 300) pila.shift();
      pos = pila.length - 1;
    }
    function deshaz() {
      if (!ta.hidden) return;
      apunta();
      if (pos > 0) pon(pila[--pos]);
    }
    function rehaz() {
      if (!ta.hidden) return;
      if (reloj) apunta();
      if (pos < pila.length - 1) pon(pila[++pos]);
    }

    /** Un cambio de hechura: sobre los renglones de las marcas, con la
     *  selección dentro; `fn` los cambia y dice dónde está, o false si no
     *  toca. */
    function opera(fn) {
      if (!ta.hidden) return;
      apunta();
      const L = foto().split('\n');
      let li = L.findIndex((x) => x.includes(INI));
      if (li < 0) {
        L.push(INI);
        li = L.length - 1;
      }
      let lf = L.findIndex((x) => x.includes(FIN));
      if (lf < li) lf = li;
      if (fn(L, li, lf) === false) return;
      pon(L.join('\n'));
      apunta();
    }

    /** El formato de lo seleccionado, por el navegador: deja <b>, <i> y
     *  <font color>, que es lo que aMarcas lee. */
    function formato(cmd, val) {
      if (!ta.hidden) return;
      if (!seleccion()) area.focus();
      apunta();
      document.execCommand('styleWithCSS', false, false);
      document.execCommand(cmd, false, val);
      sincroniza();
      apunta();
      estado();
    }

    const deLaSeleccion = (sel) => {
      const s = document.getSelection();
      const n = s && s.rangeCount ? s.getRangeAt(0).startContainer : null;
      if (!n || !area.contains(n)) return null;
      const e = n.nodeType === 1 ? n : n.parentElement;
      return e && e.closest(sel) && area.contains(e.closest(sel))
        ? e.closest(sel) : null;
    };
    const enRubrica = () => {
      const f = deLaSeleccion('font[color]');
      return !!(f && esRojo(f.getAttribute('color')));
    };

    // los renglones de texto de la selección, sin las tablas ni las vallas
    const cadaRenglon = (L, li, lf, fn) => {
      for (let j = li; j <= lf; j++) {
        if (valla(L[j]) || esFila(L[j]) || vacia(L[j])) continue;
        const m = RX_PREFIJO.exec(L[j]);
        fn(j, m ? m[1] : '', m ? L[j].slice(m[0].length) : L[j]);
      }
    };
    const sangria = (d) => (L, li, lf) => {
      cadaRenglon(L, li, lf, (j, m, c) => {
        const n = Math.max(0, Math.min(3, (m[0] === '>' ? m.length : 0) + d));
        L[j] = (n ? '>'.repeat(n) + ' ' : '') + c;
      });
    };
    const alterna = (mk) => (L, li, lf) => {
      let todas = true;
      cadaRenglon(L, li, lf, (j, m) => { if (m !== mk) todas = false; });
      cadaRenglon(L, li, lf, (j, m, c) => { L[j] = (todas ? '' : mk + ' ') + c; });
    };
    const sigla = (v) => (L, li, lf) => {
      cadaRenglon(L, li, lf, (j, m, c) => {
        const lead = /^[]*/.exec(c)[0];
        let resto = c.slice(lead.length);
        const era = /^([VR])\.\s+/.exec(resto);
        if (era) resto = resto.slice(era[0].length);
        const pone = !era || era[1] !== v;
        L[j] = (m ? m + ' ' : '') + (pone ? v + '. ' : '') + lead + resto;
      });
    };
    const limpiaMarcadores = (L) => {
      for (let j = 0; j < L.length; j++) L[j] = sinMarcadores(L[j]);
    };

    /* las tablas, sobre sus filas en marcas */
    function tablaEn(L, i) {
      if (!esFila(L[i])) return null;
      let a = i;
      let b = i;
      while (esFila(L[a - 1])) a--;
      while (esFila(L[b + 1])) b++;
      const filas = L.slice(a, b + 1).map((x) => celdas(guarda(x)).map(reescapa));
      const enc = filas.length > 1 && esSeparador(filas[1]);
      if (enc) filas.splice(1, 1);
      const n = Math.max(...filas.map((f) => f.length));
      filas.forEach((f) => { while (f.length < n) f.push(''); });
      let fi = 0;
      let ci = 0;
      filas.forEach((f, r) => f.forEach((c, k) => {
        if (c.includes(INI)) { fi = r; ci = k; }
      }));
      return { a: a, b: b, filas: filas, enc: enc, n: n, fi: fi, ci: ci };
    }
    function tablaVuelve(L, t) {
      const lineas = [];
      t.filas.forEach((f, i) => {
        lineas.push('| ' + f.join(' | ') + ' |');
        if (i === 0 && t.enc) lineas.push('|' + ' --- |'.repeat(f.length));
      });
      L.splice(t.a, t.b - t.a + 1, ...lineas);
    }
    const enTabla = (fn) => (L, li) => {
      const t = tablaEn(L, li);
      if (!t) return false;
      limpiaMarcadores(L);
      t.filas = t.filas.map((f) => f.map(sinMarcadores));
      if (fn(t) === 'fuera') {
        L.splice(t.a, t.b - t.a + 1, INI);
        return true;
      }
      tablaVuelve(L, t);
      return true;
    };
    const filaVacia = (n) => Array(n).fill('');

    /* las columnas, sobre sus vallas */
    function columnasEn(L, i) {
      let a = -1;
      for (let j = i; j >= 0; j--) {
        if (L[j] === '[/columnas]') break;
        if (L[j] === '[columnas]') { a = j; break; }
      }
      if (a < 0) return null;
      const b = L.indexOf('[/columnas]', a);
      if (b < i) return null;
      const vallas = [a];
      for (let j = a + 1; j < b; j++) if (L[j] === '[columna]') vallas.push(j);
      let c = 0;
      vallas.forEach((v, k) => { if (v < i) c = k; });
      return { a: a, b: b, vallas: vallas, c: c };
    }

    const ACCIONES = {
      negrita: () => formato('bold'),
      cursiva: () => formato('italic'),
      rubrica: () => formato('foreColor', enRubrica() ? LLANO : ROJO),
      limpia: () => formato('removeFormat'),
      menos: () => opera(sangria(-1)),
      mas: () => opera(sangria(1)),
      centro: () => opera(alterna('^')),
      titulo: () => opera(alterna('#')),
      V: () => opera(sigla('V')),
      R: () => opera(sigla('R')),
      tabla: () => opera((L, li, lf) => {
        if (esFila(L[lf])) return false;
        limpiaMarcadores(L);
        const nueva = ['', '| ' + INI + ' |  |', '|  |  |', ''];
        if (vacia(L[lf])) L.splice(lf, 1, ...nueva);
        else L.splice(lf + 1, 0, ...nueva);
        return true;
      }),
      columnas: () => opera((L, li, lf) => {
        if (columnasEn(L, li)) return false;
        const t1 = tablaEn(L, li);
        const t2 = tablaEn(L, lf);
        if (t1) li = t1.a;
        if (t2) lf = t2.b;
        const llevadas = L.slice(li, lf + 1).map(sinMarcadores);
        limpiaMarcadores(L);
        const nada = llevadas.every(vacia);
        L.splice(li, lf - li + 1, '[columnas]', ...(nada ? [INI] : llevadas),
          '[columna]', nada ? '' : INI, '[/columnas]');
        return true;
      }),
      'fila+': () => opera(enTabla((t) => {
        t.filas.splice(t.fi + 1, 0, filaVacia(t.n));
        t.filas[t.fi + 1][0] = INI;
      })),
      'fila-': () => opera(enTabla((t) => {
        if (t.filas.length === 1) return 'fuera';
        t.filas.splice(t.fi, 1);
        if (t.fi === 0) t.enc = false;
        t.filas[Math.min(t.fi, t.filas.length - 1)][0] += INI;
      })),
      'col+': () => opera(enTabla((t) => {
        t.filas.forEach((f) => f.splice(t.ci + 1, 0, ''));
        t.filas[t.fi][t.ci + 1] = INI;
      })),
      'col-': () => opera(enTabla((t) => {
        if (t.n === 1) return 'fuera';
        t.filas.forEach((f) => f.splice(t.ci, 1));
        t.filas[t.fi][Math.min(t.ci, t.n - 2)] += INI;
      })),
      enc: () => opera(enTabla((t) => {
        t.enc = !t.enc && t.filas.length > 1;
        t.filas[t.fi][t.ci] += INI;
      })),
      sintabla: () => opera(enTabla(() => 'fuera')),
      'columna+': () => opera((L, li) => {
        const g = columnasEn(L, li);
        if (!g || g.vallas.length >= MAX_COLUMNAS) return false;
        limpiaMarcadores(L);
        const fin = g.c + 1 < g.vallas.length ? g.vallas[g.c + 1] : g.b;
        L.splice(fin, 0, '[columna]', INI);
        return true;
      }),
      'columna-': () => opera((L, li) => {
        const g = columnasEn(L, li);
        if (!g) return false;
        if (g.vallas.length <= 2) {
          L[g.a] = '';
          L[g.b] = '';
          g.vallas.slice(1).forEach((v) => { L[v] = ''; });
        } else {
          L[g.vallas[g.c > 0 ? g.c : 1]] = '';
        }
        return true;
      }),
      sincols: () => opera((L, li) => {
        const g = columnasEn(L, li);
        if (!g) return false;
        L[g.a] = '';
        L[g.b] = '';
        g.vallas.slice(1).forEach((v) => { L[v] = ''; });
        return true;
      }),
      deshaz: deshaz,
      rehaz: rehaz,
      marcas: () => {
        if (ta.hidden) {
          apunta();
          sincroniza();
          ta.hidden = false;
          area.hidden = true;
          ta.focus();
        } else {
          ta.hidden = true;
          area.hidden = false;
          pon(ta.value);
          apunta();
          area.focus();
        }
        caja.classList.toggle('ed-viendo-marcas', !ta.hidden);
        estado();
      }
    };

    /** Cómo está la barra: lo pulsado, lo que no toca, y la barra de la
     *  tabla o de las columnas cuando el cursor está en ellas. */
    function estado() {
      if (!caja.isConnected) {
        document.removeEventListener('selectionchange', alMover);
        return;
      }
      const marcas = !ta.hidden;
      let k = 0;
      let m = '';
      let td = null;
      let col = null;
      const s = document.getSelection();
      const n = s && s.rangeCount ? s.getRangeAt(0).startContainer : null;
      if (!marcas && n && area.contains(n)) {
        for (let e = n.nodeType === 1 ? n : n.parentElement; e && e !== area;
          e = e.parentElement) {
          const [pone, quita] = formatoDe(e);
          k |= pone & ~quita;
          if (!m && e.getAttribute('data-m')) m = e.getAttribute('data-m');
          if (!td && (e.tagName === 'TD' || e.tagName === 'TH')) td = e;
          if (!col && e.classList.contains('ed-col')) col = e;
        }
      }
      const pulsa = (a, si) => {
        const b = boton(a);
        if (b) b.setAttribute('aria-pressed', String(!!si));
      };
      pulsa('negrita', k & 4);
      pulsa('cursiva', k & 2);
      pulsa('rubrica', k & 1);
      pulsa('centro', m === '^');
      pulsa('titulo', m === '#');
      pulsa('marcas', marcas);
      caja.querySelectorAll('.ed-barra [data-ed]').forEach((b) => {
        const a = b.dataset.ed;
        b.disabled = marcas ? a !== 'marcas'
          : (td && ['menos', 'mas', 'centro', 'titulo', 'tabla', 'columnas']
            .includes(a)) || (col && a === 'columnas')
            || (a === 'deshaz' && pos <= 0 && !reloj)
            || (a === 'rehaz' && pos >= pila.length - 1);
      });
      ctx.querySelector('[data-g="tabla"]').hidden = !td;
      ctx.querySelector('[data-g="cols"]').hidden = !col;
      ctx.hidden = !td && !col;
      if (td) {
        pulsa('enc', td.closest('table').rows[0].cells[0].tagName === 'TH');
        boton('enc').disabled = td.closest('table').rows.length < 2;
      }
      if (col) {
        boton('columna+').disabled = col.parentElement.children.length
          >= MAX_COLUMNAS;
      }
    }
    let pendiente = false;
    function alMover() {
      if (pendiente) return;
      pendiente = true;
      requestAnimationFrame(() => {
        pendiente = false;
        estado();
      });
    }
    document.addEventListener('selectionchange', alMover);

    // la barra se queda pegada justo debajo de la cabecera de la app, que
    // también se queda arriba y cambia de alto
    const cab = document.getElementById('cabecera');
    let midiendo = false;
    const pegaBarra = () => {
      if (midiendo) return;
      midiendo = true;
      requestAnimationFrame(() => {
        midiendo = false;
        if (!caja.isConnected) {
          window.removeEventListener('scroll', pegaBarra);
          window.removeEventListener('resize', pegaBarra);
          if (cab) cab.removeEventListener('transitionend', pegaBarra);
          return;
        }
        caja.style.setProperty('--ed-arriba', (cab
          ? Math.max(0, Math.round(cab.getBoundingClientRect().bottom)) : 0) + 'px');
      });
    };
    window.addEventListener('scroll', pegaBarra, { passive: true });
    window.addEventListener('resize', pegaBarra);
    if (cab) {
      // al bajar se encoge (.compacta), y eso no siempre trae un scroll
      cab.addEventListener('transitionend', pegaBarra);
      if (window.ResizeObserver) {
        const ro = new ResizeObserver(() => {
          if (caja.isConnected) pegaBarra();
          else ro.disconnect();
        });
        ro.observe(cab);
      }
    }
    pegaBarra();

    caja.addEventListener('mousedown', (ev) => {
      // que la barra no se lleve la selección
      if (ev.target.closest('.ed-barra, .ed-ctx')) ev.preventDefault();
    });
    caja.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-ed]');
      if (!b || b.disabled || !caja.contains(b)) return;
      const hace = ACCIONES[b.dataset.ed];
      if (hace) hace();
    });

    area.addEventListener('input', (ev) => {
      sincroniza();
      // tras un título, el renglón nuevo vuelve a ser texto
      if (ev.inputType === 'insertParagraph') {
        const d = deLaSeleccion('[data-m="#"], [data-m="##"]');
        if (d && !d.textContent.trim()) d.removeAttribute('data-m');
      }
      clearTimeout(reloj);
      reloj = setTimeout(() => { apunta(); estado(); }, 500);
    });
    area.addEventListener('beforeinput', (ev) => {
      if (ev.inputType === 'historyUndo') { ev.preventDefault(); deshaz(); }
      if (ev.inputType === 'historyRedo') { ev.preventDefault(); rehaz(); }
    });

    const celda = () => deLaSeleccion('td, th');
    function saltaCelda(td, d) {
      const cs = Array.from(td.closest('table').querySelectorAll('td, th'));
      const i = cs.indexOf(td) + d;
      if (i >= cs.length) {
        ACCIONES['fila+']();
        return;
      }
      if (i < 0) return;
      cs[i].focus();
      const r = document.createRange();
      r.selectNodeContents(cs[i]);
      r.collapse(false);
      const s = document.getSelection();
      s.removeAllRanges();
      s.addRange(r);
    }

    area.addEventListener('keydown', (ev) => {
      if (ev.isComposing) return;
      const mod = (ev.ctrlKey || ev.metaKey) && !ev.altKey;
      const k = ev.key.toLowerCase();
      if (mod && k === 'z') {
        ev.preventDefault();
        if (ev.shiftKey) rehaz();
        else deshaz();
        return;
      }
      if (mod && k === 'y') { ev.preventDefault(); rehaz(); return; }
      if (mod && k === 'b') { ev.preventDefault(); ACCIONES.negrita(); return; }
      if (mod && k === 'i') { ev.preventDefault(); ACCIONES.cursiva(); return; }
      // el subrayado no es de aquí: no tiene marca, y se perdería al guardar
      if (mod && k === 'u') { ev.preventDefault(); return; }
      const td = celda();
      if (ev.key === 'Tab' && !mod) {
        ev.preventDefault();
        if (td) saltaCelda(td, ev.shiftKey ? -1 : 1);
        else opera(sangria(ev.shiftKey ? -1 : 1));
        return;
      }
      if (ev.key === 'Enter' && td) {
        ev.preventDefault();
        document.execCommand('insertLineBreak');
      }
    });

    area.addEventListener('paste', (ev) => {
      const cd = ev.clipboardData;
      if (!cd) return;
      ev.preventDefault();
      const html = cd.getData('text/html');
      let M = html ? deHtml(html) : deTexto(cd.getData('text/plain'));
      if (!M.trim()) return;
      apunta();
      if (!document.getSelection().isCollapsed) document.execCommand('delete');
      const td = celda();
      if (td) {
        // en una casilla cabe un renglón tras otro, y nada más
        M = M.split('\n').filter((x) => x.trim() && !valla(x.trim()))
          .map((x) => {
            const g = guarda(x.trim());
            const fila = g.startsWith('|') ? celdas(g).filter(Boolean)
              .join(' · ') : g.replace(RX_PREFIJO, '');
            return reescapa(fila);
          }).join('<br>');
      } else {
        if (deLaSeleccion('.ed-col')) {
          M = M.split('\n').filter((x) => !valla(x.trim())).join('\n');
        }
        if (M.includes('\n')) {
          const L = M.split('\n');
          if (esFila(L[0]) || L[0].trim() === '[columnas]') M = '\n\n' + M;
          const u = L[L.length - 1];
          if (esFila(u) || u.trim() === '[/columnas]') M += '\n\n';
        }
      }
      const f = foto();
      pon(f.includes(INI) ? f.replace(FIN, '').replace(INI, M + INI)
        : f + '\n' + M + INI);
      apunta();
    });

    pon(ta.value);
    apunta();
    estado();
    return {
      caja: caja,
      valor: () => (ta.hidden ? aMarcas(area, null) : ta.value)
    };
  }

  window.EditorTexto = { monta: monta, aDom: aDom, aMarcas: aMarcas,
    deBloques: deBloques, aBloques: aBloques, palabras: palabras,
    rotuloEs: rotuloEs, tiradas: tiradas, deHtml: deHtml, deTexto: deTexto };
})();
