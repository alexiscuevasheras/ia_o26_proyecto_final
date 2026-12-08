# B6: comparación reproducible con cámara

## Modelo identificado

El archivo local `modelos/palabras.json` tiene SHA-256
`70eae6361b4dde1a4528e0cd545726af32537baeca1d9ed322305c82d98ee1a1`:
P9 compacto público con umbral 0.30, según LEEME 2.2. No es un modelo
reentrenado con las tandas recientes de p1. La adaptación del navegador tampoco
se usa en esta prueba: se clasifica fuera de la página con pesos fijos.

## Captura

1. Con el servidor local encendido, abrir `http://localhost:8000/web/b6.html`.
2. Usar p1, buena luz y manos y torso visibles. Encender la cámara.
3. Iniciar cada intento con el botón. Mantener dos segundos de reposo, hacer
   la seña indicada y volver dos segundos al reposo antes de terminar el intento.
4. La lista fija pide BUENOS-DIAS, GORDO y ALTO, cinco veces cada una. Después
   pide cinco parejas BUENOS-DIAS → ALTO, con una pausa natural y manos abajo
   entre ambas. Conservar cada intento, salga como salga.
5. Descargar al completar los 20 intentos y guardar en `datos/evaluaciones/`.
   Se puede descargar una tanda parcial, pero no cuenta como protocolo completo.

Se guardan puntos de cuerpo/manos, recortes, aspecto y tiempos de captura; no
video. La extracción busca recortes con estado fuera de seña para no favorecer
una de las dos reglas. Esto aísla la comparación de cortes sobre puntos iguales;
no reproduce las decisiones de recortes dependientes del estado de cada regla.
P4 sigue reservada. Este formato de diagnóstico no se importa al entrenamiento.

## Reproducción

Desde `estudiantes/lsm_manos`, ejecutar con el nombre exacto descargado:

```sh
node herramientas/comparar_b6.mjs datos/evaluaciones/b6_p1_FECHA.json
```

El resultado muestra por intento ambas secuencias de salidas, los tiempos de
cierre, la diferencia respecto al número de señas esperadas y si quedó una
seña abierta. Incluye SHA-256 del modelo y de la captura. La regla anterior
corresponde a `67b9022^`: inicio fuerte 0.5, bajada 1.25 y cierre de cuatro
cuadros; la actual usa los parámetros del código de la rama evaluada.

## Regla fijada antes de la captura

Para comprobar la integración en p1, exigir los 20 intentos completos sin errores
de captura. Comparar en cada regla: intentos individuales sin salida, salidas
extra por intento individual, parejas con cantidad distinta de dos y señas
abiertas al terminar. La actual debe reducir la suma de esos errores, sin
aumentar los individuales sin salida ni las parejas con cantidad incorrecta.
En reconocimiento, contar coincidencia exacta de toda la secuencia de glosas
con la referencia (un «no sé» falla); la actual no debe acertar menos intentos.
Reportar ambos valores incluso si no pasa; no cambiar umbrales con esta tanda.

Un resultado con dos salidas para una pareja no demuestra por sí solo cortes
correctos: una omisión y una fragmentación pueden compensarse. Por eso estos
conteos son una comprobación de integración, y no deben etiquetarse como
medición definitiva de fusiones ni cerrar B6 automáticamente. Si los conteos
son favorables, revisar los límites con anotaciones temporales independientes
y completar la validación con más personas antes de afirmar generalización.

Los 15 registros manuales previos de p1 se conservan como diagnóstico: 0/15
primeras predicciones correctas, cinco «no sé» y posibles fragmentaciones
anotadas en cuatro intentos. El primero tenía adaptación previa. No contienen
los puntos necesarios para esta comparación y no se mezclan con la tanda nueva.

## Resultado de la captura de p1 (7 de diciembre, hora de México)

Archivo `b6_p1_2026-12-08T02-53-34.152Z.json`: la fecha del nombre es UTC.
Se conservó íntegro en `datos/evaluaciones/`, fuera de Git. Contiene los 20
intentos previstos y cero errores de captura registrados. La huella y las salidas
por intento están en `resultados/b6_camara_p1_20261207.json`.

| Medida | Anterior | Actual |
|---|---:|---:|
| Individuales sin salida | 0 | 0 |
| Salidas extra en los 15 individuales | 28 | 25 |
| Parejas con cantidad distinta de dos (de 5) | 4 | 4 |
| Intentos con seña abierta al terminar | 3 | 3 |
| Suma de errores fijada en el protocolo | 35 | 32 |
| Secuencias de glosas completamente correctas (de 20) | 0 | 0 |
| Total de salidas (25 señas esperadas) | 63 | 57 |

Pasa el criterio de conteos de esta comprobación: baja la suma y no empeoran
omisiones, parejas ni coincidencia exacta. No implica buen reconocimiento: no
hay ningún intento con toda su secuencia correcta y persisten salidas extra.
Los intentos 7, 13 y 19 terminan con una seña abierta en ambas reglas. Esto
puede incluir actividad espuria o reposo insuficiente; no se descartan ni se
asume su causa a partir del conteo. Tampoco se llama «fusión» a una diferencia
de cantidad sin revisar límites independientes.

B6 sigue abierta: falta anotar límites temporales de referencia y revisar los
fallos sobre estos puntos, además de evaluar otras personas. Esta tanda ya es
evidencia exploratoria usada; no reutilizarla como confirmación independiente
si se ajusta la regla a partir de sus fallos.
