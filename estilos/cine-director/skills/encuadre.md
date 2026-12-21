# Encuadre — reglas que se ven en el fotograma

Reglas de plano, ángulo, composición y texto de Cine de Director. Valen para cada plano del guion técnico y se comprueban con `checks/guion.mjs` (en el papel) y `checks/fotogramas.mjs` (en el render).

## Escalas y cambio de plano
- Escalas: gran plano general, plano general, plano medio, primer plano, primerísimo primer plano, detalle, inserto.
- Entre dos planos seguidos cambia la escala al menos un paso (plano medio → primer plano), o el ángulo vertical (normal → picado), o el eje horizontal al menos 30° («normal · eje 45°»).
- Un cambio de color, de etalonaje o de franjas negras NO es un plano nuevo.
- La escala escrita es la que se ve en todo el plano: si un «primer plano» se ve plano medio hasta casi el final, está mal escrito o mal rodado.

## Material grabado: no se fabrica un plano ampliando
- Reencuadre digital máximo 1,3x sobre material grabado. Si hace falta más, se graba otra toma más cerca.
- Cada escala sale de su propia toma. La persona se graba desde al menos 2 posiciones de cámara físicas (P1, P2).
- Cada escena tiene al menos un plano con algo de verdad: rodado (manos, objeto, espacio) o digital con los archivos reales. El medio se decide con `skills/camara-o-digital.md`; las escenas digitales no siguen estas reglas de encuadre, su composición la calcula el motor para 9:16 y 16:9.
- Pantallas: solo con un motivo («medio: mano, reacción, lugar, aparato o directo»). «pantalla» es un monitor o móvil FILMADO (se ve marco, bisel, reflejo o mano) y puede ir en ángulo. «captura» es la imagen plana: solo frontal y llenando el cuadro, nunca girada en perspectiva ni con su borde flotando en negro. Las dos juntas no pasan del 33 % del metraje.
- Si la persona abre y cierra el video, el plano de cierre cambia escala, ángulo o eje ≥ 30° respecto al de apertura: la transformación se ve en la cámara, no solo en el etalonaje.

## Historia en la imagen
- Cada escena tiene al menos un plano que muestra un hecho concreto de la historia: un objeto (boceto, libreta, foto), una pantalla (archivo, chat, versión de la app) o una acción con las manos. Se marca «hecho:» en la acción.
- La cara de la persona da el ánimo; el hecho da el qué. Un intertítulo o un fondo generado no sustituyen al hecho.

## Ángulos con intención
- Holandés: 8–15° reales, visibles en las verticales del fondo (marcos, puertas, bordes de pared). Se mide en el fotograma renderizado, no en el parámetro.
- Picado: la persona se ve pequeña o vigilada. Contrapicado: poder o euforia. Cenital: revelación o mapa.

## Dirección del encuadre: cada plano tiene una idea
Un plano no es «la persona en el centro». Cada plano elige UN recurso de composición que cuenta algo de la escena y lo escribe en acción: «composición: <recurso> — <qué cuenta>».
- Recursos (`recursos/vocabulario.json` → recursosComposicion): primer término (un objeto cerca del lente, desenfocado), marco dentro del marco (puerta, ventana, monitor, rendija), espacio negativo (el sujeto pequeño en mucho vacío), a través de (cristal, persiana, objetos), reflejo (pantalla, cristal, gafas), silueta (contraluz), sujeto al borde, simetría / simetría rota, líneas guía (mesa, teclado, pasillo), capas (primer término + sujeto + fondo), subjetivo (lo que ve la persona), sobre el hombro, cambio de foco, escala contrastada (persona pequeña frente a algo enorme), cenital mapa.
- El recurso sale de la intención: tensión → sujeto al borde, espacio negativo, a través de, primer término opresivo; intimidad → primer término suave, reflejo, cambio de foco; revelación → escala contrastada, cenital mapa, cambio de foco; euforia → líneas guía, contrapicado con capas.
- Dos planos seguidos no repiten recurso. La persona no va centrada más de dos planos seguidos salvo que el recurso sea simetría.
- Al menos el 30 % de los planos de 0,5 s o más tienen profundidad: primer término, marco dentro del marco, a través de, reflejo, capas, sobre el hombro o cambio de foco.
- Cada escena tiene al menos un punto de vista inesperado: subjetivo, a través de, reflejo, cenital o nadir.
- En las referencias de plano el recurso se ve: el objeto de primer término va con profundidadM negativa (delante del sujeto), el sujeto descentrado con su x real (0,25 / 0,75), el marco como objeto que rodea al sujeto.

## Aire y composición
- Área protegida: cuadrado central de 1080x1080 en los dos formatos; sujeto y texto siempre dentro.
- Ojos en el tercio superior (vertical: 30–38 % de la altura) en primeros planos.
- Push-in, o la persona que se acerca o se inclina: el aire sobre la coronilla se calcula en el ÚLTIMO fotograma del movimiento, ≥ 3 % del alto, sin tocar el borde ni la franja de letterbox. Solo un primerísimo primer plano deliberado corta la cabeza.
- Aire invertido (espacio detrás de la nuca) solo en tensión.

## Texto en pantalla
- Zonas permitidas, reservadas en el guion: aire superior, aire inferior, aire izquierdo, aire derecho, franja superior, franja inferior, pantalla completa.
- Nunca sobre cara, barbilla, cuello ni torso.
- Tamaño ≥ 4 % del alto del cuadro y nunca menos de 64 px; peso regular o más (nunca light ni thin); contraste ≥ 7:1. Sobre un fondo texturizado (niebla, grano, foto), velo local o sombra detrás del texto hasta llegar a 7:1.
- La línea que hay que leer cabe entera dentro del 90 % seguro del cuadro: máximo 3 líneas de 22 caracteres. Si el texto real es más largo, se abrevia o se envuelve antes de componer; el borde nunca corta la frase que se quiere leer.
- Lo que hay que leer es el único elemento con contraste máximo, va frontal y en foco. Ángulo, desenfoque y tamaño pequeño solo para lo secundario (hashes, fechas, líneas de textura).
- Jerga técnica (commits, código, terminal) nunca es el mensaje: queda de textura y una frase legible en narración o texto dice qué significa.
- El texto entra y sale en el corte de su plano. Si cruza un corte, va en la misma zona libre en los dos encuadres.
