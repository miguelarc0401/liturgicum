# Publicar.ps1 - de la carpeta del escritorio al telefono, en una orden.
# (Con doble clic: publicar.bat, que lo corre sin pedirle nada a la politica
# de ejecucion de Windows.)
#
#   0. trae de GitHub lo corregido desde el telefono (erratas.yml), y rehace
#      el devocionario con lo de aqui y lo de alli  (Enchiridion/src/5_app.py)
#   1. rehace el calendario con el santoral y la precedencia (18_santoral.py)
#   2. rehace el indice de la app con ese calendario          (15_app_data.py)
#   3. vuelve a atribuir la misa al calendario (Missale/src/4_piezas.py y
#      5_resolver.py) y la empaqueta                    (Missale/src/6_app.py)
#   4. rehace la liturgia de las horas para la app  (Breviarium/src/4_app.py)
#      y el Oficio Parvo de la Virgen, del epub     (Enchiridion/src/parvo.py)
#      y la Novena de Aguinaldos, de su texto      (Enchiridion/src/novena.py)
#      y la Catena Aurea, de sus paginas bajadas  (Catena/src/2_extraer.py)
#      y el Kyriale, de las suyas                 (Kyriale/src/2_extraer.py)
#   5. rehace los datos de la app y los firma                (15_app_data.py)
#   6. los sube a GitHub, que republica GitHub Pages
#   7. el telefono se entera solo: la app pregunta si hay version nueva al
#      abrirse y al volver a primer plano, y se recarga cuando la hay
#
# El orden importa. La misa lee el indice de la app (paso 2) para saber que
# formulario va con cada celebracion, y las horas leen de la misa la colecta
# de los santos que no tienen oficio (paso 4 despues del 3); si el santoral
# cambia y la misa no se vuelve a atribuir, un santo movido de fecha se
# queda con la misa del que ocupaba su dia. Y 15_app_data.py firma TODO lo
# que hay en app/datos/, y esa firma es la que obliga al service worker del
# telefono a tirar su cache: si algo se rehiciera despues, la firma se
# quedaria vieja y el telefono seguiria rezando con los textos de antes.
#
# Uso:   .\publicar.ps1
#        .\publicar.ps1 -Mensaje "corrijo el grado de santa Cecilia"
#        .\publicar.ps1 -SoloConstruir      (rehace los datos y no sube nada)

param(
    [string]$Mensaje = "",
    [switch]$SoloConstruir
)

$ErrorActionPreference = "Stop"
Set-Location -Path $PSScriptRoot

function Paso($texto) { Write-Host "`n== $texto" -ForegroundColor Cyan }

# Las erratas que se corrigen desde el telefono las aplica y las sube GitHub
# (.github/workflows/erratas.yml), asi que GitHub puede ir por delante de
# esta carpeta. Hay que traerlo antes de rehacer nada: si no, la fe de
# erratas de aqui no tendria lo del telefono, los datos rehechos lo
# borrarian, y el push de abajo chocaria. Lo que app/datos/ tenga aqui sin
# subir se tira antes, porque lo rehacen los pasos de abajo con todas las
# erratas puestas.
#
# El devocionario tambien se corrige desde el telefono (el formato de una
# oracion), y GitHub cambia entonces Enchiridion/datos/seleccion.json y
# app/datos/devocionario.json, que el editor de aqui tambien cambia sin
# subir. Si este ordenador tiene la fuente para rehacerlo, lo de aqui en
# seleccion.json se aparta, el pull trae lo de GitHub, se juntan entrada por
# entrada y la fase 5 rehace el devocionario con todo (Enchiridion/src/
# seleccion.py). Sin la fuente, el devocionario se queda como esta.
if (Test-Path ".git") {
    Paso "Lo corregido desde el telefono"
    $rehaceDevo = (python Enchiridion/src/seleccion.py hay-fuente) -eq "si"
    if ($rehaceDevo) {
        python Enchiridion/src/seleccion.py aparta
        if ($LASTEXITCODE -ne 0) { throw "seleccion.py aparta fallo" }
    }
    $derivados = @(git ls-files app/datos | Where-Object { $rehaceDevo -or $_ -ne "app/datos/devocionario.json" })
    if ($derivados.Count -gt 0) { git checkout -- $derivados }
    git pull --no-rebase --no-edit
    if ($LASTEXITCODE -ne 0) {
        throw "git pull fallo: hay algo aqui sin subir que choca con lo que ya esta en GitHub. Mira 'git status'. (Lo cambiado aqui en seleccion.json esta a salvo en .git/seleccion_apartada.json, y se junta solo la proxima vez.)"
    }
    if ($rehaceDevo) {
        python Enchiridion/src/seleccion.py junta
        if ($LASTEXITCODE -ne 0) { throw "seleccion.py junta fallo" }
        Paso "Devocionario, con lo corregido aqui y en el telefono"
        python Enchiridion/src/5_app.py
        if ($LASTEXITCODE -ne 0) { throw "Enchiridion/src/5_app.py fallo" }
    }
}

Paso "Calendario, santoral y precedencia"
python src/18_santoral.py
if ($LASTEXITCODE -ne 0) { throw "18_santoral.py fallo" }

Paso "Indice de la app con el calendario nuevo"
python src/15_app_data.py
if ($LASTEXITCODE -ne 0) { throw "15_app_data.py fallo" }

Paso "Misa castellana"
python Missale/src/4_piezas.py
if ($LASTEXITCODE -ne 0) { throw "Missale/src/4_piezas.py fallo" }
python Missale/src/5_resolver.py
if ($LASTEXITCODE -ne 0) { throw "Missale/src/5_resolver.py fallo" }
python Missale/src/6_app.py
if ($LASTEXITCODE -ne 0) { throw "Missale/src/6_app.py fallo" }

Paso "Liturgia de las horas"
python Breviarium/src/4_app.py
if ($LASTEXITCODE -ne 0) { throw "Breviarium/src/4_app.py fallo" }

# El Oficio Parvo sale del epub que hay en Enchiridion/: como lo de arriba,
# se rehace aqui, que el paso 0 tira lo que app/datos/ tenga sin subir
# (asi se perdio el 2026-11-06 un parvo.json rehecho a mano).
Paso "Oficio Parvo de la Virgen"
python Enchiridion/src/parvo.py
if ($LASTEXITCODE -ne 0) { throw "parvo.py fallo" }

# La Novena de Aguinaldos, por lo mismo: novena.json sale de
# Enchiridion/datos/novena_aguinaldos.txt y se rehace en cada publicacion.
Paso "Novena de Aguinaldos"
python Enchiridion/src/novena.py
if ($LASTEXITCODE -ne 0) { throw "novena.py fallo" }

# La Catena Aurea sale de las paginas de clerus.org que baja
# Catena/src/1_bajar.py a cache/catena/, que no va al repositorio. Si este
# ordenador no las tiene, se queda como esta en app/datos/: publicar no ha de
# depender de que un sitio ajeno conteste.
if (Test-Path "cache/catena/mz.htm") {
    Paso "Catena Aurea"
    python Catena/src/2_extraer.py
    if ($LASTEXITCODE -ne 0) { throw "Catena/src/2_extraer.py fallo" }
}

# El Kyriale, lo mismo: sale de las paginas y las partituras de Verbum Gloriae
# y del paquete de GregoBase que baja Kyriale/src/1_bajar.py a cache/kyriale/,
# y sin ellos se queda como esta.
if ((Test-Path "cache/kyriale/_repertorio.html") -and (Test-Path "cache/kyriale/_gregobase_ky.zip")) {
    Paso "Kyriale"
    python Kyriale/src/2_extraer.py
    if ($LASTEXITCODE -ne 0) { throw "Kyriale/src/2_extraer.py fallo" }
}

Paso "Datos de la app"
python src/15_app_data.py
if ($LASTEXITCODE -ne 0) { throw "15_app_data.py fallo" }

if ($SoloConstruir) {
    Write-Host "`nHecho. No se ha subido nada (-SoloConstruir)." -ForegroundColor Green
    exit 0
}

Paso "Subiendo a GitHub"
if (-not (Test-Path ".git")) {
    throw "Esta carpeta todavia no es un repositorio git. Mira README.md, seccion 'La primera vez'."
}

git add -A
$hayCambios = git status --porcelain
if (-not $hayCambios) {
    Write-Host "`nNo hay nada que subir: los datos no han cambiado." -ForegroundColor Yellow
    exit 0
}

# Antes de commitear, mirar si entra algo gordo. `git add -A` lo coge todo, y
# una carpeta de fuentes nueva -los cien misalitos del Missale fueron 364 MB-
# se cuela sin que nadie lo note y se queda en la historia para siempre, que
# es de donde ya no se saca sin reescribirla. Esto no decide: avisa, con los
# ficheros por delante, y espera un "s".
$umbralMB = 5
$gordos = @()
foreach ($ruta in (git diff --cached --name-only --diff-filter=AM)) {
    if (Test-Path -LiteralPath $ruta -PathType Leaf) {
        $mb = (Get-Item -LiteralPath $ruta).Length / 1MB
        if ($mb -ge $umbralMB) { $gordos += [pscustomobject]@{ MB = $mb; Ruta = $ruta } }
    }
}
if ($gordos.Count -gt 0) {
    $totalMB = ($gordos | Measure-Object -Property MB -Sum).Sum
    Write-Host ""
    Write-Host ("Van a entrar {0} fichero(s) de mas de {1} MB, {2:N0} MB en total:" -f `
        $gordos.Count, $umbralMB, $totalMB) -ForegroundColor Yellow
    foreach ($g in ($gordos | Sort-Object -Property MB -Descending | Select-Object -First 12)) {
        Write-Host ("   {0,8:N1} MB  {1}" -f $g.MB, $g.Ruta)
    }
    if ($gordos.Count -gt 12) {
        Write-Host ("   ... y {0} mas" -f ($gordos.Count - 12))
    }
    Write-Host ""
    Write-Host "Si son fuentes -PDF, volcados, cosas que se vuelven a generar con una" -ForegroundColor Yellow
    Write-Host "orden-, no van al repositorio: ponlas en .gitignore y vuelve a intentarlo." -ForegroundColor Yellow
    $r = Read-Host "Subirlos de todos modos? (escribe si)"
    if ($r -notin @("si", "SI", "Si", "s", "S", "yes", "y")) {
        git reset --quiet
        Write-Host "`nNo se ha subido nada. Lo que habia preparado se ha des-preparado." -ForegroundColor Yellow
        exit 1
    }
}

if (-not $Mensaje) {
    $Mensaje = "Actualizo el leccionario ({0})" -f (Get-Date -Format "yyyy-MM-dd HH:mm")
}
git commit -m $Mensaje
if ($LASTEXITCODE -ne 0) { throw "git commit fallo" }

git push
if ($LASTEXITCODE -ne 0) { throw "git push fallo" }

Write-Host "`nSubido. GitHub Pages tarda un par de minutos en republicar." -ForegroundColor Green
Write-Host "Puedes seguirlo en la pestana Actions del repositorio."
