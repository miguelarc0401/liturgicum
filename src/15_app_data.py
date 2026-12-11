"""Fase 11 - Los datos de la app: el leccionario empaquetado para el telefono.

La app no vuelve a resolver nada. Todo lo que ensena sale ya hecho de las fases
anteriores, y este modulo se limita a pasarlo de la forma en que se imprime un
libro a la forma en que la lee un programa:

    data/readings_latin*.json     ->  app/datos/lecturas_<fuente>.json
    data/calendario.json          ->  app/datos/indice.json
    data/calendario_completo.json ->  app/datos/calendario.json

Desde la fase 13 entran tambien los leccionarios **V** (propio y comun de los
santos), **VI** (misas por diversas necesidades y votivas) y **VIII** (misas
rituales y de difuntos), con su indice propio; y el calendario ya no es solo el
del tiempo, sino el completo, con el santoral y la precedencia resuelta. El
**IX** (misas con ninos) se deja fuera a proposito: no es un formulario del
ano, y meterlo doblaria las opciones de cada dia sin que nadie lo pida.

Lo importante es de donde sale el texto compuesto. **No se reescribe aqui**:
se importa `8_render.py` y se usan sus propias funciones -la formula latina de
cada libro, la cita con su sigla, la antifona del salmo, la acentuacion
liturgica de la fase 9-, de modo que lo que ensena la app y lo que imprime el
DOCX salen de la misma maquinaria y no pueden divergir.

El texto va acentuado. Quitar el acento es facil (es un agudo que se le puede
retirar a la vocal) y lo hace la propia app cuando se apaga la acentuacion;
ponerlo no lo es. Asi que se empaqueta una sola version, la acentuada.

Los iconos no se tocan aqui. Los hace src/19_iconos.py a partir de la imagen
de la tapa, y se dejaron de dibujar en este guion porque se pisaban: cada
publicacion rehacia la cruz de trazo y borraba la tapa buena. Lo que si entra
aqui es su firma, para que al cambiarlos el telefono se entere.

Uso:  python src/15_app_data.py [--fuente clementina|nova|ambas]
"""

import argparse
import csv
import importlib.util
import json
import os
import re
import unicodedata
from collections import OrderedDict, defaultdict

import erratas
import firma

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
APP = os.path.join(ROOT, "app")
DATOS = os.path.join(APP, "datos")
# el codigo de la app, que tambien entra en la firma de version.js, esta en
# src/firma.py (CODIGO_APP)

COLOR_SECCION = [
    (r"adviento|cuaresma", "morado"),
    (r"navidad|pascua|solemnidades", "blanco"),
    (r"ordinario", "verde"),
]

# El color del tiempo no es el de todos sus dias, y cuatro del temporal se
# salen: Pentecostes es rojo dentro del tiempo pascual, el Viernes santo
# tambien, el domingo de Ramos es rojo dentro de la Cuaresma y la Misa
# crismal es blanca dentro de ella. Son estos cuatro y no mas: se miraron
# uno a uno los dias del temporal cuyo nombre delata otro color. (El rosa de
# Gaudete y Laetare no esta: es optativo, el libro deja el morado, y la app
# no tiene ese color.)
COLOR_DIA = [
    (r"\bpentecostes\b", "rojo"),
    (r"\bdomingo de ramos\b", "rojo"),
    (r"\bviernes santo\b", "rojo"),
    (r"\bmisa crismal\b", "blanco"),
]

# Los leccionarios que entran en la app. El IX (misas con ninos) queda fuera.
LECCIONARIOS = ("I", "II", "III", "IV", "V", "VI", "VII", "VIII")

MESES = ["ENERO", "FEBRERO", "MARZO", "ABRIL", "MAYO", "JUNIO", "JULIO",
         "AGOSTO", "SEPTIEMBRE", "OCTUBRE", "NOVIEMBRE", "DICIEMBRE"]


def modulo(nombre):
    """Importa un script cuyo nombre empieza por un numero."""
    spec = importlib.util.spec_from_file_location(
        "m" + re.sub(r"\W", "", nombre), os.path.join(ROOT, "src",
                                                      nombre + ".py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def norm(s):
    s = unicodedata.normalize("NFD", (s or "").lower())
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def color_de(seccion):
    n = norm(seccion)
    for patron, color in COLOR_SECCION:
        if re.search(patron, n):
            return color
    return "neutro"


def color_del_dia(titulo):
    """El color propio de un dia del temporal, cuando no es el de su tiempo."""
    n = norm(titulo)
    for patron, color in COLOR_DIA:
        if re.search(patron, n):
            return color
    return None


# --------------------------------------------------------------------------
# las lecturas
# --------------------------------------------------------------------------
def tramos_de(r8, e, salmo=False):
    """[[['1', 'Verbum quod...'], ...], ...] — un tramo por corte de la cita."""
    fuera = []
    for tr in e["tramos"]:
        linea = []
        for v in tr:
            t = v["texto"]
            if salmo:
                t = r8.sin_titulo_salmo(t, v["cap"], v["vers"])
                if not t:
                    continue
            linea.append([str(v["vers"]), r8.ac(t)])
        if linea:
            fuera.append(linea)
    return fuera


def lectura_de(r8, e, formulas, siglas, corpus, libros_es=None):
    """Una lectura tal como la ensena la app, ya compuesta."""
    cita = r8.cita_latina(e, siglas)
    if e.get("aprox_cf"):
        cita = "cf. " + cita
    tipo = e["tipo"]
    if tipo == "salmo responsorial":
        clase = "salmo"
    elif tipo in ("aleluya", "secuencia"):
        clase = tipo
    else:
        clase = "lectura"
    out = {"t": r8.titulo_lectura(e), "c": cita, "k": clase,
           "g": tramos_de(r8, e, salmo=(clase == "salmo"))}
    if clase in ("lectura", "salmo"):
        out["f"] = formulas.get(e["libro_vulgata"], "Lectio")
    if clase == "salmo":
        ant = r8.antifona_latina(e, corpus)
        if ant:
            out["r"] = ant
        elif e.get("antifona_ref"):
            out["rr"] = e["antifona_ref"]
    # Texto extra solo para el buscador: la cita como la escribe el leccionario
    # ("Sal 121") y el nombre castellano del libro, para que quien busca
    # "Isaias 2" o "Salmo 121" lo encuentre sin saber la sigla latina.
    extra = [e.get("canonica", "")]
    if libros_es:
        extra.append(libros_es.get(e["libro_vulgata"], ""))
    extra = " ".join(x for x in extra if x and x != cita)
    if extra:
        out["q"] = extra
    return out


# --------------------------------------------------------------------------
# las aclamaciones que no son Escritura
# --------------------------------------------------------------------------
# El leccionario latino se compone de la Vulgata **por la cita**, y hay
# aclamaciones antes del Evangelio que no tienen cita porque no son de la
# Biblia: las de las ferias de Adviento («Ecce veniet Dominus»), las
# antifonas «O» del 17 al 24 de diciembre, el «Dies sanctificatus» de
# Navidad, el «Veni, Sancte Spiritus» de Pentecostes, el «Te Deum» de los
# apostoles y de los martires, la Asuncion, los Dolores... La fase 3 las deja
# en el indice con «sin cita biblica», y hasta el 2026-12-02 se caian de la
# app: del salmo se pasaba al Evangelio. Son 102 ranuras de los leccionarios
# I a VIII, entre ellas la misa del dia de Navidad, Pentecostes y la
# Semana Santa, y las 102 tienen su latin en la tabla.
#
# El texto latino es el del *Ordo lectionum Missae* de 1981, que las trae
# enteras, en `data/aleluyas_latin_fijo.csv` con su numero. La llave es el
# versiculo castellano de la web, que es lo unico que la pagina da. (Las que
# si son Escritura y la web dejo sin cita -«La Palabra se hizo carne», «Mis
# ovejas escuchan mi voz»- no van aqui: llevan su cita en
# `citation_overrides.csv` y salen de la Vulgata como las demas.)
#
# Tienen que ir en los dos latines y en el castellano, en la misma ranura: la
# app empareja el castellano con el latin por su sitio en el bloque, y una
# ranura de mas en un lado descuadra todas las de detras.
ALELUYAS_FIJOS = "aleluyas_latin_fijo.csv"
# lo que la web pone en el mismo parrafo del versiculo y no es versiculo
NO_ES_VERSICULO = re.compile(r"^(vers[ií]culos? alternativ|aclamaciones y vers"
                             r"|monitor\b|sacerdote\b)", re.I)


def aleluyas_sin_cita(avisos):
    """{clave del bloque: [(orden, fila del indice, [latin del Ordo])]}."""
    tabla = {}
    ruta = os.path.join(DATA, ALELUYAS_FIJOS)
    if os.path.exists(ruta):
        with open(ruta, encoding="utf-8", newline="") as fh:
            for row in csv.DictReader(fh):
                tabla[norm(row["es_sitio"])] = row["latin"].strip()
    readings = json.load(open(os.path.join(DATA, "readings.json"),
                              encoding="utf-8"))
    versiculo = {}
    for c in readings:
        for x in c["readings"]:
            if x["type"] == "aleluya":
                versiculo[(c["lectionary"], c["source_file"], c.get("cel_n", 0),
                           x["slot"])] = (x.get("texto_es") or [], x["raw_cita"])
    out = defaultdict(list)
    sin_latin = []
    for e in json.load(open(os.path.join(DATA, "index_master.json"),
                            encoding="utf-8")):
        if (e["leccionario"] not in LECCIONARIOS or e["tipo"] != "aleluya"
                or e["ok"] == "si" or e.get("motivo") != "sin cita biblica"):
            continue
        texto, cruda = versiculo.get((e["leccionario"], e["archivo"],
                                      e["cel_n"], e["orden"]), ([], ""))
        lineas = [ln.strip() for ln in texto
                  if ln.strip() and not NO_ES_VERSICULO.match(ln.strip())]
        if not lineas and not re.match(r"aleluya", cruda, re.I):
            lineas = [cruda]       # la web puso el versiculo en el rotulo
        entero = tabla.get(norm(" ".join(lineas)))
        if entero:
            latin = [entero]
        else:
            # El miercoles santo la web da dos versiculos, el del lunes y el
            # del martes, que es lo que dice el Ordo («ut supra, nn.
            # 257-258»): cada renglon es un versiculo y va con el suyo.
            latin = [tabla[norm(ln)] for ln in lineas if norm(ln) in tabla]
        if not latin or (not entero and len(latin) < len(lineas)):
            sin_latin.append("%s %s [%s]" % (e["archivo"], e["orden"],
                                             " / ".join(lineas)[:60]))
        clave = "%s|%s|%d" % (e["leccionario"], e["archivo"], e["cel_n"])
        out[clave].append((e["orden"], e, latin))
    if sin_latin:
        avisos.append("%d aclamaciones sin cita y sin latin en %s (la app "
                      "las enseña vacias): %s" % (len(sin_latin),
                                                  ALELUYAS_FIJOS,
                                                  "; ".join(sin_latin[:4])))
    return out


def vocabulario(corpus):
    """Las formas que trae un corpus, en minuscula: lo que el atestigua."""
    voc = set()
    for libro in corpus.values():
        for cap in libro.values():
            for t in cap.values():
                voc.update(w.lower() for w in re.findall(r"[^\W\d_]+", t))
    return voc


def a_la_clementina(texto, voc):
    """El latin del Ordo con la grafia de la Clementina, palabra por palabra.

    El Ordo escribe `eius`, `iustitiae`, `caelum`, y la Clementina `ejus`,
    `justitiæ`, `cælum`. Una aclamacion con la grafia del Ordo en medio de
    una pagina de la Clementina se nota. Pero ni la ligadura ni la jota son
    una regla: `Israel` no es diptongo (la Clementina escribe `Israël`) y
    `oboediens` es alli `obediens`. Asi que se cambia **solo** lo que el
    corpus de la Clementina trae escrito de esa otra manera, y lo demas se
    queda como lo escribe el Ordo.
    """
    def jota(w):
        w = re.sub(r"^([Ii])(?=[aeiouæœ])",
                   lambda x: "J" if x.group(1) == "I" else "j", w)
        return re.sub(r"(?<=[aeiouæœ])i(?=[aeiouæœ])", "j", w)

    def una(m):
        w = m.group(0)
        lig = (w.replace("ae", "æ").replace("Ae", "Æ")
               .replace("oe", "œ").replace("Oe", "Œ"))
        dier = w.replace("ae", "aë").replace("oe", "oë")
        for otra in (jota(lig), lig, jota(dier), dier, jota(w)):
            if otra != w and otra.lower() in voc:
                return otra
        return w
    return re.sub(r"[^\W\d_]+", una, texto)


def aclamacion_fija(r8, e, latin, voc=None):
    """La aclamacion sin cita, con la misma forma que las demas."""
    versos = [a_la_clementina(t, voc) if voc else t for t in latin]
    return {"t": r8.titulo_lectura(e), "c": "", "k": "aleluya",
            "g": [[["", r8.ac(t)]] for t in versos]}


def construye_anexos(r8, fuente, siglas, corpus, avisos):
    """Los apendices, con la misma forma que un formulario cualquiera.

    Asi la app no necesita saber que existen: el indice, el lector y el
    buscador los tratan como a un dia mas. Cada anexo es un "dia" con un solo
    formulario, y cada entrada de la lista, una "lectura".
    """
    meta, resueltas, fijo = r8.load_anexos(fuente)
    if not meta:
        return {}, None
    bloques, dias = OrderedDict(), []
    for a in meta["anexos"]:
        if a.get("ausente"):
            continue
        clave = "ANEXO|%s|0" % a["id"]
        lect, tiempo = [], None
        for e in a["entradas"]:
            if e.get("sin_cita"):
                row = fijo.get((a["id"], str(e["n"])))
                if not row:
                    continue
                lect.append({"t": str(e["n"]), "c": "", "k": "aleluya",
                             "g": [[["", r8.texto_fijo(row["latin"])]]]})
                continue
            r = resueltas.get((a["id"], e["orden"]))
            if not r or not r["tramos"]:
                continue
            cita = r8.cita_latina(r, siglas)
            if r.get("aprox_cf"):
                cita = "cf. " + cita
            if r["tipo"] == "salmo responsorial":
                rot = ""
                if e.get("tiempo") and e["tiempo"] != tiempo:
                    tiempo = rot = e["tiempo"]
                item = {"t": rot, "c": cita, "k": "salmo",
                        "g": tramos_de(r8, r, salmo=True)}
                ant = r8.antifona_latina(r, corpus)
                if ant:
                    item["r"] = ant
                elif r.get("antifona_ref"):
                    item["rr"] = r["antifona_ref"]
            else:
                item = {"t": str(e["n"]), "c": cita, "k": "aleluya",
                        "g": tramos_de(r8, r)}
            lect.append(item)
        for resp in a.get("respuestas", []):
            lect.append({"t": resp["tiempo"], "c": "", "k": "aleluya",
                         "g": [[["", resp["es"]]]], "es": True})
        if not lect:
            continue
        bloques[clave] = lect
        dias.append({"s": "anexo_" + a["id"], "t": a["titulo"],
                     "i": a["ambito"],
                     "b": [{"e": a["ambito"], "k": clave}]})
    ausentes = [a["ambito"] for a in meta["anexos"] if a.get("ausente")]
    if ausentes:
        avisos.append("apendices sin pagina descargada: %d (%s)"
                      % (len(ausentes), "; ".join(ausentes)))
    if not dias:
        return {}, None
    return bloques, {"t": "APÉNDICES", "c": "neutro",
                     "g": [{"t": "", "d": dias}]}


def construye_lecturas(fuente, avisos):
    r8 = modulo("8_render")
    cfg = r8.FUENTES[fuente]
    r8.activa_acentos(True)
    r8.TITULI = r8.load_tituli_salmos() if fuente == "nova" else {}
    formulas, siglas = r8.load_formulas(cfg["formulas"])
    corpus = json.load(open(os.path.join(DATA, cfg["corpus"]),
                            encoding="utf-8"))
    entradas = json.load(open(os.path.join(DATA, cfg["lecturas"]),
                              encoding="utf-8"))
    libros_es = {b["vulgata"]: b["es"][0] for b in
                 json.load(open(os.path.join(DATA, "books.json"),
                                encoding="utf-8"))}
    entradas = [e for e in entradas if e["leccionario"] in LECCIONARIOS]
    por_bloque = OrderedDict()
    for e in sorted(entradas, key=lambda x: x["orden"]):
        clave = "%s|%s|%d" % (e["leccionario"], e["archivo"], e.get("cel_n", 0))
        por_bloque.setdefault(clave, []).append(
            (e["orden"], lectura_de(r8, e, formulas, siglas, corpus,
                                    libros_es)))
    # las aclamaciones que no son Escritura, cada una en su ranura
    voc = vocabulario(corpus) if fuente == "clementina" else None
    fijas = 0
    for clave, piezas in aleluyas_sin_cita(avisos if fuente == "clementina"
                                           else []).items():
        for orden, e, latin in piezas:
            por_bloque.setdefault(clave, []).append(
                (orden, aclamacion_fija(r8, e, latin, voc)))
            fijas += 1
    for clave in por_bloque:
        por_bloque[clave] = [lec for _, lec in
                             sorted(por_bloque[clave], key=lambda t: t[0])]
    faltan = sorted({e["libro_vulgata"] for e in entradas
                     if e["libro_vulgata"] not in formulas})
    if faltan:
        avisos.append("%s: sin formula latina: %s" % (fuente, ", ".join(faltan)))
    anexos, seccion = construye_anexos(r8, fuente, siglas, corpus, avisos)
    por_bloque.update(anexos)
    cierre = r8.ac("Verbum Domini.")
    return ({"fuente": fuente, "titulo": cfg["titulo"],
             "cabecera": re.sub(r"\*|\n$", "", cfg["cabecera"]).strip(),
             "cierre": cierre, "bloques": por_bloque},
            len(entradas) + fijas, seccion)


# --------------------------------------------------------------------------
# el indice del ano
# --------------------------------------------------------------------------
def construye_indice():
    cal = json.load(open(os.path.join(DATA, "calendario.json"),
                         encoding="utf-8"))
    secciones = []
    n_dias = 0
    for sec in cal["secciones"]:
        grupos = []
        for g in sec["grupos"]:
            dias = []
            for d in g["dias"]:
                # `c` solo cuando el dia se sale del color de su tiempo: sin
                # el, la app toma el de la seccion
                color = color_del_dia(d["titulo"])
                dia = {"s": d["slug"], "t": d["titulo"],
                       "i": d.get("titulo_indice") or d["titulo"],
                       "b": [{"e": b["etiqueta"],
                              "k": "%s|%s|%d" % tuple(b["clave"])}
                             for b in d["bloques"]]}
                if color:
                    dia["c"] = color
                dias.append(dia)
                n_dias += 1
            if dias:
                grupos.append({"t": g.get("titulo") or "", "d": dias})
        if grupos:
            secciones.append({"t": sec["titulo"], "c": color_de(sec["titulo"]),
                              "g": grupos})
    return {"secciones": secciones}, n_dias


# --------------------------------------------------------------------------
# el indice de los leccionarios V, VI y VIII
# --------------------------------------------------------------------------
def dia_santoral(d):
    """Un dia del propio de los santos, tal como lo emite 18_santoral.py.

    `ld` y `lp` son lo que la app necesita para no ofrecer de mas: de donde
    son las lecturas de esta celebracion y que ranura declara propia la
    fuente. Sin ellos, la seccion Misa ofrecia en toda memoria «las del
    santo» al lado de «las de la feria» como si fueran dos caminos iguales,
    y en 149 de las 162 memorias lo que la pagina del santo imprime son las
    sugerencias del Comun, que no es lo que ese dia se lee.
    """
    o = {"s": d["slug"], "t": d["titulo"],
         "i": d.get("titulo_indice") or d["titulo"],
         "g": d.get("rotulo_grado") or "",
         "c": d.get("color") or "blanco",
         "b": [{"e": b["etiqueta"], "k": "%s|%s|%d" % tuple(b["clave"])}
               for b in d["bloques"]]}
    if d.get("lecturas_de") and d["lecturas_de"] != "sin":
        o["ld"] = d["lecturas_de"]
    if d.get("propias"):
        o["lp"] = ["l1" if r == "lectura_1" else "l2" if r == "lectura_2"
                   else "ev" if r == "evangelio" else "*"
                   for r in d["propias"]]
    return o


def seccion_santoral(santoral):
    """PROPIO DE LOS SANTOS, por meses, en el orden del calendario."""
    porder, moviles = OrderedDict(), []
    for d in santoral:
        if d.get("mes"):
            porder.setdefault(d["mes"], []).append(d)
        else:
            moviles.append(d)
    grupos = []
    for mes in sorted(porder):
        dias = sorted(porder[mes], key=lambda d: (d["dia"], d["titulo"]))
        grupos.append({"t": MESES[mes - 1],
                       "d": [dia_santoral(d) for d in dias]})
    if moviles:
        grupos.append({"t": "CELEBRACIONES MÓVILES",
                       "d": [dia_santoral(d) for d in moviles]})
    return {"t": "PROPIO DE LOS SANTOS", "c": "rojo", "g": grupos}


def bloques_de_pagina(readings, leccionario, archivo):
    """Los formularios de una pagina: uno por celebracion, con su rotulo.

    Nueve memorias del leccionario V no traen lecturas: todo su formulario es
    una linea que remite al Comun («Del Comun de pastores»). Si se dejaran con
    su bloque vacio, el indice las ofreceria y la app abriria una pagina en
    blanco; se les ponen los Comunes a los que remiten, que es lo que hay que
    leer ese dia.
    """
    bl = [r for r in readings
          if r["lectionary"] == leccionario and r["source_file"] == archivo]
    bl.sort(key=lambda r: r.get("cel_n", 0))
    fuera = []
    for r in bl:
        if r.get("readings"):
            clave = "%s|%s|%d" % (leccionario, archivo, r.get("cel_n", 0))
            fuera.append({"e": r["celebration"] if len(bl) > 1 else "",
                          "k": clave})
            continue
        for c in (r.get("comunes") or []):
            fuera.append({"e": re.sub(r"^O bien d", "D", c["texto"]),
                          "k": "%s|%s|0" % (leccionario, c["archivo"])})
    return fuera, (bl[0]["celebration"] if bl else None)


def seccion_de_toc(toc, readings, leccionario, titulo, color):
    """Una seccion del indice construida con el arbol del propio sitio."""
    nodos = toc.get(leccionario, {}).get("nodos", [])
    grupos, actual, cabeceras = [], None, {}
    for n in nodos:
        nivel = n.get("nivel", 0)
        if nivel >= 1 and not n.get("archivo"):
            cabeceras[nivel] = n["texto"]
            for k in list(cabeceras):
                if k > nivel:
                    del cabeceras[k]
            actual = None
            continue
        if not n.get("archivo"):
            continue
        b, nombre = bloques_de_pagina(readings, leccionario, n["archivo"])
        if not b:
            continue
        if actual is None:
            actual = {"t": " · ".join(cabeceras[k] for k in sorted(cabeceras)),
                      "d": []}
            grupos.append(actual)
        slug = "l%s_%s" % (leccionario.lower(),
                           re.sub(r"\.html?$", "", n["archivo"]).lower())
        texto = re.sub(r"^\d+[.:]\s*", "", n["texto"]).strip()
        actual["d"].append({"s": slug, "t": nombre or texto, "i": texto,
                            "b": b})
    return {"t": titulo, "c": color, "g": [g for g in grupos if g["d"]]}


def secciones_extra(santoral, avisos):
    """Santoral, comunes, votivas y rituales: lo que la app no tenia."""
    toc = json.load(open(os.path.join(DATA, "toc.json"), encoding="utf-8"))
    readings = json.load(open(os.path.join(DATA, "readings.json"),
                              encoding="utf-8"))
    secs = [seccion_santoral(santoral)]

    # El leccionario V entero. Se parte en dos: los Comunes van a su propia
    # seccion (se usan a diario desde cualquier memoria) y del resto se quita
    # lo que el calendario ya coloca en su fecha, que ahi se alcanza por el
    # dia y repetirlo solo alarga el indice.
    colocados = {b["clave"][1] for d in santoral for b in d["bloques"]}
    sec_v = seccion_de_toc(toc, readings, "V", "", "rojo")
    grupos_com = [g for g in sec_v["g"] if norm(g["t"]) == "comunes"]
    otros = []
    for g in sec_v["g"]:
        if norm(g["t"]) == "comunes":
            continue
        g["d"] = [d for d in g["d"]
                  if not any(b["k"].split("|")[1] in colocados
                             for b in d["b"])]
        if g["d"]:
            otros.append(g)
    if otros:
        secs.append({"t": "OTROS FORMULARIOS DEL PROPIO DE LOS SANTOS",
                     "c": "rojo", "g": otros})
    if grupos_com:
        secs.append({"t": "COMÚN DE LOS SANTOS", "c": "rojo",
                     "g": [{"t": "", "d": grupos_com[0]["d"]}]})
    else:
        avisos.append("no encuentro el grupo COMUNES en el indice del "
                      "leccionario V")

    secs.append(seccion_de_toc(
        toc, readings, "VI",
        "MISAS POR DIVERSAS NECESIDADES Y VOTIVAS · leccionario VI", "neutro"))
    secs.append(seccion_de_toc(
        toc, readings, "VIII",
        "MISAS RITUALES Y DE DIFUNTOS · leccionario VIII", "neutro"))
    secs = [s for s in secs if s["g"]]
    return secs


# --------------------------------------------------------------------------
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--fuente", default="ambas",
                    choices=["clementina", "nova", "ambas"])
    args = ap.parse_args()
    os.makedirs(DATOS, exist_ok=True)
    avisos, inf = [], []

    def escribe(ruta, obj):
        erratas.aplica(os.path.basename(ruta), obj)
        with open(ruta, "w", encoding="utf-8") as fh:
            json.dump(obj, fh, ensure_ascii=False, separators=(",", ":"))
        kb = os.path.getsize(ruta) // 1024
        inf.append("%-34s %6d KB" % (os.path.basename(ruta), kb))
        return kb

    fuentes = ["clementina", "nova"] if args.fuente == "ambas" \
        else [args.fuente]
    total = 0
    seccion_anexos = None
    for fuente in fuentes:
        datos, n, seccion = construye_lecturas(fuente, avisos)
        seccion_anexos = seccion_anexos or seccion
        total += escribe(os.path.join(DATOS, "lecturas_%s.json" % fuente),
                         datos)
        inf.append("   %s: %d formularios, %d lecturas"
                   % (fuente, len(datos["bloques"]), n))

    ruta_cal = os.path.join(DATA, "calendario_completo.json")
    if not os.path.exists(ruta_cal):
        raise SystemExit("falta data/calendario_completo.json: ejecuta "
                         "python src/14_calendario_civil.py y luego "
                         "python src/18_santoral.py")
    cal = json.load(open(ruta_cal, encoding="utf-8"))
    santoral = cal.pop("santoral", [])

    indice, n_dias = construye_indice()
    extra = secciones_extra(santoral, avisos)
    for s in extra:
        indice["secciones"].append(s)
        n = sum(len(g["d"]) for g in s["g"])
        n_dias += n
        inf.append("   %-58s %4d dias" % (s["t"], n))
    if seccion_anexos:
        indice["secciones"].append(seccion_anexos)
        n_dias += len(seccion_anexos["g"][0]["d"])
        inf.append("   %d apéndices" % len(seccion_anexos["g"][0]["d"]))
    total += escribe(os.path.join(DATOS, "indice.json"), indice)
    inf.append("   %d dias en el indice" % n_dias)

    total += escribe(os.path.join(DATOS, "calendario.json"), cal)
    inf.append("   %d fechas, anos %d-%d"
               % (len(cal["fechas"]), cal["rango"][0], cal["rango"][1]))

    # las claves que el indice declara y las lecturas no traen (o al reves)
    claves_indice = {b["k"] for s in indice["secciones"] for g in s["g"]
                     for d in g["d"] for b in d["b"]}
    for fuente in fuentes:
        ruta = os.path.join(DATOS, "lecturas_%s.json" % fuente)
        bl = set(json.load(open(ruta, encoding="utf-8"))["bloques"])
        huerfanas = sorted(claves_indice - bl)
        if huerfanas:
            avisos.append("%s: %d formularios del indice sin lecturas: %s"
                          % (fuente, len(huerfanas), ", ".join(huerfanas[:5])))
    slugs = {d["s"] for s in indice["secciones"] for g in s["g"]
             for d in g["d"]}
    del_cal = {o[0] for e in cal["fechas"].values() for o in e["c"]}
    for p in cal["parches"].values():
        for e in p["fechas"].values():
            if e:
                del_cal |= {o[0] for o in e["c"]}
    sueltos = sorted(del_cal - slugs)
    if sueltos:
        avisos.append("el calendario apunta a %d dias que el indice no tiene: "
                      "%s" % (len(sueltos), ", ".join(sueltos[:5])))

    # El leccionario de 1977 no es un corpus: sale de los dos ficheros
    # latinos que acaban de reescribirse, eligiendo para cada pericopa el que
    # el Misal de 1977 sigue (src/21_lect1977_app.py). Por eso se rehace aqui
    # dentro y no en una orden aparte: si se dejara para despues, la firma de
    # abajo no lo cubriria; y si se olvidara, el telefono seguiria sirviendo
    # un 1977 armado con un corpus viejo sin que nada lo dijera.
    if os.path.exists(os.path.join(DATA, "lect1977_pericopas.json")):
        ruta21 = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                              "21_lect1977_app.py")
        spec = importlib.util.spec_from_file_location("fase21", ruta21)
        fase21 = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(fase21)
        print()
        fase21.main([])
        print()
    else:
        avisos.append("sin data/lect1977_pericopas.json: no se rehace "
                      "lecturas_lect1977.json, y el que haya en app/datos/ "
                      "puede ser de un corpus anterior (lo cosecha "
                      "src/20_lect1977.py de los cuatro tomos)")

    # Lo que el service worker no nombra, el telefono no lo tiene sin
    # conexion: la app abre igual, pero la vista que pida ese fichero se
    # queda en blanco justo cuando no hay cobertura. Y es un fallo callado,
    # porque con red todo va bien. Asi que cada vez que una fase nueva
    # escribe un fichero en app/datos/ hay que anadirlo a una de las dos
    # listas de app/sw.js, y esto avisa si se olvida.
    ruta_sw = os.path.join(APP, "sw.js")
    if os.path.exists(ruta_sw):
        texto_sw = open(ruta_sw, encoding="utf-8").read()
        sin_cachear = sorted(f for f in os.listdir(DATOS)
                             if f != "version.js"
                             and "'datos/%s'" % f not in texto_sw)
        if sin_cachear:
            avisos.append("sw.js no cachea %d fichero(s) de datos, y sin "
                          "conexion no estaran: %s"
                          % (len(sin_cachear), ", ".join(sin_cachear)))

    # La firma cubre los datos y tambien el codigo de la app: si solo cambia
    # app.js (una vista nueva, un arreglo), el telefono tiene que enterarse
    # igual, y lo que le obliga a tirar la cache es que cambie esta firma.
    # El rotulo de la version nombra las versiones latinas que la app sirve,
    # no solo las que escribe esta fase: el leccionario de 1977 lo escribe la
    # fase 21, y nombrando aqui nada mas que `fuentes` el rotulo mentiria.
    # Vive en src/firma.py porque tambien firma GitHub cuando aplica una
    # errata que manda el telefono (src/erratas_telefono.py).
    version = firma.escribe(fuentes)

    print("\n".join(inf))
    print("%-34s %6d KB  (lo que ocupa la app sin conexion)" % ("TOTAL", total))
    print("version de datos: %s" % version)
    if avisos:
        print("\nAVISOS:")
        for a in avisos:
            print("  " + a)
    else:
        print("\n0 avisos: el indice, las lecturas y el calendario cuadran.")


if __name__ == "__main__":
    main()
