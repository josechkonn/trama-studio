# Recetas de efectos

Treinta efectos de motion graphics escritos como recetas para Flujo. Salen de la colección «Claude Code Animation
Prompts: The Full Set» de Ultra Skills (5 de noviembre de 2026, de acceso con registro). **No es una copia de los
prompts:** de ahí se tomó la idea de cada efecto y su coreografía (qué pasa, en qué orden, con qué curva), contada
con nuestras palabras y pasada a la partitura de Flujo. Los colores, textos y nombres de cada video los decide su
`identidad` ([PARTITURA.md](PARTITURA.md#identidad-identidad)), nunca la receta.

## Cómo usarlas

- **Son ideas, no plantillas.** Elige una receta cuando el guion pide justo eso (un recorrido, un dato que se
  dispara, un antes y después), cámbiale el fondo, el ritmo y los materiales, y mézclala con otras. Dos videos
  seguidos no repiten receta ([CALIDAD.md](CALIDAD.md), variedad).
- **Los tiempos son de un plano de 2–3 s a 30 fps.** En Flujo nada va en cuadros fijos: cada golpe se ancla a la
  palabra que lo nombra (`en`, `mas`). Las fracciones (0–1) dicen en qué parte del efecto ocurre cada cosa; los
  segundos, cuánto dura.
- **Flujo es 2D (CSS y SVG, sin WebGL ni librerías nuevas).** Las escenas «3D» se hacen 2,5D: capas con `perspective`
  y `rotateX/Y`, isometría en SVG, sombras y desenfoque de profundidad. Si el video necesita 3D de verdad (luces,
  materiales, una cámara que orbita un objeto), es del estilo Cartoon 3D o de la skill `modelos-3d`, no de Flujo.
- **Lo que no cabe en los elementos de serie** va en un componente propio (`flujo/componentes/<Nombre>.tsx`, todo en
  función de `t`). Cada receta dice qué parte es de serie y qué parte es componente.

## Lo que comparten las treinta (el oficio)

1. **Todo sale de `t`.** Nada de `Math.random` ni del reloj: el azar es una semilla (`kit.ruido`, o un mulberry32 con
   número fijo), así el mismo cuadro sale igual en cada render y se puede revisar.
2. **Un solo movimiento de cámara por plano**, en una curva continua: si encadena dos (inclinarse y luego alejarse),
   la velocidad no se corta entre una y otra. Y nunca acaba quieta: los últimos 0,3–0,5 s derivan 1–2° o empujan 1 %.
3. **Un golpe fuerte por plano, como mucho.** Un destello, un negativo o una sacudida son un presupuesto: uno, dos
   cuadros, y no se repiten hasta pasados ~0,4 s. Lo demás «pesa» con resortes y rebotes, no con flashes.
4. **Cada cosa llega con su anticipación:** retrocede un poco antes de salir (una pista, el tirador de un slider),
   pasa un poco de su sitio al llegar (sobrepaso 3–8 %) y se asienta.
5. **Lo que se acelera, se nota acelerar.** Las llegadas en serie (ladrillos, notificaciones, sellos, ciudades) van
   espaciadas al principio y apretadas al final (curva `ease-in` o una potencia ≈ 0,55 sobre el índice).
6. **Un número siempre dice qué mide** («países», «seguidores», «días»), y se ata al avance de lo que lo provoca (la
   línea, las llegadas), no al reloj.
7. **El cierre está vivo:** un pulso cada ~0,5 s, una onda de brillo que cruza una vez, un elemento pequeño que sigue
   viajando. Nunca un cuadro congelado.
8. **El texto, legible y dentro de lo seguro:** nunca menos de 32 px y fuera de la franja que tapa la app
   ([SKILL.md](SKILL.md#formato)).

---

## Escenas «3D» (en Flujo, 2,5D)

### 1 · Recorrido sobre maqueta
**Se ve:** una ciudad de bloques blancos tipo plastilina, con un río y parques; una cinta de color se dibuja por las
calles desde un pin de origen hasta el destino. **Para:** un trayecto, una entrega, «de A a B».
**Coreografía (3 s):** 0–1 s la cámara baja y cerca del pin de origen, que late con anillos; 1–2,4 s la ruta avanza
(ease-in-out, frena un poco en cada esquina) mientras la cámara se inclina hacia arriba; 2,1–2,6 s se aleja hasta ver
todo el barrio; al llegar cae el pin de destino con su nombre en una placa blanca.
**En Flujo:** la maqueta es un componente (rejilla isométrica de bloques en SVG con sombra de contacto); la ruta es
una `linea` con `entra.como: "dibuja"` y una cabeza brillante; el pin, `forma` + `rebote`; la cámara, `enfoca` →
`aleja`. Paleta casi monocroma y un solo acento para la ruta.

### 2 · Despiece en capas
**Se ve:** un objeto (un reloj, un teléfono, un producto) se arma desde una nube de puntos y luego se separa en capas
verticales, cada una con una línea que sale hacia su nombre numerado («01 Cristal», «02 Esfera»…). **Para:** «cómo
está hecho», las partes de un producto o de un sistema.
**Coreografía (3 s):** 0,5–1 s los puntos vuelan a su sitio y aparece el objeto; 1–1,2 s se sostiene; 1,2–1,9 s las
capas se separan con resorte, escalonadas 0,15 s, la de arriba viaja más; desde 1,4 s cada línea guía se dibuja
(0,25 s) y su etiqueta sube (0,4 s). Las piezas giratorias no se detienen.
**En Flujo:** cada capa es una `imagen` (recortes reales) o `forma` con sombra hacia la de abajo; la separación son
`mueve` escalonados; las guías, `linea` + `dibuja`; los nombres, `texto` con un número en el acento.

### 3 · Ciudad de datos
**Se ve:** una cuadrícula plana de casillas (como un calendario de actividad) se inclina y cada casilla crece en una
torre tan alta como su valor; queda un horizonte nocturno con ventanas que se encienden. **Para:** un año de trabajo,
volumen, «todo esto suma».
**Coreografía (3 s):** 0,1–0,6 s la vista pasa de cenital a inclinada; 0,3–1,1 s una ola cruza en diagonal y levanta
las torres con resorte, retrasadas por distancia, de color frío (bajas) a brillante (altas); desde 0,5 s la cámara
gira despacio y se aleja; desde 1,1 s las ventanas parpadean con un horario fijo por semilla.
**En Flujo:** componente con barras isométricas en SVG (los valores, de datos reales si los hay). Etiqueta en
monoespaciada: qué mide la altura.

### 4 · Arcos desde una ciudad
**Se ve:** un globo oscuro que gira; desde un punto salen arcos que aterrizan ciudad tras ciudad, cada aterrizaje
deja un nodo encendido y suma uno a un contador grande. **Para:** alcance, «envíamos a 24 países», expansión.
**Coreografía (2 s):** lanzamientos entre 0,05 y 0,9 s, pocos y luego muchos (ease-in); cada arco crece en 0,45 s
(ease-out) con una cola de cometa; el contador sube uno en cada aterrizaje y late al llegar al total; desde 1,1 s la
cámara empuja hasta que el globo se sale del cuadro; al final, paquetes de luz recorren los arcos.
**En Flujo:** un componente para el disco del globo (silueta de tierra en SVG, rotación como desplazamiento de la
textura) + `linea` curva por arco; `contador` con `cuenta`; `enfoca` para el empuje.

### 5 · Holograma
**Se ve:** sala negra, un emisor en el suelo, un cono de luz cian; dentro se arma un objeto hecho solo de aristas
brillantes y bandas de escaneo, que gira mientras unos corchetes de mira entran desde fuera del cuadro y fijan dos
partes. **Para:** tecnología, «analizamos», presentar un producto como ficha técnica.
**Coreografía (2 s):** 0–0,7 s un plano de escaneo sube y el objeto existe solo por debajo de él; 0,75–0,9 s un
parpadeo único (baja a 45 % y vuelve) con un desgarro horizontal; 0,7–1 s y 0,95–1,25 s los corchetes vuelan desde
lejos (0,33 s, ease-out, escala 2,2 → 1) y fijan cada parte con su etiqueta; 1,45 s el nombre del objeto; al final
una segunda banda sube lenta.
**En Flujo:** componente SVG (contornos del objeto con `mix-blend-mode: screen`, máscara que sube); los corchetes y
etiquetas, `forma` + `texto` con `desliza`. Fondo `negro` con `particulas`.

### 6 · Tiempo profundo
**Se ve:** un agujero negro con disco naranja; una estrella se acerca en espiral, se estira en un hilo de gas y se
consume en un solo destello que recorre el disco, mientras un contador corre por millones de años y frena.
**Para:** escalas enormes de tiempo, «esto tardó millones de años», un final devorador.
**Coreografía (2 s):** el truco es **remapear el tiempo**: 0–0,93 s el reloj de la simulación va ×3, 0,93–1,2 s cae
a ×0,35 (cámara lenta en el momento clave), luego ×1. El contador gira con ese reloj, se ve borroso cuando corre y
frena visible; un único golpe de brillo (sin cuadro blanco) que se apaga en 0,33 s.
**En Flujo:** componente con un `kit.mezclar` sobre `t` para el reloj remapeado; disco con gradiente radial y anillo
fino; `contador` atado a ese mismo reloj.

### 7 · Mapa topográfico que se levanta
**Se ve:** un mapa de papel con curvas de nivel que ondulan desde un punto; la hoja se levanta en una montaña con las
curvas impresas, la cámara sube por la cresta y a la derecha una cinta métrica corre 25K, 50K, 75K y frena en 100K;
en la cima cae una banderita. **Para:** un hito, crecimiento, «llegamos a 100 mil».
**Coreografía (2 s):** 0–0,5 s plano cenital y las curvas laten como ondas; 0,45–1,25 s la montaña sube con resorte
mientras la cámara se inclina (una sola curva para ángulo, escala y posición); la cinta va lenta, retrocede un poco y
esprinta (con desenfoque vertical solo en la cinta) hasta frenar en el total; 1,45 s la bandera cae y una curva late.
**En Flujo:** curvas de nivel en SVG con `rotateX` para el levantamiento; la cinta es un componente (puntero fijo,
regla que se mueve); `contador` en la ventana de lectura.

### 8 · Silueta neón y reloj de paletas
**Se ve:** ventana de oficina al atardecer morado con la ciudad en tres capas; delante, en negro puro, una figura con
capucha frente a un reloj de paletas bajo una lámpara ámbar. Pasa de 23:59 a 00:00 en cascada y a lo lejos se apaga
una ventana. **Para:** «la medianoche», trabajar de noche, un plazo que vence.
**Coreografía (2 s):** fondo en paralaje (0,35×, 0,7×, 1,4×) derivando sin parar; 0,47 s los ojos parpadean; 0,13–0,6 s
la última paleta cae a 9; 0,8–1,47 s las cuatro paletas giran de derecha a izquierda, escalonadas 2 cuadros (cada
una con anticipación, giro y sobrepaso); 1,47–1,67 s la lámpara baja una vez; 1,73 s se apaga la ventana.
**En Flujo:** capas de fondo como `imagen`/`forma` con distintas velocidades de cámara; las paletas, un componente
con `rotateX` sobre la bisagra; silueta como recorte negro.

### 9 · Portátil que se abre
**Se ve:** un portátil cerrado en un estudio blanco; la tapa se abre con bisagra pesada, la pantalla despierta y su
luz cae sobre el teclado; la página se arma palabra a palabra y la cámara entra en el vidrio hasta que solo queda la
web. **Para:** presentar una web, un lanzamiento, «ya está en línea».
**Coreografía (2 s):** 0–0,73 s la tapa sube (curva lenta-rápida-lenta) con un pequeño sobrepaso; 0,33–0,6 s la
pantalla se enciende (sin destello); 0,4 s logo, 0,53 y 0,67 s las dos palabras del titular, 0,87 s el botón; 0,73–1,5 s
un empuje continuo que endereza la vista hasta que la pantalla llena el cuadro 1:1.
**En Flujo:** `tarjeta` con `marco: "ventana"` (o un componente con la tapa en `rotateX`); la página con `hijos`;
transición `zoom` desde la pantalla para que la siguiente escena sea la web.

### 10 · Tablero isométrico
**Se ve:** una maqueta blanca isométrica: cae un almacén, brotan arbolitos junto a una carretera en S, una furgoneta
la recorre pintándola de color, y caen tres pines numerados con su paso; en la casa final se dibuja un check.
**Para:** un proceso en pasos, «del almacén a tu puerta», un flujo de trabajo.
**Coreografía (2 s):** 0,07–0,2 s el almacén cae y se aplasta al tocar; árboles escalonados 1 cuadro desde 0,13 s;
la furgoneta avanza 0,33–1,4 s (ease-in-out), orientada a la tangente, y cabecea al frenar; pines a 0,27 / 0,87 /
1,4 s cayendo cada vez desde más alto con más aplaste; el check se dibuja 1,47–1,73 s.
**En Flujo:** componente isométrico; la ruta coloreada es una `linea` con `dibuja` cuyo avance coincide con la
furgoneta; pines con `rebote`; etiquetas de paso con `texto` sobre placa.

### 11 · Producto en plato giratorio
**Se ve:** estudio negro, un producto girando sin parar en un plato con borde dorado; tres líneas finas se dibujan
desde el producto hasta sus especificaciones, una a una; al final un filo de luz recorre la silueta y aparece la
marca. **Para:** ficha de producto, «tres razones».
**Coreografía (2 s):** rotación constante (sin curva) todo el plano; especificaciones a 0,2 / 0,53 / 0,87 s, cada línea
con una punta de pluma visible (0,3 s) y la etiqueta sube y se asienta (0,2 s); desde 1,07 s el filo de luz da una
vuelta a velocidad constante y entre 1,2 y 1,6 s entra el nombre.
**En Flujo:** el giro con fotos reales es una secuencia de `imagen` o un video; si no, una foto con un brillo que
barre. Líneas `linea` + `dibuja`, etiquetas ancladas a la pantalla (no al objeto que gira).

### 12 · Pila de dinero
**Se ve:** un palé vacío; caen fajos de billetes, cada vez más rápido, diez en total; cada golpe hunde la pila y la
hace rebotar; el último cae más fuerte, levanta un anillo de polvo y el contador llega al total. **Para:** cifras de
dinero a escala real, «un millón se ve así».
**Coreografía (2 s):** aterrizajes cada vez más juntos (0,07 → 1,53 s); cada caída de 0,27 s en ease-in con
desenfoque vertical y un giro pequeño que se endereza al tocar; la pila baja 6 px y vuelve; el contador sube una
décima en cada golpe (rueda ≤ 0,1 s); el último: anillo de polvo, una sacudida corta y el total late en otro color.
**En Flujo:** fajos como `imagen` (foto real recortada) con `rebote`; `contador` con un `cuenta` por golpe; la
sacudida es la única del plano.

### 13 · Ticket que se imprime
**Se ve:** una impresora térmica pequeña en una mesa oscura; el papel sale a pasos mecánicos, una línea por paso,
hasta un total en negrita; se rasga en el borde dentado, se levanta de la mesa dejando su sombra y se inclina hacia la
cámara con el total nítido y el fondo desenfocado. **Para:** cuentas, «esto es lo que pagas», un resumen.
**Coreografía (2 s):** el papel avanza una línea en 0,1 s y se para 0,07 s, una y otra vez (con el led parpadeando en
cada paso); a 1,27 s un tirón de 2 cuadros; 1,33–1,73 s sube y se inclina 14° hacia la lente mientras el fondo se
desenfoca hasta ~12 px. Los precios **suman** el total.
**En Flujo:** componente (el ticket en SVG, avance escalonado con `Math.floor` sobre `t`); el levantamiento con
`perspective`; `foco` como transición de salida.

### 14 · Iceberg
**Se ve:** un mar helado y una punta de hielo pequeña con su etiqueta; la cámara se hunde, la línea del agua cruza el
cuadro, la luz se vuelve azul fría y aparece la masa enorme de abajo con etiquetas por capas. **Para:** «lo que no se
ve», lo que hay debajo de algo simple.
**Coreografía (2 s):** 0–0,2 s cerca de la punta, respirando; 0,2–1,6 s un único movimiento (escala 3 → 1 y la mira de
la punta al centro de la masa); el agua cruza el cuadro hacia 0,4–0,67 s; etiquetas a 0,8 / 1,07 / 1,33 s alternando
lados; haces de luz que se mecen y partículas que suben. El último cuadro muestra punta, agua y masa a la vez.
**En Flujo:** facetas en SVG con sombreado plano; agua como gradiente con borde de menisco; la cámara con `desde` →
`hasta` en una sola curva.

## Tinta y papel

### 15 · Portada que se compone
**Se ve:** una hoja de periódico crema, inclinada en el aire sobre papeles oscuros desenfocados, se arma como una
rotativa acelerada: filete, cabecera que se estampa, titular palabra a palabra, columnas que se llenan, un rotulador
que subraya la frase clave. **Para:** una noticia, un anuncio «de portada».
**Coreografía (3 s):** 0–0,1 s filete; 0,1–0,27 s la cabecera estampa (escala 1,06 → 1); 0,27–0,67 s titular, cada
palabra sube 14 px en 0,13 s; 0,67–1,07 s dos columnas de texto línea a línea con un cursor; 1,07–1,47 s un trazo de
marcador detrás de la frase (multiplicar, la tinta queda nítida); 1,47–2 s una banda de luz cruza la hoja.
**En Flujo:** fondo `papel` + componente para la hoja con `rotateX/Y` que se endereza; `texto` con `palabra` y
`escribe`; `subraya` para el marcador.

### 16 · Retícula suiza
**Se ve:** papel crema, una retícula negra se dibuja; bloques bermellón se deslizan sobre las líneas y frenan en
seco, las palabras saltan de celda en celda **sin interpolar**, y al final todo encaja en un cartel rígido.
**Para:** un manifiesto, tres palabras fuertes, una marca con carácter.
**Coreografía (2 s):** 0–0,27 s líneas escalonadas; 0,13–1,07 s los bloques viajan con una curva muy dura
(rápido-lentísimo); ancho y alto cambian por separado y 2 cuadros después de la posición; las palabras **cortan** de
sitio en los mismos golpes; 1,07–1,4 s todo a su posición final con un sobrepaso leve; al final solo un cuadradito
rojo sigue viajando por una línea.
**En Flujo:** `forma` (rectángulos) con `mueve`; palabras como `texto` que se reemplazan (salida/entrada de 0 s) en
la palabra de la voz; fondo `plano` claro.

### 17 · Plano de una sola línea
**Se ve:** papel azul de plano con cuadrícula; una línea blanca con punta de pluma entra por la izquierda y, sin
levantarse, dibuja una casa entera (suelo, paredes, tejado, chimenea, puerta, ventanas); al cerrarse engorda un
instante, las ventanas se encienden y aparecen las cotas. **Para:** «lo construimos», un proyecto, un plan.
**Coreografía (2 s):** 0–1,2 s el trazo (inOut cúbica) con la punta exacta sobre el camino; 1,2 s la línea pasa de 6 a
11 px y vuelve (peso, nunca destello); 1,27–1,53 s ventanas en ámbar escalonadas; 1,33 / 1,47 / 1,6 s cotas que se
dibujan con su medida; desde 1,07 s un empuje suave 1 → 1,1.
**En Flujo:** una sola `linea` con todos los `puntos` y `dibuja`; ventanas `forma`; fondo `rejilla` o `plano` azul.

### 18 · Mesa de papeles
**Se ve:** una plancha de corte verde vista desde arriba; caen papeles **en stop motion** (una pose cada 3 cuadros):
una nota con una curva que se desploma, un recorte con un consejo, una tira negra con el título. Luego, fluido, un
rotulador rojo rodea la caída y escribe una frase al lado. **Para:** un dato que cae, una lección, el tono «hecho a
mano».
**Coreografía (2 s):** papeles a 0–0,27 / 0,3–0,57 / 0,7–0,97 s, cada uno en tres pasos de ≥ 30 px con giros
pequeños y la sombra que se aprieta al tocar; 1–1,23 s círculo de rotulador; 1,27–1,5 s la frase; al final el trazo
«hierve» (cambia de semilla cada 0,2 s).
**En Flujo:** `kit` con `Math.floor(t*10)/10` para el tiempo a tirones; papeles como `tarjeta` con `rot`; el
rotulador como `linea` gruesa con un filtro `feTurbulence` para el borde. El contraste stop motion → fluido es el
golpe.

### 19 · Garabato de flipbook
**Se ve:** página azul cielo de libro infantil, todo en rotulador negro que tiembla; una figurita escribe a máquina
bajo un cartel que se rotula solo, arranca hojas, las arruga y las tira; las bolas empiezan a orbitar en una tormenta
de papel; una hoja vuela a cámara con una palabra mal escrita que un boli rojo tacha. **Para:** frustración creativa,
«otra vez no», el humor.
**Coreografía (2 s):** todo en dos (una pose cada 2 cuadros) y el temblor con 3 variantes de trazo que se alternan; el
cartel se rotula 0,13–0,6 s; tiradas a 0,2 / 0,47 / 0,8 s; tormenta 1,07–1,67 s (de 8 a 28 piezas en elipse);
1,2 s la hoja a cámara, 1,33–1,47 s el tachón; 1,53 s brazos arriba y la tormenta sigue.
**En Flujo:** componente SVG con `feTurbulence` + `feDisplacementMap` cuya semilla cambia cada 2 cuadros (el
«boil»); trazos redondeados gruesos.

### 20 · Aguada de tinta
**Se ve:** papel de arroz; una gota toca la hoja y la montaña lejana se expande con bordes húmedos, un sol rojo florece
detrás, luego una cresta más oscura y la más cercana; la niebla es papel sin tocar; abajo agua quieta con una barca;
un título vertical se «seca» al lado de un sello rojo, y la cámara se desliza entre las capas mientras cruzan pájaros.
**Para:** calma, tradición, Asia, lo artesanal.
**Coreografía (2 s):** cada capa se revela con una máscara circular deformada por ruido que crece (lejana 0–0,47 s,
media 0,33–0,8 s, cercana 0,6–1,07 s), con una gotita 2 cuadros antes; sol 0,2–0,6 s; desde 0,93 s el deslizamiento
(paralaje 0,35 / 0,7 / 1,4) que no se detiene; el título pasa de 30 % a 100 % de tinta palabra a palabra y el sello
se estampa (escala 1,2 → 1).
**En Flujo:** SVG con `mask` + `feTurbulence`/`feDisplacementMap`; fondo `papel`; `texto` en vertical con
`writing-mode`.

### 21 · Vida de creador, mal dibujada
**Se ve:** tras escenas pulidas, un papel caqui con un dibujo torpe: un personaje inexpresivo en su escritorio;
páginas de calendario y tazas de café se apilan en dos torres que se inclinan a tirones; de golpe la animación pasa a
fluida y las torres se derrumban; una taza rueda; el personaje parpadea. Una vez. **Para:** agotamiento, ironía, el
giro cómico.
**Coreografía (2 s):** 0–1,17 s doce objetos, uno cada 0,1 s, a tirones (una pose cada 3 cuadros), las torres se
inclinan hasta ~9°; 1,2 s el cambio: 2 cuadros de líneas de impacto y desde ahí el derrumbe fluido; 1,4–1,73 s la
taza rueda y para; 1,77–1,87 s el parpadeo. La cara nunca cambia.
**En Flujo:** componente con trazo «rough» propio (segmentos con desvío por semilla, 3 variantes cada 3 cuadros); el
derrumbe precalculado como trayectorias con gravedad y giro (sin motor de física).

## Datos y contadores

### 22 · El gráfico que rompe el techo
**Se ve:** un panel oscuro de finanzas en capas con profundidad: el nombre, un contador enorme que rueda y una línea
casi plana que se dibuja; en el evento la línea se dispara, atraviesa el borde superior del gráfico y el eje se
reescala debajo. **Para:** crecimiento explosivo, «desde que lanzamos X».
**Coreografía (3 s):** 0–0,1 s nombre y etiqueta; 0,2–1,07 s la línea avanza casi plana; 1,07 s un pin con el
evento; 1,07–1,47 s la línea sube y pasa 220 px por encima del gráfico mientras la cuadrícula se comprime; el contador
va atado al **avance de la línea** (no al tiempo) y aterriza con un anillo a 1,47 s; después el punto final late cada
0,5 s.
**En Flujo:** `grafico` de línea + componente para el reescalado (o una `linea` con `puntos` cuya escala Y cambia);
`contador` cuyo `cuenta` usa las mismas palabras que la subida; capas con `rotateX(3°) rotateY(-4°)`.

### 23 · Enjambre de agentes
**Se ve:** un punto que respira en el centro se divide en veinte luces que salen en curvas dejando su estela, cada
una muestra su rol y se pone verde una tras otra; luego todas vuelven a casa por su curva, encogiéndose, y en el
instante en que desaparece la última aparece una página terminada. **Para:** trabajo en paralelo, un equipo, IA que
reparte la tarea.
**Coreografía (2 s):** 0–0,23 s dos latidos; 0,27 s se divide con un anillo; salidas escalonadas 0,01 s, vuelos de
0,27 s con resorte a una rejilla de 4×5 con desorden; 0,67–1,03 s se encienden en verde con un pop; 1,07–1,37 s vuelta
en ease-in fuerte por la misma curva (tamaño a 0 en el último cuarto); 1,4 s la página salta con un latido.
**En Flujo:** puntos como `forma` con `mueve` por curvas (componente si son veinte); la página es el destino de un
`morph` desde el punto central.

### 24 · Contador de días
**Se ve:** página blanca con un «DÍA 1» rojo enorme y debajo un calendario de anillas; una marca roja sella el día 1,
el 2… cada vez más rápido hasta el 29; pausa; un sello gigante cae sobre el 30, la hoja rebota en sus anillas y el
contador se fija en DÍA 30. **Para:** rachas, retos de 30 días, constancia.
**Coreografía (2 s):** el día n se sella en `0,07 + 1,13·((n−1)/28)^0,55` s (empieza espaciado, acaba con varios por
cuadro); cada marca escala 1,6 → 1 en 0,1 s; 1,2–1,47 s el sello sube y cae (escala 2,2 → 1); la hoja baja 14 px,
se queda 2 cuadros y rebota; el contador late 1,03 → 1.
**En Flujo:** calendario como componente; `contador` con prefijo «DÍA »; el sello final es el único golpe.

## Interfaz y tipografía

### 25 · Tablero de salidas
**Se ve:** un panel de aeropuerto con cientos de paletas que giran fila a fila pasando por letras al azar hasta
formar tu frase; la última fila tarda más, cae en «EMBARCANDO» y pasa de ámbar a verde con una luz que se enciende.
**Para:** anuncios, «ya sale», una frase con suspense.
**Coreografía (3 s):** filas que arrancan de 0,13 a 1,13 s, separadas ~0,27 s; dentro de la fila, celdas escalonadas
un cuadro y todas paradas en ~0,6 s; mientras buscan, cambian de letra cada 3 cuadros, y el giro final va a cada
cuadro con un pequeño sobrepaso; 1,47–1,63 s la última fila gira una vez más y queda verde.
**En Flujo:** componente con la paleta en dos mitades y `rotateX` sobre la bisagra; todo derivado de `t` y del índice
de la celda.

### 26 · Antes y después
**Se ve:** una ventana del navegador con una web vieja (colores chillones, enlaces subrayados); un tirador redondo
retrocede un poco y se lanza; detrás del borde aparece la misma página, mismo esquema, rediseñada; rebota, respira,
termina, y lo último en llegar es la imagen principal. **Para:** rediseños, transformaciones, «así estaba, así queda».
**Coreografía (2 s):** 0–0,2 s el tirador en 8 %, retrocede a 6,5 %; 0,2–0,6 s se lanza al 76 % (ease-out); rebote al
70 %; pausa; 1,07–1,6 s barre hasta el 100 % y se va. La velocidad del lanzamiento triplica la del barrido final, y
el tirador se estira con la velocidad. Las dos versiones tienen **las mismas cajas en el mismo sitio**.
**En Flujo:** dos `tarjeta` con `marco: "ventana"` superpuestas y un `clip-path` atado al tirador (componente
pequeño); etiquetas «ANTES»/«AHORA» recortadas por el borde.

### 27 · Notificaciones en la pantalla de bloqueo
**Se ve:** una pantalla de bloqueo; sube una notificación de pedido y aterriza con un golpecito, luego otra que
empuja la pila, cada vez más rápido, hasta tapar el reloj y salirse por arriba; una píldora oscura con el total del
día rueda con cada llegada. **Para:** ventas, mensajes, éxito que se acumula.
**Coreografía (2 s):** nueve llegadas cada vez más juntas (0,07 → 1,47 s); cada tarjeta sube 600 px en 0,27 s (0,2 s
las últimas) con un sobrepaso y un giro de 2° que se aplana; la pila sube un escalón y se aplasta 6 px; el total
rueda 0,2 s por llegada y aterriza con un latido; al final un brillo diagonal cruza las tarjetas una vez.
**En Flujo:** `lista` o `tarjeta` apiladas con `sube` y `mueve`; la píldora es un `chip` delante de todo con un
`contador`. Las cantidades suman el total.

### 28 · Golpe tipográfico
**Se ve:** casi negro; una palabra cae desde enorme y se estrella en el cuadro (dos cuadros en negativo y una
sacudida); otra golpea debajo y empuja a la primera; la tercera cae tan grande que ocupa de borde a borde y se funde
con un suelo sólido; el naranja sube por dentro de las letras como un vúmetro. **Para:** tres palabras de gancho, un
lema, un cierre con energía.
**Coreografía (2 s):** golpes a 0,17 / 0,6 / 1,07 s (separados ≥ 0,43 s para no parpadear); cada palabra cae de escala
2,6 con desenfoque a 0,965 en ease-in y se asienta con resorte; negativo 2 cuadros (3 en la última); sacudida de
18 px que decae en 0,17 s; 1,33–1,87 s el color sube con un borde suave de 40 px. Esos tres golpes son **todo** el
presupuesto de destellos del plano.
**En Flujo:** `texto` con `entra.como: "escala"` desde grande; el negativo como transición `color` con `motivo`; la
tercera palabra, componente que mide el texto y lo estira al ancho.

### 29 · Palabra de polvo
**Se ve:** un vacío negro donde miles de partículas giran en galaxia; el remolino se aprieta y acelera, el centro se
llena de luz, y en menos de medio segundo toda la nube se encaja en una palabra hecha de polvo que se enciende en el
color del acento; unas pocas siguen orbitando. **Para:** revelar una marca o una palabra clave.
**Coreografía (2 s):** 0–0,4 s galaxia amplia y lenta; 0,4–1,07 s el radio cae 60 % (ease-in) y el giro se acelera,
con un rizo de ruido; 1,07–1,4 s cada partícula vuela a su punto (ease-out con 8 % de sobrepaso, retrasada según su
distancia) y cambia de color al llegar; brillo que sube y se queda a medias; respiración de ≤ 2 px y una onda de
brillo que cruza.
**En Flujo:** componente que muestrea los píxeles de la palabra en un canvas fuera de pantalla (con `useMemo`) y
dibuja los puntos en SVG o canvas; posición de cada uno = función de (`t`, índice). Con 2–4 mil puntos basta en 2D.

### 30 · De la terminal a la web
**Se ve:** negro y un cursor; un comando se escribe solo y se pulsa Enter; las letras se despegan, giran en 3D y se
juntan en las piezas de una página (barra, titular, botones, tres tarjetas), que vuelan a su sitio; el texto cae
letra a letra en las piezas y la web queda montada sobre un halo violeta. **Para:** «lo hizo la IA», de la idea al
producto.
**Coreografía (2 s):** 0–0,37 s el comando; 0,37 s Enter (el cursor late); 0,37–0,77 s cada letra se despega con
valores fijos por índice (desplazamiento, profundidad, giro) y desenfoque de profundidad; 0,47–1,13 s diez piezas
llegan con sobrepaso y «absorben» las letras cercanas; pausa de 2 cuadros; 1,2–1,53 s el texto cae en su sitio;
1,53 s la página se asienta y el halo respira.
**En Flujo:** `buscador`/`texto` con `escribe`, luego componente con las letras en `perspective`; la página puede
ser una `tarjeta` con `hijos` que llega por `morph` desde el comando.
