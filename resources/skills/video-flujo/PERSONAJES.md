# El personaje del usuario, en motion graphics

Si el usuario trae un personaje (su mascota, su logo con cara, una foto suya, un dibujo, uno que describe), no se
pone de adorno: **actúa**. Reacciona a lo que dice la voz cada 2–3 s, llega con rebote, se aplasta y se estira,
mira, cambia de pose, habla con la boca de la voz y viaja entre escenas (morph). El motor ya le da vida propia
(respira, se balancea, sombra en el piso que se encoge al saltar); tú le das la actuación.

## 1. Qué hay y cómo se prepara

| Trae | Qué se hace |
|---|---|
| **Una imagen** (PNG, foto, dibujo) | Fondo fuera si lo tiene: `python3 -B resources/skills/video-explicativo/plantilla/scripts/sticker.py <entrada> recursos/personaje/base.png` (recorte con borde de sticker) o, si no quiere borde, el recorte limpio. Es `src` |
| **Varias poses** | Cada una recortada igual (mismo tamaño de lienzo y misma base, para que no salte al cambiar): `poses: {"normal": …, "señala": …, "festeja": …}` |
| **Una descripción** o una sola imagen y hacen falta poses | Se generan con el generador de imágenes de la sesión (Codex `image_gen` o Nano Banana de TRAMA), siempre con la imagen base como referencia para que sea el mismo personaje, misma silueta, fondo liso para recortar. Pide solo las poses que pide el guion |
| **Un SVG o un dibujo por capas** | Mejor que nada: se puede **riggear** (ver 3). Si es un SVG simple, puedes partirlo tú en cabeza, cuerpo, brazos |
| **Su cara (foto del usuario)** | Recorte de la foto como sticker; con boca abierta y cerrada si se quiere que hable. Nada de deformarlo para burlarse |

Guarda todo en `recursos/personaje/`. Mira cada pose antes de usarla.

## 2. Cómo actúa (en la partitura)

```json
{ "id": "pj", "tipo": "personaje", "x": 0.7, "y": 0.66, "ancho": 0.32,
  "poses": { "normal": "recursos/personaje/normal.png", "señala": "recursos/personaje/senala.png" },
  "boca": { "cerrada": "recursos/personaje/normal.png", "abierta": "recursos/personaje/normal-abierta.png" },
  "habla": true,
  "entra": { "en": "Mira esto", "como": "rebote", "mas": -0.2 },
  "acciones": [
    { "en": "cien mil", "hace": "salta" },
    { "en": "aquí", "hace": "pose", "pose": "señala" },
    { "en": "pero", "hace": "mira", "direccion": "izquierda" },
    { "en": "la diferencia", "hace": "mueve", "x": 0.25, "y": 0.7 }
  ] }
```

- **Entradas que le quedan**: `rebote` (cae y se aplasta), `escala` (resorte), `desliza` desde un lado, `punto`.
- **Una acción cada 2–3 s**, en la palabra que la provoca: `salta` (sorpresa, logro), `pose` (señala lo que se
  nombra, festeja, duda), `mira` (hacia lo que entra), `sacude` (no, error), `pulso` (énfasis), `mueve` (va hacia lo
  que importa o se aparta para dejarle sitio).
- **Hablar**: con `boca` (dos imágenes, misma silueta) y `habla: true` (o acciones `habla` con `dura` en los tramos
  en que habla él), la boca sigue la amplitud real de la voz cuadro a cuadro. Sin boca, se mece con la voz.
- **Que no tape**: nada importante detrás de él; en vertical, en el tercio de abajo (y ≈ 0,62–0,7) sin pasar de
  los 480 px de abajo; en horizontal, en el tercio derecho o izquierdo.
- **De escena en escena**: el mismo `id` en dos escenas seguidas con transición `morph` (`de` y `a`) y el personaje
  viaja al nuevo sitio en vez de desaparecer. Es el mejor elemento conductor que hay.

## 3. Rig por partes (cuando hay capas)

Con partes separadas (PNG o SVG con fondo transparente, mismo lienzo de referencia), cada parte se mueve sola:

```json
"partes": [
  { "id": "cuerpo", "src": "recursos/personaje/cuerpo.png", "x": 0.5, "y": 0.62, "ancho": 0.7, "capa": 0 },
  { "id": "cabeza", "src": "recursos/personaje/cabeza.png", "x": 0.5, "y": 0.28, "ancho": 0.62, "pivote": [0.5, 0.9], "capa": 1, "vaiven": 3 },
  { "id": "brazo", "src": "recursos/personaje/brazo.png", "x": 0.78, "y": 0.55, "ancho": 0.3, "pivote": [0.1, 0.1], "capa": 2, "vaiven": 6 }
]
```

`x`, `y`, `ancho` relativos a la caja del personaje (`ancho`/`alto` del elemento); `pivote` es el punto de giro
dentro de la parte (0–1); `vaiven` los grados que oscila sola. Acción `{"hace": "mueve-parte", "parte": "brazo",
"grados": 35}` (saluda, señala). Si la imagen viene entera y hace falta rig, genera las partes por separado con el
generador de imágenes (misma referencia) o dibuja el personaje en SVG por capas.

## 4. Si lo que pide no cabe

Un personaje que corre, que se transforma en otra cosa, que se dibuja con una línea: hazlo `componente` propio
(SVG animado por `t`, ver [PARTITURA.md](PARTITURA.md#componentes-propios)), usando sus colores y su silueta. Lo
abierto es la regla: la pregunta no es si el estilo lo permite, sino cómo se mueve.
