# -*- coding: utf-8 -*-
"""Fase 2 — de las páginas bajadas a los datos de la app.

Lee `cache/kyriale/` y escribe `app/datos/kyriale.json`: cada canto con su
partitura en GABC, su texto latino, el castellano, para qué se usa y los
libros de donde sale. Lo que no cuadra va a `Kyriale/datos/kyriale_qa.txt`.

La página trae a la izquierda la partitura, a veces en varias imágenes y con
texto entre medias —los versos de un salmo, las invocaciones de una
letanía—, y a la derecha los textos. El GABC viene en un solo fichero con sus
partituras seguidas, una por imagen y en el mismo orden: se empareja cada
imagen con la suya, y así cada texto queda en su sitio entre las dos que le
tocan. La misa son cinco cantos en una página, cada uno con lo suyo.

Las misas y los credos que el sitio no tiene los arma `ordinario.py`, con las
partituras de GregoBase y los textos de los que sí tiene.

El texto lleva tres marcas, y ninguna más:

    _x_   la rúbrica: el número del verso, ℣., ℟., el asterisco, «T. P.»
    {x}   la cursiva: la respuesta de la letanía, y en los versos de un
          salmo las sílabas que preparan la cadencia
    [x]   la negrita: en esos mismos versos, las del acento

Del GABC se quitan los saltos de renglón que el sitio puso para el ancho de
su página, que la app los hace al ancho del teléfono; los que separan una
parte de otra —la antífona del salmo— se quedan.

    python Kyriale/src/2_extraer.py
"""

import glob
import html
import json
import os
import re
import sys
import unicodedata
from collections import Counter

RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(
    os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(RAIZ, 'src'))
import erratas  # noqa: E402
import ordinario  # noqa: E402

CACHE = os.path.join(RAIZ, 'cache', 'kyriale')
DESTINO = os.path.join(RAIZ, 'app', 'datos', 'kyriale.json')
QA = os.path.join(RAIZ, 'Kyriale', 'datos', 'kyriale_qa.txt')
SITIO = 'https://www.verbumgloriae.es/'
FUENTE = 'Verbum Gloriae, verbumgloriae.es, con licencia copyleft'
# El Ordinario va en tres apartados, que con el Kyriale entero son 27 cantos
ORDINARIO = [['misas', 'Misas'], ['credos', 'Credos'],
             ['aspersion', 'Aspersión del agua bendita']]
ROMANO = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII']

ANTIFONA = '<c><i>Ant.</i></c>'

qa = []


def nota(canto, que):
    qa.append('%s: %s' % (canto, que))


# ------------------------------------------------------------- el texto

def liso(s):
    """Sin marcas y en un renglón."""
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', s))).strip()


# Los títulos que la fuente escribe de otra manera que ella misma en los demás.
TITULOS = {
    'Litaniæ Santissimi Nominis Jesu': 'Litaniæ Sanctissimi Nominis Jesu',
    'Maria Mater gratiae': 'Maria Mater gratiæ',
    'Omni die dic Mariae': 'Omni die dic Mariæ',
    'Paradisi portae': 'Paradisi portæ',
}


def titulo(s):
    s = liso(s)
    return TITULOS.get(s, s)


# lo que en rojo es rúbrica; lo demás en rojo es la inicial del canto
ES_RUBRICA = re.compile(r'^(?:.*[.:]|[*†¶]|x\d|.* .*)$', re.S)


def marca(s):
    """El HTML de un texto, en párrafos: lista de cadenas, con «\\n» entre
    renglón y renglón y las tres marcas."""
    s = html.unescape(re.sub(r'\s*\n\s*', ' ', s)).replace(' ', ' ')
    s = s.replace('​', '')
    sale, pila, abierta = [], [], None

    def pon(txt):
        """El trozo de texto, con la marca que mandan las etiquetas abiertas:
        el rojo gana a la cursiva, y la cursiva a la negrita."""
        nonlocal abierta
        clases = [c for c in pila if c]
        cual = next((c for c in '_{[' if c in clases), None)
        if cual == '_' and not ES_RUBRICA.match(txt.strip()) \
                and '{' not in clases:
            cual = None
        if cual != abierta and txt.strip():
            cierra()
            if cual:
                # el espacio, fuera de la marca
                n = len(txt) - len(txt.lstrip())
                sale.append(txt[:n] + cual)
                txt = txt[n:]
            abierta = cual
        sale.append(txt)

    def cierra():
        nonlocal abierta
        if not abierta:
            return
        fin = {'_': '_', '{': '}', '[': ']'}[abierta]
        cola = ''
        while sale and not sale[-1].strip():
            cola = sale.pop() + cola
        ult = sale.pop()
        cola = ult[len(ult.rstrip()):] + cola
        sale.append(ult.rstrip() + fin + cola)
        abierta = None

    for et, txt in re.findall(r'(<[^>]+>)|([^<]+)', s):
        if txt:
            pon(txt)
            continue
        m = re.match(r'<(/?)(\w+)([^>]*)>', et)
        if not m:
            continue
        cierre, nom, resto = m.group(1), m.group(2).lower(), m.group(3)
        if nom in ('br', 'p', 'div'):
            cierra()
            sale.append('\n' if nom == 'br' else '\n\n')
        elif cierre:
            if pila:
                pila.pop()
        else:
            pila.append('{' if nom in ('em', 'i') else
                        '[' if nom in ('strong', 'b') else
                        '_' if re.search(r'#(?:ff0000|d20a11)', resto) else '')
    cierra()
    t = ''.join(sale)
    t = re.sub(r'[ \t]+', ' ', t)
    t = re.sub(r' ?\n ?', '\n', t)
    # dos marcas iguales pegadas son una
    t = t.replace('}{', '').replace('][', '')
    # la rúbrica en cursiva es rúbrica: «{Salmo 142}» solo en su renglón,
    # «Durante el Adviento:»
    t = re.sub(r'^\{([^}\n]+[:.)\d])\}$', r'_\1_', t, flags=re.M)
    t = re.sub(r'\{(Ant\.|Ps\.|Sal\.|T\. ?P\.|iij\.|x\d|\(tres veces\.\)|\(ter\.\))\}',
               r'_\1_', t)
    return [p.strip('\n ') for p in re.split(r'\n{2,}', t) if p.strip('\n ')]


# ------------------------------------------------------------- el GABC

SILABA = re.compile(r'([^()]*)(\([^()]*\))')


def etiquetas(t):
    """Una sílaba con sus etiquetas bien cerradas. El sitio las escribe a
    mano, y hay una docena mal: «<b>mun<b>», «</sc>e</sc>», «<c>O»."""
    trozos = re.split(r'(</?\w+>)', t)
    sale, abiertas = [], []
    for i, x in enumerate(trozos):
        m = re.match(r'<(/?)(\w+)>$', x)
        if not m:
            sale.append(x)
            continue
        nom = m.group(2)
        if m.group(1) and nom not in abiertas:
            # cierra lo que no se abrió: si luego se vuelve a cerrar, era la
            # de abrir; si no, sobra
            if '</%s>' % nom not in trozos[i + 1:]:
                continue
            abiertas.append(nom)
            sale.append('<%s>' % nom)
        elif m.group(1) or nom in abiertas:
            while abiertas:
                y = abiertas.pop()
                sale.append('</%s>' % y)
                if y == nom:
                    break
        else:
            abiertas.append(nom)
            sale.append(x)
    return ''.join(sale) + ''.join('</%s>' % y for y in reversed(abiertas))


def desdobla(g):
    """Dos letanías ponen tres letras bajo las mismas notas, «Pro|Pro|Ab»,
    una encima de otra. En un teléfono se leen mejor seguidas, cada una con
    sus notas, y dicen lo mismo."""
    if '|' not in g:
        return g
    clave = re.match(r'\s*(\([cf]b?\d\))?', g)
    silabas = SILABA.findall(g[clave.end():])
    con = [i for i, (t, _) in enumerate(silabas) if '|' in t]
    antes, medio = silabas[:con[0]], silabas[con[0]:con[-1] + 1]
    luego = silabas[con[-1] + 1:]
    # lo que sigue hasta la doble barra es del final de las tres
    n = next((i + 1 for i, (_, m) in enumerate(luego) if m == '(::)'), 0)
    medio, luego = medio + luego[:n], luego[n:]
    letras = max(t.count('|') for t, _ in medio) + 1
    versos = []
    for k in range(letras):
        v = []
        for t, m in medio:
            xs = t.split('|') if '|' in t else [t] * letras
            v.append([xs[k] if k < len(xs) else '', m])
        # la letra que empieza una nota más tarde toma la nota de recitado
        while len(v) > 1 and not v[0][0].strip() and v[1][1] == '()':
            v[0][0] = v.pop(1)[0]
        versos.append(''.join(t + m for t, m in v))
    junta = lambda xs: ''.join(t + m for t, m in xs)
    return (clave.group(0) + junta(antes) + ' (Z) '.join(versos)
            + junta(luego))


def partituras(canto, crudo):
    """Las partituras de un fichero, cada una con su cabecera y sus notas."""
    s = crudo.decode('utf-8-sig').replace('\r\n', '\n').replace('\r', '\n')
    s = s.replace('﻿', '')
    trozos = []
    for t in re.split(r'^(?:- ?){3,}[ \t]*$', s, flags=re.M):
        if '%%' in t:
            trozos.append(t)
        elif t.strip():
            nota(canto, 'un trozo de GABC sin cabecera: ' + t.strip()[:60])
    return [una_partitura(canto, t) for t in trozos]


def rotulo(a):
    """Lo que va sobre la capitular, escrito siempre igual: la fuente pone
    «Ant», «A/.» y «Ant. II. D», y un modo en cifras árabes."""
    a = re.sub(r'^[Aa]/\.?\s*', 'Ant. ', a).strip()
    a = re.sub(r'\b([IVX]+)\.', r'\1', a)
    a = re.sub(r'^(Ant|Seq|Hymn|Ad Magnif)$', r'\1.', a)
    return {'2.': 'II'}.get(a, a)


def una_partitura(canto, s):
    cab, cuerpo = s.split('%%', 1)
    if '%%' in cuerpo:
        nota(canto, 'dos cabeceras seguidas en una partitura')
    datos = {}
    for k, v in re.findall(r'^\s*([\w -]+?)\s*:\s*(.*?);?\s*$', cab, re.M):
        datos.setdefault(k.lower(), []).append(v.strip().rstrip(';').strip())
    g = re.sub(r'%.*', '', cuerpo)
    m = re.search(r'gregobase\S*/chant/(\d+)', cab)
    if m:
        g = ordinario.hechura(int(m.group(1)), g)
    # el salto que justifica el renglón es del ancho de la página de ellos;
    # el que lo deja a medias («Z») separa una parte de otra
    g = re.sub(r'\(z0?\)', '', g)
    g = re.sub(r"\(([^()]+?)z\)", r'(\1)', g)
    g = re.sub(r'\(([^()]*?)\s+\)', r'(\1)', g)
    # «(ter.)» va escrito para TeX, y los paréntesis son de las notas: la
    # app lo dice sin ellos
    g = re.sub(r'<v>\(?(.*?)\)?</v>', r'\1', g)
    # la «A» cruzada de la antífona no está en las letras de la app, y ℟. y ℣.
    # traen ya su punto
    g = re.sub(r'<sp>A/</sp>\.?', ANTIFONA, g)
    g = re.sub(r'(<sp>[RV]/</sp>)\.', r'\1', g)
    g = re.sub(r'[ \t\n]+', ' ', g).strip()

    def cierra(m):
        t = etiquetas(m.group(1))
        if t != m.group(1):
            nota(canto, 'GABC mal cerrado: «%s» → «%s»' % (
                m.group(1).strip(), t.strip()))
        return t + m.group(2)
    g = desdobla(SILABA.sub(cierra, g))
    p = {'g': g}
    if datos.get('initial-style', datos.get('intial-style', ['1']))[0] == '0' \
            or not re.match(r'\s*(?:\([^)]*\))?\s*(?:<c>)?\s*[^\W\d_]', g):
        p['s'] = 1                                # sin capitular
    an = [re.sub(r'</?\w+>', '', a).strip() for a in datos.get('annotation', [])]
    an = [rotulo(a) for a in an if a]
    if an:
        p['a'] = an
    modo = datos.get('mode', [''])[0]
    return p, int(modo) if modo.isdigit() and 0 < int(modo) < 9 else 0


# ------------------------------------------------------------- la página

MODULO = re.compile(r'<div class="et_pb_module (et_pb_(?:text|image|blurb|'
                    r'accordion|audio|video))[ _"]')
ADORNO = re.compile(r'/(?:sep\d|Separador|adorno|deo-gratias)', re.I)


def modulos(b):
    """Los trozos de la página, en su orden: [clase, html]."""
    ms = list(MODULO.finditer(b))
    return [(m.group(1)[6:], b[m.start():(ms[i + 1].start()
             if i + 1 < len(ms) else len(b))]) for i, m in enumerate(ms)]


def interior(h, clase):
    m = re.search(r'class="%s[^"]*">(.*?)</div>' % clase, h, re.S)
    return m.group(1) if m else ''


def pliegues(h):
    """Los del acordeón: {rótulo: html}."""
    return [(liso(t), c) for t, c in re.findall(
        r'et_pb_toggle_title">(.*?)</h\d>\s*<div class="et_pb_toggle_content '
        r'clearfix">(.*?)</div>', h, re.S)]


def libros(h):
    """Los libros de donde sale, sin los enlaces a otras páginas."""
    h = re.sub(r'<a [^>]*>.*?</a>', '', h, flags=re.S)
    h = re.sub(r'<(?:br ?/?|/?p|/?div)[^>]*>', '\n', h)
    xs = []
    for t in re.split(r'\n|•', h):
        t = liso(t).strip(' .​')
        t = re.sub(r'^Fuentes utilizadas:?', '', t).strip()
        if len(t) > 2 and t not in xs:
            xs.append(t)
    return xs


def textos(canto, pls, d):
    """El latín y el castellano, que a veces son dos: en verso y en prosa."""
    for t, c in pls:
        if t in ('Texto en latín', 'Latín'):
            d['la'] = marca(c)
        elif re.match(r'Texto en español|Español', t):
            m = re.search(r'\((\w+)\)', t)
            d.setdefault('es', []).append(
                [m.group(1).capitalize() if m else '', marca(c)])
        elif t == 'Fuentes':
            d['libros'] = libros(c)
        elif t != 'Descargas':
            nota(canto, 'pliegue que no conozco: ' + t)
    for k in ('la', 'es'):
        if not d.get(k):
            nota(canto, 'sin texto en ' + ('latín' if k == 'la' else 'español'))


def gabcs(slug):
    """Las partituras de un canto, un grupo por fichero."""
    fs = sorted(glob.glob(os.path.join(CACHE, glob.escape(slug) + '.[0-9].gabc'))) \
        or [os.path.join(CACHE, slug + '.gabc')]
    return [partituras(slug, open(f, 'rb').read()) for f in fs]


# Donde una sola partitura son varias imágenes, por dónde se parte: lo que
# empieza cada trozo. En los salmos y las antífonas «O», el primer verso y la
# antífona repetida; en las letanías del Nombre de Jesús, cada parte.
CORTES = {
    'litaniae-sanctissimi-nominis-jesu': [
        '<i>Pa</i>', r'1\. <i>Je</i>', 'Pro', r'A\(h\)gnus', r'O\(h\)ré'],
}
REPITE = ANTIFONA
# En estos, la antífona repetida al acabar el salmo tiene su imagen y el
# fichero no la trae: es la del principio, sin la capitular ni el asterisco.
SIN_REPETIR = ('quicumque-vult', 'domine-exaudi', 'qui-habitat',
               'inclina-domine')


def parte(slug, p, n):
    """Una partitura, partida en `n`. Cada trozo empieza con la clave."""
    g = p['g']
    clave = re.match(r'\([cf]b?\d\)', g).group(0)
    marcas = CORTES.get(slug) or ([r'1\. ', REPITE] if n == 3 else [REPITE])
    donde = []
    for m in marcas:
        x = re.compile(r'(?<=[ )])(?:%s)' % m).search(g, donde[-1] if donde else 1)
        if not x:
            return None
        donde.append(x.start())
    if len(donde) != n - 1:
        return None
    trozos = [g[a:b] for a, b in zip([0] + donde, donde + [len(g)])]
    trozos = [re.sub(r'(?:\s*\(Z\))+\s*$', '', t).strip() for t in trozos]
    return [dict(p, g=trozos[0])] + [
        {'g': clave + ' ' + t, 's': 1} for t in trozos[1:]]


def empareja(slug, cosas, ps):
    """Las imágenes, cambiadas por sus partituras. Si no son tantas unas como
    otras, la primera es la que va partida en varias; y si ni así, van todas
    las partituras y luego el texto, y se dice."""
    n = sum(1 for c in cosas if c == 'img')
    if slug in SIN_REPETIR and n == len(ps) + 1:
        g = ps[0][0]['g']
        fin = re.search(r'\(::\)', g).end()
        m = re.match(r'(\([cf]b?\d\)\s*)(.*)', g[:fin], re.S)
        otra = {'g': m.group(1) + REPITE + ' ' + re.sub(
            r' ?\*(\([,;:]*\))', lambda x: '' if x.group(1) == '()'
            else ' ' + x.group(1), re.sub(r'</?s?c>', '', m.group(2))), 's': 1}
        ps = [ps[0], (otra, 0)] + ps[1:]
    if n > len(ps):
        xs = parte(slug, ps[0][0], n - len(ps) + 1)
        if xs:
            ps = [(x, 0) for x in xs] + ps[1:]
    if n != len(ps):
        nota(slug, '%d imágenes y %d partituras' % (n, len(ps)))
        return [p for p, _ in ps] + [c for c in cosas if c != 'img']
    cola = [p for p, _ in ps]
    return [cola.pop(0) if c == 'img' else c for c in cosas]


def canto(slug):
    s = open(os.path.join(CACHE, slug + '.html'), encoding='utf-8').read()
    b = s[s.index('id="main-content"'):]
    b = re.sub(r'<script.*?</script>|<style.*?</style>', '', b, flags=re.S)
    d = {'k': slug, 't': titulo(re.search(r'<title>(.*?)</title>', s).group(1))
         .rsplit(' – ', 1)[0]}
    # las antífonas «O» van también, aparte, con el Adviento
    d['cats'] = [k for k in re.findall(r'project_category-([\w-]+)', b[:3000])
                 if not k.startswith('antifonas-o')]
    grupos = gabcs(slug)
    modos = [m for g in grupos for _, m in g if m]
    ms = modulos(b)
    if len(grupos) > 1:
        return una_misa(slug, d, ms, grupos)
    if modos:
        d['m'] = modos[0]
    cosas = []            # lo de la izquierda, hasta el separador
    izquierda = True
    for cl, h in ms:
        if cl == 'text':
            t = liso(interior(h, 'et_pb_text_inner'))
            if t.startswith('Etiquetas:'):
                d['et'] = [x.strip(' .') for x in t[10:].split(',')]
            elif t.startswith(('Grabación', 'Categorías')) or not t:
                pass
            elif t.startswith('Enlaces de descarga'):
                break
            elif izquierda and not cosas and 'sub' not in d:
                d['sub'] = t
            elif izquierda:
                cosas.append(marca(interior(h, 'et_pb_text_inner')))
        elif cl == 'image':
            src = re.search(r'src="([^"]+)"', h)
            if src and ADORNO.search(src.group(1)):
                izquierda = False
            elif src and izquierda:
                cosas.append('img')
        elif cl == 'blurb':
            aviso(slug, d, h)
        elif cl == 'accordion':
            textos(slug, pliegues(h), d)
    d['p'] = empareja(slug, cosas, grupos[0])
    return d


def aviso(slug, d, h):
    """Los renglones con icono: el uso, la nota y las fuentes."""
    c = interior(h, 'et_pb_blurb_description')
    t = liso(c)
    if t.startswith('Fuentes utilizadas') or '•' in t:
        d['libros'] = libros(c)
    elif re.match(r'(?:Usos?|Otros usos)\b', t):
        d.setdefault('uso', []).append(t)
    elif 'incluid' in t or 'grabación' in t:
        pass      # que trae la oración, se ve; y la grabación no está aquí
    elif t:
        d.setdefault('nota', []).append(t)


def una_misa(slug, d, ms, grupos):
    """Los cinco cantos de una misa, cada uno con su partitura y su texto."""
    d['misa'] = []
    pieza = None
    for cl, h in ms:
        if cl == 'text':
            t = liso(interior(h, 'et_pb_text_inner'))
            if '<h3' in h and re.match(r'Kyrie|Gloria|Sanctus|Agnus|Ite', t):
                pieza = {'t': t, 'n': 0}
                d['misa'].append(pieza)
        elif not pieza:
            if cl == 'blurb':
                aviso(slug, d, h)
        elif cl == 'image' and not ADORNO.search(h):
            pieza['n'] += 1
        elif cl == 'accordion':
            textos(slug + ' ' + pieza['t'], pliegues(h), pieza)
        elif cl == 'blurb' and len(d['misa']) == 1:
            aviso(slug, pieza, h)
    if len(d['misa']) != len(grupos):
        raise SystemExit('%s: %d cantos y %d partituras' % (
            slug, len(d['misa']), len(grupos)))
    for x, g in zip(d['misa'], grupos):
        x.pop('n')
        x['p'] = [p for p, _ in g]
        m = next((m for _, m in g if m), 0)
        if m:
            x['m'] = m
    return d


# --------------------------------------------------------------- todo

def indice(nombre):
    s = open(os.path.join(CACHE, '_%s.html' % nombre), encoding='utf-8').read()
    s = s[s.index('id="main-content"'):]
    vistos = []
    for u in re.findall(r'href="%sproject/([^"/]+)/"' % re.escape(SITIO), s):
        if u not in vistos:
            vistos.append(u)
    cats = [[k, html.unescape(t).strip()] for k, t in re.findall(
        r'data-category-slug="([^"]+)"[^>]*>([^<]+)', s) if k != 'all']
    return vistos, cats


def letra(p):
    """La letra de una partitura, sin notas ni marcas."""
    t = re.sub(r'\[alt:.*?\]|<sp>.*?</sp>', '', p['g'])
    return re.sub(r'<[^>]+>', '', SILABA.sub(r'\1', t))


def llano(t):
    t = unicodedata.normalize('NFD', t.lower())
    t = t.replace('æ', 'ae').replace('œ', 'oe').replace('j', 'i')
    return re.sub(r'[^a-z]', '', t)


def coteja(c):
    """¿Dice la partitura lo que dice el texto? Cuántas de las palabras del
    texto latino están, por su orden, en lo que se canta."""
    for x in c.get('misa', [c]):
        canta = llano(' '.join(letra(p) if isinstance(p, dict)
                               else ' '.join(p) for p in x['p']))
        pals = [llano(w) for q in x.get('la', []) for w in
                re.sub(r'_[^_]*_', ' ', q).split()]
        pals = [w for w in pals if len(w) > 3]
        faltan = [w for w in pals if w not in canta]
        if pals and len(faltan) > .04 * len(pals):
            nota(c['k'] + (' ' + x['t'] if x is not c else ''),
                 '%d de %d palabras del texto no están en las notas: %s' % (
                     len(faltan), len(pals), ' '.join(faltan[:8])))


# las antífonas mayores, por el día en que se cantan
DE_LA_O = ['sapientia', 'adonai', 'radix-jesse', 'clavis-david', 'oriens',
           'rex-gentium', 'emmanuel']


def del_ordinario(c):
    """A uno del Ordinario que da el sitio, su apartado y para qué días es."""
    va = ('misas' if 'misa' in c else 'credos' if c['k'].startswith('credo')
          else 'aspersion')
    c['cats'] = [va] + [k for k in c['cats'] if k != 'ordinarios-de-la-misa']
    if c['k'] in ordinario.DEL_SITIO:
        c['sub'] = ordinario.DEL_SITIO[c['k']]
    elif va == 'credos':
        c.pop('sub', None)     # decía «Credo» debajo de «Credo III»


def orden(c):
    """Las misas y los credos, por su número; lo demás, por el alfabeto, que
    el orden del sitio es el de cuándo se subió cada uno. Las antífonas de
    la O van juntas y del 17 al 23."""
    if c['cats'][0] in ('misas', 'credos', 'aspersion'):
        return ({'misas': 0, 'credos': 1, 'aspersion': 2}[c['cats'][0]],
                ordinario.orden(c), c['k'])
    m = re.match(r'o-(.+)-et-magnificat$', c['k'])
    if m and m.group(1) in DE_LA_O:
        return (3, 0, 'o %d' % DE_LA_O.index(m.group(1)))
    t = c['t'].lower().replace('æ', 'ae').replace('œ', 'oe')
    t = unicodedata.normalize('NFD', t)
    return (3, 0, re.sub(r'[^a-z0-9 ]', '', t))


def main():
    rep, cats = indice('repertorio')
    ordi, _ = indice('ordinarios')
    cats = ORDINARIO + cats
    cantos = [canto(s) for s in ordi + [s for s in rep if s not in ordi]]
    de = {c['k']: c for c in cantos}
    for k in ordi:
        del_ordinario(de[k])
    # y lo que el sitio no tiene, de GregoBase, con los textos del sitio
    cantos += ordinario.arma(
        ordinario.lee(os.path.join(CACHE, '_gregobase_ky.zip')),
        de['misa-viii-de-angelis'], de[ordinario.CREDO_III])
    for c in cantos:
        malas = [k for k in c['cats'] if k not in dict(cats)]
        for k in malas:
            nota(c['k'], 'categoría que no está en el índice: ' + k)
            c['cats'].remove(k)
        if not c['cats']:
            nota(c['k'], 'sin categoría')
        coteja(c)
    cantos.sort(key=orden)
    d = {'fuente': FUENTE, 'sitio': SITIO, 'cats': cats, 'cantos': cantos}
    erratas.aplica('kyriale.json', d)
    with open(DESTINO, 'w', encoding='utf-8', newline='\n') as fh:
        json.dump(d, fh, ensure_ascii=False, separators=(',', ':'))
    os.makedirs(os.path.dirname(QA), exist_ok=True)
    por_cat = Counter(k for c in cantos for k in c['cats'])
    n_part = sum(1 for c in cantos for x in c.get('misa', [c])
                 for p in x['p'] if isinstance(p, dict))
    with open(QA, 'w', encoding='utf-8', newline='\n') as fh:
        fh.write('Kyriale: %d cantos, %d partituras\n\n' % (len(cantos), n_part))
        for k, t in cats:
            fh.write('%4d  %s\n' % (por_cat[k], t))
        fh.write('\nAvisos (%d)\n' % len(qa))
        for x in qa:
            fh.write('  - %s\n' % x)
    print('%d cantos, %d partituras, %.0f kB; %d avisos en %s' % (
        len(cantos), n_part, os.path.getsize(DESTINO) / 1000, len(qa),
        os.path.relpath(QA, RAIZ)))


if __name__ == '__main__':
    main()
