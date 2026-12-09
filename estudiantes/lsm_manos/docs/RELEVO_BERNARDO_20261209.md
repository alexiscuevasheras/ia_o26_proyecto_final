# Relevo: avances, pendientes y cómo continuarlos

Fecha: 9 de diciembre de 2026. Referencia revisada: `origin/main` en `d38a027`.
Este documento es una fotografía del estado comprobado en esa fecha; consultar
`REPARTO.md`, los resultados y los PR si hubo avances posteriores.

## 1. Lo que llevamos

### Proyecto y modelo

- El traductor tiene señas → texto, adaptación mediante correcciones y voz/texto
  → señas con avatar. La inferencia de palabras corre en el navegador.
- El modelo N25 de Nadia ya se integró a main mediante el PR #86. Usa la receta A
  de P18 más p5–p9; incluye los datos propios de p1/p2 y otros datos descritos en
  `resultados/n25_modelo_pagina.json`. Tiene 280 glosas, seis GRU, tres TCN y una
  cabeza lineal; umbral 0.3 y temperatura 1.1514005691509106.
- El archivo recibido en `/Users/bernardo/Desktop/palabras.json` se comprobó y
  **ya está copiado a `modelos/palabras.json` en la computadora de Bernardo**.
  Coincide exactamente con el artefacto N25 registrado en main:

  ```text
  Tamaño: 6,371,969 bytes
  SHA-256: 63bfee09bb5b1e9c54728525fb0df7a4297cdc6f779938a1adf963f88a6e90a2
  ```

- Se comprobó que el lector JavaScript lo descompacta y ejecuta predicciones
  finitas y normalizadas. Es una comprobación de funcionamiento, no una nueva
  medición de exactitud con cámara.
- El modelo P9 anterior se conservó en `datos/respaldos_modelos/`. El original del
  Escritorio permanece intacto. Los modelos y datos locales no se suben a Git.
- La falta del modelo ya no bloquea el trabajo local. Instalarlo localmente no
  demuestra que la demo pública ya lo esté sirviendo.

### Trabajo de Bernardo

| Tarea | Estado comprobado |
|---|---|
| B2 | Estadística de P8 y aclaración de Holm documentadas. |
| B4 y B8 | Docker y descarga/verificación automática de modelos implementados y probados; repetir comprobación final si cambia la publicación. |
| B5 y B10 | Documentación y verificaciones de cifras trabajadas; las nuevas mediciones todavía deben incorporarse cuando existan. |
| B7 | Comparación realizada: no pasó la regla de mejora y no se adoptó. |
| B11 | Tras un corte por máximo se exige reposo antes de aceptar otra seña. |
| B12 | Prioridad de grabaciones propias y mejoras de interpolación del avatar trabajadas e integradas. |
| B13 | Curva exploratoria por número de personas generada; no equivale al rendimiento del ensamble final. |
| T3 | Respuestas escritas preparadas en `T3_BERNARDO.md` y `NOTAS_ESTUDIO.md`; falta ensayo oral. |
| T5 | Última revisión registrada de p1: 38/39 glosas y 380 repeticiones; falta COMO-PREGUNTA. |

### B6: diagnóstico y preparación de cámara

Se analizaron los 20 intentos existentes de p1. Con el P9 anterior:

| Medida | Producción con B11 | Candidato: ausencia sostenida de 200 ms |
|---|---:|---:|
| Extras individuales | 20 | 9 |
| Parejas con cantidad incorrecta | 4 | 2 |
| Intentos abiertos al terminar | 3 | 4 |
| Costo de conteos | 27 | 15 |
| Secuencias exactas | 0/20 | 0/20 |

El candidato **no pasó la regla previa** porque aumentó los intentos abiertos;
no está activado en producción. Los ensayos de máximo temporal y veto con Pose
tampoco mejoraron los conteos. No atribuir estos resultados al nuevo N25.

La revisión del intento 20 encontró dos cierres y un tercer inicio provocado por
una detección de mano de un solo cuadro cerca del final. El candidato acabó
con dos de cinco cuadros de reposo contados. Sin video u observación no se puede
decidir si esa detección fue un gesto real o un falso positivo.

Ya existe lo necesario para la próxima captura:

- `web/b6.html`: marcas de inicio y fin por un observador, con el mismo reloj
  de los puntos; las anulaciones se conservan.
- `herramientas/revisar_captura_b6.mjs`: revisión de reloj, puntos, márgenes,
  huecos y colas, sin usar el modelo de palabras.
- La captura antigua se conserva sin marcas añadidas retrospectivamente.
- Instrucciones: `B6_OBSERVADOR.md`; diagnóstico: `B6_INTENTO20.md`.

Los PR #90, #91, #92 y #93 ya están integrados. La última suite de las mejoras
del observador pasó: 446 pruebas Python y 263 JavaScript, con omisiones y TODO
existentes identificados. Esto no sustituye una prueba física con cámara.

## 2. Qué falta y de quién depende

| Pendiente | Qué falta | Quién interviene / dependencia |
|---|---|---|
| B6 | Captura observada, comparación con N25 y confirmación con otras personas; decidir si hay una mejora que pase la regla. | Bernardo hace señas, otra persona marca los límites; después se analizan los archivos. |
| B3 / N4 | Evaluación en vivo completa: al menos tres señantes, las mismas 30 glosas antes y después de adaptar, más las frases del protocolo. | N4 está asignada a Nadia; Bernardo recibe y analiza los JSON. No figura terminada en main. |
| B9 | Publicar o comprobar la demo con el N25 y las páginas actuales. | Alexis coordina la publicación; Bernardo verifica recursos y huellas. El estado público debe medirse de nuevo. |
| B1 | Prueba final única del modelo congelado. | Acuerdo del equipo, modelo publicado, cierre de decisiones y archivos reservados preparados. No ejecutar todavía por rutina. |
| T5 de Bernardo | Grabar COMO-PREGUNTA, al menos cinco repeticiones, revisar y compartir. | Bernardo; no requiere esperar a N4. |
| T3 de Bernardo | Ensayar sin leer el código y explicar sus decisiones y resultados. | Bernardo; no requiere cámara ni modelo. |
| T1 / T2 | Repartir presentación, preparar diapositivas y tiempos; ensayo completo y video de respaldo. | Los tres. |
| T4 | Preparar la entrega al curso y comprobar sus requisitos. | El equipo; el PR al curso lo abre el equipo según LEEME. |

Otros pendientes generales que REPARTO aún lista: evaluación humana del avatar
(N5), medición de cobertura de voz → señas (N9) y tarjeta del modelo (N13).
La decisión de usar entrenamiento con cortes corridos (N7) corresponde al equipo.
Al revisar este documento solo seguía abierto el PR #44, de N14: hay que revisar
su versión actual; no confundir un experimento rechazado con una mejora adoptada.

Hay texto histórico desactualizado en algunas filas de REPARTO: por ejemplo B9
todavía habla de esperar N16. **La referencia vigente de descarga es N25**,
con la huella de arriba. No volver a buscar N16 para instalar el modelo actual.

## 3. Cómo hacer lo que falta

### Preparar la carpeta y el servidor local

```bash
cd /Users/bernardo/Downloads/ITAM/Intro_IA/Final/ia_o26_proyecto_final/estudiantes/lsm_manos
shasum -a 256 modelos/palabras.json
python3 -m http.server 8000 --bind 127.0.0.1
```

Si ya existe un servidor en el puerto 8000, usarlo sin iniciar otro. Recargar las
páginas abiertas para que vuelvan a cargar el modelo actualizado.

| Uso | Página |
|---|---|
| Probar reconocimiento con N25 | http://localhost:8000/web/ |
| Capturar puntos y límites B6 | http://localhost:8000/web/b6.html |
| Registrar resultados N4/B3 | http://localhost:8000/web/evaluar.html |
| Grabar dataset T5 | http://localhost:8000/web/grabar.html |
| Evaluar avatar | http://localhost:8000/web/evaluar_avatar.html |

### B6: prueba observada y comparación

1. Abrir B6 con alias p1. Mantener manos y torso visibles.
2. Tener otra persona que observe. Activar la opción del observador y usar un
   alias como obs1, sin nombre real. Si se graba solo, el archivo tendrá puntos
   pero no resolverá la falta de límites observados.
3. Completar el plan de 20 intentos: BUENOS-DIAS, GORDO y ALTO cinco veces cada
   una; después cinco parejas BUENOS-DIAS → ALTO.
4. Iniciar cada intento con dos segundos de reposo. El observador marca inicio
   y fin de cada seña: dos marcas por individual y cuatro por pareja.
5. En una pareja, bajar las manos entre las dos señas. Al acabar, dejar dos
   segundos de reposo antes de terminar el intento. Conservar los intentos
   fallidos y los avisos; no repetir para quedarse solo con los mejores.
6. Descargar el JSON y ponerlo en `datos/evaluaciones/B6/`. Compartirlo en
   `evaluaciones/B6` del Drive privado del equipo.
7. Revisar sin pesos y después comparar con el N25 instalado:

   ```bash
   node herramientas/revisar_captura_b6.mjs \
     datos/evaluaciones/B6/archivo_nuevo.json \
     > resultados/b6_revision_nueva.json

   node herramientas/comparar_b6.mjs \
     datos/evaluaciones/B6/archivo_nuevo.json modelos/palabras.json \
     > resultados/b6_n25_produccion.json

   node herramientas/comparar_b6.mjs \
     datos/evaluaciones/B6/archivo_nuevo.json modelos/palabras.json \
     web/segmentador_ausencia.js > resultados/b6_n25_ausencia.json

   node herramientas/resumir_ensayos_b6.mjs \
     resultados/b6_n25_produccion.json resultados/b6_n25_ausencia.json \
     > resultados/b6_n25_comparacion.json
   ```

   Sustituir `archivo_nuevo.json` por el nombre real y usar salidas nuevas por
   sesión para no sobrescribir informes. La columna `actual` es la que permite
   comparar producción con el candidato en estos reportes.

8. La comparación automática de conteos no evalúa todavía los errores contra
   las marcas humanas: hay que contrastar cada inicio y cierre con ellas,
   revisar fusiones, omisiones y colas, y documentar la latencia del observador.
   No dar B6 por cerrada solo porque haya menos salidas o más aciertos.
9. Antes de cambiar producción, confirmar con otras personas y con la regla
   acordada previamente. Las capturas p1 ya usadas son desarrollo, no una nueva
   confirmación independiente. No ajustar el umbral para favorecerlas.

La captura B6 no entrena la red; su revisión no necesita `palabras.json` y su
comparación de reconocimiento sí lo necesita. No importar estos JSON al dataset
de entrenamiento.

### B3 / N4: qué pedir y cómo analizarlo

1. Coordinar con Nadia al menos tres señantes, fuera de las personas reservadas.
   Si una persona ya se usó al entrenar N25, declararlo; no presentarla como nueva.
2. Seguir `EVALUACION_HUMANA.md`: lista de 30 glosas fijada antes de medir con
   semilla 0 y cinco frases cortas. Consentimiento y alias estables.
3. Usar la misma versión N25 y umbral 0.3. Registrar su SHA-256 en el formulario.
4. Medir primero las 30 glosas sin adaptación ni correcciones durante esa fase.
   Después realizar la adaptación y repetir esas mismas glosas. Mantener el
   resultado inicial, los fallos y los «no sé». Cambiar de participante sin
   arrastrar la adaptación de la persona anterior.
5. Registrar fases, luz, encuadre y latencia cuando se haya medido; no inventarla.
   Completar también las cinco frases del protocolo. Descargar los JSON originales.
6. Guardar los registros manuales en `datos/evaluaciones/` y compartirlos en
   `evaluaciones` del Drive. No confundirlos con los puntos de `evaluaciones/B6`.
7. Analizar solo archivos de la misma versión y sesión/protocolo:

   ```bash
   PYTHONPATH=src .venv/bin/python -m lsm.palabras.analizar_vivo \
     datos/evaluaciones/n4_n25_p1.json \
     datos/evaluaciones/n4_n25_p2.json \
     datos/evaluaciones/n4_n25_otro_alias.json \
     --salida resultados/n4_n25_resumen.json
   ```

   Los nombres son ejemplos: sustituirlos por los originales. No usar un comodín
   que mezcle el piloto antiguo con N25. El piloto p1 de 15 intentos no completa
   N4 y no tiene modelo identificado ni fase posterior.

8. Reportar cobertura, top-1, top-3, abstenciones y exactitud entre respuestas
   por persona y fase, con las limitaciones del protocolo. Las frases requieren
   su revisión de error por palabra; el resumen manual no completa esa parte
   automáticamente. No elegir otro umbral con estas mismas sesiones.

### B9: comprobar y publicar la demo

1. Confirmar que el checkout está actualizado con N25, que el modelo local tiene
   la huella correcta y que las páginas funcionan localmente.
2. Coordinar con Alexis la publicación mediante `make publicar-demo`. El publicador
   verifica los cinco modelos; si alguno no coincide, corregir el archivo,
   no quitar la comprobación. Esta publicación no se ha ejecutado en este relevo.
3. Después de publicar, ejecutar desde la carpeta del proyecto:

   ```bash
   PYTHONPATH=src .venv/bin/python -m lsm.revisar_demo \
     --salida resultados/b9_demo_n25.json
   ```

4. Confirmar `correcto: true`, las páginas y la huella N25 en el reporte, además
   de una prueba de uso en navegador. Si falla, conservar el informe y corregir.
   No usar el reporte histórico de P9/N16 como comprobación de N25.
5. Compartir el artefacto N25 correcto en el Drive del equipo para que todos
   trabajen con la misma versión. Registrar la comprobación y la publicación.

### B1: esperar al congelamiento y ejecutar una sola vez

No ejecutar todavía como diagnóstico. Antes, el equipo debe acordar que el
modelo, el umbral y las decisiones relevantes ya no cambiarán por la prueba.
Debe estar publicado y verificarse con su huella.

Comprobar la disponibilidad de `datos/secuencias_uaemex.npz`,
`datos/secuencias_uaemex_recortes.npz`, `datos/secuencias_prueba_final.npz`,
`datos/landmarks_d1.csv` y `resultados/e2_ajuste.json` sin evaluar las reservas.
El ejecutor actual es `lsm.palabras.experimentos.b1_prueba_final`; requiere el
modelo publicado y la autorización explícita `--ejecutar-final`.
Después de la única ejecución, conservar el resultado, reportarlo aunque sea
bajo e incorporarlo al README con su intervalo y sus limitaciones. No usarlo
para volver a escoger modelo, segmentador o umbral.

### T5, T3 y preparación de entrega

- **T5:** en `grabar.html`, alias p1, lista `COMO-PREGUNTA`, al menos cinco
  repeticiones. Descargar, revisar con `lsm.palabras.revisar_sesion`, compartir
  en `propios` del Drive y registrar una fila de bitácora. No reentrenar ni
  sustituir N25 automáticamente con esta tanda.
- **T3:** ensayar `T3_BERNARDO.md` y las preguntas de `NOTAS_ESTUDIO.md` sin
  leer código. Explicar diferencias entre entrenamiento, validación, prueba
  final y evaluación en vivo; conocer los ensayos rechazados y sus motivos.
- **T1/T2:** repartir los temas entre los tres; preparar 8–10 diapositivas,
  guiones de 8 y 12 minutos, ensayo en la computadora de presentación y video
  de respaldo. No sustituir resultados reales con una demo preparada.
- **N5:** seguir la evaluación humana del avatar con participantes y resumir sus
  JSON reales mediante `lsm.palabras.analizar_avatar`; no atribuir comprensión
  humana a las comprobaciones geométricas del avatar.
- **T4:** hoy `proyecto.toml` todavía tiene `estado = "propuesta"` y `demo = ""`.
  Al preparar la entrega, poner el estado de entrega y la URL pública correcta,
  correr las comprobaciones y coordinar el PR del equipo al curso. No se han
  cambiado esos campos en este relevo.

## 4. Orden recomendado

1. Comprobar/publicar N25 y verificar la demo (B9).
2. Hacer la captura observada B6; en paralelo Nadia coordina N4.
3. Analizar los archivos nuevos y decidir B6/B3 con evidencia y limitaciones.
4. Completar COMO-PREGUNTA y ensayar T3/presentación mientras llegan los archivos.
5. Congelar las decisiones del equipo, realizar B1 una sola vez y actualizar
   resultados, README y bitácora.
6. Ensayo final, respaldo de demo y PR de entrega.

## 5. Archivos y forma de trabajar

- JSON de grabación de entrenamiento: `datos/propios/` y `propios` del Drive.
- Registros manuales N4: `datos/evaluaciones/` y `evaluaciones` del Drive.
- Puntos B6: `datos/evaluaciones/B6/` y `evaluaciones/B6` del Drive.
- Modelos: `modelos/` local; compartir el artefacto correcto por Drive.
- Reportes reproducibles: `resultados/`; instrucciones: `docs/`; aportaciones:
  `BITACORA.md`, con **una sola evidencia por fila**.
- No subir datos crudos, modelos, caras ni nombres reales al repositorio.
- Una rama por trabajo, commits pequeños y PR al fork, revisado por otra persona.
  No empujar directo a main ni cambiar la identidad de Git para atribuir commits.
- Antes del PR: `make pruebas`, `git diff --check` y, desde `lsm_manos`,
  `python3 ../../herramientas/revisar.py .`.

Documentos de referencia: `REPARTO.md`, `B6_OBSERVADOR.md`, `B6_CAMARA.md`,
`B6_INTENTO20.md`, `B3_TRAZABILIDAD.md`, `EVALUACION_HUMANA.md`,
`FORMATOS.md` y `T3_BERNARDO.md`.
