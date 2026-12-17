# -*- coding: utf-8 -*-
"""Fase 5 — el devocionario para la app.

Junta lo de las fases anteriores en un solo fichero, `devocionario.json`, y
decide dos cosas: **lo que se publica** y **cómo se ordena**.

Lo que no se publica, y a propósito:

  · **el inglés.** El aviso del sitio permite el uso personal y de estudio
    sin ánimo de lucro, que es el de esta app, pero la app está publicada en
    GitHub Pages y el repositorio es público, y la traducción inglesa es
    obra de Michael Martin. El latín de estas oraciones es texto tradicional
    y lleva siglos impreso; su inglés, no. Así que el inglés se queda en la
    carpeta de trabajo —bajado y guardado, por si algún día hay permiso— y
    de ahí no sale.
  · **el comentario.** La historia de cada oración y la nota de la
    indulgencia también son suyas, y además no son la oración. De la nota de
    procedencia sólo pasa el año, que es un dato.

El orden es lo que cambió el 2026-10-14. Antes eran las carpetas del sitio
renombradas —veintiún grupos—, y las carpetas del sitio **mezclan tres
criterios en el mismo nivel**: a quién se reza (Trinidad, Virgen, san José),
qué es la pieza (himnos, salmos, credos) y cuándo se reza (antes de la misa,
los tiempos del año). De ahí salían dos cosas que estorbaban: el año
litúrgico vivía en dos sitios —«Los tiempos del año», tres piezas, y
cuarenta y tres himnos de tiempo en otra carpeta—, y las treinta y dos de
«Himnos · Tiempo ordinario», que no son de ningún tiempo sino el himnario
del día, quedaban en una lista alfabética que no enseña nada.

Ahora el libro tiene **once capítulos, por cuándo y a quién**, y una regla
sola:

    una pieza vive en un solo sitio —cuándo o a quién—, y lo que la pieza
    es (letanía, himno, novena) no es una carpeta: es una señal en la fila
    y un filtro que atraviesa el libro entero.

La forma la pone la fase 4c y la hora del himno la 4d. Y hay una tercera
cosa que el orden necesita: **las colecciones**. Hay piezas que no son
oraciones sueltas sino partes de una sola devoción —las nueve novenas de
letanías a san Benito, los siete días de su semana, los trece salmos en sus
dos ediciones—, y en una lista ocupaban veintiséis filas que no se podían
distinguir. Van plegadas en una fila que se abre.

Y lo último que se decide aquí es **qué se queda**. El editor del libro
quita las oraciones que no quiere y agrega las que faltan, y eso vive en
`datos/seleccion.json`: las quitadas por su id —que no cambia al rehacer el
volcado—, las nuevas con su texto entero, tal como se escribieron, y las
de la fuente que corrigió con formato, por su id y con el texto de cada
lengua que cambió, que manda sobre el de la fuente. Se
decide en la app, con `editar.py`, que es el que escribe ese fichero y
vuelve a correr esta fase; las quitadas no salen en `devocionario.json`,
pero se escriben aparte en la carpeta de trabajo para poder devolverlas.

    TRABAJO/piezas_ecl.json ─┐
    datos/castellano.json ───┤
    datos/formas.csv ────────┼──▶  app/datos/devocionario.json
    datos/himnario.csv ──────┤     TRABAJO/devocionario_quitadas.json
    datos/seleccion.json ────┘

    python Enchiridion/src/5_app.py
"""

import argparse
import collections
import csv
import io
import json
import os
import re
import sys
import unicodedata
from collections import Counter, OrderedDict, defaultdict

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from enchiridion import DATOS, SITIO, TRABAJO

RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(
    os.path.abspath(__file__))))
APP = os.path.join(RAIZ, 'app', 'datos')
# la fe de erratas de la app (src/erratas.py): lo corregido a mano en el
# texto se vuelve a poner cada vez que se rehace el devocionario
sys.path.append(os.path.join(RAIZ, 'src'))
import erratas  # noqa: E402

# ---------------------------------------------------------------- el libro
# Los once capítulos, en el orden en que se enseñan: primero lo que se reza
# de memoria, después el día, la misa y la confesión, que es lo que tiene
# hora fija; después el año y las horas; después a quién se reza; y al final
# lo que se busca cuando hace falta.
CAPITULOS = [
    ('comunes', 'Las oraciones comunes', 'Lo que se reza de memoria'),
    ('dia', 'El día', 'Al levantarse, a la mesa, al acostarse'),
    ('misa', 'La misa', 'Antes, después, y la comunión'),
    ('confesion', 'La confesión', 'Antes y después, y los penitenciales'),
    ('anio', 'El año litúrgico', 'De Adviento a Todos los Santos'),
    ('horas', 'Las horas del día', 'El himnario del Breviario'),
    ('dios', 'A Dios', 'Trinidad, Padre, Hijo, Espíritu, Eucaristía'),
    ('santos', 'A la Virgen y a los santos', 'Y a san José y a los ángeles'),
    ('necesidad', 'En cada necesidad', 'Por la paz, de viaje, por los difuntos'),
    ('escritura', 'La Escritura', 'Salmos y cánticos'),
    ('doctrina', 'Para saber de memoria', 'Credos y fórmulas de la doctrina'),
]

# Dentro de un capítulo, las secciones van en el orden del libro, no en el
# del alfabeto ni en el del tamaño: la Virgen antes que los santos, Adviento
# antes que Pascua, y las horas en el orden en que se rezan.
ORDEN_SECCIONES = {
    'misa': ['Antes de la misa', 'Antes y después', 'La comunión',
             'Después de la misa'],
    'anio': ['Adviento', 'Navidad', 'Epifanía', 'Cuaresma', 'Triduo',
             'Pascua', 'Pentecostés', 'Corpus Christi', 'Todos los Santos'],
    'horas': ['Maitines', 'Laudes', 'Prima', 'Tercia', 'Sexta', 'Nona',
              'Vísperas', 'Completas', 'Sin hora en el Breviario'],
    'dios': ['La Santísima Trinidad', 'Dios Padre',
             'Nuestro Señor Jesucristo', 'El Sagrado Corazón',
             'La santa Cruz', 'La Pasión', 'La Preciosísima Sangre',
             'El santo Nombre', 'La Divina Misericordia',
             'El Espíritu Santo', 'El Santísimo Sacramento'],
    'santos': ['La Santísima Virgen', 'La Inmaculada', 'Los Dolores',
               'La Virgen del Carmen', 'Las antífonas finales', 'San José',
               'La Sagrada Familia', 'El ángel de la guarda', 'San Miguel',
               'San Gabriel', 'San Rafael', 'Los ángeles',
               'Todos los santos'],
    'escritura': ['Salmos', 'Cánticos del Evangelio',
                  'Salterios devocionales'],
    'doctrina': ['Credos', 'Fórmulas para saber de memoria'],
    'necesidad': ['Por la paz', 'Por el Papa', 'Por los padres',
                  'Por el trabajo', 'Antes de estudiar',
                  'Antes de conectarse', 'De viaje', 'Por los que no creen',
                  'Por los bienhechores', 'Al empezar una reunión',
                  'Por todas las cosas', 'Por la buena muerte',
                  'Por los agonizantes', 'Por los difuntos',
                  'Otras ocasiones'],
    'dia': ['La mañana', 'La mesa', 'La noche'],
}

# De dónde le viene a cada forma su nombre. No es adorno: es la respuesta a
# «qué es esto», y agrupadas así las veintiocho se leen de una vez, que en
# una lista plana no se leen.
FAMILIAS = [
    ('De la Escritura', ['salmo', 'cántico', 'salterio']),
    ('Del canto', ['himno', 'secuencia', 'antífona', 'aclamación',
                   'pregón']),
    ('Del rezo en coro', ['letanía', 'preces', 'conmemoración',
                          'responsorio']),
    ('De la devoción', ['oficio parvo', 'novena', 'rosario', 'vía crucis',
                        'ejercicio', 'rito']),
    ('De la liturgia', ['oración', 'bendición']),
    ('De lo que uno dice', ['jaculatoria', 'súplica', 'acto',
                            'ofrecimiento', 'consagración',
                            'acción de gracias']),
    ('De la doctrina', ['credo', 'fórmula']),
    ('Varias en una', ['colección']),
]

# Las veintidós del apéndice del Compendio del Catecismo, en el orden del
# libro. No son un capítulo aparte —el Magníficat vive con los cánticos y el
# Rosario con la Virgen—, pero llevan su marca donde estén: son las que la
# Iglesia pone a quien empieza.
COMPENDIO = ['signum crucis', 'doxologia minor', 'oratio dominica',
             'ave maria', 'angele dei', 'requiem aeternam', 'angelus',
             'regina caeli', 'salve regina', 'magnificat',
             'sub tuum praesidium', 'benedictus', 'te deum',
             'veni creator spiritus', 'veni sancte spiritus', 'anima christi',
             'memorare o piissima virgo maria', 'rosarium', 'actus fidei',
             'actus spei', 'actus caritatis', 'actus contritionis']

# Lo que se reza por una necesidad concreta, que en el sitio estaba
# repartido entre «Varia» y las carpetas de cada santo.
NECESIDAD = {
    'oratio pro pace': 'Por la paz',
    'da domine propitius pacem': 'Por la paz',
    'oratio pro summo pontifice': 'Por el Papa',
    'deus omnium fidelium pastor': 'Por el Papa',
    'deus qui nos patrem et matrem honorare': 'Por los padres',
    'oratio s thomae aquinatis ante studium': 'Antes de estudiar',
    'oratio ante colligationem': 'Antes de conectarse',
    'itinerarium': 'De viaje',
    'oratio s francisci xaverii': 'Por los que no creen',
    'pro defuncto nominatim': 'Por los difuntos',
    'pro defuncta nominatim': 'Por los difuntos',
    'ordo commendationis animae': 'Por los agonizantes',
    'oratio ad ss trinitatem pro felici morte': 'Por la buena muerte',
    'adsumus': 'Al empezar una reunión',
    'oratio universalis': 'Por todas las cosas',
    'deus qui ad maiestatis tuae gloriam': 'Por los bienhechores',
    'oratio sancti genesii': 'Por el propio oficio',
    'adiutor laborantium': 'Por el trabajo',
}

# Las piezas que son partes de una sola devoción. La clave es la colección;
# el número es el orden dentro de ella.
SEMANA = ['dominica', 'feria secunda', 'feria tertia', 'feria quarta',
          'feria quinta', 'feria sexta', 'sabbato']
ROMANOS_NOVENA = ['', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix']
LETANIAS_BENITO = ['i litaniae', 'ii aliae de eodem', 'iii aliae de eodem']

ROMANOS = {'I': 1, 'V': 5, 'X': 10, 'L': 50, 'C': 100, 'D': 500, 'M': 1000}


def plano(s, jota=True):
    s = unicodedata.normalize('NFD', (s or '').lower())
    s = ''.join(c for c in s if not unicodedata.combining(c))
    s = s.replace(u'æ', 'ae').replace(u'œ', 'oe')
    if not jota:
        s = s.replace('j', 'i')
    return re.sub(r'\s+', ' ', s).strip()


def pelado(s, jota=True):
    """Como plano(), pero además sin puntuación: para comparar títulos.

    Con `jota=False` desata la jota en i, que es como se escriben las
    tablas de este módulo y la mitad del índice de búsqueda: quien escriba
    «Ioseph» tiene que encontrar «Joseph», y quien escriba «Joseph»
    también."""
    s = plano(s)
    if not jota:
        s = s.replace('j', 'i')
    return re.sub(r'\s+', ' ', re.sub(r'[^a-z0-9 ]', ' ', s)).strip()


def numero_romano(t):
    m = re.match(r'(?i)^psalmus\s+([IVXLCDM]+)', t or '')
    if not m:
        return None
    n, previo = 0, 0
    for c in reversed(m.group(1).upper()):
        v = ROMANOS[c]
        n = n - v if v < previo else n + v
        previo = max(previo, v)
    return n


def seccion_dios(t, g):
    """A quién se reza dentro del capítulo «A Dios»."""
    if g == 'trinidad':
        return 'La Santísima Trinidad'
    if g == 'padre':
        return 'Dios Padre'
    if g == 'espiritu':
        return 'El Espíritu Santo'
    if g == 'eucaristia':
        return 'El Santísimo Sacramento'
    if 'cordis iesu' in t or 'cor iesu' in t or 'divinum cor' in t:
        return 'El Sagrado Corazón'
    if 'crux' in t or 'crucis' in t or 'crucifixum' in t or 'cruce' in t:
        return 'La santa Cruz'
    if 'nominis' in t or 'nomine' in t:
        return 'El santo Nombre'
    if 'sanguinis' in t or 'sanguine' in t:
        return 'La Preciosísima Sangre'
    if 'passion' in t:
        return 'La Pasión'
    if 'misericord' in t:
        return 'La Divina Misericordia'
    return 'Nuestro Señor Jesucristo'


def seccion_santos(g, t):
    """A quién se reza dentro del capítulo de la Virgen y los santos."""
    if g == 'jose':
        return 'San José'
    if g == 'familia':
        return 'La Sagrada Familia'
    if g == 'angeles':
        if 'michael' in t or 'michaele' in t or 'michaelis' in t:
            return 'San Miguel'
        if 'raphael' in t:
            return 'San Rafael'
        if 'gabriel' in t:
            return 'San Gabriel'
        if 'custod' in t or 'angelo proprio' in t or 'angele qui meus' in t:
            return 'El ángel de la guarda'
        return 'Los ángeles'
    if 'immaculat' in t or 'conceptionis' in t or 'sine labe' in t \
       or 'tota pulchra' in t or 'intemerata' in t or 'pura et immaculata' in t:
        return 'La Inmaculada'
    if 'dolor' in t:
        return 'Los Dolores'
    if 'carmeli' in t:
        return 'La Virgen del Carmen'
    if t in ('alma redemptoris mater', 'ave regina caelorum', 'regina caeli',
             'salve regina', 'sub tuum praesidium'):
        return 'Las antífonas finales'
    return 'La Santísima Virgen'


# Qué carpeta del sitio cae en qué grupo de los de antes. Se conserva porque
# el reparto por capítulos se apoya en él, y porque la ficha de cada pieza
# dice de qué carpeta del sitio salió.
CARPETAS = [
    ('basico', ['Basics']), ('dia', ['Cotidiana']),
    ('trinidad', ['Trinitas']), ('padre', ['Pater']), ('hijo', ['Filius']),
    ('espiritu', ['Spiritus']), ('eucaristia', ['Euch']),
    ('misa', ['AnteMissam', 'PostMissam']), ('virgen', ['BVM']),
    ('jose', ['Ioseph']), ('familia', ['SanctaFamilia']),
    ('angeles', ['Angeli']), ('santos', ['Sancti']),
    ('penitencia', ['Confessio']), ('tiempos', ['InTemporibus']),
    ('himnos', ['Hymni']), ('canticos', ['Cantici']), ('salmos', ['Psalmi']),
    ('credos', ['Symbola']), ('numeros', ['Numeri']),
    ('varia', ['Varia', 'Introductio']),
]

# El tiempo del año, cuando la carpeta lo dice.
TIEMPOS = {
    'Hymni/Adventus': 'Adviento', 'Hymni/Nativitatis': 'Navidad',
    'Hymni/Epiphania': 'Epifanía', 'Hymni/Quadragesimae': 'Cuaresma',
    'Hymni/Triduum': 'Triduo', 'Hymni/Paschale': 'Pascua',
    'Hymni/Pentecoste': 'Pentecostés', 'Hymni/CorpusChristi': 'Corpus Christi',
    'Hymni/OmnesSancti': 'Todos los Santos',
    'Hymni/InTemporibus/Adventus': 'Adviento',
    'Hymni/InTemporibus/Quadragesimae': 'Cuaresma',
    'InTemporibus/Adventus': 'Adviento',
    'InTemporibus/Quadragesimae': 'Cuaresma',
    'InTemporibus/Nativitas': 'Navidad', 'InTemporibus/Paschale': 'Pascua',
}

# Los santos que tienen sección propia en el sitio.
SANTOS = {
    'Sancti/SAnna': 'Santa Ana',
    'Sancti/SAntoniusDePadova': 'San Antonio de Padua',
    'Sancti/SAugustinus': 'San Agustín', 'Sancti/SBenedictusAb': 'San Benito',
    'Sancti/SFranciscusAssisiensis': 'San Francisco de Asís',
    'Sancti/SPatricius': 'San Patricio',
    'Sancti/SScholastica': 'Santa Escolástica',
}


def grupo_de(cat):
    for clave, carpetas in CARPETAS:
        for c in carpetas:
            if cat == c or cat.startswith(c + '/'):
                return clave
    return 'varia'


def coloca(p, g, t, forma, hora):
    """El capítulo y la sección de una pieza. Devuelve (capítulo, sección).

    Es el corazón del orden nuevo, y va de lo más concreto a lo más general:
    primero lo que se reza en un momento fijo —la mesa, la misa, la
    confesión—, después lo que se reza en un tiempo —el año, las horas—, y
    sólo al final lo que se ordena por a quién se le reza."""
    cat = p['cat']
    if g == 'basico' and forma != 'bendición':
        return 'comunes', None
    if t in ('requiem aeternam', 'anima christi', 'actus contritionis'):
        return 'comunes', None
    if forma == 'bendición':
        return 'dia', 'La mesa'
    if t in NECESIDAD:
        return 'necesidad', NECESIDAD[t]
    if g == 'dia':
        # el Ángelus y las de la mañana por un lado, la visita de la noche
        # por otro: es lo que distingue una hora de otra
        if 'visita' in t or 'noct' in t:
            return 'dia', 'La noche'
        return 'dia', 'La mañana'
    if g == 'misa':
        if 'communion' in t or 'eucharistiae' in t:
            return 'misa', 'La comunión'
        if 'post' in t:
            return 'misa', 'Después de la misa'
        if 'ante' in t or 'intensionis' in t:
            return 'misa', 'Antes de la misa'
        return 'misa', 'Antes y después'
    if g == 'penitencia':
        return 'confesion', None
    if g in ('himnos', 'tiempos'):
        tpo = TIEMPOS.get(cat)
        if tpo:
            return 'anio', tpo
        # lo que queda es el himnario del día: por la hora que diga el
        # Breviario, y lo que no casa se dice que no casa
        return 'horas', hora or 'Sin hora en el Breviario'
    if g in ('trinidad', 'padre', 'hijo', 'espiritu', 'eucaristia'):
        return 'dios', seccion_dios(t, g)
    if g in ('virgen', 'jose', 'familia', 'angeles'):
        return 'santos', seccion_santos(g, t)
    if g == 'santos':
        return 'santos', SANTOS.get(cat, 'Todos los santos')
    if g == 'salmos':
        return 'escritura', 'Salmos'
    if g == 'canticos':
        return 'escritura', 'Cánticos del Evangelio'
    if g == 'credos':
        return 'doctrina', 'Credos'
    if g == 'numeros':
        return 'doctrina', 'Fórmulas para saber de memoria'
    # «Varia», que es donde el sitio dejó lo que no cabía en ningún sitio
    if forma == 'salterio':
        return 'escritura', 'Salterios devocionales'
    if forma == 'credo':
        return 'doctrina', 'Credos'
    if 'maria' in t or 'virgo' in t or 'mater' in t or 'deipara' in t:
        return 'santos', seccion_santos('virgen', t)
    if 'iesu' in t or 'christe' in t or 'christi' in t or 'crucis' in t:
        return 'dios', seccion_dios(t, 'hijo')
    return 'necesidad', 'Otras ocasiones'


def coleccion_de(t, g, tla):
    """Si la pieza es parte de una devoción, cuál, qué son sus partes y en
    qué lugar va."""
    if t.startswith('novena litaniarum ad sanctum benedictum'):
        cola = t[len('novena litaniarum ad sanctum benedictum'):].strip(' ,')
        n = ROMANOS_NOVENA.index(cola) + 1 if cola in ROMANOS_NOVENA else 1
        return ('benito-novena', 'Novena de letanías a san Benito', 'días', n)
    if t in SEMANA:
        return ('benito-semana', 'San Benito, por los días de la semana',
                'días', SEMANA.index(t) + 1)
    if t in LETANIAS_BENITO:
        return ('benito-letanias', 'Tres letanías de san Benito', 'letanías',
                LETANIAS_BENITO.index(t) + 1)
    if g == 'salmos':
        n = numero_romano(tla)
        if n:
            # el mismo salmo en sus dos ediciones latinas: una fila, dos
            # textos, que es como se compara
            return ('salmo-%d' % n, 'Salmo %s'
                    % re.match(r'(?i)^psalmus\s+([IVXLCDM]+)',
                               tla).group(1).upper(),
                    'ediciones', 0 if 'nova' in t else 1)
    return None


# ----------------------------------------------------- lo que decide el editor
SELECCION = os.path.join(DATOS, 'seleccion.json')
QUITADAS = os.path.join(TRABAJO, 'devocionario_quitadas.json')


def carga_seleccion():
    """Lo que el editor ha quitado, agregado y corregido. Sin fichero, nada."""
    if not os.path.exists(SELECCION):
        return {'quitadas': {}, 'nuevas': [], 'corregidas': {}}
    with io.open(SELECCION, encoding='utf-8') as fh:
        s = json.load(fh)
    return {'quitadas': s.get('quitadas') or {}, 'nuevas': s.get('nuevas') or [],
            'corregidas': s.get('corregidas') or {}}


# ------------------------------------------- el texto con formato del editor
# El cuadro de texto del editor (app/editor-texto.js) se ve con su formato,
# como un procesador de textos, y lo guarda en seleccion.json con unas marcas
# que se leen a simple vista —las mismas que esto entiende—:
#
#   _rúbrica_        en rojo, y la voz no la dice (era la única hasta ahora)
#   **negrita**      *cursiva*      se pueden juntar: _**así**_, ***así***
#   > renglón        sangría; >> y >>> entran más
#   ^ renglón        centrado
#   # renglón        un título dentro de la oración, como los del latín; dos
#                    seguidos son el título y su subtítulo (el del vía crucis)
#   ## renglón       el epígrafe, el título pequeño que trae el latín
#   | a | b |        una fila de tabla; un párrafo todo de filas es la tabla.
#                    Una fila |---|---| tras la primera la hace de títulos, y
#                    <br> parte el renglón dentro de una casilla
#   [columnas] … [columna] … [/columnas]   columnas lado a lado, cada una
#                    con sus párrafos; en el teléfono, una debajo de otra
#   \* \_ \| \\ …    el carácter tal cual, sin hacer de marca
#
# El asterisco del salmo, « * », no es marca: la marca va pegada a la palabra
# —abre delante de una letra y cierra detrás de otra— y la que no tiene
# pareja se queda escrita.
#
# La tirada es [k, texto] y k es la suma de 1 rúbrica, 2 cursiva y 4 negrita:
# los 0, 1 y 2 de la fuente siguen diciendo lo mismo. El párrafo sin nada de
# esto sale como siempre —una lista de renglones en el castellano, {'t': …}
# en el latín—; el que lleva algo, un objeto: {'t', 'm'} con la marca de
# cada renglón ('', '>', '>>', '>>>', '^'), {'t', 'h': 1} el título y
# {'t', 'h': 2} el epígrafe, {'t', 'r': 1} el párrafo que es todo rúbrica
# —como las de la fuente, que la app compone aparte—, {'tabla': filas,
# 'enc': 1} y {'cols': [bloques de cada columna]}.
#
# Son las hechuras de la fuente, así que una oración de la fuente se puede
# escribir con estas marcas y sale igual (app/editor-texto.js, deBloques):
# es lo que hace el editor para corregirlas con formato (`corregidas`).
ESCAPABLES = '\\*_|#>^['
_RX_ESCAPE = re.compile(r'\\([\\*_|#>^\[])')
_RX_GUARDADO = re.compile('[-]')
_RX_MARCA = re.compile(r'(##?|\^|>{1,3})[ \t]+(?=\S)')
_RX_SEPARA = re.compile(r'^:?-{3,}:?$')
_RX_BR = re.compile(r'<br\s*/?>', re.I)


def _guarda(s):
    """Lo escapado, a un carácter privado que ninguna marca reconoce."""
    return _RX_ESCAPE.sub(
        lambda m: chr(0xE000 + ESCAPABLES.index(m.group(1))), s)


def _suelta(s):
    return _RX_GUARDADO.sub(lambda m: ESCAPABLES[ord(m.group(0)) - 0xE000], s)


def _estrellas(s):
    """Negrita y cursiva de un trozo: [(k, texto)]. `**` y `*` abren delante
    de algo que no es blanco y cierran detrás; sin pareja, son texto."""
    marcas = []
    i = 0
    while i < len(s):
        if s[i] == '*':
            n = 2 if s.startswith('**', i) else 1
            marcas.append([i, n, None])
            i += n
        else:
            i += 1
    abierta = {1: None, 2: None}
    for m in marcas:
        i, n, _ = m
        antes = s[i - 1] if i else ' '
        despues = s[i + n] if i + n < len(s) else ' '
        if abierta[n] is not None and not antes.isspace():
            m[2] = 'cierra'
            abierta[n][2] = 'abre'
            abierta[n] = None
        elif abierta[n] is None and not despues.isspace():
            abierta[n] = m
    salida, k, buf, i = [], 0, '', 0
    pos = {m[0]: m for m in marcas if m[2]}
    while i < len(s):
        m = pos.get(i)
        if m:
            if buf:
                salida.append((k, buf))
                buf = ''
            k ^= 4 if m[1] == 2 else 2
            i += m[1]
        else:
            buf += s[i]
            i += 1
    if buf:
        salida.append((k, buf))
    return salida


def tiradas(ln):
    """Un renglón en sus tiradas: lo que va _entre guiones bajos_ es rúbrica
    —1, la de la fuente, que la app pone en rojo y la voz no dice—, y dentro
    y fuera de ella, la negrita y la cursiva. Un guion bajo sin pareja se
    queda como está."""
    salida = []
    for i, trozo in enumerate(re.split(r'_([^_]+)_', _guarda(ln))):
        for k, t in _estrellas(trozo) if trozo else ():
            k |= i % 2
            t = _suelta(t)
            if salida and salida[-1][0] == k:
                salida[-1][1] += t
            else:
                salida.append([k, t])
    return salida


def _celdas(fila):
    fila = fila.strip()
    if fila.startswith('|'):
        fila = fila[1:]
    if fila.endswith('|'):
        fila = fila[:-1]
    return [c.strip() for c in fila.split('|')]


def _tabla(lineas):
    filas = [_celdas(ln) for ln in lineas]
    enc = len(filas) > 1 and all(_RX_SEPARA.match(c) for c in filas[1] if c)
    if enc:
        del filas[1]
    filas = [f for f in filas if not all(_RX_SEPARA.match(c) for c in f if c)
             or not any(f)]
    ancho = max(len(f) for f in filas)
    d = OrderedDict([('tabla', [
        [[tiradas(x.strip()) for x in _RX_BR.split(c) if x.strip()]
         for c in f + [''] * (ancho - len(f))] for f in filas])])
    if enc:
        d['enc'] = 1
    return d


def _parrafo(lineas, latin):
    """Un párrafo del editor en sus bloques: la tabla, el título —los
    renglones de título seguidos y del mismo tamaño son uno, con su
    subtítulo—, y lo demás con la marca de cada renglón si alguno la lleva.
    El que es todo rúbrica, sin marcas, es un bloque de rúbrica."""
    if all(ln.startswith('|') for ln in lineas):
        return [_tabla(lineas)]
    bloques, tanda = [], []

    def cierra():
        if not tanda:
            return
        t = [x[1] for x in tanda]
        m = [x[0] for x in tanda]
        if any(m):
            bloques.append(OrderedDict([('t', t), ('m', m)]))
        elif all(ln and all(x[0] & 1 for x in ln) for ln in t):
            bloques.append(OrderedDict([('t', t), ('r', 1)]))
        else:
            bloques.append(OrderedDict([('t', t)]) if latin else t)
        del tanda[:]

    seguido = False
    for ln in lineas:
        marca = ''
        m = _RX_MARCA.match(ln)
        if m:
            marca = m.group(1)
            ln = ln[m.end():]
        if marca in ('#', '##'):
            cierra()
            h = len(marca)
            u = bloques[-1] if bloques else None
            if isinstance(u, dict) and u.get('h') == h and seguido:
                u['t'].append(tiradas(ln))
            else:
                bloques.append(OrderedDict([('t', [tiradas(ln)]), ('h', h)]))
            seguido = True
        else:
            tanda.append((marca, tiradas(ln)))
            seguido = False
    cierra()
    return bloques


def _sin_columnas(texto, latin):
    salida = []
    for parr in re.split(r'\n[ \t]*\n', texto):
        lineas = [ln.strip() for ln in parr.split('\n') if ln.strip()]
        if lineas:
            salida.extend(_parrafo(lineas, latin))
    return salida


def parrafos(texto, latin=False):
    """El texto como se escribe en el editor: un renglón vacío separa los
    párrafos, y cada renglón es un renglón. Sale con la hechura de los de la
    fuente —párrafos de renglones de tiradas—, y lo que lleva formato, con
    la del bloque que lo dice (arriba, «el texto con formato»)."""
    texto = _guarda((texto or '').replace('\r\n', '\n'))
    salida, fuera, cols = [], [], None
    for ln in texto.split('\n'):
        marca = ln.strip().lower()
        if marca == '[columnas]' and cols is None:
            salida.extend(_sin_columnas('\n'.join(fuera), latin))
            fuera, cols = [], [[]]
        elif marca == '[columna]' and cols is not None:
            cols.append([])
        elif marca == '[/columnas]' and cols is not None:
            hechas = [_sin_columnas('\n'.join(c), latin) for c in cols]
            if any(hechas):
                salida.append(OrderedDict([('cols', hechas)]))
            cols = None
        elif cols is not None:
            cols[-1].append(ln)
        else:
            fuera.append(ln)
    if cols is not None:        # sin cerrar: se cierra al acabar
        hechas = [_sin_columnas('\n'.join(c), latin) for c in cols]
        if any(hechas):
            salida.append(OrderedDict([('cols', hechas)]))
    salida.extend(_sin_columnas('\n'.join(fuera), latin))
    return _suelta_todo(salida)


def _suelta_todo(x):
    """Lo escapado, otra vez a su carácter, en todo el árbol: las tiradas ya
    lo hacen, pero no las casillas que _celdas() partió antes."""
    if isinstance(x, str):
        return _suelta(x)
    if isinstance(x, list):
        return [_suelta_todo(y) for y in x]
    if isinstance(x, dict):
        return OrderedDict((k, _suelta_todo(v)) for k, v in x.items())
    return x


def renglones(bloques):
    """Todos los renglones de una lista de bloques, en el orden en que se
    leen: los de cada párrafo, los de cada casilla, los de cada columna."""
    for b in bloques:
        if isinstance(b, list):
            yield from b
        elif 'tabla' in b:
            for fila in b['tabla']:
                for celda in fila:
                    yield from celda
        elif 'cols' in b:
            for col in b['cols']:
                yield from renglones(col)
        else:
            yield from b['t']


def rotulo_es(parrs):
    """El rótulo castellano de la lista cuando la pieza no trae título: su
    primer renglón, que es como se conocen las oraciones («Dios te salve,
    Reina y Madre de misericordia»), sin la coma en que se corta."""
    for ln in renglones(parrs):
        x = ''.join(y[1] for y in ln).strip()
        if x:
            x = x if len(x) <= 58 else x[:57].rstrip() + '…'
            return x.rstrip(',;:')
    return ''


def pieza_nueva(n, cuenta):
    """Una oración que el editor agregó, con la hechura de las demás. Puede
    traer sólo latín, sólo castellano o las dos cosas: el latín se ve con la
    burbuja del latín y el castellano con la del español."""
    la = parrafos(n.get('la'), latin=True)
    es = parrafos(n.get('es'))
    if not la and not es:
        cuenta['nueva sin texto, fuera'] += 1
        return None
    d = OrderedDict([
        ('id', n['id']),
        ('src', 'editor'),
        ('c', n['c']),
        ('s', (n.get('s') or '').strip() or None),
        ('f', n.get('f') or 'oración'),
        ('tla', (n.get('tla') or '').strip()),
        ('b', la),
        ('pal', sum(len(''.join(x[1] for x in ln).split())
                    for ln in renglones(la or es))),
        ('nueva', 1),
    ])
    if (n.get('fla') or '').strip():
        d['fla'] = n['fla'].strip()
    if es:
        d['tes'] = (n.get('tes') or '').strip() or rotulo_es(es)
        d['es'] = es
        fuente = OrderedDict([
            ('obra', (n.get('fes') or '').strip() or None),
            ('oficial', bool(n.get('oficial'))),
        ])
        if (n.get('url') or '').strip():
            fuente['url'] = n['url'].strip()
        d['fes'] = fuente
    cuenta['agregadas por el editor'] += 1
    return d


def corrige_pieza(d, o, cuenta):
    """Una oración de la fuente con el texto que el editor le dio en el
    cuadro con formato: cada lengua que trae manda sobre la de la fuente, y
    la que no trae se queda como venía. El castellano que la fuente no tenía
    entra con el primer renglón por rótulo, como el de una agregada.

    La pieza lleva `corr`, qué lenguas cambió el editor (1 el latín, 2 el
    castellano): el teléfono, que no tiene seleccion.json, lo necesita para
    ofrecer «Volver al original» y para deshacer cada lengua a como estaba
    (seleccion.py, app.js)."""
    corr = 0
    if isinstance(o.get('la'), str):
        la = parrafos(o['la'], latin=True)
        if la:
            d['b'] = la
            d['pal'] = sum(len(''.join(x[1] for x in ln).split())
                           for ln in renglones(la))
            corr |= 1
    if isinstance(o.get('es'), str):
        es = parrafos(o['es'])
        if es:
            if not d.get('es'):
                d['tes'] = rotulo_es(es)
                d['fes'] = OrderedDict([('obra', None), ('oficial', False)])
            d['es'] = es
            corr |= 2
    if corr:
        d['corr'] = corr
    cuenta['corregidas por el editor'] += 1


# El original de cada corregida: lo que se publicaría sin la corrección, en
# un fichero por oración. GitHub no tiene la fuente, y con esto puede volver
# una oración a como viene cuando se pide desde el teléfono (seleccion.py).
# Lo escribe la fase 5 cada vez, de la fuente, y borra el de la que ya no
# está corregida; GitHub, la primera vez que corrige una.
ORIGINALES = os.path.join(DATOS, 'originales')


def original_de(d):
    o = OrderedDict([('id', d['id']), ('tla', d.get('tla') or ''),
                     ('b', d.get('b') or []), ('pal', d.get('pal') or 0)])
    for k in ('es', 'tes', 'fes'):
        if k in d:
            o[k] = d[k]
    return o


def escribe_original(o):
    """Escribe el original si ha cambiado; dice si lo ha escrito."""
    texto = json.dumps(o, ensure_ascii=False, separators=(',', ':')) + '\n'
    ruta = os.path.join(ORIGINALES, o['id'] + '.json')
    if os.path.exists(ruta):
        with io.open(ruta, encoding='utf-8') as fh:
            if fh.read() == texto:
                return False
    os.makedirs(ORIGINALES, exist_ok=True)
    with io.open(ruta, 'w', encoding='utf-8', newline='\n') as fh:
        fh.write(texto)
    return True


def escribe_originales(originales, cuenta):
    for o in originales:
        if escribe_original(o):
            cuenta['originales escritos'] += 1
    if not os.path.isdir(ORIGINALES):
        return
    quedan = {o['id'] + '.json' for o in originales}
    for f in os.listdir(ORIGINALES):
        if f.endswith('.json') and f not in quedan:
            os.remove(os.path.join(ORIGINALES, f))
            cuenta['originales borrados'] += 1
    if not os.listdir(ORIGINALES):
        os.rmdir(ORIGINALES)


# El orden de las claves de una pieza en devocionario.json. Lo pone la fase
# 5 al final, y GitHub al corregir desde el teléfono (seleccion.py): así lo
# uno y lo otro salen iguales byte a byte, y rehacer en el ordenador lo que
# ya hizo GitHub no cambia la firma de los datos.
ORDEN_CLAVES = ['id', 'src', 'c', 's', 'f', 'tla', 'b', 'pal', 'nueva', 'fla',
                'col', 'colt', 'colq', 'coli', 'hora', 'dia', 'tpo', 'hsrc',
                'comp', 'orto', 'anio', 'tes', 'es', 'fes', 'paso', 'corr',
                'dist', 'k']


def ordena(d):
    """La pieza con sus claves en ORDEN_CLAVES; la que no está en la lista,
    antes de `k`, en el orden en que venía."""
    fin = ORDEN_CLAVES.index('k')
    vistas = list(d.items())
    vistas.sort(key=lambda kv: ORDEN_CLAVES.index(kv[0])
                if kv[0] in ORDEN_CLAVES else fin - 0.5)
    d.clear()
    d.update(vistas)
    return d


def clave_de_busqueda(d):
    """La clave de búsqueda de una pieza: sus títulos, su forma, su
    colección y su sección, en plano, con la jota y sin ella."""
    titulos = ' '.join([d['tla'], d.get('tes') or '', d['f'],
                        d.get('colt') or '', d.get('s') or ''])
    con = pelado(titulos)
    sin = pelado(titulos, jota=False)
    return con if con == sin else con + ' ' + sin


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.parse_args()

    entrada = os.path.join(TRABAJO, 'piezas_ecl.json')
    if not os.path.exists(entrada):
        sys.exit('corre antes Enchiridion/src/3_eclesiastico.py')
    with io.open(entrada, encoding='utf-8') as fh:
        libro = json.load(fh)
    es = {}
    ruta_es = os.path.join(DATOS, 'castellano.json')
    if os.path.exists(ruta_es):
        with io.open(ruta_es, encoding='utf-8') as fh:
            es = json.load(fh).get('piezas', {})
    formas, senales = {}, {}
    ruta_formas = os.path.join(DATOS, 'formas.csv')
    if os.path.exists(ruta_formas):
        with io.open(ruta_formas, encoding='utf-8', newline='') as fh:
            for f in csv.DictReader(fh):
                formas[f['id']] = f['forma']
                senales[f['id']] = f['senal']
    horas = {}
    ruta_hor = os.path.join(DATOS, 'himnario.csv')
    if os.path.exists(ruta_hor):
        with io.open(ruta_hor, encoding='utf-8', newline='') as fh:
            for f in csv.DictReader(fh):
                horas[f['id']] = (f['hora'], f['dia'], f['tiempo'],
                                  f['seccion'])

    cuenta = Counter()
    piezas = []
    for p in libro['piezas']:
        if 'duplicado_de' in p or not p['car_la']:
            cuenta['fuera: sin latín o duplicada'] += 1
            continue
        clave = p['pagina'].replace('thesaurus/', '') + '#' + str(p['orden'])
        bloques = []
        for b in p['b']:
            if not b['la']:
                continue          # rúbrica que Martin escribió sólo en inglés
            # la tirada viene de la fase 2 como [[rúbrica, cursiva], texto];
            # la app sólo necesita un número: 0 texto, 1 rúbrica, 2 cursiva
            ln = [[[(1 if x[0][0] else (2 if x[0][1] else 0)), x[1]]
                   for x in linea] for linea in b['la']]
            bl = OrderedDict([('t', ln)])
            if b['r']:
                bl['r'] = 1
            if b.get('h'):
                bl['h'] = b['h']
            bloques.append(bl)
        if not bloques:
            cuenta['fuera: sin latín'] += 1
            continue

        # las tablas de este módulo están escritas con la i, no con la jota
        t = pelado(p['tla'], jota=False)
        g = grupo_de(p['cat'])
        forma = formas.get(p['id'], 'oración')
        hora = horas.get(p['id'], ('', '', '', ''))
        cap, sec = coloca(p, g, t, forma, hora[0])
        palabras = sum(len(''.join(x[1] for x in linea).split())
                       for b in bloques for linea in b['t'])

        d = OrderedDict([
            ('id', p['id']),
            ('src', clave),
            ('c', cap),
            ('s', sec),
            ('f', forma),
            ('tla', p['tla']),
            ('b', bloques),
            ('pal', palabras),
        ])
        col = coleccion_de(t, g, p['tla'])
        if col:
            d['col'], d['colt'], d['colq'], d['coli'] = col
        if hora[0]:
            d['hora'] = hora[0]
            if hora[1]:
                d['dia'] = hora[1]
            if hora[2]:
                d['tpo'] = hora[2]
            d['hsrc'] = hora[3]
        if t in COMPENDIO:
            d['comp'] = COMPENDIO.index(t) + 1
        if p['ortografia'] != 'eclesiástica':
            d['orto'] = p['ortografia']
        anio = (p['nota'] or {}).get('anio')
        if anio:
            d['anio'] = anio
        v = es.get(clave)
        if v:
            # el rótulo castellano de la lista: el título si lo tiene, y si
            # no, el primer renglón. El salmo lleva delante su número, que es
            # su nombre: el VI y el XXXVII empiezan los dos «Señor, no me
            # corrijas con ira», y en castellano sólo el número los separa
            tes = v.get('tes') or rotulo_es(v['t'])
            if not v.get('tes') and d.get('colq') == 'ediciones':
                tes = d['colt'] + ' · ' + tes
            d['tes'] = tes
            d['es'] = v['t']
            d['fes'] = v['fuente']
            d['paso'] = v.get('paso')
        cuenta['forma: ' + forma] += 1
        piezas.append(d)

    # ------------------------------------------------- lo que decide el editor
    # Las nuevas entran como una más; las quitadas salen, también las nuevas
    # que se hayan quitado. Una nueva con un capítulo que ya no existe no se
    # pierde: va a parar a «En cada necesidad · Otras ocasiones» y se avisa.
    sel = carga_seleccion()
    # las de la fuente que corrigió con formato, antes que nada: la fe de
    # erratas se pone al final, sobre lo que de verdad se publica
    porid = {d['id']: d for d in piezas}
    originales = []
    for pid, o in sel['corregidas'].items():
        if pid in porid:
            originales.append(original_de(porid[pid]))
            corrige_pieza(porid[pid], o, cuenta)
        else:
            print('  corregida que ya no está en el volcado: %s (%s)'
                  % (pid, o.get('tla') or o.get('tes') or ''))
    escribe_originales(originales, cuenta)
    orden_cap = [c[0] for c in CAPITULOS]
    for n in sel['nuevas']:
        if n.get('c') not in orden_cap:
            print('  ¡nueva con capítulo desconocido!: %s (%s)'
                  % (n.get('tla') or n.get('tes'), n.get('c')))
            n = dict(n, c='necesidad', s='Otras ocasiones')
        d = pieza_nueva(n, cuenta)
        if d:
            piezas.append(d)
    quitadas = [d for d in piezas if d['id'] in sel['quitadas']]
    piezas = [d for d in piezas if d['id'] not in sel['quitadas']]
    cuenta['quitadas por el editor'] = len(quitadas)
    cuenta['publicadas'] = len(piezas)
    cuenta['con castellano'] = sum(1 for d in piezas if d.get('es'))
    sobran = set(sel['quitadas']) - {d['id'] for d in quitadas}
    if sobran:
        print('  quitadas que ya no están en el volcado: ' + ', '.join(sorted(sobran)))

    # ------------------------------------------------------------ el orden
    # dentro de una sección, por el título latino, que es como se busca en
    # un devocionario; los salmos por su número, que es su nombre; y las
    # partes de una colección, por su sitio en ella. La que sólo está en
    # castellano, por su título castellano.

    def orden_seccion(cap, sec):
        lista = ORDEN_SECCIONES.get(cap, [])
        if sec in lista:
            return (0, lista.index(sec), '')
        return (1, 0, plano(sec or '', jota=False))

    def orden(d):
        # una colección ocupa en la lista el sitio de su nombre, y sus
        # partes van seguidas y en su orden, no cada una por su título
        return (orden_cap.index(d['c']),
                orden_seccion(d['c'], d['s']),
                numero_romano(d['tla']) or 0,
                pelado(d.get('colt') or d['tla'] or d.get('tes'), jota=False),
                d.get('coli', 0))

    piezas.sort(key=orden)
    quitadas.sort(key=orden)

    # La marca del Compendio se pone por el título, y hay títulos con dos y
    # tres versiones: tres «Veni, Sancte Spíritus», dos «Actus Fídei». La
    # que lleva la marca es la que el Compendio emparejó de verdad —la que
    # trajo su castellano de allí, paso 3—, y si no emparejó ninguna, la más
    # corta, que es la forma común. Marcarlas todas sería decir que el
    # Compendio imprime tres oraciones distintas con el mismo nombre.
    porcomp = defaultdict(list)
    for d in piezas:
        if d.get('comp'):
            porcomp[d['comp']].append(d)
    for grupo in porcomp.values():
        if len(grupo) < 2:
            continue
        buena = ([d for d in grupo if d.get('paso') == 3]
                 or sorted(grupo, key=lambda d: d['pal']))[0]
        for d in grupo:
            if d is not buena:
                del d['comp']

    # Dos versiones de la misma oración se llaman igual —hay dos «Actus
    # Fídei», el de Gasparri y el tradicional—, y en una lista eso no se
    # puede distinguir. Se les pone al lado el año que la fuente da, y si no
    # lo da, el primer renglón, que es lo que de verdad las separa.
    repes = defaultdict(list)
    for d in piezas:
        if d['tla']:
            repes[pelado(d['tla'])].append(d)
    for grupo in repes.values():
        if len(grupo) < 2:
            continue
        for i, d in enumerate(grupo, 1):
            if d.get('anio'):
                d['dist'] = d['anio']
                continue
            primero = ''
            for ln in renglones(d['b']):
                x = ''.join(y[1] for y in ln).strip()
                if x and pelado(x) != pelado(d['tla']):
                    primero = x
                    break
            primero = re.sub(r'^(V\.|R\.)\s*', '', primero)
            d['dist'] = (primero[:40].rstrip() + '…') if len(primero) > 40 \
                else (primero or 'versión %d' % i)

    # ---------------------------------------------- el índice de búsqueda
    # Se normaliza igual que `plano()` en la app —sin diacríticos y con æ/œ
    # desatadas— porque es esa función la que prepara lo que el lector
    # escribe. La jota no la desata, así que la clave lleva también la forma
    # con i: quien escriba «Iesu» encuentra «Jesu», y al revés. Y lleva la
    # forma, para que quien escriba «letanía» encuentre las letanías.
    for d in piezas + quitadas:
        d['k'] = clave_de_busqueda(d)
        ordena(d)

    # ------------------------------------------------- lo que ve la portada
    caps = []
    for clave, titulo, pista in CAPITULOS:
        dentro = [d for d in piezas if d['c'] == clave]
        if not dentro:
            continue
        secs, vistas = [], set()
        for d in dentro:
            if d['s'] and d['s'] not in vistas:
                vistas.add(d['s'])
                secs.append(OrderedDict([
                    ('s', d['s']),
                    ('n', sum(1 for x in dentro if x['s'] == d['s'])),
                ]))
        caps.append(OrderedDict([
            ('c', clave), ('t', titulo), ('p', pista), ('n', len(dentro)),
            ('secs', secs),
        ]))

    # las formas, para los filtros: en orden de cuántas hay, que es el orden
    # en que sirven
    cuentaf = Counter(d['f'] for d in piezas)
    familia_de = {}
    for nombre, cuales in FAMILIAS:
        for f in cuales:
            familia_de[f] = nombre
    formas_app = [OrderedDict([('f', f), ('n', n),
                               ('fam', familia_de.get(f, 'Otras'))])
                  for f, n in cuentaf.most_common()]
    sin_familia = [f for f in cuentaf if f not in familia_de]
    if sin_familia:
        print('  ¡formas sin familia!: ' + ', '.join(sorted(sin_familia)))

    salida = OrderedDict([
        ('fuente', 'Thesaurus Precum Latinarum, de Michael Martin — ' + SITIO),
        ('derechos', 'Latín: texto tradicional. La transcripción es del '
                     'sitio, que permite el uso personal y de estudio sin '
                     'ánimo de lucro. Castellano: cada oración dice de '
                     'dónde sale.'),
        ('caps', caps),
        # las formas van por cuántas hay —que es el orden en que sirven de
        # filtro—, y las familias en el orden del libro, que es el que
        # explica de dónde le viene a cada forma su nombre
        ('formas', formas_app),
        ('familias', [f[0] for f in FAMILIAS
                      if any(x['fam'] == f[0] for x in formas_app)]),
        ('piezas', piezas),
    ])
    ruta = os.path.join(APP, 'devocionario.json')
    erratas.aplica('devocionario.json', salida)
    with io.open(ruta, 'w', encoding='utf-8') as fh:
        json.dump(salida, fh, ensure_ascii=False, separators=(',', ':'))
    # las quitadas, fuera de la app y del repositorio: sólo las lee el editor,
    # para enseñarlas y poder devolverlas
    os.makedirs(TRABAJO, exist_ok=True)
    with io.open(QUITADAS, 'w', encoding='utf-8') as fh:
        json.dump({'piezas': quitadas}, fh, ensure_ascii=False,
                  separators=(',', ':'))

    print('%d piezas -> %s (%.1f MB)'
          % (len(piezas), ruta, os.path.getsize(ruta) / 1e6))
    for k in sorted(k for k in cuenta if not k.startswith('forma:')):
        print('  %-30s %4d' % (k, cuenta[k]))
    print()
    for c in caps:
        print('  %-11s %-28s %4d  (%d secciones)'
              % (c['c'], c['t'], c['n'], len(c['secs'])))
    print()
    print('  formas: ' + ', '.join('%s %d' % (f['f'], f['n'])
                                   for f in formas_app))
    cols = Counter(d.get('colt') for d in piezas if d.get('colt'))
    print('  colecciones: ' + ', '.join('%s (%d)' % (k, v)
                                        for k, v in cols.most_common()))


if __name__ == '__main__':
    main()
