# Catena — la Catena Aurea en castellano

El comentario seguido a los cuatro evangelios que santo Tomás de Aquino armó
con textos de los Padres. Sale en la app como un apartado propio, junto a la
misa, las horas y el devocionario.

La fuente la dio el usuario el 2026-12-22: la «Biblia Clerus» de la
Congregación para el Clero, <https://www.clerus.org/bibliaclerusonline/es/mz.htm>.

| | pasajes | comentarios |
|---|---|---|
| San Mateo | 283 | 4911 |
| San Marcos | 106 | 1465 |
| San Lucas | 246 | 3687 |
| San Juan | 187 | 2763 |
| **los cuatro** | **822** | **12 826**, de 66 autores |

## Cómo se hace

```bash
python Catena/src/1_bajar.py      # las 174 páginas, a cache/catena/
python Catena/src/2_extraer.py    # app/datos/catena*.json, y el informe
```

La fase 1 baja el sumario y las páginas que él nombra, y ninguna más; con la
caché llena no pide nada a la red. La fase 2 tarda unos segundos y escribe
`datos/catena_qa.txt`, que es donde está dicho todo lo que sigue, con sus
números.

`publicar.ps1` corre la fase 2 en cada publicación, con las erratas
corregidas desde la app puestas; si el ordenador no tiene la caché, se deja
la Catena como está en el repositorio.

## Lo que se decide aquí

* **Los pasajes se cuentan por la marca del versículo** que la fuente pone en
  el cuerpo, no por el sumario, que se salta unos veinte.
* **Los autores** vienen escritos de muchas maneras («Teófil», «Teofilato»,
  «San Teofilacto»): se reducen a una. Donde la fuente dice sólo «San
  Gregorio» o «San Eusebio» se deja así: cuál de ellos es no lo dice, y no se
  adivina.
* **Las siglas** son las de la Biblia de Jerusalén francesa («Ps», «Ac»,
  «Jc»): se pasan a las de la app.
* **La numeración** es la de hoy, menos en nueve pasajes, que la fuente cita
  por la Vulgata; se pasan a la de hoy (tabla `HOY`), y así el evangelio del
  día se encuentra por su cita.
* **Las erratas de la fuente que estorban** se arreglan nombradas una a una
  en `REPARACIONES`; si una deja de casar, la fase para.

## Lo que la fuente no trae

* El comentario a **Lc 4,38-39** (la suegra de Simón). Es el único hueco: los
  demás versículos de los cuatro evangelios están todos.
* El **texto del evangelio** en Mt 15,21-28 y Jn 14,27-31, donde sí están los
  comentarios. La app lo dice en su sitio.
* 158 párrafos con las comillas desparejadas, que se dejan como vienen.

## De quién es la traducción

Ni el sumario ni las páginas lo dicen, y tampoco llevan aviso de derechos. La
app nombra la fuente al pie de cada pasaje. Conviene tenerlo presente, que el
repositorio y la app publicada son públicos.

## En la app

`app/catena.js` y `app/catena.css`, montados encima de `app.js` sin tocarlo.
`datos/catena.json` es el índice —98 kB— y los textos van en un fichero por
evangelio, que se pide al abrirlo. «El evangelio de hoy» sale de la cita que
el leccionario da para el día; cuando la celebración toma las lecturas de un
común se enseña el de la feria y se dice.

Desde la Misa se abre sin salir de ella: junto al rótulo de cada Evangelio va
una puerta menuda, «Catena Aurea», que sube los comentarios de su pasaje en una
hoja, con una tira de los versículos y un pasaje cada vez. Se cierra tirando de
la cabecera hacia abajo, con la equis, tocando fuera, con Escape o con el
«atrás» del teléfono, y la misa se queda por donde iba. La puerta la pone
`pintaLectura`, envuelta en `catena.js`. A san Juan el leccionario castellano lo
cita «Jn», el de la Nova «Io» y el de la Clementina «Jo»: `catTramos` conoce los
tres.
