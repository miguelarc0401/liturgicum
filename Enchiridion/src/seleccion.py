# -*- coding: utf-8 -*-
"""Lo que decide el editor del devocionario, en un sitio: `datos/seleccion.json`
—las quitadas, las agregadas y las de la fuente corregidas con formato— y
el texto original de cada una de esas corregidas.

Lo usan dos: el editor del ordenador (editar.py), que después vuelve a
correr la fase 5, y GitHub, que aplica lo que se corrige desde el teléfono
(src/erratas_telefono.py) sin la fase 5, porque la fuente del Thesaurus no
está en el repositorio. Por eso GitHub cambia a la vez las dos cosas:
seleccion.json, para que la fase 5 lo vuelva a hacer igual cuando se corra
en el ordenador, y app/datos/devocionario.json, para publicarlo ya. Los
bloques los compone con las mismas funciones de la fase 5 (parrafos,
corrige_pieza, pieza_nueva), y así lo que publica GitHub es lo mismo que
publicaría el ordenador.

**El original.** Volver una oración a como viene de la fuente es, en el
ordenador, quitar su corrección y rehacer; GitHub no puede rehacer, así que
lo que se publicaría sin la corrección se guarda aparte, en
`datos/originales/<id>.json`, y de ahí sale al volver. Lo escribe la fase 5
cada vez que corre, de la fuente; GitHub, la primera vez que corrige una
desde el teléfono; y se borra al volver al original.

**Al publicar.** Como seleccion.json lo cambian los dos, el ordenador sin
subir y GitHub desde el teléfono, el `git pull` de publicar.ps1 chocaría.
Por eso publicar.ps1, si este ordenador tiene la fuente para rehacer el
devocionario, llama antes a `aparta` —lo de aquí se guarda en .git/ y el
fichero vuelve a lo último subido— y después a `junta`, que pone lo de aquí
encima de lo traído, entrada por entrada; luego corre la fase 5.

    python Enchiridion/src/seleccion.py hay-fuente|aparta|junta
"""

import copy
import datetime
import importlib.util
import io
import json
import os
import re
import subprocess
import sys
from collections import Counter

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(os.path.dirname(AQUI))
_spec = importlib.util.spec_from_file_location('fase5',
                                               os.path.join(AQUI, '5_app.py'))
f5 = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(f5)

SELECCION = f5.SELECCION
ORIGINALES = f5.ORIGINALES
DEVOCIONARIO = 'devocionario.json'

NOTA = ('Lo que el editor del devocionario ha decidido: las oraciones que '
        'quitó, por su id; las que agregó, con su texto, y las de la fuente '
        'que corrigió con formato, por su id y con el texto de la lengua que '
        'cambió. Lo escribe Enchiridion/src/editar.py —o GitHub, con lo que '
        'se corrige desde el teléfono— y lo aplica la fase 5.')

MAX_TEXTO = 30000
_RX_ID = re.compile(r'^[A-Za-z0-9_]{1,40}$')


class Fallo(Exception):
    """Lo que no se puede hacer, dicho para quien lo pidió."""


def hoy():
    return datetime.date.today().isoformat()


def lee():
    if not os.path.exists(SELECCION):
        return {'nota': NOTA, 'quitadas': {}, 'nuevas': [], 'corregidas': {}}
    with io.open(SELECCION, encoding='utf-8') as fh:
        s = json.load(fh)
    return {'nota': NOTA, 'quitadas': s.get('quitadas') or {},
            'nuevas': s.get('nuevas') or [],
            'corregidas': s.get('corregidas') or {}}


def escribe(s):
    # sin corregidas, el fichero se queda como era antes de que las hubiera
    if not s.get('corregidas'):
        s = {k: v for k, v in s.items() if k != 'corregidas'}
    with io.open(SELECCION, 'w', encoding='utf-8', newline='\n') as fh:
        json.dump(s, fh, ensure_ascii=False, indent=1)
        fh.write('\n')


# ------------------------------------------------------------- el original
def _ruta(pid):
    if not _RX_ID.match(pid or ''):
        raise Fallo('Ese id de oración no es válido.')
    return os.path.join(ORIGINALES, pid + '.json')


def guarda_original(p):
    """Lo que se publica ahora de una pieza de la fuente, para volver a ello,
    con la hechura de la fase 5 (original_de). No se pisa: el original es el
    de la primera vez."""
    if not os.path.exists(_ruta(p['id'])):
        f5.escribe_original(f5.original_de(p))


def lee_original(pid):
    ruta = _ruta(pid)
    if not os.path.exists(ruta):
        return None
    with io.open(ruta, encoding='utf-8') as fh:
        return json.load(fh)


def borra_original(pid):
    ruta = _ruta(pid)
    if os.path.exists(ruta):
        os.remove(ruta)


# ------------------------------------------------ lo que manda el teléfono
def _textos(pedido):
    """La lengua que llega con texto se pone; la que llega con null vuelve a
    la de la fuente; la que no llega se queda como está."""
    t = {}
    for k in ('la', 'es'):
        if k not in pedido:
            continue
        v = pedido[k]
        if v is None:
            t[k] = None
            continue
        if not isinstance(v, str):
            raise Fallo('El texto llegó mal escrito.')
        v = v.strip()
        if not v:
            raise Fallo('El texto %s no puede quedar vacío.'
                        % ('latino' if k == 'la' else 'castellano'))
        if len(v) > MAX_TEXTO:
            raise Fallo('El texto es demasiado largo.')
        t[k] = v
    return t


def _desde_original(p, o):
    """La pieza otra vez con el texto de su original."""
    p['b'] = o['b']
    p['pal'] = o.get('pal') or 0
    for k in ('es', 'tes', 'fes'):
        if k in o:
            p[k] = o[k]
        else:
            p.pop(k, None)
    p.pop('corr', None)


def formato(pedido, pub):
    """Un pedido del cuadro con formato hecho en el teléfono: {pieza, la?,
    es?} o {pieza, original: true}. Cambia seleccion.json y la pieza de
    app/datos/devocionario.json (`pub`, un erratas.Publicados), y vuelve a
    poner encima la fe de erratas, como la fase 5. Devuelve qué hizo."""
    import erratas
    pid = str(pedido.get('pieza') or '')
    _ruta(pid)
    original = bool(pedido.get('original'))
    textos = {} if original else _textos(pedido)
    if not original and not textos:
        raise Fallo('El pedido no trae ningún texto.')
    dev = pub.obj(DEVOCIONARIO)
    i = next((j for j, x in enumerate(dev['piezas']) if x['id'] == pid), None)
    if i is None:
        raise Fallo('Esa oración ya no está en el devocionario.')
    # se trabaja en una copia, y entra en el libro sólo si todo ha ido bien
    p = copy.deepcopy(dev['piezas'][i])
    s = lee()
    cuenta = Counter()
    if p.get('nueva'):
        # una agregada: su texto es el de seleccion.json, y se rehace entera
        if original:
            raise Fallo('Una oración agregada no tiene original: es la que '
                        'escribiste.')
        n = next((x for x in s['nuevas'] if x['id'] == pid), None)
        if n is None:
            raise Fallo('Esa oración agregada ya no está en seleccion.json.')
        # null quita esa lengua (el «Deshacer» de la que se le añadió); si
        # no queda ninguna, pieza_nueva() no la hace y se dice abajo
        for k, v in textos.items():
            n[k] = v or ''
        n['cambio'] = hoy()
        d = f5.pieza_nueva(n, cuenta)
        if d is None:
            raise Fallo('La oración se quedaría sin texto.')
        for k in ('b', 'pal', 'es', 'tes', 'fes'):
            if k in d:
                p[k] = d[k]
            else:
                p.pop(k, None)
        hecho = 'agregada corregida: ' + (n.get('tla') or n.get('tes') or pid)
        borra = False
    else:
        c = s['corregidas']
        entrada = c.get(pid)
        o = lee_original(pid)
        if original:
            if entrada is None:
                raise Fallo('Esa oración no tenía cambios.')
            if o is None:
                raise Fallo('No está guardado su texto original: vuelve a '
                            'él desde el ordenador.')
            del c[pid]
            entrada = None
        else:
            if entrada is None:
                if o is None:
                    guarda_original(p)
                    o = lee_original(pid)
                entrada = {'tla': p.get('tla') or '', 'tes': p.get('tes') or '',
                           'src': p.get('src') or '', 'fecha': hoy()}
            elif o is None:
                raise Fallo('No está guardado su texto original, y sin él no '
                            'se puede rehacer: corrígela desde el ordenador.')
            for k, v in textos.items():
                if v is None:
                    entrada.pop(k, None)
                else:
                    entrada[k] = v
            if 'la' in entrada or 'es' in entrada:
                entrada['cambio'] = hoy()
                c[pid] = entrada
            else:
                c.pop(pid, None)
                entrada = None
        # siempre desde el original, como la fase 5 desde la fuente: lo que
        # no cambia esta vez sale como estaba
        _desde_original(p, o)
        if entrada is not None:
            f5.corrige_pieza(p, entrada, cuenta)
            hecho = 'corregida con formato: ' + (p.get('tla') or pid)
        else:
            hecho = 'de vuelta al original: ' + (p.get('tla') or pid)
        borra = entrada is None
    p['k'] = f5.clave_de_busqueda(p)
    dev['piezas'][i] = f5.ordena(p)
    erratas.aplica(DEVOCIONARIO, dev)
    pub.guarda(DEVOCIONARIO)
    escribe(s)
    if borra:
        borra_original(pid)
    return hecho


# ------------------------------------------------------ al publicar (ps1)
REL = 'Enchiridion/datos/seleccion.json'
REL_ORIGINALES = 'Enchiridion/datos/originales'
APARTADO = os.path.join(RAIZ, '.git', 'seleccion_apartada.json')


def _git(*args):
    return subprocess.run(['git'] + list(args), cwd=RAIZ,
                          capture_output=True, text=True, encoding='utf-8')


def hay_fuente():
    """Si este ordenador puede rehacer el devocionario: el volcado de la
    fuente no está en el repositorio."""
    return os.path.exists(os.path.join(f5.TRABAJO, 'piezas_ecl.json'))


def _norm(s):
    s = s or {}
    return {'quitadas': s.get('quitadas') or {}, 'nuevas': s.get('nuevas') or [],
            'corregidas': s.get('corregidas') or {}}


def _junta(base, local, remoto, avisos):
    """Lo que cambió de `base` a `local` puesto encima de `remoto`, entrada
    por entrada. Si las dos cambiaron la misma, gana la de aquí."""
    base, local = _norm(base), _norm(local)
    out = _norm(copy.deepcopy(remoto))
    out['nota'] = NOTA
    for k in ('quitadas', 'corregidas'):
        b, l, r = base[k], local[k], out[k]
        for pid in list(b) + [x for x in l if x not in b]:
            if b.get(pid) == l.get(pid):
                continue
            if r.get(pid) != b.get(pid) and r.get(pid) != l.get(pid):
                avisos.append('%s %s: cambiada aquí y en el teléfono; se queda '
                              'la de aquí.' % (k, pid))
            if pid in l:
                r[pid] = l[pid]
            else:
                r.pop(pid, None)
    bm = {n['id']: n for n in base['nuevas']}
    lm = {n['id']: n for n in local['nuevas']}
    for nid in list(bm) + [x for x in lm if x not in bm]:
        if bm.get(nid) == lm.get(nid):
            continue
        i = next((j for j, n in enumerate(out['nuevas']) if n['id'] == nid),
                 None)
        if (i is not None and out['nuevas'][i] != bm.get(nid)
                and out['nuevas'][i] != lm.get(nid)):
            avisos.append('nuevas %s: cambiada aquí y en el teléfono; se queda '
                          'la de aquí.' % nid)
        if nid in lm:
            if i is None:
                out['nuevas'].append(lm[nid])
            else:
                out['nuevas'][i] = lm[nid]
        elif i is not None:
            del out['nuevas'][i]
    return {'nota': NOTA, 'quitadas': out['quitadas'], 'nuevas': out['nuevas'],
            'corregidas': out['corregidas']}


def junta():
    """Después del pull: lo apartado, encima de lo que ha llegado."""
    if not os.path.exists(APARTADO):
        return
    with io.open(APARTADO, encoding='utf-8') as fh:
        a = json.load(fh)
    avisos = []
    with io.open(SELECCION, encoding='utf-8') as fh:
        remoto = json.load(fh)
    escribe(_junta(a['base'], a['local'], remoto, avisos))
    os.remove(APARTADO)
    print('  lo cambiado aquí en seleccion.json, junto otra vez con el fichero')
    for x in avisos:
        print('  AVISO ' + x)


def aparta():
    """Antes del pull: lo de aquí, a .git/, y el fichero como se subió. Los
    originales se tiran, que los vuelve a escribir la fase 5."""
    # lo de una vez anterior que se quedó sin juntar (falló el pull) se
    # junta primero con lo de ahora, que no se pierda
    junta()
    r = _git('show', 'HEAD:' + REL)
    if r.returncode != 0 or not os.path.exists(SELECCION):
        return
    base = json.loads(r.stdout)
    with io.open(SELECCION, encoding='utf-8') as fh:
        local = json.load(fh)
    if _norm(base) != _norm(local):
        with io.open(APARTADO, 'w', encoding='utf-8', newline='\n') as fh:
            json.dump({'base': base, 'local': local}, fh, ensure_ascii=False)
        r = _git('checkout', '--', REL)
        if r.returncode != 0:
            os.remove(APARTADO)
            sys.exit('no he podido dejar seleccion.json como se subió: '
                     + r.stderr.strip())
        print('  lo cambiado aquí en seleccion.json, apartado mientras se trae '
              'lo de GitHub')
    if _git('ls-files', REL_ORIGINALES).stdout.strip():
        _git('checkout', '--', REL_ORIGINALES)
    for f in _git('ls-files', '--others', '--exclude-standard',
                  REL_ORIGINALES).stdout.split():
        os.remove(os.path.join(RAIZ, f))


if __name__ == '__main__':
    sys.stdout.reconfigure(errors='replace')
    orden = sys.argv[1] if len(sys.argv) > 1 else ''
    if orden == 'hay-fuente':
        print('si' if hay_fuente() else 'no')
    elif orden == 'aparta':
        aparta()
    elif orden == 'junta':
        junta()
    else:
        sys.exit('uso: seleccion.py hay-fuente|aparta|junta')
