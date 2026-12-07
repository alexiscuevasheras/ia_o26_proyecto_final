"""P17 · ¿Cuánto voto le damos a la parte lineal del ensamble de la página?

Contexto: en las curvas de error de la red publicada (UAEMex 01–09 e ITESO), la cabeza lineal tiene un
tercio del voto pero, sola, no atina ninguna seña de la validación de T5, mientras que cada GRU y cada
TCN solas fallan entre 77 % y 85 % (el ensamble, 82.7 %). Aquí se prueba si quitarle voto ayuda, con la
receta que va a quedar en la página: la de hoy, entrenada también con el CICESE (P14).

DATOS DE VALIDACIÓN Y DE PRUEBA:
- Validación (decide), 7 personas: las sesiones de T5 de p1 y p2 (datos/secuencias_t5_validacion.npz:
  11 glosas, 220 señas) y el corpus de 22 señas (Zenodo 23744039, CC BY 4.0; docs/DATOS.md):
  c22_01 a c22_05, 9 glosas nuestras, 687 señas. T5 ya decidió P14 y P15; el corpus decide aquí por
  primera vez.
- Prueba final (NO se usa aquí): la sesión p4 de Alexis y uaemex-10 y 11 (B1), hasta que el modelo
  quede congelado al final del proyecto.

PROTOCOLO (fijado el 2026-12-07 antes de ver ningún número y aprobado por Nadia; no se cambia después):
- Dos experimentos, cada uno contra «actual» por separado: (1) sin lineal y (2) la lineal con la mitad
  del voto.
- Modelo: la receta de la página entrenada con el CICESE (UAEMex 01–09 con 3 extracciones, ITESO y
  CICESE), que es la que se va a publicar. Pesos (bloque GRU, bloque TCN, lineal), iguales dentro de
  cada bloque:
      actual       1/3    1/3    1/3
      sin_lineal   1/2    1/2    0
      mitad        5/12   5/12   1/6
  No se reentrena: el ensamble es softmax(Σ w log P) (modelos.combinar), así que las variantes vuelven
  a pesar los mismos miembros entrenados.
- Validación, 7 personas: T5 de p1 y p2 (220 señas) y el corpus c22_01 a c22_05 (687 señas). Medida:
  top-1 entre todas las glosas de cada persona, y luego el promedio simple de las 7 personas (cada
  persona pesa lo mismo).
- Una variante PASA solo si se cumplen las 4:
  (1) el promedio de las 7 personas sube al menos MEJORA (0.02) contra actual;
  (2) ninguna persona baja más de CAIDA_MAXIMA_PERSONA (0.03);
  (3) la prueba de signos permutados sobre las celdas persona × glosa (comun.prueba_por_celdas) da
      p < P_MAXIMA (0.025 = 0.05 / 2 variantes);
  (4) guarda de UAEMex: en los pliegues uaemex-01 a 06, entrenados exactamente como la guarda «cicese»
      de P14 (_pliegue / datos_guarda: cada uno con las otras personas de UAEMex 01–09 y el CICESE),
      el top-1 medio no baja más de TOLERANCIA_UAEMEX (0.01).
- Si pasan las dos: la de mayor promedio de las 7 personas; si difieren en menos de EMPATE (0.005),
  sin_lineal (es más simple). Si ninguna pasa: el modelo se queda como está y se reporta «no se
  demostró que ayude».
- La prueba final no se toca: ni la sesión p4 ni uaemex-10 y 11.

Implementación (no cambia las reglas):
- Cada miembro (6 GRU, 3 TCN y la lineal de modelos.MIEMBROS_PAGINA) se entrena por separado como lo
  hace ModeloExtracciones(ModeloEnsamble(...)): las 3 extracciones juntas como más datos, con y y la
  persona repetidas. Se guarda, por miembro, log P promediado sobre las 3 extracciones; como el
  ensamble es softmax(Σ w log P), recombinar esas salidas con los pesos de «actual» es exactamente el
  modelo de la página. Antes de decidir se comprueba que «actual» reproduce lo guardado por P14
  (datos/p14_cache/cicese: webcam.npz en T5 y uaemex-01…06.npz en la guarda).
- El corpus se carga igual que las sesiones propias (una extracción, repetida) y sus glosas se indexan
  con la lista de 280 de la red de webcam.
"""

from pathlib import Path

VARIANTES = {  # (bloque GRU, bloque TCN, lineal)
    "actual": (1 / 3, 1 / 3, 1 / 3),
    "sin_lineal": (1 / 2, 1 / 2, 0.0),
    "mitad": (5 / 12, 5 / 12, 1 / 6),
}
CANDIDATAS = ("sin_lineal", "mitad")
MEJORA = 0.02
CAIDA_MAXIMA_PERSONA = 0.03
P_MAXIMA = 0.05 / len(CANDIDATAS)
TOLERANCIA_UAEMEX = 0.01
EMPATE = 0.005
PREFERIDA_EN_EMPATE = "sin_lineal"
PERSONAS_T5 = ("p1", "p2")
PERSONAS_CORPUS = ("c22_01", "c22_02", "c22_03", "c22_04", "c22_05")
CACHE = Path("datos/p17_cache")
SALIDA = Path("resultados/p17_voto_lineal.json")
