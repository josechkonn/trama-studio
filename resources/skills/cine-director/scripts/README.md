# Scripts de la skill Cine

Herramientas de comprobación que se corren **después** de un render Cine (no participan del montaje).

## `comprobar-subtitulos.mjs` — visibilidad real de los subtítulos

Mide **píxeles del video ya codificado**, no el ASS. Toma la silueta de la tinta legible esperada del ASS de lectura, la
vuelve a pintar con el mismo libass y las mismas fuentes del render, y la compara contra el fotograma en el mismo
instante:

- **cobertura de la tinta**: qué proporción de los píxeles donde debía haber glifo se distingue del fondo que los rodea.
  Se mide en celdas de 16 px y se agrupa en zonas, así una fila chica tapada por la mancha de una palabra grande se
  denuncia igual. Un glifo que recién está entrando se espera proporcionalmente más tenue (su cobertura en la silueta
  manda el umbral), para no acusar a las palabras que aparecen.
- **contraste local**: cuánto difiere la tinta ya entrando del todo de su fondo inmediato (media de los píxeles sin
  tinta en una ventana de 8 px, calculada por píxel con una imagen integral). Las palabras a medio entrar no juzgan el
  contraste: son tenues por diseño.

Así detecta lo que se ve en pantalla y el ASS no cuenta: una línea tapada por una caja opaca, una palabra grande que
entra encima de otra línea, un texto lavado contra el fondo o tinta que nunca llegó al video.

**No es OCR.** No reconoce letras ni compara el texto transcrito con lo que dice el video: solo comprueba que la tinta
prometida por la lectura existe y contrasta donde debía estar. Un texto mal escrito y legible pasa; un texto correcto
tapado falla.

### Contrato con el render Cine

- **Video**: el `video.mp4` renderizado (por ejemplo el de `render-r<revisión>-<marca>/`).
- **ASS de lectura**: `subtitulos-lectura.ass` **hermano del video**. Contiene solo los glifos legibles que el render
  quiso mostrar en primer plano, con sus tiempos y posiciones reales, sin gráficos decorativos. El montaje Cine lo
  produce junto al `subtitulos.ass` completo; este comprobador nunca mide la decoración.
- **Fuentes**: `resources/motor/montaje-material/fuentes` (las que usa el montaje; el render las copia a `fuentes/` en
  su carpeta de trabajo). Se resuelven solas en el repo y en la app empaquetada.

### Uso

```sh
node resources/skills/cine-director/scripts/comprobar-subtitulos.mjs <video.mp4> [opciones]
```

| Opción | Por defecto | Qué hace |
|---|---|---|
| `--ass <ruta>` | `subtitulos-lectura.ass` junto al video | ASS de lectura (la tinta esperada) |
| `--fonts-dir <ruta>` | `fuentes/` junto al video, luego las fuentes del motor | Fuentes con las que se pinta la silueta |
| `--ffmpeg <ruta>` | `TRAMA_FFMPEG_BIN`, el binario de la app, el PATH | FFmpeg **con libass**; los que no traen el filtro `ass` se descartan |
| `--muestras <n>` | `12` | Instantes medidos, repartidos por todo el video (1–64) |
| `--umbral-tinta <n>` | `12` | Diferencia de luma (0–255) que cuenta un píxel de tinta como visible |
| `--min-cobertura <f>` | `0.60` | Cobertura mínima de la tinta esperada en una zona |
| `--min-contraste <n>` | `40` | Contraste medio mínimo tinta/fondo |
| `--ayuda`, `--help`, `-h` | — | Ayuda y códigos de salida |

`--ayuda` es la referencia de uso; este README explica qué mide y qué no.

### Salida

Un único objeto JSON por stdout (nada más se escribe ahí; los errores van por stderr):

```json
{
  "herramienta": "comprobar-subtitulos",
  "veredicto": "revisar",
  "video": ".../render-r9-.../video.mp4",
  "ass": ".../render-r9-.../subtitulos-lectura.ass",
  "fuentes": ".../resources/motor/montaje-material/fuentes",
  "ffmpeg": ".../TRAMA Studio/bin/ffmpeg",
  "ancho": 1920, "alto": 1080, "fps": 25,
  "eventos": 30, "eventosDibujo": 0,
  "umbrales": { "tinta": 12, "cobertura": 0.6, "contraste": 40, "muestras": 12 },
  "muestras": [
    {
      "t": 3.42, "desde": 3.2, "hasta": 3.9,
      "textos": ["Quería crear sin", "editarlo"],
      "estado": "tinta_insuficiente",
      "bandas": [{ "y0": 414, "y1": 437, "pixeles": 1180, "cobertura": 0.12, "contraste": 5.1 }],
      "regiones": [{ "x0": 412, "y0": 420, "x1": 539, "y1": 437, "pixeles": 210, "cobertura": 0.03, "contraste": 2 }],
      "cobertura": 0.12, "contraste": 5.1
    }
  ],
  "hallazgos": [
    {
      "tipo": "tinta_insuficiente",
      "t": 3.42, "desde": 3.2, "hasta": 3.9,
      "banda": { "y0": 414, "y1": 437 },
      "region": { "x0": 412, "y0": 420, "x1": 539, "y1": 437 },
      "cobertura": 0.03, "contraste": 2,
      "textos": ["Quería crear sin", "editarlo"],
      "motivo": "La tinta esperada de la zona 412–539 × 420–437 no se ve: ..."
    }
  ],
  "resumen": { "muestras": 12, "omitidas": 0, "bandas": 18, "hallazgos": 1, "peorCobertura": 0.03, "peorContraste": 2 },
  "mensaje": "1 problema(s) de visibilidad en 1 de 12 muestras; ..."
}
```

- `tipo`: `tinta_insuficiente` (la tinta esperada no aparece: tapada, ausente o lavada) o `contraste_bajo` (la tinta está
  pero se lee mal).
- `contraste` puede ser `null` en una banda sin ningún glifo ya entrado del todo: en ese caso no se juzga el contraste.
- `t`, `desde`, `hasta`: el instante medido y el tramo de lectura que estaba en pantalla (segundos).
- `banda`: filas de la línea afectada; `region`: caja de la zona con poca tinta (px del video).
- `textos`: lo que la lectura decía en ese instante; sirve para ubicar la línea sin abrir el ASS.

### Códigos de salida

| Código | Significado |
|---|---|
| `0` | La tinta esperada se ve en todas las muestras medidas. |
| `1` | Hay hallazgos: alguna zona sin tinta o con contraste bajo. |
| `2` | No se pudo comprobar: falta el video o la lectura, no hay FFmpeg con libass, argumentos inválidos, el ASS no tiene texto, el video no tiene fotograma en los instantes pedidos. |

Nunca devuelve `0` sin haber medido: si no pudo medir tinta en ningún instante, sale con `2`.

### Muestreo y costo

- Se parte el tiempo en **tramos de actividad** (intervalos donde el conjunto de líneas en pantalla no cambia) y se
  mide el centro de cada tramo, repartido por todo el video. Cuando el reparto deja fuera un cruce (dos líneas a la vez,
  el momento en que el usuario vio taparse el texto) y hay uno cerca, se prefiere el cruce.
- Cada instante se alinea al centro del fotograma real (`fps`) para que silueta y video coincidan.
- Por instante se leen **dos fotogramas crudos en gris** (la silueta esperada y el fotograma del video) y se descartan;
  nunca se guardan los 40 s de fotogramas. Un render de 40 s a 1080p se comprueba en ~2 s con los 12 instantes por
  defecto (medido: 1,9 s sobre un render sintético de 40 s a 1920×1080; un render real con más movimiento tarda algo
  más, siempre acotado por `--muestras`).
- Los píxeles de tinta se submuestrean a ~4 000 por instante; el resto se resume. Nada se escribe en el workspace del
  proyecto: no hay archivos temporales ni salidas intermedias.

### Falsos positivos y límites

- Los umbrales son **heurísticos de luma**, no de percepción. Un fondo muy claro detrás de tinta blanca puede dar un
  aviso de contraste bajo que en una pantalla se lee aceptable, y un fondo oscuro detrás de tinta oscura puede pasar
  como aceptable si el número supera el umbral.
- La cobertura mira píxeles, no letras: si otra tinta **clara** tapa justo la línea esperada, esos píxeles pueden contar
  como «tinta visible» aunque digan otra palabra. El caso contrario (una mancha o un trazo oscuro encima) se detecta
  bien. Sin OCR no hay forma de distinguir qué glifo es cuál.
- Con `--muestras 12` no se miden todos los fotogramas: un problema que dure menos que un tramo y caiga entre los
  instantes elegidos puede pasar. Subí `--muestras` para una revisión fina de un tramo concreto.
- La silueta se pinta con el **mismo** FFmpeg/libass y las mismas fuentes que el render. Si el video se renderizó con
  otra versión de libass, otras fuentes o `PlayRes` distinto, la silueta puede desplazarse y marcar tinta inexistente:
  usá `--fonts-dir` con las fuentes exactas del render.
- No mide legibilidad tipográfica (tamaño, tiempo de lectura, contraste de color en sentido estricto), ni si el texto
  dice lo que la voz dice. Eso no es contraste de píxeles.
- El ASS de lectura debe contener solo glifos legibles: si le agregás gráficos decorativos, sus píxeles entran en la
  medida y pueden generar avisos que no corresponden a texto.
- Un problema que dure solo mientras una palabra entra (menos de ~150 ms) no se juzga: el comprobador mide el tramo
  donde las palabras ya están puestas, que es donde el usuario ve el texto.

### Cuándo correrlo

Después de cada render Cine, sobre el `video.mp4` recién generado y su `subtitulos-lectura.ass`:

```sh
node resources/skills/cine-director/scripts/comprobar-subtitulos.mjs "$RENDER/video.mp4"
echo $?   # 0 visible · 1 revisar · 2 no se pudo comprobar
```

En la app empaquetada el script y las fuentes quedan en `Contents/Resources/app.asar.unpacked/resources/...` (el empaquetado
desempaqueta `resources/skills/**` y `resources/motor/**`), así que la resolución automática también funciona ahí.
