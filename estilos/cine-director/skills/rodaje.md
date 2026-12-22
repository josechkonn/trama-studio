# Plan de rodaje y lista de tomas

Se lee en **Plan de rodaje**, **Lista de tomas** y **Rodaje, fondos y recortes**. Plantillas: `plantillas/rodaje.md`, `plantillas/tomas.md`, `plantillas/material-indice.md`. Checks: `checks/tomas.mjs`, `checks/material.mjs`.

## Referencias de plano (primero, antes de rodaje.md y tomas.md)
En cuanto el guion técnico está aprobado se dibuja cómo se ve cada plano, para que el creador entienda exactamente dónde ponerse, a qué distancia va la cámara y qué entra en cuadro:
1. Escribe `guiones/referencias.json` (campos: herramienta `formato_referencias` del MCP referencias-plano) con UN plano por fila del guion que se graba o se compone (rodaje-persona, rodaje-objeto, pantalla, recorte+fondo):
   - **escala** según la columna escala: PPP → primerisimo, primer plano → primer-plano, plano medio corto → medio-corto, plano medio → medio, americano → americano, plano entero → entero, plano general → general, gran plano general → gran-general, detalle/inserto → detalle.
   - **lenteMm** según la columna lente: 0,5x → 13, 1x → 26, 2x → 52, 3x → 77 (o los mm escritos). **angulo** del guion (holandés con sus grados en inclinacionGrados).
   - **sujetos**: la persona (y cada objeto del «hecho:») con su x en el cuadro (0,33 y 0,66 son los tercios; con aire de mirada, la persona en el tercio contrario a donde mira), orientación, postura y profundidad. En recorte+fondo, la persona va donde quedará sobre el fondo generado.
   - **luz** con lado, tipo y K iguales a la del guion (y a la del fondo en recortes); **zonaTexto** de la columna «texto · zona»; **movimiento** y **accion** del guion.
2. Llama a `generar_referencias`. Abre al menos una lámina y corrige la especificación si no coincide con el guion. Con `ia: true` (solo si el creador lo pide) sale además una ilustración por plano.
3. Las distancias y alturas de cámara que devuelve son las que se escriben en tomas.md («encuadre y altura de cámara»: «plano medio, cámara a 1,1 m y 1,6 m de altura · referencias/P03.png»). Si un plano cambia, se regenera su referencia.

## rodaje.md
Los planos `digital` no se graban ni llevan toma ni referencia de plano: en rodaje.md se añade `## Escenas digitales` con | plano | momentos | archivos | dónde están |, y se construyen con `crear_escena_digital` (`skills/camara-o-digital.md`). Los `generado-ia` tampoco se graban: van en `## Planos con IA` con | plano | por qué no se graba | segundos | créditos |, junto a las tomas que se retocarán.

Secciones obligatorias:
1. `## Fondos` — tabla | fondo | planos | luz | K | prompt |. Uno por cada plano `recorte+fondo` (o compartido). Se escribe y se genera ANTES de grabar: su luz manda (ver `skills/camara-y-luz.md`).
2. `## Locaciones` — numeradas, con qué planos van en cada una.
3. `## Objetos` — lista de props.
4. `## Vestuario` — colores lisos; nunca del color de la tela de recorte; sin rayas finas (moiré).
5. `## Equipo` — solo lo que está en los límites del tratamiento.
6. `## Orden de grabación` — por locación y luz, no por orden del guion: primero recortes sobre tela, luego cada locación de la luz más fría a la más cálida (o al revés), insertos de objetos al final.

## tomas.md (la hoja que se lleva al rodaje)
Solo los planos con fuente rodaje-persona, rodaje-objeto, pantalla o recorte+fondo, en orden de grabación:
| toma | planos | locación | posición de cámara | encuadre y altura de cámara | lente o zoom del móvil | luz (dónde poner la fuente) | qué hago (acción y gesto) | qué digo o dónde miro | grabar (s) | fondo liso para recorte | variantes | hecha |

- **toma**: una toma = un plano = una acción = un archivo. Se nombra con el número de su plano: T08 es el plano 8 y se graba como T08_a.mov. Nunca se hacen dos acciones de dos planos en la misma grabación.
- **posición de cámara** compartida: las tomas con la misma P (P2…) se graban seguidas y sin mover el móvil ni la luz; así casan en el montaje.
- **posición de cámara**: P1, P2… (dónde está el trípode) con su eje: «P2 · lateral 45° a la izquierda». La persona se graba desde al menos 2 posiciones físicas: reencuadrar la misma toma no es otro ángulo.
- **planos**: exactamente uno, el de su número. Cada plano se graba a su escala y su ángulo (reencuadre máximo 1,3x).
- La lista incluye al menos una toma de objeto, pantalla o detalle que cuente un hecho de la historia (los «hecho:» del guion).
- **Pantallas:** si el guion pide una pantalla en ángulo, se filma el monitor o el móvil real (con marco, bisel o reflejo, y la mano si se puede); la toma va en la lista como cualquier otra.
- **Gestos:** en «qué hago» se escribe la pose de partida y el gesto: «sentado recto → se recuesta y respira». Se empieza a grabar en la pose de partida, 2 s antes del gesto.
- **grabar (s)**: 3× la duración del plano + 2 s de colchón antes y 2 s después; mínimo 5 s.
- **fondo liso para recorte**: color de la tela y el fondo generado que corresponde («tela gris · fondo F01»). «—» si no es recorte.
- **luz**: dirección, dureza y K. Si es recorte, las mismas palabras que la luz de su fondo.
- **variantes**: «a: principal; b: seguridad» (otra escala o una toma limpia sobre fondo liso).
- **Sonido de escena:** si el plano va con audio «escena», la toma se graba con sonido: móvil cerca (≤ 1 m) o micrófono, sin música de fondo, y en «qué digo» va la frase exacta entre «…». La voz en off no la repite.
- **hecha**: casilla «[ ]».

Al final: `## Checklist de rodaje` (batería, limpiar el lente, modo avión, bloquear exposición y enfoque, fps y formato, área protegida, colchón de 2 s) y `## Nomenclatura` (T01_a.mov, T01_b.mov…).

## Recorte (cómo grabarlo bien)
- Tela lisa gris media o verde a ≥ 1,5 m detrás del sujeto, iluminada aparte y sin arrugas.
- Exposición y enfoque bloqueados; obturación al doble de los fps para no tener desenfoque de movimiento en los bordes.
- Pelo: contraluz suave para separar el borde, del mismo lado que la fuente del fondo: esa luz de borde es la que luego se ve en el recorte.
- Siempre una toma limpia (variante b) aunque el plano no sea recorte: da opciones en montaje.

## Material (material/indice.md)
| archivo | tipo | toma o fondo | planos | nota |
Cada archivo enlazado a su toma (T01) o a su origen generado (F01 fondo, G01 plano IA, 3D01, GR01 gráfico, RC01 recorte procesado; GR + número de plano para las escenas digitales) y a sus planos. Todo plano del guion necesita al menos un archivo.
