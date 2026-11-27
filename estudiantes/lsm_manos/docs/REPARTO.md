# Reparto del trabajo (propuesta, a ajustar entre los tres)

Actualizado el 2026-11-27. El alcance actual es el traductor bidireccional de palabras y
letras, con GRU, adaptación y avatar. Para el contexto técnico consultar `../LEEME.txt` y el
README. Los responsables generales de las áreas siguen por acordar entre los tres; los
avances registrados abajo no asignan unilateralmente tareas nuevas.

## Cómo empezar

1. Mándale a Alexis tu usuario de GitHub para que te agregue como colaborador del fork.
2. Clona el repo y entra a la carpeta del proyecto:

   ```bash
   git clone https://github.com/alexiscuevasheras/ia_o26_proyecto_final.git
   cd ia_o26_proyecto_final/estudiantes/lsm_manos
   ```

3. Crea el entorno y corre las pruebas (necesitas Python 3.12 o más nuevo y Node para la prueba
   de paridad con JavaScript). `make entorno` instala PyTorch y MediaPipe, que pesan bastante;
   solo se usan para comprobar gradientes y extraer puntos, la red no los usa.

   ```bash
   make entorno
   make pruebas   # deben pasar todas
   ```

4. Los datos no van en git. Pídele a Alexis por Drive el paquete completo descrito en
   `../LEEME.txt`: los puntos D1, UAEMex e ITESO van en `datos/`; los modelos de letras,
   palabras, animaciones y los dos detectores de MediaPipe van en `modelos/`.
5. Lee, en este orden: `README.md`, `docs/DATOS.md`, `docs/NOTAS_ESTUDIO.md` y este archivo.
6. Tu primer commit: agrega tu login a `equipo` en `proyecto.toml` y escribe tus respuestas a
   las preguntas de `NOTAS_ESTUDIO.md` (hitos 1 a 3). Son lo que nos pueden preguntar en el examen.

Forma de trabajar: una rama por tarea (`git checkout -b nadia/demo-camara`), commits pequeños en
español, pull request a `main` del fork, y lo revisa alguien distinto de quien lo hizo. Solo se
toca `estudiantes/lsm_manos/`. Nunca se suben `datos/`, `modelos/`, fotos ni caras.

## Áreas

| área | responsable | suplente | piezas |
|---|---|---|---|
| A · Red y experimentos | por definir | por definir | `src/redneuronal/`, `src/lsm/entrenar.py`, experimentos de letras y palabras (E1–E3, E8, P1–P6) |
| B · Datos y evaluación | por definir | por definir | `src/lsm/landmarks.py`, `features.py`, `datos.py`, `evaluar.py`, `palabras/`, sesiones propias |
| C · Demo y entrega | por definir | por definir | `web/` (cámara, pantallas, activaciones), Docker, hosting, guion de la presentación |

Rotación obligatoria: cada quien toca al menos una pieza fuera de su área.

## Interfaces entre piezas

- **B → A:** `datos/landmarks_d1.csv`, una fila por foto: `ruta, grupo, particion, letra,
  participante, codigo, n, detectada, lateralidad, confianza, ancho, alto` y los 63 números
  `x0, y0, z0, …, x20, y20, z20`. `entrenar.cargar_landmarks` lo lee y
  `features.vector_entrada` lo convierte en `X` (60 columnas).
- **A → C:** `modelos/pesos.json` con `anchos`, `activaciones`, `letras`, `W`, `b` (float32) y
  `features` (las opciones con que se entrenó). Se genera con
  `PYTHONPATH=src .venv/bin/python -m lsm.exportar pesos modelos/pesos.json`.
- **A y B → C:** `web/fixtures/paridad.json`: entradas y salidas de Python para que `features.js`
  y `red.js` den lo mismo (lo comprueba `make pruebas`).

## Avances comprobados

La base previa incluye la red densa y la GRU en NumPy, las features y sus versiones JavaScript,
la demo bidireccional, el grabador y los resultados E1–E3, E8, P1–P3, P5 y P6.

Avance de Bernardo (`Berny-mk`), con apoyo del asistente en código y revisión:

- Entorno preparado, datos/modelos locales organizados y verificados; 65 pruebas Python y
  24 JavaScript aprobadas en la última ejecución.
- Corrección del descarte y reanudación en `web/grabar.js`, dos pruebas nuevas y ejecución
  de toda la suite JavaScript desde `make pruebas`.
- Login incorporado a `proyecto.toml` y respuestas de repaso de los hitos 1–3 preparadas en
  `NOTAS_ESTUDIO.md`. Falta explicarlas sin apoyo como pide el ejercicio.
- Prueba con cámara y sesión piloto de `YO`, `ADIOS`, `COMER` y `DORMIR`. Formato y conversión
  revisados. Una muestra de `COMER` tiene detección insuficiente y debe excluirse antes de
  entrenar; el original no se modificó. No hay evaluación lingüística ni nuevos resultados
  de entrenamiento con esta sesión.

## Próximos pasos

| trabajo | participación prevista / estado |
|---|---|
| Depurar la sesión piloto, conservando el original | Bernardo; pendiente excluir la muestra corta y verificar las señas |
| Grabar las mismas glosas con otro alias estable | Nadia; pendiente según el plan del equipo, sin sesión disponible en esta copia |
| Reunir sesiones en Drive y descargar a `datos/propios/` | Equipo; acordar carpeta compartida, conservar originales y separar copias revisadas |
| Importar las sesiones revisadas y ejecutar P1/P4; recalibrar y exportar | Responsable por acordar; todavía no ejecutado con los datos propios |
| Elegir y congelar el modelo; evaluar la prueba reservada una vez | Equipo; UAEMex 10/11 y D1 18/20 siguen reservados |
| Evaluar la inteligibilidad del avatar con señantes | Responsable por acordar; protocolo en `EVALUACION_HUMANA.md`, sin resultados registrados |
| Matrices de confusión y análisis de errores | Responsable por acordar; usar validación para el diagnóstico |
| Revisar el criterio de «no sé» | Responsable por acordar; P5 actualmente elige umbral cero |
| Probar Docker y preparar demo/hosting y presentación | Responsable por acordar; Docker y publicación sin verificar |
| Completar logins, bitácora con evidencia y PR de propuesta | Cada integrante agrega su login; el equipo abre el PR y confirma autorización para tres personas |

El aporte actual de Bernardo cubre demo y datos. La distribución completa se acuerda entre
los tres; se mantiene la rotación entre áreas. Antes de abrir un PR, correr `make pruebas`
y `python3 ../../herramientas/revisar.py .` desde la carpeta del proyecto. El revisor aún
rechaza el marcador `usuario-a` en `proyecto.toml`.

Las grabaciones se comparten por Drive, no por GitHub. Solo se versionan código, documentación
y resultados permitidos. No forzar la inclusión de `datos/` o `modelos/` con `git add -f`.

Revisar cada viernes la distribución de commits y evidencia. La bitácora registra trabajo
que no queda documentado por los commits, sin inventar resultados ni atribuir trabajo ajeno.
