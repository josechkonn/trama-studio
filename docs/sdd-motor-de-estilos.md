# SDD · Motor de creación chat-first con estilos combinables

El Director pasa a arrancar en conversación libre, sin estilo. Los estilos se convierten en paquetes de capacidades (scripts, skills, MCPs y reglas) que se crean desde el chat y se combinan por escena o toma dentro de un mismo video.

| Fase | Contenido | Estado |
|---|---|---|
| 1 | Requisitos y auditoría (secciones 1 a 5) | Aprobada el 2026-12-28 |
| 2 | Decisiones, supuestos e interfaz (sección 6) | Aprobada el 2026-12-28 |
| 3 | Arquitectura y plan por hitos (sección 7) | Aprobada el 2026-12-28 |
| 4 | Implementación hito por hito | H0 a H11 construidos; falta publicar |

Este documento es la fuente de verdad del diseño. Auditoría hecha el 2026-12-28 por lectura de código sobre `feat/tiktok-multicuenta`, con cambios sin confirmar en el árbol; no se ejecutó la aplicación. Los números de línea corresponden a ese estado.

## 1. Conclusión de la auditoría

**No se parte de cero: el paquete de estilo ya existe. Lo que falta es que un proyecto pueda tener varios, y que cada escena se renderice con el suyo.**

- **Se aprovecha:** paquetes `.trama-style`, planificación por escena y toma, servidores MCP internos y el video sin audio que ya produce cada motor.
- **Bloquea la visión:** todo el sistema supone un solo estilo por proyecto y un solo motor por video.
- **No existe:** convertir una conversación libre en estilo, declarar MCPs en un paquete, y registrar qué estilo y herramientas usó cada escena.

## 2. Requisitos

| ID | Requisito | Se cumple cuando |
|---|---|---|
| R1 | Libre es el estado base, no una tarjeta | Un proyecto nuevo tiene cero estilos y se puede conversar sin elegir nada |
| R2 | En el estado base la IA explora e itera como directora creativa | Un mensaje abierto recibe conversación, no una etapa forzada |
| R3 | «Guardar como estilo» desde el chat | El resultado queda en el catálogo y se puede usar en otro proyecto |
| R4 | El estilo guardado es completo | Incluye scripts, skills, MCPs con su configuración, reglas creativas, prompts y metadatos |
| R5 | Selección de uno o varios estilos | El proyecto guarda una lista de estilos activos |
| R6 | Fusión real en ejecución | Dos escenas del mismo video se producen con las herramientas de estilos distintos |
| R7 | Control explícito | «La escena 3 en Cartoon» se respeta |
| R8 | Dirección autónoma | Sin indicación, la IA asigna estilo por escena o toma y explica por qué |
| R9 | Conflictos con regla definida | Recursos, MCPs, formatos y pipelines en disputa se resuelven de forma predecible |
| R10 | Trazabilidad | El usuario y los registros ven estilo y herramientas de cada segmento |
| R11 | Integración nativa | Se extiende la arquitectura actual; no se crea un sistema paralelo |
| R12 | Flujo de creación sin AI slop | Ningún estado ni métrica fijos se presentan como medidos; cada elemento cumple la prueba de [flujo-creacion-sin-slop.md](flujo-creacion-sin-slop.md) |

**Supuesto:** los proyectos y paquetes existentes deben seguir abriendo y produciendo igual.

## 3. Cómo funciona hoy

### 3.1 Estilos: cuatro conceptos distintos

| Concepto | Dónde vive | Qué contiene | Se puede combinar |
|---|---|---|---|
| Nativo | Código: `VideoStyleId`, mapa de skills en `server.mjs:5025` y ramas por nombre | Skill y motor propios | No: no es un paquete |
| Libre | Una tarjeta más (`StudioDirector.tsx:763`) y una rama aparte (`server.mjs:6936`) | Prompt maestro, sin skills | No |
| Estilo propio | `estilos-propios/<id>/estilo.json` | Solo el aspecto visual del motor Flujo | No |
| Estilo del Laboratorio | `estilos-usuario/<id>/` | Paquete completo | No: uno por proyecto |

Los motores `el-diff`, `reel-collage` y `documental-ev1` existen, pero no aparecen en el selector del Director.

### 3.2 El paquete del Laboratorio

Es la base correcta para R4. `estilos-paquete.mjs` ya guarda, valida, importa y exporta:

| Pieza | Archivo | Efecto real en ejecución |
|---|---|---|
| Identidad y etapas | `manifest.json` | Sí; un único `motorBase` |
| Dirección | `SKILL.md`, `skills/*.md` | La IA recibe las rutas y la orden de leerlas |
| Scripts y verificaciones | `scripts/`, `checks/` | La IA recibe la orden de ejecutarlos; el sistema no los lanza ni registra |
| Controles del estudio | `interfaz.json` | Sí |
| Plan por escena | `planificacion.json` | Sí |
| Subtítulos, color, ritmo, sonido | `kit.json` | Sí, en el montaje con material |
| Capas y shaders | `composicion.json` | Sí, en el motor Remotion |
| Caja de herramientas | `herramientas.json` | **Solo texto en el prompt**: no activa ni bloquea nada |
| MCPs | No existe | No se pueden declarar |

### 3.3 Chat

`clasificarIntencionDirector` (`server.mjs:5478`) decide la intención con expresiones regulares. Sin guion ni idea, un mensaje normal termina en `proponer_idea` (`server.mjs:5592`), sea cual sea el estilo. No hay una ruta de exploración previa a la producción.

### 3.4 MCPs

Los servidores internos (`voz-trama`, `sonido-trama`, `navegador-trama`, `omni`, `escena-digital`, `mesa-trama` y otros) se conectan con condiciones escritas en `ejecutarAcp` (`server.mjs:3990`) y en cada rama de estilo. No hay un registro central.

- `compositor-trama` solo se conecta con Antigravity (`acp-engine.mjs:163`). Con Claude o Codex, un estilo que dependa de él pierde esas herramientas.
- Con dos MCPs del mismo nombre, Claude y Codex se quedan con el último sin avisar; Antigravity recibe ambos.

### 3.5 Producción

`produccion.mjs` elige **un** motor por proyecto (líneas 304 a 313 al preparar y 634 a 637 al renderizar). Cada motor prepara el guion entero, renderiza, mezcla el sonido y entrega.

El plan ya admite una `tecnica` por escena o toma, y `produccion.mjs:163` la copia a la escena. **Ningún renderizador la lee**: hoy la mezcla de técnicas por escena es una intención anotada, no una ejecución.

### 3.6 Costura para la fusión

Flujo, Cartoon 3D, Tutorial Web y el montaje con material generan un `video-solo.mp4` sin audio antes de mezclar. Remotion también renderiza en silencio. Todos trabajan a 30 fps salvo el montaje con material, que usa 25 (`montaje-material/plan.mjs:6`): la fusión necesita una cadencia común.

Es el punto natural para que cada motor entregue **segmentos mudos** y una única etapa final ponga voz, música, efectos y masterización. El montaje con material ya ensambla planos de orígenes distintos y sirve de precedente. Comprobado en el código: Flujo, Cartoon 3D y 3D Explicativo ya renderizan rangos exactos de cuadros (sección 7.1).

## 4. Choques con la nueva visión

| # | Hoy | Choca con | Alcance del cambio |
|---|---|---|---|
| C1 | `estilo`, `estiloPropioId` y `estiloUsuarioId` se excluyen entre sí (`types.ts:672`) | R1, R5 | Modelo del proyecto, persistencia y migración |
| C2 | Un proyecto nuevo nace con `explicativo-3d` (`App.tsx:277` y `474`; el servidor usa el mismo valor de respaldo) | R1 | Arranque, valores por defecto |
| C3 | El primer mensaje fuerza la etapa de idea | R2 | Clasificador de intención y estados del chat |
| C4 | Un manifest, un motor, un render por video | R6 | El cambio más grande: orquestador por segmentos |
| C5 | Los nativos son código, no paquetes | R5, R6, R11 | Describirlos con el mismo contrato que un paquete |
| C6 | `herramientas.json` no gobierna nada y no hay MCPs declarables | R4, R6, R9 | Registro de capacidades que conecte de verdad |
| C7 | El modo libre entrega MP4, guion y resumen, sin inventario de scripts, skills ni MCPs usados (`libre/entrega.mjs`) | R3, R4 | Registrar la procedencia durante la sesión |
| C8 | Crear estilos vive en el Laboratorio, separado del Director | R3 | Puente entre chat y Laboratorio, reutilizando su validador |
| C9 | Interfaz, kit, planificación y voz se resuelven para un solo estilo | R5, R9 | Reglas de combinación por campo |
| C10 | Cada motor mezcla y masteriza su propio audio | R6 | Sonido y masterización únicos al final |
| C11 | El manifest y la interfaz no guardan estilo ni herramientas por escena | R10 | Registro de ejecución por segmento |
| C12 | Los motores no comparten cadencia: 25 fps en el montaje con material, 30 en el resto | R6, R9 | Normalizar los segmentos antes de unirlos |

**Tamaño del acoplamiento:** hay 104 apariciones de `estiloUsuario` o `estiloUsuarioId` en 14 archivos, y 47 líneas que comparan el estilo con un nombre fijo en 9 archivos. Cambiarlo todo de una vez sería arriesgado; el plan debe introducir una capa de compatibilidad primero.

## 5. Riesgos para el diseño

| Riesgo | Por qué importa | Implicación |
|---|---|---|
| Código de estilos | Un estilo puede traer scripts que la IA ejecuta. La confirmación existe al importar, no al publicar uno propio. En Windows Claude trabaja sin sandbox | Permitir MCPs externos exige consentimiento y manejo seguro de credenciales |
| Continuidad visual | Mezclar motores puede parecer varios videos pegados | Definir qué es global (voz, subtítulos, color) y qué es de cada escena |
| Tiempo y costo | Varios motores implican varias preparaciones y turnos de IA | Reutilizar segmentos sin cambios y limitar estilos activos |
| Trabajo sin confirmar | Hay unos 50 archivos con cambios pendientes, incluidos `server.mjs` y `produccion.mjs` | Cerrarlos y abrir una rama propia antes de la fase 4 |

## 6. Decisiones y supuestos

### 6.1 Decisiones del usuario

Respondidas el 2026-12-28.

| ID | Tema | Decisión |
|---|---|---|
| D1 | Mando global | Con varios estilos, uno es el **principal** y marca lo común: voz, subtítulos, color general, música y formato. Los demás aportan sus escenas. El usuario puede cambiar cuál es |
| D2 | MCPs | Un estilo puede llevar MCPs de TRAMA y **externos**. Los externos piden permiso antes del primer uso y sus claves nunca viajan en el paquete |
| D3 | Guardado | «Guardar como estilo» crea al instante un **borrador** utilizable. Pasa a **verificado** al producir una muestra corta con otro tema |
| D4 | Alcance | Fusión **por etapas**: primero Flujo, Cartoon 3D, 3D Explicativo y los creados por el usuario; después Tutorial Web y Video Propio. La arquitectura admite todos desde el inicio |

### 6.2 Supuestos aprobados

Aprobados el 2026-12-28 junto con el prototipo.

| ID | Supuesto | Motivo |
|---|---|---|
| S1 | La unidad de asignación es la toma; una escena sin indicación por toma usa un solo estilo | R6 pide escenas y tomas, y el plan actual ya tiene ambas |
| S2 | Lo que el usuario indica por chat gana siempre a lo que decide la IA, y se conserva al replanificar | R7 |
| S3 | El reparto de estilos se muestra junto al guion y se aprueba en esa misma parada; en modo directo se informa sin detenerse | Aprovecha una pausa que ya existe |
| S4 | En libre, la IA conversa hasta que el usuario pide producir; una orden clara de crear un video sí arranca la producción | R2 |
| S5 | Sin límite fijo de estilos activos; a partir de cuatro se avisa del costo en tiempo | R5 no pide un tope |
| S6 | Cada proyecto fija la versión de los estilos que usa; editar un estilo no altera videos ya empezados | Resultados reproducibles |
| S7 | Se amplía el paquete `.trama-style` y la carpeta `estilos-usuario/`; no se crea otro formato | R11 |
| S8 | Los paquetes nunca guardan claves: declaran cuáles necesitan y cada usuario pone las suyas | Los estilos se exportan y comparten |
| S9 | Un proyecto antiguo con un estilo se abre como lista de un elemento; uno en Libre, como lista vacía | Compatibilidad |

### 6.3 Interfaz aprobada

Prototipo local, fuera de git: `scratch/prototipo-estilos/index.html`.

| Pieza | Decisión |
|---|---|
| Inicio | Solo el chat. Sin estilos a la vista ni obligación de elegir |
| Elegir | «+ Estilos» abre un modal: miniaturas agrupadas en Sugeridos, Tuyos y Todos, buscador y un video grande |
| Miniatura | Un fotograma real; se mueve al pasar el ratón |
| Estilo sin videos | Por orden: muestra incluida en el paquete, lo creado en el chat, o portada con sus colores y su letra más «Crear muestra» |
| Escribir | `@` abre una lista pequeña para añadir un estilo sin salir de la frase |
| Activos | Fichas sobre el mensaje; la estrella marca el principal |
| Reparto | Tira de escenas junto al guion; un pin marca lo que fijó el usuario y «Por qué» muestra motivo y herramientas |

## 7. Arquitectura y plan por hitos

### 7.1 La idea en una frase

**Todos los estilos trabajan sobre la misma línea de tiempo, cada uno renderiza mudas solo sus tomas, y una única etapa final las une y pone lo común.**

```text
voz y palabras ──► línea de tiempo maestra (30 fps, cuadros exactos)
                         │
                 reparto por toma ──► conflictos resueltos
                         │
        ┌────────────────┼────────────────┐
     Flujo           Cartoon 3D       estilo del usuario
   tomas 1, 5        tomas 2, 4           toma 3
        └────────────────┼────────────────┘
                  tomas mudas, normalizadas
                         │
      ensamblado: uniones, color, subtítulos, voz, música, efectos, masterización
                         │
                 video + registro por toma
```

Es viable porque Flujo, Cartoon 3D y 3D Explicativo ya renderizan rangos de cuadros en silencio y guardan cada uno en caché (`frameRange` en `flujo/montaje.mjs`, `cartoon/montaje.mjs` y `produccion.mjs`, sobre `render-incremental.mjs`). No se ha ejecutado aún con dos motores a la vez: eso lo demuestra el hito H2.

### 7.2 Módulos nuevos

| Módulo | Responsabilidad |
|---|---|
| `resources/motor/estilos/contrato.mjs` | Esquema v2 del estilo, validación y lectura de v1 |
| `resources/motor/estilos/catalogo.mjs` | Una sola lista de estilos: de fábrica y del usuario |
| `resources/motor/estilos/mcps.mjs` | Registro de MCPs: declarar, pedir permiso, conectar y resolver nombres |
| `resources/motor/estilos/guardar.mjs` | De una conversación libre a un paquete |
| `resources/motor/fusion/reparto.mjs` | Qué estilo lleva cada toma, quién lo decidió y por qué |
| `resources/motor/fusion/conflictos.mjs` | Reglas de la sección 7.6, sin IA y con pruebas |
| `resources/motor/fusion/orquestador.mjs` | Prepara y renderiza cada tramo con su adaptador |
| `resources/motor/fusion/adaptadores/*.mjs` | Un adaptador fino por motor; el motor no se reescribe |
| `resources/motor/fusion/ensamblado.mjs` | Unión, acabado, sonido y masterización |
| `resources/motor/fusion/procedencia.mjs` | Registro de herramientas por toma |
| `src/components/estilos/` | Modal, fichas, lista de `@` y tira de escenas |

`server.mjs` solo conecta rutas. No se le añade lógica de estilos.

### 7.3 Qué contiene un estilo

Se amplía el paquete actual a `schemaVersion: 2`. Un paquete v1 se lee completando lo que falta en memoria, sin reescribirlo.

| Pieza | Archivo | Novedad |
|---|---|---|
| Metadatos | `manifest.json` | `categoria`, `palabrasClave`, `estado` (`borrador` o `verificado`), `identidad` (colores y tipografía) y `origen` |
| Dirección y prompts | `SKILL.md`, `skills/` | Sin cambios |
| Scripts y verificaciones | `scripts/`, `checks/` | Se declara cuáles son obligatorios y el sistema registra su ejecución |
| MCPs | `mcps.json` | **Nuevo** |
| Planificación, kit, capas e interfaz | Los actuales | Sin cambios |
| Muestras | `muestras/*.mp4` | **Nuevo**: clips cortos para el modal |
| Procedencia | `procedencia.json` | **Nuevo**: de qué conversación salió cada pieza |

```json
{
  "version": 1,
  "mcps": [
    { "id": "sonido-trama", "tipo": "trama", "obligatorio": true },
    { "id": "mapas", "tipo": "externo", "transporte": "stdio",
      "comando": "npx", "args": ["-y", "servidor-mapas@1.4.2"],
      "secretos": ["MAPAS_API_KEY"], "obligatorio": false,
      "herramientas": ["buscar_mapa"] }
  ]
}
```

**Estilos de fábrica:** cada uno recibe un `manifest.json` con este mismo contrato en `resources/estilos-nativos/<id>/`. Su motor sigue donde está. Así el selector, el reparto y la fusión no distinguen entre de fábrica y del usuario.

### 7.4 El proyecto y los estados del chat

```ts
estilos: { id: string; version: string }[]   // el primero es el principal
repartoEstilos: {
  escenaId: string; tomaId?: string; estiloId: string;
  origen: 'usuario' | 'ia'; motivo: string
}[]
```

`estilo`, `estiloPropioId` y `estiloUsuarioId` se siguen escribiendo mientras quede código que los lea: se **derivan** del principal en un único punto. Al activar un estilo del usuario, su paquete se copia al proyecto con su versión, y editarlo después no cambia ese video.

| Estilos | Conversación | Producción |
|---|---|---|
| 0 | La IA explora, propone y prueba. No hay etapa forzada | Modo libre, con registro de lo que usa |
| 1 | La dirige ese estilo | **El camino actual, sin cambios** |
| N | El principal dirige y los demás aportan criterio para sus tomas | Orquestador de fusión |

Con cero estilos, un mensaje abierto pasa a una intención nueva, `explorar`. Solo una orden clara («hazme un video de…», «prodúcelo») arranca la producción. Se puede activar o quitar un estilo en cualquier momento; si ya hay tomas hechas, solo se rehacen las afectadas y se avisa antes.

### 7.5 Reparto por toma

La IA propone y el código decide si es válido. Orden de prioridad:

1. Lo que pidió el usuario, por chat o en la tira de escenas. Se conserva al replanificar.
2. Requisitos de la toma: si necesita grabar una web, solo valen los estilos que pueden.
3. La propuesta de la IA, con un motivo de una frase.
4. El estilo principal, si no hay propuesta válida.

La IA recibe de cada estilo una ficha corta: para qué sirve, qué técnicas domina y qué evita. Se le pide que cambie de estilo solo por razón narrativa y que evite alternar en tomas muy breves. Si el usuario nombra un estilo que no está activo, se añade. Si pide algo imposible, se le dice y se propone una alternativa; nunca se cambia en silencio.

El reparto se muestra en la tira de escenas y se aprueba junto con el guion.

### 7.6 Conflictos

| Conflicto | Regla |
|---|---|
| Voz, subtítulos, color general, música y formato | Los marca el principal. Los demás motores renderizan sin subtítulos ni sonido |
| Formatos incompatibles | Manda el proyecto. Un estilo que no admite ese formato no se puede asignar, y se explica |
| Cadencia | Todo video fusionado va a 30 fps. El montaje con material, hoy a 25, recibe la cadencia como parámetro |
| Resolución y códec | Cada tramo se normaliza antes de unir. El acabado final codifica una sola vez |
| Dos MCPs con el mismo nombre y la misma configuración | Se comparte uno |
| Mismo nombre y distinta configuración | Se renombran por estilo (`flujo__mapas`). Nunca gana el último en silencio |
| MCP que el motor de IA elegido no admite | Se avisa antes de producir. Si es obligatorio, ese estilo no se asigna |
| Reglas creativas opuestas | Cada estilo manda dentro de su toma; el principal, en las uniones y lo común |
| Dos scripts escriben el mismo archivo | Cada estilo trabaja en su propia carpeta dentro del proyecto |
| Uniones entre motores distintos | Las hace el ensamblado según el principal. Cada tramo lleva unos cuadros extra para poder fundir |
| GPU y memoria | Los motores renderizan uno tras otro, en la cola que ya existe |

### 7.7 Producción con varios estilos

1. **Fijar la línea de tiempo:** voz mejorada, palabras y duración de cada toma en cuadros enteros.
2. **Agrupar** tomas seguidas del mismo estilo en un tramo.
3. **Preparar** cada estilo en su carpeta. Recibe la línea completa y crea solo sus tomas.
4. **Comprobar** cada tramo con las verificaciones de su motor, limitadas a sus cuadros.
5. **Renderizar** mudo y guardar en caché por contenido.
6. **Ensamblar:** normalizar, unir, color, subtítulos, voz, música, efectos y masterización.
7. **Validar** que la duración coincide con la voz al cuadro y que no hay saltos en las uniones.

```js
// Contrato de un adaptador
{
  id, admite({ formato, toma }),
  preparar({ linea, tramos, estilo, dir, signal }),
  renderizar({ tramo, margen, signal }),   // devuelve video mudo con los cuadros pedidos
  comprobar({ tramo, video })
}
```

**Si un tramo falla,** los demás quedan en caché y se reintenta solo ese. Si sigue fallando, se detiene y se ofrece rehacerlo con otro estilo. No se sustituye por su cuenta.

**Adaptadores previstos**

| Motor | Situación | Trabajo |
|---|---|---|
| Flujo, Cartoon 3D | Renderizan rangos | Preparar solo sus tomas y limitar las verificaciones |
| 3D Explicativo | Renderiza rangos | Además, poder ocultar sus subtítulos palabra por palabra |
| Montaje con material | Trabaja plano a plano a 25 fps | Cadencia configurable y separar acabado y sonido |
| Estilo guardado desde libre | No tiene motor fijo | Su script recibe tramo, cuadros y formato, y entrega un MP4 mudo. Se valida antes de aceptarlo |
| Tutorial Web, Video Propio | Tiempos ligados a la grabación | Segunda etapa |

### 7.8 Guardar como estilo

1. **Registrar mientras se crea.** En modo libre se anotan scripts ejecutados, archivos creados, skills leídas y MCPs llamados. Los motores de IA ya emiten esos eventos; hoy se pierden al terminar.
2. **Proponer.** Al pulsar «Guardar como estilo», la IA separa lo reutilizable de lo propio de ese tema y propone nombre, categoría, palabras clave, colores y tipografía.
3. **Generalizar.** Textos, rutas y datos fijos de los scripts pasan a ser parámetros.
4. **Revisar.** Se buscan claves, rutas personales y dependencias sin declarar. Una clave encontrada bloquea el guardado.
5. **Confirmar.** El usuario ve nombre, portada y lista de piezas, y guarda.
6. **Borrador.** Ya se puede usar. La portada sale de lo creado en el chat.
7. **Verificar.** Una muestra corta con otro tema, en carpeta limpia. Si pasa las comprobaciones, queda verificado y el clip se convierte en su vista previa. Si no, sigue en borrador con el motivo.

Se reutiliza el validador del Laboratorio. Editar y administrar estilos sigue allí.

### 7.9 MCPs externos y seguridad

- **Permiso por estilo y versión:** antes del primer uso se muestra el programa, su versión exacta, las herramientas y las claves que pide. Si algo cambia, se vuelve a preguntar.
- **Permiso de herramientas:** hoy Claude permite todas las de cualquier MCP conectado (`claude-engine.mjs:251`). Los externos se limitan a las declaradas.
- **Aviso claro:** un MCP externo se ejecuta con los permisos del usuario, fuera del aislamiento de la IA.
- **Claves:** se piden al usar el estilo, se guardan fuera del paquete y se tapan en registros y chat.
- **Transporte:** los tres motores usan hoy procesos locales (`stdio`). Los servidores remotos se añaden después de comprobar cada motor.
- **Importar un estilo** nunca ejecuta nada.

### 7.10 Trazabilidad

Cada tramo guarda un registro que alimenta «Por qué» en la tira de escenas y queda junto al video:

```json
{ "tramo": "t3", "tomas": ["e2-a"], "cuadros": [312, 455],
  "estilo": { "id": "cartoon-3d", "version": "1.0.0" },
  "origen": "usuario", "motivo": "Pediste Cartoon en la escena 2.",
  "scripts": ["cartoon/comprobar-look.py"], "skills": ["video-cartoon-3d"],
  "mcps": [], "comprobaciones": [{ "id": "look", "pasa": true }],
  "cache": false }
```

Solo se anota lo que ocurrió, tomado de los eventos y no del texto de la IA.

### 7.11 Hitos

Cada hito se entrega con sus pruebas, se comprueba en la app y se detiene para tu validación.

| Hito | Entrega | Se comprueba con |
|---|---|---|
| H0 | Cerrar los cambios pendientes y abrir una rama propia | Suite completa y `npm run build` en verde |
| H1 | Quitar estados y métricas falsos, y el resto del AI slop salvo la rejilla de estilos | Un guion con cifras sin fuente ya no dice «CUADRA» ni «PRIMARIA» |
| H2 | **Prueba de fusión** sin interfaz: Flujo y Cartoon con una sola voz | Un MP4 real con dos estilos, duración exacta al cuadro y uniones revisadas |
| H3 | Contrato v2, catálogo único y estilos de fábrica descritos | Cine de Director y un paquete v1 se abren y exportan igual que antes |
| H4 | Proyecto con lista de estilos y migración | Una copia de tus proyectos reales abre sin pérdidas |
| H5 | Chat libre al empezar | Un mensaje abierto conversa; «hazme un video de…» produce |
| H6 | Modal, fichas y `@` | Elegir, quitar y cambiar el principal; estilos sin video; 50 estilos |
| H7 | Reparto por toma, tira de escenas y orquestador en la app | «La escena 3 en Cartoon» se respeta y el registro lo demuestra |
| H8 | MCPs declarables, permisos y nombres en conflicto | Dos estilos con un MCP del mismo nombre funcionan a la vez |
| H9 | Guardar como estilo y muestra de verificación | Un estilo creado en el chat produce otro tema en un proyecto nuevo |
| H10 | 3D Explicativo y estilos del usuario en la fusión | Un video con tres motores, uno de ellos creado por ti |
| H11 | Tutorial Web y Video Propio | Un video que mezcla grabación y animación |

H2 va antes que la interfaz a propósito: es lo que puede invalidar el diseño. Si falla, se corrige aquí antes de construir encima.

**Regla de compatibilidad:** con un solo estilo se usa siempre el camino actual. La fusión se activa solo con dos o más.

### 7.12 Resultado de la prueba de fusión (H2)

Video real de 30,5 s y seis tomas, con Cartoon 3D en las impares y Flujo en las pares, y la voz de un proyecto existente.

| Medida | Resultado |
|---|---|
| Cuadros | 916 pedidos y 916 entregados |
| Cambios de estilo | Los cinco caen en su cuadro (163, 351, 567, 744 y 824) |
| Tiempo desde cero | 134 s: Cartoon 45, Flujo 68, unión y sonido 21 |
| Rehacer solo un estilo | 72 s: el otro sale de la caché |
| Sonido | −15 LUFS y pico de −2,3 dBTP |

**Lo que cambió en el diseño al probarlo**
- Cada estilo trabaja en **un solo proyecto con todas sus tomas seguidas y el reloj en cero**, no en uno por tramo. Así conserva su mundo y sus personajes, y sus verificaciones valen sin cambios.
- Las uniones entre estilos son **cortes secos en el cuadro exacto**. No se renderizan cuadros extra para fundir.
- Tras un corte, Flujo muestra lo primero ya entrando. Antes empezaba con un cuadro vacío.
- Un subtítulo nunca sobrevive al corte.

### 7.13 Cómo quedó construido (H7 a H11)

| Pieza | Decisión |
|---|---|
| Sin estilos activos | Al pedir un video, la IA seleccionada elige uno, mezcla varios por escena o inventa un estilo nuevo para ese video (`estilos/eleccion.mjs`, `POST /api/estilos/elegir`). Dice cuáles y por qué, y quedan como fichas. Si el usuario los quita o pide «sin estilos», no vuelve a elegir salvo que se lo pida |
| Qué no elige sola | Estilos que no admiten el formato, que fallaron su muestra, que necesitan una grabación que no hay o un permiso que falta |
| Estilos con motor propio | Flujo y Cartoon 3D renderizan sus tomas con su motor (`fusion/adaptadores/flujo.mjs` y `cartoon.mjs`) |
| Los demás estilos | 3D Explicativo, Tutorial Web, Video Propio y los del usuario usan un solo adaptador, `obra.mjs`: el autor construye sus tomas con la skill, los scripts y las herramientas del estilo y entrega la imagen muda. Solo se acepta si tiene los cuadros, la cadencia y el tamaño exactos; negro, imagen congelada o parpadeo vuelven al autor |
| Video Propio | Necesita la grabación del usuario. Cada toma sabe su segundo en la voz, para que los labios coincidan |
| Correcciones | Hasta dos por estilo. Después se avisa; nunca se cambia de estilo en silencio |
| Claves de MCP externos | En un archivo de la carpeta de datos de la app, legible solo por el usuario del equipo. No están cifradas. Nunca van en el paquete ni en el proyecto |
| Qué se usó de verdad | `herramientas-usadas.json`, en la carpeta del proyecto. Lo leen «Por qué» y «Guardar como estilo» |
| Guardar como estilo | `estilos/guardar.mjs` y `estilos/revision.mjs`. Una clave bloquea el guardado; una carpeta personal, un módulo que TRAMA no trae o una herramienta sin declarar vuelven a la IA hasta dos veces |
| Muestra | Copia limpia del paquete, sin el video de origen, con otro tema. Pasa si la imagen está sana y el crítico visual la aprueba |
