# -*- coding: utf-8 -*-
"""Fase 1 — traer los cantos gregorianos de Verbum Gloriae.

La fuente la dio el usuario el 2026-12-24: el repertorio de cantos «ad
libitum» de <https://www.verbumgloriae.es/cantos/repertorio/>, y con él los
Ordinarios de la Misa del mismo sitio, que son el Kyriale propiamente dicho.
Todo lo que publica va con licencia copyleft (equivale, dice él, a la CC
CompartirIgual 4.0): <https://www.verbumgloriae.es/licencia-copyleft/>.
Las misas y los credos que allí no están vienen de GregoBase, de una vez.

De cada canto se baja la página —el texto en latín y en castellano, el uso,
los libros de donde sale— y la partitura en GABC, que es la notación
cuadrada escrita en letras: pesa 3 kB donde la imagen pesa un mega, y la app
la dibuja al ancho que haya. El GABC lo tiene alojado en MEGA, detrás del
botón «Descargar GABC» de la página: se pide por la dirección pública que da
ese botón y se descifra con la llave que lleva ella misma.

Van a `cache/kyriale/`, que no entra en el repositorio, tal como vienen. De
pocas en pocas y con una pausa, que es un sitio ajeno.

    python Kyriale/src/1_bajar.py            # baja lo que falte
    python Kyriale/src/1_bajar.py --forzar   # lo trae todo de nuevo
"""

import base64
import html
import json
import os
import re
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(
    os.path.abspath(__file__))))
CACHE = os.path.join(RAIZ, 'cache', 'kyriale')
SITIO = 'https://www.verbumgloriae.es/'
INDICES = {'repertorio': 'cantos/repertorio/', 'ordinarios': 'cantos/ordinarios/'}
AGENTE = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) (uso personal y de estudio)'
MEGA = 'https://g.api.mega.co.nz/cs'
# El botón del GABC de estos cantos lleva a otra cosa (al MP3): la partitura
# se toma de GregoBase, con el número que la propia página da como fuente.
EN_GREGOBASE = {'maria-mater-gratiae': 3030}
# Y de ahí salen también las misas y los credos que el sitio no tiene, que el
# usuario pidió el mismo día: el paquete del Kyriale, 240 kB de una vez.
GREGOBASE = 'https://gregobase.net/'
KYRIALE = 'downloads/gabc/usage-ky.zip'
A_LA_VEZ = 4
PAUSA = 0.2
REINTENTOS = 3


def pide(url, cuerpo=None):
    for intento in range(REINTENTOS):
        try:
            pet = urllib.request.Request(url, data=cuerpo, headers={
                'User-Agent': AGENTE, 'Content-Type': 'application/json'}
                if cuerpo else {'User-Agent': AGENTE})
            with urllib.request.urlopen(pet, timeout=40) as r:
                datos = r.read()
            time.sleep(PAUSA)
            return datos
        except Exception as e:
            if intento + 1 == REINTENTOS:
                raise IOError('%s: %s' % (url, e))
            time.sleep(2 * (intento + 1))


def guardado(nombre, trae, forzar=False):
    """Lo que hay en la caché con ese nombre; si no está, se trae."""
    ruta = os.path.join(CACHE, nombre)
    if not forzar and os.path.exists(ruta) and os.path.getsize(ruta):
        return open(ruta, 'rb').read()
    datos = trae()
    with open(ruta, 'wb') as fh:
        fh.write(datos)
    return datos


def pagina(url):
    """Una página entera. Tres de ellas las sirve cortadas, que así se las
    guardó su propia caché; con cualquier cosa detrás del «?» las compone de
    nuevo, y llegan enteras."""
    for u in (url, url + '?completa=1'):
        datos = pide(u)
        if b'</html>' in datos.lower():
            return datos
    raise IOError('%s: llegó cortada' % url)


def de_mega(enlace):
    """Un fichero público de MEGA: la llave va en el propio enlace, detrás
    de la almohadilla, y son 32 bytes; los 16 de AES salen de doblarlos, y
    el contador empieza por los 8 que siguen."""
    m = re.match(r'https://mega\.nz/(?:file/([\w-]+)#|#!([\w-]+)!)([\w-]+)', enlace)
    if not m:
        raise IOError('no entiendo el enlace: ' + enlace)
    asa, llave = m.group(1) or m.group(2), m.group(3)
    k = base64.urlsafe_b64decode(llave + '=' * (-len(llave) % 4))
    if len(k) != 32:
        raise IOError('la llave no mide lo que debe: ' + enlace)
    aes = bytes(a ^ b for a, b in zip(k[:16], k[16:]))
    r = json.loads(pide(MEGA, json.dumps(
        [{'a': 'g', 'g': 1, 'ssl': 2, 'p': asa}]).encode()))
    if not isinstance(r, list) or not isinstance(r[0], dict) or 'g' not in r[0]:
        raise IOError('MEGA no lo da (%s): %s' % (r, enlace))
    cifrado = pide(r[0]['g'])
    if len(cifrado) != r[0]['s']:
        raise IOError('llegó cortado: ' + enlace)
    d = Cipher(algorithms.AES(aes), modes.CTR(k[16:24] + b'\0' * 8)).decryptor()
    return d.update(cifrado) + d.finalize()


def cantos(indice):
    """Las direcciones de los cantos que nombra un índice, en su orden."""
    s = indice.decode('utf-8')
    s = s[s.index('id="main-content"'):]
    vistos = []
    for u in re.findall(r'href="%sproject/([^"/]+)/"' % re.escape(SITIO), s):
        if u not in vistos:
            vistos.append(u)
    return vistos


def enlaces_gabc(pag):
    """Las partituras de una página: el botón «Descargar GABC», o los cinco
    «Notación en GABC» que trae una misa, uno por canto."""
    return [html.unescape(u) for u in re.findall(
        r'href="(https://mega\.nz/[^"]+)"[^>]*>\s*(?:Descargar|Notación en) GABC',
        pag.decode('utf-8'))]


def de_gregobase(num):
    """La misma pieza en GregoBase, de donde el sitio dice haberla tomado;
    sus transcripciones son de dominio público (CC0)."""
    return pide('%sapi/chants/%d/gabc' % (GREGOBASE, num))


def gabc(trae):
    datos = trae()
    try:
        if '%%' in datos.decode('utf-8-sig'):
            return datos
    except UnicodeDecodeError:
        pass
    raise IOError('lo que da el enlace no es GABC')


def uno(slug, forzar):
    """La página y la partitura de un canto. Devuelve qué ha fallado."""
    try:
        pag = guardado(slug + '.html',
                       lambda: pagina(SITIO + 'project/' + slug + '/'), forzar)
        enlaces = enlaces_gabc(pag)
        if not enlaces:
            return slug + ': la página no da GABC'
        for i, enlace in enumerate(enlaces):
            nombre = slug + ('.%d' % (i + 1) if len(enlaces) > 1 else '')
            trae = (lambda: de_gregobase(EN_GREGOBASE[slug])) \
                if slug in EN_GREGOBASE else (lambda: de_mega(enlace))
            guardado(nombre + '.gabc', lambda: gabc(trae), forzar)
    except IOError as e:
        return '%s: %s' % (slug, e)
    return None


def main():
    forzar = '--forzar' in sys.argv[1:]
    os.makedirs(CACHE, exist_ok=True)
    slugs = []
    for nombre, u in INDICES.items():
        suyos = cantos(guardado('_%s.html' % nombre,
                                lambda: pagina(SITIO + u), forzar))
        print('%s: %d cantos' % (nombre, len(suyos)))
        slugs += [s for s in suyos if s not in slugs]
    paquete = guardado('_gregobase_ky.zip',
                       lambda: pide(GREGOBASE + KYRIALE), forzar)
    if not paquete.startswith(b'PK'):
        raise SystemExit('lo que da GregoBase no es el paquete del Kyriale')
    with ThreadPoolExecutor(A_LA_VEZ) as ex:
        fallos = [f for f in ex.map(lambda s: uno(s, forzar), slugs) if f]
    for f in fallos:
        print('  !', f)
    print('%d cantos, %d sin completar, en %s' % (
        len(slugs), len(fallos), os.path.relpath(CACHE, RAIZ)))


if __name__ == '__main__':
    main()
