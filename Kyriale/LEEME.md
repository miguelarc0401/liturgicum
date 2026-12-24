# Kyriale — los cantos gregorianos con su partitura

Los cantos de la misa y los que se cantan alrededor de ella, con la notación
cuadrada, el latín y el castellano. Salen en la app como un libro más, junto
a la misa, las horas, el devocionario y la Catena Aurea.

La fuente la dio el usuario el 2026-12-24: el repertorio de Verbum Gloriae,
<https://www.verbumgloriae.es/cantos/repertorio/>. A sus 137 cantos se suman
los cinco del apartado «Ordinarios» del mismo sitio, que son el Kyriale
propiamente dicho: *Asperges me*, *Vidi aquam*, la Misa VIII *De Angelis*, la
Misa XI *Orbis factor* y el Credo III.

Lo que al Kyriale le faltaba lo pidió el usuario el mismo día: las otras
dieciséis misas, la de difuntos y los otros cinco credos. Son de
[GregoBase](https://gregobase.net/usage/ky), en las transcripciones de la
edición de Solesmes de 1961.

En total, **164 cantos y 340 partituras**: 19 misas, 6 credos, las dos
antífonas de la aspersión y 137 cantos más.

## Cómo se hace

```bash
python Kyriale/src/1_bajar.py      # páginas y partituras, a cache/kyriale/
python Kyriale/src/2_extraer.py    # app/datos/kyriale.json, y el informe
```

La fase 1 tarda unos diez minutos la primera vez, que el sitio va despacio y
se le pide de poco en poco; con la caché llena no pide nada. De GregoBase se
trae el paquete del Kyriale, 240 kB en una sola petición. Necesita el
módulo `cryptography`: las partituras están alojadas en MEGA, que las da
cifradas con la llave puesta en el propio enlace. La fase 2 tarda un segundo
y escribe `datos/kyriale_qa.txt`.

`publicar.ps1` corre la fase 2 en cada publicación, con las erratas corregidas
desde la app puestas; si el ordenador no tiene la caché, el Kyriale se deja
como está en el repositorio.

## La partitura no es una foto

El sitio la da de dos maneras, en imagen y en **GABC**, que es la notación
cuadrada escrita en letras: `Sal(a_g_)ve(e.)`. Se toma el GABC. Pesa la
centésima parte, se lee sin acercarla y la app la dibuja al ancho que haya,
con la letra que se tenga puesta y del color del papel.

La dibuja [exsurge](https://github.com/bbloomf/exsurge), de Fr. Matthew
Spencer y Benjamin Bloomfield, con licencia MIT. Va entera en `app/exsurge/`
con su licencia al lado, copiada de la revisión `40a2f01`, y no pide nada a
la red.

## Lo que se decide aquí

* **Los saltos de renglón** que el sitio puso para su página se quitan: los
  hace la app. Los que separan partes —la antífona de su salmo— se quedan.
* **Cada imagen, con su partitura.** El GABC viene en un fichero con todas
  seguidas; se parte donde la página pone texto entre medias (`CORTES`), y
  así los versos quedan entre las dos partituras que les tocan.
* **El texto cantado se coteja con el escrito**, canto por canto. Es lo que
  avisa si una partitura se ha emparejado con otro texto.
* **Las etiquetas mal cerradas** del GABC se cierran sílaba a sílaba, y cada
  una queda dicha en el informe: hoy son 13.
* **Lo que va sobre la capitular** se escribe siempre igual («Ant. II D»), y
  cuatro títulos se corrigen por cómo escribe la fuente los demás
  (`TITULOS`).
* **«Maria Mater gratiæ»**: su botón del GABC lleva al MP3. La partitura se
  toma de [GregoBase](https://gregobase.net/chant/3030), que es
  la que la propia página cita, y cuyas transcripciones son de dominio
  público (CC0).
* **El orden** es el del alfabeto, menos las misas y los credos, que van por
  su número, y las antífonas de la O, del 17 al 23 de diciembre.

## Las misas de GregoBase (`src/ordinario.py`)

* **Qué lleva cada una** está leído en el
  [*Liber Usualis* de 1961](https://archive.org/details/TheLiberUsualis1961)
  y en el
  [*Graduale Romanum* de 1961](https://archive.org/details/graduale-romanum-1961):
  sus cantos, para qué días es y con qué despedida se despide la que no la
  trae (la III, la X y la XVI a la XVIII). Los días van con los grados de
  entonces, y la app lo dice en la lista.
* **Los textos** son los de la misa VIII y el Credo III, que el Ordinario dice
  siempre lo mismo. Los de la misa de difuntos que cambian —el *Agnus Dei* y
  el *Requiéscant in pace*— van escritos en el módulo, y **su castellano es
  nuestro**, no de Verbum Gloriae.
* **La escritura** se pasa a la de los demás cantos: la capitular y las
  versalitas de la primera palabra, sus acentos, la *æ*, el asterisco. Las
  notas no se tocan.
* **El cotejo**: las 88 partituras tienen, después de pasarlas, las mismas
  notas que antes; la letra es la del texto palabra por palabra, y los once
  cantos que están en las dos fuentes (misas VIII y XI y Credo III) son
  iguales nota a nota. Las páginas 40, 51 y 61 del *Liber*, miradas al lado.

## Lo que no hay

* **Los cantos *ad libitum*** del final del *Kyriale*, los sueltos que no son
  de ninguna misa. Están en el mismo paquete de GregoBase.
* **Las grabaciones.** Los cantos de Verbum Gloriae llevan un enlace a la
  suya; en la app no van, que ocuparían más que todo lo demás junto. Las
  misas de GregoBase no la tienen.
* **La voz de la app** no lee este libro: es para cantarlo.

## De quién es

Verbum Gloriae publica todo lo suyo con licencia **copyleft**, que él mismo
equipara a la Creative Commons CompartirIgual 4.0:
<https://www.verbumgloriae.es/licencia-copyleft/>. No pide que se le cite; la
app lo cita igual, al pie de cada página del Kyriale. Lo que obliga es a lo
mismo: `app/datos/kyriale.json` se puede copiar y cambiar con esa licencia.

GregoBase da sus transcripciones al dominio público (CC0). También se cita, al
pie de lo suyo.
