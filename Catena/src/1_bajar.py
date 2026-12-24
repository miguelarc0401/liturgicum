# -*- coding: utf-8 -*-
"""Fase 1 — traer la Catena Aurea castellana de la Biblia Clerus.

La fuente es la que dio el usuario el 2026-12-22: la exposición de santo
Tomás de Aquino sobre los cuatro evangelios, en castellano, en la «Biblia
Clerus» de la Congregación para el Clero (clerus.org). Es un libro partido en
páginas de unos 40 kB por un programa (Ictus 3): `mz.htm` es el sumario de
los cuatro evangelios —ochocientas perícopas, cada una con su enlace— y el
texto va en las páginas a las que el sumario apunta.

Se baja el sumario y las páginas que él nombra, y ninguna más, tal como
vienen, sin decodificarlas: dicen ISO-8859-1 y de eso se encarga la fase 2.
Van a `cache/catena/`, que no entra en el repositorio.

De pocas en pocas y con una pausa, que es un sitio ajeno.

    python Catena/src/1_bajar.py            # baja lo que falte
    python Catena/src/1_bajar.py --forzar   # lo trae todo de nuevo
"""

import os
import re
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(
    os.path.abspath(__file__))))
CACHE = os.path.join(RAIZ, 'cache', 'catena')
SITIO = 'https://www.clerus.org/bibliaclerusonline/es/'
SUMARIO = 'mz.htm'
AGENTE = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) (uso personal y de estudio)'
A_LA_VEZ = 4
PAUSA = 0.2
REINTENTOS = 3


def trae(nombre, forzar=False):
    """Baja una página si falta. Devuelve sus bytes."""
    ruta = os.path.join(CACHE, nombre)
    if not forzar and os.path.exists(ruta) and os.path.getsize(ruta):
        return open(ruta, 'rb').read()
    for intento in range(REINTENTOS):
        try:
            pet = urllib.request.Request(SITIO + nombre,
                                         headers={'User-Agent': AGENTE})
            with urllib.request.urlopen(pet, timeout=40) as r:
                datos = r.read()
            if b'</HTML>' not in datos[-200:].upper():
                raise IOError('llegó cortada')
            with open(ruta, 'wb') as fh:
                fh.write(datos)
            time.sleep(PAUSA)
            return datos
        except Exception as e:
            if intento + 1 == REINTENTOS:
                raise SystemExit('%s: %s' % (nombre, e))
            time.sleep(2 * (intento + 1))


def paginas(sumario):
    """Las páginas que el sumario nombra, en su orden y una vez."""
    vistas = []
    for f in re.findall(rb'<a href=([a-z0-9]+\.htm)#\w+>\d+</a>', sumario):
        f = f.decode()
        if f not in vistas:
            vistas.append(f)
    return vistas


def main():
    forzar = '--forzar' in sys.argv[1:]
    os.makedirs(CACHE, exist_ok=True)
    fs = paginas(trae(SUMARIO, forzar))
    with ThreadPoolExecutor(A_LA_VEZ) as ex:
        tam = sum(len(d) for d in ex.map(lambda f: trae(f, forzar), fs))
    print('%d páginas, %.1f MB, en %s' % (len(fs), tam / 1e6,
                                          os.path.relpath(CACHE, RAIZ)))


if __name__ == '__main__':
    main()
