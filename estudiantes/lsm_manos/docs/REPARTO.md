# Reparto del trabajo (actualizado el 2026-12-01; ajústenlo entre los tres)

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
- La página en vivo, simulada con fotos del dataset, da 0.193 contra 0.309 sin la página
  (`resultados/simulacion_vivo.json`). Lo que se pierde está en el **segmentador**, que solo corta
  ~65 % de las señas, y en los cortes corridos 1–2 cuadros. Ahí está la mejora más grande.
- Las personas 07–09 ya se usaron varias veces; el único número limpio que queda es la prueba
  final con las personas 10 y 11 (B1).

## Tareas

«Sube» es lo que estimó la auditoría que gana el proyecto.

### Nadia

| # | tarea | cómo | sube |
|---|---|---|---|
| N1 | Revisar el PR #1 | ✅ Hecho (comentario en el PR #1 y fila de bitácora) | evidencia |
| N2 | Dataset propio completo | Que p1, p2, p3 y al menos dos conocidos graben las 50 glosas × 10 con la demo pública (`web/grabar.html`). Pasar cada sesión por `revisar_sesion` antes de importarla con `importar_propios.py`. Llevar en la bitácora quién grabó qué | +0.4 |
| N3 | P4 sobre el ensamble de P9 | Alinear `src/lsm/palabras/adaptar.py` con lo que adapta la página (`web/adaptar.js` adapta el ensamble, no una GRU) y correr `p4_adaptacion.py` con las 50 glosas. Repetir también P1 con propios con el modelo de P9 | +0.4 |
| N4 | Medición en vivo con personas | Seguir `docs/EVALUACION_HUMANA.md` con `web/evaluar.html`: al menos 3 señantes, 30 glosas antes de adaptar y las mismas 30 después, con alias estable y registro de cada «no sé». Entregar los JSON originales a Bernardo para cerrar B3 y resumirlos con `analizar_vivo.py` en `resultados/` | +0.3 |
| N5 | Evaluar el avatar | 5–10 personas en `web/evaluar_avatar.html`; resumir con `analizar_avatar.py` y reportar el % de acierto por tipo de clip | +0.2 |
| N6 | Centro de respaldo en el grabador | `web/grabar.js` tiene el mismo patrón del «último centro bueno» que se corrigió en `web/en_vivo.js` y `secuencias.js` (solo recordar un centro medido en hombros creíbles). Alinearlo y agregar su prueba | +0.1 |
| N7 | Entrenar con cortes corridos | La simulación muestra que correr 1–2 cuadros el inicio o el fin de una seña cuesta ~5 puntos. Probar un aumento que desplace los cortes ±2 cuadros al entrenar, eligiendo solo con 01–06 como en P10 | +0.3 |

### Bernardo

| # | tarea | cómo | sube |
|---|---|---|---|
| B1 | Prueba final, personas 10 y 11 | El script `p9_prueba_final.py` y su guardia están listos. **Se corre UNA sola vez, cuando el equipo congele el modelo** (después de B6 y N7); el número, con intervalo de confianza, va a la cabecera del README | +0.7 |
| B2 | Estadística de P8 honesta | ✅ Hecho: el README explica que Holm corrige las 23 comparaciones exploratorias y distingue el p crudo frente a P1 (`resultados/p8_holm.json`) | +0.3 |
| B3 | «No sé» de verdad | Umbral 0.30 exportado ✅ y publicado en la demo el 2026-12-02 (huella `70eae6361b4dde1a`, ya en `make modelos`). Falta que Bernardo reporte cobertura, top-1 y exactitud entre respuestas con los JSON reales de N4, sin elegir otro umbral con esas mismas sesiones | +0.4 |
| B4 | Docker reproducible | ✅ Hecho: `make modelos` y `make docker` funcionan desde un clon limpio | +0.4 |
| B5 | Documentación al día | ✅ README actualizado con P9/P10, simulación en vivo por modo, compresión float16 y comparación con trabajos publicados. Revisión contra exportador/lectores web y `grabar.js`/`importar_propios.py`: adaptación alineada con V y c del ensamble y JSON de sesión documentado en `docs/FORMATOS.md` | +0.5 |
| B6 | Mejorar el segmentador | Nueva regla de cortes adoptada: pasa el criterio exploratorio sobre puntos 01–06 y reduce fusiones 8→6 en 05–06. Falta comprobar la integración y el reconocimiento con cámara antes de cerrar B6 | +0.5 |
| B7 | Más cuadros por segundo | ✅ Comparación anterior/actual con cámara falsa en 07–09, 40 señas por persona (`resultados/b7_recortes.json`). Búsquedas −8.3 %, FPS −1.4 %, top-1 +3.3 pp y cobertura −3.3 pp: no pasa el criterio fijado y no justifica cambiar la regla | +0.2 |

### Los tres

| # | tarea | sube |
|---|---|---|
| T1 | Diapositivas (8–10, sin código), guion con tiempos para 8 y 12 min, y cada quien presenta una parte | +0.6 |
| T2 | Video de respaldo de la demo y ensayo completo en la computadora con la que se presenta | incluido en T1 |
| T3 | Cada quien contesta por escrito las preguntas de `NOTAS_ESTUDIO.md`. El profe va a preguntar sin código, p. ej. «deriva ∂L/∂h_{t−1} en la GRU» o «¿por qué en vivo da 0.193 y sin la página 0.309?» | defensa |
| T4 | PR de entrega al repo del curso: `estado = "entrega"`, `demo = "https://alexiscuevasheras.github.io/lsm-manos-demo/"`, `revisar.py` en ✅ y Docker construyendo | requisito |

Alexis revisa los PRs y publica la demo (`make publicar-demo`) cuando se mergea algo.

Cada viernes revisamos la bitácora y los PRs abiertos y reajustamos el reparto si hace falta.

Avance B6 de Bernardo (2026-12-01): diagnóstico continuo reproducible en
`lsm.palabras.diagnostico_cortes`, con resultados en `resultados/diagnostico_cortes.json`.
Cuenta omisiones, fragmentaciones y fusiones entre clips, y errores de bordes para
parejas uno a uno. No requiere fotos: usa los puntos NPZ de 01–06. La comparación
0.3/0.5 reduce omisiones pero aumenta fragmentaciones; no se adopta otra regla.
El 2026-12-02 se añadió una selección de ocho reglas con 01–04 y una comprobación
sin reajuste en 05–06. La candidata redujo omisiones y fragmentaciones, pero aumentó
fusiones 8→9 en la comprobación, así que se rechazó y `web/segmentador.js` no cambió.
Una búsqueda ampliada encontró después una regla con `subir: 1.1`, inicio fuerte
0.6, `bajar: 1.15` y cierre de cinco cuadros. Bajó el costo estructural 180→154
en 01–04 y 105→88 en 05–06, con fusiones 30→28 y 8→6, respectivamente. Se
adoptó en `web/segmentador.js`. Sigue pendiente comprobar reconocimiento y cámara;
este ensayo con pausas artificiales y personas reutilizadas no cierra B6 por sí solo.
