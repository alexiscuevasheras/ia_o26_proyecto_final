# Notas de estudio

Cada hito agrega una sección: qué hicimos, por qué, y tres preguntas que cada quien debe
poder contestar sin ver el código. **Otra persona distinta del autor** corre el hito y contesta.

---

## Hito 1 · El núcleo de la red (2026-11-20)

### Qué hicimos

- `src/redneuronal/red.py`: la red como listas `W[l]`, `b[l]`, `g[l]` (la posición 0 vacía porque la
  capa 0 es la entrada). Pase hacia adelante por lotes: `Z(l) = W(l) A(l−1) + b(l)`, `A(l) = g(l)(Z(l))`,
  con una **columna por observación** `k`.
- Retropropagación: `δ(L)` en la salida y `δ(l) = (W(l+1)ᵀ δ(l+1)) ⊙ g(l)'(z(l))` hacia atrás;
  `∇W(l) = δ(l) A(l−1)ᵀ / m` (error del destino por activación del origen, promediado en el lote).
- `perdida.py`: pérdida cuadrática del curso (`Σ(ŷ−y)²`, sin 1/2), entropía cruzada (extensión) y
  castigos ridge (`2μW`) y lasso (`μ sign(W)`), que pueden tocar solo algunas capas (para Q1: solo `W(1)`).
- `optimizador.py`: paso de descenso y entrenamiento por minibatch barajado.
- `gradcheck.py`: diferencias finitas centrales con `h = 1e-6` y error relativo por bloque.

### Pruebas (`make pruebas`: 24 pasan, 1 se salta)

- El hilo 2–3–2–1 reproduce todas las cifras de la página: `ŷ = 0.546`, `ℓ = 0.206`, `Ω = 2.24`,
  `δ(3) = −0.908`, `δ(1) = (−0.163, 0, −0.363)`, un paso con `η = 0.1` da `ŷ = 0.879` y `w(3)_11 = 0.744`
  (0.742 con `μ = 0.01`).
- Diferencias finitas en el hilo: peor bloque `8.9e-11` (el curso dice menor que `1e-10`). Con lasso
  queda en `1.0e-10`, por redondeo; ahí la prueba usa `1e-9`.
- Sin el factor 2 en `δ(L)`, todos los bloques dan exactamente 1/3 (ejercicio 10.1.4.5).
- Red del tamaño real `60–128–64–21` con softmax: error menor que `1e-6`; tiene 17,429 parámetros.
- Sin activaciones, la red se colapsa en `W′x + b′` (observación 10.1.2.3).
- La prueba contra PyTorch está escrita pero se salta: torch no está instalado (falta decidir si se instala).

### Por qué softmax con entropía cruzada da `δ(L) = ŷ − y` (extensión)

Con `ŷ_i = e^{z_i} / Σ_j e^{z_j}` y `ℓ = −Σ_i y_i log ŷ_i`, con `y` one-hot (`Σ_i y_i = 1`):

1. `log ŷ_i = z_i − log Σ_j e^{z_j}`, así que `ℓ = −Σ_i y_i z_i + log Σ_j e^{z_j}`.
2. `∂ℓ/∂z_m = −y_m + e^{z_m} / Σ_j e^{z_j} = ŷ_m − y_m`.

Entonces `δ(L) = ∇_{z(L)} ℓ = ŷ − y`. No se usa la fórmula `∇_a ℓ ⊙ g'(z)` del curso porque softmax
no actúa componente a componente (cada `ŷ_i` depende de todas las `z`). La prueba de diferencias
finitas sobre la red grande confirma la derivación.

### Tres preguntas (contestar sin ver el código)

1. En `W(2)` de la red 2–3–2–1, ¿qué significan las filas y las columnas, y por qué la fila 2 de
   `∇W(1) ℓ` es cero en el hilo?
2. Si olvidas el 2 en `δ(L) = 2(ŷ − y)`, ¿por qué la comprobación por diferencias finitas da 1/3 en
   **todos** los bloques, y no solo en la última capa?
3. Con `η = 0.1` y `μ = 0.01`, ¿cuánto acercan a cero un peso de 0.7 el ridge y el lasso en un paso?
   ¿Por qué lasso favorece pesos exactamente cero en el óptimo, y por qué el descenso con
   subgradiente implementado no garantiza alcanzarlos? (Esto es lo que usaremos en Q1.)

---

## Hito 2 · Datos, features y primer experimento (2026-11-20)

### Qué hicimos

- Descargamos D1 (4.8 GB, md5 verificado) y extrajimos los 21 puntos de cada foto con MediaPipe
  (`landmarks.py`): 279,716 fotos, mano detectada en el 98.7 %.
- `features.py`: corrige la proporción de la imagen (x y z vienen en la escala del ancho), espeja las
  manos izquierdas, centra en la muñeca, escala por la palma y, opcionalmente, rota. `features.js` hace
  lo mismo en el navegador y una prueba lo compara con Python.
- `evaluar.py`: F1 macro (métrica principal), MCC y exactitud, probadas contra scikit-learn.
- E1 (`resultados/e1_baselines.json`): 6 pliegues agrupados por participante, solo con la partición
  oficial de entrenamiento. La prueba oficial (participantes 18 y 20) sigue cerrada.

### Resultados de E1 (media ± desviación en 6 pliegues)

| modelo | F1 macro |
|---|---|
| clase mayoritaria | 0.004 ± 0.000 |
| regresión logística (red sin capas ocultas) | 0.870 ± 0.019 |
| kNN (k = 5) | 0.887 ± 0.023 |
| SVM RBF (15 mil fotos) | 0.931 ± 0.016 |
| red 60–128–64–21 (sin ajustar) | 0.932 ± 0.021 |

La red y el SVM empatan: la diferencia es mucho menor que la variación entre pliegues. Las capas
ocultas sí ayudan: la red supera por unos 6 puntos a la misma red sin capas ocultas. La brecha
entrenamiento–validación de la red es de unos 3 puntos (0.965 contra 0.932), y el peor pliegue es el
de los participantes 6, 8 y 17 (0.890): cambiar de persona es lo difícil.

### Tres preguntas (contestar sin ver el código)

1. ¿Por qué separamos por participante y no al azar por foto? ¿Qué número saldría inflado si no lo hiciéramos?
2. La regresión logística es «la misma red con L = 1». ¿Qué le falta para llegar a 0.93, y qué dice eso
   sobre si las letras se separan con una frontera lineal en los 60 números?
3. ¿Por qué la clase mayoritaria da F1 macro 0.004 pero exactitud 0.049? ¿Qué ventaja tiene el F1 macro
   como métrica principal?

---

## Hito 3 · Ajuste, castigo y ablaciones (2026-11-21)

### Qué hicimos

- `experimentos/comun.py`: E1, E2 y E3 usan exactamente los mismos 6 pliegues y las mismas muestras.
- E2 (`resultados/e2_ajuste.json`): rejilla de 27 configuraciones (anchos 64 / 128–64 / 256–128,
  η ∈ {0.02, 0.05, 0.1}, μ ∈ {0, 1e-4, 1e-3}), 40 épocas, con curvas medias por época.
- E3 (`resultados/e3_ablaciones.json`): con la configuración de E2, cuatro variantes del vector de entrada.
- `python -m lsm.exportar pesos modelos/pesos.json`: red preliminar entrenada con toda la partición
  oficial de entrenamiento (1 MB; `modelos/` no se sube) para probar la demo.

### E2: lo que salió

- Mejor configuración: 60–256–128–21, η = 0.1, μ = 0, época 39: F1 macro 0.942 ± 0.022. Ese número
  está **sesgado hacia arriba** (se eligió mirando estos mismos pliegues); la estimación honesta será la
  prueba oficial, que se abre una vez al final.
- Las mejores configuraciones (0.938–0.942) difieren mucho menos que la variación entre pliegues:
  es una meseta, no un ganador claro. Contra la red sin ajustar de E1 (0.932) tampoco hay una mejora
  que podamos afirmar.
- Con η = 0.1 fijo, las curvas oscilan de época a época; la «mejor época» tiene algo de suerte.
- **Castigo (Q4).** En la 60–256–128–21 con η = 0.1, a la época 40:

  | μ | pérdida entrenamiento | pérdida validación | brecha | F1 validación |
  |---|---|---|---|---|
  | 0 | 0.038 | 0.224 | 0.186 | 0.940 |
  | 1e-4 | 0.068 | 0.210 | 0.142 | 0.934 |
  | 1e-3 | 0.208 | 0.283 | 0.075 | 0.909 |

  El ridge sí achica la brecha, pero con 1e-3 la red ya no ajusta bien ni el entrenamiento y el F1 baja.
  Con estos datos, lo que separa entrenamiento de validación es el cambio de persona, no el sobreajuste
  que el ridge corrige.

### E3: ablaciones (media ± desviación, 6 pliegues)

| entrada | F1 macro | pliegues en que pierde contra la base |
|---|---|---|
| x, y, z sin rotar (60), la base | 0.942 ± 0.022 | — |
| x, y, z rotado (60) | 0.931 ± 0.035 | 5 de 6 |
| x, y sin rotar (40) | 0.941 ± 0.018 | 4 de 6, por muy poco |
| x, y rotado (40) | 0.930 ± 0.033 | 5 de 6 |

Rotar la palma hacia arriba empeora casi siempre, y en el pliegue difícil (participantes 6, 8 y 17)
cae 0.046: la orientación de la mano lleva información. z no aporta ni estorba de forma clara.
Nos quedamos con x, y, z sin rotar.

### Tres preguntas (contestar sin ver el código)

1. ¿Por qué el F1 de la configuración elegida en E2 no sirve como estimación final, y qué número sí?
2. Con μ = 1e-3 la brecha baja a menos de la mitad, pero el F1 empeora. ¿Cómo se explica con
   «sesgo contra varianza»?
3. ¿Qué letras de la LSM esperarías que se confundan si se quita la orientación al rotar? Comprobarlo
   en la matriz de confusión es una tarea pendiente.

---

## Respuestas de repaso de los hitos 1–3 · Bernardo (`Berny-mk`)

Preparadas con apoyo del asistente el 2026-11-27 y contrastadas con el código y los resultados
guardados. Son una guía para estudiar; queda que Bernardo las explique sin consultar el código.

### Hito 1

1. **Filas, columnas y gradiente cero.** `W(2)` tiene forma 2 × 3: cada fila corresponde a una
   neurona de destino de la capa 2 y cada columna a una neurona de origen de la capa 1.
   `W(2)[i,j]` conecta la neurona j de la primera capa con la i de la segunda. En el ejemplo,
   la segunda neurona de la capa 1 recibe z = −0.2: ReLU y su derivada valen cero allí.
   Por eso su delta es cero y toda la fila 2 de `∇W(1) ℓ` es cero. Esto se refiere al gradiente
   de los datos; un castigo sobre los pesos sí puede modificar esa fila.
2. **El error relativo de 1/3.** Si se omite el factor 2 de la pérdida cuadrática, el gradiente
   analítico queda en la mitad del correcto. La retropropagación propaga ese mismo factor a
   todas las capas. Para un bloque con gradiente no nulo g, la comprobación da
   `‖g/2 − g‖ / (‖g/2‖ + ‖g‖) = 1/3`. Un bloque completamente nulo da cero, no 1/3.
   La conclusión supone que se compara la pérdida sin un término de regularización adicional.
3. **Ridge y lasso.** Considerando solo el castigo, con w = 0.7, η = 0.1 y μ = 0.01:
   ridge resta `η·2μw = 0.0014` y deja 0.6986; lasso resta `η·μ·sign(w) = 0.001` y deja 0.699.
   Ridge reduce proporcionalmente al tamaño del peso; lasso tiene una esquina en cero y puede
   producir soluciones óptimas dispersas. Sin embargo, `optimizador.paso` usa subgradiente
   ordinario: cerca de cero puede cruzarlo y oscilar sin quedarse exactamente ahí. Un paso
   proximal con umbral suave sí pone en cero los pesos dentro del umbral. No está implementado.

Referencias: `tests/test_hilo_curso.py`, `src/redneuronal/gradcheck.py`,
`src/redneuronal/perdida.py` y `src/redneuronal/optimizador.py`.

### Hito 2

1. **Separar por participante.** Fotos de una misma persona comparten anatomía, condiciones de
   captura y, a veces, cuadros casi iguales de una grabación. Repartirlas al azar entre
   entrenamiento y evaluación mediría reconocimiento de condiciones ya vistas y podría inflar
   exactitud, F1 y MCC al presentarlos como rendimiento con personas nuevas. Separar por persona
   evalúa mejor ese objetivo y evita compartir participantes entre conjuntos.
2. **Qué le falta a la regresión logística.** Con una sola capa, los logits son funciones afines
   de los 60 números; las fronteras entre clases son lineales. Las capas ocultas con ReLU
   permiten combinar las features de forma no lineal. En E1, el F1 macro medio pasa de unos
   0.870 en logística a 0.932 en la red. Esto sugiere que las features usadas no se separan
   suficientemente bien con las fronteras lineales aprendidas; no demuestra que cualquier
   entrenamiento lineal sea incapaz de mejorar ni que haga falta una arquitectura concreta.
3. **Mayoritaria y F1 macro.** Predecir siempre la misma letra acierta aproximadamente su
   frecuencia, 0.049. Pero el F1 de las otras 20 clases es cero. Si p es la frecuencia de la
   clase predicha, su precisión es p y su exhaustividad es 1; su F1 es `2p/(1+p)`.
   Al promediar entre 21 clases, `F1 macro = 2p / (21·(1+p))`, aproximadamente 0.004.
   F1 macro da el mismo peso a cada letra y revela que el clasificador ignora casi todas.

Referencia de las métricas: `resultados/e1_baselines.json`.

### Hito 3

1. **Selección y evaluación final.** La configuración y la época ganadoras de E2 se escogieron
   mirando los mismos pliegues cuyo F1 se reporta. Escoger el máximo también selecciona ruido
   favorable, así que 0.942 es un resultado de selección, no una estimación final independiente.
   Para letras, corresponde congelar el procedimiento, entrenar con la partición de
   entrenamiento y medir una vez en la prueba oficial de D1 (participantes 18 y 20).
   El resultado final aún está pendiente; no debe confundirse con la prueba de palabras de
   UAEMex, que reserva a las personas 10 y 11.
2. **Sesgo y varianza.** Un ridge más fuerte restringe el ajuste y puede reducir varianza,
   pero aumenta el sesgo. Con μ = 1e-3 también empeora la pérdida de entrenamiento: parte de
   la reducción de la brecha se obtiene empeorando el entrenamiento, no mejorando validación.
   Una brecha pequeña no basta para elegir el modelo; hay que mirar el rendimiento absoluto
   en validación. Los resultados son compatibles con subajuste por castigo excesivo, sin que
   estas cifras constituyan por sí solas una descomposición medida de sesgo y varianza.
3. **Confusiones al quitar orientación.** La hipótesis es que se confundan letras cuya forma
   de la mano sea parecida y cuya diferencia relevante sea la orientación que se normaliza.
   No hay un par concreto de letras demostrado por los resúmenes de E3: contienen métricas
   agregadas, no matrices de confusión. Para identificarlo hay que comparar las matrices de
   las variantes con y sin rotación en los mismos pliegues de validación y comprobar los pares
   con una referencia fiable de LSM. Esa comprobación queda pendiente y no requiere abrir
   la prueba final.

Referencias: `resultados/e2_ajuste.json`, `resultados/e3_ablaciones.json` y `src/lsm/datos.py`.

---

## Hito 4 · Adaptación a la persona (2026-11-22)

### Qué hicimos

- `adaptar.py`: reentrena solo W(L) y b(L) con pocos ejemplos de una persona; las capas ocultas
  quedan fijas. Hiperparámetros fijados antes de ver resultados: lote completo, η = 0.05, 100 pasos.
- Revisamos los códigos de grabación de D1: para una misma persona y letra, los 5 códigos tienen
  distinto número de cuadros y posición, y la distancia entre códigos es de 3 a 40 veces la de dentro
  de un código. Los tratamos como grabaciones distintas (no está confirmado por el autor).
- E8 (`resultados/e8_adaptacion.json`): para cada participante de validación, se adapta con k fotos
  por letra de **una** grabación y se evalúa con sus **otras 4**, para no evaluar con cuadros vecinos.

### Resultados de E8 (F1 macro, media ± desviación sobre los 18 participantes)

| k por letra | F1 macro | participantes que mejoran | peor participante |
|---|---|---|---|
| 0 (red base) | 0.939 ± 0.037 | — | 0.824 |
| 1 | 0.939 ± 0.032 | 6 de 18 | 0.843 |
| 2 | 0.940 ± 0.031 | 5 de 18 | 0.854 |
| 5 | 0.942 ± 0.031 | 8 de 18 | 0.857 |
| 10 | 0.943 ± 0.030 | 10 de 18 | 0.862 |
| 20 | 0.944 ± 0.030 | 10 de 18 | 0.863 |

En promedio la mejora es mínima (+0.005 con k = 20). Pero ayuda justo donde la red falla: el
participante 8 pasa de 0.824 a 0.863 y el 6 de 0.939 a 0.967; los que ya estaban arriba de 0.95
quedan igual o bajan un poco. En D1 todas las fotos vienen del mismo montaje de cámara, así que el
cambio entre personas es chico; con una webcam distinta el cambio debería ser mayor, y eso se medirá
con clips propios (E6). Probar más pasos o adaptar más capas exige elegirlos sin ver estos mismos
participantes.

### Tres preguntas (contestar sin ver el código)

1. ¿Por qué evaluar con fotos de la misma grabación que se usó para adaptar inflaría el resultado?
2. Si las capas ocultas quedan fijas, ¿por qué adaptar la última capa es un problema convexo y
   reentrenar toda la red no?
3. ¿Por qué la adaptación puede empeorar a alguien que ya estaba en 0.97?

## Hito 5 · De letras a palabras: la GRU (2026-11-24)

### Por qué una red recurrente

Una letra estática es una foto: un vector x de 60 números alcanza. Una palabra es un
movimiento: una secuencia x_1, …, x_T con T = 16 momentos de 126 números cada uno. Hay dos
formas de pasársela a una red:
- **Aplanarla** (16 · 126 = 2016 entradas) y usar la red densa de la unidad 10. Es la línea
  base `mlp` de P1.
- **Una celda recurrente** que lee un momento a la vez y lleva un estado h_t que resume lo visto
  hasta t. Comparte los mismos pesos en todos los momentos, así que tiene muchos menos
  parámetros que la red aplanada.

### La celda (src/redneuronal/recurrente.py)

    z_t = σ(W_z x_t + U_z h_{t−1} + b_z)            ¿cuánto actualizo? (0 = conservo h_{t−1})
    r_t = σ(W_r x_t + U_r h_{t−1} + b_r)            ¿cuánto del pasado uso para el candidato?
    h̃_t = tanh(W_h x_t + U_h (r_t ⊙ h_{t−1}) + b_h)
    h_t = (1 − z_t) ⊙ h_{t−1} + z_t ⊙ h̃_t
    ŷ  = softmax(V [h_T; h̄] + c),   h̄ = (1/T) Σ h_t

### Retropropagación en el tiempo (BPTT)

Es la misma regla de la cadena de la unidad 10. Se «desenrolla» la red en T capas que comparten
pesos y se suman los gradientes de todas.
1. **Salida:** δ = ŷ − y (softmax con entropía cruzada, como en las letras). Entonces
   ∇V = δ [h_T; h̄]ᵀ y ∇c = δ.
2. **Lo que llega a los estados:** a h_T le llega Vᵀδ por la parte de h_T. A cada h_t le llega
   además (1/T) de la parte de h̄.
3. **Hacia atrás**, con dh = ∂L/∂h_t, para t = T, …, 1:
   - dz = dh ⊙ (h̃_t − h_{t−1})
   - dh̃ = dh ⊙ z_t
   - da_h = dh̃ ⊙ (1 − h̃_t²), porque tanh' = 1 − tanh²
   - dr = (U_hᵀ da_h) ⊙ h_{t−1}
   - da_z = dz ⊙ z_t(1 − z_t) y da_r = dr ⊙ r_t(1 − r_t), porque σ' = σ(1 − σ)
   - ∇W_g += da_g x_tᵀ, ∇U_g += da_g (entrada de U_g)ᵀ, ∇b_g += da_g, con g ∈ {z, r, h}
   - ∂L/∂h_{t−1} = dh ⊙ (1 − z_t) + (U_hᵀ da_h) ⊙ r_t + U_zᵀ da_z + U_rᵀ da_r, más su parte de h̄
4. **Comprobación:** `tests/test_recurrente.py` compara cada parámetro contra diferencias finitas
   (error < 1e-6).

### Por qué Adam y recorte

Con SGD simple la GRU aprende muy lento. Adam escala cada paso por la magnitud reciente del
gradiente de cada peso. El recorte (norma ≤ 5) evita que un gradiente que «explota» en la BPTT
arruine los pesos de un solo paso.

### Tres preguntas (contestar sin ver el código)

1. Si z_t = 0 en todos los momentos, ¿qué vale h_T? ¿Qué aprende entonces la red?
2. ¿Por qué la salida usa h̄ además de h_T? Piensa en cuántos productos de matrices recorre el
   gradiente hasta llegar a x_1 en cada caso.
3. ¿Por qué adaptar solo V y c a una persona nueva es un problema convexo, y adaptar toda la GRU
   no?

## Hito 6 · Qué tan bien reconoce palabras, y por qué falla (2026-11-25)

### Qué hicimos

- P1: cinco modelos con validación dejando una persona fuera en UAEMex (249 glosas).
- P2: ablaciones de la GRU (quitar forma, posición, mano no dominante, aumento; cambiar T).
- P3: entrenar en un dataset y evaluar en el otro, en las 11 glosas compartidas.
- P5: calibración por temperatura y umbral de «no sé».
- P6: diagnóstico con división al azar (personas conocidas) para ubicar el error.
- P7: bajar el umbral de confianza de manos de MediaPipe y medir si mejora el reconocimiento.

Todos los números están en el README y en `resultados/p*.json`.

### La lección de P6: separar las causas del error

Con personas nuevas (P1, extracción de P7) la GRU acierta 0.146 en UAEMex. Hay al menos tres explicaciones
posibles y cada una pide un remedio distinto:

| Si el problema fuera… | …con personas conocidas esperaríamos | Remedio |
|---|---|---|
| generalizar a personas | acierto alto | adaptar a quien usa la página (P4) |
| pocos ejemplos por glosa | acierto alto en ITESO completo, bajo con pocos | más datos |
| la calidad de los datos | acierto bajo aun con personas conocidas | otros datos o mejor extracción |

Resultado con la extracción de P7 (`resultados/p6_personas_conocidas.json`): UAEMex 0.121 con personas conocidas;
ITESO 0.974, y 0.876 con solo 7 ejemplos por glosa. Lo que más pesa en UAEMex es la calidad de los datos (MediaPipe no
ve mano en el 27 % de los cuadros), aunque P6 no separa del todo el número de glosas (249 contra
42) ni que en ITESO la misma persona repite cada seña.

Moraleja: antes de cambiar la red, mide dónde está el error. Un 10 % podía leerse como «la GRU es
mala»; P6 muestra que con datos de ITESO y personas conocidas la GRU llega a 97.4 %.

### P7: atacar la causa que P6 señaló

Si el problema es que MediaPipe pierde la mano, el remedio está en la extracción, no en la red.
Bajamos el umbral de confianza de manos de 0.3 a 0.1, elegido viendo solo la detección (400 fotos
al azar y una revisión a ojo de las manos nuevas), no la exactitud. Cuadros sin mano: de 26.9 % a
15.1 %. La GRU sube de 0.107 a 0.146 con personas nuevas y mejoran 8 de 9 personas (Wilcoxon
p = 0.008). Con la extracción nueva se volvieron a correr P1–P6; los números del README son ésos.

Dos detalles de método que conviene saber explicar:
- La comparación es pareada: la misma persona evaluada con las dos extracciones. Con 9 personas
  la prueba de signos solo puede dar p ≥ 0.004 (9 de 9); por eso también se reporta Wilcoxon.
- Al rehacer P5 su criterio eligió un umbral que respondía al 0.7 % de las señas (14 de 15 bien).
  Un criterio de «exactitud ≥ 90 %» sin cobertura mínima premia responder casi nada; ahora exige
  responder al menos al 20 %.

### Tres preguntas (contestar sin ver el código)

1. ¿Por qué P6 no sirve como resultado de generalización, y aun así sirve para algo?
2. En P2, quitar la forma de la mano baja de 0.146 a 0.052 y quitar la posición solo a 0.126.
   ¿Qué te dice eso sobre qué información usa la GRU?
3. P5 da AUROC 0.566 entre señas conocidas y desconocidas. ¿Qué significa un AUROC de 0.5 y por
   qué la temperatura no lo mejora?
4. ¿Por qué el umbral de P7 se eligió con la tasa de detección y no con la exactitud de P1?

## Hito 7 · Casi el doble de acierto sin cambiar los datos (2026-11-28)

### Qué hicimos

P8 (`resultados/p8_mejoras.json`): con la misma validación, las mismas particiones y las mismas
semillas que P1, probamos cambios uno por uno y los combinamos. Cada modelo se entrena una vez
por pliegue y se guardan sus probabilidades; un ensamble es un promedio de ellas, así que todas
las comparaciones son pareadas por persona (Wilcoxon, como en P7). La regla para adoptar un
cambio se fijó antes: Wilcoxon p < 0.05 contra la variante de la que sale.

| Variante (top-1, media ± desviación en 9 personas) | Resultado |
|---|---|
| GRU de P1 (línea base) | 0.146 ± 0.048 |
| 3 semillas promediadas | 0.175 ± 0.055 |
| + geometría de la mano | 0.210 ± 0.072 |
| + apagar 15 % de cuadros de mano al entrenar | 0.230 ± 0.072 |
| + cabeza lineal (mitad y mitad) | 0.253 ± 0.084 |
| 6 GRU (3 al revés) + cabeza lineal con aumento: **modelo P8** | **0.276 ± 0.090** (top-5 0.493; mejoran las 9 personas) |

Probado y descartado (una semilla, contra la GRU con geometría y cuadros apagados, 0.183):
100 épocas 0.183, aumento el doble de fuerte 0.190, apagar 30 % 0.194; ninguno con p < 0.05.
Apagar 15 % sí pasó la regla con una semilla (0.161 → 0.183, p = 0.008); en el paso con 3
semillas de la tabla (0.210 → 0.230) la prueba da p = 0.074.

### Por qué funciona cada pieza

- **Geometría de la mano.** Para cada dedo, el ángulo en sus tres articulaciones,
  θ = arccos(u·v / ‖u‖‖v‖), con u y v los huesos que llegan a la articulación; más las distancias
  entre puntas y de cada punta a la muñeca. Un ángulo no cambia si la mano gira o se ve más
  grande: justo lo que cambia de una persona a otra. La red podría aprender esa función de los
  60 números de la forma, pero con ~8 ejemplos por glosa no le alcanza; dársela hecha es un
  sesgo inductivo útil. Se calcula dentro del modelo, después del aumento, para que siga a la
  mano aumentada.
- **Apagar cuadros.** En UAEMex MediaPipe no ve ninguna mano en el 15.1 % de los cuadros (P7), y
  muchos más en que falta solo una. Si al entrenar se borra una mano al azar (15 % de los cuadros), la red
  aprende a no depender de un cuadro en particular: es el mismo fallo que verá al evaluar.
- **Ensambles.** Promediar modelos que se equivocan en cosas distintas baja la varianza del
  error. Una sola GRU cambia con la semilla (P8: 0.146, 0.130 y 0.142); el promedio de las
  tres, 0.175, es mejor que cualquiera.
- **La cabeza lineal.** Una regresión ridge, W = (AᵀA + λI)⁻¹AᵀY en forma cerrada, sobre un
  resumen de la seña completa: media, desviación, mínimo y máximo de cada columna en el tiempo,
  más la media de cada mitad y de cada tercio (sin esos tramos no sabe qué pasa primero: 0.145;
  con ellos, 0.176, igual que la GRU sola). Como resume, no le afectan los cuadros perdidos ni
  la velocidad de la seña, y por eso se equivoca distinto que la GRU.

### El ensamble es una sola capa softmax

log softmax(z) = z − log Σ e^z, y el segundo término es el mismo para todas las clases. Así,
softmax(Σ wᵢ log Pᵢ) = softmax(Σ wᵢ zᵢ): promediar logaritmos de probabilidades es lo mismo que
sumar los logits con pesos. Por eso la página corre el ensamble como una sola capa
ŷ = softmax(V r + c), con r = los resúmenes [h_T; h̄] de las 6 GRU seguidos del resumen
estandarizado de la cabeza lineal, y los pesos wᵢ ya multiplicados en V y c. La adaptación a la
persona (reentrenar V y c, convexo) funciona igual que antes, ahora sobre todo el ensamble.

### Lo que no adoptamos aunque subía la media

Buscar las manos que faltan en recortes donde se ven el doble de grandes baja los cuadros sin
mano de 15.1 % a 3.9 %, y el ensamble sube a 0.296. Pero solo mejoran 5 de 9 personas (p = 0.16).
La regla de P8 dice que no; las manos nuevas pueden incluir detecciones falsas.
Después, P9 sí adoptó las extracciones múltiples, y `web/camara.js` busca en seis recortes
cuando falta una mano cuya muñeca se ve. Leer las fotos
como video (seguimiento de MediaPipe) no recuperó manos (16.1 % → 16.5 % sin mano, tamiz de
`resultados/p8_tamiz.json`).

### Tres preguntas (contestar sin ver el código)

1. ¿Por qué un ángulo entre huesos no cambia si la mano gira o se acerca a la cámara, y por qué
   eso ayuda con personas nuevas?
2. Demuestra que softmax(Σ wᵢ log softmax(zᵢ)) = softmax(Σ wᵢ zᵢ). ¿Qué permite eso en la página?
3. Los tramos de la cabeza lineal se eligieron mirando esta misma validación. ¿Por qué eso hace
   el 0.276 algo optimista, y qué número lo confirmaría sin trampa?

Nota histórica: P8 fue reemplazado por P9 como modelo de la página. El resultado vigente de P5
con ese ensamble está en `resultados/p5_no_se_pagina.json`: top-1 0.350 en UAEMex de personas
nuevas y ECE 0.052 sin calibrar.

## Hito 8 · Elegir sin hacer trampa: tres familias de mejoras y una confirmación (2026-11-29)

### El protocolo: elegir en unas personas, confirmar en otras

Con 9 personas de validación, probar decenas de ideas y quedarse con la mejor infla el número:
parte de la ventaja de la ganadora es suerte en esas mismas personas. Por eso P9 separó:
- **Selección**: toda decisión (qué idea sirve, hiperparámetros, pesos del ensamble) se tomó
  solo con los pliegues de uaemex-01 a 06. En cada pliegue se entrena con las otras personas
  de 01–09 (07, 08 y 09 sí entrenan).
- **Confirmación**: el candidato se congeló (la receta completa, con pesos, quedó escrita en
  `resultados/p9_confirmacion.json` antes de evaluar) y se evaluó **una sola vez** en los
  pliegues uaemex-07, 08 y 09. La regla, escrita antes: se adopta si el top-1 medio sube contra
  P8 y mejoran al menos 2 de las 3 personas.
- uaemex-10 y 11 siguen sin tocarse: son la prueba final.

En 01–06 la referencia P8 da 0.309 (top-5 0.534). Tres familias se probaron por separado
(`resultados/p9_datos.json`, `p9_aumento.json`, `p9_arquitectura.json`):

| Familia | Lo que ganó (en 01–06) | top-1 | contra P8 |
|---|---|---|---|
| datos | entrenar con 3 extracciones de las mismas fotos y promediar las 3 al probar | 0.377 | 6 de 6 mejoran, p = 0.031 |
| aumento | paso coseno + reemplazo + abandono del resumen en las GRU (peso 0.7) | 0.333 | 5 de 6, p = 0.062 |
| arquitectura | 3 TCN con abandono y SWA agregadas a P8 (tercios) | 0.328 | 6 de 6, p = 0.031 |

Con n = 6, p = 0.031 es lo mínimo que puede dar Wilcoxon (las 6 a favor): muchas variantes lo
alcanzan, así que esa p sola no separa a las buenas de las afortunadas.

### La combinación (`resultados/p9_confirmacion.json`)

Regla escrita antes de ver las combinaciones: la base es la familia datos; una variante que le
agrega otra familia la reemplaza solo si sube al menos 0.005 de top-1 medio y mejoran al menos
4 de 6 personas; y probar con las 3 extracciones (que obliga a buscar manos en recortes en la
cámara) se queda solo si gana por al menos 0.01 a probar con la normal.

| Variante (pliegues 01–06) | top-1 | top-5 |
|---|---|---|
| P8 | 0.309 | 0.534 |
| datos (P8 con 3 extracciones) | 0.377 | 0.625 |
| datos + GRU de la familia aumento, 0.5/0.5 | 0.376 | 0.639 |
| datos + 12 GRU (las de P8 y las de aumento) | 0.389 | 0.637 |
| datos + TCN, tercios | 0.392 | 0.660 |
| datos + GRU de aumento, 0.7/0.3 | 0.399 | 0.645 |
| **datos + GRU de aumento + TCN, tercios** | **0.405** | **0.653** |
| la misma, probada solo con la extracción normal | 0.361 | 0.610 |

La elegida supera a la base datos por +0.029 (mejoran 5 de 6) y a su versión probada solo con
la normal por +0.044, así que pasó las dos reglas.

**Confirmación (07–09, una sola vez):** P8 0.211 → candidato **0.309** (+0.098; top-5 0.412 →
0.554); mejoran las 3 personas (07: 0.083 → 0.150; 08: 0.303 → 0.426; 09: 0.247 → 0.352). Con 3
personas Wilcoxon no puede bajar de p = 0.25: la confirmación dice «mejora en las tres», no
«significativo». En las 9 personas, P8 0.276 → 0.373 y mejoran las 9 (p = 0.004), pero ese
número incluye los pliegues con que se eligió y es optimista. La mejora en 07–09 (+0.098) es del
mismo tamaño que en 01–06 (+0.097): con solo 3 personas no prueba que no haya inflación por la
selección, pero tampoco la sugiere.

### Por qué funciona cada pieza

- **Varias extracciones de las mismas fotos.** La extracción normal, la que además busca en
  recortes las manos que faltan (cuadros sin mano: 15.1 % → 3.9 %) y una «filtrada» (la normal
  más solo las manos de recortes con palma de tamaño plausible) son tres mediciones ruidosas de
  la misma seña. Entrenar con las tres es aumento de datos con ruido real de medición (no
  inventado); promediar las tres al probar baja la varianza del error de MediaPipe, igual que
  promediar modelos baja la del error del modelo. Para no entrenar más, las GRU van 20 épocas:
  con 3 copias de cada seña son los mismos pasos que 60.
- **Aumento por reemplazo.** Con ~8 ejemplos por glosa la red ve pocas combinaciones de «mano
  dominante de una persona» con «mano no dominante de otra». Reemplazar la mano no dominante,
  o el final de la seña, por el de otra persona en la misma glosa crea combinaciones nuevas
  que siguen siendo esa glosa.
- **Abandono (dropout) invertido del resumen.** Al entrenar, cada número de r = [h_T; h̄] se
  apaga con probabilidad p y los que quedan se multiplican por 1/(1 − p). Así E[r̃] = r: al
  predecir no se apaga nada y no hay que reescalar. La capa de salida no puede depender de unas
  pocas neuronas, que es otra forma de regularizar. En la BPTT solo cambia el inicio: si
  r̃ = m ⊙ r, entonces ∂L/∂r = m ⊙ (Vᵀδ) y ∇V = δ r̃ᵀ (recurrente.gradiente, con prueba de
  diferencias finitas).
- **Paso coseno.** η baja de 2e-3 a 2e-3 · 0.02 con medio coseno: pasos grandes al principio,
  finos al final.
- **TCN.** Cada capa mira tres momentos (t − dil, t, t + dil) con dilataciones 1, 2 y 4, así
  que la última ve 15 de los 16 momentos sin recurrencia. El resumen [media; máximo] es
  insensible a cuándo pasa algo; el máximo pasa el gradiente solo por el momento que lo
  alcanzó (es la regla de la cadena de max: derivada 1 en el argmax, 0 en los demás). Se
  equivoca distinto que la GRU, y por eso suma al ensamble.
- **SWA.** Los pesos finales de cada TCN son el promedio de los del final de sus últimas
  épocas (las 14–19 de 20): un punto más «plano» del error, que cambia menos con la persona.

### Promediar extracciones también es una sola capa

Con zₑ = V rₑ + c los logits en la extracción e, Python promedia log softmax(zₑ), que es
zₑ − (una constante por seña); así softmax(media de log Pₑ) = softmax(media de zₑ) =
softmax(V · (media de rₑ) + c). La página calcula r en cada extracción, promedia y aplica la
misma capa de salida; la adaptación a la persona reentrena V y c sobre ese r promedio.

### Tres preguntas (contestar sin ver el código)

1. ¿Por qué la p de Wilcoxon de la confirmación (0.25) no puede ser menor con 3 personas, y
   qué agrega entonces la confirmación si no da significancia?
2. Con dropout invertido, ¿por qué no hay que multiplicar por (1 − p) al predecir? Escribe
   E[r̃] para un número del resumen.
3. Si en vivo la cámara ve casi siempre las dos manos, ¿qué pasa con el promedio de las 3
   extracciones? ¿Se pierde la mejora del entrenamiento con 3 extracciones?

Nota: con ITESO en el entrenamiento (el modelo de la página; `resultados/p5_no_se_pagina.json`,
rehecho con P9) acierta 0.350 de las señas de UAEMex de personas nuevas.
Su ECE sin calibrar ya es 0.052; con la temperatura elegida en validación queda en 0.063, así que
calibrar casi no aporta. El umbral operativo 0.30 se eligió viendo los mismos datos de
01–09 usados durante el desarrollo: su cobertura y exactitud son exploratorias.
En vivo la página solo busca en recortes cuando falta una mano cuya
muñeca se ve (en UAEMex se buscaba en toda foto con menos de dos manos): en reposo las manos
quedan fuera de cuadro y buscar ahí costaría 6 detecciones por cuadro sin nada que hallar.

## N8 · Qué señas confunde el modelo (2026-12-04)

`src/lsm/palabras/analizar_errores.py` → `resultados/errores_por_glosa.json`. No entrena nada:
junta las probabilidades que P9 ya guardó por persona (cada una de un modelo que no vio a esa
persona) con los pesos del candidato congelado, que es la receta de la página. La media por
persona da exactamente la de la confirmación de P9 (0.309 en 07–09, 0.373 en 01–09). Por glosa
se usan los 9 pliegues, porque 07–09 solos dan unas 3 señas por glosa.

**Lo que salió.** De 249 glosas, 30 no se aciertan nunca y ninguna siempre (la mejor, 8 de 9).
La dificultad de cada glosa se repite en parte entre grupos de personas: el acierto por glosa de
01–06 y el de 07–09 se correlacionan (Spearman 0.45, p = 5e-14). Pero quién hace la seña también
pesa mucho: con la misma receta, la persona 07 acierta 0.15 y la 05, 0.47.

**En qué se parecen los pares que confunde.** Una seña se describe con unos cuantos parámetros:
la forma de la mano, su orientación, el lugar y el movimiento. Para cada glosa se midió cada uno
en los puntos de UAEMex, más cuántas veces se ve la otra mano:
- la **forma** sin importar cómo está girada la mano (los 30 números de geometría: flexión de
  cada dedo y distancias entre puntas);
- la **orientación**: hacia dónde apuntan los dedos y la palma;
- el **lugar** medio de la muñeca respecto a los hombros;
- el **movimiento**: el recorrido de la muñeca sin su lugar medio.

Cada par de glosas recibe un percentil por componente: 0 es el par más parecido del vocabulario y
0.5 es como uno al azar. En los ~31 mil pares, los 164 que el modelo confunde dos veces o más se
parecen más que los que nunca confunde, en las cinco componentes. La medida es el AUC: la
probabilidad de que un par confundido sea más parecido que uno no confundido.

| Componente | AUC |
|---|---|
| Orientación | 0.75 |
| Forma | 0.75 |
| Lugar | 0.65 |
| Cuántas manos se ven | 0.64 |
| Movimiento | 0.61 |

Los pares comparten glosas y no son independientes, así que se probó revolviendo las glosas. En
1000 revueltas, el 95 % de los AUC al azar quedó abajo de 0.54 y ninguno llegó a los medidos
(p ≤ 0.001). Es una asociación, no una prueba de qué usa la red por dentro. Pero es coherente con
su entrada: de los 63 números de cada mano, 60 son sus puntos sin girar (llevan forma y orientación
juntas) y solo 2 el lugar, y todos los miembros del ensamble agregan los 30 de geometría. Ejemplos
(percentiles en el orden forma, orientación, lugar, movimiento):
- **MAMÁ ↔ MUDO** se parecen en todo: 0.03, 0.15, 0.15, 0.02, y también en cuántas manos se ven (0.01).
- **AUTOBÚS ↔ ESCUCHAR**: 0.04, 0.04, 0.17, 0.00.
- **VASO ↔ VIDRIO** (6 errores): 0.17, 0.05, 0.01, 0.10.
- **NOVIA ↔ SÁBADO**, el par más confundido (7 errores), se parece sobre todo en orientación (0.01)
  y movimiento (0.06). En la forma de los dedos se parece menos (0.23).
- **ELLA ↔ ELLAS**, la misma palabra en singular y plural, tienen la misma forma de mano (0.01),
  aunque en promedio cambian de lugar (0.80).

No todo se explica así. HERMANA ↔ HERMANO solo se parecen en orientación (0.11), y estas medias
de toda la seña no dicen por qué se confunden.

**En qué se fija la red.** `src/lsm/palabras/importancia_entradas.py` →
`resultados/importancia_entradas.json`. Usa los modelos que no vieron a 07, 08 o 09 (los de la
simulación en vivo). A cada seña se le cambia **una parte** de la entrada por la de otra seña al
azar, en las dos manos y en las 3 extracciones, y se mide cuánto baja el top-1. Son 5 repeticiones
y el top-1 normal es 0.31 en promedio:

| Parte cambiada | Top-1 |
|---|---|
| Todo (control) | 0.00 |
| La otra mano | 0.09 |
| Orientación | 0.10 |
| Forma | 0.12 |
| Lugar y movimiento juntos | 0.22 |
| Lugar | 0.24 |
| Movimiento | 0.30 |

La red se apoya sobre todo en las manos mismas, y casi nada en el movimiento de la muñeca: lo
mismo que sugerían los pares confundidos. Las caídas son un piso, porque solo se cambian los
cuadros donde se ve la mano en las dos señas.

Con `--pagina` se mide igual el modelo publicado (`resultados/importancia_entradas_pagina.json`).
Ese modelo entrenó también con los videos de ITESO, y se prueba en el dataset propio de webcam,
que nunca vio y donde el movimiento sí se ve (30 cuadros por segundo). Eligiendo solo entre las
glosas que grabó cada persona:

| Parte cambiada | p1 | p2 |
|---|---|---|
| Nada | 0.39 | 0.43 |
| Movimiento | 0.39 | 0.42 |
| Lugar | 0.39 | 0.42 |
| Otra mano | 0.30 | 0.39 |
| Orientación | 0.34 | 0.31 |
| Forma | 0.21 | 0.15 |

Tampoco usa el movimiento: reconoce casi solo por la forma de la mano. Una razón probable está
en los datos. La mayor parte del entrenamiento son las 249 glosas de UAEMex, con unas 13 fotos
por seña (de 5 a 33), y el lugar depende de dónde se para cada persona. Con eso el recorrido de
la muñeca es poco confiable, y a la red le basta la forma para la mayoría de las señas. Lo que
sigue está en N15 (REPARTO).

**La cara no se ve.** Las 12 glosas que nombran una parte de la cabeza o de la cara (BOCA, OJOS,
NARIZ, OREJAS…) se aciertan en promedio 0.08, contra 0.39 del resto (Mann-Whitney p = 2e-5). Esa
lista se armó después de ver la tabla, así que es exploratorio. La explicación probable es que
esas señas se distinguen por qué parte de la cara toca o señala la mano, y la red no recibe ningún
punto de la cara: el lugar entra solo como la muñeca respecto al centro de los hombros. Una
feature con la punta del índice respecto a la nariz podría ayudar, pero habría que probarla con el
protocolo de P9.

**Errores del dataset.** Revisando las fotos de las personas 01–09 (la 10 y la 11 no se miran):
- **8 pares de señas con todas sus fotos idénticas byte por byte y glosas distintas.** Cinco son de
  la persona 01: HERMANA/HERMANO, JOVEN/NIÑO, MUDO/FUERTE, SAL/QUIERO-MÁS y
  OLVIDAR/BAJA-CALIFORNIA. Las otras tres son COMER/PARAR (02), CAMISA/CAMIONETA (03) y
  COMIDA/COMER (04). Ningún modelo puede acertar las dos de un par. Son 16 de 2,198 señas, entre
  ellas 2 de las 9 de COMER, que está en nuestra lista de T5.
- **OÍDO/MEJILLA de la persona 01 comparten 4 de sus 15 fotos.**
- **Dos carpetas tienen el nombre de otra clase.**
  - `228/07229` está entre las de DURANGO, pero su nombre dice GUANAJUATO. La persona 07 no tiene
    otra GUANAJUATO, y el modelo pone GUANAJUATO en el lugar 6 de 249 y DURANGO en el 121: todo
    indica que es una GUANAJUATO mal guardada.
  - `249/08248` está entre las de ZACATECAS con nombre de YUCATÁN. No comparte fotos con la
    `248/08248`, así que parece solo un nombre mal puesto.

Varias son palabras que no tienen por qué parecerse, así que lo más probable es que se copiaron o
guardaron mal al armar el dataset.

### Dos preguntas (contestar sin ver el código)

1. ¿Por qué el AUC de los ~31 mil pares respalda más la idea de «confunde lo que se parece» que
   mirar solo los 20 pares más confundidos? (Pista: con 5 componentes, ¿qué tan seguido un par al
   azar queda abajo del percentil 0.25 en al menos una?)
2. Si dos señas tienen las mismas fotos y etiquetas distintas, ¿qué le pasa a la pérdida de
   entrenamiento en esas dos señas, por mucho que entrenes?

## Hito 9 · Del clip a la cámara continua (2026-12-03)

### Qué hicimos y qué significa

`resultados/simulacion_vivo.json` distingue dos modos con fotos de UAEMex 07–09 y Chrome
sin interfaz. Con cortes exactos y puntos extraídos, el modelo JavaScript alcanza top-1
0.309. Al dejar que el segmentador encuentre los cortes, el modo «cuadros» da 0.193 y
el modo que simula una cámara de 15 fotos/s da 0.120. Las personas 07–09 ya participaron
en P9; estas cifras diagnostican la tubería, no son evaluación final ni webcam física.

B6 usa `resultados/diagnostico_cortes.json`: seleccionó parámetros con 01–04 y comprobó
sin reajuste en 05–06. Con la regla nueva, el costo de omisiones + fragmentaciones +
2 × fusiones bajó de 180 a 154 en selección y de 105 a 88 en comprobación; en 05–06
las fusiones bajaron de 8 a 6. La regla está en `web/segmentador.js`, pero queda medir
reconocimiento y cortes con cámara antes de cerrar B6. Como 05–06 ya se habían usado,
la comprobación es exploratoria.

El umbral 0.30 de «no sé» se publicó el 2 de diciembre en `modelos/palabras.json`.
`resultados/p5_no_se_pagina.json` registra su curva; la elección usó personas 01–09,
por lo que falta medir cobertura y exactitud entre respuestas en sesiones nuevas de N4.
La misma fecha se añadió aviso de hombros fuera de cuadro a la página y al grabador,
se filtraron manos falsas lejos de los brazos y se mejoró el encuadre y movimiento del
avatar. Ninguno de esos cambios reemplaza la evaluación humana pendiente.

### Tres preguntas (contestar sin ver el código)

1. ¿Por qué 0.309 con cortes exactos puede bajar a 0.193 cuando hay que segmentar?
2. ¿Qué demuestran las cifras de B6 sobre puntos extraídos, y qué prueba con cámara falta?
3. ¿Por qué el umbral 0.30 necesita sesiones nuevas antes de afirmar su cobertura real?

## P13 · ¿Darle a la red el lugar y el movimiento ya calculados? (N15, 2026-12-05)

`src/lsm/palabras/experimentos/p13_lugar_movimiento.py` → `resultados/p13_lugar_movimiento.json`.
Las reglas se fijaron antes de entrenar. Hubo una corrección, también antes de ver resultados: la
prueba de webcam cuenta celdas persona × glosa y no señas sueltas, porque las 10 repeticiones de
una glosa, grabadas seguidas, se parecen tanto que son casi una sola prueba.

Se probaron dos ideas:
- **A:** la red recibe la nariz y, por mano, la muñeca respecto a la nariz y su velocidad.
- **B:** al entrenar se tapa la forma de la mano en el 25 % de las señas.

Para decidir, cada variante se entrenó con UAEMex e ITESO y se probó en las grabaciones de webcam
(p1 y p2), con UAEMex 01–06 como guarda.

| | Webcam | Celdas mejor / peor | UAEMex 01–06 | Caída al revolver el movimiento |
|---|---|---|---|---|
| Receta actual | 0.208 | | 0.405 | 0.00 |
| A | 0.228 (p1 −0.007, p2 +0.052) | 9 / 2 (p = 0.36) | 0.378 | 0.00 |
| B | 0.220 (p1 −0.004, p2 +0.030) | 6 / 5 (p = 0.66) | 0.386 | 0.00 |

**Ninguna pasa.** Las dos empeoran UAEMex y la red sigue sin usar el movimiento. La receta actual
entrenada aquí elige lo mismo que el modelo publicado en el 97.8 % de las señas, así que la
comparación es justa.

Una explicación probable sale de N8. En UAEMex, que es la mayor parte del entrenamiento, cada seña
son unas 13 fotos y MediaPipe ve el cuerpo en ~30 % de ellas: ni la nariz ni el recorrido de la
muñeca son confiables ahí. Darle esos números ya calculados no inventa la información que falta.
Lo que falta es video con movimiento real de muchas personas, como el CICESE o las sesiones de T5.

Pregunta: si una idea sube la webcam 2 puntos pero solo para una de las dos personas, ¿por qué no
basta para adoptarla?

## P14 · ¿Entrenar también con el CICESE? (N16, 2026-12-06)

`src/lsm/palabras/experimentos/p14_cicese.py` → `resultados/p14_cicese.json`. El CICESE trae video de 12 personas
para 19 glosas nuestras (docs/DATOS.md, P4). Los datos se repartieron antes de entrenar:
- **Validación** (decide): las sesiones de T5 que p1 y p2 grabaron después de P13, 220 señas que nadie había usado.
- **Prueba final** (no se toca): la sesión de Alexis y uaemex-10/11, hasta que el modelo quede congelado.

Las reglas también se fijaron antes de entrenar, con dos correcciones hechas antes de ver resultados:
- la prueba cuenta **celdas persona × glosa**, porque las 10 repeticiones de una glosa son casi una sola prueba;
- la guarda de UAEMex tolera **0.012** y no 0.005, porque 0.005 es menos que el ruido entre dos entrenamientos de la misma
  receta. Ojo: con 0.005 el CICESE no habría pasado (bajó 0.011).

| | Validación | p1 | p2 | 5 glosas del CICESE | 6 glosas restantes | UAEMex 01–06 |
|---|---|---|---|---|---|---|
| Sin CICESE | 0.173 | | | 0.28 | 0.08 | 0.405 |
| Con CICESE | **0.427** | +0.21 | +0.30 | **0.87** | 0.06 | 0.395 |

En celdas, 9 mejoran y 3 empeoran (p = 0.010): **pasa**. La mejora casi toda está en las glosas que trae el CICESE: más
personas y video para esas palabras. En las demás no ayuda; en el dataset propio anterior baja de 0.208 a 0.186. Revolver el
movimiento sigue sin costar nada. La red usa todavía más la forma de la mano, así que el CICESE no le enseñó a usar el
movimiento: le enseñó esas palabras con más personas.

Pregunta: si la mejora está solo en las 5 glosas que trae el CICESE, ¿qué datos harían falta para mejorar las demás?

## N23 · Detección de manos en el canal: tapar, acercamiento y limpieza de confusiones (2026-12-07)

`src/lsm/palabras/extraer.py` (`tapar`, `manos_juntas`, el acercamiento y `limpiar_confusiones`) → los `.npz` del canal en
`datos/` (fuera de Git). `src/lsm/palabras/revision_manos.py` → `web/revision_manos/`, que lee la página
`web/revision_manos.html`. Pruebas en `tests/test_canal.py` y `tests/test_revision_manos.py`.

### Pregunta

En el canal de enseñanza (alias B: 268 señas en videos chicos, de 626×360) MediaPipe confunde las manos. A veces ve una sola
cuando hay dos, a veces ve la misma mano dos veces, y a veces una mano sale del otro color unos cuadros. Para el avatar
importa que cada ranura (izquierda en azul, derecha en rojo) siga a **la misma mano** todo el clip. ¿Qué lo arregla, y cómo
se mide sin engañarse?

### Qué se hizo

1. **PIES: tapar un dibujo.** Junto a la persona, el video pone el dibujo de un pie con color de piel. MediaPipe busca máximo
   dos manos, así que el dibujo le quitaba el lugar a la segunda mano real. Ahora el manifiesto pinta esa caja de gris antes
   de MediaPipe (`tapar`) y marca la seña con `manos_juntas`, porque una mano va sobre la otra.
2. **La regla de las «manos encimadas» no se cambió para todo el canal.** `acomodar_manos` junta dos detecciones casi
   encimadas como una sola mano. En las 268 señas, la distancia punto a punto de los pares que junta va de 0.22 a 1.96
   palmas, sin un corte limpio entre «la misma mano dos veces» y «dos manos de verdad». Por eso solo se apaga por seña.
3. **Acercamiento.** Un segundo detector mira, en cada cuadro, la zona de la persona ampliada al doble. Si el cuadro entero
   dio menos de dos manos, se agregan las del acercamiento que no sean una mano ya vista. Se probaron tres tamaños de zona.
4. **Limpieza de confusiones** (`limpiar_confusiones`, el último paso, solo en el canal; `extraer limpiar` la aplica a un
   `.npz` ya extraído). Sigue a cada mano cuadro por cuadro por su posición y su forma. Después:
   - quita las copias (la misma mano en los dos colores) y se queda con la detección más completa;
   - regresa a su color los tramos en que una mano sale del otro color: en medio de su recorrido, hasta 4 cuadros (15 si la
     pose lo apoya), y también al principio o al final;
   - pasa al otro brazo, o quita, una «mano» de hasta 4 cuadros del otro lado del cuerpo;
   - si no puede decidir, quita la mano: el avatar rellena un hueco, pero no arregla una mano en el brazo equivocado.

   No toca las señas `manos_juntas` (PIES).
5. **Una página para mirar** (`web/revision_manos.html`): las cuatro versiones (sin y con acercamiento, cada una sin limpiar
   y limpia) dibujadas cuadro por cuadro, con la línea de tiempo de lo que cambia la limpieza y de lo que queda.

Desde hoy, en el canal la limpieza va **encendida** y el acercamiento **apagado** por omisión. `extraer canal --acercamiento`
lo prende y `--sin-limpieza` apaga la limpieza, para reproducir las versiones de la página.

### Resultados

**PIES** (cuadros con las dos manos): 0 % antes de tapar; 39 % con el dibujo tapado y `manos_juntas`; 86 % si además se usa
el acercamiento.

**Tamaño de la zona del acercamiento** (anchos de hombro a cada lado del centro / arriba de la nariz):

| Zona | PIES con las dos manos | NARIZ |
|---|---|---|
| 1.8 / 1.0 | 79 % | el dibujo de la nariz entra como «mano» |
| **1.2 / 0.6** (la que quedó) | **86 %** | sin mano falsa |
| 0.8 / 0.3 | 61 % (la zona corta la mano) | |

Lo que ayuda es que la zona sea chica: MediaPipe reduce la imagen a su tamaño de entrada de todos modos. AYUDAR casi no
cambia (de 15 % a 18 % de cuadros con dos manos): el puño va sobre la palma y MediaPipe no ve la mano de abajo.

**El porcentaje de cuadros con dos manos engañaba.** Con el acercamiento, 53 señas de dos manos «mejoraban» (CAMIONETA, de
85 % a 100 %), y en todo el canal se pasaba de 26 % a 29 %. La integrante miró los clips: en muchas el acercamiento solo
confundía más las manos. El porcentaje también cuenta la misma mano dibujada dos veces y los cambios de color de pocos
cuadros. Por ejemplo, AYUDAR con acercamiento tiene dos manos en 18 % de los cuadros; después de limpiar, en 2 %, porque eran
copias y pedazos de la misma mano.

**La medida corregida: contar confusiones.** Una confusión son los cuadros seguidos del mismo tipo. Con la primera versión
de la limpieza se contó lo que encontraba:

| | Confusiones | Señas | Copias | Cambios de lado | Apariciones aisladas |
|---|---|---|---|---|---|
| Sin acercamiento | 58 | 35 | 23 | 25 | 10 |
| Con acercamiento | 78 | 43 | 32 | 34 | 12 |

El acercamiento agrega 20 confusiones (+34 %). Diez señas solo tienen confusiones con él (AZUL, CAMIONETA, CARPINTERA,
COLORES, MAESTRO, PANTALÓN, PARED, ROPERO, SOBRINA y TÚ), y en otras suben (CALOR de 1 a 3, BAJO de 4 a 6, BIBLIOTECA de 2 a
5).

Lo que cambia la versión final de la limpieza, la que quedó después de la revisión (encuentra más porque ahora también
arregla el principio y el final de cada recorrido):

| | Grupos | Señas | Cambios de color | Copias | Pedazos quitados para hacer lugar | Quitadas sin lugar | Apariciones quitadas | Cuadros |
|---|---|---|---|---|---|---|---|---|
| Sin acercamiento | 107 | 60 | 75 | 24 | 4 | 3 | 1 | 283 |
| Con acercamiento | 122 | 60 | 75 | 36 | 5 | 3 | 3 | 298 |

Con acercamiento hay más copias (36 contra 24). Los cambios de color son el mismo número (75), pero no son los mismos:
coinciden 56 grupos (misma seña y mismos cuadros) y 19 de cada versión son distintos.

Contar lo que la limpieza cambia no dice qué queda: si se pasan las mismas reglas otra vez, siempre da 0 (una primera
versión de la página decía «N → 0», y eso también engañaba). Por eso se buscan aparte **señales de confusión** que no usan
las reglas de la limpieza: la pose pone la mano en el otro brazo, la misma mano sale en los dos colores, o una mano cambia de
color de un cuadro al siguiente. No es una medida del todo independiente, porque usa la misma pose, y no ve manos falsas del
lado correcto, dibujos ni manos deformes. Una señal es una mano marcada en un cuadro (la misma mano en los dos colores
cuenta una vez), así que un cuadro puede tener más de una.

| Señales que quedan (señales / cuadros / señas) | Sin limpiar | Primera limpieza | Limpieza final |
|---|---|---|---|
| Sin acercamiento | 231 / 179 / 54 | 98 / 89 / 42 | 23 / 23 / 5 |
| Con acercamiento | 294 / 224 / 56 | 113 / 103 / 37 | 35 / 35 / 8 |

Contadas en grupos de cuadros, como en la página: sin acercamiento quedan 5 de 120, y con acercamiento 14 de 148.

**El código.** La limpieza tiene 33 casos inventados en `tests/test_canal.py` (22 se agregaron después de la revisión).
Se probaron 37 cambios a propósito en sus reglas y 35 hacen fallar alguna prueba (los otros 2 son dos protecciones del caso
AYUDAR que se respaldan entre sí). Es
determinista: limpiar dos veces no cambia nada, `procesar` da lo mismo que `limpiar_archivo` en las 268 señas de cada
archivo, CONADIS y CICESE quedan idénticos, y 400 secuencias con cambios al azar no la hacen tronar.

### Lo que se vio a ojo

**Verificación mirando cuadros.** Se dibujaron sobre el video, fuera del repositorio, todos los grupos de cuadros que la
limpieza cambia, en las dos versiones; un grupo igual en las dos se miró una vez. Fueron 124 grupos. De cada uno se miraron
el primer cuadro, el de en medio y el último, sin limpiar y limpios, más el cuadro de antes y el de después. No se miraron
uno por uno los 581 cuadros cambiados.

| Veredicto | Grupos |
|---|---|
| Bien | 113 |
| Dudosos | 7 |
| Manos falsas a las que solo les cambia el color | 4 |

- Dudosos: AUTOBÚS y BARCO (cuadro 25), las manos pegadas; POR-FAVOR (27 a 29), las palmas juntas, y la mano derecha sale 3
  cuadros encima de la izquierda y se quita; BICICLETA (26 y 36, y con acercamiento 36 a 40), desenfoque; AÑO (7), el puño
  en la boca.
- Manos falsas: el dibujo de HACER (3 a 5), el dibujo del pulgar en BIEN (7 y 15), una raya en TÍA (24) y el codo en ROPERO
  (18, con acercamiento).

Los números de cuadro son los de la página (empiezan en 1).

**Las revisiones.** Una primera versión de las reglas borraba manos reales: de 102 cuadros revisados, 18 estaban mal, y en
15 se borraba una mano real que se movía rápido (AVIÓN, PARED, NOS-VEMOS, BICICLETA, BAILAR, BRAZO). Por eso ahora una
aparición solo se quita si está del otro lado del cuerpo, y no se le cree a la pose cuando cruza o junta las muñecas.
Después, una revisión aparte dejó 15 hallazgos: 10 se corrigieron, 3 quedan pendientes en parte y 2 no eran defectos
(confirmaban lo que sí funciona). Además se corrigió lo que el reporte anterior decía de AYUDAR con acercamiento. Los más importantes eran que la limpieza no arreglaba el principio ni el final de un
recorrido, y que en las copias a veces se quedaba la detección deforme (en 29 de 106 copias; ahora en 0 de 140).

**Lo que funcionó:**
- La mano izquierda que sube salía roja hasta que la pose veía su muñeca; ahora sale azul desde el principio (TECHO, MESA,
  PARED, ABRAZAR en los cuadros 3 a 15, LEER, BAILAR en los cuadros 8 a 24).
- REGLA: la mano derecha salía azul con una raya roja junto a la muñeca; ahora queda roja y completa.
- Se respetan los cruces reales (BRAZO, cuadros 25, 40 y 43) y la segunda mano real que encuentra el acercamiento en SEMANA
  (cuadros 19 a 28).
- CALOR: se quitan las copias, y con acercamiento, en el cuadro 4, se queda la mano abierta y no la raya.

**Lo que no funcionó, o no se arregla:**
- AYUDAR: la limpieza regresa a azul la palma izquierda (cuadros 43 a 52) y quita las copias delgadas sobre los dedos, pero
  el puño derecho junto a la cara no se detecta desde el cuadro 39, y el acercamiento casi no ayuda.
- CAMIONETA: con acercamiento salen manos delgadas y deformes en las garras (cuadros 11, 16 y 17). Están en la mano correcta
  y la limpieza no las toca; sí quita la copia del cuadro 19.
- HACER: el dibujo de las manos sale como mano toda la seña, y la mano izquierda real sale roja 16 cuadros. No es de pocos
  cuadros, así que la limpieza no lo ve.
- MERCADO: la «mano» falsa de la barbilla sigue roja casi toda la seña.
- BIEN: el dibujo del pulgar sale como mano; solo le cambia el color.
- AUTOBÚS (cuadros 27 a 30) y BARCO (30 a 35): las manos pegadas cambian de color y no se ve cuál es cuál.
- POR-FAVOR: las palmas juntas (arriba), y el fondo sale como mano en el cuadro 2.
- Manos falsas del lado correcto del cuerpo, que no se quitan: el codo en DOCTOR, la cara en GORDO, el fondo en POR-FAVOR.
  Con la primera versión, la revisión metió a propósito manos falsas de 1 a 4 cuadros del lado contrario, y solo se quitaba
  entre 29 y 42 %: si la otra mano está cerca del centro del cuerpo, no se sabe cuál es cuál y se deja.
- PIES no se toca. Con acercamiento todavía tiene copias (cuadros 2 y 9).

### Cómo abrir la página

```
cd estudiantes/lsm_manos
python3 -m http.server 8000
```

Luego se abre http://localhost:8000/web/revision_manos.html. La página empieza en «Sin acercamiento + limpieza», que es lo
que hoy da la extracción. Con `#PIES` (o `#rAYxfMOwHWU/04`) al final de la dirección abre esa seña. Sin video, dibuja los
puntos sobre un fondo liso. Si los videos están en `datos/crudos/canal_lsm/`, los pone debajo de los puntos: los baja
completos, porque `python3 -m http.server` no deja saltar dentro de un archivo. Para regenerar los datos:
`PYTHONPATH=src .venv/bin/python -m lsm.palabras.revision_manos`, con los cuatro `.npz` de `docs/DATOS.md` (las bases son
las `*_sin_limpiar.npz`, no `datos/secuencias_canal.npz`, que ya sale limpia). Comprueba que cada versión limpia sea la
limpieza de su base y se niega si una base ya está limpia. Para que salgan los mismos archivos hacen falta los videos en
`datos/crudos/canal_lsm/`: sin ellos los tiempos son aproximados (cambian `t0` y `dt` en 66 archivos de seña) y la
página ya no pone el video.

### Qué falta

- Decidir el acercamiento mirando la página; mientras tanto queda apagado. Después de limpiar, las dos versiones se parecen.
  El acercamiento gana en las segundas manos reales que encuentra (SEMANA) y a veces en mejores formas (CALOR, cuadro 4),
  pero trae más copias y las manos deformes de CAMIONETA.
- Tapar en el manifiesto los dibujos de HACER y BIEN, como en PIES, y probar POR-FAVOR con `manos_juntas`.
- MERCADO, las manos falsas del lado correcto, CAMIONETA, AUTOBÚS y BARCO.
- Dos manos reales en espejo que se alternan muy juntas, fuera de PIES: en un caso inventado la izquierda todavía pasa a
  roja. No se probó usar la quiralidad de `manos_3d`.
- Regenerar `modelos/animaciones.json` con los archivos limpios. No se hizo.

Pregunta: si un cambio sube el porcentaje de cuadros con dos manos, ¿qué hay que contar para saber si de verdad mejoró? ¿Y
por qué no sirve volver a pasar las mismas reglas de la limpieza para medir lo que queda?
