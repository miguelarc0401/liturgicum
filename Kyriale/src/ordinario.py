# -*- coding: utf-8 -*-
"""El resto del Kyriale: las misas y los credos que Verbum Gloriae no tiene.

Las partituras salen de GregoBase, <https://gregobase.net/usage/ky>, cuyas
transcripciones son de dominio público (CC0). Se toman las de la edición de
Solesmes de 1961, que es la misma de donde copia Verbum Gloriae: cada una
lleva dicha su página del Liber Usualis y del Graduale Romanum.

Cuál va en cada misa, para qué días es y qué despedida toma la que no la trae
está leído en esos dos libros, no supuesto (Liber, págs. 16-77; Graduale,
4*-74* y su índice).

Los textos no hay que buscarlos: el Ordinario dice siempre lo mismo, y el
latín y el castellano son los que Verbum Gloriae pone en la misa VIII y en el
Credo III. Sólo los de la misa de difuntos, que cambian, van escritos aquí.

Lo usa 2_extraer.py; el paquete lo trae 1_bajar.py.
"""

import re
import unicodedata
import zipfile

ROMANO = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII']

# Con quién se dice cada tono, cuando una misa trae dos.
VIGILIA = '_Desde la Vigilia pascual hasta el sábado «in albis»:_'
TRAS_OCTAVA = ('_Desde el domingo «in albis» hasta el sábado de la semana de '
               'Pentecostés:_')
O_BIEN = '_O bien:_'
O_MAS_COMUN = '_O bien, que es lo más corriente:_'

# Lo que dice el libro de las despedidas.
COMO_XV = ('Se despide con el «Ite» de la misa XV, que puede servir en '
           'cualquiera, menos con el aleluya de Pascua.')
COMO_II = 'La misa III se despide como la II.'
COMO_IX = 'La misa X se despide como la IX.'
PROCESION = ('El «Benedicamus» se dice en lugar del «Ite» cuando a la misa le '
             'sigue una procesión.')

II_ITE = [1280, O_MAS_COMUN, 804, 16096]

# número, nombre, para qué días; Kyrie, Gloria, Sanctus, Agnus, despedida; y
# lo que hay que decir de la despedida. Los números son los de GregoBase.
MISAS = [
    ('I', 'Lux et origo', 'Tiempo pascual',
     [1143], [2980], [300], [2977], [VIGILIA, 2988, TRAS_OCTAVA, 2987], ''),
    ('II', 'Kyrie fons bonitatis', 'Fiestas de I clase',
     [309], [862], [1279], [555], II_ITE, PROCESION),
    ('III', 'Kyrie Deus sempiterne', 'Fiestas de I clase',
     [825], [71], [566], [578], II_ITE, COMO_II + ' ' + PROCESION),
    ('IV', 'Cunctipotens Genitor Deus', 'Fiestas de II clase',
     [1061], [2978], [2518], [264], [353, 2856], PROCESION),
    ('V', 'Kyrie magnæ Deus potentiæ', 'Fiestas de II clase',
     [474], [337], [2984], [1241], [1006], ''),
    ('VI', 'Kyrie Rex Genitor', 'Fiestas de II clase',
     [2903], [321], [431], [387], [1160], ''),
    ('VII', 'Kyrie Rex splendens', 'Fiestas de II clase',
     [1262], [721], [1089], [2985], [31], ''),
    ('IX', 'Cum jubilo', 'Fiestas de la Santísima Virgen',
     [2976], [2771], [587], [707], [2989, 2902], PROCESION),
    ('X', 'Alme Pater', 'Fiestas de la Santísima Virgen',
     [795], [1204], [2770], [2981], [2989, 2902], COMO_IX + ' ' + PROCESION),
    ('XII', 'Pater cuncta', 'Fiestas de III clase',
     [2068], [2114], [1062], [759], [37], ''),
    ('XIII', 'Stelliferi Conditor orbis', 'Fiestas de III clase',
     [137], [2107], [1067], [2886], [878, 2952], PROCESION),
    ('XIV', 'Jesu Redemptor', 'Fiestas de III clase',
     [441], [908], [2979], [2076], [2986], ''),
    ('XV', 'Dominator Deus', 'Conmemoraciones y ferias del tiempo de Navidad',
     [393], [2975], [386], [959], [620],
     'Este «Ite» puede servir en cualquier misa, menos con el aleluya de '
     'Pascua.'),
    ('XVI', '', 'Ferias del año',
     [545], [], [2990], [1336], [620], ''),
    ('XVII', '', 'Domingos de Adviento y de Cuaresma',
     [272, O_BIEN, 168], [], [871], [1137], [620], COMO_XV),
    ('XVIII', 'Deus Genitor alme', 'Ferias de Adviento y de Cuaresma, '
     'vigilias, témporas y rogativas',
     [2522], [], [298], [2412], [620, 2227], COMO_XV + ' ' + PROCESION),
]
# las dos que da el sitio, que no dice para qué son
DEL_SITIO = {
    'misa-viii-de-angelis': 'Fiestas de II clase',
    'misa-xi-orbis-factor': 'Domingos del año',
}
DIFUNTOS = ('Misa de difuntos', [541], [298], [2118], [823])
CREDOS = [('I', 344), ('II', 2983), ('IV', 678), ('V', 955), ('VI', 2934)]
CREDO_I = ('Es el tono auténtico del Credo; los demás se cantan donde hay '
           'costumbre.')
CREDO_III = 'credo-iii'

AGNUS_DIFUNTOS = (
    ['Agnus Dei, qui tollis peccáta mundi: dona eis réquiem.\n'
     'Agnus Dei, qui tollis peccáta mundi: dona eis réquiem.\n'
     'Agnus Dei, qui tollis peccáta mundi: dona eis réquiem sempitérnam.'],
    ['Cordero de Dios, que quitas los pecados del mundo, dales el descanso.\n'
     'Cordero de Dios, que quitas los pecados del mundo, dales el descanso.\n'
     'Cordero de Dios, que quitas los pecados del mundo, dales el descanso '
     'eterno.'])
REQUIESCANT = (['Requiéscant in pace.\n_℟._ Amen.'],
               ['Descansen en paz.\n_℟._ Amén.'])

# La primera palabra viene en mayúsculas, y casi siempre sin su acento.
PRIMERAS = {'kyrie': 'kýrie', 'gloria': 'glória', 'sanctus': 'sanctus',
            'agnus': 'agnus', 'ite': 'ite', 'credo': 'credo',
            'benedicamus': 'benedicámus', 'requiescant': 'requiéscant',
            'maria': 'maría'}

SILABA = re.compile(r'([^()]*)(\([^()]*\))')


def lee(ruta):
    """Las partituras del paquete, por su número."""
    sale = {}
    with zipfile.ZipFile(ruta) as z:
        for n in z.namelist():
            m = re.search(r'--(\d+)\.gabc$', n)
            if m:
                sale[int(m.group(1))] = z.read(n).decode('utf-8')
    return sale


def capitular(num, g):
    """La primera palabra, como la lleva el sitio: la inicial aparte y el
    resto en versalitas, «<c>K</c><sc>ý</sc>(…)<sc>ri</sc>(…)»."""
    clave = re.match(r'\s*\([^)]*\)\s*', g)
    pares, resto = [], g[clave.end():]
    while True:
        m = SILABA.match(resto)
        if not m or (pares and re.match(r'[\s*]', m.group(1) or ' ')):
            break
        pares.append([m.group(1), m.group(2)])
        resto = resto[m.end():]
    letras = ''.join(t for t, _ in pares)
    palabra = re.sub(r'[^a-z]', '', unicodedata.normalize(
        'NFD', letras.lower()))
    if palabra not in PRIMERAS:
        raise SystemExit('GregoBase %d empieza por «%s»' % (num, letras))
    con, i, sale = PRIMERAS[palabra], 0, ''
    for t, notas in pares:
        n = len(re.match(r'[^\W\d_]*', t).group(0))
        trozo, cola = con[i:i + n], t[n:]
        i += n
        if not sale:
            sale = '<c>%s</c>' % trozo[0].upper()
            trozo = trozo[1:]
        sale += ('<sc>%s</sc>' % trozo if trozo else '') + cola + notas
    return clave.group(0).strip() + sale + resto


def dos_letras(g):
    """El «Ite» de la misa XII trae la respuesta debajo, entre corchetes,
    con las mismas notas: «te,[o](…)». Se pone detrás, como en las demás."""
    if not re.search(r'\[[^\]]*\]\(', g):
        return g
    clave = re.match(r'\s*\([^)]*\)', g)
    arriba, abajo, sigue = '', '', False
    for t, notas in SILABA.findall(g[clave.end():]):
        t = re.sub(r'<v>.*?</v>', '', t)
        m = re.match(r'(\s*)(.*?)-?\[(.*?)(-?)\]$', t, re.S)
        if m:
            arriba += m.group(1) + m.group(2) + notas
            # abajo las palabras se parten por otro sitio: lo dice el guion
            abajo += ('' if sigue else m.group(1)) + m.group(3) + notas
            sigue = bool(m.group(4))
        else:
            arriba += t + notas
            abajo += t + notas
    return clave.group(0) + arriba + ' (Z) <sp>R/</sp> ' + abajo.strip()


def hechura(num, g):
    """Las notas y la letra, escritas como las del sitio."""
    # lo que es para componer en TeX: anchos, y no dejar que parta un renglón
    g = re.sub(r'</?(?:clear|nlba)>', '', g)
    g = re.sub(r'/?\[-?[\d.]+\]', '/', g)
    g = re.sub(r'\[(?:oll|ull|oh)(?::[^\]]*\{\d?|:?\})\]', '', g)
    g = re.sub(r'(?<=[._])\d', '', g)
    g = re.sub(r'<i>([^<]*)\{(\w+)\}</i>', r'<i>\1\2</i>', g)
    g = dos_letras(g)
    g = re.sub(r'\(Z-\)', '(Z)', g)
    # la letra: las dos ligaduras, y los dos puntos pegados a su palabra. La
    # «~» de la letra es un hueco; la de las notas, la licuescencia
    g = SILABA.sub(lambda m: m.group(1).replace('ae', 'æ').replace('aé', 'ǽ')
                   .replace('áe', 'ǽ').replace('~', ' ') + m.group(2), g)
    g = re.sub(r'(<sp>[RV]/</sp>)\.', r'\1', g)
    g = re.sub(r'\s+', ' ', g).strip()
    # la respuesta que viene sin su ℟
    g = re.sub(r'\(Z\) (?!<sp>)De\(', '(Z) <sp>R/</sp> De(', g)
    g = re.sub(r' ([:;?!])(?=\()', r'\1', g)
    # el asterisco, en su sitio y no dentro de la sílaba que le sigue, que es
    # como sale en rojo
    g = re.sub(r'\(,\) (\*{1,2}) (?=[^\s(])', r'\1(,) ', g)
    g = re.sub(r'(?<=\)) (\*{1,2}) (?=[^\s(])', r' \1() ', g)
    return capitular(num, g)


def partitura(num, crudo):
    """Una partitura de GregoBase, como las otras: {g, a}, su modo y los
    libros donde está."""
    cab, g = crudo.split('%%', 1)
    dato = dict(re.findall(r'^([\w-]+):\s*(.*?);?\s*$', cab, re.M))
    g = hechura(num, re.sub(r'%.*', '', g))
    modo = int(dato.get('mode', '0') or 0)
    p = {'g': g}
    if modo:
        p['a'] = [ROMANO[modo]]
    libros = []
    for x in dato.get('book', '').split(' & '):
        # «239P» es del Propio, donde el libro lo repite
        if x and not x.endswith('P'):
            libros.append(x.replace('The Liber Usualis', 'Liber Usualis'))
    return p, modo, libros


def pieza(titulo, que, gb, la, es, nota=None):
    """Un canto de una misa: sus partituras, con lo que va escrito entre una
    y otra, su texto y sus libros."""
    d = {'t': titulo, 'la': la, 'es': [['', es]], 'p': []}
    libros = []
    for x in que:
        if isinstance(x, str):
            d['p'].append([x])
            continue
        p, modo, suyos = partitura(x, gb[x])
        d['p'].append(p)
        if modo and 'm' not in d:
            d['m'] = modo
        libros += [y for y in suyos if y not in libros]
    if nota:
        d['nota'] = [nota]
    d['libros'] = libros
    return d


def slug(t):
    t = t.lower().replace('æ', 'ae')
    return re.sub(r'[^a-z0-9]+', '-', t).strip('-')


def arma(gb, viii, credo):
    """Las misas y los credos que faltan. `viii` y `credo` son los del sitio,
    de donde se toman los textos."""
    de = {re.match(r'\w+', x['t']).group(0): x for x in viii['misa']}
    texto = lambda x: (x['la'], x['es'][0][1])
    kyrie, gloria, sanctus, agnus, ite = (
        texto(de[k]) for k in ('Kyrie', 'Gloria', 'Sanctus', 'Agnus', 'Ite'))
    nota_kyrie = de['Kyrie']['nota'][0]
    cantos = []
    for num, nombre, para, k, g, s, a, i, dicho in MISAS:
        t = ('Misa %s %s' % (num, nombre)).strip()
        con_b = any(x in i for x in (16096, 2856, 2902, 2952, 2227))
        n = 2 if con_b else 1
        ps = [pieza('Kyrie ' + num, k, gb, *kyrie, nota=nota_kyrie)]
        if g:
            ps.append(pieza('Gloria ' + num, g, gb, *gloria))
        ps += [pieza('Sanctus ' + num, s, gb, *sanctus),
               pieza('Agnus Dei ' + num, a, gb, *agnus),
               pieza(('Ite y Benedicamus ' if con_b else 'Ite missa est ')
                     + num, i, gb, ite[0][:n], ite[1][:n], nota=dicho)]
        cantos.append({'k': slug(t), 't': t, 'sub': para, 'cats': ['misas'],
                       'gb': 1, 'misa': ps})
    t, k, s, a, r = DIFUNTOS
    cantos.append({
        'k': slug(t), 't': t, 'sub': 'Ordinario de la misa de Réquiem',
        'cats': ['misas', 'de-difuntos'], 'gb': 1, 'misa': [
            pieza('Kyrie', k, gb, *kyrie, nota=nota_kyrie),
            pieza('Sanctus', s, gb, *sanctus),
            pieza('Agnus Dei', a, gb, *AGNUS_DIFUNTOS),
            pieza('Requiescant in pace', r, gb, *REQUIESCANT)]})
    for num, n in CREDOS:
        x = pieza('Credo ' + num, [n], gb, *texto(credo),
                  nota=CREDO_I if num == 'I' else None)
        x.update(k='credo-' + num.lower(), cats=['credos'], gb=1)
        cantos.append(x)
    return cantos


NUMERO = {r: i for i, r in enumerate(
    'I II III IV V VI VII VIII IX X XI XII XIII XIV XV XVI XVII XVIII'.split())}


def orden(c):
    """Dentro del Ordinario: por el número, y los difuntos al final."""
    m = re.match(r'(?:Misa|Credo) ([IVX]+)\b', c['t'])
    return NUMERO[m.group(1)] if m else 99
