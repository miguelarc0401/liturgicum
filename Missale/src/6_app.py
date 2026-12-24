# -*- coding: utf-8 -*-
"""Fase 6 — la misa castellana, empaquetada para la app.

La fase 5 dejó en `Missale/datos/libro/misa.json` **la decisión y no el
texto**: por cada clave del leccionario dice, ranura por ranura, de qué
celebración, de qué suelto, de qué común o de qué formulario latino sale su
texto, por qué camino se decidió y con cuántos testigos. Esta fase no decide
nada: **dereferencia**. Va a buscar cada texto donde la decisión dice que
está y lo deja en `app/datos/` en la forma en que lo lee un programa.

    Missale/datos/libro/misa.json   ─┐
    Missale/datos/libro/propios_es.json
    Missale/datos/libro/sueltos_es.json
    Missale/datos/libro/pericopas_es.json
    Missale/datos/libro/prefacios_propios_es.json
    Missale/datos/libro/dias_es.json  ├─→  app/datos/misa.json
    Missale/datos/misal_latino.json   │    app/datos/lecturas_es.json
    Missale/datos/prefacios_es.json   │    app/datos/misal_latino.json
    Missale/datos/ordinario_es.json  ─┘    app/datos/prefacios.json
                                           app/datos/ordinario.json
    y el informe:  Missale/datos/app_qa.txt

Cinco cosas que esta fase hace y conviene saber por qué.

**1. Desarma la perícopa impresa.** El misalito imprime una lectura como un
bloque corrido que lleva dentro cuatro cosas distintas: el sumario (unas
veces entre corchetes y otras a pelo), la fórmula con su cita («Del santo
Evangelio según san Lucas 21, 25-28. 34-36»), el cuerpo, y el cierre con la
respuesta del pueblo («Palabra de Dios. R/. Te alabamos, Señor.»). La app
necesita las cuatro por separado, como ya las tiene del leccionario latino,
así que se separan aquí —no en la fase 4, que guarda lo que la fuente
imprimió— y el informe cuenta cuántas veces salió cada una.

El cierre hay que buscarlo en el texto **ya juntado**, no en el último
renglón: la fuente parte «Palabra / de Dios.» entre dos renglones 181 veces,
y mirando sólo el último no se encuentra.

**2. El latín no se copia dos veces.** Los 575 formularios del Misal latino
van en `misal_latino.json` **por su propio nombre**, y `misa.json` sólo
guarda el puntero (`la`). Son 451 unidades para 1 051 claves del
leccionario: copiarlo por clave multiplicaría por dos el fichero sin añadir
una palabra.

**3. Los prefacios 33 a 82 no se repiten.** El Ordo latino numera del 1 al
146, y del 33 al 82 lo que numera **son los cincuenta prefacios**, que ya
van en `prefacios.json` con su pareja castellana. Así que esas cincuenta
entradas de `ordinario.json` llevan el puntero (`pref`) y no el texto.

**4. La rúbrica latina se reconoce por el acento.** El Ordinario de México
marca sus rúbricas en rojo y la fase 2 lo guardó; el Misal latino lo leyó
con `pdftotext`, que no guarda color. Pero el Misal tiene su propia marca, y
es tipográfica: **imprime acentuado lo que se reza** —para recitarlo— y sin
acentuar la rúbrica. Medido contra el rojo que el PDF latino sí trae
(0xff0000), la regla acierta en las 2 219 líneas del Ordo en que el color y
el acento dicen lo mismo, y de las que discrepan **la razón es el color, no
el acento**: el PDF deja en negro la mitad de sus rúbricas (393 líneas
negras sin acento, todas rúbricas: «1. Populo congregato, sacerdos cum
ministris ad altare accedit»). Las excepciones de verdad son las respuestas
breves que no llevan acento, que son siete y van en la tabla
`REZADAS_SIN_ACENTO`, con su prueba al lado.

**5. Recorta el apéndice que la fase 1 le pegó al Ordo.** Las veinte
bendiciones solemnes y las veintiocho oraciones sobre el pueblo del
«APPENDIX AD ORDINEM MISSÆ» están pegadas al final de las rúbricas 1 a 28
del Ordo, cada una a la rúbrica de su mismo número: la rúbrica 1 —«Populo
congregato»— trae detrás la bendición solemne de Adviento. Son 515 renglones
en 29 rúbricas, y sin quitarlos la app enseñaría la bendición de Adviento en
medio del rito de entrada. El recorte está probado por igualdad de texto
contra `bendiciones` y `super_populum`, que es donde la fase 1 **sí** las
guardó bien, de modo que no se pierde nada; y queda nombrado en el informe
como lo que es: un defecto de la fase 1 que ésta rodea.

    python Missale/src/6_app.py

Necesita las fases 1, 2, 3, 4 y 5 corridas. Vuelve a firmar
`app/datos/version.js` con la fórmula de `src/15_app_data.py`, para que el
service worker del teléfono tire su caché.
"""

import json
import os
import re
import sys
import unicodedata
import zlib
from collections import Counter, OrderedDict, defaultdict

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import misal
from misal import DATOS, LIBRO, RAIZ, Informe
# la fe de erratas de la app (src/erratas.py): lo corregido a mano en el
# texto se vuelve a poner cada vez que se rehace la misa
sys.path.append(os.path.join(RAIZ, 'src'))
import erratas  # noqa: E402

APP = os.path.join(RAIZ, 'app', 'datos')
CODIGO_APP = ['index.html', 'app.js', 'piper.js', 'estilos.css',
              'devo-vistas.js', 'devo-vistas.css', 'recorrido.js',
              'recorrido.css', 'parvo.js', 'parvo.css', 'novena.js',
              'novena.css', 'catena.js', 'catena.css', 'kyriale.js',
              'kyriale.css', 'exsurge/exsurge.min.js', 'erratas.js',
              'erratas.css', 'editor-texto.js', 'editor-texto.css',
              'manifest.webmanifest']
QA = os.path.join(DATOS, 'app_qa.txt')

RANURAS = ['entrada', 'colecta', 'ofrendas', 'comunion', 'poscomunion',
           'pueblo']

# El rótulo con que la app encabeza cada lectura. El leccionario latino los
# lleva en latín («LECTIO PRIMA»); en castellano son los que el misalito
# imprime, y los tipos que la fase 4 distinguió.
ROTULO = {
    'primera lectura': 'PRIMERA LECTURA',
    'segunda lectura': 'SEGUNDA LECTURA',
    'tercera lectura': 'TERCERA LECTURA',
    'cuarta lectura': 'CUARTA LECTURA',
    'quinta lectura': 'QUINTA LECTURA',
    'sexta lectura': 'SEXTA LECTURA',
    'septima lectura': 'SÉPTIMA LECTURA',
    'epistola': 'EPÍSTOLA',
    'lectura del Antiguo Testamento': 'LECTURA DEL ANTIGUO TESTAMENTO',
    'lectura del Nuevo Testamento': 'LECTURA DEL NUEVO TESTAMENTO',
    'salmo responsorial': 'SALMO RESPONSORIAL',
    'aleluya': 'ACLAMACIÓN ANTES DEL EVANGELIO',
    'secuencia': 'SECUENCIA',
    'evangelio': 'EVANGELIO',
}

# La clase con que la app pinta cada lectura, la misma que usa
# `lecturas_clementina.json`: el salmo lleva su respuesta intercalada, la
# aclamación no lleva cierre, y la lectura sí.
CLASE = {'salmo responsorial': 'salmo', 'aleluya': 'aleluya',
         'secuencia': 'aleluya'}

# --------------------------------------------------------------------------
# desarmar la perícopa impresa
# --------------------------------------------------------------------------
# La fórmula con su cita, de corrido: «De la primera carta del apóstol san
# Pablo a los corintios 1, 22-25» y detrás el cuerpo, que empieza siempre en
# mayúscula o en comilla («Hermanos:», «En aquel tiempo», «“Habrá señales»).
# La fórmula no lleva cifras —el libro va con su nombre deletreado, «Del
# segundo libro de Samuel»—, y eso es lo que permite cortarla de la cita.
FORMULA_CITA = re.compile(
    r'(?P<f>(?:Del?(?:\s+la)?|Comienza|Lectura|Inicio)\s[^0-9\[\]]{3,110}?)'
    r'[\s.:]+(?P<c>(?:cf\.\s*)?\d[\d\s,.;:–—abcdefghi\-]*?)'
    r'(?=\s+[«“"‘“¿¡\[A-ZÁÉÍÓÚÑ]|$)')

# La misma fórmula con la cita **entre paréntesis**, que es como la escribe
# el sitio cuando la cita cruza de capítulo: «Lectura del libro del Éxodo
# (14, 15—15, 1)». La de arriba exige que detrás de la cita venga una
# mayúscula o el final, y el paréntesis de cierre se lo come.
#
# Va aparte y **sólo se prueba cuando la primera falla**. Ensancharla para
# que admitiera el paréntesis se midió y sale perdiendo: ganaba 25 y perdía
# 28, porque al relajar el separador la fórmula se corta antes de tiempo.
# Como segunda vuelta gana 22 y no pierde ninguna.
FORMULA_PAREN = re.compile(
    r'(?P<f>(?:Del?(?:\s+la)?|Comienza|Lectura|Inicio)\s[^0-9\[\]()]{3,110}?)'
    r'\s*\(\s*(?P<c>(?:cf\.\s*)?\d[\d\s,.;:–—abcdefghi\-]*?)\s*\)')

# El cierre y, detrás, la respuesta del pueblo.
#
# La respuesta viene de dos maneras: con su letra —«R/. Te alabamos,
# Señor.»—, que es como la imprime el misalito, y **con su texto a secas y
# sin espacio delante**, que es como la imprime el sitio: «Palabra de
# Dios.Te alabamos, Señor.». Son 969 lecturas, y sin reconocerla el cuerpo
# acaba con la respuesta dentro y el cierre no se ve; se notó al limpiar las
# piezas, porque entonces el texto del sitio ganó la mayoría en muchas
# perícopas y el recuento de cierres bajó en vez de subir.
RESPUESTA_PUEBLO = (r'(?:R/?\.\s*)?(?:T\.\s*)?'
                    r'(?:Te alabamos,?\s*Señor|Gloria a ti,?\s*Señor Jesús)'
                    r'\s*\.?')
CIERRE = re.compile(
    r'\s*(Palabra de Dios|Palabra del Señor)\s*\.?'
    r'(?:\s*(' + RESPUESTA_PUEBLO + r'|R/?\.[^.]*\.))?\s*$')

# El sumario entre corchetes, que la fuente pone antes de la fórmula.
CORCHETE = re.compile(r'^\s*\[([^\]]*)\]\s*')

# El renglón del salmo que acaba en la respuesta: ahí se corta la estrofa. La
# fuente la marca unas veces con la letra sola («… sus mandamientos. R/.») y
# otras repitiendo el principio de la respuesta («… danos tu salvación. R.
# Aleluya.»), que es lo que hace el misalito con las aclamaciones.
RESPUESTA = re.compile(r'\s*R/?\.\s*(.{0,40}?)\s*$')


def junta(lineas):
    """Los renglones impresos, en un párrafo.

    El guión de final de renglón lo juntó la fase 4 —7 233 palabras—, pero
    nueve perícopas se le escaparon, así que se repite la regla aquí:
    renglón que acaba en guión y el siguiente empieza en minúscula.
    """
    out = ''
    for l in lineas:
        l = l.strip()
        if not l:
            continue
        if out.endswith('-') and l[:1].islower():
            out = out[:-1] + l
        elif out:
            out += ' ' + l
        else:
            out = l
    return re.sub(r'\s+', ' ', out).strip()


def desarma(texto, sumario=None):
    """Una perícopa impresa en sus cuatro partes.

    Devuelve `(sumario, formula, cita, cuerpo, cierre, respuesta)`. Lo que no
    se reconozca se queda en el cuerpo: nunca se tira nada.

    **La fórmula es el ancla, y el sumario es lo que va delante de ella.** La
    fuente imprime el sumario unas veces entre corchetes
    («[Predicamos a Cristo crucificado…] De la primera carta…») y otras a
    pelo («Sean imitadores míos como yo lo soy de Cristo. De la primera
    carta…»), y no hay manera de distinguirlo por sí mismo; pero la fórmula
    sí se reconoce, así que se busca ella y lo de antes es el sumario. Si no
    hay fórmula, el texto se queda entero en el cuerpo.
    """
    t = junta(texto)
    s = formula = cita = None
    m = FORMULA_CITA.search(t[:360]) or FORMULA_PAREN.search(t[:360])
    if m:
        antes = t[:m.start()].strip()
        formula = re.sub(r'\s+', ' ', m.group('f')).strip(' .:')
        cita = m.group('c').strip(' .,;:')
        t = t[m.end():].strip()
        c = CORCHETE.match(antes)
        if c:
            s = c.group(1).strip()
        elif antes:
            s = antes.strip(' .')
    else:
        c = CORCHETE.match(t)
        if c:
            s, t = c.group(1).strip(), t[c.end():].strip()
        elif sumario and t.startswith(sumario.rstrip('.')):
            s = sumario.rstrip('.')
            t = t[len(s):].lstrip(' .').strip()
    cierre = resp = None
    m = CIERRE.search(t)
    if m:
        cierre, resp = m.group(1), m.group(2)
        t = t[:m.start()].rstrip()
    return s, formula, cita, t, cierre, resp


# La marca de respuesta, **dondequiera que caiga**. La fuente la pone al
# final del renglón —«… y se goza en cumplir sus mandamientos. R/.»—, pero
# cuando junta los renglones la deja dentro del párrafo y pegada a la
# palabra anterior: «… ponme a salvo.R/. Sé para mí un refugio…». Cortando
# sólo al final del renglón, esas cuatro estrofas salían como una sola.
#
# La R tiene que abrir palabra —precedida de espacio, de signo o del
# principio—, porque si no «SEÑOR.» se partiría por su propia R.
MARCA = re.compile(r'(?:^|(?<=[\s.,;:!?…«»“”")]))R/?\.\s*')
# Y la que el renglón cierra, pegada a la palabra y sin signo delante: «no
# los soportaréR/.». Ahí dentro no se distingue de la R de «SEÑOR.», pero al
# final del renglón sí, así que se le pone el espacio que le falta.
MARCA_FIN = re.compile(r'R/?\.\s*$')

# La cita que la fuente pone delante del salmo, en su propio renglón.
CITA_FUENTE = re.compile(r'^\s*(?:de\s+)?(?:los?\s+)?(?:del?\s+)?(?:salmo|c[aá]ntico)\b', re.I)


def estrofas(texto, resp=None):
    """El salmo en estrofas: la respuesta del pueblo es lo que las corta.

    La fuente imprime «… y se goza en cumplir sus mandamientos. R/.» al final
    de cada estrofa. Se corta en la marca y la marca no se guarda: la pone la
    app.

    Entre dos marcas viene a veces la respuesta repetida, entera o sólo su
    principio —«R. Aleluya.» cuando la respuesta es «Aleluya, aleluya.»—, y
    ese trozo se tira. Cualquier otro se queda, porque entonces no es la
    repetición: es verso. Y el verso que *empieza* como la respuesta —el
    salmo 88 abre la estrofa con «Proclamaré sin cesar la misericordia del
    Señor y daré a conocer…», que es su respuesta y sigue— se queda, porque
    lo que se tira es lo que la respuesta abarca y no lo que la abarca a
    ella.
    """
    clave = misal.clave(resp or '')
    fuera = []
    lineas = [MARCA_FIN.sub(' R/. ', l) for l in texto if l.strip()]
    for trozo in MARCA.split(junta(lineas)):
        t = (trozo or '').strip()
        if not t:
            continue
        c = misal.clave(t)
        if clave and c and clave.startswith(c):
            continue
        fuera.append(t)
    return fuera


def respuesta_de(texto):
    """La respuesta del salmo o de la aclamación, y cuántos renglones ocupa
    con lo que la precede.

    La fuente la abre con «R.» o «R/.», pero no siempre en el primer
    renglón: delante va a veces **su propia cita** —«Del salmo 104, 2-3.
    4-5. 6-7» y debajo «R/. El Señor nunca olvida sus promesas»—, y
    mirando sólo el primero la respuesta se perdía y la cita se quedaba
    dentro de la primera estrofa, que empezaba «Del salmo 104, 2-3. 4-5.
    6-7 R/. …».

    Medido sobre `pericopas_es.json`: de las 1 028 perícopas de salmo o
    aclamación cuyo primer renglón no es la respuesta, **672 la traen en el
    segundo** y 356 no la traen en ninguno —son las aclamaciones que
    imprimen sólo el versículo, y las que la fase 3 dejó pegada a la cita—.
    En ninguna va más abajo del segundo, así que se mira ahí y no más
    lejos: buscarla en todo el texto cogería por respuesta la repetición
    que cierra cada estrofa.

    La cita que se salta no se pierde: la app enseña la del leccionario en
    el rótulo, y la de la fuente cuando abarca otros versículos.
    """
    vistos = 0
    for i, l in enumerate(texto):
        if not l.strip():
            continue
        # La marca **cierra** a veces el renglón de la cita y la respuesta va
        # debajo: «del salmo 121, 1-2. 3-4a. 4b-5 R/.» y luego «Vayamos con
        # alegría al encuentro del Señor». Son cuatro perícopas, y en ellas la
        # app no enseñaba respuesta ninguna y la metía en la primera estrofa.
        # Sólo cuando el renglón es la cita de la fuente: hay otras dos que
        # acaban en marca y debajo llevan «O Bien: 1 Jn 4,10», que no es la
        # respuesta de nadie.
        if (vistos == 0 and CITA_FUENTE.match(l) and MARCA_FIN.search(l)
                and i + 1 < len(texto) and texto[i + 1].strip()):
            return texto[i + 1].strip().rstrip(' .') + '.', i + 2
        m = re.match(r'^\s*R/?\.\s*(.+)$', l)
        if m:
            r = m.group(1).strip()
            # El renglón tiene que traer la respuesta **y nada más**. Cuando
            # la fuente junta los renglones, el mismo trae detrás la primera
            # estrofa entera y acaba en «R/.»: tomarlo por respuesta la
            # convertía en un párrafo de doscientos caracteres y perdía la
            # estrofa. Si trae la marca de cierre, no es la respuesta sola y
            # se deja todo como estaba —sin respuesta, y el texto entero en
            # las estrofas—, que es no ganar pero no perder.
            if RESPUESTA.search(r):
                return None, 0
            return r, i + 1
        vistos += 1
        if vistos >= 2:
            break
    return None, 0


# --------------------------------------------------------------------------
# 1. las lecturas en castellano
# --------------------------------------------------------------------------
def una_lectura(l, peri, cuenta, raro):
    """Una lectura del formulario, tal como la enseña la app.

    Las que el misalito no imprimió nunca van igual, con su rótulo y su cita
    y la marca `sin`: la app dice «no disponible» y no disimula el hueco, que
    es lo que se decidió en la pregunta 6 del plan.
    """
    tipo = l['tipo']
    item = {'t': ROTULO.get(tipo, tipo.upper()), 'c': l['cita'],
            'k': CLASE.get(tipo, 'lectura'), 'es': True}
    if not l['es'] or l['es'] not in peri:
        item['sin'] = True
        cuenta['lecturas sin castellano'] += 1
        return item
    v = peri[l['es']]
    cuenta['lecturas con castellano'] += 1
    # La impresión que la fase 5 eligió, que no siempre es la canónica: la
    # cita no identifica el salmo —tres días del leccionario cantan «Sal 104,
    # 2-3. 4-5. 6-7» con tres respuestas distintas— y es el calendario, no el
    # recuento de testigos, el que dice cuál de las impresiones de esta
    # perícopa es la de este formulario. Aquí sólo se obedece la decisión.
    otras = len(v.get('variantes') or [])
    if l.get('vi'):
        v = dict(v, **v['variantes'][l['vi'] - 1])
        cuenta['lecturas en la impresión que el día respalda'] += 1
    item['n'] = len(v['testigos'])
    # Por qué ruta la halló la fase 5, y la cita con que el misalito la
    # imprime cuando no abarca los mismos versículos que la del índice. Las dos
    # van a la app: la ruta del día empareja a veces un pasaje que el
    # leccionario de México canta con otros versículos del mismo salmo, y
    # entonces decirlo es obligado —tapar la diferencia sería dar por idéntico
    # lo que no lo es—. Cuando la diferencia es sólo de escritura —«Sal 79,9y12»
    # por «Sal 79,9.12»— no se dice: es la misma cita y repetirla sería ruido.
    if l.get('via_es'):
        item['via'] = l['via_es']
        cuenta['lecturas por la ruta de ' + l['via_es']] += 1
    if l.get('otros_vers') and l['es'] != l['cita']:
        item['ces'] = l['es']
        cuenta['lecturas que abarcan otros versículos, y se dice'] += 1
    if otras:
        item['vn'] = otras
    extra = []
    if item['k'] == 'salmo' or item['k'] == 'aleluya':
        r, hay = respuesta_de(v['texto'])
        if r:
            item['r'] = r
        else:
            cuenta['salmo o aclamación sin respuesta'] += 1
            raro['salmo o aclamación sin respuesta'].add(l['es'])
        es = estrofas(v['texto'][hay:], r)
        item['g'] = [[['', e]] for e in es]
        if not es:
            item['g'] = [[['', junta(v['texto'])]]]
            cuenta['salmo sin estrofas'] += 1
        cuenta['estrofas de salmo o aclamación'] += len(es)
    else:
        s, f, ci, cuerpo, z, resp = desarma(v['texto'], v.get('sumario'))
        if f:
            item['f'] = f
            cuenta['lecturas con fórmula'] += 1
        else:
            cuenta['lecturas sin fórmula reconocida'] += 1
            raro['sin fórmula reconocida'].add(l['es'])
        if ci:
            extra.append(ci)
        if s:
            item['s'] = s
            cuenta['lecturas con sumario'] += 1
        if z:
            # con su punto, como el `cierre` del leccionario latino
            # («Verbum Dómini.»): así la app lo pinta tal cual
            item['z'] = z + '.'
            cuenta['lecturas con cierre'] += 1
        else:
            cuenta['lecturas sin cierre reconocido'] += 1
            raro['sin cierre reconocido'].add(l['es'])
        if resp:
            item['rz'] = resp
            cuenta['lecturas con respuesta del pueblo'] += 1
        item['g'] = [[['', cuerpo]]] if cuerpo else []
    # Texto de más para el buscador: la cita como la escribe el misalito, que
    # no siempre es la del índice, y el sumario.
    # (La llave sintética de la aclamación sin cita no es cita de nadie.)
    if l['es'] and l['es'] != l['cita'] and not misal.es_sin_cita(l['es']):
        extra.append(l['es'])
    if v.get('sumario') and not item.get('s'):
        extra.append(v['sumario'])
    extra = ' '.join(x for x in extra if x)
    if extra:
        item['q'] = extra
    return item


def construye_lecturas(misa, peri, cuenta, raro):
    bloques = OrderedDict()
    for clave in sorted(misa['formularios']):
        f = misa['formularios'][clave]
        if not f['lecturas']:
            continue
        lect = [una_lectura(l, peri, cuenta, raro)
                for l in sorted(f['lecturas'], key=lambda x: x['o'])]
        if any(not x.get('sin') for x in lect):
            bloques[clave] = lect
        else:
            cuenta['formularios sin una sola lectura en castellano'] += 1
    return {
        'fuente': 'es',
        'titulo': 'Leccionario de México',
        'cabecera': 'Texto: el misalito mensual de 2018 a 2026 — La Santa '
                    'Misa (Guadalajara, 97 números) y Palabra Viva (Mérida, '
                    '3).\nEstructura: Leccionario de Servicios Koinonía.',
        'cierre': '',
        'bloques': bloques,
    }


# --------------------------------------------------------------------------
# 2. el formulario del día
# --------------------------------------------------------------------------
def pieza_de(p, propios, sueltos, cuenta):
    """El texto de una ranura, buscado donde la fase 5 dice que está.

    Cinco caminos llevan al misalito y uno al latín. Los del misalito
    acaban en una de dos tablas —las piezas de una celebración o los textos
    sueltos—, y la fase 5 ya dejó dicho en qué tabla y con qué llave. Lo que
    sale en latín no se copia aquí: va en `misal_latino.json` y la app lo
    alcanza por el puntero `la` del formulario.
    """
    if not p:
        return None
    if p['f'] == 'latino':
        cuenta['piezas que sólo tiene el latín'] += 1
        return None
    de, r = p['de'], p['r']
    if isinstance(de, int):
        s = sueltos[de]
        texto, variantes = s['texto'], []
    else:
        q = ((propios.get(de) or {}).get('piezas') or {}).get(r)
        if not q:
            cuenta['piezas que la decisión apunta y no están'] += 1
            return None
        texto, variantes = q['texto'], q.get('variantes') or []
    out = {'t': junta(texto), 'via': p['via'], 'de': de, 'n': p['t']}
    if p['r'] != r:
        out['r'] = p['r']
    if variantes:
        out['v'] = [junta(x['texto']) for x in variantes]
    cuenta['piezas en castellano'] += 1
    cuenta['  por ' + p['via']] += 1
    return out


def un_formulario(f, propios, sueltos, cuenta):
    out = {'t': f['titulo'], 'e': f['etiqueta'], 's': f['seccion'],
           'u': f['u'], 'v': f['v']}
    for campo, llave in (('grado', 'g'), ('color', 'c'), ('resena', 'r'),
                         ('la', 'la'), ('gloria', 'gl'), ('credo', 'cr')):
        if f.get(campo) is not None:
            out[llave] = f[campo]
    if f.get('alt'):
        out['alt'] = f['alt']
    if f.get('prefacio'):
        out['pr'] = f['prefacio']
    if f.get('prefacio_propio'):
        out['pp'] = True
    piezas = {}
    for r in RANURAS:
        q = pieza_de(f['piezas'].get(r), propios, sueltos, cuenta)
        if q:
            piezas[r] = q
    out['p'] = piezas
    return out


def construye_misa(misa, propios, sueltos, propios_pref, cuenta, inf):
    formularios = OrderedDict()
    for clave in sorted(misa['formularios']):
        formularios[clave] = un_formulario(
            misa['formularios'][clave], propios, sueltos, cuenta)

    # el prefacio propio cosechado, atribuido por sus testigos
    de_cel = defaultdict(list)
    for pid, v in sorted(propios_pref.items()):
        if v.get('cel'):
            de_cel[v['cel']].append(pid)
    puestos = 0
    for clave, f in formularios.items():
        cel = misa['formularios'][clave]['cel']
        ids = de_cel.get(cel) or de_cel.get(cel.split('#')[0])
        if ids:
            f['ppd'] = ids if len(ids) > 1 else ids[0]
            puestos += 1
    cuenta['formularios con prefacio propio cosechado'] = puestos

    # Las otras misas del mismo día, que el leccionario no numera: la vigilia
    # de san Juan Bautista y la de san Pedro y san Pablo, la vigilia de
    # Pentecostés, la segunda y la tercera de los Difuntos; y las
    # celebraciones del propio de México y las votivas que el misalito
    # imprimió y el índice del leccionario no alcanza. Van aparte, por su
    # unidad, para que no se pierda lo cosechado y la app pueda ofrecerlas por
    # lo que son. Las que no traen ni castellano ni latín no entran.
    con_clave = {f['u'] for f in misa['formularios'].values()}
    otros = OrderedDict()
    for u in sorted(set(misa['unidades'].values()) - con_clave):
        cels = sorted(c for c, uu in misa['unidades'].items() if uu == u)
        piezas, titulo, cel = {}, None, None
        for c in cels:
            pr = propios.get(c)
            if not pr:
                continue
            cel = cel or c
            titulo = titulo or pr.get('titulo')
            for r in RANURAS:
                if r in piezas:
                    continue
                q = (pr.get('piezas') or {}).get(r)
                if q:
                    piezas[r] = {'t': junta(q['texto']), 'via': 'celebración',
                                 'de': c, 'n': len(q['testigos'])}
                    if q.get('variantes'):
                        piezas[r]['v'] = [junta(x['texto'])
                                          for x in q['variantes']]
        la = (misa['latino'].get(u) or {}).get('k')
        if not piezas and not la:
            continue
        e = {'u': u, 'cel': cel or cels[0], 'p': piezas}
        if titulo:
            e['t'] = titulo
        if la:
            e['la'] = la
        if cels != [e['cel']]:
            e['cels'] = cels
        otros[u] = e
    cuenta['otras misas sin clave del leccionario'] = len(otros)

    return {
        'fuente': 'fase 6 — la misa castellana',
        'cabecera': 'Traducción litúrgica aprobada para México, cosechada '
                    'del misalito mensual de 2018 a 2026 por mayoría de '
                    'testigos. Lo que no está en castellano se dice; no se '
                    'traduce.',
        'formularios': formularios,
        'otros': otros,
    }


# --------------------------------------------------------------------------
# 3. el Misal latino
# --------------------------------------------------------------------------
def cola(lineas):
    """Las líneas de una pieza latina, tal como el Misal las imprime.

    Aquí no se juntan en un párrafo: el Misal corta la oración en cola —un
    miembro por renglón— y eso es parte del texto, no de la maqueta. Los
    renglones en blanco que `-layout` mete dentro sí se tiran.
    """
    return [re.sub(r'\s+', ' ', l).strip() for l in lineas if l.strip()]


def construye_latino(lat, usados, cuenta):
    formularios = OrderedDict()
    for k in sorted(lat['formularios']):
        v = lat['formularios'][k]
        piezas = {}
        for r, q in sorted((v.get('piezas') or {}).items()):
            if not q.get('texto'):
                continue
            piezas[r] = {'t': cola(q['texto'])}
            if q.get('cita'):
                piezas[r]['c'] = q['cita']
        e = {'t': v['titulo'], 'p': piezas}
        for campo, llave in (('ruta', 'ruta'), ('grado', 'grado'),
                             ('dia', 'dia'), ('pagina', 'pag')):
            if v.get(campo):
                e[llave] = v[campo]
        for campo, llave in (('rubricas', 'rub'), ('prefacio', 'pr'),
                             ('comun', 'com'), ('propios', 'propios')):
            if v.get(campo):
                e[llave] = v[campo]
        for campo, llave in (('gloria', 'gl'), ('credo', 'cr')):
            if v.get(campo) is not None:
                e[llave] = v[campo]
        formularios[k] = e
        if not piezas:
            cuenta['formularios latinos sin una pieza'] += 1
    cuenta['formularios latinos'] = len(formularios)
    cuenta['formularios latinos que alguna clave usa'] = len(
        usados & set(formularios))
    return {
        'fuente': 'Missale Romanum, editio typica tertia (2002)',
        'cabecera': 'Textus latinus: Missale Romanum, editio typica tertia, '
                    '2002.',
        'formularios': formularios,
        'bendiciones': {'rubrica': cola(lat['bendiciones'].get('rubrica')
                                        or []),
                        'piezas': [{'n': p['n'], 'sec': p.get('seccion'),
                                    't': p.get('titulo'),
                                    'tx': cola(p['texto'])}
                                   for p in lat['bendiciones']['piezas']]},
        'super_populum': {'rubrica': cola(lat['super_populum'].get('rubrica')
                                          or []),
                          'piezas': [{'n': p['n'], 'tx': cola(p['texto'])}
                                     for p in lat['super_populum']['piezas']]},
    }


# --------------------------------------------------------------------------
# 4. los prefacios
# --------------------------------------------------------------------------
# El grupo de cada prefacio, leído de su propio título: es lo que el
# Ordinario dice, y es lo que hace falta para que la app los ofrezca
# agrupados en vez de dar una lista de sesenta y siete.
GRUPO = [
    (r'\bADVIENTO\b', 'adviento'),
    (r'\bNAVIDAD\b|\bEPIFAN', 'navidad'),
    (r'\bCUARESMA\b|\bPASI[ÓO]N\b', 'cuaresma'),
    (r'\bPASCUAL\b|\bASCENSI[ÓO]N\b', 'pascua'),
    (r'\bDOMINGOS DEL TIEMPO ORDINARIO\b', 'domingos'),
    (r'\bBAUTISMO\b|\bCONFIRMACI[ÓO]N\b|\bEUCARIST[ÍI]A\b|'
     r'\bPENITENCIA\b|\bUNCI[ÓO]N\b|\bMATRIMONIO\b', 'sacramentos'),
    (r'\bSANTA MAR[ÍI]A\b', 'maria'),
    (r'\bAP[ÓO]STOLES\b|\bSANTOS\b|\bM[ÁA]RTIRES\b|\bPASTORES\b|'
     r'\bV[ÍI]RGENES\b', 'santos'),
    (r'\bDIFUNTOS\b', 'difuntos'),
    (r'\bCOM[ÚU]N\b', 'comun'),
]


def grupo_de(titulo):
    t = (titulo or '').upper()
    for patron, g in GRUPO:
        if re.search(patron, t):
            return g
    return 'otros'


def tiradas(lineas):
    """Las líneas de tiradas del Ordinario castellano, tal como vienen.

    Cada línea es una lista de pares `(rojo, texto)`: la fase 2 las leyó del
    color del PDF y no hay nada que decidir aquí. Lo único que se hace es
    tirar lo que quede vacío.
    """
    fuera = []
    for l in lineas or []:
        tr = [[bool(r), re.sub(r'\s+', ' ', t)] for r, t in l if t.strip()]
        if tr:
            fuera.append(tr)
    return fuera


def construye_prefacios(pref_es, lat, misa, propios_pref, cuenta, inf):
    pares = misa['prefacios']
    lp = lat['prefacios']
    cita = defaultdict(list)
    propio_de = defaultdict(list)
    for clave in sorted(misa['formularios']):
        f = misa['formularios'][clave]
        for p in f.get('prefacio') or []:
            cita[p].append(clave)
        if f.get('prefacio_propio'):
            propio_de[f['cel']].append(clave)

    fuera = OrderedDict()
    for k in sorted(pref_es):
        v = pref_es[k]
        e = {'t': v['titulo'], 'ep': v.get('epigrafe'), 'n': v.get('n'),
             'grupo': grupo_de(v['titulo']), 'juego': 'ordinario',
             'tx': tiradas(v['texto'])}
        if v.get('rubrica'):
            e['rub'] = [re.sub(r'\s+', ' ', x).strip() for x in v['rubrica']]
        if v.get('nota'):
            e['nota'] = tiradas(v['nota'])
        if v.get('n_de_tabla'):
            e['n_de_tabla'] = True
        la = pares.get(k)
        if la and la in lp:
            e['la'] = la
            e['t_la'] = lp[la]['titulo']
            e['ep_la'] = lp[la].get('epigrafe')
            e['tx_la'] = cola(lp[la]['texto'])
            if lp[la].get('rubrica'):
                e['rub_la'] = cola(lp[la]['rubrica'])
        else:
            cuenta['prefacios castellanos sin pareja latina'] += 1
        if cita.get(k):
            e['cuando'] = cita[k]
        else:
            cuenta['prefacios castellanos que ningún formulario cita'] += 1
        fuera[k] = e

    # los 28 propios cosechados de dentro de los misalitos
    propios = OrderedDict()
    for k in sorted(propios_pref):
        v = propios_pref[k]
        e = {'t': v['titulo'], 'tx': [junta(v['texto'])],
             'n': len(v['testigos']), 'juego': 'propio',
             'grupo': 'propio'}
        if v.get('variantes'):
            e['v'] = [junta(x['texto']) for x in v['variantes']]
        if v.get('cel'):
            e['cel'] = v['cel']
            if propio_de.get(v['cel']):
                e['cuando'] = propio_de[v['cel']]
        propios[k] = e

    # los latinos que no tienen pareja castellana: los 38 propios cosechados
    # de dentro de los formularios del Misal, y el común que quedó suelto
    con_pareja = {v for v in pares.values() if v}
    solo_la = OrderedDict()
    for k in sorted(lp):
        if k in con_pareja:
            continue
        v = lp[k]
        solo_la[k] = {'t': v['titulo'], 'ep': v.get('epigrafe'),
                      'n': v.get('n'), 'juego': v.get('juego'),
                      'tx': cola(v['texto'])}
        if v.get('rubrica'):
            solo_la[k]['rub'] = cola(v['rubrica'])
        if v.get('de'):
            solo_la[k]['de'] = v['de']
        if v.get('tambien_en'):
            solo_la[k]['tambien_en'] = sorted(set(v['tambien_en']))
    cuenta['prefacios latinos sin pareja castellana'] = len(solo_la)

    return {
        'fuente': 'fase 6 — los prefacios, castellano y latín',
        'prefacios': fuera,
        'propios': propios,
        'solo_latino': solo_la,
    }


# --------------------------------------------------------------------------
# 5. el Ordinario, bilingüe y por número de rúbrica
# --------------------------------------------------------------------------
CABEZAS_APENDICE = [
    'BENEDICTIONES IN FINE MISSÆ', 'ET ORATIONES SUPER POPULUM',
    'BENEDICTIONES SOLLEMNES', 'ORATIONES SUPER POPULUM',
]

# Lo que la fase 1 le pegó al Ordo y el apéndice no explica palabra por
# palabra, con su razón. No son texto perdido: los dos primeros son rótulos
# del propio apéndice, y el resto son los rótulos del «APPENDIX I — CANTUS
# VARII IN ORDINE MISSÆ», que vienen sin cuerpo porque el apéndice sólo trae
# allí la melodía. Van aquí para que el informe pueda decir que del recorte
# no queda nada sin explicar.
APENDICE_SUELTAS = [
    'In festis Sanctorum',          # rótulo de la sección II de bendiciones
    'CANTUS', 'AD PRECEM EUCHARISTICAM',
    'PREX EUCHARISTICA I', 'PREX EUCHARISTICA II',
    'PREX EUCHARISTICA III', 'PREX EUCHARISTICA IV',
    'seu CANON ROMANUS', 'Tonus sollemnior',
    'Celebrans principalis, manibus extensis, dicit:',
    'Communicántes et Hanc ígitur propria',
    'In Nativitate Domini et per octavam',
]

# El acento dice si una línea latina se reza o se manda; estas siete se rezan
# y no llevan acento, porque no lo necesitan para recitarse. La prueba es que
# son respuestas del pueblo y las palabras de la consagración, y el Misal las
# imprime en el mismo cuerpo que el resto del texto rezado.
REZADAS_SIN_ACENTO = {
    'Amen.', 'Pax vobis.', 'Sursum corda.', 'Dignum et iustum est.',
    'Laus tibi, Christe.', 'Corpus Christi.', 'hoc est enim Corpus meum,',
}

ACENTO = re.compile(r'[áéíóúýÁÉÍÓÚǽǣœ́]')
VEL = re.compile(r'^Vel\s*:\s*$')


def aperturas_apendice(n, ben, sp):
    """Lo que, dentro de la rúbrica n del Ordo, abre el apéndice pegado."""
    ap = set(CABEZAS_APENDICE)
    for tabla in (ben, sp):
        p = tabla.get(n)
        if not p:
            continue
        for campo in ('seccion', 'titulo'):
            if p.get(campo):
                ap.add(p[campo])
        if p.get('texto'):
            ap.add(p['texto'][0])
    return ap


def recorta_apendice(r, ben, sp, todas, cuenta, sueltas):
    """La rúbrica del Ordo sin el apéndice que la fase 1 le pegó detrás."""
    ap = aperturas_apendice(r['n'], ben, sp)
    for i, l in enumerate(r['lineas']):
        if l in ap:
            cortadas = [x for x in r['lineas'][i:] if x.strip()]
            fuera = [x for x in cortadas if x not in todas]
            cuenta['rúbricas latinas con apéndice pegado'] += 1
            cuenta['renglones de apéndice quitados'] += len(cortadas)
            if fuera:
                sueltas.append((r['n'], fuera))
            return r['lineas'][:i]
    return r['lineas']


def parrafos_latinos(lineas, cuenta):
    """Las líneas latinas en párrafos, con su opción y su marca de rúbrica.

    El renglón en blanco separa párrafos —así lo imprime el Misal— y el
    «Vel:» abre una opción, igual que el «O bien:» del Ordinario castellano.
    La marca de rúbrica es el acento, con la tabla de las siete excepciones.
    """
    fuera, cur, opcion = [], [], 0
    def cierra():
        if not cur:
            return
        t = ' '.join(cur)
        rub = not ACENTO.search(t) and t not in REZADAS_SIN_ACENTO
        if not ACENTO.search(t) and t in REZADAS_SIN_ACENTO:
            cuenta['párrafos latinos rezados sin acento (de la tabla)'] += 1
        cuenta['párrafos latinos rúbrica' if rub
               else 'párrafos latinos rezados'] += 1
        fuera.append({'o': opcion, 'r': rub, 't': list(cur)})
        del cur[:]
    for l in lineas:
        s = l.strip()
        if not s:
            cierra()
            continue
        if VEL.match(s):
            cierra()
            opcion += 1
            continue
        cur.append(re.sub(r'\s+', ' ', s))
    cierra()
    return fuera, opcion


def parrafos_es(lineas):
    """Las líneas del Ordinario castellano en párrafos.

    Vienen ya con su número de opción y su marca de rúbrica, que la fase 2
    leyó del color. Se juntan los renglones seguidos que comparten las dos
    cosas, y el «O bien:» no se guarda: el salto de opción lo dice `o`.
    """
    fuera, opcion = [], 0
    for l in lineas or []:
        if l.get('marca'):
            opcion = max(opcion, l.get('o', 0))
            continue
        tr = [[bool(r), re.sub(r'\s+', ' ', t)] for r, t in l['tiradas']
              if t.strip()]
        if not tr:
            continue
        o, rub = l.get('o', 0), bool(l.get('r'))
        opcion = max(opcion, o)
        if fuera and fuera[-1]['o'] == o and fuera[-1]['r'] == rub:
            fuera[-1]['t'].append(tr)
        else:
            fuera.append({'o': o, 'r': rub, 't': [tr]})
    return fuera, opcion


def coteja_rubricas(orden):
    """La regla del acento, medida contra el color del castellano.

    El bilingüe se alinea por número de rúbrica, y donde las dos lenguas dan
    el mismo número de párrafos en la misma opción el castellano sirve de
    testigo: su marca la leyó la fase 2 del color del PDF, que ahí sí
    distingue. No se usa para corregir el latín —sería meter la tipografía de
    un libro en el otro—, sino para saber cuánto se equivoca la regla.
    """
    c, fallos = Counter(), []
    for r in orden['rubricas']:
        if not r.get('es') or not r.get('la'):
            continue
        if len(r['es']) != len(r['la']):
            c['rúbricas con distinto número de párrafos'] += 1
            continue
        c['rúbricas comparables'] += 1
        for a, b in zip(r['es'], r['la']):
            c['párrafos comparados'] += 1
            if a['r'] == b['r']:
                c['coinciden'] += 1
                continue
            c['discrepan'] += 1
            fallos.append((r['n'], a['r'], b['r'], ' '.join(b['t'])))
    return c, fallos


# --------------------------------------------------------------------------
# los propios de la plegaria eucaristica: a que dia son
# --------------------------------------------------------------------------
# Las cuatro plegarias traen, detras del texto corrido, una tira de propios:
# el «Reunidos en comunion» de la primera y las «Intercesiones particulares»
# de las otras tres. El Ordinario los imprime todos seguidos, cada uno con la
# rubrica que dice cuando se usa —«En el Jueves Santo:», «En la misa del
# matrimonio:»—, porque el libro se lee con el dedo y quien celebra salta al
# que le toca. Una app no se lee con el dedo: enseñarlos todos es enseñar en
# un martes del Tiempo Ordinario lo que se dice en la Vigilia Pascual.
#
# Asi que se clasifican, y la rubrica es el testigo: **se emparejan por su
# texto, uno por uno y nombrados**, en la forma canonica de `misal.clave` —sin
# tildes ni mayusculas ni puntuacion—, porque el Ordinario escribe «Vigilia
# Pascual» en una plegaria y «Vigilia pascual» en otra, y eso es la misma
# rubrica. Lo que no esta en la tabla se queda sin clasificar y va al informe;
# no se adivina por parecido.
#
# Y se parten en dos clases, porque no dependen de lo mismo:
#
#   `tiempo`  lo decide el dia liturgico, y el dia lo sabe la app: los
#             domingos, la Natividad y su octava, la Epifania, el Jueves
#             Santo, desde la Vigilia Pascual hasta el domingo II de Pascua,
#             la Ascension y Pentecostes. Las unidades del Misal que cada uno
#             abarca van aqui escritas, que es el nombre estable que les dio
#             la fase 5; el domingo no lleva unidades porque no es una
#             temporada sino un dia de la semana, y eso lo mira la app en la
#             fecha.
#   `ritual`  lo decide la misa que se celebra y no el dia: un bautismo, una
#             confirmacion, una primera comunion, una boda, un funeral. El
#             calendario no puede saberlo, asi que la app no los esconde por
#             el dia: los deja juntos y aparte, rotulados por lo que son.
#
# Lo que no es ni una cosa ni otra es `sigue`: el volcado del PDF arrastro a
# esta tira el final de la intercesion de la plegaria IV, detras de un «Junta
# las manos» que es rubrica del texto corrido y no propio de nada.

# las unidades del Misal (fase 5) que cada propio del tiempo abarca
DIAS_NAVIDAD = ['nav/vigilia', 'nav/noche', 'nav/aurora', 'nav/dia',
                'nav/familia', 'nav/dic29', 'nav/dic30', 'nav/dic31',
                'nav/mdd']
DIAS_PASCUA = ['tri/vigilia', 'pas/dia', 'pas/oct/1', 'pas/oct/2',
               'pas/oct/3', 'pas/oct/4', 'pas/oct/5', 'pas/oct/6', 'pas/2/0']

PROPIO_DE_PLEGARIA = {
    # la rubrica, en forma canonica          (clase, cual, unidades)
    'en los domingos cuando no hay otro reunidos en comunion propio':
        ('tiempo', 'domingo', None),
    'en los domingos cuando no hay otro recuerdo mas propio puede decirse':
        ('tiempo', 'domingo', None),
    'en la natividad del senor y durante su octava':
        ('tiempo', 'navidad', DIAS_NAVIDAD),
    'en la epifania del senor': ('tiempo', 'epifania', ['epi/dia']),
    'en el jueves santo': ('tiempo', 'cena', ['tri/cena']),
    'desde la misa de la vigilia pascual hasta el segundo domingo de pascua':
        ('tiempo', 'pascua', DIAS_PASCUA),
    'en la ascension del senor': ('tiempo', 'ascension', ['asc/dia']),
    'en el domingo de pentecostes': ('tiempo', 'pentecostes', ['pen/dia']),
    # Las de Pascua de las plegarias II, III y IV valen ademas para el
    # bautismo, que es ritual; se dan por del tiempo, que es lo que el
    # calendario sabe, y la rubrica entera se enseña igual y lo dice.
    'en las misas de pascua de su octava y en la del bautismo de adultos':
        ('tiempo', 'pascua', DIAS_PASCUA),
    'en las misas de pascua y en la del bautismos':
        ('tiempo', 'pascua', DIAS_PASCUA),
    'en la misa del bautismo de ninos': ('ritual', 'bautismo', None),
    'en la misa del bautismo': ('ritual', 'bautismo', None),
    'en la misa de confirmacion': ('ritual', 'confirmacion', None),
    'en la misa de la confirmacion': ('ritual', 'confirmacion', None),
    'en la misa de primera comunion': ('ritual', 'comunion', None),
    'en la misa del matrimonio': ('ritual', 'matrimonio', None),
    'en la misa por los difuntos': ('ritual', 'difuntos', None),
    'en la misa exequial': ('ritual', 'difuntos', None),
    'cuando esta plegaria eucaristica se utiliza en las misas de difuntos '
    'puede decirse': ('ritual', 'difuntos', None),
    # Y las que el Ordinario mete dentro de las rubricas numeradas, que rotula
    # con mas palabras que las de la tira de detras.
    'en el jueves santo durante la misa vespertina de la cena del senor':
        ('tiempo', 'cena', ['tri/cena']),
    'en la misa vespertina del jueves santo': ('tiempo', 'cena', ['tri/cena']),
}

# El tramo de fechas que un propio del tiempo abarca, cuando la unidad del
# Misal no basta. Solo hace falta para la octava de Navidad: dentro caen san
# Esteban el 26, san Juan el 27 y los Santos Inocentes el 28, cuyos
# formularios son del santoral —`st/st_1226_191`— y no de Navidad, y el Misal
# manda el «Reunidos en comunion» de la Natividad los ocho dias. Las demas
# octavas y temporadas de esta tabla las cubre la unidad: en la de Pascua no
# se celebra ningun santo, y la Epifania, la Ascension y Pentecostes son un
# dia cada una. Va en mes y dia, y el tramo cruza el ano.
FECHAS_PROPIO = {
    'navidad': ['12-25', '01-01'],
}

ROTULO_PROPIO = {
    'domingo': 'Los domingos', 'navidad': 'La Natividad y su octava',
    'epifania': 'La Epifanía', 'cena': 'El Jueves Santo',
    'pascua': 'De la Vigilia Pascual al domingo II de Pascua',
    'ascension': 'La Ascensión', 'pentecostes': 'Pentecostés',
    'bautismo': 'El bautismo de niños', 'confirmacion': 'La confirmación',
    'comunion': 'La primera comunión', 'matrimonio': 'El matrimonio',
    'difuntos': 'Por los difuntos',
    'sigue': '',
}


def texto_bloque(b):
    """El texto de un parrafo del Ordinario castellano, junto y sin marcas: el
    bloque viene en renglones y cada renglon en tiradas de color."""
    return ' '.join(''.join(tr[1] for tr in ln) for ln in b['t']).strip()


def parte_propios(bloques, cuenta, sin_clase, donde):
    """Una tirada de parrafos del Ordinario, partida en los propios que trae.

    Van de dos en dos —la rubrica que dice cuando, y el texto— y es **la
    rubrica la que abre y la que cierra**: una que esta en la tabla abre un
    propio, y una que no esta lo cierra y devuelve al texto corrido. Esa regla
    es la que hace falta dentro de las rubricas numeradas, donde los propios
    no van al final sino intercalados: en la rubrica 105 las seis variantes
    del «Acuerdate, Senor, de tu Iglesia» van en medio, y detras de ellas la
    plegaria sigue con «Puede hacerse tambien mencion de los Obispos...».

    Lo que no pertenece a ningun propio queda en una tirada de clase `sigue`,
    que la app enseña siempre.
    """
    salida, actual = [], None
    for b in bloques:
        t = texto_bloque(b) if b.get('r') else None
        ficha = PROPIO_DE_PLEGARIA.get(misal.clave(t)) if t else None
        if t and not ficha and len(t) < 90 and misal.clave(t).startswith(
                ('en ', 'desde ', 'cuando esta plegaria')):
            # una rubrica que parece abrir un propio y no esta en la tabla: se
            # dice en el informe, y el parrafo vuelve al texto corrido
            cuenta['propios de plegaria sin clasificar'] += 1
            sin_clase.append((donde, t))
        if ficha:
            clase, cual, unidades = ficha
            actual = {'clase': clase, 'cual': cual,
                      'rot': ROTULO_PROPIO.get(cual, cual), 'bs': []}
            if unidades:
                actual['u'] = unidades
            if cual in FECHAS_PROPIO:
                actual['d'] = FECHAS_PROPIO[cual]
            salida.append(actual)
            cuenta['propios de plegaria, de ' + clase] += 1
        elif t or actual is None:
            # una rubrica que no abre propio cierra el que hubiera: lo que
            # viene detras es la plegaria, que sigue
            actual = {'clase': 'sigue', 'cual': 'sigue', 'rot': '', 'bs': []}
            salida.append(actual)
            cuenta['propios de plegaria, de sigue'] += 1
        actual['bs'].append(b)
    return salida


def marca_propios(bloques, cuenta, sin_clase, donde):
    """Los mismos parrafos, cada uno con el propio al que pertenece.

    Es `parte_propios` aplanado: las rubricas numeradas de la plegaria se
    enseñan en su sitio, intercaladas con el resto del Ordo, y lo que la app
    necesita ahi no es la lista de propios sino saber, parrafo a parrafo, si
    toca hoy. Los de clase `sigue` no llevan marca y van siempre.
    """
    fuera = []
    for q in parte_propios(bloques, cuenta, sin_clase, donde):
        for b in q['bs']:
            if q['clase'] != 'sigue':
                b = dict(b)
                b['p'] = {'c': q['clase'], 'q': q['cual'], 'r': q['rot']}
                if q.get('u'):
                    b['p']['u'] = q['u']
                if q.get('d'):
                    b['p']['d'] = q['d']
            fuera.append(b)
    return fuera


def construye_ordinario(ord_es, lat, pref_es, cuenta, inf, sueltas,
                        sin_clase):
    ben = {p['n']: p for p in lat['bendiciones']['piezas']}
    sp = {p['n']: p for p in lat['super_populum']['piezas']}
    todas = set(CABEZAS_APENDICE) | set(APENDICE_SUELTAS)
    todas |= set(lat['bendiciones'].get('rubrica') or [])
    todas |= set(lat['super_populum'].get('rubrica') or [])
    for p in list(ben.values()) + list(sp.values()):
        todas |= set(p['texto'])
        for campo in ('titulo', 'seccion'):
            if p.get(campo):
                todas.add(p[campo])

    es_por_n = {}
    for r in ord_es['rubricas']:
        es_por_n.setdefault(str(r['n']), []).append(r)
    # el número del prefacio, para apuntar del Ordo a prefacios.json
    pref_por_n = {str(v['n']): k for k, v in pref_es.items()
                  if v.get('n') is not None}

    la_por_n = {}
    for r in lat['ordo']['ordo']:
        la_por_n[str(r['n'])] = recorta_apendice(r, ben, sp, todas, cuenta,
                                                 sueltas)

    # Los números de rúbrica que caen dentro de una plegaria eucarística: ahí
    # el Ordinario intercala, entre el texto corrido, los propios del tiempo y
    # los rituales —las seis variantes del «Acuérdate, Señor, de tu Iglesia» en
    # la 105, el «Hanc igitur» del Jueves Santo y de la Pascua en la 87—, y hay
    # que clasificarlos igual que los de la tira de detrás.
    de_plegaria = set()
    for v in ord_es['plegarias'].values():
        d, h = v.get('n_desde'), v.get('n_hasta')
        if d and h:
            de_plegaria |= set(range(int(d), int(h) + 1))

    numeros = sorted(set(es_por_n) | set(la_por_n),
                     key=lambda s: (int(re.match(r'\d+', s).group()), s))
    rubricas = []
    for n in numeros:
        e = {'n': n}
        pref = pref_por_n.get(n)
        if pref:
            e['pref'] = pref
        rs = es_por_n.get(n) or []
        if rs:
            e['sec'] = rs[0].get('seccion')
            e['pag'] = rs[0].get('pag')
            if rs[0].get('n_impreso') != rs[0].get('n'):
                e['n_impreso'] = rs[0].get('n_impreso')
            p, op = [], 0
            for r in rs:
                pp, oo = parrafos_es(r['lineas'])
                p += pp
                op = max(op, oo)
            if len(rs) > 1:
                e['repetida'] = len(rs)
                cuenta['rúbricas castellanas repetidas'] += 1
            if int(re.match(r'\d+', n).group()) in de_plegaria:
                p = marca_propios(p, cuenta, sin_clase, 'rúbrica ' + n)
            e['es'] = p
            e['op_es'] = op
        elif not pref:
            cuenta['rúbricas sin castellano'] += 1
            inf.di('    rúbrica %s: sólo en latín' % n)
        if n in la_por_n and not pref:
            p, op = parrafos_latinos(la_por_n[n], cuenta)
            e['la'] = p
            e['op_la'] = op
        elif n not in la_por_n:
            cuenta['rúbricas sin latín'] += 1
            inf.di('    rúbrica %s: sólo en castellano' % n)
        rubricas.append(e)

    # las plegarias: el castellano trae sus partes propias y el latín el
    # texto entero, incluidas las seis que el Ordinario de México no imprime
    plegarias = OrderedDict()
    for k in sorted(ord_es['plegarias']):
        v = ord_es['plegarias'][k]
        e = {'t': v['titulo'], 'romano': v.get('romano'),
             'desde': v.get('n_desde'), 'hasta': v.get('n_hasta')}
        if v.get('subtitulo'):
            e['sub'] = v['subtitulo']
        if v.get('lineas'):
            e['tx'] = parrafos_es(v['lineas'])[0]
        # el rotulo que la fuente le da a la tira («REUNIDOS EN COMUNION
        # PROPIOS», «INTERCESIONES PARTICULARES») y, dentro, los propios uno a
        # uno con el dia al que son
        e['propias'] = OrderedDict(
            (nombre, parte_propios(parrafos_es(ls)[0], cuenta, sin_clase,
                                   k))
            for nombre, ls in sorted((v.get('propias') or {}).items()))
        plegarias[k] = e
    plegarias_la = OrderedDict()
    for k in sorted(lat['plegarias']):
        v = lat['plegarias'][k]
        p, _ = parrafos_latinos(v['texto'], cuenta)
        plegarias_la[k] = {'t': v['titulo'], 'tx': p}
        if v.get('rubrica'):
            plegarias_la[k]['rub'] = cola(v['rubrica'])
    cuenta['plegarias castellanas'] = len(plegarias)
    cuenta['plegarias latinas'] = len(plegarias_la)

    return {
        'fuente': 'fase 6 — el Ordinario, por número de rúbrica',
        'cabecera': 'Castellano: Ordinario de la Misa, traducción litúrgica '
                    'aprobada para México.\nLatín: Missale Romanum, editio '
                    'typica tertia, 2002.',
        'secciones': ord_es.get('secciones') or [],
        'rubricas': rubricas,
        'plegarias': plegarias,
        'plegarias_la': plegarias_la,
    }


# --------------------------------------------------------------------------
# la firma, que es lo que obliga al teléfono a tirar su caché
# --------------------------------------------------------------------------
def refresca_version():
    """Vuelve a firmar `app/datos/`, con la fórmula de `15_app_data.py`."""
    ruta = os.path.join(APP, 'version.js')
    prefijo = 'clementina+nova'
    if os.path.exists(ruta):
        m = re.search(r'"(.+)-\d+"', open(ruta, encoding='utf-8').read())
        if m:
            prefijo = m.group(1)
    raiz_app = os.path.dirname(APP)
    crc = zlib.crc32(b''.join(
        open(os.path.join(APP, f), 'rb').read()
        for f in sorted(os.listdir(APP)) if f != 'version.js') + b''.join(
        open(os.path.join(raiz_app, f), 'rb').read()
        for f in CODIGO_APP
        if os.path.exists(os.path.join(raiz_app, f)))) & 0xffffffff
    with open(ruta, 'w', encoding='utf-8') as f:
        f.write('// lo escribe src/15_app_data.py (y lo refrescan\n'
                '// Breviarium/src/4_app.py y Missale/src/6_app.py); cambia\n'
                '// con los datos, y al cambiar obliga al service worker a\n'
                '// rehacer su cache\n'
                'self.VERSION_DATOS = "%s-%d";\n' % (prefijo, crc))
    return '%s-%d' % (prefijo, crc)


# --------------------------------------------------------------------------
def carga(ruta):
    with open(ruta, encoding='utf-8') as f:
        return json.load(f)


def mide_la_raya(misa, peri):
    """Lo que el puente de citas de la fase 5 pierde por la raya.

    *Palabra Viva* escribe el intervalo de versículos con raya —«1 Co
    6,13c–15a.17–20»— donde *La Santa Misa* y el leccionario lo escriben con
    guión. El `squeeze` de la fase 5 pliega la raya al punto, porque la raya
    es como una de las dos fuentes marca el salto de capítulo, y así esas
    perícopas no se alcanzan.

    Esto no lo arregla esta fase —el puente es de la fase 5 y `misa.json` es
    la decisión auditada—, pero sí lo mide, que es lo que decide si merece la
    pena arreglarlo: devuelve `(perícopas con gemela, lecturas recuperables,
    perícopas distintas)`.
    """
    def apreta(c):
        t = (c or '').lower()
        for g in '–—‒−':
            t = t.replace(g, '-')
        for g in ';,':
            t = t.replace(g, '.')
        t = unicodedata.normalize('NFKD', t)
        t = ''.join(x for x in t if not unicodedata.combining(x))
        return re.sub(r'[^a-z0-9.\-]', '', t)

    idx = defaultdict(list)
    for k in peri:
        idx[apreta(k)].append(k)
    gemelas = sum(1 for v in idx.values() if len(v) > 1)
    usos, distintas = 0, set()
    for f in sorted(misa['formularios'].values(), key=lambda x: x['titulo']):
        for l in f['lecturas']:
            if l['es']:
                continue
            k = apreta(l['cita'])
            if k in idx:
                usos += 1
                distintas.add(sorted(idx[k])[0])
    return gemelas, usos, len(distintas)


def atribuye_propios(propios_pref, dias, cuenta, inf):
    """De qué celebración es cada prefacio propio cosechado.

    La fase 4 los cosechó de dentro de los formularios con sus testigos, que
    son días; y `dias_es.json` dice qué celebración se atribuyó a cada día.
    Si todos los testigos de un prefacio caen en la misma celebración, es de
    ella. Si no, se queda sin dueño y se dice.
    """
    for k in sorted(propios_pref):
        v = propios_pref[k]
        cels = set()
        for t in v['testigos']:
            fecha, _, n = t.partition('/')
            dia = (dias.get(fecha) or [])
            i = int(n or 0)
            if i < len(dia):
                cels.add(dia[i].get('cel'))
        cels.discard(None)
        if len(cels) == 1:
            v['cel'] = cels.pop()
            cuenta['prefacios propios con celebración'] += 1
        else:
            cuenta['prefacios propios sin celebración'] += 1
            inf.di('    %-52s testigos en %d celebraciones'
                   % (v['titulo'][:52], len(cels)))


def main():
    inf = Informe(QA, 'Fase 6 — la misa castellana, empaquetada para la app')
    inf.di('  La fase 5 dejó dicho de dónde sale cada pieza; esta fase va a')
    inf.di('  buscarla y la deja en app/datos/. No decide nada: dereferencia,')
    inf.di('  y lo que no encuentra lo dice.')

    misa = carga(os.path.join(LIBRO, 'misa.json'))
    propios = carga(os.path.join(LIBRO, 'propios_es.json'))
    sueltos = carga(os.path.join(LIBRO, 'sueltos_es.json'))
    peri = carga(os.path.join(LIBRO, 'pericopas_es.json'))
    propios_pref = carga(os.path.join(LIBRO, 'prefacios_propios_es.json'))
    dias = carga(os.path.join(LIBRO, 'dias_es.json'))
    lat = carga(os.path.join(DATOS, 'misal_latino.json'))
    pref_es = carga(os.path.join(DATOS, 'prefacios_es.json'))
    ord_es = carga(os.path.join(DATOS, 'ordinario_es.json'))

    cuenta, sueltas, raro = Counter(), [], defaultdict(set)
    sin_clase = []
    inf.titulo('Los prefacios propios cosechados, atribuidos por sus días')
    atribuye_propios(propios_pref, dias, cuenta, inf)

    lect = construye_lecturas(misa, peri, cuenta, raro)
    inf.titulo('Las rúbricas del Ordinario que no están en las dos lenguas')
    orden = construye_ordinario(ord_es, lat, pref_es, cuenta, inf, sueltas,
                                sin_clase)
    mis = construye_misa(misa, propios, sueltos, propios_pref, cuenta, inf)
    usados = {f['la'] for f in misa['formularios'].values() if f.get('la')}
    usados |= {x for f in misa['formularios'].values()
               for x in (f.get('alt') or [])}
    latino = construye_latino(lat, usados, cuenta)
    prefacios = construye_prefacios(pref_es, lat, misa, propios_pref, cuenta,
                                    inf)

    os.makedirs(APP, exist_ok=True)
    tamanos = []

    def escribe(nombre, obj):
        erratas.aplica(nombre, obj)
        ruta = os.path.join(APP, nombre)
        with open(ruta, 'w', encoding='utf-8') as f:
            json.dump(obj, f, ensure_ascii=False, separators=(',', ':'))
        kb = os.path.getsize(ruta) // 1024
        tamanos.append((nombre, kb))
        print('  %-28s %6d KB' % (nombre, kb))
        return kb

    print('  app/datos/:')
    total = 0
    total += escribe('misa.json', mis)
    total += escribe('lecturas_es.json', lect)
    total += escribe('misal_latino.json', latino)
    total += escribe('prefacios.json', prefacios)
    total += escribe('ordinario.json', orden)
    print('  %-28s %6d KB' % ('TOTAL', total))
    version = refresca_version()
    print('  versión de datos: %s' % version)

    # ----------------------------------------------------------------------
    informe(inf, misa, mis, lect, latino, prefacios, orden, cuenta, sueltas,
            raro, mide_la_raya(misa, peri), tamanos, total, version,
            sin_clase)


def informe(inf, misa, mis, lect, latino, prefacios, orden, cuenta, sueltas,
            raro, raya, tamanos, total, version, sin_clase):
    inf.titulo('Lo que se escribió')
    for nombre, kb in tamanos:
        inf.di('  app/datos/%-24s %6d KB' % (nombre, kb))
    inf.di('  %-34s %6d KB' % ('TOTAL', total))
    inf.di('')
    inf.di('  versión de datos: %s' % version)

    inf.titulo('Los formularios y sus piezas')
    F = misa['formularios']
    inf.di('  formularios del leccionario : %d' % len(F))
    v = Counter(f['v'] for f in F.values())
    for k in ('completo', 'parcial', 'latino', 'nada'):
        inf.di('    %-26s %5d' % (k, v.get(k, 0)))
    inf.di('')
    inf.di('  piezas (seis ranuras por formulario, %d en total):'
           % (len(F) * len(RANURAS)))
    for k in sorted(cuenta):
        if k.startswith('piezas') or k.startswith('  por '):
            inf.di('    %-40s %5d' % (k, cuenta[k]))
    inf.di('')
    inf.di('  Las piezas que sólo tiene el latín no se copian en misa.json:')
    inf.di('  van en misal_latino.json y la app las alcanza por el puntero')
    inf.di('  `la` del formulario. La castellana dice «no disponible», que es')
    inf.di('  lo que se decidió en la pregunta 6 del plan.')
    inf.di('')
    inf.di('  otras misas sin clave del leccionario: %d'
           % cuenta['otras misas sin clave del leccionario'])
    inf.di('    Son la vigilia de san Juan Bautista y la de san Pedro y san')
    inf.di('    Pablo, la vigilia de Pentecostés, la segunda y la tercera de')
    inf.di('    los Difuntos —que el Misal da aparte y el leccionario no')
    inf.di('    numera— y las celebraciones del propio de México y las')
    inf.di('    votivas que el misalito imprimió y el índice no alcanza.')
    inf.di('    Van en misa.json, en `otros`, por su unidad.')

    inf.titulo('Las lecturas en castellano')
    inf.di('  formularios con alguna lectura castellana: %d de %d'
           % (len(lect['bloques']),
              sum(1 for f in F.values() if f['lecturas'])))
    for k in ('lecturas con castellano', 'lecturas sin castellano',
              'formularios sin una sola lectura en castellano'):
        inf.di('  %-44s %5d' % (k, cuenta[k]))
    tot = Counter()
    con = Counter()
    for f in F.values():
        for l in f['lecturas']:
            tot[l['tipo']] += 1
            if l['es']:
                con[l['tipo']] += 1
    inf.di('')
    inf.di('  por tipo de lectura:')
    inf.di('    %-34s %6s %6s %5s' % ('', 'total', 'con es', '%'))
    for t in sorted(tot, key=lambda x: -tot[x]):
        inf.di('    %-34s %6d %6d %4.0f%%'
               % (t, tot[t], con[t], 100.0 * con[t] / tot[t]))
    inf.di('')
    inf.di('  por la ruta con que la fase 5 la halló:')
    for k in sorted(cuenta):
        if k.startswith('lecturas por la ruta de '):
            inf.di('    %-42s %5d' % (k[len('lecturas por la ruta de '):],
                                      cuenta[k]))
    inf.di('')
    nuevas = sum(cuenta['lecturas por la ruta de ' + v]
                 for v in ('versículos', 'día'))
    inf.di('  Las dos rutas que no son la cita —los versículos y el día— son')
    inf.di('  de esta pasada, y traen %d lecturas que la primera versión daba'
           % nuevas)
    inf.di('  por no impresas teniéndolas el misalito impreso. El informe de la')
    inf.di('  fase 5 explica cada una.')
    inf.di('')
    inf.di('  %-44s %5d'
           % ('lecturas que abarcan otros versículos, y se dice',
              cuenta['lecturas que abarcan otros versículos, y se dice']))
    inf.di('  Son las de la ruta del día: las otras dos exigen la misma cita o')
    inf.di('  el mismo conjunto de versículos, así que no pueden diferir. La')
    inf.di('  app las enseña con las dos citas, la del leccionario y la que el')
    inf.di('  misalito imprime: donde el leccionario de México canta otros')
    inf.di('  versículos del mismo salmo, callarlo sería dar por idéntico lo')
    inf.di('  que no lo es. Y cuando la diferencia es sólo de escritura no se')
    inf.di('  dice: es la misma cita, y repetirla sería ruido.')

    inf.titulo('Desarmar la perícopa impresa')
    inf.di('  El misalito imprime la lectura en un bloque corrido que lleva')
    inf.di('  dentro cuatro cosas. Separarlas es de esta fase, y esto es lo')
    inf.di('  que salió:')
    inf.di('')
    for k in ('lecturas con fórmula', 'lecturas sin fórmula reconocida',
              'lecturas con sumario', 'lecturas con cierre',
              'lecturas sin cierre reconocido',
              'lecturas con respuesta del pueblo',
              'salmo o aclamación sin respuesta', 'salmo sin estrofas'):
        inf.di('    %-42s %5d' % (k, cuenta[k]))
    inf.di('')
    inf.di('  El cierre se busca en el texto ya juntado y no en el último')
    inf.di('  renglón: la fuente parte «Palabra / de Dios.» entre dos')
    inf.di('  renglones, y mirando sólo el último se perdían.')
    inf.di('')
    inf.di('  La fórmula es el ancla, y el sumario es lo que va delante de')
    inf.di('  ella: la fuente lo imprime unas veces entre corchetes y otras a')
    inf.di('  pelo, y por sí mismo no se distingue del cuerpo. Las perícopas')
    inf.di('  que no dieron fórmula, una por una:')
    for cita in sorted(raro['sin fórmula reconocida']):
        inf.di('    %s' % cita)
    inf.di('')
    inf.di('  Y no es un fallo del reconocimiento: son los cánticos que')
    inf.di('  hacen de salmo responsorial —el Magníficat y el Benedictus de')
    inf.di('  Lucas 1, los tres cánticos de Daniel 3, el de Isaías 12, el de')
    inf.di('  Ana en 1 Samuel 2, el de Moisés en Deuteronomio 32— que el')
    inf.di('  leccionario trae como lectura y se cantan sin fórmula, más la')
    inf.di('  Pasión según san Juan, que se lee a tres voces y la fuente')
    inf.di('  rotula con la sigla y el reparto de papeles. Las tres restantes')
    inf.di('  sí son erratas de la fuente, y están nombradas: «11, l-11» con')
    inf.di('  ele en vez de uno, y la cita de Ester con «(Neovulgata)»')
    inf.di('  detrás.')
    inf.di('')
    inf.di('  Perícopas en que no se halló el cierre (%d):'
           % len(raro['sin cierre reconocido']))
    for cita in sorted(raro['sin cierre reconocido'])[:40]:
        inf.di('    %s' % cita)
    if len(raro['sin cierre reconocido']) > 40:
        inf.di('    … y %d más' % (len(raro['sin cierre reconocido']) - 40))
    if raro['salmo o aclamación sin respuesta']:
        inf.di('')
        inf.di('  Salmos o aclamaciones sin respuesta del pueblo:')
        for cita in sorted(raro['salmo o aclamación sin respuesta']):
            inf.di('    %s' % cita)

    inf.titulo('El Misal latino')
    for k in ('formularios latinos',
              'formularios latinos que alguna clave usa',
              'formularios latinos sin una pieza'):
        inf.di('  %-44s %5d' % (k, cuenta[k]))
    inf.di('')
    inf.di('  bendiciones solemnes: %d'
           % len(latino['bendiciones']['piezas']))
    inf.di('  oraciones sobre el pueblo: %d'
           % len(latino['super_populum']['piezas']))
    inf.di('')
    inf.di('  Van por su propio nombre y no por clave del leccionario: 451')
    inf.di('  unidades sirven a 1 051 claves, y copiarlo por clave doblaría')
    inf.di('  el fichero sin añadir una palabra.')

    inf.titulo('Los prefacios')
    inf.di('  castellanos del Ordinario : %d' % len(prefacios['prefacios']))
    inf.di('  propios cosechados        : %d' % len(prefacios['propios']))
    inf.di('  latinos sin pareja        : %d' % len(prefacios['solo_latino']))
    for k in ('prefacios castellanos sin pareja latina',
              'prefacios castellanos que ningún formulario cita',
              'prefacios propios con celebración',
              'prefacios propios sin celebración',
              'formularios con prefacio propio cosechado'):
        inf.di('  %-48s %5d' % (k, cuenta[k]))
    inf.di('')
    inf.di('  por grupo, leído del propio título:')
    g = Counter(v['grupo'] for v in prefacios['prefacios'].values())
    for k, n in sorted(g.items()):
        inf.di('    %-20s %3d' % (k, n))

    inf.titulo('El Ordinario, bilingüe y por número de rúbrica')
    inf.di('  entradas: %d' % len(orden['rubricas']))
    con_pref = sum(1 for r in orden['rubricas'] if r.get('pref'))
    inf.di('    de ellas, prefacios (33-82) que apuntan a prefacios.json: %d'
           % con_pref)
    inf.di('    con las dos lenguas: %d'
           % sum(1 for r in orden['rubricas']
                 if r.get('es') and r.get('la')))
    for k in ('rúbricas sin castellano', 'rúbricas sin latín',
              'rúbricas castellanas repetidas'):
        inf.di('  %-44s %5d' % (k, cuenta[k]))
    inf.di('')
    inf.di('  alternativas que el Ordinario deja elegir (la primera se')
    inf.di('  muestra y las demás van detrás de un «O bien», que es lo que se')
    inf.di('  pidió en la pregunta 4):')
    ops_es = [(r['n'], r.get('op_es', 0)) for r in orden['rubricas']
              if r.get('op_es')]
    ops_la = [(r['n'], r.get('op_la', 0)) for r in orden['rubricas']
              if r.get('op_la')]
    inf.di('    rúbricas con alternativa en castellano: %d (%d en total)'
           % (len(ops_es), sum(n for _, n in ops_es)))
    inf.di('    rúbricas con alternativa en latín     : %d (%d en total)'
           % (len(ops_la), sum(n for _, n in ops_la)))
    de_es, de_la = dict(ops_es), dict(ops_la)
    difieren = sorted(set(de_es) | set(de_la),
                      key=lambda s: int(re.match(r'\d+', s).group()))
    difieren = [n for n in difieren if de_es.get(n, 0) != de_la.get(n, 0)]
    inf.di('    rúbricas en que las dos lenguas no dan las mismas: %d'
           % len(difieren))
    for n in difieren:
        inf.di('      rúbrica %-5s castellano %d, latín %d'
               % (n, de_es.get(n, 0), de_la.get(n, 0)))
    inf.di('')
    inf.di('  Y no es que falte ninguna: **los dos libros marcan la elección')
    inf.di('  de otra manera.** El latino la numera y el castellano la mete')
    inf.di('  detrás de un «O bien». Las tres fórmulas del acto penitencial')
    inf.di('  son en castellano las tres opciones de la rúbrica 4 y en latín')
    inf.di('  las rúbricas 4, 5 y 6, cada una entera; de ahí que el')
    inf.di('  castellano cuente tres donde el latín cuenta una. Y en la')
    inf.di('  rúbrica 144 la diferencia es de edición: la editio typica')
    inf.di('  tertia de 2002 sólo trae «Ite, missa est», y las otras')
    inf.di('  despedidas que el castellano traduce se añadieron después. Así')
    inf.di('  que la opción se cuenta por el castellano y el latín se empareja')
    inf.di('  por número de rúbrica, que es lo que los dos comparten.')

    inf.titulo('Los propios de la plegaria eucarística, por el día que son')
    inf.di('  Las cuatro plegarias traen detrás una tira de propios —el')
    inf.di('  «Reunidos en comunión» de la primera y las «Intercesiones')
    inf.di('  particulares» de las otras tres—, y el Ordinario los imprime')
    inf.di('  todos seguidos con la rúbrica que dice cuándo se usa cada uno.')
    inf.di('  Un libro se lee con el dedo y se salta al que toca; una app no,')
    inf.di('  y enseñarlos todos es enseñar en un martes del Tiempo Ordinario')
    inf.di('  lo que se dice en la Vigilia Pascual. Así que se clasifican por')
    inf.di('  la rúbrica, emparejada por su texto, una por una y nombradas:')
    inf.di('')
    for k in ('propios de plegaria, de tiempo', 'propios de plegaria, de '
              'ritual', 'propios de plegaria, de sigue',
              'propios de plegaria sin clasificar'):
        inf.di('    %-44s %5d' % (k, cuenta[k]))
    inf.di('')
    inf.di('  El reparto, plegaria por plegaria:')
    inf.di('')
    for k, v in orden['plegarias'].items():
        for rot, ps in (v.get('propias') or {}).items():
            inf.di('    %s' % v['t'])
            for q in ps:
                inf.di('      %-8s %-44s %s'
                       % (q['clase'], q['rot'] or '—',
                          ' '.join(q.get('u') or [])[:40]))
    inf.di('')
    inf.di('  Y los que el Ordinario mete dentro de las rúbricas numeradas de')
    inf.di('  la plegaria, intercalados con el texto corrido:')
    inf.di('')
    for r in orden['rubricas']:
        vistos = []
        for b in (r.get('es') or []):
            q = b.get('p')
            if q and (not vistos or vistos[-1] != (q['c'], q['r'])):
                vistos.append((q['c'], q['r']))
        for c, rot in vistos:
            inf.di('    rúbrica %-5s %-8s %s' % (r['n'], c, rot))
    inf.di('')
    inf.di('  Y un tramo de fechas, para el único propio al que la unidad del')
    inf.di('  Misal no alcanza:')
    for cual, (a_, b_) in sorted(FECHAS_PROPIO.items()):
        inf.di('    %-12s del %s al %s' % (ROTULO_PROPIO.get(cual, cual),
                                           a_, b_))
    inf.di('  Dentro de la octava de Navidad caen san Esteban el 26, san Juan')
    inf.di('  el 27 y los Santos Inocentes el 28, cuyo formulario es del')
    inf.di('  santoral y no de Navidad; el Misal manda el «Reunidos en')
    inf.di('  comunión» de la Natividad los ocho días, así que la unidad no')
    inf.di('  basta y hace falta la fecha. Las demás las cubre la unidad: en')
    inf.di('  la octava de Pascua no se celebra ningún santo, y la Epifanía,')
    inf.di('  la Ascensión y Pentecostés son un día cada una.')
    inf.di('')
    inf.di('  Las de clase `tiempo` las decide el día litúrgico, y el día lo')
    inf.di('  sabe la app: la unidad del Misal que la fase 5 le dio, y para')
    inf.di('  los domingos el día de la semana de la fecha. Las de clase')
    inf.di('  `ritual` las decide la misa que se celebra —un bautismo, una')
    inf.di('  boda, un funeral— y eso el calendario no lo sabe, así que la')
    inf.di('  app no las esconde por el día: las deja juntas y aparte,')
    inf.di('  rotuladas por lo que son. Las de clase `sigue` no son propio de')
    inf.di('  nada: son el final de la intercesión de la plegaria IV, que el')
    inf.di('  volcado del PDF arrastró a esta tira detrás de un «Junta las')
    inf.di('  manos», y van siempre.')
    if sin_clase:
        inf.di('')
        inf.di('  Rúbricas que parecen abrir un propio y no están en la tabla:')
        for pl, t in sin_clase:
            inf.di('    %-30s «%s»' % (pl, t[:60]))

    inf.titulo('La rúbrica latina se reconoce por el acento')
    inf.di('  El Ordinario de México marca sus rúbricas en rojo y la fase 2')
    inf.di('  lo guardó. El Misal latino se leyó con pdftotext, que no guarda')
    inf.di('  el color; pero el Misal tiene su propia marca, y es')
    inf.di('  tipográfica: imprime acentuado lo que se reza —para')
    inf.di('  recitarlo— y sin acentuar la rúbrica.')
    inf.di('')
    for k in ('párrafos latinos rezados', 'párrafos latinos rúbrica',
              'párrafos latinos rezados sin acento (de la tabla)'):
        inf.di('    %-50s %5d' % (k, cuenta[k]))
    inf.di('')
    inf.di('  **Medida contra el color del castellano**, que es el testigo que')
    inf.di('  esta fase tiene a mano: donde las dos lenguas dan el mismo')
    inf.di('  número de párrafos en la misma opción se pueden comparar, y la')
    inf.di('  marca castellana la leyó la fase 2 del rojo del PDF. No se usa')
    inf.di('  para corregir el latín —sería meter la tipografía de un libro en')
    inf.di('  el otro— sino para saber cuánto se equivoca la regla:')
    inf.di('')
    c, fallos = coteja_rubricas(orden)
    for k in ('rúbricas comparables',
              'rúbricas con distinto número de párrafos',
              'párrafos comparados', 'coinciden', 'discrepan'):
        inf.di('    %-46s %5d' % (k, c[k]))
    if c['párrafos comparados']:
        inf.di('    %-46s %5.2f%%' % ('acuerdo',
                                      100.0 * c['coinciden']
                                      / c['párrafos comparados']))
    inf.di('')
    inf.di('  Las que discrepan, una por una:')
    for n, a, b, t in fallos:
        inf.di('    rúbrica %-5s el castellano dice %s y el acento %s'
               % (n, 'rúbrica' if a else 'rezado',
                  'rúbrica' if b else 'rezado'))
        inf.di('      %s' % t[:92])
    inf.di('')
    inf.di('  Las tres primeras son rúbricas que citan dentro lo que se reza,')
    inf.di('  y lo citado va acentuado («in hac prima salutatione dicit:')
    inf.di('  Dóminus vobíscum», «Sequitur Allelúia»). La de la rúbrica 102 es')
    inf.di('  al revés y la razón es del castellano: «hoc est enim Corpus')
    inf.di('  meum» son las palabras de la consagración, que el Ordinario de')
    inf.di('  México imprime en rojo por solemnidad y no por ser rúbrica.')
    inf.di('')
    inf.di('  Y una medida de una vez, hecha contra el PDF latino, que esta')
    inf.di('  fase no lee porque no está en el repositorio: de las 2 614')
    inf.di('  líneas del Ordo, el color y el acento coinciden en 2 219; y de')
    inf.di('  las 395 que discrepan, 394 son por el color y no por el acento')
    inf.di('  —el PDF deja en negro la mitad de sus rúbricas, «1. Populo')
    inf.di('  congregato, sacerdos cum ministris ad altare accedit» entre')
    inf.di('  ellas—. La única rúbrica roja con acento es el epígrafe «De')
    inf.di('  salute per obœdientiam Christi». Por eso el acento es mejor')
    inf.di('  testigo que el color en este libro.')

    inf.titulo('El apéndice que la fase 1 le pegó al Ordo')
    inf.di('  Las veinte bendiciones solemnes y las veintiocho oraciones')
    inf.di('  sobre el pueblo del APPENDIX AD ORDINEM MISSÆ están pegadas al')
    inf.di('  final de las rúbricas del Ordo, cada una a la rúbrica de su')
    inf.di('  mismo número: la rúbrica 1 —«Populo congregato»— trae detrás la')
    inf.di('  bendición solemne de Adviento y la primera oración sobre el')
    inf.di('  pueblo. Sin quitarlo, la app enseñaría la bendición de Adviento')
    inf.di('  en medio del rito de entrada.')
    inf.di('')
    inf.di('    rúbricas con apéndice pegado : %d'
           % cuenta['rúbricas latinas con apéndice pegado'])
    inf.di('    renglones quitados           : %d'
           % cuenta['renglones de apéndice quitados'])
    inf.di('')
    inf.di('  El recorte está probado por igualdad de texto contra las tablas')
    inf.di('  `bendiciones` y `super_populum` del propio misal_latino.json,')
    inf.di('  que es donde la fase 1 sí las guardó bien: no se pierde nada.')
    if sueltas:
        inf.di('')
        inf.di('  Lo que el apéndice no explica palabra por palabra, y por')
        inf.di('  qué (tabla APENDICE_SUELTAS):')
        for n, f in sueltas:
            inf.di('    rúbrica %s:' % n)
            for x in f:
                inf.di('      %s' % x)
    else:
        inf.di('')
        inf.di('  Del recorte no queda un renglón sin explicar.')

    inf.titulo('Lo que esta fase topa y no es suyo')
    inf.di('  Defectos de fases anteriores que aquí se ven. Quedan nombrados,')
    inf.di('  no tapados:')
    inf.di('')
    inf.di('  · el apéndice pegado al Ordo, de la sección anterior: son 29')
    inf.di('    rúbricas y %d renglones, y lo limpio sería que la fase 1 no'
           % cuenta['renglones de apéndice quitados'])
    inf.di('    los metiera, porque ya los guarda bien en sus propias tablas.')
    inf.di('  · el Misal latino se lee con pdftotext y se pierde el color,')
    inf.di('    **aunque el PDF lo trae**: 5 468 de sus 33 214 líneas van')
    inf.di('    enteras en rojo (0xff0000). No sirve para la rúbrica —el PDF')
    inf.di('    deja en negro la mitad de las suyas— pero sí marca el rótulo')
    inf.di('    de pieza y la capitular, que ahora se adivinan.')
    inf.di('  · nueve perícopas conservan el guión de final de renglón que la')
    inf.di('    fase 4 junta en las demás; esta fase repite la regla al')
    inf.di('    juntar el párrafo, pero el canónico de la fase 4 sigue')
    inf.di('    partido.')
    gemelas, usos, distintas = raya
    inf.di('  · **la raya del intervalo de versículos.** Palabra Viva escribe')
    inf.di('    «1 Co 6,13c–15a.17–20» donde La Santa Misa y el leccionario')
    inf.di('    escriben «1 Co 6,13c-15a.17-20», y el `squeeze` de la fase 5')
    inf.di('    pliega la raya al punto porque la raya es también como una de')
    inf.di('    las dos fuentes marca el salto de capítulo. De ahí que %d'
           % gemelas)
    inf.di('    citas del corpus tengan gemela que sólo difiere en la raya, y')
    inf.di('    que 182 perícopas con la respuesta del pueblo impresa no se')
    inf.di('    alcancen —por eso esta fase sólo halla 2 lecturas con')
    inf.di('    respuesta—. **Medido, cuesta poco:** plegando la raya al')
    inf.di('    guión se recuperarían %d lecturas (%d perícopas distintas) de'
           % (usos, distintas))
    inf.di('    las %d que hoy no tienen castellano, porque las demás ya están'
           % cuenta['lecturas sin castellano'])
    inf.di('    alcanzadas por su gemela con guión. No se arregla aquí: el')
    inf.di('    puente de citas es de la fase 5, y `misa.json` es la decisión')
    inf.di('    auditada; si la app enseñara texto que esa decisión dice que')
    inf.di('    no hay, el fichero dejaría de servir para auditarla.')
    inf.di('    Y de hecho se arregló allí: la ruta de los versículos lee la')
    inf.di('    cita en vez de aplastarla y la raya le da igual, así que lo')
    inf.di('    que aquí queda por recuperar es el residuo que ni siquiera')
    inf.di('    leyéndola se alcanza.')
    inf.di('  · siguen en pie los cinco que nombró la fase 5: los 49')
    inf.di('    formularios del santoral latino sin fecha, las ferias del')
    inf.di('    tiempo de Navidad en un grupo en vez de dos, el trozo del')
    inf.di('    Canon tomado por formulario, el Viernes Santo sin formulario')
    inf.di('    latino y la Cena del Señor sin oración sobre las ofrendas.')

    inf.titulo('Los derechos')
    inf.di('  Riesgo 6 del plan, y queda decidido: **se publica, igual que las')
    inf.di('  horas.** La traducción es la litúrgica aprobada para México y es')
    inf.di('  obra protegida, igual que la de la Liturgia de las Horas que el')
    inf.di('  proyecto ya publica en GitHub Pages, y el criterio es el mismo')
    inf.di('  para las dos. Lo que es de autoría del editor —moniciones,')
    inf.di('  reflexión, oración de los fieles— no entra, y de la parte')
    inf.di('  editorial sólo se conserva la reseña histórica del santo, que es')
    inf.di('  lo que se pidió en la pregunta 5.')
    inf.di('')
    inf.di('  De ahí que `publicar.ps1` tenga ya su paso: `python')
    inf.di('  Missale/src/6_app.py`, entre las horas y `15_app_data.py`, que')
    inf.di('  es el que firma todo lo que hay en app/datos/.')

    inf.titulo('Avisos')
    otros = {k: n for k, n in cuenta.items()
             if k.startswith('piezas que la decisión')}
    if any(otros.values()):
        for k, n in sorted(otros.items()):
            inf.di('  %-44s %5d' % (k, n))
    else:
        inf.di('  Ninguna pieza que la decisión apunte falta de su tabla.')
    inf.guarda()


if __name__ == '__main__':
    main()
