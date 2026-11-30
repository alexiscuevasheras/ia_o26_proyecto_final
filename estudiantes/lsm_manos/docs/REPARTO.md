# Reparto del trabajo (propuesta del 2026-11-29; ajústenla entre los tres)

## Por qué urge

El profesor califica a cada quien por su evidencia: sus commits, con su propia cuenta de GitHub,
y sus filas de `BITACORA.md`. Nadia ya tiene commits y filas integrados; Bernardo tiene trabajo
en su rama local, pendiente de integrar mediante PR. Por eso todo lo de abajo requiere evidencia
propia y revisión de Alexis.
No se vale nada retroactivo: las fechas de git se ven. Lo que cuenta es el trabajo de aquí en
adelante.

## Cómo empezar (una sola vez)

1. Acepta la invitación de colaborador del fork (llegó a tu correo de GitHub).
2. Clona el repo, entra a `estudiantes/lsm_manos/` y lee `LEEME.txt`, que tiene todo el contexto.
3. Revisa que git use el correo de tu cuenta: `git config user.email`. Si no, tus commits no
   cuentan como tuyos.
4. `make entorno && make pruebas` y `node --test tests/web/*.test.mjs`: todo debe pasar.
5. Datos y modelos: pide acceso a la carpeta de Drive y verifica las huellas sha256 de LEEME 2.2.
   `palabras.json` cambió de formato en el PR #1; si tu copia es vieja, reexpórtala.

Forma de trabajar: una rama por tarea (`git switch -c nadia/dataset-propio`), commits pequeños en
español que digan qué y por qué, PR al `main` del fork, y lo revisa alguien distinto de quien lo
hizo. Cada sesión que no deje commit (grabar, probar en vivo, ensayar) es una fila de bitácora con
evidencia: una foto sin caras, una captura, un json o un link.

## Trabajo de datos que no aparece en Git

El viernes 2026-11-27 Bernardo grabó la sesión propia p1 con YO, ADIOS, COMER y DORMIR y añadió
el JSON a los datos compartidos en Drive. Es una aportación al conjunto usado en el piloto de P1
y P4 junto con la sesión p2 de Nadia. El JSON y los archivos derivados de `datos/` no se suben al
repo: esa carpeta está ignorada y el equipo comparte los datos por Drive. Por ello los commits de
Bernardo documentan código y avances, pero no contienen el archivo de su grabación. Los resultados
del piloto sí están versionados; Nadia registró la ejecución de P1 y P4 en `BITACORA.md`. Para
dejar evidencia individual de la grabación sin publicar los datos, Bernardo añadió una fila a la
bitácora con el PR #2 como evidencia pública indirecta; conviene complementarla con un enlace
verificable al registro privado de Drive.

## Tareas

Cada fila es independiente. «Sube» es lo que estimó la auditoría que gana el proyecto.

### Nadia (propuesta)

| # | tarea | cómo | sube |
|---|---|---|---|
| N1 | Revisar y aprobar el PR #1 | Leer el diff, correr las pruebas, probar la demo y dejar comentarios en GitHub | evidencia |
| N2 | Dataset propio | Grabar con `web/grabar.html` las glosas de `vocabulario.csv` (sin caras: solo se guardan puntos), los tres y algún conocido; importarlas con `importar_propios.py` | +0.4 |
| N3 | P4 sobre el ensamble | Correr `p4_adaptacion.py` con lo grabado. Ojo: hoy `src/lsm/palabras/adaptar.py` adapta una sola GRU y la página adapta el ensamble; hay que alinearlos para medir lo que de verdad hace el producto | +0.4 |
| N4 | Medición en vivo | Seguir `docs/EVALUACION_HUMANA.md`: 20 señas por persona frente a la cámara en la demo pública, anotar aciertos y guardar el json en `resultados/` | +0.3 |
| N5 | Evaluar el avatar | 5–10 personas ven clips en `voz.html` y dicen qué seña creen ver; reportar el % de acierto | +0.2 |

### Bernardo (propuesta)

| # | tarea | cómo | sube |
|---|---|---|---|
| B1 | Prueba final, personas 10 y 11 | Escribir `p9_prueba_final.py`: el ensamble de P8 (solo UAEMex) y el modelo de la página sobre las personas 10 y 11, y la red de letras sobre los participantes 18 y 20 de D1, con intervalo de confianza. **Se corre UNA sola vez y solo cuando el equipo decida que el modelo es el final**; ese número va a la cabecera del README | +0.7 |
| B2 | Estadística de P8 honesta | Aplicar corrección de Holm a las pruebas de Wilcoxon de `p8_mejoras.json`, declarar P8 como exploratorio y corregir que «cada paso pasó p < 0.05»: apagar cuadros con 3 semillas dio p = 0.074 y leer al revés dio p = 0.74 | +0.3 |
| B3 | «No sé» de verdad | El umbral operativo es 0.30; en P5 calibrado responde al 42 % y acierta el 55 % de lo respondido. Falta validarlo en vivo y regenerar el modelo exportado con ese umbral | +0.4 |
| B4 | Docker reproducible | Hecho: `make modelos` baja y verifica los cinco modelos públicos sin entorno virtual; `make docker` levanta Compose. Probado el 2026-11-30 desde una copia limpia, con respuestas HTTP de páginas y modelos | +0.4 |
| B5 | Documentación al día | README: 280 glosas (no 285), mencionar P7 y P8, comparar contra el estado del arte y contra 3 GRU base (0.175), no contra una sola. Borrar `animacion_sintetica.py`, que nadie usa | +0.5 |

Avance local de Bernardo (sin commit): B1 tiene script y guardia de ejecución, pero no se ha
corrido la prueba reservada; B2 tiene el análisis Holm (23 comparaciones, ninguna significativa
tras el ajuste); B3 tiene un umbral operativo exploratorio de 0.30; B4 descargó y verificó los
cinco archivos públicos en esta computadora; B5 tiene correcciones parciales del README. Faltan
las mediciones finales, validar en vivo y completar el resto de B5.

### Los tres

| # | tarea | sube |
|---|---|---|
| T1 | Diapositivas (8–10, sin código), guion con tiempos para 8 y 12 min, y cada quien presenta una parte | +0.6 |
| T2 | Video de respaldo de la demo, por si fallan la cámara o el wifi | incluido en T1 |
| T3 | Cada quien contesta por escrito las preguntas de `NOTAS_ESTUDIO.md`. El profe va a preguntar sin código, p. ej. «deriva ∂L/∂h_{t−1} en la GRU» o «¿por qué el modelo de la página da 0.229 y no 0.276?» | defensa |
| T4 | PR de entrega al repo del curso: `estado = "entrega"`, `demo = "https://alexiscuevasheras.github.io/lsm-manos-demo/"`, `revisar.py` en ✅ y Docker construyendo | requisito |

Alexis: revisa los PRs, publica la demo (`make publicar-demo`) cuando se mergee algo y actualiza
Drive.

Cada viernes contamos commits y filas de bitácora por persona; si el trabajo se vuelve a
concentrar, se reparte de nuevo.
