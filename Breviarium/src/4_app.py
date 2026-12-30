# -*- coding: utf-8 -*-
"""Fase 4 — el libro de horas, empaquetado para la app.

La app no vuelve a resolver nada: ésa es la regla del proyecto, y aquí se
respeta. Este módulo deja dos ficheros en `app/datos/`:

    horas.json        el libro entero, sin las variantes (que son el
                      aparato crítico y viven en Breviarium/datos/libro/)
    horas_dias.json   fecha civil -> coordenadas del oficio de ese día

El segundo es el que hace el trabajo. Para las fechas del volcado
(2019-2026) el tiempo y la semana salen de la propia fuente, exactos. Para
las demás —el calendario del leccionario llega a 2060— se derivan: el
tiempo y la semana, del calendario del proyecto; el día de la semana, de la
fecha; el salterio, de la semana.

Qué santo se celebra, y con qué grado, sale siempre del calendario del
proyecto, que ya resolvió la precedencia con la Tabla de los días
litúrgicos: así las horas dicen lo mismo que la misa. De la fuente sólo se
aprende dónde están los textos de cada celebración.

Los días señalados —el Triduo, la Navidad, la Epifanía— no se numeran por
semana, y la fuente y el leccionario les dan nombres distintos. La
correspondencia no se tabula a mano: se **aprende** de los años en que los
dos calendarios se solapan, que es para lo que la fase 3 dejó
`dias_fuente.json`.

    python Breviarium/src/4_app.py
"""

import datetime as dt
import difflib
import json
import os
import re
import sys
import zlib
from collections import Counter, defaultdict

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from breviario import clave, clave_por_fecha

RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
# la fe de erratas de la app (src/erratas.py): lo corregido a mano en el
# texto se vuelve a poner cada vez que se rehace el libro
sys.path.append(os.path.join(RAIZ, 'src'))
import erratas  # noqa: E402
LIBRO = os.path.join(RAIZ, 'Breviarium', 'datos', 'libro')
APP = os.path.join(RAIZ, 'app', 'datos')
QA = os.path.join(RAIZ, 'Breviarium', 'datos', 'app_qa.txt')

# el tiempo litúrgico de cada sección del leccionario
TIEMPO_SECCION = {
    'TIEMPO DE ADVIENTO': 'Adviento',
    'TIEMPO DE NAVIDAD': 'Navidad',
    'TIEMPO DE CUARESMA': 'Cuaresma',
    'TRIDUO PASCUAL Y TIEMPO DE PASCUA': 'Pascua',
    'SOLEMNIDADES DEL SEÑOR EN EL TIEMPO ORDINARIO': 'Ordinario',
    'TIEMPO ORDINARIO': 'Ordinario',
}

ORDINALES = {
    'primera': 1, 'segunda': 2, 'tercera': 3, 'cuarta': 4, 'quinta': 5,
    'sexta': 6, 'séptima': 7, 'septima': 7, 'octava': 8,
}
ROMANOS = {'I': 1, 'II': 2, 'III': 3, 'IV': 4, 'V': 5, 'VI': 6, 'VII': 7,
           'VIII': 8, 'IX': 9, 'X': 10, 'XI': 11, 'XII': 12, 'XIII': 13,
           'XIV': 14, 'XV': 15, 'XVI': 16, 'XVII': 17, 'XVIII': 18, 'XIX': 19,
           'XX': 20, 'XXI': 21, 'XXII': 22, 'XXIII': 23, 'XXIV': 24,
           'XXV': 25, 'XXVI': 26, 'XXVII': 27, 'XXVIII': 28, 'XXIX': 29,
           'XXX': 30, 'XXXI': 31, 'XXXII': 32, 'XXXIII': 33, 'XXXIV': 34}


def semana_de(titulo_grupo):
    """El número de semana que declara el título de un grupo."""
    if not titulo_grupo:
        return None
    t = titulo_grupo.strip()
    m = re.search(r'\b(\d{1,2})[ªº]?\s+semana', t, re.I)
    if m:
        return int(m.group(1))
    m = re.search(r'\bsemana\s+([IVX]+)\b', t, re.I)
    if m:
        return ROMANOS.get(m.group(1).upper())
    m = re.search(r'^([IVX]+)\s+semana', t, re.I)
    if m:
        return ROMANOS.get(m.group(1).upper())
    for pal, n in ORDINALES.items():
        if re.search(r'\b' + pal + r'\s+semana', t, re.I):
            return n
    return None


# Para comparar el nombre que da la fuente con el que da el calendario:
# «SAN JERÓNIMO, presbítero y doctor de la iglesia» y «San Jerónimo,
# presbítero y doctor de la Iglesia» son el mismo; «La Epifanía del Señor» y
# «El Bautismo del Señor» no, aunque compartan el Señor.
VACIAS = set('de del la las los el y en san santa santo santos santas '
             'senor domingo semana tiempo ordinario solemnidad'.split())


def fichas(t):
    return {w for w in clave(t).split() if w not in VACIAS and len(w) > 2}


def parecido(calendario, fuente):
    """De 0 a 1: cuánto del nombre más largo está en el otro."""
    # «En la Argentina: … En México: SAN FELIPE DE JESÚS»: el calendario del
    # proyecto es el latinoamericano, y la traducción, la de México
    if 'En México:' in fuente:
        fuente = fuente.split('En México:')[1]
    a, b = fichas(calendario), fichas(fuente)
    if not a or not b:
        return 0
    return len(a & b) / max(len(a), len(b))


# El rótulo corto de cada común, para el selector de la app: «Del día ·
# Doctores». Se nombra por el último que cita («pastores… y del común de
# doctores» trae los textos de doctores: lo dice la medida, no la teoría).
ROTULOS_COMUN = [
    ('doctores', 'Doctores'), ('pastores', 'Pastores'),
    ('apostoles', 'Apóstoles'), ('un martir', 'Un mártir'),
    ('varios martires', 'Mártires'), ('virgenes', 'Vírgenes'),
    ('santas mujeres', 'Santas mujeres'), ('santos varones', 'Santos varones'),
    ('santisima virgen maria', 'Santa María'), ('dedicacion', 'Dedicación'),
]


# Qué común del tomo IV completa cada común de la app (fase 3b,
# `pdf_comunes.json`), y qué variantes de las que el libro da dentro de una
# sección («Para un santo papa u obispo:», «Para un santo presbítero:») son
# las suyas, por orden. Los demás comunes del tomo se llaman igual que en la
# app y toman la general.
DEL_TOMO = {
    'pastores': ('pastores', ('un santo pastor', 'un santo obispo',
                              'un santo papa u obispo')),
    'pastores para un santo obispo': ('pastores', ('un santo obispo',
                                                   'un santo papa u obispo')),
    'pastores para un santo papa': ('pastores', ('un santo papa',
                                                 'un santo papa u obispo')),
    'pastores para un santo presbitero': ('pastores', ('un santo presbitero',)),
    'un martir': ('un martir', ('un martir',)),
    'varios martires': ('varios martires', ('varios martires',)),
    'virgenes': ('virgenes', ('una santa virgen',)),
    'santos varones': ('santos varones', ('un santo',)),
    'santas mujeres': ('santas mujeres', ('una santa mujer',)),
}
# Una variante que es para otros no hace de general aunque vaya primero.
ESPECIALES = (r'matrimonio|monja|fundador|misionero|martir virgen|'
              r'mujer martir|varias|varios|religios|educador|caritativa')
# Lo que se completa: lo de las fiestas. Las primeras vísperas no (una
# fiesta no las tiene), ni la oración («se dice la oración del día»), ni la
# salmodia de la Hora intermedia, que en las fiestas es la de la feria con
# sus antífonas (lo dice el Propio de cada fiesta: «Las antífonas y los
# salmos, de la feria correspondiente. La lectura breve, del Común»).
SECCIONES_DEL_TOMO = {
    'invitatorio': ('invitatorio',),
    'oficio': ('himno', 'salmodia', 'lectura1', 'responsorio', 'lectura2',
               'responsorio2'),
    'laudes': ('himno', 'salmodia', 'lectura_breve', 'responsorio_breve',
               'cantico_evangelico', 'preces'),
    'tercia': ('lectura_breve',), 'sexta': ('lectura_breve',),
    'nona': ('lectura_breve',),
    'visperas': ('himno', 'salmodia', 'lectura_breve', 'responsorio_breve',
                 'cantico_evangelico', 'preces'),
}
# el responsorio va con la variante de su lectura
LECTURA_DE = {'responsorio': 'lectura1', 'responsorio2': 'lectura2',
              'responsorio_breve': 'lectura_breve'}


def rotulo_de_comun(nombre):
    ultimo = nombre.split(' y del comun de ')[-1]
    for prefijo, rotulo in ROTULOS_COMUN:
        if ultimo.startswith(prefijo):
            return rotulo
    return ultimo.capitalize()


def carga(nombre, base=LIBRO, opcional=False):
    ruta = os.path.join(base, nombre)
    if not os.path.exists(ruta):
        if opcional:
            return None
        sys.exit(f'falta {ruta}: ¿se corrió la fase anterior?')
    with open(ruta, encoding='utf-8') as f:
        return json.load(f)


def comunes_del_pdf(texto, titulo, existentes):
    """«Del Común de un mártir o de pastores: para un presbítero» -> las
    claves de comunes.json que le corresponden, en el mismo orden.

    Se mapea a los comunes que hay —los que la fuente dejó medir y los que
    trae enteros el tomo IV— y se calla lo que no: prestarle a un rey el de
    los religiosos sería peor que dejar la feria, que las rúbricas también
    permiten."""
    if not texto:
        return []
    t = clave(texto)
    plural = re.search(r'\b(santos|martires|companeros|hermanos)\b',
                       clave(titulo)) or ' y san' in clave(titulo)
    claves = list(re.finditer(
        r'pastores|doctores|un martir|varios martires|martires|virgenes|'
        r'santas mujeres|santos varones|santa maria|santisima virgen|'
        r'apostoles', t))
    lista = []
    for n, m in enumerate(claves):
        tras = t[m.end():claves[n + 1].start() if n + 1 < len(claves)
                 else len(t)]
        w = m.group(0)
        if w == 'pastores':
            k = ('pastores para un santo papa' if 'papa' in tras
                 else 'pastores para un santo obispo' if 'obispo' in tras
                 else 'pastores para un santo presbitero'
                 if 'presbitero' in tras else 'pastores')
        elif w == 'doctores':
            k = 'doctores de la iglesia'
        elif w == 'martires':
            k = 'varios martires' if plural else 'un martir'
        elif w == 'santos varones':
            k = ('santos varones para los santos religiosos'
                 if 'religios' in tras else
                 'santos varones para los santos educadores'
                 if 'educador' in tras else
                 'santos varones para los santos que se distinguieron por '
                 'el ejercicio de las obras de misericordia'
                 if re.search(r'caritativ|misericordia', tras)
                 else 'santos varones')
        elif w in ('santa maria', 'santisima virgen'):
            k = 'santisima virgen maria'
        else:
            k = w
        if k and k in existentes and k not in lista:
            lista.append(k)
    return lista


def comunes_por_titulo(titulo, existentes):
    """Los comunes de una celebración que no los declara, por su título
    («San Juan Pablo II, papa» -> pastores; «Nuestra Señora de Fátima» -> la
    Virgen), como hace el Misal con las que no tienen formulario. Sólo los
    comunes que la fuente dejó medir."""
    t = clave(titulo)
    lista = []

    def pon(k):
        if k in existentes and k not in lista:
            lista.append(k)
    # «Santa María Guadalupe García Zavala» no es de la Virgen: hace falta
    # que el título la nombre a ella
    if re.search(r'\b(nuestra senora|virgen maria|santa maria virgen|'
                 r'santisima virgen|madre de dios)\b', t):
        pon('santisima virgen maria')
    if re.search(r'\bmartires\b', t):
        pon('varios martires')
    elif re.search(r'\bmartir\b', t):
        pon('un martir')
    if re.search(r'\bobispo\b', t):
        pon('pastores para un santo obispo')
    if re.search(r'\bpresbiteros?\b', t):
        pon('pastores para un santo presbitero')
    if re.search(r'\bpapa\b', t):
        pon('pastores para un santo papa')
        pon('pastores')
    if re.search(r'\bdoctora?\b', t):
        pon('doctores de la iglesia')
    if re.search(r'\bvirgen\b', t) and 'virgen maria' not in t:
        pon('virgenes')
    if re.search(r'\breligiosos?\b|\babad\b', t):
        pon('santos varones para los santos religiosos')
    if re.search(r'\breligiosa\b', t):
        pon('santas mujeres')
    return lista


FAMILIA = [('lectura_breve', 'breve'), ('responsorio_breve', 'responsorio'),
           ('lectura', 'lectura'), ('responsorio', 'responsorio'),
           ('oracion', 'oracion'), ('himno', 'himno'), ('preces', 'preces'),
           ('cantico_evangelico', 'antifona'), ('invitatorio', 'antifona')]


def familia(cl):
    return next((f for p, f in FAMILIA if cl.startswith(p)), None)


def palabras(lineas, rojo=False):
    return clave(' '.join(''.join(s for c, s in ln if rojo or not c)
                          for ln in lineas)).split()


def tripletas(ws):
    return {' '.join(ws[i:i + 3]) for i in range(len(ws) - 2)}


CONCLUSION = re.compile(r'\b(por nuestro senor jesucristo|por jesucristo nuestro '
                        r'senor|por cristo nuestro senor|el que vive y reina|'
                        r'que vive y reina|que vives y reinas|gloria al padre)\b')


def sin_conclusion(ws):
    """Las palabras de una oración sin su conclusión, que es la misma en
    todas y haría parecidas oraciones que no lo son."""
    m = CONCLUSION.search(' '.join(ws))
    return ' '.join(ws)[:m.start()].split() if m else ws


class Equivalencias:
    """Todo lo que ya tiene el libro de la fuente, para buscar en él un texto
    del PDF antes de usarlo.

    La traducción que manda es la de la fuente. Un texto que el PDF da para
    un santo que la fuente no publicó puede estar en la fuente en otro sitio:
    la misma lectura patrística en una feria, el mismo responsorio en un
    común, la misma antífona en otro santo. Si está, se usa el de la fuente,
    aunque difiera en alguna palabra (es lo que se espera de dos ediciones del
    mismo texto). Se compara por tripletas de palabras, que aguantan esas
    diferencias y no confunden un texto con otro."""

    def __init__(self, libros):
        self.piezas = []                         # (familia, rótulo, líneas, dónde)
        self.indice = defaultdict(lambda: defaultdict(set))
        self.antifonas = []                      # (clave, texto, dónde)
        for nombre, libro in libros:
            for k, v in libro.items():
                cl = k.rsplit('/', 1)[-1]
                fam = familia(cl)
                if not fam:
                    continue
                for nv, ls in enumerate([v['lineas']] + [
                        x['lineas'] for x in v.get('variantes', [])]):
                    if fam == 'antifona':
                        for ln in ls:
                            if es_antifona(ln) and len(ln) > 1:
                                t = ''.join(s for _, s in ln[1:]).strip()
                                if t:
                                    self.antifonas.append(
                                        (clave(t), t, f'{nombre}: {k}'))
                        continue
                    n = len(self.piezas)
                    # el rótulo (que en el responsorio lleva la cita) es el
                    # del texto canónico: una variante no lo tiene propio
                    self.piezas.append((fam, v['rotulo'] if nv == 0 else None,
                                        ls, f'{nombre}: {k}'
                                        + (f' (variante de otro año)' if nv
                                           else '')))
                    for tr in tripletas(sin_conclusion(palabras(ls))[:200]):
                        self.indice[fam][tr].add(n)

    def busca(self, cl, lineas):
        """La pieza de la fuente que es este mismo texto, o None."""
        fam = familia(cl)
        ws = sin_conclusion(palabras(lineas))[:200]
        trs = tripletas(ws)
        if not fam or len(trs) < 4:
            return None
        votos = Counter()
        for tr in trs:
            for n in self.indice[fam].get(tr, ()):
                votos[n] += 1
        if not votos:
            return None
        # El desempate, por el orden del libro y no por el del recuento: las
        # tripletas vienen de un conjunto, y recorrer un conjunto de cadenas
        # sale en un orden distinto en cada proceso (Python aleatoriza el
        # hash). Con `most_common` eso bastaba para que dos pasadas iguales
        # eligieran copias distintas del mismo texto y el fichero de la app
        # cambiara sin que hubiera cambiado nada: el telefono se bajaba 25 MB
        # para nada.
        n, c = max(votos.items(), key=lambda par: (par[1], -par[0]))
        # proporción de las tripletas del PDF que están en la fuente: dos
        # ediciones del mismo texto pasan con holgura de la mitad; textos
        # distintos que comparten fórmulas («por nuestro Señor Jesucristo»)
        # se quedan muy por debajo
        if c / len(trs) >= self.UMBRAL.get(fam, 0.5):
            return self.piezas[n]
        return None

    # Una lectura larga que comparte la mitad de sus tripletas es la misma;
    # un responsorio, no: repite su respuesta y dos responsorios con la misma
    # respuesta y distinto versículo pasarían. A los cortos se les pide más.
    UMBRAL = {'lectura': 0.45, 'responsorio': 0.7, 'breve': 0.7,
              'oracion': 0.6, 'himno': 0.5, 'preces': 0.5}

    def antifona(self, texto):
        k = clave(texto)
        mejor = (0, None)
        pal = set(k.split())
        for ka, t, donde in self.antifonas:
            if abs(len(ka) - len(k)) > max(25, len(k) // 2):
                continue
            if len(pal & set(ka.split())) < max(3, len(pal) // 3):
                continue
            r = difflib.SequenceMatcher(None, k, ka).ratio()
            if r > mejor[0]:
                mejor = (r, (t, donde))
        return mejor[1] if mejor[0] >= 0.75 else None


TITULO_SALMO = re.compile(r'^\s*(salmo|c[áa]ntico)\b', re.I)
NUMERADA = re.compile(r'^\s*Ant\.?\s*\d')


def es_titulo_salmo(ln):
    return bool(ln) and ln[0][0] == 1 and bool(TITULO_SALMO.match(ln[0][1]))


def antifonas_numeradas(lineas):
    """Las antífonas de una salmodia, una por salmo («Ant 1.», «Ant 2.»…)."""
    return [negro_de(ln) for ln in lineas
            if es_antifona(ln) and NUMERADA.match(ln[0][1])]


def bloques_de_salmos(lineas):
    """Los salmos de una salmodia de la fuente, cada uno del título a la
    gloria; sin las antífonas ni el versículo que cierra la del Oficio."""
    salida, act = [], None
    for ln in lineas:
        if es_antifona(ln):
            act = None
        elif es_titulo_salmo(ln):
            act = [ln]
            salida.append(act)
        elif act is not None:
            act.append(ln)
    for b in salida:
        while b and not b[-1]:
            b.pop()
    return salida


def sin_aleluya_clave(t):
    return re.sub(r'\baleluya\b', '', clave(t)).strip()


def casa_antifona(a, b, umbral=0.7):
    return difflib.SequenceMatcher(None, sin_aleluya_clave(a),
                                   sin_aleluya_clave(b)).ratio() >= umbral


class Salmodias:
    """Las salmodias de la fuente, para armar las de un común del tomo con su
    letra: la salmodia entera si la fuente la rezó con esas antífonas (san
    Toribio de Mogrovejo, que en Argentina es fiesta, reza todo el Común de
    pastores); si no, cada salmo, buscado por su texto, y el versículo que
    cierra la del Oficio."""

    def __init__(self, libros):
        self.enteras = []                    # (hora, antífonas, líneas, dónde)
        self.bloques = []                    # (líneas del salmo, dónde)
        self.indice = defaultdict(set)
        self.versos = []                     # (V, R, dónde)
        self.gloria = None
        vistos = set()
        for nombre, libro in libros:
            for k, v in libro.items():
                partes = k.split('/')
                if partes[-1] == 'salmodia':
                    hora = partes[-2]
                elif nombre == 'salterio':
                    hora = partes[-1]
                else:
                    continue
                for ls in [v['lineas']] + [x['lineas']
                                           for x in v.get('variantes', [])]:
                    donde = f'{nombre}: {k}'
                    ants = antifonas_numeradas(ls)
                    if ants:
                        self.enteras.append((hora, ants, ls, donde))
                    for b in bloques_de_salmos(ls):
                        j = json.dumps(b, ensure_ascii=False)
                        if j in vistos:
                            continue
                        vistos.add(j)
                        n = len(self.bloques)
                        self.bloques.append((b, donde))
                        for tr in tripletas(self.palabras(b)):
                            self.indice[tr].add(n)
                        if self.gloria is None and len(b) > 2 and \
                                negro_de(b[-2]).startswith('Gloria al Padre'):
                            self.gloria = b[-2:]
                    # el versículo del Oficio, después de la última antífona
                    if hora == 'oficio':
                        ult = max((i for i, ln in enumerate(ls)
                                   if es_antifona(ln)), default=None)
                        vr = [ln for ln in ls[ult + 1:] if marcada(
                            ln, ('V.', 'R.'))] if ult is not None else []
                        if len(vr) == 2:
                            self.versos.append((vr[0], vr[1], donde))

    @staticmethod
    def palabras(bloque):
        ws = palabras([ln for ln in bloque[1:]
                       if not negro_de(ln).startswith(('Gloria al Padre',
                                                       'Como era en el'))])
        return ws

    def entera(self, hora, ants):
        """La salmodia de la fuente con estas mismas antífonas, o None."""
        for h, a, ls, donde in self.enteras:
            if h == hora and len(a) == len(ants) and all(
                    casa_antifona(x, y) for x, y in zip(a, ants)):
                return ls, donde
        return None

    def salmo(self, versos):
        """El salmo de la fuente que tiene estos versos, o None."""
        trs = tripletas(palabras(versos))
        if len(trs) < 4:
            return None
        votos = Counter()
        for tr in trs:
            for n in self.indice.get(tr, ()):
                votos[n] += 1
        # los más votados primero; el primero puede ser el salmo entero de
        # algún santo que lo reza de una vez, y lo que se busca es su parte
        for n, c in sorted(votos.items(), key=lambda x: (-x[1], x[0]))[:8]:
            otro = tripletas(self.palabras(self.bloques[n][0]))
            if c / len(trs) >= 0.6 and c / max(len(otro), 1) >= 0.6:
                return self.bloques[n]
        return None

    def verso(self, v):
        """El versículo de la fuente que dice esto, o None."""
        for vv, rr, donde in self.versos:
            if casa_antifona(negro_de(vv), v, 0.65):
                return vv, rr, donde
        return None


# --- una lectura del tomo dentro de otra más larga de la fuente -----------
# Las lecturas bíblicas del Oficio de los comunes no las rezó nunca la fuente
# como tales, pero algunas están dentro de una lectura del tiempo más larga:
# la del presbítero (1 Pe 5, 1-11) en la del sábado de la octava de Pascua
# (1 Pe 4, 12—5, 14), la de los doctores (Si 39, 1-14) en la del jueves de la
# semana XXIX del año II (Si 38, 25—39, 15), la del obispo en dos lecturas
# seguidas de la semana XXI del año II. La traducción que se reza es la de
# la fuente, así que de ella se toman justo esos versículos: el tramo que
# empieza y acaba donde el texto del tomo, y sólo si empieza y acaba en
# frase, que una lectura no se corta a media oración. Las segundas lecturas
# de los comunes no están en ninguna parte de la fuente (medido en todo el
# volcado, 2019-2026).
PALABRA = re.compile(r'\w+')


def cuerpo_de_lectura(lineas):
    """(cabeza, párrafos): la cita, la referencia y el título en rojo, y
    luego el texto, párrafo a párrafo."""
    rojo = next((i for i, ln in enumerate(lineas) if ln and ln[0][0]), None)
    if rojo is None:
        rojo = next((i for i, ln in enumerate(lineas) if ln), 0)
    return lineas[:rojo + 1], [negro_de(ln) for ln in lineas[rojo + 1:]
                               if negro_de(ln)]


def palabras_con_sitio(pars):
    """Cada palabra de los párrafos, en su clave, con su párrafo y dónde
    empieza y acaba en él."""
    salida = []
    for n, t in enumerate(pars):
        for m in PALABRA.finditer(t):
            k = clave(m.group(0))
            if k:
                salida.append((k, n, m.start(), m.end()))
    return salida


class Lecturas:
    """Las lecturas del Oficio de la fuente, enteras, para hallar dentro de
    una de ellas la que el tomo da más corta."""

    def __init__(self, libros):
        self.lecturas = []                   # (palabras con sitio, párrafos, dónde)
        self.indice = defaultdict(set)
        vistos = set()
        for nombre, libro in libros:
            for k, v in libro.items():
                if not re.search(r'/lectura[12]\b', k):
                    continue
                for ls in [v['lineas']] + [x['lineas']
                                           for x in v.get('variantes', [])]:
                    _, pars = cuerpo_de_lectura(ls)
                    j = '\n'.join(pars)
                    if not pars or j in vistos:
                        continue
                    vistos.add(j)
                    ws = palabras_con_sitio(pars)
                    n = len(self.lecturas)
                    self.lecturas.append((ws, pars, f'{nombre}: {k}'))
                    for tr in tripletas([w[0] for w in ws]):
                        self.indice[tr].add(n)

    def dentro(self, lineas):
        """Las líneas del tomo con el texto de la fuente, y dónde estaba; o
        None si la fuente no lo tiene entero.

        Primero, en una sola lectura de la fuente. Si no, en dos o tres
        trozos seguidos, frase a frase, de lecturas distintas: la del Común
        de pastores para un obispo (Tito 1, 7-11; 2, 1-8) son dos días
        seguidos de la semana XXI del año II, el domingo (Tito 1, 1-16) y el
        lunes (Tito 2, 1—3, 2). Si alguna frase no está, nada."""
        cabeza, pars = cuerpo_de_lectura(lineas)
        una = self.tramo(pars)
        if una:
            return cabeza + a_parrafos(una[0]), una[1]
        frases = [f for t in pars for f in FRASE.split(t) if f.strip()]
        if not frases:
            return None
        trozos, i = [], 0
        while i < len(frases):
            for j in range(len(frases), i, -1):
                hecho = self.tramo([' '.join(frases[i:j])], minimo=10)
                if hecho:
                    break
            else:
                return None
            trozos.append(hecho)
            i = j
            if len(trozos) > 3:
                return None
        return (cabeza + a_parrafos([t for ps, _ in trozos for t in ps]),
                ' + '.join(d for _, d in trozos))

    def tramo(self, pars, minimo=20):
        """(párrafos con la letra de la fuente, dónde) si una sola lectura de
        la fuente contiene estos párrafos enteros, de frase a frase."""
        pw = palabras_con_sitio(pars)
        p = [x[0] for x in pw]
        trs = tripletas(p)
        if len(trs) < minimo:
            return None
        votos = Counter()
        for tr in trs:
            for n in self.indice.get(tr, ()):
                votos[n] += 1
        for n, c in sorted(votos.items(), key=lambda x: (-x[1], x[0]))[:5]:
            if c / len(trs) < 0.85:
                break
            ws, spars, donde = self.lecturas[n]
            w = [x[0] for x in ws]
            bloques = [b for b in difflib.SequenceMatcher(
                None, p, w, autojunk=False).get_matching_blocks() if b.size >= 3]
            if not bloques or sum(b.size for b in bloques) < 0.85 * len(p):
                continue
            a0, b0, _ = bloques[0]
            a1, b1, s1 = bloques[-1]
            if a0 > 3 or len(p) - (a1 + s1) > 3:
                continue
            ini, fin = b0, b1 + s1 + (len(p) - a1 - s1)
            if fin > len(w) or fin - ini > 1.15 * len(p):
                continue
            # lo que el tomo pone delante y la fuente no: el «Querido
            # hermano:» con que empieza una lectura, el «Pero» que la cose
            incipit = (pars[0][:pw[a0][2]].strip()
                       if a0 and pw[a0][1] == 0 else '')
            hecho = recorta(ws, spars, ini, fin, incipit)
            if hecho:
                return hecho, donde
        return None


# las frases de un párrafo, para buscar por trozos
FRASE = re.compile(r'(?<=[.!?»])\s+(?=[«¿¡"“A-ZÁÉÍÓÚÑ])')


def a_parrafos(textos):
    return [ln for t in textos for ln in ([], [[0, t]])]


def recorta(ws, pars, ini, fin, incipit=''):
    """Los párrafos de la palabra `ini` a la `fin` (sin incluirla), si el
    tramo empieza y acaba en frase; si no, None.

    El versículo con que abre el tomo puede empezar en la fuente con un nexo
    que, al empezar la lectura, se calla («En cambio, el que se entrega de
    lleno…», Si 39, 1, que el tomo empieza «El que se entrega…»): vale si son
    tres palabras a lo sumo, y la lectura empieza donde el tomo, con lo que
    el tomo pone delante (`incipit`). Y el último puede acabar en punto y
    coma, porque la frase sigue en el versículo siguiente: ahí se cierra con
    punto."""
    _, p0, c0, _ = ws[ini]
    _, p1, _, c1 = ws[fin - 1]
    antes = pars[p0][:c0].rstrip()
    if antes and not re.search(r'[.:;!?»”"]$', antes):
        corte = max((m.end() for m in re.finditer(r'[.:;!?»”"]\s', antes)),
                    default=0)
        if len(PALABRA.findall(antes[corte:])) > 3:
            return None
    tras = re.match(r'[.!?…]+[»”"]?|[;:](?=\s)', pars[p1][c1:])
    if not tras and pars[p1][c1:].strip():
        return None
    cierre = tras.group(0) if tras else ''
    c1 += len(cierre)
    salida = []
    for n in range(p0, p1 + 1):
        t = pars[n][c0 if n == p0 else 0:c1 if n == p1 else None].strip()
        if t:
            salida.append(t)
    if not salida:
        return None
    primera = salida[0]
    if incipit and not incipit.endswith((':', '.')):
        # «Pero» + «Tú enseña…»: la mayúscula era la de empezar frase, y la
        # palabra se escribe con minúscula en otra parte de la lectura
        m = PALABRA.match(primera)
        if m and re.search(r'\b' + re.escape(m.group(0).lower()) + r'\b',
                           ' '.join(pars)):
            primera = primera[0].lower() + primera[1:]
    else:
        primera = primera[0].upper() + primera[1:]
    salida[0] = (incipit + ' ' + primera) if incipit else primera
    if cierre in (';', ':'):
        salida[-1] = salida[-1][:-1] + '.'
    return salida


def quita_aleluya(t):
    """«… sobre roca firme. Aleluya.» -> «… sobre roca firme.»"""
    s = re.sub(r'[\s,;]*\b[Aa]leluya\b[.,;!]*', '', t)
    if t.rstrip().endswith('.') and not s.rstrip().endswith(('.', '!', '?', '»')):
        s = s.rstrip() + '.'
    return s if s.strip() else t


# --- el tiempo pascual ----------------------------------------------------
# «T. P. Aleluya»: en Pascua las antífonas, los versículos y los
# responsorios del santo y del común acaban en aleluya, y el responsorio
# breve toma su forma pascual. El libro lo marca así, pieza por pieza, y la
# fuente lo aplica: en los santos que caen en Pascua escribe «… contigo.
# Aleluya.» y «R. Aleluya, aleluya.». Lo que la fuente midió en Pascua manda
# (fase 3, `pascua`); donde no lo midió —un común que no salió en Pascua,
# un santo de junio que en el volcado nunca cayó en ella— se aplica la regla
# con la letra de la fuente. Y al revés: lo que sólo se atestiguó en Pascua
# (`solo_pascua`) pierde el aleluya el año que el santo cae fuera.

TP = re.compile(r'\s*\(\s*T\.\s*P\.\s*Aleluya\.?\s*\)\.?', re.I)
ALELUYA = re.compile(r'\baleluya\b', re.I)
INTERMEDIAS_ = ('tercia', 'sexta', 'nona')


def con_aleluya(t, doble=False):
    """«… roca firme.» -> «… roca firme. Aleluya.»"""
    if ALELUYA.search(t):
        return t
    s = t.rstrip()
    if not s:
        return t
    if not s.endswith(('.', '!', '?', '.»', '!»', '?»')):
        s += '.'
    return s + (' Aleluya, aleluya.' if doble else ' Aleluya.')


def marcada(ln, marcas):
    """La línea abre con una rúbrica roja de éstas («Ant», «V.», «R.»)."""
    return bool(ln) and bool(ln[0][0]) and ln[0][1].strip().startswith(marcas)


def cambia_texto(ln, f):
    """La línea con su último trozo negro pasado por `f`."""
    i = max((j for j, (rojo, t) in enumerate(ln) if not rojo and t.strip()),
            default=None)
    if i is None:
        return ln
    return [[r, f(t)] if j == i else [r, t] for j, (r, t) in enumerate(ln)]


def negro_de(ln):
    return ''.join(t for rojo, t in ln if not rojo).strip()


def marcas_de(cl, hora):
    """Qué líneas de la pieza llevan el aleluya de Pascua."""
    if cl in ('responsorio', 'responsorio2'):
        return ('R.',)
    if cl in ('invitatorio', 'preambulo', 'cantico_evangelico', 'salmodia'):
        return ('Ant',)
    if cl == 'lectura_breve' and hora in INTERMEDIAS_:
        return ('V.', 'R.')
    return None


def vr_del_breve(lineas):
    """Las seis líneas V./R. de un responsorio breve, o None."""
    vr = [i for i, ln in enumerate(lineas) if marcada(ln, ('V.', 'R.'))]
    if len(vr) != 6 or [lineas[i][0][1].strip()[:2] for i in vr] \
            != ['V.', 'R.'] * 3:
        return None
    return vr


def forma_pascual(cl, hora, lineas):
    """La pieza como se dice en Pascua, con la regla del libro."""
    lineas = [[[r, TP.sub(' Aleluya.', t)] for r, t in ln] for ln in lineas]
    if cl == 'responsorio_breve':
        vr = vr_del_breve(lineas)
        if not vr or ALELUYA.search(negro_de(lineas[vr[0]])):
            return lineas
        x = negro_de(lineas[vr[0]])
        nuevo = [list(ln) for ln in lineas]
        for n, t in ((0, con_aleluya(x, True)), (1, con_aleluya(x, True)),
                     (3, 'Aleluya, aleluya.'), (5, con_aleluya(x, True))):
            nuevo[vr[n]] = [[1, 'VR'[n % 2] + '. '], [0, t]]
        return nuevo
    marcas = marcas_de(cl, hora)
    if not marcas:
        return lineas
    # en la salmodia del Oficio, el versículo que la cierra (después de la
    # última antífona) también; los «R.» de dentro de un cántico, no
    desde = 0
    if cl == 'salmodia':
        ants = [i for i, ln in enumerate(lineas) if marcada(ln, ('Ant',))]
        desde = ants[-1] if ants else len(lineas)
    return [cambia_texto(ln, con_aleluya)
            if marcada(ln, marcas) or (cl == 'salmodia' and i > desde
                                       and marcada(ln, ('V.', 'R.')))
            else ln for i, ln in enumerate(lineas)]


def forma_comun(cl, hora, lineas):
    """La pieza fuera de Pascua: sin la marca «T. P.» y, si sólo se conoce
    su forma pascual, sin el aleluya."""
    return [[[r, TP.sub('', t)] for r, t in ln] for ln in lineas]


def sin_pascua(cl, hora, lineas):
    """De la forma pascual, la de todo el año. El responsorio breve vuelve a
    la suya repitiendo entera la respuesta, porque la mitad que el libro
    repite no la dice la forma pascual."""
    lineas = forma_comun(cl, hora, lineas)
    if cl == 'responsorio_breve':
        vr = vr_del_breve(lineas)
        if not vr or not ALELUYA.search(negro_de(lineas[vr[0]])):
            return lineas
        x = quita_aleluya(negro_de(lineas[vr[0]]))
        nuevo = [list(ln) for ln in lineas]
        for n in (0, 1, 3, 5):
            nuevo[vr[n]] = [[1, 'VR'[n % 2] + '. '], [0, x]]
        return nuevo
    marcas = marcas_de(cl, hora)
    if not marcas:
        return lineas
    desde = 0
    if cl == 'salmodia':
        ants = [i for i, ln in enumerate(lineas) if marcada(ln, ('Ant',))]
        desde = ants[-1] if ants else len(lineas)
    return [cambia_texto(ln, quita_aleluya)
            if marcada(ln, marcas) or (cl == 'salmodia' and i > desde
                                       and marcada(ln, ('V.', 'R.')))
            else ln for i, ln in enumerate(lineas)]


def formas_del_tiempo(libro, podado, en_pascua, fuera_de_pascua):
    """El libro de todo el año (se corrige en `podado`) y lo que cambia en
    Pascua (se devuelve aparte, sólo lo que cambia).

    `en_pascua(k)` y `fuera_de_pascua(k)` dicen si la casilla se reza alguna
    vez en ese tiempo: no se deriva lo que nunca se va a rezar."""
    pascua, cuenta = {}, Counter()
    for k, c in podado.items():
        hora, cl = k.split('/')[-2:]
        v = libro.get(k) or {}
        original = c['l']
        # Un santo que cae unos años en Pascua y otros no, y cuya pieza la
        # fuente da siempre con aleluya (la Visitación, san Justino, san
        # Carlos Lwanga…, y san Estanislao el año que cayó en Cuaresma): ese
        # aleluya es el de «T. P.», y fuera de Pascua sobra. El Corpus o el
        # Sagrado Corazón lo llevan de suyo, pero no caen nunca en Pascua.
        ambos = en_pascua(k) and fuera_de_pascua(k)
        if ambos and 'pascua' not in v and sin_pascua(cl, hora, original) \
                != forma_comun(cl, hora, original):
            v = dict(v, solo_pascua=True)
            cuenta['con aleluya todo el año, que es el de Pascua'] += 1
        if v.get('solo_pascua'):
            if fuera_de_pascua(k):
                c['l'] = sin_pascua(cl, hora, original)
                cuenta['sólo pascual: forma de todo el año sin el aleluya'] += 1
            else:
                c['l'] = forma_comun(cl, hora, original)
            p = forma_pascual(cl, hora, original)
            if en_pascua(k) and p != c['l']:
                pascua[k] = {'r': c['r'], 'l': p}
            continue
        c['l'] = forma_comun(cl, hora, original)
        if 'pascua' in v:
            pascua[k] = {'r': v['pascua']['rotulo'] or c['r'],
                         'l': forma_pascual(cl, hora, v['pascua']['lineas'])}
            cuenta['forma pascual medida en la fuente'] += 1
        elif en_pascua(k):
            p = forma_pascual(cl, hora, original)
            if p != c['l']:
                pascua[k] = {'r': c['r'], 'l': p}
                cuenta['forma pascual por la regla del libro'] += 1
    # lo que viene del PDF sigue viniendo del PDF en su forma de Pascua, por
    # cualquier camino que se haya derivado: la app lo dice («ed. española»)
    for k, p in pascua.items():
        if podado[k].get('f'):
            p['f'] = podado[k]['f']
    return pascua, cuenta


# Las preces de Vísperas del Común de mártires son cada una una sola frase
# —«Te damos gracias, Señor, … porque nos amaste hasta el extremo»—, y el
# libro mexicano las imprime de corrido: ni las parte en petición y respuesta
# ni sangra la segunda mitad. La fuente las da en dos renglones, como todas,
# y así las pintaba la app. Las de Laudes («Por la intercesión de los santos
# mártires…») sí van partidas, como las demás.
COMUNES_DE_MARTIRES = ('un martir', 'varios martires')


def invitacion_de(lineas):
    """El primer renglón de unas preces: la invitación, que las nombra."""
    return next((negro_de(ln) for ln in lineas if negro_de(ln)), '')


def de_corrido(lineas):
    """Cada petición de dos renglones (un bloque entre renglones en blanco,
    de texto negro) hecha uno solo."""
    salida, i = [], 0
    while i < len(lineas):
        ln = lineas[i]
        sig = lineas[i + 1] if i + 1 < len(lineas) else None
        if (ln and sig and (i == 0 or not lineas[i - 1])
                and (i + 2 >= len(lineas) or not lineas[i + 2])
                and not any(r for r, _ in ln + sig)):
            salida.append([[0, negro_de(ln) + ' ' + negro_de(sig)]])
            i += 2
            continue
        salida.append(ln)
        i += 1
    return salida


def unifica_santos(santoral):
    """(mm-dd, nombre) -> nombre con el que se queda, para los nombres de un
    mismo día que sólo difieren en artículos y palabras vacías."""
    por_dia = defaultdict(Counter)
    for k in santoral:
        md, s = k.split('/', 2)[:2]
        por_dia[md][s] += 1
    alias = {}
    for md, nombres in por_dia.items():
        grupos = defaultdict(list)
        for s in nombres:
            grupos[frozenset(fichas(s))].append(s)
        for g in grupos.values():
            if len(g) > 1:
                queda = max(g, key=lambda s: (nombres[s], s))
                for s in g:
                    if s != queda:
                        alias[(md, s)] = queda
    return alias


def parecido_laxo(a, b):
    """Como `parecido`, pero una palabra casa con otra si una empieza o
    acaba con la otra: «Primeros mártires de la Iglesia de Roma» y «Santos
    protomártires de la santa Iglesia romana» son la misma celebración."""
    x, y = fichas(a), fichas(b)
    if not x or not y:
        return 0
    casan = sum(1 for w in x if any(
        w == v or (min(len(w), len(v)) >= 4
                   and (w.startswith(v) or v.startswith(w)
                        or w.endswith(v) or v.endswith(w))) for v in y))
    return casan / max(len(x), len(y))


def es_antifona(ln):
    return bool(ln) and ln[0][0] == 1 and ln[0][1].strip().startswith('Ant')


def incipit(lineas, n=6):
    """Las primeras palabras de un texto, para reconocer el mismo himno
    aunque un año traiga una errata en la tercera estrofa."""
    for ln in lineas:
        t = clave(''.join(s for c, s in ln if not c))
        if t:
            return ' '.join(t.split()[:n])
    return ''


def opciones_distintas(pares):
    """[(lineas, testigos)] -> [lineas], sin repetir himno y por orden de
    testigos."""
    mejor = {}
    for ls, n in pares:
        k = incipit(ls)
        if k and (k not in mejor or n > mejor[k][1]):
            mejor[k] = (ls, n)
    return [ls for ls, _ in sorted(mejor.values(), key=lambda x: -x[1])]


def poda(libro):
    """El libro sin el aparato crítico: sólo el texto que se reza."""
    return {k: {'r': v['rotulo'], 'l': v['lineas']} for k, v in libro.items()}


def del_otro_anio(bienal, tiempo):
    """El ciclo de dos años de la lectura bíblica del Oficio: de cada hueco,
    sólo el año cuyo texto no es el que ya guarda `tiempo` (el otro se toma
    de allí), para no llevar dos veces al teléfono la misma lectura."""
    salida = {}
    for k, por_anio in bienal.items():
        canonico = (tiempo.get(k) or {}).get('lineas')
        otros = {a: {'r': v['rotulo'] or tiempo.get(k, {}).get('rotulo'),
                     'l': v['lineas']}
                 for a, v in por_anio.items() if v['lineas'] != canonico}
        if otros:
            salida[k] = otros
    return salida


# --- la Hora intermedia ---------------------------------------------------
# «Quien reza una sola de las horas intermedias toma la salmodia del día;
# quien reza más de una, en las otras toma la complementaria» (Ordinario):
# los salmos graduales 119-121 en Tercia, 122-124 en Sexta y 125-127 en
# Nona. La fuente reza las tres, y reparte: la salmodia del día en una de
# ellas —no siempre la misma— y la complementaria en las otras dos.
COMPLEMENTARIOS = {'tercia': (119, 120, 121), 'sexta': (122, 123, 124),
                   'nona': (125, 126, 127)}


def salmos_de(lineas):
    """Los números de los salmos de una salmodia, por sus títulos."""
    nums = []
    for ln in lineas:
        if ln and ln[0][0]:
            m = re.match(r'\s*Salmo\s+(\d+)', ln[0][1])
            if m:
                nums.append(int(m.group(1)))
    return tuple(nums)


def intermedia(salterio):
    """La salmodia del día de cada día del salterio, y la complementaria de
    cada hora, con sus antífonas del tiempo ordinario (en los otros tiempos
    la app le pone la antífona de la hora, que es una sola para toda la
    salmodia).

    La del día se busca en las tres horas, con las variantes de todos los
    años, porque la fuente no siempre la pone en la misma: la que más años
    atestiguan. Casi siempre es el texto que ya guarda una de las tres
    casillas, y entonces basta con decir cuál (`'nona'`); si no, va entera."""
    dia, raros = {}, []
    comp = defaultdict(Counter)
    bases = sorted({k.rsplit('/', 1)[0] for k in salterio
                    if k.rsplit('/', 1)[1] in COMPLEMENTARIOS})
    for base in bases:
        votos, texto = Counter(), {}
        for h, nums in COMPLEMENTARIOS.items():
            v = salterio.get(f'{base}/{h}')
            if not v:
                continue
            for ls, n in [(v['lineas'], v['testigos'])] + [
                    (x['lineas'], x['testigos']) for x in v.get('variantes', [])]:
                if salmos_de(ls) and salmos_de(ls) != nums:
                    k = json.dumps(ls, ensure_ascii=False)
                    votos[k] += n
                    texto[k] = ls
        if not votos:
            raros.append(f'{base}: sin salmodia del día')
            continue
        mejor = votos.most_common(1)[0][0]
        casilla = next((h for h in COMPLEMENTARIOS
                        if f'{base}/{h}' in salterio and json.dumps(
                            salterio[f'{base}/{h}']['lineas'],
                            ensure_ascii=False) == mejor), None)
        dia[base] = casilla or {'r': 'SALMODIA', 'l': texto[mejor]}
        if not casilla:
            raros.append(f'{base}: la del día sólo en otros años (va entera)')
    for k, v in salterio.items():
        t, _, _, hora = k.split('/')
        if (t == 'Ordinario' and hora in COMPLEMENTARIOS
                and salmos_de(v['lineas']) == COMPLEMENTARIOS[hora]):
            comp[hora][json.dumps(v['lineas'], ensure_ascii=False)] += \
                v['testigos']
    complementaria = {h: {'r': 'SALMODIA COMPLEMENTARIA',
                          'l': json.loads(c.most_common(1)[0][0])}
                      for h, c in comp.items()}
    return {'dia': dia, 'comp': complementaria,
            'salmos': {h: list(n) for h, n in COMPLEMENTARIOS.items()}}, raros


# Las antífonas de la Hora intermedia en el tiempo de Navidad, por cómo
# empiezan: el Ordinario da unas «hasta la Epifanía» y otras «desde la
# Epifanía» (tomo I). El salterio las guarda por semana y día, y la Epifanía
# cae cada año en otro —en México, el domingo del 2 al 8 de enero; en la
# fuente, el 6—: el lunes II es unos años de antes y otros de después. Así
# que aquí van las dos, con el texto de la fuente, y la app pone la que toca.
ANT_NAVIDAD = {
    'navidad': {'tercia': 'José y María, la madre de Jesús',
                'sexta': 'María conservaba todas estas cosas',
                'nona': 'Mis ojos han visto a tu Salvador'},
    'epifania': {'tercia': 'El misterio, escondido desde el comienzo',
                 'sexta': 'Cristo, cuando vino, anunció la buena nueva',
                 'nona': 'Te hago luz de las naciones'}}


def antifonas_de_navidad(salterio):
    """Esas seis antífonas, como las escribe la fuente: de cada una, el
    texto que más días atestiguan."""
    votos = defaultdict(Counter)
    for k, v in salterio.items():
        t, _, _, hora = k.split('/')
        if t != 'Navidad' or hora not in COMPLEMENTARIOS:
            continue
        for ls, n in [(v['lineas'], v['testigos'])] + [
                (x['lineas'], x['testigos']) for x in v.get('variantes', [])]:
            for ln in ls:
                if ln and ln[0][0] and re.match(r'\s*Ant', ln[0][1]):
                    a = ''.join(tx for rojo, tx in ln if not rojo).strip()
                    votos[hora][a] += n
                    break
    salida = {}
    for tramo, horas in ANT_NAVIDAD.items():
        salida[tramo] = {}
        for hora, empieza in horas.items():
            suyas = [(n, a) for a, n in votos[hora].items()
                     if a.startswith(empieza)]
            if not suyas:
                raise SystemExit(f'Hora intermedia de Navidad: la fuente no '
                                 f'trae «{empieza}…» ({hora})')
            salida[tramo][hora] = max(suyas)[1]
    return salida


# La fuente publica el oficio del día y, donde el libro dice «nuestro papa
# N.», escribe el nombre del que reinaba ese año. El libro no: pone la inicial
# para que valga siempre, igual que ya hace con «nuestro obispo N.». Se
# devuelve a su forma, que además no caduca.
PAPA = re.compile(r'\b([Pp]apa)\s+Francisco\b\.?')


def sin_nombre_del_papa(x):
    """El libro ya armado, con «papa Francisco» vuelto «papa N.».

    Recorre lo que sea —las tablas, los himnos que se pueden escoger, las
    antífonas finales— y reescribe toda casilla que tenga texto, para que no
    se escape ninguna por estar guardada de otra forma."""
    if isinstance(x, dict):
        if isinstance(x.get('l'), list):
            x['l'] = [[[rojo, PAPA.sub(r'\1 N.', t)] for rojo, t in ln]
                      for ln in x['l']]
            return x
        for v in x.values():
            sin_nombre_del_papa(v)
    elif isinstance(x, list):
        for v in x:
            sin_nombre_del_papa(v)
    return x


# El invitatorio trae unas indicaciones —«Si ésta es la primera oración del
# día:»— que son rúbrica de cabo a rabo, pero que la fuente escribe en negro,
# como si fueran texto que se reza. Son cinco, se repiten cientos de veces y
# no hay otra cosa que se les parezca (medido sobre el libro entero), así que
# se les devuelve su color.
RUBRICAS_NEGRAS = {
    'Se añade el Salmo del Invitatorio con la siguiente antífona:',
    'Si ésta es la primera oración del día:',
    'Si antes se ha rezado ya alguna otra Hora:',
    'Si el Oficio de Lectura es la primera oración del día:',
    'Si antes del Oficio de lectura se ha rezado ya alguna otra Hora:',
}


def rubricas_del_invitatorio(libro):
    """Pinta de rúbrica las indicaciones del invitatorio que vienen en negro."""
    n = 0
    for tabla in ('ordinario', 'tiempo', 'santoral', 'comunes', 'salterio',
                  'santoral_pascua', 'comunes_pascua'):
        for k, v in libro[tabla].items():
            if k.rsplit('/', 1)[-1] not in ('invitatorio', 'preambulo'):
                continue
            for ln in v['l']:
                if not ln or any(rojo for rojo, _ in ln):
                    continue
                if ''.join(t for _, t in ln).strip() in RUBRICAS_NEGRAS:
                    for tr in ln:
                        tr[0] = 1
                    n += 1
    return n


def lectura_biblica_del_santo(santoral, tiempo, tiempo_anio, dias):
    """Cuáles de las lecturas bíblicas del Oficio que el santoral da como
    propias lo son de verdad.

    La fase 2 llama propio a todo lo que un día que celebra dice distinto
    del hueco ferial, y la lectura corrida del Oficio dice distinto por una
    razón que no es el santo: el ciclo de dos años. La del año II sale
    «propia» cuando el canónico del hueco es la del año I.

    No se adivina, se mide. Una lectura que en alguna de las fechas en que
    se celebra al santo dice lo mismo que la del tiempo —la de cualquiera
    de los dos años— es la del tiempo, y sobra. La que no coincide nunca es
    suya: unas pocas memorias la tienen, las que el libro trae con lectura
    propia (san Policarpo, san Ireneo, san Atanasio, santa Catalina de
    Siena…), y ahí manda ella.

    Devuelve las claves que hay que quitar del santoral, que son las otras.
    """
    def texto(v):
        return clave(' '.join(s for ln in v['lineas'] for _, s in ln))

    ferial, vistas = defaultdict(set), set()
    for fecha, d in dias.items():
        for santo, md, _, grado, _ in d.get('c') or ():
            if not grado.startswith('MEMORIA'):
                continue
            for cl in ('lectura1', 'responsorio'):
                k = f'{md}/{santo}/oficio/{cl}'
                if k not in santoral:
                    continue
                vistas.add(k)
                for base in (d.get('kf'), d['k']):
                    if not base:
                        continue
                    hueco = f'{base}/oficio/{cl}'
                    if hueco in tiempo:
                        ferial[k].add(texto(tiempo[hueco]))
                    for v in (tiempo_anio.get(hueco) or {}).values():
                        ferial[k].add(clave(' '.join(s for ln in v['l']
                                                     for _, s in ln)))
    return {k for k in vistas if texto(santoral[k]) in ferial[k]}


def grupo_de_tiempo(t, sem):
    """El grupo de himnos de un día: su tiempo, y en el ordinario la mitad
    que le toca —hasta la semana XVII o desde la XVIII, que es el corte de
    los tomos III y IV—. Las dos solemnidades del Señor sin semana numerada
    (la Trinidad y el Corpus) caen en la primera."""
    if t != 'Ordinario':
        return t
    return f'Ordinario/{2 if sem.isdigit() and int(sem) > 17 else 1}'


def himnos_intermedia(tiempo):
    """Los himnos de Tercia, Sexta y Nona que corresponden a cada tiempo.

    El libro da para cada hora unos pocos que se turnan, y la medida dice
    cuáles: en Adviento, Navidad, Cuaresma y Pascua, los mismos todo el
    tiempo; en el ordinario, unos hasta la semana XVII y otros desde la
    XVIII (son los tomos III y IV). Algunos días sin semana —el Triduo,
    Pentecostés— tienen el suyo, y entonces sólo se ofrece ése."""
    cuenta = defaultdict(Counter)          # grupo/hora -> incipit -> testigos
    texto = {}
    for k, v in tiempo.items():
        t, sem, *_, hora, cl = k.split('/')
        if cl != 'himno' or hora not in COMPLEMENTARIOS or sem == '@':
            continue
        for ls, n in [(v['lineas'], v['testigos'])] + [
                (x['lineas'], x['testigos']) for x in v.get('variantes', [])]:
            i = incipit(ls)
            if i:
                cuenta[f'{grupo_de_tiempo(t, sem)}/{hora}'][i] += n
                texto.setdefault(i, ls)
    pools = {}
    for g, c in cuenta.items():
        total = sum(c.values())
        # lo que sale un par de veces en la semana de la frontera no es del
        # grupo: un 5 % de los testigos lo separa sin dudas (medido)
        pools[g] = [{'r': 'HIMNO', 'l': texto[i]} for i, n in c.most_common()
                    if n >= 0.05 * total]
    generales = {g: {incipit(x['l']) for x in xs} for g, xs in pools.items()}
    for k, v in tiempo.items():
        t, sem, *resto = k.split('/')
        hora, cl = resto[-2:]
        if cl != 'himno' or hora not in COMPLEMENTARIOS or sem != '@':
            continue
        if incipit(v['lineas']) in generales.get(f'{t}/{hora}', ()):
            continue
        propios = opciones_distintas([(v['lineas'], v['testigos'])] + [
            (x['lineas'], x['testigos']) for x in v.get('variantes', [])])
        pools[k.rsplit('/', 1)[0]] = [{'r': 'HIMNO', 'l': ls}
                                      for ls in propios]
    return pools


def himnos_de_completas(tiempo):
    """Los himnos de Completas que corresponden a cada tiempo.

    Completas tiene unos pocos que se turnan, y la medida dice cuáles: dos
    por tiempo, y en el ordinario dos hasta la semana XVII y otros dos
    desde la XVIII (son los tomos III y IV, igual que en la Hora
    intermedia). Agrupando sólo por tiempo salían los cuatro del ordinario
    en cualquier semana, y dos de ellos no tocan nunca."""
    cuenta = defaultdict(Counter)          # grupo -> incipit -> testigos
    texto = {}
    for k, v in tiempo.items():
        p = k.split('/')
        if p[-2:] != ['completas', 'himno']:
            continue
        for ls, n in [(v['lineas'], v['testigos'])] + [
                (x['lineas'], x['testigos']) for x in v.get('variantes', [])]:
            i = incipit(ls)
            if i:
                cuenta[grupo_de_tiempo(p[0], p[1])][i] += n
                texto.setdefault(i, ls)
    pools = {}
    for g, c in cuenta.items():
        total = sum(c.values())
        # lo que asoma un par de veces es de la semana de la frontera, o del
        # santo que ese día ganó: un 5 % de los testigos lo separa (medido)
        pools[g] = [{'r': 'HIMNO', 'l': texto[i]} for i, n in c.most_common()
                    if n >= 0.05 * total]
    return pools


def semana_de_adviento(d):
    """La semana de Adviento de una fecha: la I empieza el domingo que cae
    del 27 de noviembre al 3 de diciembre."""
    ini = dt.date(d.year, 11, 27)
    ini += dt.timedelta(days=(6 - ini.weekday()) % 7)
    return (d - ini).days // 7 + 1


def salterio_de_la_octava(d):
    """La semana del salterio de un día de la octava de Navidad, del 26 al
    31 de diciembre.

    «Los salmos se toman de la feria correspondiente», dice el libro en la
    Hora intermedia de esos días —las fiestas incluidas—, y no dice de qué
    semana. La semana I empieza el domingo de la octava (el tomo I pone
    «Semana I del Salterio» en la Sagrada Familia); si la Navidad es domingo
    empieza ese mismo día, que entonces la Sagrada Familia va al 30 y dice
    los salmos «del viernes de la I semana». Antes de ese domingo sigue la
    IV, la de Adviento. Medido en la fuente, de 2019 a 2025: del domingo en
    adelante, la I siempre; antes, la IV en ocho días de once."""
    domingo = d - dt.timedelta(days=(d.weekday() + 1) % 7)
    return 1 if domingo >= dt.date(d.year, 12, 25) else 4


def refresca_version():
    """Vuelve a firmar `app/datos/`, con la fórmula de `15_app_data.py`."""
    ruta = os.path.join(APP, 'version.js')
    prefijo = 'clementina+nova'
    if os.path.exists(ruta):
        m = re.search(r'"(.+)-\d+"', open(ruta, encoding='utf-8').read())
        if m:
            prefijo = m.group(1)
    # los datos y el código de la app: un cambio en app.js también tiene que
    # llegar al teléfono
    raiz_app = os.path.dirname(APP)
    crc = zlib.crc32(b''.join(
        open(os.path.join(APP, f), 'rb').read()
        for f in sorted(os.listdir(APP)) if f != 'version.js') + b''.join(
        open(os.path.join(raiz_app, f), 'rb').read()
        for f in ('index.html', 'app.js', 'piper.js', 'estilos.css',
                  'devo-vistas.js', 'devo-vistas.css', 'recorrido.js',
                  'recorrido.css', 'parvo.js', 'parvo.css', 'novena.js',
                  'novena.css', 'catena.js', 'catena.css', 'kyriale.js',
                  'kyriale.css', 'exsurge/exsurge.min.js', 'erratas.js',
                  'erratas.css', 'editor-texto.js', 'editor-texto.css',
                  'manifest.webmanifest')
        if os.path.exists(os.path.join(raiz_app, f)))) & 0xffffffff
    with open(ruta, 'w', encoding='utf-8') as f:
        f.write('// lo escribe src/15_app_data.py (y lo refresca\n'
                '// Breviarium/src/4_app.py); cambia con los datos, y al\n'
                '// cambiar obliga al service worker a rehacer su cache\n'
                f'self.VERSION_DATOS = "{prefijo}-{crc}";\n')
    return f'{prefijo}-{crc}'


def main():
    os.makedirs(APP, exist_ok=True)

    ordinario = carga('ordinario.json')
    salterio = carga('salterio.json')
    tiempo = carga('tiempo.json')
    santoral = carga('santoral.json')
    comunes = carga('comunes.json')
    fuente = carga('dias_fuente.json')
    resenas = carga('resenas.json', opcional=True) or {}
    pdf = carga('pdf_santoral.json', opcional=True) or []
    pdf_comunes = carga('pdf_comunes.json', opcional=True) or {}
    bienal = carga('bienal.json', opcional=True) or {}

    # Un mismo santo puede salir en la fuente con dos nombres que sólo
    # difieren en el artículo: «LA EXALTACIÓN DE LA SANTA CRUZ» unos años y
    # «EXALTACIÓN DE LA SANTA CRUZ» otros. Si no se juntan, cada nombre se
    # queda con la mitad de los textos. Se juntan bajo el que tiene más.
    alias = unifica_santos(santoral)
    nombre_unico = {s: c for (_, s), c in alias.items()}
    juntos = {}
    for k, v in santoral.items():                 # primero el nombre que queda
        md, s, resto = k.split('/', 2)
        if (md, s) not in alias:
            juntos[k] = v
    for k, v in santoral.items():                 # luego lo que aporta el otro
        md, s, resto = k.split('/', 2)
        if (md, s) in alias:
            juntos.setdefault(f'{md}/{alias[(md, s)]}/{resto}', v)
    santoral = juntos
    resenas = {f'{k.split("/", 1)[0]}/'
               f'{nombre_unico.get(k.split("/", 1)[1], k.split("/", 1)[1])}': v
               for k, v in resenas.items()}

    lecc = carga('calendario.json', os.path.join(RAIZ, 'data'))
    civil = carga('calendario_completo.json', os.path.join(RAIZ, 'data'))

    # --- slug del leccionario -> (tiempo, semana) -------------------------
    coord_slug = {}
    for sec in lecc['secciones']:
        ti = TIEMPO_SECCION.get(sec['titulo'])
        for g in sec['grupos']:
            sem = semana_de(g.get('titulo'))
            for d in g['dias']:
                coord_slug[d['slug']] = (ti, sem, d.get('titulo'))

    # --- se aprende qué día litúrgico es cada casilla del leccionario -----
    # Los títulos del leccionario y los de la fuente no coinciden —«17 de
    # diciembre» aquí, «SÁBADO DE LA SEMANA III» allá—, y traducirlos a mano
    # sería una tabla larga y frágil. No hace falta: en los años en que los
    # dos calendarios se solapan, la misma fecha lleva los dos nombres, y de
    # ahí sale la correspondencia sola.
    #
    # Se aprende de la casilla **del tiempo** de cada fecha, no de la que
    # gana: cuando gana un santo, su casilla es de fecha fija y no dice nada
    # del tiempo, mientras que la del tiempo sigue ahí debajo y es la que
    # vale para los demás años.
    aprendido = defaultdict(Counter)
    # y de los días sin semana numerada, su semana del salterio, que la
    # cabecera de la fuente sí dice: el miércoles de Ceniza y los tres días
    # que lo siguen van con la IV, y de lunes a jueves santo con la II. Sin
    # ella, en los años que la fuente aún no ha publicado la salmodia salía
    # vacía en las siete horas, que no tenían de dónde tomarla.
    salterio_aprendido = defaultdict(Counter)
    for fecha, cab in fuente.items():
        ent = civil['fechas'].get(fecha, {}).get('c')
        if not ent or not cab.get('tiempo'):
            continue
        # San Esteban, san Juan y los Santos Inocentes no tienen debajo
        # ninguna casilla del tiempo: dentro de la octava de Navidad, la
        # fiesta *es* el día. En ese caso se aprende de la suya.
        temporal = next((e for e in ent if (e[2] or {}).get('k') == 't'),
                        ent[0])
        if cab.get('semana') is not None:
            coord = (cab['tiempo'], cab['semana'], None)
        else:
            coord = (cab['tiempo'], None, clave(cab.get('titulo') or ''))
            # Un día del tiempo ordinario sin semana es una solemnidad que la
            # fuente celebra ese domingo, y sólo enseña algo si el calendario
            # de México la celebra también. La fuente es argentina y pone el
            # Corpus en domingo; en México es el jueves, y el domingo IX y el
            # X, que tantos años coincidieron con él allá, aprendían a buscar
            # sus textos en «domingo de Corpus Christi».
            if cab['tiempo'] == 'Ordinario' and not any(
                    parecido((e[2] or {}).get('t') or '', cab.get('titulo') or '')
                    >= 0.5 for e in ent):
                continue
        aprendido[temporal[0]][coord] += 1
        if cab.get('semana') is None and cab.get('salterio'):
            salterio_aprendido[temporal[0]][cab['salterio']] += 1
    aprendido = {s: c.most_common(1)[0][0] for s, c in aprendido.items()}
    salterio_aprendido = {s: max(c.items(), key=lambda par: (par[1], -par[0]))[0]
                          for s, c in salterio_aprendido.items()}

    # --- qué celebración del calendario es cada santo del libro -----------
    # Qué se celebra cada día, y con qué grado, no lo decide este módulo: lo
    # decide el calendario del proyecto, que ya resolvió la concurrencia con
    # la Tabla de los días litúrgicos (src/18_santoral.py) y es el mismo que
    # sigue la misa. Pegar el santo por fecha fija, como se hacía antes, lo
    # sacaba en domingo (san Francisco el 4 de octubre de 2026) y ponía las
    # fiestas móviles en la fecha en que cayeron el año del volcado.
    #
    # Lo que hace falta aquí es saber en qué casillas del santoral están los
    # textos de cada celebración del calendario. Tampoco eso se tabula a
    # mano: se aprende de las fechas en que la fuente y el calendario se
    # solapan, por el nombre.
    casillas = defaultdict(Counter)         # santo -> {mm-dd: nº de casillas}
    for k in santoral:
        md, santo = k.split('/', 2)[:2]
        casillas[santo][md] += 1

    # Las fiestas móviles quedan en el santoral una vez por cada fecha en que
    # cayeron, y cada fecha es un año solo. La app tomaba la más completa, y
    # la más completa del Corpus era la de 2019, el 23 de junio, cuya tarde
    # ya eran las primeras vísperas de san Juan Bautista: el Corpus de 2027
    # salía con las vísperas del Bautista. Si una celebración está en tres
    # fechas o más, cada pieza es la que dan más fechas, y todas las fechas
    # quedan con esa misma pieza.
    #
    # Menos la primera lectura del Oficio de Cristo Rey, que es la única de
    # una celebración que el libro da por años: «Ciclo anual y bienal: Año I:
    # Apocalipsis 1, 4-6…; Año II: Daniel 7, 1-27» (tomo IV; medido en los
    # cuatro tomos, ninguna otra solemnidad ni fiesta parte así la lectura).
    # La fuente, que en el tiempo sigue el ciclo de dos años, aquí dio la de
    # Daniel sólo en 2020, y en 2022 y 2024 repitió la del Apocalipsis: la
    # mayoría de las fechas se la comía, y salía la del año I todos los años.
    # Se aparta antes, con su responsorio, en `santoral_anio`; el texto es
    # el de la fuente, y el tomo sólo dice de qué año es.
    POR_ANIOS = {'nuestro senor jesucristo rey universal': ('II', 'Daniel 7,')}
    santoral_anio, por_anios_qa = {}, []

    def cabeza(ls):
        return next((t for ln in ls for t in [''.join(s for _, s in ln)]
                     if t.strip()), '')

    for santo, (anio, cita) in POR_ANIOS.items():
        mds = sorted(casillas.get(santo, ()))

        def piezas(cl):
            for md in mds:
                v = santoral.get(f'{md}/{santo}/oficio/{cl}')
                if v:
                    yield md, v['rotulo'], v['lineas'], v.get('testigos', 0)
                    for x in v.get('variantes', []):
                        yield md, None, x['lineas'], x.get('testigos', 0)
        suyas = [p for p in piezas('lectura1') if cita in cabeza(p[2])]
        lec = max(suyas, key=lambda p: (p[3], p[0])) if suyas else None
        # el responsorio del otro año es el que más fechas dan; el suyo, el
        # de la misma fecha que dice otra cosa
        resp = Counter(json.dumps(p[2], ensure_ascii=False)
                       for p in piezas('responsorio') if p[1] is not None)
        comun = resp.most_common(1)[0][0] if resp else None
        sus_resp = [p for p in piezas('responsorio') if lec and p[0] == lec[0]
                    and json.dumps(p[2], ensure_ascii=False) != comun]
        if not sus_resp:
            por_anios_qa.append(f'{santo}: la fuente no trae la lectura del '
                                f'año {anio} ({cita}) con su responsorio')
            continue
        res = max(sus_resp, key=lambda p: (p[1] is not None, p[3]))
        for m in mds:
            santoral_anio[f'{m}/{santo}/oficio/lectura1'] = {
                anio: {'r': lec[1] or 'PRIMERA LECTURA', 'l': lec[2]}}
            santoral_anio[f'{m}/{santo}/oficio/responsorio'] = {
                anio: {'r': res[1] or 'RESPONSORIO', 'l': res[2]}}
        por_anios_qa.append(f'{santo}: año {anio}, «{cabeza(lec[2]).strip()}» '
                            f'(fuente, {lec[0]}), y {res[1] or "su responsorio"}')
    for linea in por_anios_qa:
        print(f'lectura del Oficio por años — {linea}', flush=True)

    reunidas = 0
    for santo, mds in casillas.items():
        if len(mds) < 3:
            continue
        por_pieza = defaultdict(list)
        for md in mds:
            pre = f'{md}/{santo}/'
            for k, v in santoral.items():
                if k.startswith(pre):
                    por_pieza[k[len(pre):]].append((md, v))
        for resto, vs in por_pieza.items():
            cuenta = Counter(json.dumps(v['lineas'], ensure_ascii=False)
                             for _, v in vs)
            gana = max(vs, key=lambda mv: (
                cuenta[json.dumps(mv[1]['lineas'], ensure_ascii=False)],
                mv[1].get('testigos', 0), mds[mv[0]], mv[0]))[1]
            for md in mds:
                k = f'{md}/{santo}/{resto}'
                if santoral.get(k) is not gana:
                    if k in santoral and santoral[k]['lineas'] != gana['lineas']:
                        reunidas += 1
                    santoral[k] = gana
        casillas[santo] = Counter({md: len(por_pieza) for md in mds})
    print(f'{reunidas} piezas de fiestas móviles tomadas de la mayoría de '
          f'sus fechas', flush=True)

    votos = defaultdict(Counter)
    for fecha, cab in fuente.items():
        cel = cab.get('celebracion')
        ent = civil['fechas'].get(fecha, {}).get('c') or []
        nombre = nombre_unico.get(clave(cel or ''), clave(cel or ''))
        if not cel or nombre not in casillas or not ent:
            continue
        p, e = max(((parecido(e[2]['t'], cel), e) for e in ent),
                   key=lambda x: x[0])
        if p >= 0.5:
            votos[e[0]][nombre] += 1
    santo_de_slug = {slug: c.most_common(1)[0][0] for slug, c in votos.items()}
    n_aprendidos = len(santo_de_slug)

    # Lo que no coincidió nunca se busca por el nombre: los santos, entre
    # los de su misma fecha; las celebraciones del Señor, entre todas, porque
    # la fuente y el calendario pueden no ponerlas el mismo día (la
    # Epifanía, el 6 de enero allá y en domingo aquí).
    titulos = {}
    for ent in civil['fechas'].values():
        for slug, _, m in ent.get('c') or []:
            titulos.setdefault(slug, m)
    for slug, m in titulos.items():
        if slug in santo_de_slug:
            continue
        f = re.match(r'st_(\d\d)(\d\d)_', slug)
        if f:
            cands = [s for s, mds in casillas.items()
                     if f'{f[1]}-{f[2]}' in mds]
        elif m.get('k') == 't' and (m.get('r') or 99) <= 5:
            cands = list(casillas)
        else:
            continue
        if cands:
            p, s = max((parecido(m['t'].split(':')[-1], s), s) for s in cands)
            if p >= 0.5:
                santo_de_slug[slug] = s

    # Las que cambiaron de nombre después de que la fuente las publicara: el
    # calendario dice «Santos Marta, María y Lázaro» (así desde 2021) y la
    # fuente, «Santa Marta». Por el nombre no casan.
    RENOMBRADAS = {'santos marta maria y lazaro': 'santa marta'}
    for slug, m in titulos.items():
        s = RENOMBRADAS.get(clave(m['t']))
        if slug not in santo_de_slug and s in casillas:
            santo_de_slug[slug] = s

    def md_de(santo, fecha):
        """En qué fecha del santoral buscar sus textos: la suya si la tiene;
        si no —las fiestas móviles—, la más completa."""
        mds = casillas[santo]
        return fecha[5:] if fecha[5:] in mds else mds.most_common(1)[0][0]

    def grado(m):
        if m.get('g'):
            return m['g'].upper()
        r = m.get('r') or 99                  # las del Señor, por su número
        return 'SOLEMNIDAD' if r <= 4 else 'FIESTA' if r <= 8 else 'MEMORIA'

    def rango(g):
        g = (g or '').upper()
        return 3 if 'SOLEMNIDAD' in g else 2 if 'FIESTA' in g \
            else 1 if 'MEMORIA' in g else 0

    def grado_del_pdf(e):
        """El grado del oficio que el PDF escribe, que no siempre es el de su
        cabecera: san Martín de Porres va sin grado y avisa «En Perú:
        Solemnidad. Cuando se celebra como solemnidad:», y lo que sigue es
        ese oficio."""
        for n in e.get('notas') or []:
            c = re.search(r'se celebra como (solemnidad|fiesta)\b', n, re.I)
            if c:
                return c[1].upper()
        return e.get('grado')

    # --- de qué común toma su oficio cada santo ---------------------------
    # La app arma el día en cascada —lo del santo, si no lo de su común, si
    # no lo del tiempo— y para el segundo escalón necesita saber cuál es el
    # común de cada santo. Lo dice el propio volcado, en la línea que
    # encabeza el día («Del Común de pastores. Salterio III»).
    #
    # Pueden ser dos: «del común de pastores, o del común de doctores». En
    # las memorias las rúbricas dejan elegir, y la app ofrece los dos; por
    # eso se guarda una lista, con el que usó la fuente delante.
    comun_voto = defaultdict(Counter)
    for cab in fuente.values():
        cel, origen = cab.get('celebracion'), cab.get('origen') or ''
        m = re.search(r'com[uú]n\s+(?:de\s+)?(?:l[oa]s?\s+)?(.+)$', origen, re.I)
        if cel and m:
            comun_voto[nombre_unico.get(clave(cel), clave(cel))][
                clave(m.group(1))] += 1
    # los de la fuente y los que sólo trae entero el tomo IV (el de la
    # dedicación, el de un santo papa, el de santos varones a secas…)
    nombres_comunes = sorted({k.split('/', 1)[0] for k in comunes}
                             | (set(DEL_TOMO) | set(pdf_comunes)
                                if pdf_comunes else set()))

    def comunes_de(nombre):
        nombre = re.sub(r'\s+salterio\s+[ivx]+$', '', nombre)
        partes = [nombre] + nombre.split(' y del comun de ')
        lista = []
        for p in partes:
            k = p if p in nombres_comunes else next(iter(
                difflib.get_close_matches(p, nombres_comunes, 1, 0.9)), None)
            if k and k not in lista:
                lista.append(k)
        return lista
    comun_de_santo = {}
    for s, c in comun_voto.items():
        lista = comunes_de(c.most_common(1)[0][0])
        if lista:
            comun_de_santo[s] = lista
    rotulo_comun = {k: rotulo_de_comun(k) for k in nombres_comunes}

    # --- lo que la fuente no trae: el Propio de los santos de los PDF -----
    # La fuente reza la feria en las memorias libres, así que de san Bruno,
    # santa Eduviges y otros sesenta no publicó nunca nada. Los cuatro tomos
    # en PDF sí los traen (fase 3b). Se usan sólo para lo que falta, y todo
    # lo que se toma de ahí lleva la marca `f: 'pdf'` y queda en el informe:
    # es la traducción de la Conferencia Episcopal Española, no la de México.
    extra = {}                                  # piezas nuevas del santoral
    desde_pdf, rellenos, resenas_pdf = [], [], []
    pdf_por_md = defaultdict(list)
    for e in pdf:
        if e.get('titulo'):
            pdf_por_md[e['md']].append(e)

    def entrada_pdf(md, titulo):
        cands = [(parecido_laxo(titulo, e['titulo']), e)
                 for e in pdf_por_md.get(md, [])]
        if not cands:
            return None
        p, e = max(cands, key=lambda x: x[0])
        return e if p >= 0.5 else None

    # El PDF da del cántico evangélico sólo la antífona («Ant. … Benedictus»):
    # el cántico entero se arma con el de cualquier feria, cambiando la
    # antífona del principio y la del final.
    plantillas = {}

    def cantico_con(hora, ant):
        if hora not in plantillas:
            plantillas[hora] = None
            for k in sorted(tiempo):
                if k.startswith('Ordinario/') and \
                        k.endswith(f'/{hora}/cantico_evangelico'):
                    ls = tiempo[k]['lineas']
                    ants = [ln for ln in ls if es_antifona(ln)]
                    if len(ants) >= 2 and all(len(ln) >= 2 for ln in ants):
                        plantillas[hora] = (tiempo[k]['rotulo'], ls)
                        break
        if not plantillas[hora]:
            return None
        rot, ls = plantillas[hora]
        return {'r': rot, 'l': [[[1, 'Ant. '], [0, ant]] if es_antifona(ln)
                                else ln for ln in ls], 'f': 'pdf'}

    # La traducción que manda es la de la fuente: antes de usar un texto del
    # PDF se busca en todo el libro, con sus variantes, y si está se usa el
    # de la fuente aunque difiera en alguna palabra.
    # (con las lecturas de los dos años del ciclo bienal: la del año que no
    # quedó como canónica en `tiempo` sólo está en `bienal.json`, y la de los
    # doctores, Si 39, es la del jueves XXIX del año II)
    del_bienal = {f'{k} ({a})': v for k, por in bienal.items()
                  for a, v in por.items()}
    equiv = Equivalencias([('santoral', santoral), ('comunes', comunes),
                           ('tiempo', tiempo), ('salterio', salterio),
                           ('ordinario', ordinario), ('bienal', del_bienal)])
    lecturas = Lecturas([('santoral', santoral), ('comunes', comunes),
                         ('tiempo', tiempo), ('bienal', del_bienal)])
    hallados = []                     # (celebración, sección, dónde estaba)

    def busca_en_fuente(cl, lineas):
        """El texto de la fuente que es éste del PDF, con la forma de lo que
        da `Equivalencias.busca` —(familia, rótulo, líneas, dónde)—; si es
        una lectura del Oficio que la fuente tiene dentro de otra más larga,
        esos versículos con la cabeza del PDF; o None."""
        h = equiv.busca(cl, lineas)
        if h or cl not in ('lectura1', 'lectura2'):
            return h
        d = lecturas.dentro(lineas)
        return ('lectura', None, d[0], d[1] + ' (sus versículos)') if d \
            else None

    # --- los comunes enteros, del tomo IV -----------------------------------
    # De un común la fase 3 sólo sabe lo que dos santos distintos rezaron con
    # él, que es lo de las memorias. Lo de las fiestas —la salmodia, las
    # lecturas del Oficio, la antífona del Benedictus, la lectura breve de
    # la Hora intermedia— lo trae el tomo IV (fase 3b, `pdf_comunes.json`), y
    # se completa con él cada común, sección por sección, sólo donde la
    # fuente no da nada. Cada texto se busca antes en la fuente, como los de
    # los santos; la salmodia, entera si la fuente la rezó alguna vez con
    # esas antífonas, y si no, salmo por salmo.
    salmodias = Salmodias([('santoral', santoral), ('comunes', comunes),
                           ('tiempo', tiempo), ('salterio', salterio)])
    comunes_tomo, del_tomo = {}, []      # (clave, dónde estaba, o None: PDF)

    def salmodia_del_tomo(hora, p):
        ants_pdf = p.get('ant') or []
        if not ants_pdf:
            return None, None
        sin_al = not any(ALELUYA.search(a) for a in ants_pdf)
        entera = salmodias.entera(hora, ants_pdf)
        if entera:
            ls, donde = entera
            return {'r': 'SALMODIA',
                    'l': sin_pascua('salmodia', hora, ls) if sin_al else ls}, \
                donde
        pdf = False
        ants = []
        for a in ants_pdf:
            h = equiv.antifona(a)
            ants.append(quita_aleluya(h[0]) if h and sin_al else
                        h[0] if h else a)
            pdf = pdf or not h
        de = p.get('de') or {}
        if de.get('salterio'):
            base = salterio.get(f'Ordinario/{de["salterio"]}/{hora}')
            bloques = bloques_de_salmos(base['lineas']) if base else []
        else:
            bloques, ultimo = [], ''
            for tr in p.get('tramos') or []:
                tit = ' '.join(tr['tit'])
                if tr['tit'] and re.fullmatch(r'[IV]+', tr['tit'][0]):
                    tit = (ultimo + ' ' + tit).strip()
                elif tr['tit']:
                    ultimo = tr['tit'][0]
                hallado = salmodias.salmo(tr['l'])
                if hallado:
                    bloques.append(hallado[0])
                else:
                    pdf = True
                    bloques.append([[[1, tit]], []] + tr['l'] + [[]]
                                   + (salmodias.gloria or []))
        if not bloques or (len(ants) > 1 and len(ants) != len(bloques)):
            return None, None
        l = [[]]
        for i, b in enumerate(bloques):
            a = ants[i] if len(ants) > 1 else ants[0]
            if len(ants) > 1 or i == 0:
                l += [[[1, f'Ant {i + 1}. '], [0, a]], []]
            l += b + [[]]
            if len(ants) > 1 or i == len(bloques) - 1:
                l += [[[1, 'Ant. '], [0, a]], []]
        verso = p.get('verso') or []
        if len(verso) == 2:
            v = negro_de(verso[0])
            h = salmodias.verso(v)
            if h:
                vv, rr = h[0], h[1]
                if sin_al and not ALELUYA.search(v):
                    vv, rr = (cambia_texto(x, quita_aleluya) for x in (vv, rr))
                l += [vv, rr]
            else:
                pdf = True
                l += verso
        while l and not l[-1]:
            l.pop()
        c = {'r': 'SALMODIA', 'l': l}
        if pdf:
            c['f'] = 'pdf'
        return c, None

    def pieza_del_tomo(hora, cl, p):
        """Una pieza de un común del tomo, con la letra de la fuente si la
        tiene en otra parte: (pieza, dónde estaba) o (pieza con la marca del
        PDF, None)."""
        if cl == 'salmodia':
            return salmodia_del_tomo(hora, p)
        sin_al = 'aleluya' not in clave(json.dumps(p, ensure_ascii=False))
        if cl in ('cantico_evangelico', 'invitatorio'):
            h = equiv.antifona(p['ant'][0])
            ant = h[0] if h else p['ant'][0]
            if h and sin_al:
                ant = quita_aleluya(ant)
            if cl == 'invitatorio':
                c = {'r': 'INVITATORIO', 'l': [[], [[1, 'Ant. '], [0, ant]]]}
                if not h:
                    c['f'] = 'pdf'
            else:
                c = cantico_con(hora, ant)
                if c and h:
                    del c['f']
            return c, (h[1] if h else None)
        h = busca_en_fuente(cl, p['l'])
        if h:
            ls = h[2]
            if sin_al:
                ls = [[[r, quita_aleluya(t) if not r else t] for r, t in ln]
                      for ln in ls]
            return {'r': h[1] or p['r'], 'l': ls}, h[3]
        return {'r': p['r'], 'l': p['l'], 'f': 'pdf'}, None

    def elige_variante(lista, prefiere, ya=None):
        """De las variantes de una sección, la de este común: la que pide,
        la que ya se eligió para su lectura (el responsorio va con ella), la
        general; o None si sólo hay variantes para otros (la lectura de una
        santa casada no es la de cualquier santa)."""
        por_v = {x['v']: x for x in lista}
        for v in ((ya,) if ya is not None else ()) + tuple(prefiere):
            if v in por_v:
                return por_v[v]
        if '' in por_v:
            return por_v['']
        x = lista[0]
        return x if not re.search(ESPECIALES, x['v']) else None

    for nombre in sorted(set(DEL_TOMO) | set(pdf_comunes)):
        de, prefiere = DEL_TOMO.get(nombre, (nombre, ()))
        tomo = (pdf_comunes.get(de) or {}).get('piezas') or {}
        for hora, cls in SECCIONES_DEL_TOMO.items():
            elegida = {}
            for cl in cls:
                lista = tomo.get(f'{hora}/{cl}')
                if not lista:
                    continue
                lectura = LECTURA_DE.get(cl)
                x = elige_variante(lista, prefiere, elegida.get(lectura))
                if not x:
                    continue
                elegida[cl] = x['v']
                destinos = (['oficio/invitatorio', 'laudes/invitatorio']
                            if hora == 'invitatorio' else [f'{hora}/{cl}'])
                destinos = [d for d in destinos
                            if f'{nombre}/{d}' not in comunes]
                if not destinos:
                    continue
                c, donde = pieza_del_tomo(hora, cl, x['p'])
                if not c:
                    continue
                for d in destinos:
                    comunes_tomo[f'{nombre}/{d}'] = c
                    del_tomo.append((f'{nombre}/{d}', donde
                                     or ('PDF' if c.get('f') else 'fuente')))
    # Los que el libro da «excepto lo siguiente» —el de doctores toma lo
    # demás del de pastores; los religiosos, los educadores y los que se
    # dieron a la caridad, del de santos varones— reciben de su común lo
    # que les falta.
    for nombre in sorted(pdf_comunes):
        base = pdf_comunes[nombre].get('excepto')
        if not base:
            continue
        for k in sorted(set(comunes) | set(comunes_tomo)):
            com, resto = k.split('/', 1)
            propia = f'{nombre}/{resto}'
            if com != base or propia in comunes or propia in comunes_tomo:
                continue
            comunes_tomo[propia] = comunes_tomo.get(k) or poda({k: comunes[k]})[k]
            del_tomo.append((propia, f'del Común de {base}'))
    print(f'{len(comunes_tomo)} piezas de los comunes completadas con el '
          f'tomo IV ({sum(1 for _, d in del_tomo if d == "PDF")} con la letra '
          f'del PDF)', flush=True)

    def pieza_del_pdf(md, santo, k, p, titulo):
        hora, cl = k.split('/')
        # Lo hallado puede ser la forma pascual del mismo texto («… roca
        # firme. Aleluya.»): si el PDF no lo trae, el santo cae fuera de
        # Pascua y el aleluya sobra.
        sin_aleluya = 'aleluya' not in clave(json.dumps(p, ensure_ascii=False))
        if cl in ('cantico_evangelico', 'invitatorio'):
            h = equiv.antifona(p['ant'][0])
            ant = h[0] if h else p['ant'][0]
            if h and sin_aleluya:
                ant = quita_aleluya(ant)
            if cl == 'invitatorio':
                # sólo la antífona: la app pone la apertura y el salmo 94
                c = {'r': 'INVITATORIO', 'l': [[], [[1, 'Ant. '], [0, ant]]],
                     'f': 'pdf'}
                for h_ in ('oficio', 'laudes'):
                    extra[f'{md}/{santo}/{h_}/invitatorio'] = c
            else:
                c = cantico_con(hora, ant)
            if c and h:
                del c['f']
                hallados.append((titulo, k, h[1]))
            if cl == 'invitatorio':
                return
        else:
            h = busca_en_fuente(cl, p['l'])
            if h:
                ls = h[2]
                if sin_aleluya:
                    ls = [[[r, quita_aleluya(t) if not r else t]
                           for r, t in ln] for ln in ls]
                c = {'r': h[1] or p['r'], 'l': ls}
                hallados.append((titulo, k, h[3]))
            else:
                c = {'r': p['r'], 'l': p['l'], 'f': 'pdf'}
        if c:
            extra[f'{md}/{santo}/{k}'] = c

    def resena_pieza(texto, de_pdf=False):
        c = {'r': None, 'l': [[], [[0, texto]]]}
        if de_pdf:
            c['f'] = 'pdf'
        return c

    HORAS_PDF = ('oficio', 'laudes', 'visperas')
    BREVES_INTERMEDIA = ('tercia/lectura_breve', 'sexta/lectura_breve',
                         'nona/lectura_breve')

    def comun_del_pdf(e):
        """Los comunes que da el tomo para una celebración: los de la
        cabecera («Del Común de pastores…») o, si no la tiene, los que nombra
        al remitir la salmodia («Los salmos y el cántico se toman del Común
        de santos varones», san Juan Diego)."""
        lista = comunes_del_pdf(e.get('comun'), e['titulo'], nombres_comunes)
        for p in ([] if lista else e['piezas'].values()):
            de = (p.get('de') or {}).get('comun')
            if de:
                lista = comunes_del_pdf(de, e['titulo'], nombres_comunes)
                if lista:
                    break
        return lista

    comunes_del_tomo_pdf = []           # (celebración, comunes) del tomo
    comun_de_fuente = set(comun_de_santo)   # los que dijo la cabecera
    # (mm-dd, santo, entrada del PDF, título, grado) de cada celebración,
    # para la pasada de la salmodia, que va después y necesita las dos ramas
    con_pdf = []
    for slug, m in sorted(titulos.items(), key=lambda x: x[0]):
        fm = re.match(r'st_(\d\d)(\d\d)_', slug)
        if m.get('k') != 's' or not (fm or re.match(r'st_[a-z_]+$', slug)):
            continue
        # las móviles del calendario (Jesucristo Sumo y Eterno Sacerdote) no
        # tienen fecha: en el PDF van sin ella, y en el libro, bajo «movil»
        md = f'{fm[1]}-{fm[2]}' if fm else 'movil'
        e = entrada_pdf(md if fm else None, m['t'])
        if slug not in santo_de_slug:
            # la celebración entera, del PDF
            if not e or 'oficio/lectura2' not in e['piezas']:
                continue
            santo = clave(e['titulo'])
            for k, p in e['piezas'].items():
                # la salmodia no es un texto que se copie: va aparte, con
                # las antífonas y la rúbrica que dice de dónde salen los
                # salmos (los salmos los pone la fuente, en su traducción)
                # (la antífona del Benedictus y del Magníficat viene sin
                # texto, sólo la antífona: también va, que se arma con el
                # cántico de la fuente; antes se quedaba fuera)
                # (y de la Hora intermedia, la lectura breve, que en las
                # fiestas es propia; y la antífona del invitatorio)
                if (k.split('/')[0] in HORAS_PDF or k in BREVES_INTERMEDIA
                        or k == 'invitatorio/invitatorio') and (
                        'l' in p or (k.endswith(('/cantico_evangelico',
                                                 '/invitatorio'))
                                     and p.get('ant'))):
                    pieza_del_pdf(md, santo, k, p, m["t"])
            # la reseña, también primero la de la fuente si la dio en otra
            # fecha (santo Toribio: el 27 de abril, que es su día en Perú)
            r = next((v for k, v in resenas.items()
                      if k.endswith('/' + santo)), None)
            if r:
                extra[f'{md}/{santo}/oficio/resena'] = resena_pieza(r)
            elif e.get('resena'):
                extra[f'{md}/{santo}/oficio/resena'] = resena_pieza(
                    e['resena'], True)
            lista = comun_del_pdf(e)
            if lista:
                comun_de_santo[santo] = lista
            santo_de_slug[slug] = santo
            casillas[santo][md] += 1
            desde_pdf.append((m['t'], grado(m), e, lista))
            con_pdf.append((md, santo, e, m['t'], grado(m)))
            continue
        santo = santo_de_slug[slug]
        md_s = md if md in casillas[santo] else \
            casillas[santo].most_common(1)[0][0]
        if e:
            con_pdf.append((md_s, santo, e, m['t'], grado(m)))
        # El común, si la cabecera de la fuente no lo dijo nunca: el que dice
        # el tomo (santa Águeda, san Felipe Neri, san Juan Bautista de la
        # Salle, santa Rosa de Lima…). Sin él, lo que no tienen propio salía
        # siempre de la feria, también en las fiestas.
        if santo not in comun_de_santo:
            # y si el tomo no la trae ese día (santa Águeda, que en México
            # pasó al 4 de febrero), por el título, como las de México
            lista = comun_del_pdf(e) if e else comunes_por_titulo(
                m['t'], nombres_comunes)
            if lista:
                comun_de_santo[santo] = lista
                comunes_del_tomo_pdf.append((m['t'], lista))
        # la reseña: la de la fuente, y si no la dio, la del PDF
        r = resenas.get(f'{md_s}/{santo}') or next(
            (v for k, v in resenas.items() if k.endswith('/' + santo)), None)
        if r:
            extra[f'{md_s}/{santo}/oficio/resena'] = resena_pieza(r)
        elif e and e.get('resena'):
            extra[f'{md_s}/{santo}/oficio/resena'] = resena_pieza(
                e['resena'], True)
            resenas_pdf.append(m['t'])
        # la lectura hagiográfica, su responsorio y la oración: si ni el
        # santo ni su común las tienen
        if not e:
            continue
        claves = ['oficio/lectura2', 'oficio/responsorio2', 'oficio/oracion',
                  'laudes/oracion', 'visperas/oracion']
        # Una fiesta lo toma todo de lo propio o del común, y la fuente, que
        # la reza con el calendario argentino, a veces no la da entera: santa
        # Rosa de Lima, el 30 de agosto, sin la lectura breve ni las preces
        # de Laudes y Vísperas (las rezó el 23). Lo que le falta, del tomo.
        if grado(m) in ('FIESTA', 'SOLEMNIDAD'):
            claves += sorted(k for k, p in e['piezas'].items()
                             if (k.split('/')[0] in HORAS_PDF
                                 or k in BREVES_INTERMEDIA)
                             and not k.endswith(('/salmodia', '/oracion'))
                             and ('l' in p or p.get('ant')))
        for k in claves:
            if k not in e['piezas']:
                continue
            # (el común sólo cuenta si la fuente dijo que rezaba con él: el
            # que se le da ahora por el tomo no tapa lo propio del tomo)
            tiene = f'{md_s}/{santo}/{k}' in santoral or (
                santo in comun_de_fuente and any(
                    f'{c}/{k}' in comunes for c in comun_de_santo[santo]))
            if tiene:
                continue
            # la oración del santo es la misma en todas las horas: si la
            # fuente la da en alguna, ésa
            otra = next((santoral[f'{md_s}/{santo}/{h}/oracion']
                         for h in ('laudes', 'oficio', 'visperas')
                         if k.endswith('oracion')
                         and f'{md_s}/{santo}/{h}/oracion' in santoral), None)
            if otra:
                extra[f'{md_s}/{santo}/{k}'] = {'r': otra['rotulo'],
                                                'l': otra['lineas']}
                hallados.append((m['t'], k, 'la misma oración, en otra hora'))
            else:
                pieza_del_pdf(md_s, santo, k, e["piezas"][k], m["t"])
            rellenos.append((m['t'], k))

    # --- lo que da el Misal mexicano ---------------------------------------
    # La oración de un santo en las horas es la colecta de su misa, y la misa
    # sí la trae el Misal mexicano (Missale, fase 4: `propios_es.json`, por
    # celebración del calendario). Sólo para las celebraciones del calendario
    # de México que no tienen oficio ni en la fuente ni en los PDF (san Rafael
    # Guízar, san Juan Pablo II, Nuestra Señora de Fátima…): se rezan con su
    # común, que se deduce del título, y con su colecta como oración. Donde el
    # PDF sí trae la oración del santo no se toca: manda el libro de horas, con
    # su marca «ed. española», aunque el Misal diga otra cosa —en san Calixto,
    # por ejemplo, el Breviario conserva una fórmula anterior a la que hoy trae
    # el Misal—. La preferencia de la fase 4 es la fuente, la fuente en otro
    # sitio y el PDF, y el Misal no entra en ella.
    propios_misa = carga('propios_es.json', os.path.join(RAIZ, 'Missale',
                                                         'datos', 'libro'),
                         opcional=True) or {}

    def colecta_de(slug):
        p = ((propios_misa.get(slug) or {}).get('piezas') or {}).get('colecta')
        if not p or not p.get('texto'):
            return None
        t = re.sub(r'\s+', ' ', ' '.join(p['texto'])).strip()
        return {'r': 'ORACION', 'l': [[], [[0, t]]]}

    HORAS_ORACION = ('oficio', 'laudes', 'tercia', 'sexta', 'nona', 'visperas')
    de_misal = []
    for slug, m in sorted(titulos.items()):
        if m.get('k') != 's' or slug in santo_de_slug:
            continue
        c = colecta_de(slug)
        if not c:
            continue
        fm = re.match(r'st_(\d\d)(\d\d)_', slug)
        md = f'{fm[1]}-{fm[2]}' if fm else 'movil'
        santo = clave(m['t'])
        for h in HORAS_ORACION:
            extra[f'{md}/{santo}/{h}/oracion'] = c
        lista = comunes_por_titulo(m['t'], nombres_comunes)
        if lista:
            comun_de_santo[santo] = lista
        santo_de_slug[slug] = santo
        casillas[santo][md] += 1
        de_misal.append((m['t'], lista))

    # --- las ferias de Navidad que la fuente no publicó ---------------------
    # Del 2 de enero al Bautismo el propio va por fecha, y de cuatro días la
    # fuente no dio nunca la feria (el 2, siempre san Basilio y san Gregorio;
    # el 6 y el 7 antes de una Epifanía en domingo; el sábado después de la
    # Epifanía). Se toman del tomo I (fase 3b, `pdf_tiempo.json`) sólo las
    # piezas que faltan, con el mismo orden de preferencia que los santos:
    # el texto de la fuente si está en otra parte, y si no el del PDF, con su
    # marca. La primera lectura, con sus dos años.
    tiempo_extra, feria_anio, ferias_pdf = {}, {}, []

    def pieza_de_feria(k, cl, hora, p):
        if cl == 'cantico_evangelico':
            h = equiv.antifona(p['ant'][0])
            c = cantico_con(hora, h[0] if h else p['ant'][0])
            if c and h:
                del c['f']
            return c, (h[1] if h else None)
        h = busca_en_fuente(cl, p['l'])
        if h:
            return {'r': h[1] or p['r'], 'l': h[2]}, h[3]
        return {'r': p['r'], 'l': p['l'], 'f': 'pdf'}, None

    # Y los domingos del tiempo ordinario que la fuente no rezó nunca como
    # tales (el IX: en Argentina es siempre la Trinidad o el Corpus), con lo
    # suyo del tomo III o IV —las lecturas del Oficio con sus dos años, las
    # antífonas del Benedictus y del Magníficat con sus tres ciclos (van a
    # `ciclo_extra`)— y la oración, que la fuente sí da: es la del Oficio de
    # las ferias de esa semana. Las primeras vísperas van al sábado anterior.
    ciclo_extra = {}
    domingos_pdf = {}
    for kf, piezas in sorted((carga('pdf_tiempo.json', opcional=True)
                              or {}).items()):
        m_dom = re.fullmatch(r'Ordinario/(\d+)/0', kf)
        if m_dom and f'{kf}/laudes/oracion' in tiempo:
            continue                    # la fuente tiene el domingo: manda ella
        if m_dom:
            domingos_pdf[int(m_dom[1])] = piezas
        for hc, p in sorted(piezas.items()):
            hora, cl = hc.split('/')
            k = f'{kf}/{hc}'
            if m_dom and hora == 'i_visperas':
                k = f'Ordinario/{int(m_dom[1]) - 1}/6/visperas/{cl}'
                hora = 'visperas'
            if m_dom and cl == 'oracion':
                propia = tiempo.get(f'Ordinario/{m_dom[1]}/1/oficio/oracion')
                if propia:
                    tiempo_extra[k] = {'r': propia['rotulo'],
                                       'l': propia['lineas']}
                    continue
            if m_dom and 'ciclos' in p:
                por_ciclo = {}
                for ci, ant in sorted(p['ciclos'].items()):
                    por_ciclo[ci], donde = pieza_de_feria(
                        k, cl, hora, {'ant': [ant]})
                    ferias_pdf.append((k + f' (ciclo {ci})', donde))
                ciclo_extra[k] = {ci: c for ci, c in por_ciclo.items() if c}
                tiempo_extra[k] = ciclo_extra[k].get('A')
                continue
            if (k in tiempo and not m_dom) or hora not in (
                    'oficio', 'laudes', 'tercia', 'sexta', 'nona', 'visperas'):
                continue
            if cl in ('lectura1', 'responsorio') and 'I' in p:
                por_anio = {}
                for a, pa in sorted(p.items()):
                    por_anio[a], donde = pieza_de_feria(k, cl, hora, pa)
                    ferias_pdf.append((k + f' (año {a})', donde))
                tiempo_extra[k] = por_anio.get('I') or por_anio.get('II')
                feria_anio[k] = por_anio
                continue
            c, donde = pieza_de_feria(k, cl, hora, p)
            if c:
                tiempo_extra[k] = c
                ferias_pdf.append((k, donde))

    # --- los himnos que se pueden escoger ----------------------------------
    # «En el Oficio dominical y ferial, se dice el himno que se indica en el
    # Salterio […]. Pueden usarse también otros cantos oportunos» (Ordinario).
    # De cada himno se guardan los otros que la fuente dio en ese mismo día en
    # otros años; de Completas, los del tiempo —y en el ordinario, los de su
    # mitad—, que son dos y se turnan; y de la antífona final de la Virgen,
    # las cuatro del Ordinario —en Pascua, sólo «Reina del cielo»—.
    otros_himnos = {}
    for k, v in tiempo.items():
        if k.endswith('/himno') and v.get('variantes'):
            otros = [ls for ls in opciones_distintas(
                [(x['lineas'], x['testigos']) for x in v['variantes']])
                if incipit(ls) != incipit(v['lineas'])]
            if otros:
                otros_himnos[k] = [{'r': v['rotulo'], 'l': ls} for ls in otros]
    himnos_completas = himnos_de_completas(tiempo)
    pool = defaultdict(list)
    for k, v in ordinario.items():
        if k.endswith('/completas/antifona_final'):
            pool[k.split('/')[0]] += [(v['lineas'], v['testigos'])] + [
                (x['lineas'], x['testigos']) for x in v.get('variantes', [])]
    ORDEN_ANT = ['dios te salve reina', 'madre del redentor',
                 'salve reina de los cielos', 'bajo tu amparo',
                 'reina del cielo alegrate']

    def puesto(ls):
        i = incipit(ls)
        return next((n for n, o in enumerate(ORDEN_ANT) if i.startswith(o)),
                    99)
    todas = opciones_distintas([x for pares in pool.values() for x in pares])
    antifonas_finales = {}
    for t in pool:
        if t == 'Pascua':
            lista = [ls for ls in todas if puesto(ls) == 4]
        else:
            lista = [ls for ls in todas if puesto(ls) < 4]
        antifonas_finales[t] = [{'r': 'ANTIFONA FINAL DE LA SANTISIMA VIRGEN',
                                 'l': ls} for ls in sorted(lista, key=puesto)]

    # --- fecha -> coordenadas ---------------------------------------------
    dias, cuentas, avisos, sin_textos = {}, Counter(), [], Counter()
    huecos_tiempo = {k.rsplit('/', 2)[0] for k in tiempo}

    for fecha, ent in sorted(civil['fechas'].items()):
        if not ent.get('c'):
            continue
        d = dt.date.fromisoformat(fecha)
        ds = (d.weekday() + 1) % 7                     # 0 = domingo
        meta = ent['c'][0][2] or {}
        temporal = next((e for e in ent['c'] if (e[2] or {}).get('k') == 't'),
                        ent['c'][0])
        slug = temporal[0]

        cab = fuente.get(fecha)
        del_volcado = False
        # (lo mismo que al aprender: el domingo que la fuente hizo Corpus y en
        # México es del tiempo ordinario no toma de ella sus coordenadas)
        if (cab and cab.get('tiempo') == 'Ordinario' and cab.get('semana') is None
                and not any(parecido((e[2] or {}).get('t') or '',
                                     cab.get('titulo') or '') >= 0.5
                            for e in ent['c'])):
            cab = None
        if cab and cab.get('tiempo'):
            # el volcado lo dice él mismo, y no hay fuente mejor
            ti, sem = cab['tiempo'], cab.get('semana')
            if cab.get('dia_semana') is not None:
                ds = cab['dia_semana']
            # la cabecera de un día que celebra no siempre dice su semana del
            # salterio («De la memoria»), y sin ella la app no tenía de dónde
            # tomar la salmodia: se saca de la semana, como en los años que
            # la fuente no ha publicado
            salt = (cab.get('salterio')
                    or (((sem - 1) % 4) + 1 if sem else None)
                    or salterio_aprendido.get(slug))
            titulo_clave = clave(cab.get('titulo') or '')
            del_volcado = True
            cuentas['del volcado'] += 1
        elif slug in aprendido:
            ti, sem, titulo_clave = aprendido[slug]
            salt = (((sem - 1) % 4) + 1 if sem
                    else salterio_aprendido.get(slug))
            cuentas['aprendido del volcado'] += 1
        else:
            ti, sem, _ = coord_slug.get(slug, (None, None, None))
            if not ti:
                avisos.append(f'{fecha}: sin tiempo ({slug} '
                              f'«{meta.get("t")}»)')
                cuentas['sin tiempo'] += 1
                continue
            salt = ((sem - 1) % 4) + 1 if sem else None
            titulo_clave = clave((coord_slug.get(slug) or (None, None, ''))[2]
                                 or '')
            cuentas['del calendario del leccionario'] += 1

        # Del 17 al 23 de diciembre el leccionario nombra el día por su
        # fecha («21 de diciembre»), y lo aprendido es la semana que esa
        # fecha tuvo más veces en el volcado; pero el 21 cae unos años en la
        # semana III y otros en la IV. El sábado 21 de 2024 iba a
        # «Adviento/4/6», casilla que no existe —el sábado de la IV sería el
        # 24, que por la tarde ya es Navidad—, y sus vísperas salían sin
        # himno, salmos, preces ni oración; el lunes 20 de 2027 iba con los
        # salmos de la III. En Adviento la semana es la de la fecha, y se
        # cuenta; lo que dice el volcado no se toca.
        if ti == 'Adviento' and sem is not None and not del_volcado:
            sem_fecha = semana_de_adviento(d)
            if sem_fecha != sem:
                cuentas['semana de Adviento contada por la fecha'] += 1
                sem = sem_fecha
                salt = ((sem - 1) % 4) + 1

        clave_dia = (f'{ti}/{sem}/{ds}' if sem is not None
                     else f'{ti}/@/{titulo_clave}')

        if clave_dia not in huecos_tiempo:
            cuentas['sin textos del tiempo'] += 1

        # el título es el del día del tiempo; el del santo, si se celebra,
        # lo pone la app, que es la que sabe si quien reza lo ha elegido
        reg = {'t': ti, 'k': clave_dia, 'd': ds, 'tt': temporal[2]['t']}
        if salt:
            reg['p'] = salt
        elif (ti == 'Navidad' and ds != 0
                and '12-26' <= fecha[5:] <= '12-31'):
            # la octava no lleva semana, y sus laudes y vísperas tienen los
            # salmos de Navidad; pero la Hora intermedia los toma de la feria
            reg['pi'] = salterio_de_la_octava(d)
            cuentas['octava de Navidad, con la feria de la Hora '
                    'intermedia'] += 1
        # del 17 al 24 de diciembre, la octava de Navidad y del 2 de enero al
        # Bautismo, el propio va por fecha; la app busca ahí primero, y lo
        # que no esté (la salmodia, las Completas) en la casilla de la semana
        # La fecha es la del título del día, no la civil: el calendario pasa
        # la Epifanía al domingo, y el lunes siguiente es «7 de enero — Lunes
        # después de Epifanía» aunque caiga el 4; sus textos son los del 7.
        m = re.match(r'(\d+) de (enero|diciembre)\b', reg['tt'] or '')
        fecha_kf = (f'{fecha[:5]}{1 if m[2] == "enero" else 12:02d}-'
                    f'{int(m[1]):02d}') if m else fecha
        kf = clave_por_fecha(ti, fecha_kf)
        # la Sagrada Familia, el año que va al viernes 30 porque la Navidad
        # es domingo, es la fiesta y no el día VI de la octava: sus textos
        # son los suyos, no los de la fecha
        if kf and ti == 'Navidad' and 'sagrada familia' in clave_dia:
            kf = None
        # el «7 de enero» a secas es el de antes de una Epifanía en domingo
        # 8, que tiene otros textos que el del lunes después de la Epifanía
        if kf and m and m[2] == 'enero' and int(m[1]) == 7 \
                and '—' not in reg['tt']:
            kf = 'Navidad/@/antes de la Epifanía, 7 de enero'
        if kf:
            reg['kf'] = kf
            cuentas['con casilla por fecha'] += 1

        # Las celebraciones con textos, en el orden de precedencia del
        # calendario y sin las impedidas: [santo, mm-dd, título, grado,
        # número en la Tabla]. `w` dice si la primera es la que gana el día.
        # `cm`, que gana una feria privilegiada (la Cuaresma, del 17 al 24
        # de diciembre, la octava de Navidad: el n. 9 de la Tabla), y
        # entonces las memorias que vienen detrás sólo pueden hacerse como
        # conmemoración (Principios y normas generales, nn. 238-239).
        cels = []
        for i, (sl, _, m) in enumerate(ent['c']):
            if m.get('z'):
                continue
            s = santo_de_slug.get(sl)
            if s:
                cels.append([s, md_de(s, fecha), m['t'], grado(m),
                             m.get('r')])
                if i == 0:
                    reg['w'] = 1
            elif i == 0 and m.get('k') == 's':
                # se celebra algo de lo que la fuente no dio nunca textos:
                # la app lo dice en vez de callárselo
                reg['x'] = [m['t'], grado(m)]
                cuentas['celebración sin textos'] += 1
                sin_textos[f'{m["t"]} ({grado(m).lower()})'] += 1
        primera = ent['c'][0][2]
        if cels:
            reg['c'] = cels
            if (not reg.get('w') and primera.get('k') == 't'
                    and (primera.get('r') or 99) <= 9):
                reg['cm'] = 1
                cuentas['con conmemoración posible'] += 1
            else:
                cuentas['con santo'] += 1

        # Las vísperas del sábado son las primeras del domingo, que en la
        # Tabla está por encima de cualquier memoria y de las fiestas de los
        # santos: esas no tienen vísperas ese día («si coinciden, prevalecen
        # las de la celebración de mayor grado», PNLH 61). Y la fuente guarda
        # las primeras vísperas del domingo en el sábado, así que la app sólo
        # tiene que saber que ese día las vísperas son «del día». Sólo en las
        # semanas numeradas: en Navidad el sábado no tiene casilla propia.
        manana = civil['fechas'].get(str(d + dt.timedelta(days=1)), {})
        if cels and ds == 6 and sem is not None and manana.get('c'):
            r_dom = manana['c'][0][2].get('r') or 99
            if r_dom < (cels[0][4] or 99):
                reg['v'] = 1

        dias[fecha] = reg

    # El título del día es el del calendario de la misa, y tres días el
    # calendario lo toma de un formulario y no del día: «Misa de la
    # vigilia» el 24 de diciembre (que es la de la tarde), «Misa del día» en
    # Navidad y «Misa del día de Pascua». En las horas se lee el del día.
    DEL_DIA = {'Misa de la vigilia': '24 de diciembre',
               'Misa del día': 'Natividad del Señor',
               'Misa del día de Pascua':
                   'Domingo de Pascua de la Resurrección del Señor'}
    for reg in dias.values():
        reg['tt'] = DEL_DIA.get(reg['tt'], reg['tt'])

    tiempo_anio = del_otro_anio(bienal, tiempo)
    tiempo_anio.update(feria_anio)
    # Un sábado (el XXIV) la fuente abrió dos veces la primera lectura los
    # años pares, la primera vacía, y la del año II quedó en `lectura12`: la
    # app las daba las dos, todos los años. Es la del otro año, y se guarda
    # como tal.
    def ferial_de_fecha(iso):
        f = dt.date.fromisoformat(iso)
        adv = dt.date(f.year, 12, 3)
        adv -= dt.timedelta(days=(adv.weekday() + 1) % 7)
        return 'I' if (f.year + (f >= adv)) % 2 else 'II'
    for k in [k for k in tiempo if k.endswith('/oficio/lectura12')]:
        base = k[:-len('lectura12')] + 'lectura1'
        v = tiempo.pop(k)
        if base in tiempo and v['lineas'] != tiempo[base]['lineas']:
            tiempo_anio.setdefault(base, {}).setdefault(
                ferial_de_fecha(v['desde']),
                {'r': v['rotulo'] or tiempo[base]['rotulo'], 'l': v['lineas']})
    # De las lecturas bíblicas que el santoral da como propias, las que son
    # del tiempo y no del santo sobran: se quitan, y lo que queda es lo que
    # la app ofrece delante de la del día.
    sobran = lectura_biblica_del_santo(santoral, tiempo, tiempo_anio, dias)
    for k in sobran:
        del santoral[k]
    biblicas = sorted(k for k in santoral
                      if k.rsplit('/', 1)[-1] in ('lectura1', 'responsorio')
                      and k.count('/') == 3)
    hora_intermedia, raros_intermedia = intermedia(salterio)
    hora_intermedia['ant'] = antifonas_de_navidad(salterio)
    pools_intermedia = himnos_intermedia(tiempo)

    # --- la salmodia propia de una celebración -----------------------------
    # Lo que una celebración tiene propio en la salmodia son sus antífonas;
    # los salmos, los del día —salvo que el libro le señale otros—. Qué
    # salmos son lo dice la medida sobre la fuente (fase 3): `s`, la casilla
    # del salterio de la que se toman; `l`, la salmodia entera cuando no son
    # de ninguna casilla, porque son suyos.
    # Qué celebraciones caen alguna vez en Pascua y cuáles fuera, en todo el
    # calendario: sólo para ésas hace falta la otra forma.
    cae_en_pascua, cae_fuera = set(), set()
    for d in dias.values():
        for c in d.get('c') or ():
            (cae_en_pascua if d['t'] == 'Pascua' else cae_fuera).add(
                (c[1], c[0]))

    def de_quien(k):
        return tuple(k.split('/')[:2])

    antifonas = {}
    for k, v in carga('antifonas.json').items():
        ants = v['antifonas']
        if v.get('solo_pascua'):
            pascuales = ants
            ants = [quita_aleluya(a) for a in ants]
        else:
            pascuales = v.get('pascua') or [con_aleluya(a) for a in ants]
        antifonas[k] = {'a': ants}
        if de_quien(k) in cae_en_pascua and pascuales != ants:
            antifonas[k]['ap'] = pascuales
        if v.get('salmos'):
            antifonas[k]['s'] = v['salmos']
        elif v.get('salmodia'):
            antifonas[k]['l'] = v['salmodia']

    # Y lo que la medida no puede dar es la *rúbrica*: la fuente publica el
    # día ya armado y calla de dónde toma los salmos. El libro impreso sí lo
    # dice —«Los salmos y el cántico se toman del domingo de la I semana del
    # Salterio», «… del Común de pastores»—, y eso se lee de los PDF. Con la
    # rúbrica delante, lo medido se explica (y se comprueba); y donde la
    # fuente no publicó nunca al santo, la rúbrica es lo único que hay, así
    # que de ella salen las antífonas y el sitio de los salmos.
    sal_pdf, sal_choque, sal_falta, sal_de_mas = [], [], [], []
    for md_s, santo, e, titulo, g in con_pdf:
        # El PDF escribe a veces el oficio de un grado que en México no
        # tiene: el de santa Teresa es de fiesta (en España), y el de san
        # Martín de Porres, «cuando se celebra como solemnidad» (en Perú).
        # Sus antífonas son de ese oficio, y la memoria dice los salmos con
        # sus antífonas de la feria (OGLH 235).
        de_mas = rango(grado_del_pdf(e)) > rango(g)
        for hora in HORAS_PDF:
            p = e['piezas'].get(f'{hora}/salmodia')
            if not p:
                continue
            k = f'{md_s}/{santo}/{hora}'
            ent = antifonas.get(k)
            de = p.get('de') or {}
            nuevo = ent is None
            if nuevo:
                # Las solemnidades y las fiestas traen de la fuente su
                # salmodia entera —salmos y antífonas—, y ésa es la que se
                # reza: ahí el PDF no añade nada, y poner sus antífonas
                # (que son de otra traducción) sobre los salmos del día
                # sería cambiar a peor.
                if not p.get('ant') \
                        or f'{md_s}/{santo}/{hora}/salmodia' in santoral:
                    continue
                if de_mas:
                    sal_de_mas.append((titulo, hora, grado_del_pdf(e), g))
                    continue
                ent = antifonas[k] = {'a': p['ant'], 'f': 'pdf'}
            tiene = 's' in ent or 'l' in ent
            if not tiene and de.get('salterio'):
                ent['s'] = de['salterio']
            elif not tiene and de.get('comun'):
                # «del Común de pastores»: los salmos del común, que los
                # pone la fuente o el tomo; sólo los comunes que la tienen
                ent['c'] = next(
                    (c for c in comunes_del_pdf(de['comun'], titulo,
                                                nombres_comunes)
                     if f'{c}/{hora}/salmodia' in comunes
                     or f'{c}/{hora}/salmodia' in comunes_tomo), None)
                if not ent['c']:
                    del ent['c']
            elif tiene and de.get('salterio') and ent.get('s') \
                    and ent['s'] != de['salterio']:
                sal_choque.append((titulo, hora, ent['s'], de['salterio']))
            # la rúbrica del libro, para decir en la app de dónde salen los
            # salmos; sólo cuando se puede cumplir, que si no engaña
            de_donde = ent.get('s') or ent.get('c') \
                or ('propios' if 'l' in ent else None)
            if de_donde and p.get('rub'):
                ent['r'] = p['rub']
            if not de_donde:
                if de.get('propios'):
                    sal_falta.append((titulo, hora, ', '.join(de['propios'])))
                if nuevo:
                    sal_pdf.append((titulo, hora, True, 'del día'))
            elif nuevo or p.get('rub'):
                sal_pdf.append((titulo, hora, nuevo, de_donde))

    # --- las primeras vísperas que sólo trae el PDF ------------------------
    # La fuente es argentina, y lo que en México es solemnidad y allá fiesta
    # no tiene en ella primeras vísperas: Nuestra Señora de Guadalupe, cuyas
    # vísperas del 11 de diciembre eran las de la feria. El tomo I las trae
    # («Las I Vísperas sólo se dicen en México y en aquellas iglesias en las
    # que la festividad … se celebra como solemnidad»), y van con la marca
    # de siempre. Cada pieza se busca antes en la fuente; los salmos, que el
    # PDF remite al Común de santa María Virgen (112, 147 y Efesios 1), son
    # los de la fuente para la Inmaculada, que son esos mismos; y la oración,
    # la de la propia celebración, que es la colecta del día.
    con_v1 = {k.split('/')[1] for k in santoral if '/visperas1/' in k}
    salmos_virgen = next((v['lineas'] for k, v in sorted(santoral.items())
                          if k.endswith('/la inmaculada concepcion de la '
                                        'santisima virgen maria/visperas1/'
                                        'salmodia')), None)

    def con_antifonas(lineas, ants):
        salida, i = [], -1
        for ln in lineas:
            if es_antifona(ln):
                rot = ln[0][1]
                if re.match(r'\s*Ant\.?\s*\d', rot):
                    i += 1
                n = max(i, 0)
                if n < len(ants):
                    salida.append([[1, rot], [0, ants[n]]])
                    continue
            salida.append(ln)
        return salida

    primeras_pdf = []
    for slug, m in sorted(titulos.items()):
        santo = santo_de_slug.get(slug)
        fm = re.match(r'st_(\d\d)(\d\d)_', slug)
        if (not santo or not fm or m.get('k') != 's' or santo in con_v1
                or grado(m) != 'SOLEMNIDAD'):
            continue
        md = f'{fm[1]}-{fm[2]}'
        # el título del tomo es más largo («…, patrona de América Latina y de
        # las islas Filipinas»): vale si dice todo lo que dice el calendario
        e = entrada_pdf(md, m['t']) or next(
            (x for x in pdf_por_md.get(md, [])
             if set(clave(m['t']).split()) <= set(clave(x['titulo']).split())),
            None)
        if not e or not any(k.startswith('i_visperas/') for k in e['piezas']):
            continue
        for k, p in e['piezas'].items():
            if not k.startswith('i_visperas/'):
                continue
            cl = k.split('/')[1]
            c = None
            if cl == 'salmodia':
                if (p.get('ant') and salmos_virgen and 'santa maría virgen'
                        in (p.get('rub') or '').lower()):
                    c = {'r': p['r'], 'l': con_antifonas(salmos_virgen,
                                                         p['ant']), 'f': 'pdf'}
            elif cl == 'cantico_evangelico':
                h = equiv.antifona(p['ant'][0])
                c = cantico_con('visperas', h[0] if h else p['ant'][0])
                if c and h:
                    del c['f']
            elif cl == 'oracion':
                propia = (santoral.get(f'{md}/{santo}/visperas/oracion')
                          or santoral.get(f'{md}/{santo}/laudes/oracion'))
                c = ({'r': propia['rotulo'], 'l': propia['lineas']} if propia
                     else {'r': p['r'], 'l': p['l'], 'f': 'pdf'})
            elif p.get('l'):
                h = busca_en_fuente(cl, p['l'])
                c = ({'r': h[1] or p['r'], 'l': h[2]} if h
                     else {'r': p['r'], 'l': p['l'], 'f': 'pdf'})
            if c:
                extra[f'{md}/{santo}/visperas1/{cl}'] = c
        primeras_pdf.append(m['t'])
    print('primeras vísperas del PDF: ' + (', '.join(primeras_pdf) or 'ninguna'),
          flush=True)

    # De los comunes, las segundas lecturas que la fuente da como variantes
    # son otras tantas lecturas a elegir: un común ofrece varias, y quien
    # reza escoge. (El Común de la Virgen, dos.)
    otras_lecturas = {}
    for k, v in comunes.items():
        if k.rsplit('/', 1)[-1] != 'lectura2' or not v.get('variantes'):
            continue
        otras = [ls for ls in opciones_distintas(
            [(x['lineas'], x['testigos']) for x in v['variantes']])
            if incipit(ls) != incipit(v['lineas'])]
        if otras:
            otras_lecturas[k] = [{'r': v['rotulo'], 'l': ls} for ls in otras]

    # Las antífonas que vinieron del PDF traen escrita la marca «(T. P.
    # Aleluya.)»: fuera de Pascua se quita, y en Pascua se dice.
    for k, ent in antifonas.items():
        if 'ap' in ent:
            continue
        ap = [TP.sub(' Aleluya.', a) if TP.search(a) else con_aleluya(a)
              for a in ent['a']]
        ent['a'] = [TP.sub('', a) for a in ent['a']]
        if de_quien(k) in cae_en_pascua and ap != ent['a']:
            ent['ap'] = ap

    # --- lo que da el libro de México, copiado a mano ----------------------
    # Lo que el usuario copió de su libro de horas impreso en México
    # (`libro_mexicano.json`, por slug del calendario) es la misma traducción
    # que la fuente: manda sobre el PDF y sobre el Misal, y no lleva marca.
    # La oración viene como la imprime el libro, «Por nuestro Señor
    # Jesucristo, tu Hijo.», y se completa en cada hora como la escribe la
    # fuente: entera en el Oficio, en Laudes y en Vísperas, y «Por Cristo
    # nuestro Señor» en la Hora intermedia.
    libro_mx = carga('libro_mexicano.json', opcional=True) or {}
    CORTA = 'Por nuestro Señor Jesucristo, tu Hijo.'
    LARGA = ('Por nuestro Señor Jesucristo, tu Hijo, que vive y reina contigo '
             'en la unidad del Espíritu Santo y es Dios, por los siglos de los '
             'siglos.')

    def oracion_en(hora, texto):
        if not texto.endswith(CORTA):
            return {'r': 'ORACION', 'l': [[], [[0, texto]]]}
        cuerpo = texto[:-len(CORTA)].rstrip()
        if hora == 'oficio':
            ls = [[], [[0, f'{cuerpo} {LARGA}']], [[0, 'Amén']]]
        elif hora in ('laudes', 'visperas'):
            ls = [[], [[0, f'{cuerpo} {LARGA} Amén']]]
        else:
            ls = [[], [[0, f'{cuerpo} Por Cristo nuestro Señor.']],
                  [[0, 'Amén.']]]
        return {'r': 'ORACION', 'l': ls}

    del_libro_mx = []                       # (celebración, secciones)
    mx_puestas = set()                      # (celebración, hora/sección)
    for slug, ent in libro_mx.items():
        santo = santo_de_slug.get(slug)
        if slug.startswith('_') or not santo:
            continue
        fm = re.match(r'st_(\d\d)(\d\d)_', slug)
        md = f'{fm[1]}-{fm[2]}' if fm else 'movil'
        if md not in casillas[santo] and casillas[santo]:
            md = casillas[santo].most_common(1)[0][0]
        # el común, si el libro lo dice («Del Común de pastores: para un
        # santo presbítero», donde el tomo español decía «misioneros»)
        lista = comunes_del_pdf(ent.get('comun'), titulos[slug]['t'],
                                nombres_comunes)
        if lista:
            comun_de_santo[santo] = lista
        puestas = []
        for k, p in ent['piezas'].items():
            if k == 'oracion':
                # en las horas mayores siempre; en la intermedia, donde ya la
                # tenía la celebración (las fiestas)
                for h in HORAS_ORACION:
                    kh = f'{md}/{santo}/{h}/oracion'
                    if h in HORAS_PDF or kh in extra or kh in santoral:
                        extra[kh] = oracion_en(h, p)
                        puestas.append(f'{h}/oracion')
            elif 'ant' in p:
                # el cántico evangélico: el libro da la antífona y el
                # cántico es el de la fuente
                c = cantico_con(k.split('/')[0], p['ant'])
                c.pop('f', None)
                extra[f'{md}/{santo}/{k}'] = c
                puestas.append(k)
            else:
                extra[f'{md}/{santo}/{k}'] = {'r': p['r'], 'l': p['l']}
                puestas.append(k)
        del_libro_mx.append((ent.get('titulo') or titulos[slug]['t'], puestas))
        mx_puestas.update((titulos[slug]['t'], k) for k in puestas)

    # Lo que cambia en Pascua, del santoral y de los comunes. Los comunes se
    # rezan en cualquier tiempo; un santo, sólo en el suyo.
    santoral_app = dict(poda(santoral), **extra)
    # Una pieza que dice «como en las Laudes» es la de Laudes: la oración del
    # Oficio de san Pedro Canisio lo dice, y en su conmemoración salía eso.
    for k, v in list(santoral_app.items()):
        texto = ' '.join(t for ln in v['l'] for _, t in ln).strip()
        laudes = re.sub(r'/[^/]+/([^/]+)$', r'/laudes/\1', k)
        if (re.fullmatch(r'como en (las )?laudes\.?', texto, re.I)
                and laudes in santoral_app and laudes != k):
            santoral_app[k] = santoral_app[laudes]
    # lo de la fuente y, donde no dio nada, lo del tomo IV
    comunes_app = dict(poda(comunes), **comunes_tomo)
    santoral_pascua, cuenta_sp = formas_del_tiempo(
        santoral, santoral_app,
        lambda k: de_quien(k) in cae_en_pascua,
        lambda k: de_quien(k) in cae_fuera)
    comunes_pascua, cuenta_cp = formas_del_tiempo(
        comunes, comunes_app, lambda k: True, lambda k: True)
    # Las preces de Vísperas del Común de mártires, de corrido; y las de quien
    # las toma de él, que se reconocen por su invitación.
    invitaciones = {invitacion_de(c['l']) for k, c in comunes_app.items()
                    if k.split('/')[0] in COMUNES_DE_MARTIRES
                    and k.endswith('/visperas/preces')}
    for tabla in (comunes_app, comunes_pascua, santoral_app, santoral_pascua):
        for k, c in tabla.items():
            if k.endswith('/preces') and invitacion_de(c['l']) in invitaciones:
                c['l'] = de_corrido(c['l'])

    # El ciclo dominical: de las antífonas evangélicas que cambian con el
    # ciclo A, B o C, sólo los ciclos cuyo texto no es el que ya guarda
    # `tiempo`.
    tiempo_ciclo = {}
    for k, por_ciclo in (carga('ciclo.json', opcional=True) or {}).items():
        canonico = (tiempo.get(k) or {}).get('lineas')
        otros = {c: {'r': v['rotulo'] or (tiempo.get(k) or {}).get('rotulo'),
                     'l': v['lineas']}
                 for c, v in por_ciclo.items() if v['lineas'] != canonico}
        if otros:
            tiempo_ciclo[k] = otros

    # Del 7 al 12 de enero los himnos son los de la Epifanía, los mismos todos
    # los días; al 12 (que la fuente no publicó nunca como feria) y a las
    # vísperas del 11 les faltaban, y esas horas salían sin himno. Se toman
    # del que llevan los otros días de esa semana.
    tiempo_app = dict(poda(tiempo), **tiempo_extra)
    EPIFANIA = [f'Navidad/@/{n} de enero' for n in range(7, 13)]
    for hora in ('oficio', 'laudes', 'tercia', 'sexta', 'nona', 'visperas'):
        hay = Counter(json.dumps(tiempo_app[f'{k}/{hora}/himno'], ensure_ascii=False)
                      for k in EPIFANIA if f'{k}/{hora}/himno' in tiempo_app)
        if not hay:
            continue
        himno = json.loads(max(hay.items(), key=lambda par: (par[1], par[0]))[0])
        for k in EPIFANIA:
            if (f'{k}/{hora}/himno' not in tiempo_app
                    and any(x.startswith(f'{k}/{hora}/') for x in tiempo_app)):
                tiempo_app[f'{k}/{hora}/himno'] = himno

    # El domingo que la fuente no rezó nunca (el IX) tiene ya lo suyo —del
    # PDF y la oración de la fuente—; lo del salterio se toma de un domingo
    # de la misma semana del salterio que sí rezó (el XIII, semana I): el
    # invitatorio, los himnos, la salmodia, las lecturas breves, las preces,
    # la Hora intermedia. Y las vísperas del sábado anterior, que en la
    # fuente eran las primeras de la Trinidad o del Corpus, son las primeras
    # de un sábado de esa misma semana, con la antífona del Magníficat y la
    # oración del domingo que entra.
    PROPIO_DEL_DOMINGO = ('oracion', 'cantico_evangelico', 'lectura1',
                          'responsorio', 'lectura2', 'responsorio2')
    for n in sorted(domingos_pdf):
        m = next((m for m in range(2, 34) if m != n and (m - n) % 4 == 0
                  and f'Ordinario/{m}/0/laudes/oracion' in tiempo_app), None)
        if m is None:
            continue
        for base_n, base_m, solo in ((f'Ordinario/{n}/0/', f'Ordinario/{m}/0/', None),
                                     (f'Ordinario/{n - 1}/6/', f'Ordinario/{m - 1}/6/',
                                      'visperas/')):
            sab = solo is not None
            oracion_dom = tiempo_app.get(f'Ordinario/{n}/0/laudes/oracion')
            if sab:
                # el sábado sólo si sus vísperas no son ya las del domingo (lo
                # que dice la fuente, no lo que se acaba de poner)
                actual = tiempo.get(base_n + 'visperas/oracion')
                if actual and oracion_dom and actual['lineas'] == oracion_dom['l']:
                    continue
            for k, v in list(tiempo_app.items()):
                if not k.startswith(base_m):
                    continue
                resto = k[len(base_m):]
                hora, cl = resto.split('/', 1)
                if sab and hora != 'visperas':
                    continue
                if cl in PROPIO_DEL_DOMINGO and hora != 'completas':
                    continue
                # las Completas, siempre: las del domingo son las mismas todas
                # las semanas, y lo que hubiera en la casilla era de otro día
                if sab or hora == 'completas' or base_n + resto not in tiempo_app:
                    tiempo_app[base_n + resto] = v
            if sab:
                if oracion_dom:
                    tiempo_app[base_n + 'visperas/oracion'] = oracion_dom
                kc = base_n + 'visperas/cantico_evangelico'
                if kc in tiempo_extra:
                    tiempo_app[kc] = tiempo_extra[kc]
            else:
                # la oración del domingo también en la Hora intermedia
                for h in ('tercia', 'sexta', 'nona'):
                    if oracion_dom and f'{base_n}{h}/oracion' not in tiempo_app:
                        tiempo_app[f'{base_n}{h}/oracion'] = oracion_dom
    for k, por_ciclo in ciclo_extra.items():
        tiempo_ciclo[k] = por_ciclo

    # El Oficio trae el invitatorio en dos casillas, según la forma con que
    # la fuente lo escribió cada año («Si ésta es la primera oración del
    # día» o «Si el Oficio de Lectura es la primera…»), y la app toma la
    # primera. En cinco días dicen antífonas distintas, y una de ellas es la
    # de un año solo: el domingo IV de Adviento salía con la del 24 («Hoy
    # sabréis que vendrá el Señor»), que es la de cuando cae en 24. Manda la
    # que más años dan.
    def antifona(v):
        return next((t for ln in v['lineas'] if ln and ln[0][0]
                     and ln[0][1].strip().startswith('Ant')
                     for t in [''.join(x for _, x in ln)]), None)
    for k in [k for k in tiempo if k.endswith('/oficio/preambulo')]:
        ki = k[:-len('preambulo')] + 'invitatorio'
        if (ki in tiempo and antifona(tiempo[k]) and antifona(tiempo[ki])
                and antifona(tiempo[k]) != antifona(tiempo[ki])
                and tiempo[k]['testigos'] > tiempo[ki]['testigos']):
            tiempo_app[ki] = tiempo_app[k]

    libro = {
        'orden': carga('orden.json'),
        'comun_de': comun_de_santo,
        'rotulo_comun': rotulo_comun,
        'ordinario': poda(ordinario),
        'salterio': poda(salterio),
        'tiempo': tiempo_app,
        'tiempo_anio': tiempo_anio,
        'tiempo_ciclo': tiempo_ciclo,
        'santoral': santoral_app,
        'santoral_pascua': santoral_pascua,
        'santoral_anio': santoral_anio,
        'comunes': comunes_app,
        'comunes_pascua': comunes_pascua,
        'otros_himnos': otros_himnos,
        'himnos_completas': himnos_completas,
        'himnos_intermedia': pools_intermedia,
        'intermedia': hora_intermedia,
        'antifonas_finales': antifonas_finales,
        'antifonas': antifonas,
        'otras_lecturas': otras_lecturas,
    }
    # El Te Deum lo pone la app por la rúbrica (PNLH 68) y no por lo que la
    # fuente imprimió cada día, que se lo saltaba en san José, la Anunciación
    # o un domingo del tiempo ordinario que casi nunca cae como tal. El texto
    # es el que la fuente da las más de las veces.
    te_deum = Counter(json.dumps(v, ensure_ascii=False)
                      for t in (tiempo_app, santoral_app)
                      for k, v in t.items() if k.endswith('/oficio/himno2'))
    if te_deum:
        libro['ordinario']['@/oficio/te_deum'] = json.loads(
            max(te_deum.items(), key=lambda par: (par[1], par[0]))[0])
    # Y la oración de las Completas «después de las segundas vísperas de las
    # solemnidades que no coinciden en domingo: Visita, Señor, esta
    # habitación…» (tomo III, Completas del domingo II), que la del domingo
    # habla de la resurrección. La fuente la da en Navidad, la Epifanía…
    visita = Counter(json.dumps(v, ensure_ascii=False)
                     for t in (tiempo_app, santoral_app)
                     for k, v in t.items() if k.endswith('/completas/oracion')
                     and 'Visita, Señor, esta habitación' in json.dumps(
                         v, ensure_ascii=False))
    if visita:
        libro['ordinario']['@/completas/oracion_solemnidad'] = json.loads(
            max(visita.items(), key=lambda par: (par[1], par[0]))[0])
    sin_nombre_del_papa(libro)
    nr = rubricas_del_invitatorio(libro)
    ruta_libro = os.path.join(APP, 'horas.json')
    erratas.aplica('horas.json', libro)
    with open(ruta_libro, 'w', encoding='utf-8') as f:
        json.dump(libro, f, ensure_ascii=False, separators=(',', ':'))

    ruta_dias = os.path.join(APP, 'horas_dias.json')
    salida_dias = {'rango': civil['rango'], 'dias': dias}
    erratas.aplica('horas_dias.json', salida_dias)
    with open(ruta_dias, 'w', encoding='utf-8') as f:
        json.dump(salida_dias, f,
                  ensure_ascii=False, separators=(',', ':'))

    # El teléfono no se entera de que los textos han cambiado por arte de
    # magia: su service worker guarda la app entera en caché, y lo que le
    # obliga a tirarla es la firma de `datos/version.js`, que la escribe
    # `src/15_app_data.py` sobre todo lo que hay en `app/datos/`. Si las
    # horas se rehacen después de aquélla, la firma se queda vieja y el
    # teléfono sigue rezando con los textos de antes. Así que se refresca
    # con la misma fórmula, y da igual cuál de las dos corra última.
    refresca_version()

    mb1 = os.path.getsize(ruta_libro) / 1e6
    mb2 = os.path.getsize(ruta_dias) / 1e6
    casillas = sum(len(libro[k]) for k in
                   ('ordinario', 'salterio', 'tiempo', 'santoral', 'comunes'))
    print(f'horas.json       {mb1:6.1f} MB  ({casillas} casillas, '
          f'{nr} rúbricas del invitatorio recoloreadas)')
    print(f'lectura bíblica del Oficio: {len(biblicas)} propias de verdad, '
          f'{len(sobran)} eran la del tiempo')
    print(f'horas_dias.json  {mb2:6.1f} MB  ({len(dias)} fechas)')

    with open(QA, 'w', encoding='utf-8') as f:
        f.write('Fase 4 — el libro de horas empaquetado para la app\n')
        f.write('=' * 58 + '\n\n')
        f.write(f'horas.json       {mb1:6.1f} MB\n')
        f.write(f'horas_dias.json  {mb2:6.1f} MB  {len(dias)} fechas\n\n')
        for k in ('ordinario', 'salterio', 'tiempo', 'santoral', 'comunes'):
            f.write(f'{len(libro[k]):8d}  casillas en {k}\n')
        f.write(f'{len(comun_de_santo):8d}  santos con común conocido\n')
        f.write(f'{len(tiempo_anio):8d}  lecturas del Oficio con texto propio '
                f'del otro año del ciclo bienal\n')
        f.write(f'{len(por_anios_qa):8d}  celebraciones con la lectura del '
                f'Oficio por años (santoral_anio)\n')
        for linea in por_anios_qa:
            f.write(f'          {linea}\n')
        f.write(f'{len(de_misal):8d}  celebraciones del calendario de México '
                f'sin oficio en ninguna parte: con su común y la colecta del '
                f'Misal mexicano\n')
        for t, lista in de_misal:
            f.write(f'          {t}  ->  {", ".join(lista) or "(sin común)"}\n')
        f.write(f'{len(del_libro_mx):8d}  celebraciones con textos copiados del '
                f'libro de horas de México (libro_mexicano.json)\n')
        for t, puestas in del_libro_mx:
            f.write(f'          {t}  ->  {", ".join(puestas)}\n')
        f.write(f'{len(tiempo_ciclo):8d}  antífonas evangélicas del domingo '
                f'con texto propio de otro ciclo (A, B, C)\n')
        f.write(f'{cuentas["con casilla por fecha"]:8d}  fechas que van por '
                f'fecha (17-24 de diciembre, octava de Navidad, 2 de enero al '
                f'Bautismo)\n')
        f.write(f'{len(santoral_pascua):8d}  piezas del santoral con su forma '
                f'de Pascua: ' + ', '.join(f'{n} {k}' for k, n in
                                           sorted(cuenta_sp.items())) + '\n')
        f.write(f'{len(comunes_pascua):8d}  piezas de los comunes con su forma '
                f'de Pascua: ' + ', '.join(f'{n} {k}' for k, n in
                                           sorted(cuenta_cp.items())) + '\n')
        f.write(f'{sum(1 for v in antifonas.values() if "ap" in v):8d}  '
                f'salmodias con antífonas propias en su forma de Pascua\n')
        f.write(f'{len(hora_intermedia["dia"]):8d}  días del salterio con la '
                f'salmodia del día de la Hora intermedia; complementaria de '
                f'{", ".join(sorted(hora_intermedia["comp"]))}\n')
        for r in raros_intermedia:
            f.write(f'          ? {r}\n')
        f.write(f'{len(pools_intermedia):8d}  juegos de himnos de la Hora '
                f'intermedia:\n')
        for g, xs in sorted(pools_intermedia.items()):
            f.write(f'          {g}: ' + ' | '.join(
                incipit(x['l'], 5) for x in xs) + '\n')
        f.write(f'{len(santo_de_slug):8d}  celebraciones del calendario con '
                f'textos ({n_aprendidos} aprendidas del volcado, '
                f'{len(santo_de_slug) - n_aprendidos} por el nombre)\n')
        f.write('\nCómo se resolvió cada fecha\n' + '-' * 44 + '\n')
        for k, v in sorted(cuentas.items()):
            f.write(f'{v:8d}  {k}\n')
        f.write('\nDías del leccionario cuyas coordenadas se aprendieron '
                f'del volcado: {len(aprendido)}\n')
        f.write('\nCelebraciones del calendario -> casillas del santoral\n'
                + '-' * 44 + '\n')
        for sl, santo in sorted(santo_de_slug.items(),
                                key=lambda x: titulos[x[0]]['t']):
            f.write(f'  {titulos[sl]["t"]}  ->  {santo}\n')
        if sin_textos:
            f.write('\nSe celebran, pero la fuente no dio nunca sus textos '
                    '(el oficio sale de la feria)\n' + '-' * 44 + '\n')
            for t, n in sin_textos.most_common():
                f.write(f'{n:8d}  {t}\n')
        if avisos:
            f.write(f'\nAvisos: {len(avisos)}\n' + '-' * 44 + '\n')
            for a in avisos[:200]:
                f.write(a + '\n')
    print(f'\nQA en {QA}')

    escribe_informe_pdf(desde_pdf, rellenos, resenas_pdf, sin_textos,
                        santo_de_slug, titulos, santoral, comunes,
                        comun_de_santo, casillas_de(santoral), entrada_pdf,
                        hallados, extra, sal_pdf, sal_choque, sal_falta,
                        mx_puestas, sal_de_mas)
    with open(INFORME, 'a', encoding='utf-8') as f:
        f.write('\n7. Las ferias de Navidad que van por fecha y la fuente no '
                'publicó nunca\n' + '-' * 60 + '\n'
                'Del tomo I: el 2 de enero, el 6 y el 7 antes de una Epifanía '
                'en domingo, el 12\n(sábado después de la Epifanía) y las '
                'vísperas del 11. Antes de usar un texto\nse buscó en la '
                'fuente.\n\n')
        de_pdf = [k for k, donde in ferias_pdf if not donde]
        f.write(f'   Del PDF ({len(de_pdf)}):\n')
        for k in de_pdf:
            f.write(f'     {k}\n')
        hall = [(k, d) for k, d in ferias_pdf if d]
        f.write(f'\n   Halladas en la fuente ({len(hall)}):\n')
        for k, d in hall:
            f.write(f'     {k}  ←  {d}\n')
        f.write('\n8. Los comunes, completados con el tomo IV\n' + '-' * 60
                + '\nLo que la fuente no da de cada común y el tomo sí: la '
                'salmodia, las lecturas\ndel Oficio, las antífonas del '
                'Benedictus y del Magníficat, la lectura breve de\nla Hora '
                'intermedia… Cada texto se buscó antes en la fuente; «PDF» es '
                'que no\nestaba y va con la letra española.\n\n')
        de_pdf = [k for k, d in del_tomo if d == 'PDF']
        f.write(f'   Del PDF ({len(de_pdf)}):\n')
        for k in de_pdf:
            f.write(f'     {k}\n')
        otros = [(k, d) for k, d in del_tomo if d != 'PDF']
        f.write(f'\n   Halladas en la fuente o tomadas de su común '
                f'({len(otros)}):\n')
        for k, d in otros:
            f.write(f'     {k}  ←  {d}\n')
        f.write(f'\n   Celebraciones de la fuente cuyo común no decía la '
                f'cabecera y dice el tomo ({len(comunes_del_tomo_pdf)}):\n')
        for t, lista in comunes_del_tomo_pdf:
            f.write(f'     {t}  →  {", ".join(lista)}\n')


def casillas_de(santoral):
    c = defaultdict(Counter)
    for k in santoral:
        md, santo = k.split('/', 2)[:2]
        c[santo][md] += 1
    return c


INFORME = os.path.join(RAIZ, 'Breviarium', 'datos', 'pdf_usado.txt')
NOMBRE_SECCION = {
    'oficio/lectura2': 'segunda lectura', 'oficio/responsorio2': 'responsorio',
    'oficio/oracion': 'oración', 'laudes/oracion': 'oración de Laudes',
    'visperas/oracion': 'oración de Vísperas',
    'laudes/cantico_evangelico': 'antífona del Benedictus',
    'visperas/cantico_evangelico': 'antífona del Magníficat',
    'laudes/himno': 'himno de Laudes', 'visperas/himno': 'himno de Vísperas',
    'oficio/himno': 'himno del Oficio', 'laudes/lectura_breve':
    'lectura breve de Laudes', 'visperas/lectura_breve':
    'lectura breve de Vísperas', 'laudes/preces': 'preces de Laudes',
    'visperas/preces': 'preces de Vísperas', 'oficio/lectura1':
    'primera lectura', 'laudes/responsorio_breve': 'responsorio breve de '
    'Laudes', 'visperas/responsorio_breve': 'responsorio breve de Vísperas',
}


CITA = re.compile(r'(?:Cf\.\s*)?(?:[1-3]\s?)?[A-ZÁÉÍÓÚ][a-záéíóúñ]{0,6}\.?\s*'
                  r'\d+\s*,\s*\d+[a-z]?(?:[\s\d,.;:–\-a-zA-Záéíóú]*\d[a-z]?)?')


def cita_de(rotulo, lineas):
    """La cita bíblica de una pieza: en el rótulo («RESPONSORIO Mt 5, 3-4»),
    o en sus primeras líneas («De la carta a los Romanos 8, 28-30»)."""
    for t in [rotulo or ''] + [''.join(s for _, s in ln) for ln in lineas[:4]]:
        m = re.search(r'(?:[1-3]\s?)?[A-Za-zÁÉÍÓÚáéíóúñ]+\.?\s*\d+\s*,\s*\d+'
                      r'[\d\s,.;:abc\-–]*(?:\s?[1-3]?\s?[A-Z][a-z]{0,3}\s?\d+\s*,'
                      r'[\d\s,.;:abc\-–]*)*', t)
        if m:
            return m.group(0).strip(' .;,')[:60]
    return None


def numeros(cita):
    """Los números de una cita sin el del libro («1 Co 15, 9» -> 15, 9):
    así «1Co», «1 Co» y «Co» no cuentan como citas distintas."""
    trozos = re.split(r';', cita or '')
    out = []
    for t in trozos:
        m = re.search(r'\d+\s*,\s*\d+.*$', t)
        if m:
            out += re.findall(r'\d+', m.group(0))
    return tuple(out)


def autor_de(lineas):
    """La primera línea de una lectura no bíblica: «De una carta de san
    Bruno, presbítero, a sus hijos cartujos»."""
    for ln in lineas[:4]:
        t = ''.join(s for c, s in ln if not c).strip()
        if t:
            return t[:90]
    return None


def escribe_informe_pdf(desde_pdf, rellenos, resenas_pdf, sin_textos,
                        santo_de_slug, titulos, santoral, comunes,
                        comun_de_santo, casillas, entrada_pdf, hallados,
                        extra, sal_pdf=(), sal_choque=(), sal_falta=(),
                        mx_puestas=frozenset(), sal_de_mas=()):
    """El informe para quien reza: qué se tomó de los PDF (la traducción
    española), qué sigue sin textos en ninguna parte, y en qué difieren los
    PDF de la fuente en los santos que tienen los dos."""
    def plano(lineas):
        return clave(' '.join(''.join(s for _, s in ln) for ln in lineas))

    cotejo = []
    for slug, santo in sorted(santo_de_slug.items(),
                              key=lambda x: (x[0][3:7], x[0])):
        fm = re.match(r'st_(\d\d)(\d\d)_', slug)
        if not fm:
            continue
        md = f'{fm[1]}-{fm[2]}'
        e = entrada_pdf(md, titulos[slug]['t'])
        if not e or any(d[2] is e for d in desde_pdf):
            continue
        mds = casillas.get(santo) or {}
        md_s = md if md in mds else (max(mds, key=mds.get) if mds else md)
        notas = []
        for k, p in sorted(e['piezas'].items()):
            if k.split('/')[0] not in ('oficio', 'laudes', 'visperas') \
                    or k not in NOMBRE_SECCION:
                continue
            propio = santoral.get(f'{md_s}/{santo}/{k}')
            del_comun = any(f'{c}/{k}' in comunes
                            for c in comun_de_santo.get(santo, []))
            nombre = NOMBRE_SECCION[k]
            cl = k.split('/')[1]
            if not propio:
                notas.append(f'{nombre}: el PDF la trae propia; la fuente la '
                             + ('toma del común' if del_comun
                                else 'toma de la feria'))
                continue
            # La oración y las preces son el mismo texto en dos traducciones
            # (la española y la mexicana del Misal): no se cotejan, porque
            # saldrían todas «distintas» sin serlo. Se coteja lo que se puede
            # comparar sin traducción de por medio: las citas, el autor de la
            # lectura, y el comienzo de antífonas e himnos.
            if cl in ('oracion', 'preces'):
                continue
            if cl in ('lectura1', 'lectura_breve', 'responsorio',
                      'responsorio2', 'responsorio_breve'):
                a = cita_de(p.get('r'), p.get('l') or [])
                b = cita_de(propio.get('rotulo'), propio['lineas'])
                if a and b and numeros(a) != numeros(b):
                    notas.append(f'{nombre}: cita distinta — PDF «{a}», '
                                 f'fuente «{b}»')
            elif cl == 'lectura2':
                a, b = autor_de(p['l']), autor_de(propio['lineas'])
                if a and b and difflib.SequenceMatcher(
                        None, clave(a)[:60], clave(b)[:60]).ratio() < 0.6:
                    notas.append(f'{nombre}: otra lectura — PDF «{a}», '
                                 f'fuente «{b}»')
            elif cl == 'cantico_evangelico':
                a = p['ant'][0]
                b = next((''.join(s for _, s in ln[1:])
                          for ln in propio['lineas'] if es_antifona(ln)), '')
                if a and b and difflib.SequenceMatcher(
                        None, clave(a), clave(b)).ratio() < 0.5:
                    notas.append(f'{nombre}: otra antífona — PDF «{a}», '
                                 f'fuente «{b.strip()}»')
            elif cl == 'himno':
                a, b = incipit(p['l'], 5), incipit(propio['lineas'], 5)
                if a and b and a != b:
                    notas.append(f'{nombre}: otro himno — PDF «{a}…», '
                                 f'fuente «{b}…»')
        if notas:
            cotejo.append((titulos[slug]['t'], md, notas))

    with open(INFORME, 'w', encoding='utf-8') as f:
        f.write('Lo que se tomó de los PDF del Breviarium\n')
        f.write('=' * 60 + '\n\n')
        f.write('La fuente de los textos es liturgiadelashoras.github.io, en la\n'
                'traducción de México. Lo que sigue no estaba en ninguno de sus\n'
                'años y se tomó de los cuatro tomos en PDF, que traen la\n'
                'traducción de la Conferencia Episcopal Española. En la app esos\n'
                'textos llevan la marca «f: pdf».\n\n')
        en_fuente = defaultdict(dict)
        for t, k, donde in hallados:
            en_fuente[t][k] = donde
        f.write(f'1. Celebraciones que la fuente no publicó nunca: '
                f'{len(desde_pdf)}\n' + '-' * 60 + '\n'
                'De cada texto del PDF se buscó primero si estaba en la fuente\n'
                '(en otro día, en un común, en otro año): lo que se halló va\n'
                'con la traducción de la fuente; lo demás, con la del PDF.\n\n')
        for t, g, e, lista in sorted(desde_pdf,
                                     key=lambda x: x[2]['md'] or 'movil'):
            ks = [k for k in sorted(e['piezas'])
                  if k.split('/')[0] in ('oficio', 'laudes', 'visperas')
                  and k in NOMBRE_SECCION]
            # la oración es una sola: se nombra una vez
            if 'oficio/oracion' in ks:
                ks = [k for k in ks if k not in ('laudes/oracion',
                                                 'visperas/oracion')]
            # lo copiado del libro de México ya no es del PDF
            de_mx = [NOMBRE_SECCION[k] for k in ks if (t, k) in mx_puestas]
            ks = [k for k in ks if (t, k) not in mx_puestas]
            resena_pdf = e.get('resena') and (t, 'oficio/resena') not in mx_puestas
            if e.get('resena') and not resena_pdf:
                de_mx.append('reseña')
            de_pdf = [NOMBRE_SECCION[k] for k in ks if k not in en_fuente[t]]
            de_fte = [NOMBRE_SECCION[k] for k in ks if k in en_fuente[t]]
            d, m = (e['md'][3:], e['md'][:2]) if e['md'] else ('móvil', '-')
            f.write(f'{d}/{m}  {t} ({g.lower()})\n')
            if de_pdf or resena_pdf:
                f.write(f'        del PDF: '
                        f'{", ".join(de_pdf + ["reseña"] * bool(resena_pdf))}\n')
            if de_mx:
                f.write(f'        del libro de México: {", ".join(de_mx)}\n')
            if de_fte:
                f.write(f'        hallado en la fuente: {", ".join(de_fte)}\n')
            f.write(f'        común: {e.get("comun") or "—"}'
                    f'{"  →  " + ", ".join(lista) if lista else "  →  (ninguno de los que hay: lo demás, de la feria)"}\n')
        f.write(f'\n2. Santos con textos de la fuente a los que les faltaba '
                f'algo: {len(rellenos)}\n' + '-' * 60 + '\n')
        for t, k in rellenos:
            f.write(f'  {t}: {NOMBRE_SECCION.get(k, k)}'
                    f'{" (hallado en la fuente: " + en_fuente[t][k] + ")" if k in en_fuente[t] else " (del PDF)"}\n')
        f.write(f'\n   Textos del PDF que ya estaban en la fuente y se usan '
                f'con su traducción: {len(hallados)}\n')
        for t, k, donde in hallados:
            f.write(f'     {t} — {NOMBRE_SECCION.get(k, k)}  ←  {donde}\n')
        f.write(f'\n3. Reseñas biográficas tomadas del PDF: {len(resenas_pdf)}\n'
                + '-' * 60 + '\n')
        for t in resenas_pdf:
            f.write(f'  {t}\n')
        f.write('\n4. Se celebran, y no hay textos ni en la fuente ni en los '
                'PDF\n' + '-' * 60 + '\n')
        for t, n in sin_textos.most_common():
            f.write(f'  {t}\n')
        f.write('\n5. La salmodia: la rúbrica que el PDF escribe y la fuente '
                'calla\n' + '-' * 60 + '\n'
                'La fuente publica el día armado y no dice de dónde toma los\n'
                'salmos; los PDF sí. Con esa rúbrica la app ofrece la salmodia\n'
                'que el libro señala —los salmos los pone la fuente, en su\n'
                'traducción— y, al lado, la del día.\n\n')
        HORA_N = {'oficio': 'Oficio', 'laudes': 'Laudes',
                  'visperas': 'Vísperas'}
        for t, hora, nuevo, donde in sal_pdf:
            f.write(f'  {t} — {HORA_N.get(hora, hora)}: '
                    f'{"antífonas del PDF, " if nuevo else ""}salmos '
                    f'{"propios" if donde == "propios" else "de " + str(donde)}\n')
        if sal_choque:
            f.write(f'\n   Donde el PDF y lo medido en la fuente no dicen lo '
                    f'mismo (manda la fuente): {len(sal_choque)}\n')
            for t, hora, medido, pdf in sal_choque:
                f.write(f'     {t} — {HORA_N.get(hora, hora)}: fuente '
                        f'«{medido}», PDF «{pdf}»\n')
        if sal_falta:
            f.write(f'\n   El PDF escribe los salmos enteros y la fuente no '
                    f'los dio nunca: se reza la salmodia del día con las '
                    f'antífonas de la celebración ({len(sal_falta)})\n')
            for t, hora, titulos_sal in sal_falta:
                f.write(f'     {t} — {HORA_N.get(hora, hora)}: '
                        f'{titulos_sal}\n')
        if sal_de_mas:
            f.write(f'\n   El PDF trae el oficio de un grado que en México no '
                    f'tiene: sus antífonas no se ponen, y la memoria reza la '
                    f'salmodia del día ({len(sal_de_mas)})\n')
            for t, hora, del_pdf, mx in sal_de_mas:
                f.write(f'     {t} — {HORA_N.get(hora, hora)}: en el PDF '
                        f'{del_pdf.lower()}, en México {mx.lower()}\n')
        f.write('\n6. Cotejo PDF / fuente en los santos que tienen los dos\n'
                + '-' * 60 + '\n'
                'Aquí no se cambió nada: manda la fuente. Sólo se apunta.\n\n')
        for t, md, notas in cotejo:
            f.write(f'{md[3:]}/{md[:2]}  {t}\n')
            for n in notas:
                f.write(f'        · {n}\n')
    print(f'Informe de lo tomado del PDF en {INFORME}')


if __name__ == '__main__':
    main()
