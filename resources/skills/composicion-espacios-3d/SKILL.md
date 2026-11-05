---
name: composicion-espacios-3d
description: >-
  Directivas maestras de cinematografía, escala y composición de espacios 3D en Remotion y Three.js.
  Establece la regla de tercios cinematográfica, proporción heroica de mascotas/narradores, iluminación
  de tres puntos sin destellos, proximidad focal de cámara (anti-miniaturización) y transiciones
  continuas sin parpadeos a negro. Invocar para videos explicativos, mundos 3D y puestas en escena cinemáticas.
---

# Composición Cinematográfica de Espacios 3D (Remotion & Three.js)

Esta skill establece las **Leyes Visuales de Cinematografía, Escala y Puesta en Escena** para Remotion y Three.js en FOCAL Studio. Su objetivo es erradicar los defectos comunes de composición: elementos miniaturizados en la distancia, personajes recortados o diminutos, iluminación parpadeante y transiciones con destellos a negro.

---

## 🎯 Las 5 Leyes Cinematográficas de Composición 3D

```
┌────────────────────────────────────────────────────────────────────────┐
│             LEYES CINEMATOGRÁFICAS DE COMPOSICIÓN Y ESPACIO 3D         │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
    ┌───────────────────┬───────────┴───────────┬───────────────────┐
    ▼                   ▼                       ▼                   ▼
[1. ANTI-MINIATURA]  [2. PERSONAJE HEROICO]  [3. TRANSICIÓN CONTINUA] [4. LUZ CINEMÁTICA]
Cámara a 3.5-5.5 m.  Ocupa 35-45% de altura   Cero fades a negro       Iluminación 3 puntos,
Presencia heroica,   apoyado en el piso,     entre escenas. Corte     cero destellos o
nada de objetos      cero recortes de patas  directo o barrido        partículas con
lejanos en el vacío. o cola en el encuadre.  de cámara continuo.      boxShadow titilante.
```

---

### 1. Ley de la Proximidad Focal (Anti-Miniaturización)
* **El Problema:** Colocar la cámara a 15–20 metros del centro hace que los objetos 3D parezcan maquetas de juguete o puntos flotando en la nada.
* **La Regla:**
  * **Planos Medios Heroicos:** La cámara debe ubicarse entre **$3.5\text{ m}$ y $5.5\text{ m}$** de la mira focal (`target`).
  * **Planos Macro / Detalle:** Distancia entre **$1.8\text{ m}$ y $2.8\text{ m}$** para componentes técnicos, chips o tarjetas.
  * **Campo de Visión (FOV):** FOV estrecho/cinemático entre **$35^\circ$ y $42^\circ$** (equivalente a lente $50\text{mm}$ a $85\text{mm}$ en cine) para comprimir la perspectiva y evitar deformaciones angulares de ojo de pez.
  * **Ocupación del Espacio:** El protagonista 3D debe ocupar entre el **$45\%$ y el $60\%$** de la altura visual de su cuadrante.

---

### 2. Ley de la Escala y Apoyo del Personaje (Mascota / Presentador)
* **El Problema:** El personaje (gato Bity u otro) aparece diminuto ($20\%-25\%$ de la pantalla), flotando en el aire o con las patas/cola cortadas por coordenadas negativas de `bottom`.
* **La Regla en 16:9 Horizontal (1920×1080):**
  * **Dimensiones:** Ancho $680\text{ px}$ a $760\text{ px}$, Alto $740\text{ px}$ a $820\text{ px}$ (ocupando entre el $38\%$ y el $45\%$ de la altura del viewport).
  * **Posicionamiento:** Anclado en el tercio derecho (`right: 50px`, `bottom: 0px`).
  * **Alineación:** `object-fit: contain; object-position: bottom center;`. **PROHIBIDO usar `bottom` negativo que mutile los pies, cola o pecho del personaje.**
  * **Sombra de Contacto:** `filter: drop-shadow(0 20px 30px rgba(0,0,0,0.85))` para integrarlo firmemente al piso del estudio.
* **La Regla en 9:16 Vertical (1080×1920):**
  * **Dimensiones:** Ancho $780\text{ px}$ a $860\text{ px}$, Alto $840\text{ px}$ a $920\text{ px}$.
  * **Posicionamiento:** Centrado en el tercio inferior (`left: 50%; transform: translateX(-50%); bottom: 0px;`).

---

### 3. Ley de la Transición Continua (Cero Destellos ni Fades a Negro Intermedios)
* **El Problema:** Poner un `fade` con opacidad $0 \rightarrow 1 \rightarrow 0$ en cada escena individual genera un parpadeo estroboscópico a negro cada 3 segundos cuando las escenas se suceden en Remotion.
* **La Regla:**
  * **Corte Directo Limpio (Cine/Documental):** Entre escenas consecutivas se mantiene `opacity: 1` constante. El cambio de contenido ocurre en un solo cuadro o mediante movimiento de cámara cinemático.
  * **Fade Solo en Extremos:**
    * Solo la Escena 1 tiene `fade-in` desde negro en sus primeros $0.3\text{ s}$ ($9\text{ frames}$).
    * Solo la Escena Final tiene `fade-out` hacia negro en sus últimos $0.5\text{ s}$ ($15\text{ frames}$).
  * **Prohibido:** Destellos de brillo artificial (*flashes*), opacidades intermitentes y partículas con destellos cíclicos en el fondo.

---

### 4. Ley de la Iluminación Cinematográfica de Estudio
* **Fondo:** Iluminación ambiental difusa con degradados suaves (*soft falloff*). Fondos oscuros profundos (`#070A14` a `#0A0E1A`) con sutil cono de luz cenital key light.
* **Eliminación de Ruido:** Eliminar partículas flotantes con `boxShadow` saturado que parezcan fallos de píxeles o luces intermitentes.
* **Contraste de Texto:** Titulares con peso tipográfico `900`, tamaño $78\text{ px}-92\text{ px}$ en horizontal y sombra difusa suave (`0 3px 20px rgba(0,0,0,0.9)`) para garantizar lectura instantánea sin forzar la vista.

---

### 5. Regla de los Tercios Cinemática (Distribución del Cuadro)

```
┌─────────────────────────────────────────────────────────────┐
│ 16:9 HORIZONTAL (1920 x 1080)                               │
│                                                             │
│ ┌───────────────────────────┐   ┌─────────────────────────┐ │
│ │ ZONA DE INFORMACIÓN & 3D  │   │ PERSONAJE / PRESENTADOR │ │
│ │ (60% del ancho izquierdo) │   │ (40% tercio derecho)    │ │
│ │ Titular: 82px negrita     │   │ Altura: 760-820px       │ │
│ │ Callout / Datos: 44px     │   │ Apoyado en base (Y:0)   │ │
│ │ Mundo 3D: Cámara a 4.5m   │   │ Sombra de contacto      │ │
│ └───────────────────────────┘   └─────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
```

---

## 🛠️ Procedimiento de Auditoría Visual e Iteración

Antes de entregar cualquier video:
1. **Generar borrador de fotogramas clave:** Extraer muestras al $25\%$, $50\%$ y $75\%$ de cada escena.
2. **Comprobar proporciones:**
   * ¿El personaje mide al menos 720px de alto en horizontal? $\rightarrow$ Si no, subir escala.
   * ¿Está la base del personaje cortada por el borde inferior? $\rightarrow$ Ajustar `bottom: 0px`.
   * ¿Se ven objetos 3D demasiado pequeños o perdidos? $\rightarrow$ Reducir distancia de cámara (`pos: [x, y, 4.5]`).
   * ¿Hay saltos a negro entre escenas contiguas? $\rightarrow$ Reemplazar por corte directo limpio.
