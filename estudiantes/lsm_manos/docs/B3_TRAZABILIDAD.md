# B3: procedencia y límites de la evaluación en vivo

Avance del 2026-12-09. El formulario `web/evaluar.html` permite declarar por
intento si había adaptación previa y, opcionalmente, el SHA-256 completo del
modelo y su umbral efectivo. También registra la hora UTC. Son declaraciones
manuales: no demuestran qué modelo corrió en la otra pestaña. Si no se sabe,
se deja desconocido; no se rellena con el modelo que esté instalado después.

Los campos nuevos son aditivos en la exportación versión 1. El analizador
acepta los archivos anteriores y avisa por cada intento sin modelo identificado,
sin declaración de adaptación o con adaptación en la fase «antes». Una nota
antigua que menciona adaptación previa requiere revisión manual. Los intentos
permanecen en las métricas, incluidos los fallidos y los «no sé».

`analizar_vivo.py` guarda las huellas de los JSON originales, rechaza archivos
idénticos duplicados y evita agregar versiones o umbrales declarados distintos.
Para cada persona comprueba que haya al menos 30 glosas diferentes antes y
las mismas glosas y cantidades después. Ese mínimo de cantidad no acredita
independencia ni completa el protocolo: también se necesitan tres señantes,
la lista fijada antes de medir, las frases y las condiciones descritas en
`EVALUACION_HUMANA.md`. No ajustar el umbral con estas sesiones.

## Auditoría del piloto existente

```bash
PYTHONPATH=src .venv/bin/python -m lsm.palabras.analizar_vivo \
  datos/evaluaciones/evaluacion_p1_2026-12-08.json \
  --salida resultados/b3_p1_auditoria_20261209.json
```

El resultado conserva 15 intentos de p1, tres glosas en fase antes, sin fase
después: top-1 0/15, cobertura 10/15 y exactitud entre respuestas 0/10.
No hay modelo declarado y la primera nota menciona adaptación previa.
Ninguna persona cumple los mínimos de cantidad. No se cambió el archivo original
ni se atribuye este piloto al artefacto N16. B3 sigue pendiente de N4.
