# Manos que hablan: traductor LSM ⇄ español con redes hechas desde cero

Un traductor bidireccional entre la Lengua de Señas Mexicana (LSM) y el español que corre
completo en el navegador:

- **Señas → texto (y voz):** la cámara ve a la persona señar. MediaPipe saca los puntos del
  cuerpo y de las dos manos, y una **red recurrente GRU escrita desde cero en NumPy** reconoce
  palabras de un vocabulario de 280 glosas (modelo UAEMex + ITESO). Si la persona deletrea, la red densa de la unidad 10
  reconoce las letras. La frase sale como subtítulo y se puede leer en voz alta.
- **Voz → señas:** la persona habla (o escribe) en español, el texto se convierte en glosas y
  un **avatar 3D** las seña con movimientos tomados de grabaciones reales. Las palabras que no
  conoce las deletrea.

**Qué no es:** la LSM tiene su propia gramática (orden, uso del espacio, expresión facial).
Este sistema trabaja palabra por palabra (glosas) con un vocabulario limitado; no es una
traducción gramatical completa, y la página lo dice.

Además de reconocer, el sistema ataca el problema de fondo que medimos: **la exactitud cae con
personas que el modelo no vio.**
1. **Se adapta a quien lo usa.** Cuando la persona corrige una palabra, la página reentrena en
   el navegador la capa de salida de la GRU con descenso de gradiente (experimentos E8 y P4).
2. **Puede abstenerse y ofrecer sus 3 mejores opciones.** El umbral se elige con validación
   por persona (P5). Los resultados actuales eligen umbral cero: el modelo exportado con esa
   calibración todavía no rechaza predicciones de palabras. Es una limitación pendiente.

> Estado al 2026-11-27: en desarrollo. Las métricas experimentales de este README salen de
> `resultados/*.json`. P1–P3, P5 y P6 están corridos. Ya hay una sesión piloto propia local;
> faltan su depuración, las grabaciones de otra persona y ejecutar P4.

## Cómo correrlo

Pruebas (Python 3.12+ y Node 20+):

```bash
make entorno     # crea .venv con numpy, pytest y las herramientas de comprobación
make pruebas     # ejecuta pytest y toda la suite de JavaScript (Node)
```

Datos y modelos (no se suben al repo; `datos/` y `modelos/` están ignorados). Detalle en
[`docs/DATOS.md`](docs/DATOS.md):

```bash
export PYTHONPATH=src
# 1. Palabras: UAEMex (1.9 GB, CC BY 4.0) e ITESO-MX-100 (10.7 GB, CC BY 4.0)
.venv/bin/python -m lsm.palabras.descargar uaemex datos/crudos/uaemex --zip
.venv/bin/python -m lsm.palabras.descargar iteso datos/crudos/iteso
# 2. Puntos de cada seña (solo puntos: las fotos y videos se quedan locales)
.venv/bin/python -m lsm.palabras.extraer uaemex datos/crudos/uaemex datos/secuencias_uaemex.npz
.venv/bin/python -m lsm.palabras.extraer iteso datos/crudos/iteso datos/secuencias_iteso.npz
# 3. Modelos para la página
.venv/bin/python -m lsm.palabras.exportar modelo modelos/palabras.json \
    --uaemex datos/secuencias_uaemex.npz --iteso datos/secuencias_iteso.npz \
    --no-se resultados/p5_no_se_con_iteso.json
.venv/bin/python -m lsm.palabras.animaciones modelos/animaciones.json \
    --secuencias datos/secuencias_uaemex.npz datos/secuencias_iteso.npz --letras datos/landmarks_d1.csv
.venv/bin/python -m lsm.exportar pesos modelos/pesos.json   # letras (ver docs/DATOS.md para D1)
```

Los detectores de MediaPipe (`hand_landmarker.task` y `pose_landmarker_full.task`) van en
`modelos/` y se bajan del almacenamiento oficial de MediaPipe (ver `docs/DATOS.md`).

Demo local:

```bash
make demo        # abrir http://localhost:8000/web/ en Chrome (pide la cámara)
```

La Terminal debe permanecer abierta. La raíz `/` muestra los archivos; las páginas están en:

- `http://localhost:8000/web/`: señas → texto.
- `http://localhost:8000/web/voz.html`: voz → señas.
- `http://localhost:8000/web/grabar.html`: grabar el dataset propio.

## Avances del 2026-11-27

- Entorno local preparado y datos/modelos colocados y verificados fuera de Git. La última
  ejecución de `make pruebas` pasó 65 pruebas Python y 24 JavaScript.
- Bernardo probó la cámara y descargó una sesión piloto con `YO`, `ADIOS`, `COMER` y `DORMIR`.
  Se verificaron el formato, la detección de puntos y la conversión a features finitas.
  Una repetición de `COMER` es demasiado corta y tiene detección insuficiente: queda marcada
  para excluirla antes de entrenar. El original se conserva intacto; la conversión de revisión
  está en `datos/revision/` y aún contiene esa muestra.
- Corregido «Descartar la última»: reanuda una sesión terminada, reinicia el segmento en curso
  y avisa de cambios sin guardar. Dos pruebas de regresión cubren estos casos.
- Agregado el login `Berny-mk` y una guía de respuestas de los hitos 1–3 en
  [`docs/NOTAS_ESTUDIO.md`](docs/NOTAS_ESTUDIO.md), pendiente de repaso personal.

La revisión de puntos no certifica que las señas sean correctas en LSM. Todavía no se ha
entrenado ni reportado una mejora con la sesión propia. El siguiente paso es depurarla y
completar las grabaciones de Nadia, con un alias distinto, antes de evaluar entre personas.

## Cómo compartir las sesiones propias

Los JSON de cada persona se reúnen en una carpeta compartida de Drive y se descargan a
`datos/propios/` en cada computadora. El enlace lo acuerda el equipo; no está configurado en
el repositorio. Cada persona mantiene un alias distinto y estable entre sus sesiones.
**Los JSON, los NPZ, los modelos y `.venv/` no se incluyen en commits.** El curso excluye
`datos/` y `modelos/` y limita cada archivo versionado a 5 MB.

Antes de importar para entrenamiento, separar los originales y las sesiones de prueba de
las copias depuradas. El importador no elimina automáticamente las muestras defectuosas.
Para reunir únicamente sesiones revisadas, desde la carpeta del proyecto:

```bash
export PYTHONPATH=src
mkdir -p datos/propios/revisados
# Colocar aquí las copias depuradas, sin duplicar una sesión.
.venv/bin/python -m lsm.palabras.importar_propios datos/propios/revisados/*.json \
    --salida datos/secuencias_propias.npz
```

El formato de las sesiones se documenta en [`docs/FORMATOS.md`](docs/FORMATOS.md).

## Cómo funciona

| Pieza | Dónde | Qué hace |
|---|---|---|
| Red densa (unidad 10) | `src/redneuronal/red.py` | `z(l) = W(l) a(l−1) + b(l)`, retropropagación, ridge/lasso |
| GRU desde cero | `src/redneuronal/recurrente.py` | compuertas z, r; BPTT comprobada con diferencias finitas; Adam |
| Features de letras | `src/lsm/features.py` | mano centrada en la muñeca, escalada por la palma, espejo canónico |
| Features de señas | `src/lsm/palabras/secuencias.py` | 16 momentos × 126 números: muñecas en el marco de los hombros + forma de cada mano |
| En el navegador | `web/secuencias.js`, `web/gru.js`, `web/red.js` | lo mismo que Python; pruebas de paridad a 1e-5 |
| En vivo | `web/segmentador.js`, `web/en_vivo.js` | corta de reposo a reposo, distingue deletreo de palabras, «no sé» |
| Voz → señas | `web/texto_a_glosas.js`, `web/avatar.js` | texto → glosas → avatar three.js con cinemática inversa para deletrear |

**Extensiones fuera de las páginas de la unidad 10**, cada una derivada y probada:
- salida softmax con entropía cruzada (`δ(L) = ŷ − y`, en `docs/NOTAS_ESTUDIO.md`);
- la celda GRU con retropropagación en el tiempo;
- Adam con recorte del gradiente.

## Evaluación

La validación de generalización separa por persona en D1 y UAEMex. ITESO no identifica
fiablemente a sus participantes; P6 usa una división al azar como diagnóstico y no mide
generalización a personas nuevas. La evaluación final sigue pendiente: D1 reserva a los
participantes 18 y 20, y UAEMex a las personas 10 y 11. Se evaluarán después de congelar el
modelo y el procedimiento, sin usar esos resultados para ajustar decisiones.

- **Letras (D1):** E1–E3 y E8, en `resultados/e*.json`.
- **Palabras** (`resultados/p*.json`; azar con 249 glosas: 0.004):

  | Experimento | Qué mide | Resultado (top-1) |
  |---|---|---|
  | P1, UAEMex | persona nueva, 249 glosas | GRU 0.107 ± 0.045 (top-5 0.266); logística 0.093, SVM 0.084, red densa 0.080, kNN 0.054 |
  | P1, + ITESO al entrenar | persona nueva de UAEMex, 280 glosas | GRU 0.094; no ayuda |
  | P2 | qué parte importa (GRU) | sin la forma de la mano 0.040; solo la mano dominante 0.078; sin la posición 0.100; sin aumento 0.105 |
  | P3 | de un dataset al otro, 11 glosas compartidas (azar 0.091) | UAEMex → ITESO 0.296; ITESO → UAEMex 0.182 |
  | P4 | adaptación con k ejemplos | pendiente: hay una sesión piloto; falta depurar y completar el dataset propio |
  | P5 | calibración y «no sé» | ECE de 0.389 a 0.018 con temperatura 2.95; AUROC conocidas/desconocidas 0.537 (casi azar) |
  | P5, + ITESO al entrenar | calibración del modelo de la página | ECE de 0.451 a 0.016 con temperatura 3.13; AUROC 0.521 |
  | P6 | diagnóstico con personas conocidas (división al azar) | UAEMex 0.090; ITESO 0.984; ITESO con 7 ejemplos por glosa 0.876 |

  **Qué dicen juntos.** P6 no mide generalización: las mismas personas están en entrenamiento
  y en evaluación. Sirve para ubicar el error. En ITESO la GRU acierta casi todo, incluso con
  tan pocos ejemplos por glosa como UAEMex, así que la red y la entrada funcionan. En UAEMex
  falla igual con personas conocidas que con nuevas (0.090 contra 0.107): ahí el límite está en
  los datos, no en generalizar a personas. Dos diferencias que P6 no separa: UAEMex tiene 249
  glosas contra 42, y cada persona hace cada seña una sola vez, mientras que en ITESO la misma
  persona la repite. Lo que sí medimos de la calidad: MediaPipe no ve mano en el 27 % de los
  cuadros de UAEMex y pierde la mano levantada frente a la cara (fondo y ropa negros).

  **Siguiente paso:** el dataset propio, grabado con `web/grabar.html` en las mismas
  condiciones que la demo (video continuo de cámara web, ~10 repeticiones por persona y
  palabra). Con él se corren P1 con `--propios` y P4.

## Créditos

Ver `docs/DATOS.md` para las citas de los datasets (D1, UAEMex, MX-ITESO-100) y de MediaPipe.
