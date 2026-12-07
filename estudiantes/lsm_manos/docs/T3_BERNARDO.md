# T3 · Guía escrita de Bernardo para la defensa

Estas son respuestas de estudio para explicar el proyecto sin abrir el código. Hay que
ensayarlas en voz alta y corregir cualquier frase que Bernardo no pueda justificar. Las
respuestas de los hitos 1–3 ya están en [`NOTAS_ESTUDIO.md`](NOTAS_ESTUDIO.md), sección
«Respuestas de repaso de los hitos 1–3 · Bernardo». Los números siguientes corresponden
a los resultados versionados hasta el 7 de diciembre de 2026; no son una prueba final.

## Hito 4 · Adaptar letras a una persona

1. **¿Por qué usar la misma grabación para adaptar y evaluar infla el resultado?** Sus
   cuadros vecinos comparten fondo, luz, postura, encuadre y hasta gestos casi idénticos.
   La red puede acertar por esa dependencia sin reconocer una grabación nueva. E8 adapta
   con una grabación y evalúa con las otras cuatro de la misma persona.
2. **¿Por qué la última capa es convexa?** Si la representación oculta `r(x)` está fija,
   los logits son `Wr+c` y la entropía cruzada softmax tiene una función de pérdida
   convexa en `W,c` (también con ridge). No necesariamente hay un óptimo único si faltan
   restricciones. Si se cambian las capas ocultas, `r(x;θ)` depende de los pesos mediante
   productos y activaciones; la pérdida conjunta deja de ser convexa.
3. **¿Por qué puede empeorar a quien ya estaba en 0.97?** Hay poco margen de mejora y
   pocos ejemplos de adaptación. Mover la frontera para corregir unos casos puede
   romper aciertos anteriores; el muestreo de una sola grabación añade ruido. El ajuste
   no garantiza mejora individual.

## Hito 5 · GRU y gradiente temporal

1. **Si `z_t=0` siempre, ¿qué aprende?** Por `h_t=(1-z_t)h_{t-1}+z_t h̃_t`, queda
   `h_T=h_0`; con el estado inicial cero, también `h̄=0`. La salida solo puede aprender
   el sesgo `c`, es decir, las frecuencias de clase, y no distingue señas. Si `z_t` es
   exactamente cero, las rutas por la candidata quedan bloqueadas; en una sigmoide real
   se aproxima a cero pero no llega exactamente.
2. **¿Para qué sirven `h_T` y `h̄`?** `h_T` resume el final y puede conservar orden;
   para que `x_1` afecte la pérdida por esa ruta, el gradiente atraviesa hasta `T-1`
   transiciones recurrentes. `h̄=T⁻¹Σh_t` entrega gradiente directamente a cada estado,
   incluido `h_1`, lo que crea una ruta corta para información temprana. Ninguna de las
   dos rutas garantiza que toda la información sobreviva.
3. **¿Por qué adaptar `V,c` es convexo y toda la GRU no?** Con los resúmenes recurrentes
   congelados, `V,c` son una regresión softmax sobre vectores fijos, como en el hito 4.
   Entrenar también las puertas hace que los vectores dependan de productos y funciones
   no lineales de parámetros, y aparecen óptimos locales y puntos silla.

**Derivación que pueden pedir sin código.** Si `d_t=∂L/∂h_t` incluye la contribución del
clasificador y de pasos posteriores, `a_z=W_z x_t+U_z h_{t-1}+b_z`, análogamente para
`a_r`, y `a_h=W_h x_t+U_h(r_t⊙h_{t-1})+b_h`, entonces

```text
dz   = d_t ⊙ (h̃_t - h_{t-1})
da_z = dz ⊙ z_t ⊙ (1-z_t)
da_h = (d_t ⊙ z_t) ⊙ (1-h̃_t²)
da_r = ((U_hᵀ da_h) ⊙ h_{t-1}) ⊙ r_t ⊙ (1-r_t)
∂L/∂h_{t-1} = d_t ⊙ (1-z_t) + U_zᵀ da_z
             + U_rᵀ da_r + (U_hᵀ da_h) ⊙ r_t
```

Al retroceder se suma además la contribución directa de `h̄` a cada `d_t`:
`V_mediaᵀ(ŷ-y)/T`; para `h_T` se suma también `V_finalᵀ(ŷ-y)`. Los gradientes de los
pesos de cada puerta se acumulan en todos los momentos porque comparten parámetros.
[`NOTAS_ESTUDIO.md`](NOTAS_ESTUDIO.md) da la derivación completa y
`tests/test_recurrente.py` la compara con diferencias finitas.

## Hito 6 · Medir errores antes de cambiar el modelo

1. **¿Por qué P6 no mide generalización?** Reutiliza participantes 01–09 ya empleados
   durante el desarrollo. Sirve como diagnóstico pareado para separar errores de
   extracción, segmentación y clasificación; no sustituye personas reservadas.
2. **¿Qué revela la ablación P2?** Al quitar forma, top-1 cae de `0.146` a `0.052`; al
   quitar posición cae a `0.126`. En esas condiciones el modelo depende mucho más de
   forma de mano que de posición. No prueba que el movimiento carezca de información:
   puede faltar en las fotos o no haberlo aprendido la arquitectura.
3. **¿Qué significa AUROC `0.566`?** Si se toma una seña conocida y una desconocida al
   azar, el puntaje de confianza ordena correctamente la conocida el `56.6 %` de las
   veces. `0.5` equivale al azar. Cambiar la temperatura de softmax puede calibrar la
   escala de probabilidades, pero no agrega información que separe ambas clases; no
   resuelve por sí solo este AUROC cercano a `0.5`.
4. **¿Por qué P7 eligió umbral por detección?** P7 corrige un fallo anterior al
   clasificador: MediaPipe pierde manos. La tasa de detección mide directamente ese
   mecanismo. Elegir por acierto de P1 en las mismas personas habría mezclado el efecto
   del detector con errores de la red y gastado más la validación.
