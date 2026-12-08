# Reparto del trabajo (actualizado el 2026-12-02; ajústenlo entre los tres)

## Cómo se evalúa

El profesor califica a cada quien por su evidencia: sus commits, con su propia cuenta de GitHub,
y sus filas de `BITACORA.md`. Las fechas de git se ven, así que lo que cuenta es el trabajo de
aquí a la entrega. Cada tarea de abajo debe dejar commits propios o una fila de bitácora con
evidencia.

## Cómo empezar (una sola vez)

1. Acepta la invitación de colaborador del fork (llegó a tu correo de GitHub).
2. Clona el repo, entra a `estudiantes/lsm_manos/` y lee `LEEME.txt`, que tiene todo el contexto.
3. Revisa que git use el correo de tu cuenta: `git config user.email`. Si no, tus commits no
   cuentan como tuyos.
4. `make entorno && make pruebas` y `node --test tests/web/*.test.mjs`: todo debe pasar.
5. Modelos: `make modelos` los baja de la demo pública y verifica sus huellas. Los datos (`.npz`,
   sesiones propias) están en el Drive del equipo; verifica las huellas de LEEME 2.2.

Forma de trabajar: una rama por tarea (`git switch -c nadia/p4-ensamble`), commits pequeños en
español que digan qué y por qué, PR al `main` del fork, y lo revisa alguien distinto de quien lo
hizo. No se empuja directo a `main`. Cada sesión que no deje commit (grabar, probar en vivo,
ensayar) es una fila de bitácora con evidencia: una foto sin caras, una captura, un json o un
link.

Las grabaciones propias (JSON de `web/grabar.html`) van a la carpeta «propios» del Drive, porque
`datos/` no se sube. Hasta hoy hay dos sesiones piloto: p1 (Bernardo, 2026-11-27) y p2 (Nadia),
con YO, ADIOS, COMER y DORMIR; cada quien registró la suya en la bitácora.
Bernardo reportó el 2026-12-02 cuatro sesiones nuevas en el Drive (`p3t1` a `p3t4`):
23 glosas, 10 repeticiones por glosa. Las cuatro son de Bernardo (confirmado el 2026-12-02).
Ojo al importarlas: `importar_propios.py` toma el alias como persona, y Bernardo ya es `p1`; hay
que cambiar `alias` a `p1` en esos JSON, o la validación por persona contaría a Bernardo como dos
personas y los aciertos saldrían inflados. Falta pasar `revisar_sesion` y decidir qué importar (N2).
Todavía no cuentan como entrenamiento ni completan las 50 glosas previstas.

## Dónde estamos (para elegir qué atacar)

- Reconocimiento de palabras, persona nueva: top-1 0.309 en UAEMex 07–09 (P9,
  `resultados/p9_confirmacion.json`). P10 probó seis ideas más y ninguna pasó la regla
  (`resultados/p10_seleccion.json`): el modelo ya no es el cuello de botella.
- La página, **simulada** con fotos del dataset y cámara falsa, da 0.193 en modo «cuadros» y
  0.120 en tiempo real contra 0.309 sin la página (`resultados/simulacion_vivo.json`). Esa
  simulación es de antes de la regla nueva del segmentador (B6) y reutiliza 07–09. Lo que se
  pierde está en el **segmentador** (en modo «cuadros» corta ~65 % de las señas) y en los cortes
  corridos 1–2 cuadros.
- Con 43 glosas en vez de 249 la misma simulación da 0.315 («cuadros») y 0.166 (tiempo real)
  (`resultados/simulacion_vivo_vocabulario.json`): con cámara el problema es cortar, no elegir.
- Una revisión del 2026-12-02 (código, documentación y avatar) dejó las tareas N8–N13 y
  B8–B13 de abajo.
- Las personas 07–09 ya se usaron varias veces; el único número limpio que queda es la prueba
  final con las personas 10 y 11 (B1).

## Tareas

«Sube» es lo que estimó la auditoría que gana el proyecto.

### Nadia

| # | tarea | cómo | sube |
|---|---|---|---|
| N1 | Revisar el PR #1 | ✅ Hecho (comentario en el PR #1 y fila de bitácora) | evidencia |
| N2 | Dataset propio completo | Que p1, p2, p3 y al menos dos conocidos graben las 50 glosas × 10 con la demo pública (`web/grabar.html`). Pasar cada sesión por `revisar_sesion` antes de importarla con `importar_propios.py`. Llevar en la bitácora quién grabó qué | +0.4 |
| N3 | P4 sobre el ensamble de P9 | ✅ Hecho (2026-12-07), solo medición, con el dataset propio anterior (p1 y p2: 500 señas de 27 glosas, 9 sesiones; sin sesiones p4, sin la validación de T5 ni uaemex-10/11; los scripts fallan si llega una sesión p4 y los JSON guardan huellas y sesiones, con las que se comprueba que no entró la validación). `adaptar.py` adapta el ensamble como la página (PR #32, con prueba de paridad). **P4** (`resultados/p4_adaptacion_pagina.json`): entre sus glosas, 0.403 sin adaptar, 0.767 con 1 ejemplo por glosa y 0.902 con 5; con 1 ejemplo mejoran 32 de 50 celdas y empeoran 13. Adaptando con la otra persona, entre las glosas comunes, 0.38–0.43 → 0.72–0.75, pero las 4 glosas de p1 que p2 no grabó bajan de 0.200 a 0.125. **P1 con la receta de P9** (`resultados/p1_propios_p9.json`): con la otra persona al entrenar, p1 0.204 → 0.622 y p2 0.213 → 0.713 (35 de 50 celdas mejoran, ninguna empeora), solo en las glosas que la otra grabó; en las 4 que no, 0.200 → 0.225. Glosas: de la lista vigente de T5 (39) se cubren las 27 del dataset propio; las otras 12 solo están en la validación de T5 o en p4 (COMO-PREGUNTA no la tienen ni p2 ni p4). Las «43» eran la lista anterior: de ellas, 26 no las ha grabado nadie con webcam. `resultados/p4_ensamble_propios.json` (JavaScript, 3 dic) ya cubría P4 con 430 de las 500 señas (8 sesiones, sin p4). Los pliegues de UAEMex de P1 no se corrieron (dirían si entrenar con propios, que es receta) | +0.4 |
| N4 | Medición en vivo con personas | Seguir `docs/EVALUACION_HUMANA.md` con `web/evaluar.html`: al menos 3 señantes, 30 glosas antes de adaptar y las mismas 30 después, con alias estable y registro de cada «no sé». Entregar los JSON originales a Bernardo para cerrar B3 y resumirlos con `analizar_vivo.py` en `resultados/` | +0.3 |
| N5 | Evaluar el avatar | 5–10 personas en `web/evaluar_avatar.html`; resumir con `analizar_avatar.py` y reportar el % de acierto por tipo de clip | +0.2 |
| N6 | Centro de respaldo en el grabador | ✅ Hecho (PR #36). `web/grabar.js` tiene el mismo patrón del «último centro bueno» que se corrigió en `web/en_vivo.js` y `secuencias.js` (solo recordar un centro medido en hombros creíbles). Alinearlo y agregar su prueba | +0.1 |
| N7 | Entrenar con cortes corridos | ✅ Hecho (PR #31, P11): con cortes exactos no pasa la regla; con cortes corridos al calificar aguanta mejor (0.391 → 0.400, 5 de 6, evidencia débil). Falta que el equipo decida si la página lo usa | +0.3 |
| N8 | Qué señas confunde el modelo | ✅ `src/lsm/palabras/analizar_errores.py` → `resultados/errores_por_glosa.json`, con `tests/test_analizar_errores.py` y la sección N8 de `NOTAS_ESTUDIO.md`. Reproduce la confirmación de P9 (0.309 en 07–09). 30 glosas nunca se aciertan. La dificultad por glosa se repite en parte entre 01–06 y 07–09 (Spearman 0.45), pero la persona también pesa (07: 0.15, 05: 0.47). Los pares confundidos se parecen más que los demás en orientación y forma de la mano (AUC 0.75), luego lugar, manos y movimiento. Las partes de la cara se aciertan 0.08 contra 0.39 (exploratorio). En UAEMex 01–09: 8 pares de señas con fotos idénticas y glosas distintas, una copia parcial y dos carpetas con nombre de otra clase | +0.3 |
| N9 | Medir voz → señas | Esa mitad del traductor no tiene ningún número. 40 frases cotidianas con sus glosas esperadas en `tests/web/frases.test.mjs`; un script mide sobre `web/texto_a_glosas.js` el % de palabras con seña contra deletreadas → `resultados/cobertura_voz.json`. Corregir 2–3 huecos de lematización que salgan y reportar antes/después | +0.3 |
| N10 | Grabador sin etiquetas cruzadas | ✅ Hecho (PR #35): saltar y descartar esperan el reposo (reiniciar solo no bastaba) y cada cuadro guarda `t`. Además de N6: (a) «Saltar palabra» no reinicia el segmentador (`web/grabar.js`, función de saltar), así que una seña a medias se guarda con la glosa siguiente; reiniciarlo. (b) Guardar el tiempo `t` (ms) de cada cuadro en la sesión, para que el avatar pueda usar grabaciones propias a su ritmo real (documentarlo en `docs/FORMATOS.md`). Pruebas en `tests/web/grabar.test.mjs` | +0.2 |
| N11 | Correcciones que no se duplican | ✅ `web/adaptar.js`: `Adaptacion.reemplazar` cambia el ejemplo anterior de una ficha por el nuevo en un solo paso, y cada ejemplo recuerda su origen (`traducir` o `practica`). `web/senas.js` (`confirmar`) guarda el ejemplo en la ficha y lo reemplaza si se corrige otra vez. En `web/practicar.js`, «Reiniciar» solo olvida los ejemplos de la práctica (`olvidar("practica")`); el botón dice ahora «…olvidar lo que aprendió al practicar». Hay 3 pruebas en `tests/web/adaptar.test.mjs`, que fallan con 7 errores puestos a propósito | +0.2 |
| N12 | Avatar sin volteos ni manos congeladas | **Hecho en la rama `nadia/n12-avatar`** (PR pendiente). Lo pedido: volteos (`sin_volteos`, hasta 3 cuadros), huecos de hasta 6 cuadros rellenados girando la mano, dedos más abiertos (±25°) sin cruzarse (convergencia relativa ≤10°). Además, por el diagnóstico de HACER: la página une y suaviza las manos girando (slerp) en vez de punto por punto; la quiralidad se corrige reflejando por el plano de la palma (reflejar z dejaba los dedos hacia el pecho: la «mano caída»); el codo se desliza sin saltar; en UAEMex se elige la repetición más creíble; la mano no se mete en el antebrazo ajeno. Se probó y se quitó un límite al giro del antebrazo (empeoraba). Números en `resultados/revisar_animaciones_n12.json` (herramientas/medir_avatar.mjs). **Falta:** regenerar `animaciones.json` con todas las sesiones (incluida p4) y publicarlo | +0.3 |
| N13 | Tarjeta del modelo | `docs/TARJETA_MODELO.md`: uso previsto, datasets y licencias, cuántas personas, métricas (cada número con su json), límites (sin gramática, luz, personas de entrenamiento) y privacidad; enlazarla desde el README | +0.2 |
| N16 | Entrenar también con el CICESE | ✅ **Pasa** (P14, `resultados/p14_cicese.json`, protocolo fijado antes de entrenar). En la validación, que son las sesiones de T5 de p1 y p2 (220 señas), el top-1 sube 0.173 → 0.427: p1 +0.21, p2 +0.30, celdas 9↑ 3↓, p = 0.010. Casi todo es en las 5 glosas de T5 que trae el CICESE (0.28 → 0.87); en las otras 6 baja un poco (0.08 → 0.06) y en el dataset propio anterior también (0.208 → 0.186). La guarda de UAEMex 01–06 baja 0.011, dentro de la tolerancia de 0.012 que se corrigió antes de ver resultados: con la de 0.005 de la primera versión no habría pasado. La red sigue sin usar el movimiento. Falta reentrenar el modelo de la página con el CICESE y correr la prueba final (B1) al congelarlo | por definir |
| N15 | Que la red use el lugar y el movimiento | ✅ Probado, **no se adopta** (`resultados/p13_lugar_movimiento.json`, protocolo fijado antes en `experimentos/p13_lugar_movimiento.py`). Se probaron dos ideas, apagadas en el código. A: la nariz en la entrada y, por mano, la muñeca respecto a la nariz y su velocidad. B: tapar la forma de la mano al entrenar (25 %). En el dataset propio de webcam, A sube 0.208 → 0.228, pero solo en p2 (p1 baja); en celdas persona×glosa da 9↑ 2↓, p = 0.36. B sube a 0.220 (6↑ 5↓, p = 0.66). En UAEMex 01–06 las dos bajan: A −0.027 y B −0.019. Ninguna hace que la red use el movimiento: revolverlo sigue costando menos de 0.01. La base reproduce el modelo publicado en 97.8 % de las señas. Con la regla de UAEMex las ideas no ayudan; lo que falta es video con movimiento real de muchas personas (CICESE, T5) | +0.4 |
| N17 | Tabla para señalar | **Hecho en la rama `nadia/tabla-senalar`** (PR pendiente). `web/senalar.js` dice por glosa a dónde llega el dedo o hacia dónde apunta el índice. El clip da el ritmo y la forma, y la tabla el lugar. La corrección se calcula una vez por cuadro del clip y vale 0 en el primer y el último cuadro, así que las transiciones son las de antes y lo dibujado no cambia con los fps. Solo corrige clips de un origen con que se probó (el canal y los clips medidos uno por uno). Con peso 0 queda igual que main (medido en 270 glosas y con una huella guardada en las pruebas). Glosas: OREJAS, NARIZ, BOCA, OJOS, YO, TU, EL, ELLA (señala y toca la barbilla), ELLOS/ELLAS, USTEDES y NOSOTROS (arco sobre el pecho; las fotos de UAEMex solo dan el tiempo). La cabeza se revisa por piezas (paso 2a), con las medidas en `web/cuerpo.js`. Con los clips del canal, la punta queda a 1 mm (antes 40–187 mm de mediana) y OJOS a 11 mm; el índice se desvía de 0.4 a 7.3° de mediana (antes 68–97°). Letras sostenidas y glosas de control iguales. Números y límites en `docs/NOTAS_ESTUDIO.md`; se mide con `herramientas/medir_avatar.mjs`. **Falta:** el codo dentro del clip sube al tocar la cara y en NOSOTROS (hasta 2.9 m/s; paso 3 del plan); al empezar el arco de NOSOTROS la punta se separa hasta 1.3 cm; limpiar los cuadros 20–21 de ELLA; BOCA (UAEMex) y ELLA (propia) del `animaciones.json` publicado no se corrigen | por definir |
| N18 | Límites del avatar: la mano, cruces y largos de hueso | **Hecho en la rama `nadia/limites-avatar`** (PR pendiente). **La mano:** `web/limites.js` separa la mano respecto al antebrazo en giro (pronación 85° / supinación 90°), doblez hacia la palma o el dorso (75° / 65°) y doblez de lado (pulgar 20° / meñique 30°), con una sola regla continua. El giro se planea por clip con programación dinámica (720 °/s en el tiempo del clip) y, después de separar los cruces, se vuelve a planear con el antebrazo que de verdad se dibuja; en las transiciones la mano se pone respecto al antebrazo dibujado. Los dedos tienen rangos, 720 °/s y, en cuadros poco confiables, la forma de los vecinos. Letras, reposo y tabla para señalar quedan igual (letras: 0 mm de diferencia). **Cruces y largos:** `web/colision.js` es un solo modelo de choques con las piezas como se dibujan; el brazo y el antebrazo miden siempre lo mismo; cada clip y cada transición se resuelven una vez y se guardan; el codo es un ángulo en su círculo (sin brincos) y la separación no mueve la muñeca más de 10 cm. **Números (N17 → final, rescate):** brazos cuyo giro recorre más de 180°, 191 → 4; muñeca hacia el pulgar más allá del tope, 18 % → 0.2 % de los cuadros; glosas con algo atravesado más de 3 mm, 231 → 80; antebrazo encogido, 187 → 0; contacto conservado, 32 % → 48 %. **Revisión:** de 46 glosas con brincos de la mano o del codo a 5; al interrumpir, el primer cuadro es el último dibujado; las letras ya no cambian con los cuadros por segundo; la página carga en 0.65 s con la CPU frenada 4× (antes 2.9 s) y «reproducir» una frase ya no congela 1 s. Pruebas: `tests/web/limites.test.mjs`, `tests/web/mano_avatar.test.mjs` y `tests/web/cruces.test.mjs`. Números en `docs/NOTAS_ESTUDIO.md`; se mide con `herramientas/medir_mano.mjs` y `herramientas/medir_cruces.mjs`. **Falta:** el brazo estirado que cruza la panza (MAYO, TRACTOR) y los brazos cruzados frente a la cara (APRENDER, DEPORTE, CIEGO); UÑA, CUADERNO, GOMA y otras 3 glosas limpias en N17 ahora se cruzan; 52 glosas llegan al tope de 10 cm; la red final de la cabeza mueve hasta 10 mm en un cuadro (SECRETARIA); el codo va a más de 3 m/s en algunas transiciones desde el reposo; una glosa nueva tarda 0.12–0.5 s en prepararse con la CPU frenada (falta un Worker); revisar a ojo los topes | por definir |
| N19 | Entrenar también con el canal | ✅ Probado, **no pasa** (P15, `resultados/p15_canal.json`, protocolo fijado antes de entrenar): en la validación sube de 0.427 a 0.468 y las dos personas mejoran, la guarda de UAEMex se cumple (+0.004), pero solo 6 de 22 celdas cambian (p = 0.44). «No se demostró que ayude.» Diagnóstico: en el propio anterior 0.186 → 0.348. Para volver a probarlo hacen falta datos de validación nuevos. **Orden acordado: primero la N14 (manos confundidas: en 9 % de las señas del canal la mano derecha llega en el brazo izquierdo); si pasa, volver a probar el canal con validación nueva (N2)** | — |
| N22 | Curvas de error de la red de la página | **Hecho en la rama `nadia/n22-curvas-error`** (PR pendiente). `src/lsm/palabras/curvas_error.py` entrena cada miembro del ensamble por separado y anota el error y la pérdida al final de cada época, en entrenamiento (1000 señas fijas, sin aumento) y en la validación de T5 (p1 y p2, 220 señas); nada de la prueba final. La última época reproduce P14 (la misma glosa en las 220 señas). **Sin CICESE** (la red publicada): error de entrenamiento 0.022 y de validación 0.827. **Con CICESE**: 0.010 y 0.573. La validación queda plana desde la época 14–16 (más épocas no ayudan) y su pérdida sube mientras su error baja (se equivoca cada vez más segura). Curva de aprendizaje (10 %, 25 %, 50 % y 100 % de las señas): sin CICESE la validación casi no baja (0.886 → 0.827); con CICESE baja de 0.777 a 0.573. Diagnóstico con la regla del curso (9.3.3): sobreajuste, porque la validación pasa por mucho del doble del entrenamiento; lo que ayuda son datos de video de muchas personas. Gráfica en `resultados/curvas_error.svg` y números en `resultados/curvas_error.json` | por definir |
| N20 | Validación con el corpus22 | **Hecho en la rama `nadia/n20-corpus22-validacion`** (PR pendiente). El corpus de 22 señas de la Universidad de Guadalajara (Zenodo 23744039, CC BY 4.0; `docs/DATOS.md`, P6) entra a la validación: 5 personas más, 9 glosas, 687 señas (`importar_corpus22`). Con T5 son 7 personas, y los experimentos que vengan deciden con el top-1 macro por persona, para que las 360 señas de c22_01 no pesen más (`experimentos/validacion.py`: `es_validacion`, `comprobar_entrenamiento`, `resumir`). Nunca entrena ni sirve de examen. El modelo publicado, sin adaptar, da un macro de 0.338 en el corpus22 (de 0.239 a 0.413 por persona; `resultados/corpus22_validacion.json`) | por definir |

### Bernardo

| # | tarea | cómo | sube |
|---|---|---|---|
| B1 | Prueba final, personas 10 y 11 | **Reservada también (2026-12-06, acuerdo del equipo): la sesión de webcam `sesion_p4_2026-12-03-19-02.json` de Alexis (11 glosas de T5) no se usa para entrenar el reconocimiento ni para decidir nada hasta la prueba final; es la única persona de webcam que nunca se usó para decidir nada. Sus clips ya están en `modelos/animaciones.json` para el avatar: eso no toca el reconocimiento, pero no hay que importarla al dataset propio.** El script `p9_prueba_final.py` y su guardia están listos. **Se corre UNA sola vez, cuando el equipo congele el modelo** (después de B6 y N7); el número, con intervalo de confianza, va a la cabecera del README | +0.7 |
| B2 | Estadística de P8 honesta | ✅ Hecho: el README explica que Holm corrige las 23 comparaciones exploratorias y distingue el p crudo frente a P1 (`resultados/p8_holm.json`) | +0.3 |
| B3 | «No sé» de verdad | Umbral 0.30 exportado ✅ y publicado en la demo el 2026-12-02 (huella `70eae6361b4dde1a`, ya en `make modelos`). Falta que Bernardo reporte cobertura, top-1 y exactitud entre respuestas con los JSON reales de N4, sin elegir otro umbral con esas mismas sesiones | +0.4 |
| B4 | Docker reproducible | ✅ Hecho: `make modelos` y `make docker` funcionan desde un clon limpio | +0.4 |
| B5 | Documentación al día | ✅ README actualizado con P9/P10, simulación en vivo por modo, compresión float16 y comparación con trabajos publicados. Revisión contra exportador/lectores web y `grabar.js`/`importar_propios.py`: adaptación alineada con V y c del ensamble y JSON de sesión documentado en `docs/FORMATOS.md` | +0.5 |
| B6 | Mejorar el segmentador | Nueva regla de cortes adoptada: pasa el criterio exploratorio sobre puntos 01–06 y reduce fusiones 8→6 en 05–06. Falta comprobar la integración y el reconocimiento con cámara antes de cerrar B6 | +0.5 |
| B7 | Más cuadros por segundo | ✅ Comparación anterior/actual con cámara falsa en 07–09, 40 señas por persona (`resultados/b7_recortes.json`). Búsquedas −8.3 %, FPS −1.4 %, top-1 +3.3 pp y cobertura −3.3 pp: no pasa el criterio fijado y no justifica cambiar la regla | +0.2 |
| B8 | Docker que sirve la demo solo | Hoy `docker compose up --build` sin `make modelos` antes deja la página sin modelos; si el profesor lo corre así, «la demo no responde». Que `main.py` llame a `lsm.descargar_modelos` si faltan (copiar `src/` en el Dockerfile; el volumen de modelos no puede ser `:ro`) y `tests/test_main.py` que levante el servidor y pida `/web/` | +0.5 |
| B9 | Comprobar la demo pública | `src/lsm/revisar_demo.py` y `make revisar-demo`: pide cada página y los 5 modelos de la URL pública y compara tamaño y huella con `HUELLAS`. Correrlo después de cada `publicar-demo` y antes de T4 (fila de bitácora) | +0.3 |
| B10 | Documentación después del 2 de diciembre | ✅ Cifras de P5/P6/B7 contrastadas con JSON; README, LEEME y notas de estudio actualizados con simulación, B6, umbral 0.30 y cambios de la página. `tests/test_readme_numeros.py` revisa las cifras de Evaluación contra `resultados/`. PR pendiente de revisión | +0.4 |
| B11 | Segmentador después de un corte por tiempo | Tras cortar por `MAXIMO` con la mano arriba, `web/segmentador.js` empieza otra seña al cuadro siguiente: en `grabar.js` esa cola se guarda como muestra válida y en vivo se clasifica aparte. Exigir reposo antes de un nuevo inicio, con prueba en `tests/web/segmentador.test.mjs` | +0.2 |
| B12 ✅ | Avatar con grabaciones propias y giros suaves (hecha el 3 dic, PR de `b12-avatar-grabaciones-propias`: 36 glosas con movimiento propio y cuadros con mano encogida de 1159 a 643, `resultados/revisar_animaciones*.json`) | (a) Interpolar y suavizar las manos como giro de la palma (slerp) más ángulos de dedos, no como promedio de puntos (`remuestrear_en_tiempo`/`interpolar_faltantes` en `animaciones.py`, `suavizar`/`mezclarManos` en `web/avatar.js`): promediar puntos encoge la mano al girar. (b) Usar sesiones propias para sus glosas: `PRIORIDAD["propio"]` hoy es la más baja y la condición `None if es_iteso else CUADROS_UAEMEX` remuestrearía las propias como fotos (debe ser `dataset == "uaemex"`). Medir antes/después con `revisar_animaciones.py` | +0.4 |
| B13 | Curva de aprendizaje por personas | Con solo 01–06: dejar una fuera y entrenar con 1, 2, 3 y 5 personas (modelo chico de P9, menos épocas) → `resultados/curva_personas.json` y su gráfica. Respalda que el cuello de botella son los datos y justifica N2 | +0.4 |

### Los tres

| # | tarea | sube |
|---|---|---|
| T1 | Diapositivas (8–10, sin código), guion con tiempos para 8 y 12 min, y cada quien presenta una parte | +0.6 |
| T2 | Video de respaldo de la demo y ensayo completo en la computadora con la que se presenta | incluido en T1 |
| T3 | Cada quien contesta por escrito las preguntas de `NOTAS_ESTUDIO.md`. El profe va a preguntar sin código, p. ej. «deriva ∂L/∂h_{t−1} en la GRU» o «¿por qué en vivo da 0.193 y sin la página 0.309?» | defensa |
| T5 | **Lista cambiada el 2026-12-03 por acuerdo del equipo.** Cada quien graba las 39 palabras de la lista de `web/grabar.js` con `grabar.html`, al menos 5 repeticiones: las 27 que p1 y p2 ya grabaron (YO, ADIOS, COMER, DORMIR, MAMA, PAPA, HERMANO, ABUELO, los 12 meses y los 7 días) más SORDO, COMO-PREGUNTA, BUENOS-DIAS, BUENAS-TARDES, BUENAS-NOCHES, POR-FAVOR, GRACIAS, NOS-VEMOS, BONITO, ALTO, GORDO y DELGADO. HOLA se propuso pero el modelo no la tiene (el grabador la rechaza). A p1 y p2 les faltan esas 12; Alexis graba las 39. Subir los `.json` a «propios» del Drive (no al repo), una fila de bitácora por tanda. Por qué: en `resultados/p4_ensamble_propios.json` adaptar con la webcam de una persona sube a otra de 0.10 a 0.75–0.78 de top-1 en las glosas comunes; el límite es fotos→webcam, y con las mismas palabras de los tres se puede reentrenar y medir dejando una persona fuera. Simulación en vivo de 07–09 eligiendo solo entre las palabras de la lista, las dos listas con las mismas corridas de la página actual (`resultados/simulacion_vivo_vocabulario_t5.json`): lista nueva 0.518 Python, 0.392 fotos y 0.321 cámara; lista anterior 0.531, 0.403 y 0.284. En la nueva, 38 glosas son de UAEMex (COMO-PREGUNTA es de ITESO). Con ~37–42 señas por persona las diferencias quedan dentro del ruido: cambiar la lista no empeora el reconocimiento | modelo |
| T4 | PR de entrega al repo del curso: `estado = "entrega"`, `demo = "https://alexiscuevasheras.github.io/lsm-manos-demo/"`, `revisar.py` en ✅ y Docker construyendo | requisito |

Alexis revisa los PRs y publica la demo (`make publicar-demo`) cuando se mergea algo.

### Antes de entregar (riesgos de calificación)

- `proyecto.toml` sigue en `estado = "propuesta"` y `demo = ""`: en la entrega `revisar.py` fallaría (T4).
- Cada quien: confirmar que el correo de `git config user.email` está verificado en su cuenta de GitHub, o sus commits no cuentan como suyos.
- Toda sesión sin commit (grabar, probar en vivo, evaluar el avatar) necesita su fila de bitácora con evidencia sin caras.

Cada viernes revisamos la bitácora y los PRs abiertos y reajustamos el reparto si hace falta.

Avance B6 de Bernardo (2026-12-01): diagnóstico continuo reproducible en
`lsm.palabras.diagnostico_cortes`, con resultados en `resultados/diagnostico_cortes.json`.
Cuenta omisiones, fragmentaciones y fusiones entre clips, y errores de bordes para
parejas uno a uno. No requiere fotos: usa los puntos NPZ de 01–06. La comparación
0.3/0.5 reduce omisiones pero aumenta fragmentaciones; no se adopta otra regla.
El 2026-12-02 se amplió la búsqueda a doce reglas con 01–04 para seleccionar y
05–06 para comprobar sin reajuste. Se eligió `subir: 1.1`, inicio fuerte
0.6, `bajar: 1.15` y cierre de cinco cuadros. Bajó el costo estructural 180→154
en 01–04 y 105→88 en 05–06, con fusiones 30→28 y 8→6, respectivamente. Se
adoptó en `web/segmentador.js`. Sigue pendiente comprobar reconocimiento y cámara;
este ensayo con pausas artificiales y personas reutilizadas no cierra B6 por sí solo.

B6: preparación de cámara del 2026-12-07 en `docs/B6_CAMARA.md`:
`web/b6.html` guarda puntos continuos y referencias por intento; el comparador
`herramientas/comparar_b6.mjs` reproduce las reglas anterior/actual sobre los mismos
cuadros con modelo fijo. Resultado de la primera captura real a continuación; no está cerrada.

Captura real p1 recibida el 2026-12-07: 20 intentos, sin errores de captura
registrados. La comparación baja el costo de conteos 35→32 y salidas extra
individuales 28→25; las dos reglas dan 0/20 secuencias totalmente correctas.
Pasa el criterio de conteos de integración; falta revisar límites independientes
y otras personas para cerrar B6. Evidencia: `resultados/b6_camara_p1_20261207.json`.
