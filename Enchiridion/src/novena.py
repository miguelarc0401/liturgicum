# -*- coding: utf-8 -*-
"""La Novena de Aguinaldos, del texto fuente a la app.

El cuadernillo lo trajo el usuario el 2026-12-16 en PDF. Su texto, con los
gozos y los villancicos devueltos a sus versos, está en
`Enchiridion/datos/novena_aguinaldos.txt` (la marca se explica arriba de
ese fichero); esta fase lo lee, le pone las reparaciones de abajo y escribe
`app/datos/novena.json`, que es lo que reza `app/novena.js`.

**Las reparaciones van nombradas.** El texto fuente es el del PDF tal cual;
lo que aquí se corrige son erratas del cuadernillo, cada una con su razón,
y cada una ha de encontrar su texto tantas veces como dice: si el fuente
cambia y una deja de casar, la fase para y lo dice. Lo que parece errata
pero no se ha podido comprobar se deja como está y se apunta en DUDAS, que
salen en el informe (`Enchiridion/datos/novena_qa.txt`).

Lo que sale:

    partes        las oraciones de todos los días (todos, virgen, jose,
                  gozos, nino), cada una {t: rótulo, st: subtítulo,
                  v: 1 si va en verso, ps: párrafos}
    dias          las nueve consideraciones, en el mismo formato
    villancicos   [{t, a: autor u origen, ps}]

Cada párrafo es [clase, texto]: «p» prosa, «r» rúbrica, «e» estrofa (los
versos separados por «\\n») y «c» estribillo, lo que repiten todos.

    python Enchiridion/src/novena.py
"""

import json
import os
import re
import sys
import unicodedata
from collections import OrderedDict

RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(
    os.path.abspath(__file__))))
FUENTE = os.path.join(RAIZ, 'Enchiridion', 'datos', 'novena_aguinaldos.txt')
SALIDA = os.path.join(RAIZ, 'app', 'datos', 'novena.json')
QA = os.path.join(RAIZ, 'Enchiridion', 'datos', 'novena_qa.txt')

# la fe de erratas de la app (src/erratas.py): lo corregido desde la app se
# vuelve a poner cada vez que se rehace, y publicar.ps1 lo rehace siempre
sys.path.append(os.path.join(RAIZ, 'src'))
import erratas  # noqa: E402

DIAS = ['primero', 'segundo', 'tercero', 'cuarto', 'quinto', 'sexto',
        'séptimo', 'octavo', 'noveno']

# (parte, antes, después, cuántas veces, por qué). «parte» es la clave de la
# parte, «villancicos» o «*» (cualquiera). Un «después» vacío quita el
# párrafo entero.
REPARACIONES = [
    # --- las oraciones de todos los días
    ('virgen', '(Para todos los días)', '', 1,
     'el rótulo del cuadernillo: en la app todas las de cada día lo son'),
    ('nino', '(Para todos los días)', '', 1,
     'el rótulo del cuadernillo: en la app todas las de cada día lo son'),
    ('virgen', 'que tu misma prepares', 'que tú misma prepares', 1,
     'tilde del pronombre'),
    ('virgen', 'divina ternura con la que guardaste tu,',
     'divina ternura con que lo aguardaste tú,', 1,
     'la frase no se entiende; es «con que lo aguardaste tú», como la '
     'imprimen las ediciones colombianas (El Tiempo)'),
    ('virgen', '(Se reza nueve veces el Avemaría)',
     '(Se reza tres veces el Avemaría)', 1,
     'no es errata: el cuadernillo dice nueve y el usuario decidió el '
     '2026-12-16 que se reza como se suele, tres'),
    ('nino', 'Acordados ¡Oh', 'Acordaos ¡Oh', 1, 'errata: «acordaos»'),
    ('nino', 'en Tí ¡Oh', 'en Ti ¡Oh', 1, '«ti» no lleva tilde'),
    ('nino', 'a Tí ¡Oh', 'a Ti ¡Oh', 1, '«ti» no lleva tilde'),
    ('nino', 'despacharas favorablemente', 'despacharás favorablemente', 1,
     'tilde del futuro, como «acogerás»'),
    # --- los gozos
    ('gozos', 'para rescatarnos.\nY que un niño débil',
     'para rescatarnos.\n¡Y que un niño débil', 1,
     'falta el signo de apertura de la exclamación'),
    ('gozos', 'de José, que en lo alto\npresentan al orbe',
     'de Jesé, que en lo alto\npresentas al orbe', 1,
     'es la raíz de Jesé (Is 11, 1; la antífona «O radix Iesse»), y el '
     'verbo va con ella; así lo imprime El País de Cali'),
    ('gozos', 'Vé ante mis ojos,', '¡Ven ante mis ojos,', 1,
     '«¡Ven!», como el resto de los gozos; con «vé» el verso pierde una '
     'sílaba, y falta el signo de apertura'),
    ('gozos', 'Bese ya tus plantes,', '¡Bese ya tus plantas,', 1,
     'errata: «plantas»; y el signo de apertura'),
    ('gozos', 'Prosternado en tierra', '¡Prosternado en tierra', 1,
     'falta el signo de apertura de la exclamación'),
    ('gozos', 'tardes tanto !', 'tardes tanto!', 1, 'espacio de más'),
    # --- las consideraciones
    ('dia1', 'y contemplan la vida', 'y contemplar la vida', 1,
     'va con «debemos datar… y contemplar»'),
    ('dia2', '¡Con qué adorables delicias. Con qué',
     '¡Con qué adorables delicias, con qué', 1,
     'el punto partía la exclamación, que cierra al final'),
    ('dia2', 'pronunciase el Si que', 'pronunciase el Sí que', 1,
     'es el «sí» de María'),
    ('dia2', 'voluntad divina!.', 'voluntad divina!', 1,
     'punto de más tras la exclamación'),
    ('dia3', 'su Encarneción,', 'su Encarnación,', 1, 'errata'),
    ('dia4', 'contemplado al Niño', 'contemplando al Niño', 1, 'errata'),
    ('dia4', 'NO habla', 'No habla', 1, 'mayúscula de más'),
    ('dia4', 'en tiernos efectos', 'en tiernos afectos', 1,
     'errata: «afectos», los del corazón'),
    ('dia5', 'Tal era la vida de expectativa de María!',
     '¡Tal era la vida de expectativa de María!', 1,
     'falta el signo de apertura de la exclamación'),
    ('dia5', 'sino pensamos que', 'sino pensemos que', 1,
     'va con «no nos contentemos… sino pensemos»'),
    ('dia6', 'Más Dios lo tenía', 'Mas Dios lo tenía', 1,
     '«mas», la conjunción, va sin tilde'),
    ('dia6', 'querer si no lo que', 'querer sino lo que', 1,
     '«sino», la conjunción'),
    ('dia7', 'que El mismo ha formado', 'que Él mismo ha formado', 1,
     'tilde del pronombre'),
    ('dia8', 'Oh! Divino Niño de Belén!', '¡Oh Divino Niño de Belén!', 1,
     'la exclamación estaba abierta con el signo de cerrar'),
    ('dia8', 'también el nuestro!.', 'también el nuestro!', 1,
     'punto de más tras la exclamación'),
    ('dia8', 'al vera a su Madre', 'al ver a su Madre', 1, 'errata'),
    ('dia9', 'en los transporte de una', 'en los transportes de una', 1,
     'errata'),
    ('dia9', 'Oh, adorable Niño!', '¡Oh, adorable Niño!', 1,
     'falta el signo de apertura de la exclamación'),
    ('dia9', ' (Todo lo demás como el día primero)', '', 1,
     'la rúbrica del cuadernillo, que da el resto sólo en el día primero: '
     'la app lo pone entero cada día'),
    # --- los villancicos
    ('villancicos', 'Cuáles son tus sueños,\ndilo alma mía, mas.\n'
     '¿Qué es lo que murmuras?',
     '¿Cuáles son tus sueños?,\ndilo, alma mía.\n'
     'Mas, ¿qué es lo que murmuras?', 1,
     'la puntuación pegaba el «mas» a la frase de antes; y faltaba el '
     'signo de apertura de la pregunta'),
]

# Lo que parece errata y no se ha podido comprobar: se deja como lo da el
# cuadernillo, y lo dice el informe.
DUDAS = [
    ('todos', 'En torno a él os ofrezco',
     'quizá «En retorno de él os ofrezco» (en retribución del beneficio); '
     'no se ha encontrado impreso'),
    ('dia8', 'se les deshace a causa de su pobreza',
     '«deshace» no se entiende; quizá «desecha» o «desaira»'),
    ('dia8', 'Estos días que tantos han pasado',
     'el verbo va en singular («ha sido… un día»): quizá «Este día»'),
]


def nfc(t):
    return unicodedata.normalize('NFC', t)


def lee_fuente():
    """Las partes del texto fuente, en su orden: [clave, rótulo, subtítulo,
    verso, bloques]; los villancicos, aparte. Un bloque es la lista de
    renglones entre dos renglones en blanco."""
    partes = []
    villancicos = []
    actual = None
    bloque = []

    def cierra():
        nonlocal bloque
        if bloque and actual is not None:
            actual['bloques'].append(bloque)
        bloque = []

    for crudo in open(FUENTE, encoding='utf-8').read().split('\n'):
        ln = nfc(crudo.rstrip())
        if ln.startswith('# ') or ln == '#':
            continue
        if ln.startswith('@ '):
            cierra()
            c = [x.strip() for x in ln[2:].split('|')] + ['', '', '']
            actual = OrderedDict([('clave', c[0]), ('t', c[1]), ('st', c[2]),
                                  ('v', c[3] == 'verso'), ('bloques', [])])
            partes.append(actual)
            continue
        if ln.startswith('## '):
            cierra()
            c = [x.strip() for x in ln[3:].split('|')] + ['']
            actual = OrderedDict([('clave', 'villancicos'), ('t', c[0]),
                                  ('a', c[1]), ('v', True), ('bloques', [])])
            villancicos.append(actual)
            continue
        if not ln.strip():
            cierra()
            continue
        bloque.append(ln)
    cierra()
    return partes, villancicos


def parrafos(parte):
    """Los bloques de una parte, a párrafos [clase, texto]."""
    ps = []
    for b in parte['bloques']:
        if len(b) == 1 and re.fullmatch(r'_.+_', b[0]):
            ps.append(['r', b[0][1:-1]])
            continue
        if not parte['v']:
            ps.append(['p', re.sub(r'\s+', ' ', ' '.join(b)).strip()])
            continue
        # en verso, el bloque se parte donde empieza o acaba el estribillo
        tramo, clase = [], None
        for ln in b:
            k = 'c' if ln.startswith('> ') else 'e'
            t = ln[2:] if k == 'c' else ln
            if clase and k != clase:
                ps.append([clase, '\n'.join(tramo)])
                tramo = []
            clase = k
            tramo.append(t)
        if tramo:
            ps.append([clase, '\n'.join(tramo)])
    return ps


def repara(todas, informe):
    """Pone las reparaciones; para si alguna no casa las veces que dice."""
    mal = []
    for parte, antes, despues, veces, por in REPARACIONES:
        antes, despues = nfc(antes), nfc(despues)
        n = 0
        for p in todas:
            if parte not in ('*', p['clave']):
                continue
            for par in p['ps']:
                k = par[1].count(antes)
                if k:
                    n += k
                    par[1] = par[1].replace(antes, despues)
        if n != veces:
            mal.append('%s: «%s» sale %d veces y se esperaban %d'
                       % (parte, antes, n, veces))
        informe.append('%-11s «%s» → «%s»  (%s)'
                       % (parte, antes.replace('\n', ' / '),
                          despues.replace('\n', ' / ') or 'fuera', por))
    for p in todas:
        p['ps'] = [par for par in p['ps'] if par[1].strip()]
    if mal:
        raise SystemExit('novena.py: reparaciones que no casan:\n  '
                         + '\n  '.join(mal))


def main():
    partes, villancicos = lee_fuente()
    for p in partes + villancicos:
        p['ps'] = parrafos(p)
    informe = []
    repara(partes + villancicos, informe)

    claves = [p['clave'] for p in partes]
    fijas = ['todos', 'virgen', 'jose', 'gozos', 'nino']
    dias = ['dia%d' % i for i in range(1, 10)]
    faltan = [k for k in fijas + dias + ['villancicos'] if k not in claves]
    if faltan:
        raise SystemExit('novena.py: faltan partes: %s' % ', '.join(faltan))
    de = {p['clave']: p for p in partes}

    def sale(p, con_autor=False):
        o = OrderedDict([('t', p['t'])])
        if p.get('st'):
            o['st'] = p['st']
        if con_autor:
            o['a'] = p.get('a', '')
        if p['v']:
            o['v'] = 1
        o['ps'] = p['ps']
        return o

    datos = OrderedDict([
        ('titulo', 'Novena de Aguinaldos'),
        ('fuente', 'Novena de Aguinaldos, cuadernillo en PDF de 2016 (18 '
                   'páginas), con las erratas corregidas que se nombran en '
                   'Enchiridion/src/novena.py'),
        ('partes', OrderedDict((k, sale(de[k])) for k in fijas)),
        ('dias', [sale(de[k]) for k in dias]),
        ('villancicos', [sale(v, True) for v in villancicos]),
    ])
    erratas.aplica('novena.json', datos)
    with open(SALIDA, 'w', encoding='utf-8', newline='\n') as fh:
        json.dump(datos, fh, ensure_ascii=False, separators=(',', ':'))
    tam = os.path.getsize(SALIDA)

    # lo que el texto ya no trae tal cual —una duda que alguien corrigió—
    # deja de ser duda
    texto = json.dumps(datos, ensure_ascii=False)
    dudas = ['%-11s «%s»: %s' % (p, t, por) for p, t, por in DUDAS
             if nfc(t) in texto]
    n_ps = sum(len(p['ps']) for p in partes + villancicos)
    lineas = ['# La Novena de Aguinaldos — informe de la fase', '',
              'fuente: ' + os.path.relpath(FUENTE, RAIZ).replace(os.sep, "/"),
              'partes: %d fijas, %d días, %d villancicos'
              % (len(fijas), len(dias), len(villancicos)),
              'párrafos: %d' % n_ps,
              'novena.json: %d bytes' % tam, '',
              '## Reparaciones (%d)' % len(REPARACIONES)] + informe + [
              '', '## Dudas: se dejan como las da el cuadernillo (%d)'
              % len(dudas)] + dudas
    with open(QA, 'w', encoding='utf-8', newline='\n') as fh:
        fh.write('\n'.join(lineas) + '\n')
    print('novena.json: %d partes fijas, %d días, %d villancicos, '
          '%d párrafos, %d reparaciones, %d dudas, %d bytes'
          % (len(fijas), len(dias), len(villancicos), n_ps,
             len(REPARACIONES), len(dudas), tam))


if __name__ == '__main__':
    main()
