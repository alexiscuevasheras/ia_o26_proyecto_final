# Bitácora

Una fila por entrada. La evidencia es un link (https://…) o un archivo de esta carpeta
(por ejemplo `evidencia/2026-11-20-prueba.png`). Sin evidencia, la fila no cuenta.
Lo que ya queda en GitHub (commits, PRs, issues) no hace falta copiarlo aquí.
No subas caras ni datos personales: el repo es público.

| fecha | login | qué hice | evidencia |
|---|---|---|---|
| 2026-11-27 | Berny-mk | Grabé la sesión p1 con YO, ADIOS, COMER y DORMIR (10 repeticiones por glosa) y compartí el JSON en el Drive privado del equipo. El archivo no entra a Git porque `datos/` está ignorado. El PR enlazado documenta después el piloto conjunto p1+p2; es evidencia pública indirecta de mi sesión, pendiente de enlazar el registro privado de Drive. | https://github.com/alexiscuevasheras/ia_o26_proyecto_final/pull/2 |
| 2026-11-29 | nadiamed | Grabé mi sesión del dataset propio (alias p2: YO, ADIOS, COMER y DORMIR, 10 repeticiones cada una; una primera sesión se descartó porque la página cortaba cada repetición a los 5 s). Con la de p1 corrí P1 y P4 con `--propios`. Ojo: los aciertos de p1 y p2 están inflados porque las dos personas grabaron las mismas 4 glosas. Medido con el modelo de P8; falta repetir P1 y P4 con el de P9 y las 50 glosas. | https://github.com/alexiscuevasheras/ia_o26_proyecto_final/pull/2 |
| 2026-11-30 | nadiamed | N1: revisé el PR #1 (P8, P9, avatar y demo pública). Corrí las pruebas, comprobé que el 0.236 de P1 coincide con el 0.229 del modelo de la página con ITESO, mostré que las 2 pruebas que fallaban eran redondeo (los arreglos están en el PR #4) y anoté que P4 no adapta el mismo modelo que la página (N3). | https://github.com/alexiscuevasheras/ia_o26_proyecto_final/pull/1#issuecomment-7267059750 |
| 2026-12-02 | Berny-mk | Actualicé la carpeta «propios» del Drive del equipo con cuatro sesiones adicionales (`sesion_p3t1` a `sesion_p3t4`): 23 glosas distintas, 10 repeticiones por glosa, 230 muestras en total. Los JSON quedan fuera de Git. Falta confirmar si los cuatro alias son de la misma persona, revisar la calidad de cada sesión e importar las que sirvan; estos datos aún no entran al entrenamiento ni a los resultados. | https://github.com/alexiscuevasheras/ia_o26_proyecto_final/pull/12 (evidencia pública indirecta; falta enlace directo al Drive privado) |
