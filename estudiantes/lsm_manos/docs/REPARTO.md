# Reparto del trabajo (propuesta del 2026-11-29; ajústenla entre los tres)

## Por qué urge

El profesor califica a cada quien por su evidencia: sus commits, con su propia cuenta de GitHub,
y sus filas de `BITACORA.md`. Hoy los 64 commits de la carpeta son de Alexis, y Nadia y Bernardo
no tienen ninguno ni filas en la bitácora. Una auditoría simulada de «profe estricto» estimó ≈0–3
para quien no tenga evidencia. Por eso todo lo de abajo es de Nadia y Bernardo, y Alexis revisa.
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
| B3 | «No sé» de verdad | Hoy el umbral exportado es 0 y nunca dice «no sé». Elegir un umbral de operación con la curva de `p5_no_se_pagina.json` (0.2 responde al ~37 % y acierta el ~38 %), exportarlo y documentarlo; o quitar la promesa del README y del toml | +0.4 |
| B4 | Docker reproducible | Un `make modelos` que baje los 5 modelos de la demo pública y verifique sha256; así `docker compose up --build` funciona en un clon limpio sin el Drive | +0.4 |
| B5 | Documentación al día | README: 280 glosas (no 285), mencionar P7 y P8, comparar contra el estado del arte y contra 3 GRU base (0.175), no contra una sola. Borrar `animacion_sintetica.py`, que nadie usa | +0.5 |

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
