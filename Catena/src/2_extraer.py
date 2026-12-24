# -*- coding: utf-8 -*-
"""Fase 2 — la Catena Aurea, de las páginas bajadas a la app.

Lee `cache/catena/` (la fase 1) y escribe en `app/datos/`:

    catena.json      el índice: los cuatro evangelios, y de cada perícopa su
                     número, su cita, los versículos que abarca, con qué
                     palabras empieza y cuántos comentarios lleva; y los
                     autores, con las veces que hablan
    catena_mt.json   el texto, un fichero por evangelio, que la app pide
    catena_mc.json   cuando se abre: son 6 MB entre los cuatro
    catena_lc.json
    catena_jn.json

**El ancla es la marca de versículo.** Cada perícopa lleva delante su número
en negrita (`<b>3102</b>`: 3000 de san Mateo, 1 del capítulo, 02 del
versículo) y su cita. Ni el sumario ni los encabezados valen de ancla: al
sumario le faltan veinte perícopas, y en el cuerpo unas van con su título en
`<h1>`, otras en `<h2>` y otras como un párrafo cualquiera.

Dentro de la perícopa cada párrafo es una de estas cosas, y así sale:

    ['e', texto]                 el evangelio que se comenta
    ['a', autor, obra, texto]    un comentario: quién (su número en la lista
                                 de autores), en qué obra, y qué dice
    ['l', texto]                 el versículo que se comenta a continuación
    ['p', texto]                 un párrafo sin autor: la continuación del
                                 anterior, o el hilo de santo Tomás
    ['n', texto]                 las notas, donde la fuente las trae

**Lo que se corrige va nombrado.** Los nombres de los Padres vienen escritos
de muchas maneras —Teofilacto, de catorce— y se llevan a una (AUTORES); no
se decide quién es quién: «San Gregorio» se queda así donde la fuente no
dice cuál. Las siglas de la Biblia vienen en francés (Ps, Ac, Jc) y se pasan
a las de la app (SIGLAS). Las llamadas de nota sin nota —la fuente perdió
las notas al pasar a la red— se quitan. Lo que se cambia con la mano está en
REPARACIONES, y si una deja de casar, la fase para y lo dice.

Todo lo demás, y lo que falta en la fuente, sale en `Catena/datos/catena_qa.txt`.

    python Catena/src/2_extraer.py
"""

import json
import os
import re
import sys
from collections import Counter, OrderedDict

RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(
    os.path.abspath(__file__))))
CACHE = os.path.join(RAIZ, 'cache', 'catena')
SALIDA = os.path.join(RAIZ, 'app', 'datos')
QA = os.path.join(RAIZ, 'Catena', 'datos', 'catena_qa.txt')

# la fe de erratas de la app (src/erratas.py): lo corregido desde la app se
# vuelve a poner cada vez que se rehace
sys.path.append(os.path.join(RAIZ, 'src'))
import erratas  # noqa: E402

# clave, nombre, sigla, cómo lo llama la fuente, dónde empieza su cuenta, y
# los versículos de cada capítulo en la numeración de hoy (la del leccionario)
EVANGELIOS = [
    ('mt', 'San Mateo', 'Mt', 'MATEO', 3000,
     [25, 23, 17, 25, 48, 34, 29, 34, 38, 42, 30, 50, 58, 36, 39, 28, 27, 35,
      30, 34, 46, 46, 39, 51, 46, 75, 66, 20]),
    ('mc', 'San Marcos', 'Mc', 'MARCOS', 6000,
     [45, 28, 35, 41, 43, 56, 37, 38, 50, 52, 33, 44, 37, 72, 47, 20]),
    ('lc', 'San Lucas', 'Lc', 'LUCAS', 9000,
     [80, 52, 38, 44, 39, 49, 50, 56, 62, 42, 54, 59, 35, 35, 32, 31, 37, 43,
      48, 47, 38, 71, 56, 53]),
    ('jn', 'San Juan', 'Jn', 'JUAN', 12000,
     [51, 25, 36, 54, 47, 71, 53, 59, 41, 42, 57, 50, 38, 31, 27, 33, 26, 40,
      42, 31, 25]),
]

# Los nombres de los Padres, como los escribe la fuente → como salen. Sólo
# maneras distintas de escribir el mismo nombre.
AUTORES = {
    'San Agustín': ['San Agustin', 'Agustín'],
    'San Ambrosio': ['Ambrosio'],
    'San Basilio': ['Basilio'],
    'San Cipriano': ['Cipriano'],
    'San Cirilo': ['Cirilo'],
    'San Gregorio': ['Greg'],
    'San Gregorio Magno': ['San GregorioMagno'],
    'San Gregorio Nacianceno': ['San Gregorio Nac', 'San Gregorio Naz'],
    'San Gregorio Niseno': ['Gregorio Niceno', 'San Gregorio Niceno'],
    'San Hilario': ['San Hilari', 'Hilar'],
    'San Isidoro': [],
    'San Jerónimo': ['Jerónimo'],
    'San Juan Crisóstomo': ['Crisóstomo', 'San Crisóstomo', 'Crisostomo',
                            'San Juan Crisóstom', 'Sam Juan Crisóstomo',
                            'Crióstomo', 'Crisósostomo', 'Chris'],
    'San Juan Damasceno': ['Damascenus'],
    'San León Magno': ['San LeónMagno'],
    'San Máximo': ['Máximo', 'Maximus'],
    'Beda': ['Bed'],
    'Crisólogo': ['Crisologus'],
    'Eusebio': ['Euseb'],
    'Expositor griego': ['Expositor Griego', 'Griego', 'Greek', 'Graec',
                         'Grec', 'Grieg'],
    'Glosa': ['La Glosa'],
    'Glosa interlineal': ['La Glosa interlineal'],
    'Glosa ordinaria': ['La Glosa ordinaria', 'Glosa ordin'],
    'Orígenes': ['Origenes', 'Orígines'],
    'Pseudo-Agustín': ['Pseudo - Agustín'],
    'Pseudo-Crisóstomo': ['Pseudo - Crisóstomo', 'Pseudo- Crisóstomo',
                          'Pseudo Crisóstomo', 'Pseudo-Crosóstomo'],
    'Pseudo-Jerónimo': ['Pseudo - Jerónimo', 'Pseudo Jerónimo'],
    'Pseudo-Orígenes': [],
    'Remigio': ['San Remigio'],
    'Teofilacto': ['San Teofilacto', 'Teofiactus', 'Teófil', 'Teofil', 'Teof',
                   'teof', 'Teófilato', 'Teofilato', 'Teófilacto',
                   'Teofilactus', 'Teofilatus', 'Teofilo', 'Teolifacto'],
    'Tito Bostrense': ['Tito', 'San Tito Bostrense', 'Tito Bostr',
                       'Tito, Bostrense'],
    'Víctor Antioqueno': ['Víctor Antiqueno'],
    'Actas del Concilio de Éfeso': ['Actas del Concilio de Efeso'],
    'Eusebio de Cesarea': ['San Eusebio Cesarea'],
    'San Isidoro de Sevilla': [],
    'San Máximo de Turín': [],
}
# los que ya vienen escritos de una sola manera
AUTORES_LLANOS = [
    'Alcuino', 'Alcuino y Beda', 'Ambrosiaster', 'Casiano', 'Dídimo', 'Dionisio', 'Eutimio',
    'Ex sententiis Constantin. Concilii', 'Genadio', 'Haymo', 'Isidoro',
    'Juan Epíscopo', 'Pedro Alfonso', 'Próspero', 'Rábano', 'San Anselmo',
    'San Cirilo de Alejandría', 'San Cirilo de Jerusalén', 'San Dionisio',
    'San Dionisio Alejandrino', 'San Epifanio', 'San Eusebio',
    'San Atanasio', 'Severo de Antioquía', 'Fulgencio de Ruspe', 'San Maximino', 'San Severo',
    'Severiano', 'Teodoreto', 'Teodoto',
]
CANON = {}
for _c, _vs in AUTORES.items():
    for _v in [_c] + _vs:
        CANON[_v] = _c
for _c in AUTORES_LLANOS:
    CANON[_c] = _c

# Las siglas de la fuente, que son las de la Biblia de Jerusalén francesa →
# las de la app. Las que no están son iguales.
SIGLAS = {'Ps': 'Sal', 'Ac': 'Hch', 'Ep': 'Ef', 'He': 'Hb', 'Nb': 'Nm',
          'Ph': 'Flp', 'Jc': 'St', 'Da': 'Dn', 'Jg': 'Jc', 'Qo': 'Ecl',
          'Si': 'Eclo', 'Sg': 'Sb', '1Th': '1 Ts', '2Th': '2 Ts',
          'Hab': 'Ha', 'Fil': 'Flp',
          '1Ch': '1 Cro', '2Ch': '2 Cro', 'Jud': 'Judas'}
IGUALES = {'Mt', 'Mc', 'Lc', 'Jn', 'Rm', 'Is', 'Gn', 'Ex', 'Ga', 'Dt', 'Col',
           'Pr', 'Lv', 'Jr', 'Ap', 'Ct', 'Ez', 'Za', 'Mi', 'Tt', 'Ml', 'Jb',
           'Jon', 'Os', 'Jos', 'Am', 'Jl', 'Ag', 'Rt', 'Tb', 'Ha', 'Lm',
           '1Co', '2Co', '1Jn', '1Tm', '2Tm', '1R', '2R', '1P', '2P', '1S',
           '2S', '1M', '2M', 'Flm', 'St'}

# La fuente cita con la numeración de hoy, que es la del leccionario, menos
# en estas perícopas, que cita con la de la Vulgata (san Marcos 8,39 es el
# 9,1 de hoy) o se queda corta de lo que imprime. Se ponen como las demás, y
# así el evangelio del día se encuentra por su cita.
# número de la fuente → [capítulo, versículo, capítulo, versículo]
HOY = {
    4614: [15, 39, 16, 4],
    4714: [17, 14, 17, 21],
    4721: [17, 22, 17, 23],
    4723: [17, 24, 17, 27],
    6834: [8, 34, 9, 1],
    6901: [9, 2, 9, 8],
    6908: [9, 9, 9, 13],
    6938: [9, 38, 9, 42],
    13154: [11, 54, 11, 57],
}

# (antes, después, cuántas veces, por qué), sobre el HTML de la fuente
REPARACIONES = [
    (' 102 Subió Jesús', ' Subió Jesús', 1,
     'un número que se coló delante del evangelio'),
    ('<b>Alcuino</b> y <b>Beda</b>.', '<b>Alcuino y Beda</b>.', 1,
     'los dos nombres son de un solo comentario'),
    ('lib. 13. n sus palabras', 'lib. 13. En sus palabras', 1,
     'la fuente perdió dos letras'),
    ('cuando erusalén', 'cuando Jerusalén', 1, 'la fuente perdió la jota'),
    ('Ephesino Si hubiera', 'Ephesino. Si hubiera', 1,
     'falta el punto que separa la obra de lo que dice'),
    ('Epiphania Si llama', 'Epiphania. Si llama', 1, 'lo mismo'),
    ('in Matthaeum San Mateo, representado',
     'in Matthaeum. San Mateo, representado', 1, 'lo mismo'),
    ('hom. non. occLlama', 'hom. non. occ. Llama', 1, 'lo mismo'),
    ('</b>,O con la palabra heno', '</b>. O con la palabra heno', 1,
     'no hay obra: va punto y no coma'),
    ('</b>, O bien dice esto, porque no merecía',
     '</b>. O bien dice esto, porque no merecía', 1, 'lo mismo'),
    ('sermones, 71. por consiguiente', 'sermones, 71. Por consiguiente', 1,
     'empieza el comentario: mayúscula'),
    ('contra Faustum, 18,7. el maniqueo', 'contra Faustum, 18,7. El maniqueo',
     1, 'lo mismo'),
    ('</b>. la hermana de Lázaro', '</b>. La hermana de Lázaro', 1,
     'lo mismo'),
    ('San Hilario</b>in Matthaeum', 'San Hilario</b>, in Matthaeum', 1,
     'venía pegado'),
    ('San Jerónimo</b>No dijo', 'San Jerónimo</b>. No dijo', 1, 'lo mismo'),
    ('San Agustín</b>de sermone', 'San Agustín</b>, de sermone', 1,
     'lo mismo'),
    ('hom. 75, 1Se aproximaron', 'hom. 75,1. Se aproximaron', 1, 'lo mismo'),
    ('hom. 10. , impone', 'hom. 10. Impone', 1,
     'empieza el comentario: mayúscula'),
    ('<br> seudo-Jerónimo.', '<br> Pseudo-Jerónimo.', 2,
     'la fuente perdió la primera letra'),
    ('<br> eda, in Marcum', '<br> Beda, in Marcum', 1, 'lo mismo'),
    ('Jerónimo</b> La tribulación', 'Jerónimo</b>. La tribulación', 1,
     'falta el punto tras el nombre'),
    ('Pseudo - Dionisio', 'Pseudo-Dionisio', 1, 'como los demás'),
    ('paraklhto(1 quiere', 'parákletos quiere', 1,
     'la palabra griega, en letras que la fuente no sabía escribir'),
    ('</b>. hom 65, in Matth.', '</b>, hom. 65, in Matth.', 1,
     'es la obra, y venía tras el punto'),
]

# los nombres con que puede abrirse un comentario que no viene en negrita
_NOMBRES = sorted(CANON, key=len, reverse=True)
# y lo que ha de seguirle: un signo, un número o la obra. Si sigue un verbo
# («San Juan Crisóstomo asegura que…») es el texto, que lo nombra
_AUTOR = re.compile(r'(%s)(?=\s*[.,:;]|\s+(?:\d|(?:in|ut|de|super|sup|ex|serm|'
                    r'hom|lib|lip|homilia|homiliae|sobre|o|e|vel|vict|ad|ubi|'
                    r'cat|contra|oratio|orat|reg|tract|moral\w*|hypognosticon|'
                    r'sal)\b))' % '|'.join(re.escape(x) for x in _NOMBRES),
                    re.I)
_CANON = {k.lower(): v for k, v in CANON.items()}
_CITA = re.compile(r'(?<![\d,])((?:[123]\s?)?[A-Z][a-z]{0,2})\s?(\d+)')
_OTRA = re.compile(r'([A-Z][a-z]{0,4} \d+(?:,\d+(?:-\d+)?)?)\s+'
                   r'(?=(?:[123] )?[A-Z][a-z]{0,4} \d)')


def pagina(nombre):
    with open(os.path.join(CACHE, nombre), encoding='cp1252') as fh:
        t = fh.read()
    # entre la raya de la cabecera y la del pie
    return t[t.index('<hr>') + 4:t.rindex('<hr>')]


def libro():
    """Todas las páginas seguidas, sin enlaces ni anclas."""
    if not os.path.exists(os.path.join(CACHE, 'mz.htm')):
        raise SystemExit('falta cache/catena/: corre antes '
                         'python Catena/src/1_bajar.py')
    with open(os.path.join(CACHE, 'mz.htm'), encoding='cp1252') as fh:
        sumario = fh.read()
    fs = list(OrderedDict.fromkeys(
        re.findall(r'<a href=([a-z0-9]+\.htm)#\w+>\d+</a>', sumario)))
    t = '\n'.join(pagina(f) for f in fs)
    t = re.sub(r'<a href=[^>]*>(.*?)</a>', r'\1', t, flags=re.S)
    t = re.sub(r'<a name=[^>]*>', '', t, flags=re.I)
    return t, len(fs)


def siglas(m, raras):
    s, n = m.group(1).replace(' ', ''), m.group(2)
    if s in SIGLAS:
        s = SIGLAS[s]
    elif s in IGUALES:
        s = re.sub(r'^([123])', r'\1 ', s)
    else:
        raras[s] += 1
    return '%s %s' % (s, n)


def limpia(t, raras, notas=False):
    """El texto llano de un párrafo: sin marcas, con las siglas de la app,
    las comillas y las rayas de imprenta, y sin las llamadas de nota."""
    # las citas de la Biblia: las que van en cursiva y, de lo demás, las que
    # abren un paréntesis. De un tirón, que «Jg» pasa a «Jc» y «Jc» a «St»
    def cita(m):
        if m.group(1) is None:
            return '(' + _CITA.sub(lambda c: siglas(c, raras), m.group(2), 1)
        x = _CITA.sub(lambda c: siglas(c, raras), m.group(1))
        return '\x01' + _OTRA.sub(r'\1; ', x) + '\x02'
    t = re.sub(r'<i>(.*?)</i>|\(((?:[123]\s?)?[A-Z][a-z]{0,2}\s?\d+)', cita, t,
               flags=re.S)
    t = re.sub(r'<br>', ' ', t)
    t = re.sub(r'<[^>]+>', '', t)
    t = re.sub(r'[\s\xa0]+', ' ', t).strip()
    # la llamada: uno o dos números pegados a una letra, unas comillas o un
    # paréntesis que cierra. Donde la fuente trae las notas, se quedan
    sup = str.maketrans('0123456789', '⁰¹²³⁴⁵⁶⁷⁸⁹')
    t = re.sub(r'(?<=[a-záéíóúñ"\)])(\d{1,2})(?![\d,])(?=[^\d]|$)|'
               r'(?<=[a-záéíóúñ"\)])(\d{1,2})(?=,\s)',
               lambda m: (m.group(1) or m.group(2)).translate(sup)
               if notas else '', t)
    t = t.replace('\x01', '').replace('\x02', '')
    # lo que venía pegado o suelto
    t = re.sub(r'\s+([,.;:!?)])', r'\1', t)
    t = re.sub(r'([¿¡(])\s+', r'\1', t)
    t = re.sub(r'(?<=[a-záéíóúñ])([.,;:!?])(?=[A-Za-zÁÉÍÓÚÑáéíóúñ¿¡])',
               r'\1 ', t)
    t = re.sub(r'\((?=(?:[123] )?[A-Z][a-z]{1,4} \d)(?<=[^\s(]\()', ' (', t)
    t = re.sub(r'(?<=[a-záéíóú]{3})\((?=[a-z]{2} )', ' (', t)
    # las rayas de inciso, que la fuente da con guión
    t = re.sub(r'(?<=[\s(¿¡"])-(?=[\w"¿¡(])', '—', t)
    t = re.sub(r'(?<=[\w".)!?…])-(?=[\s,.;:)!?]|$)', '—', t)
    # las comillas de imprenta: abre la que va tras un blanco o un signo que
    # abre, y cierra la demás
    t = re.sub(r'(^|[\s(¿¡—\[])"', r'\1“', t)
    t = t.replace('"', '”').replace('””', '”')
    t = re.sub(r"(^|[\s(¿¡—“])'", r'\1‘', t).replace("'", '’')
    return t.strip()


# el punto que acaba la obra: al que sigue mayúscula, comilla o signo que abre
_FIN_OBRA = re.compile(r'\.[\s.,]*(?=[A-ZÁÉÍÓÚÑ"¿¡(\-\[])')
# y las abreviaturas con mayúscula, tras las que la obra sigue
_SIGUE = re.compile(r'(?:Patrum|Patr|Ant|Test|Trin|Theoph|Matth|Matt|Mat|Marc|'
                    r'Mar|Luc|Ioann|Ioan|Joann|Joan|Evang|Evan|Dom|Op|Imp|Cat|'
                    r'Epiph|Nativ|Spir|Sanct|Graec|Hom|Serm|Epist|Ep|Lib|Cap|'
                    r'Oxon|Judae|S|Hieron|Paschae|Pass|De Petro et Elia|Tract|Conc|Verb|Haer|Hist|Eccl|Ecl|Ord|Quaest|Q)\b\s*[.,]')


# cómo se abre una obra detrás de un punto («Euseb. , Hist. eccl.»)
_ABRE_OBRA = re.compile(r',|(?:in|super|sup|de|vel|ut|ex|ad|id est|contra|'
                        r'como arriba|quaestiones|homil?|homilia|lib|orat|'
                        r'serm)\b')
# el texto pegado al número de la obra, sin punto: «hom. 15,1En esto de
# predicar». Que es ya castellano lo dicen sus palabras menudas
_PEGADO = re.compile(r'(?<=[\d,])\s*(?=[A-ZÁÉÍÓÚÑ"¿¡][^.]*?\b(?:el|la|los|las|'
                     r'que|se|no|una?|al|del|por|es|sus?|lo|les?)\b)')


def parte_obra(t):
    """De «, homiliae in Matthaeum, hom. 3,2. También menciona…», la obra y
    lo que dice. (None, t) si no se ve dónde acaba."""
    t = t.lstrip()
    if t[:1] in ('.', ':', ';'):
        t = re.sub(r'^[\s.:;]+(?:\d\s+(?=[A-ZÁÉÍÓÚÑ]))?', '', t)
        if not _ABRE_OBRA.match(t):
            return '', t
    t = t.lstrip(', ')
    for m in _FIN_OBRA.finditer(t):
        if not _SIGUE.match(t, m.end()):
            obra, dice = t[:m.start()], t[m.end():]
            pega = _PEGADO.search(obra)
            if pega:
                return obra[:pega.start()], t[pega.end():]
            return obra, dice
    pega = _PEGADO.search(t[:160])
    if pega:
        return t[:pega.start()], t[pega.end():]
    # la obra sola, con el texto en el párrafo siguiente
    if len(t) < 60 and re.search(r'[\d.]$', t):
        return t, ''
    return None, t


def obra_limpia(o):
    o = re.sub(r'\b(homiliae|hom|tract|serm|cap|lib|q|ep)\.\s*,\s*', r'\1. ', o)
    o = re.sub(r'\s+,', ',', o)
    o = re.sub(r'\s*,\s*,', ',', o)
    o = re.sub(r'(?<=[a-z]),(?=[a-z])', ', ', o)
    o = re.sub(r'\s+', ' ', o).strip(' ,.')
    return o


def lugar(n):
    for ev in reversed(EVANGELIOS):
        if n >= ev[4]:
            return ev, (n - ev[4]) // 100, (n - ev[4]) % 100
    raise SystemExit('número de perícopa sin evangelio: %d' % n)


def incipit(t):
    """Las primeras palabras del evangelio de la perícopa, para el índice."""
    t = re.sub(r'^\d+\.\s*', '', t).strip('“” ')
    if len(t) <= 78:
        t = t.rstrip('.,;:')
    else:
        t = re.sub(r'[\s,.;:]+\S*$', '', t[:78]).rstrip('.,;:¿¡“ ') + '…'
    # las comillas que abren o cierran fuera del trozo: la que cierra sin
    # haber abierto sobra, y la que se quedó abierta se cierra
    sale, abiertas = '', 0
    for c in t:
        if c == '”':
            if not abiertas:
                continue
            abiertas -= 1
        abiertas += c == '“'
        sale += c
    return sale[:1].upper() + sale[1:] + '”' * abiertas


_TITULO = re.compile(r'(?:MATEO|MARCOS|LUCAS|JUAN)\s+(\d+),\s*(\d+)'
                     r'(?:\s*-\s*(\d+))?')


def pericopas(t):
    """[(evangelio, clave, [c, v, c, v], párrafos)], en el orden del libro.
    Los prefacios llevan la clave «0-0»."""
    # el prefacio de los otros tres evangelios viene sin número, detrás de
    # la última perícopa del evangelio anterior: se le pone
    for nombre, ini in (('San Marcos', 6000), ('San Lucas', 9000),
                        ('San Juan', 12000)):
        t, n = re.subn(r'CATENA AUREA Exposición sobre el Evangelio según %s'
                       r'(?:<[^>]+>|\s|:|LUCAS|Prefacio)*' % nombre,
                       '<b>%d</b><br><br>' % ini, t)
        if n != 1:
            raise SystemExit('el prefacio de %s sale %d veces' % (nombre, n))
    trozos = re.split(r'<b>(\d{4,5})</b>', t)
    salen = []
    for i in range(1, len(trozos), 2):
        n, cuerpo = int(trozos[i]), trozos[i + 1]
        ev, cap, ver = lugar(n)
        # el título de la perícopa que viene va al final de ésta
        cuerpo = re.sub(r'(?:<br>|\s|:|<center>|<h[12]>)*(?:%s[\s:]*'
                        r'(?:</h[12]>|</center>|<br>|\s)*)+$'
                        % _TITULO.pattern, '', cuerpo)
        ps = [p.strip() for p in re.split(r'(?:<br>\s*){2,}', cuerpo)]
        ps = [p for p in ps if re.sub(r'<[^>]+>|\s', '', p)]
        if not cap:
            salen.append((ev, n, None, ps))
            continue
        # su cita: la del título, y si no lo tiene, la de la marca
        cita = re.match(r'(?:<br>|\s)*\(?\s*<i>\w+ (\d+),(\d+)(?:-(\d+))?\s*'
                        r'</i>\s*\)?', ps[0])
        if not cita:
            raise SystemExit('la perícopa %d no dice su cita' % n)
        ps[0] = ps[0][cita.end():].strip()
        ps = [p for p in ps if p]
        tit = _TITULO.findall(trozos[i - 1][-90:])
        c, v, z = tit[-1] if tit else cita.groups()
        c, v, z = int(c), int(v), int(z or v)
        salen.append((ev, n, HOY.get(n, [c, v, c, z]), ps))
    return salen


def autor_de(p):
    """(autor, lo que sigue) si el párrafo se abre con un Padre."""
    llano = re.sub(r'\s+', ' ', re.sub(r'</?b>', '', p)).strip()
    m = _AUTOR.match(llano)
    if m:
        return _CANON[m.group(1).lower()], llano[m.end():]
    # el nombre solo, o con el texto pegado («Ambrosio.Es oportuno»)
    if llano.strip(' .:') in CANON:
        return CANON[llano.strip(' .:')], ''
    return None, llano


def parrafos(n, ps, autores, raras, avisos):
    """Los párrafos de una perícopa, cada uno con lo que es."""
    notas = any(re.search(r'\bNotas 1\.', p) for p in ps)
    di = lambda x: limpia(x, raras, notas)  # noqa: E731
    sale = []
    en_evangelio = n % 3000 != 0
    pendiente = None       # un autor cuyo texto viene en el párrafo que sigue
    cola = list(ps)
    while cola:
        p = cola.pop(0)
        if en_evangelio:
            en_evangelio = False
            m = re.search(r'\((?:\s*v[v.]*\s*)?\d[\d\s,.;:\-]*\)\.?', p)
            if autor_de(p)[0]:
                avisos.append('%d: la fuente no imprime el evangelio' % n)
            elif m:
                # detrás de los versículos, lo que venga es ya comentario
                resto = p[m.end():].strip(' "')
                if resto:
                    cola.insert(0, resto)
                p = p[:m.start()].strip()
                p = re.sub(r'""$', '"', re.sub(r'^\d+\.\s*', '', p))
                sale.append(['e', di(re.sub(r'</?b>', '', p))])
                continue
            else:
                avisos.append('%d: el evangelio no dice sus versículos' % n)
                sale.append(['e', di(re.sub(r'</?b>', '', p))])
                continue
        # las notas, donde las hay, van juntas al final de la perícopa
        m = re.search(r'\bNotas (?=1\.)', p)
        if m:
            if p[:m.start()].strip():
                cola.insert(0, p[m.start():])
                p = p[:m.start()].strip()
            else:
                junto = ' '.join([p[m.end():]] + cola)
                for nota in re.split(r'\s(?=\d\. )', junto):
                    x = limpia(re.sub(r'</?b>', '', nota), raras)
                    if x:
                        sale.append(['n', x])
                break
        # dos comentarios en un párrafo: el segundo, a su sitio
        m = re.search(r'<br>\s*(?=<b>)', p)
        if m:
            cola.insert(0, p[m.end():])
            p = p[:m.start()]
        a, resto = autor_de(p)
        if a:
            if pendiente:
                avisos.append('%d: %s, sin texto' % (n, pendiente[0]))
                pendiente = None
            obra, dice = parte_obra(resto)
            if obra is None:
                avisos.append('%d: no se ve dónde acaba la obra: %s %s'
                              % (n, a, resto[:70]))
                obra, dice = '', resto.lstrip(' ,.')
            if not dice.strip():
                pendiente = (a, obra)
                continue
            autores[a] += 1
            sale.append(['a', a, obra_limpia(obra), di(dice)])
            continue
        if pendiente:
            a, obra = pendiente
            pendiente = None
            autores[a] += 1
            sale.append(['a', a, obra_limpia(obra), di(resto)])
            continue
        x = di(resto)
        if x:
            sale.append(['l' if re.match(r'^“[^”]*”[.,;]?(?: ?etc\.)?$', x)
                         else 'p', x])
    if pendiente:
        avisos.append('%d: %s, sin texto' % (n, pendiente[0]))
    return sale


def repara(t):
    """Las reparaciones, sobre la fuente: cada una ha de encontrar su texto
    tantas veces como dice."""
    mal = []
    for antes, despues, veces, _ in REPARACIONES:
        n = t.count(antes)
        if n != veces:
            mal.append('«%s» sale %d veces y se esperaban %d'
                       % (antes, n, veces))
        t = t.replace(antes, despues)
    if mal:
        raise SystemExit('2_extraer.py: reparaciones que no casan:\n  '
                         + '\n  '.join(mal))
    return t


def cita_de(s, c):
    if c[0] != c[2]:
        return '%s %d,%d–%d,%d' % (s, c[0], c[1], c[2], c[3])
    return '%s %d,%d' % (s, c[0], c[1]) + ('-%d' % c[3] if c[3] != c[1]
                                           else '')


def escribe(nombre, datos):
    ruta = os.path.join(SALIDA, nombre)
    erratas.aplica(nombre, datos)
    with open(ruta, 'w', encoding='utf-8', newline='\n') as fh:
        json.dump(datos, fh, ensure_ascii=False, separators=(',', ':'))
    return os.path.getsize(ruta)


def main():
    t, n_pags = libro()
    t = repara(t)
    raras, todos, avisos = Counter(), Counter(), []
    evs, faltan, tams = [], [], []
    por_ev = OrderedDict((e[0], []) for e in EVANGELIOS)
    for ev, n, c, ps in pericopas(t):
        por_ev[ev[0]].append((n, c, ps))
    for k, nombre, s, _, _, versos in EVANGELIOS:
        autores = Counter()
        libro_ev, indice, vistos = OrderedDict(), [], set()
        for n, c, ps in por_ev[k]:
            sale = parrafos(n, ps, autores, raras, avisos)
            clave = '%d-%d' % (c[0], c[1]) if c else '0-0'
            if clave in libro_ev:
                raise SystemExit('%s %s sale dos veces' % (s, clave))
            libro_ev[clave] = sale
            for cc, tope in enumerate(versos, 1):
                for v in range(1, tope + 1):
                    if c and (c[0], c[1]) <= (cc, v) <= (c[2], c[3]):
                        vistos.add((cc, v))
            ev_ps = [p[1] for p in sale if p[0] == 'e']
            indice.append([clave, cita_de(s, c) if c else 'Prefacio',
                           c or [0, 0, 0, 0],
                           incipit(ev_ps[0]) if ev_ps else '',
                           sum(1 for p in sale if p[0] == 'a')])
        for cc, tope in enumerate(versos, 1):
            f = [v for v in range(1, tope + 1) if (cc, v) not in vistos]
            if f:
                seguidos = len(f) > 1 and f[-1] - f[0] == len(f) - 1
                faltan.append('%s %d,%s' % (
                    s, cc, '%d-%d' % (f[0], f[-1]) if seguidos
                    else '.'.join(map(str, f))))
        # los autores del fichero, y cada comentario con el número del suyo
        lista = [a for a, _ in autores.most_common()]
        de = {a: i for i, a in enumerate(lista)}
        for ps in libro_ev.values():
            for p in ps:
                if p[0] == 'a':
                    p[1] = de[p[1]]
        tams.append(escribe('catena_%s.json' % k, OrderedDict([
            ('autores', lista), ('per', libro_ev)])))
        todos.update(autores)
        evs.append(OrderedDict([('k', k), ('t', nombre), ('s', s),
                                ('caps', len(versos)), ('per', indice)]))
    tams.append(escribe('catena.json', OrderedDict([
        ('titulo', 'Catena Aurea'),
        ('fuente', 'Santo Tomás de Aquino, Catena Aurea, en castellano, de la '
                   'Biblia Clerus (clerus.org)'),
        ('faltan', faltan), ('evs', evs)])))

    n_per = sum(len(e['per']) for e in evs)
    lineas = ['# La Catena Aurea — informe de la fase', '',
              'fuente: %d páginas de %s' % (n_pags, 'clerus.org'),
              'perícopas: %d (%s)' % (n_per, ', '.join(
                  '%s %d' % (e['s'], len(e['per'])) for e in evs)),
              'comentarios: %d, de %d autores' % (sum(todos.values()),
                                                  len(todos)),
              'bytes: ' + ' + '.join(map(str, tams)), '',
              '## Versículos que la fuente no comenta (%d)' % len(faltan)
              ] + faltan + ['', '## Autores'] + [
              '%5d  %s' % (c, a) for a, c in todos.most_common()] + [
              '', '## Citas pasadas a la numeración de hoy (%d)' % len(HOY)
              ] + ['%d → %d,%d a %d,%d' % ((n,) + tuple(c))
                   for n, c in HOY.items()] + [
              '', '## Reparaciones (%d)' % len(REPARACIONES)] + [
              '«%s» → «%s»  (%s)' % (r[0], r[1] or 'fuera', r[3])
              for r in REPARACIONES] + [
              '', '## Siglas que no se conocen'] + [
              '%s %d' % x for x in raras.items()] + [
              '', '## Avisos (%d)' % len(avisos)] + avisos
    os.makedirs(os.path.dirname(QA), exist_ok=True)
    with open(QA, 'w', encoding='utf-8', newline='\n') as fh:
        fh.write('\n'.join(lineas) + '\n')
    print('catena: %d perícopas, %d comentarios de %d autores, %.1f MB, '
          '%d avisos; faltan %s' % (n_per, sum(todos.values()), len(todos),
                                    sum(tams) / 1e6, len(avisos),
                                    ', '.join(faltan) or 'ninguno'))


if __name__ == '__main__':
    main()
