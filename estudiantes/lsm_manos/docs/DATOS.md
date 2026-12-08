# Datos: qué verificamos y cómo

Verificado el 2026-11-20 contra la API de Zenodo, PyPI, npm y las páginas oficiales.
Lo que no se pudo confirmar dice «sin verificar».

## D1. Alfabeto estático LSM (21 letras)

| campo | valor |
|---|---|
| Registro | https://zenodo.org/records/10067509 (el DOI 10.5281/zenodo.10067508 es el concepto y resuelve a esta misma versión; es la única) |
| Título y autoría en Zenodo | «Mexican Sign Language Alphabet (static signs only)», creador: Ricardo Morfín |
| Licencia | CC BY 4.0 (hay que atribuir) |
| Archivo | `MSL-ABC.7z`, **4,810.9 MB**, md5 `d263efa295467f90a8a8ae93bb643f26` |
| Contenido | 279,716 JPG (~18 KB cada uno, ~5.0 GB descomprimido) |
| Clases | A B C D E F G H I L M N O P R S T U V W Y |

Listamos el contenido **sin descargar el archivo**: Zenodo acepta peticiones por rangos, así que
bajamos solo el encabezado (32 bytes) y el final (16 MB) donde 7z guarda el índice, y lo leímos con
`bsdtar -tvf`.

Estructura real (difiere un poco de la descripción: la carpeta es `lsm-abc-A`, no `lss-abc-A`):

```
MSL-ABC/<grupo>/<train|test>/<Letra>/S<participante>-<Letra>-<código>-<n>.jpg
```

- **Sí hay id de participante** en el nombre: `S1` a `S20`. Eso permite validación agrupada por participante.
- Prueba oficial: participantes **18 y 20** en los tres grupos. Entrenamiento: los otros 18.
- `<código>`: grupo A usa `4`, grupo C usa `5`, el grupo B usa `1`, `2` y `3` (probablemente un eje de rotación cada uno; sin verificar).
- Imágenes por grupo: A 83,264 train / 9,439 test; B 84,019 / 8,841; C 84,814 / 9,339. ~4,600 imágenes por participante en el grupo A.

Descarga verificada el 2026-11-20: el md5 coincide con el publicado. Todas las fotos son de 360 × 360.
En `lsm-abc-A/test` (9,439 fotos), MediaPipe detectó la mano en el 99.8 % (la letra D es la peor, 97.1 %)
y marcó todas como «Left».

Zenodo limita cada descarga a unos 0.6 MB/s (4.8 GB tardan más de 2 horas). Si la computadora se
duerme, se cortan las conexiones: conviene correrla con `caffeinate` y conectada a la corriente.

**Problema práctico:** es un solo 7z de 4.8 GB, así que no se puede bajar «un subconjunto» directamente.
Eso afecta el plan de Docker (sección 11 del plan); ver DECISIONES.md.

## D2. Alfabeto dinámico LSM (J, K, Ñ, Q, X, Z)

| campo | valor |
|---|---|
| Registro | https://zenodo.org/records/19154645 (v2; la v1 14689869 pesa 3.6 GB) |
| Autoría | Jesús Antonio Navarrete-López, Irvin Hussein López-Nava |
| Licencia | CC BY 4.0 |
| Archivos | `MSL-dynamic-signs-frontal.7z` 291.9 MB (md5 `f21cf359fe6297debdc686feff4650cc`), `MSL-dynamic-signs-perfil.7z` 289.4 MB (md5 `3a4a2152eaa3cf3b790143dae8247193`) |
| Nombres | `S<IdSujeto>-<Letra>-<Vista>-<Repetición>`; `train` = primeros 18 participantes, `test` = 2 restantes |
| Complementa | artículo DOI 10.1007/978-3-031-96255-4_11 (título y congreso sin verificar: Springer pide login) |

## D3. Dataset externo (solo prueba cruzada)

Mendeley Data, «Mexican Sign Language's Dactylology and Ten First Numbers», v1 (2023-05-30):
personas 1–5 (DOI 10.17632/5s4mt7xrd9.1) y 6–11 (DOI 10.17632/67htnzmwbb.1). Autoría: Mario Rodriguez,
Outmane Oubram (UAEM), Bassam Ali (UADY), Noureddine Lakouari (INAOE).

- Licencia: **CC BY-NC 3.0** (no comercial). Sirve para un proyecto escolar, pero hay que atribuir y
  no redistribuir los datos (de todas formas no se suben).
- Tamaño total y cómo identifican persona y letra en los nombres: sin verificar. La API da un enlace
  de descarga por archivo, sin login aparente.

## P1. Palabras: UAEMex «Mexican sign language dataset»

- Cita: Espejel, J.; Domínguez, L. Y.; Cervantes, J.; Cervantes, J. (2023). *Mexican sign language
  dataset*. Mendeley Data, V1. doi:10.17632/6rj76z6y3n.1 (Universidad Autónoma del Estado de México).
- Licencia: CC BY 4.0, verificada en la API pública de Mendeley (`data_licence`).
- Contenido verificado con la API: 31,417 archivos y 2.03 GB, de los cuales 31,415 son JPG, más
  `classes.xlsx` y un `.mov`. El zip en caché pesa 1,885,633,282 bytes.
- Estructura: `MSLwords1/<clase>/<persona><clase>/<cuadro>.jpg`. Son 249 clases y 11 personas
  (01–11); hay 2,447 carpetas de persona y clase, no 2,739, porque faltan algunas. Las personas 10
  y 11 tienen menos señas (163 y 86 carpetas).
- Unos 12 cuadros por seña. Fondo y ropa negros. **Las caras vienen pixeladas en el dataset.**
- `classes.xlsx` da el nombre en inglés de cada clase (número = carpeta). **Supuesto sin
  confirmar:** que el número del xlsx corresponde a la carpeta; se revisará con señas obvias
  (YO apunta al pecho, TÚ al frente).
- Detección: con el umbral por omisión (0.5), PoseLandmarker encuentra el cuerpo en 47 % de los
  cuadros y con 0.2 en 74 % (150 cuadros de prueba). El extractor usa 0.2 y toma la mediana de
  los hombros de cada seña.
- **Prueba final:** las personas 10 y 11, fijadas por regla (las dos con número más alto) antes
  de ver resultados.

## P2. Palabras: MX-ITESO-100

- Cita: Martínez Sánchez, V. H. (2026). *ITESO-MX-100*. Mendeley Data, V1. doi:10.17632/g45jkzys4f.1.
  Artículo: «Exploring a Novel Mexican Sign Language Lexicon Video Dataset», *Multimodal
  Technologies and Interaction* 7(8):83 (2023), doi:10.3390/mti7080083.
- Licencia: CC BY 4.0, verificada en la API.
- El artículo describe 100 señas, 5,000 videos y 3 personas. **Lo publicado en Mendeley son 49
  carpetas (de «Abrir» a «Él»):** 2,159 videos (2,107 MP4 y 52 MOV) que pesan 10.73 GB.
- No dice quién es quién. Teníamos la hipótesis de que el sufijo del archivo (`12`, `12_1`,
  `12_2`) era la persona. **Es falsa:** 1,854 de los 2,159 videos no tienen sufijo,
  y van numerados del 1 al ~52 por palabra. Como no sabemos quién es quién, ITESO se usa solo
  para entrenar, para el avatar y para P3; no se puede evaluar por persona con él.
- Bajamos los 2,159 videos (36 fallaron la primera vez y bajaron al reintentar). Cada uno tiene 75 cuadros a 15 fps
  (5 s), y la seña ocupa poco más de un segundo. MediaPipe ve el cuerpo en el 100 % de los
  cuadros y las dos manos en el 48 %, mucho mejor que en UAEMex.
- Videos de teléfono en condiciones no controladas. El extractor los baja a 15 cuadros por
  segundo y a 960 px de lado mayor.

## P3. Palabras: shorts de CONADIS

- Fuente: los shorts públicos del canal de YouTube de CONADIS (@ConadisGobMx): saludos, «atención» y
  casos de emergencia en LSM, cada uno con el nombre de la seña en el título.
- Permiso: el equipo tiene autorización por escrito de CONADIS para usarlos (fecha: pendiente de
  anotar). Condición: en el repo no puede haber caras ni video, solo puntos. Por eso los videos se
  quedan en `datos/crudos/conadis/videos/` y los puntos en `datos/secuencias_conadis.npz`, los dos
  fuera de Git; en el repo solo está `resultados/conadis_anotaciones.json`.
- De los 43 shorts se usan los 9 cuyo título es una sola palabra del vocabulario: BUENAS-TARDES,
  POR-FAVOR, NOS-VEMOS, BUENAS-NOCHES, BUENOS-DIAS, GRACIAS (dos), POLICIA y BOMBERO. Los demás son
  frases («pasa y siéntate») o palabras que el modelo no tiene (HOLA, SISMO…).
- Videos de 1080×1080 a 30 fps, de 2.6 a 4.4 s, una intérprete (alias A; nunca se guarda su
  nombre, aunque aparezca en el título). Cada seña empieza y termina en reposo. Una plantilla rosa
  tapa arriba un logo y abajo las manos en reposo, así que cada video se recorta a la intérprete
  y se toma solo el tramo de la seña (anotados por un agente y revisados por otro).
- Reproducir: `pip install yt-dlp`; bajar cada `url` del manifiesto con
  `yt-dlp -f "bv*[ext=mp4][height<=1080]" -o "datos/crudos/conadis/videos/%(id)s.%(ext)s" <url>` y luego
  `python -m lsm.palabras.extraer conadis resultados/conadis_anotaciones.json datos/secuencias_conadis.npz`.
- Uso: para el avatar (misma prioridad que ITESO, encima de las fotos de UAEMex). Una sola persona y
  una repetición por seña: no sirve para evaluar por persona.

## P4. Palabras: CICESE «Mexican Sign Language Glosses (Dynamic Signs)»

- Fuente: Zenodo, https://doi.org/10.5281/zenodo.18330565 (CICESE, Ensenada; publicado el
  2026-01-21). Licencia CC BY 4.0: se puede usar citando la fuente. Un .7z de 2.67 GB (md5
  eb2d79005661728a2e94150f4b8d8bdd) con un video MP4 por glosa y sujeto, de frente y con fondo verde.
- 119 glosas, sobre todo médicas y de emergencia, y 12 sujetos: 0 es intérprete profesional, 11 es
  una persona sorda y 1–10 son personas que no señan e imitaron un video modelo. Cada sujeto hizo
  cada glosa una vez; en 27 glosas falta el sujeto 11 y en 7 el 0.
- Error del dataset: la carpeta TEMPERATURA trae 10 copias exactas de los videos de FIEBRE
  (FIEBRE_*.mp4, mismo md5); `extraer.muestras_cicese` salta todo video con el nombre de otra
  glosa. Algunos archivos escriben la Ñ como «NY» (DAÑAR/DANYAR_0.mp4).
- Qué entra (`src/lsm/palabras/cicese_glosas.csv`): 17 glosas «exacta», con el mismo nombre que una
  nuestra con datos (entre ellas GRACIAS, POR-FAVOR, NOS-VEMOS, YO, SORDO y BONITO de T5), y 3
  «comprobada» (AYUDA → AYUDAR, CARRO → COCHE, BRAZOS → BRAZO). Para comprobarlas, el modelo de la
  página pone la glosa candidata en su top-5 en ≥ 92 % de sus videos; las «rechazadas» quedan en
  ≤ 8 % (BOMBEROS, COMO, ROSTRO). ESTAR queda como «nueva» porque el modelo no tiene ejemplos, igual
  que HOLA, que viene en el dataset y no está en el vocabulario. `resultados/cicese_revision.json`.
- Calidad: mediana de 30 cuadros por seña a 15 fps (de 7 a 138), alguna mano en el 90 % de los
  cuadros y cuerpo en el 100 %. El modelo de la página, que nunca vio a estas personas, acierta
  0.123 en las 17 glosas exactas eligiendo entre las 280, y 0.576 eligiendo solo entre ellas.
- Los videos (se ven las caras) se quedan en `datos/crudos/cicese/videos/` y los puntos en
  `datos/secuencias_cicese.npz`, los dos fuera de Git. Reproducir: bajar el .7z de Zenodo,
  descomprimirlo en `datos/crudos/cicese/videos/` y correr
  `python -m lsm.palabras.extraer cicese datos/crudos/cicese/videos datos/secuencias_cicese.npz`.

## P5. Palabras: videos de un canal de enseñanza de LSM (alias B)

- Fuente: videos públicos de YouTube de un canal de enseñanza de LSM, usados con autorización por escrito de su
  dueña (fecha: pendiente de anotar), con la misma condición que CONADIS: en el repo no hay caras ni video, solo
  `resultados/canal_lsm_anotaciones.json`. Los videos se quedan en `datos/crudos/canal_lsm/` y los puntos en
  `datos/secuencias_canal.npz`, los dos fuera de Git. La intérprete es la alias B; nunca se escribe su nombre.
- Cada video enseña varias señas: aparece la palabra en pantalla y la intérprete la hace dos veces. Se anota solo
  la primera (de que la mano sube a justo antes de la repetición) y se descartan el saludo, el título, las
  explicaciones y la despedida. Los cortes son a mano (hoja de contacto cada 0.25 s y velocidad de la punta del
  índice) y los revisó una integrante del equipo en video.
- Video de pronombres (626×360, 30 fps): YO, TÚ, ÉL, ELLA, NOSOTROS, USTEDES y ELLOS/ELLAS (la misma seña para
  las dos glosas). ELLA son dos partes: señalar a un lado y el índice en la barbilla. En NOSOTROS la mano queda
  casi fuera del cuadro. Los posesivos (MI, TU, SU, NUESTRO) no se anotaron porque no están en el vocabulario.
- Video de partes del cuerpo (626×360, 29 fps): CABEZA, CARA, OJOS, NARIZ, BOCA, OREJAS, BRAZO y PIES. Aquí las
  señas que solo señalan (ojo, nariz, oreja) no se repiten: la intérprete se queda quieta varios segundos mientras
  sale el letrero, así que el tramo es la subida más 1 s quieta. En las que se mueven, la repetición se buscó con la
  altura de la mano (palmaditas de CABEZA), la vuelta del dedo (CARA, BOCA) o por dónde va la mano sobre el otro
  brazo (BRAZO). BOCA son vueltas seguidas sin pausa (se tomó la primera); BRAZO, 4 pasadas (se tomaron 2); PIES
  se hace de frente y luego de lado (se tomó la de frente). Las otras 15 partes del cuerpo del video no están en
  el vocabulario.
- Limpieza de manos al extraer (`extraer.py`, solo para el canal). Revisado cuadro por cuadro dibujando los puntos
  sobre el video:
  - En los pronombres MediaPipe ve manos en el estampado de la blusa, y con **más** confianza que la mano real (en
    YO, a 0.5 solo queda la falsa): subir la confianza no sirve. Lo que las separa es el color bajo los huesos de
    la mano (`fraccion_de_piel`, YCrCb): mediana 1.00 en las reales y 0.21–0.36 en las falsas; se quitan las que
    tienen menos de 0.5 (el valle del histograma). Ese rango fijo falló en otros videos del canal con otra luz
    (en Interrogativas hasta la cara quedaba fuera y no pasaba ninguna mano real; en Días y Meses, 31 %), así que
    un punto también cuenta como piel si queda a ±10 (en Cr y Cb) del color de las mejillas de ella en ese video
    (`color_de_la_cara`). Con la unión pasan 98–100 % de las manos reales en ocho videos y ninguna de las 163
    manos falsas de la blusa (la más alta, 0.49). Para otro dataset hay que volver a medirlo.
  - `acomodar_manos`, por seña: se quita la mano que queda a más de 1 ancho de hombros de las dos muñecas cuando la
    pose ve las dos (en PIES, el dibujo del pie de la orilla del video era la «mano izquierda»); dos manos casi
    encimadas son la misma; y si la pose no ve la muñeca izquierda (en los pronombres la mano izquierda está abajo,
    fuera del cuadro) solo hay una mano, la derecha (B es diestra), y si quedan dos (la cara o el cuello también
    son piel) se queda la que sigue de donde iba.
  - Por seña, en el manifiesto (2026-12-07): `tapar` pinta de gris cajas del cuadro antes de MediaPipe, y
    `manos_juntas` apaga la regla de las encimadas. En PIES el dibujo del pie tiene color de piel y MediaPipe, que
    busca máximo dos manos, lo tomaba por mano en todos los cuadros: le quitaba el lugar a la segunda mano real y
    `acomodar_manos` lo quitaba después, ya sin ella (dos manos en 0 % de los cuadros). Con el dibujo tapado y
    `manos_juntas` (una mano va sobre la otra), dos manos en 39 %; en los demás cuadros una mano tapa a la otra.
    La regla de las encimadas no se cambió para todo el canal: en sus 268 señas, la distancia punto a punto de los
    pares que quita va de 0.22 a 1.96 palmas, sin un corte limpio entre «la misma mano dos veces» y «dos manos».
  - Acercamiento (2026-12-07, **apagado** por omisión; `extraer canal ... --acercamiento` lo prende): un segundo detector
    mira la zona de la persona ampliada al doble (1.2 anchos de hombro a cada lado y desde 0.6 arriba de la nariz) y agrega
    las manos que el cuadro entero no vio. PIES pasa de 39 % a 86 % de cuadros con dos manos (con una zona de 1.8 y 1.0,
    79 % y el dibujo de la nariz entraba como mano en NARIZ; con 0.8 y 0.3, 61 %), y en todo el canal de 26 % a 29 %. Pero
    ese porcentaje cuenta copias de la misma mano: con acercamiento hay más confusiones (78 contra 58 con la primera medida;
    36 copias contra 24 que quita la limpieza final) y manos deformes en CAMIONETA. AYUDAR casi no cambia. La integrante
    decide mirando `web/revision_manos.html` (N23 de `docs/NOTAS_ESTUDIO.md`).
  - `limpiar_confusiones`, el último paso (2026-12-07, **encendida** por omisión; `--sin-limpieza` la apaga y
    `extraer limpiar` la aplica a un .npz ya extraído): sigue a cada mano por su posición y su forma para que cada ranura
    siga a la misma mano todo el clip. Quita copias (la misma mano en las dos ranuras; se queda la detección más
    completa) y regresa a su ranura los tramos en que una mano sale del otro color: en medio de su pista,
    de hasta 4 cuadros, o hasta 15 si la pose lo apoya; al principio o al final de la pista, también
    (la mano izquierda que sube sale roja hasta que la pose ve su muñeca:
    TECHO, MESA, PARED, ABRAZAR, LEER). Una aparición de hasta 4 cuadros del otro lado del cuerpo pasa al otro brazo
    si la muñeca que estima la pose está junto a ella; si no, se quita. Si la ranura destino está ocupada decide la
    pose, o se queda la detección más completa si las dos están juntas; si no se puede decidir, la mano se quita
    (mejor un hueco, que el avatar rellena, que el brazo equivocado). No toca las señas `manos_juntas` (PIES).
    Cambia 283 cuadros de 60 señas sin acercamiento y 298 de 60 con él. De los 124 grupos de cuadros que cambia,
    revisados en video (el primero, el de en medio y el último de cada grupo): 113 bien, 7 dudosos (manos juntas
    en AUTOBÚS, BARCO y POR-FAVOR, desenfoque en BICICLETA, el puño en AÑO) y 4 manos falsas a las que solo les
    cambia el color (los dibujos de HACER y BIEN, una raya en TÍA, el codo en ROPERO). No quita manos falsas del
    lado correcto del cuerpo ni dibujos que duran toda la seña (en HACER la mano izquierda real sigue roja 16
    cuadros), ni arregla las manos deformes que agrega el acercamiento (CAMIONETA). Una mano falsa de pocos cuadros
    del lado contrario se queda si la otra mano está cerca del centro del cuerpo (no se sabe cuál es cuál).
  - En el avatar, el clip del canal gana a los de ITESO, CONADIS y UAEMex, pero no a las grabaciones propias
    (`animaciones.PRIORIDAD`, decisión del equipo del 2026-12-07): 20 glosas que usaban ITESO pasan al canal.
  - Resultado: en los pronombres queda solo la mano derecha (69–91 % de los cuadros; antes había dos manos en
    hasta 87 %), y las señas del cuerpo pierden sus segundas manos falsas. NOSOTROS se queda con mano en 12 % de
    los cuadros (la mano va casi fuera del cuadro): no sirve para el avatar ni aporta para entrenar.
  - En el avatar el canal ya no usa `sin_mano_ajena` (en los pronombres la pose pone el brazo derecho fuera del
    cuadro y quitaría la mano real) y respeta el brazo que le dio `extraer.py` (`con_lado_de_la_pose`), en vez
    del seguimiento por continuidad, que mandaba la mano real al brazo izquierdo cuando entraba sola.
  - Se probó y no funcionó: confirmar cada mano con un recorte ampliado (a 0.5 se pierden las reales), la quiralidad
    3D (las falsas también salen «derechas») y quedarse con la pista que más se mueve (la falsa tiembla y suma más
    recorrido que la real quieta). Queda un detalle en YO: al inicio, 5 cuadros toman el antebrazo mientras la mano
    sube borrosa.
- Los otros videos del canal (2026-12-06): agentes revisaron los 44 restantes con una foto por segundo y encontraron
  146 glosas del vocabulario con letrero propio; la integrante eligió qué cortar, con indicaciones por seña (palabras
  compuestas como «Comedor» = MESA + COMER + SILLAS, frases, dónde empieza o termina). Ocho agentes cortaron 260
  señas con la misma regla y ella revisó cada una en video: **252 aprobadas** (8 rehechas en una segunda pasada) y 8
  descartadas (en «descartadas» del manifiesto, con el motivo: «Hasta luego» es HASTA y no NOS-VEMOS, dibujos que
  tapan las manos, señas que no se separan de la de al lado). MESA tiene dos señas en el canal y se guardan las dos.
  En total el canal da 268 señas de 173 glosas; tras la limpieza, la mediana de cuadros con mano es 0.97 y solo 3
  señas tienen mano en menos de la mitad de sus cuadros (NOSOTROS del video de pronombres, YO de Bebidas y ESCUCHAR).
- - Uso: para el avatar (prioridad 2, como ITESO y CONADIS; las grabaciones propias siguen primero; para que la
  página los use hay que regenerar `modelos/animaciones.json` agregando `datos/secuencias_canal.npz` a
  `--secuencias`: es la extracción sin opciones, ya limpia; no las `*_sin_limpiar.npz`). Una persona y una repetición
  por seña: no sirve para entrenar ni para evaluar el reconocimiento.
- Reproducir: `yt-dlp --js-runtimes node -f 134 -o "datos/crudos/canal_lsm/%(id)s.%(ext)s" <url>` y luego
  `python -m lsm.palabras.extraer canal resultados/canal_lsm_anotaciones.json datos/secuencias_canal.npz` (con la limpieza
  y sin acercamiento). Las cuatro versiones de `web/revision_manos.html` salen de extraer con `--sin-limpieza` (con y sin
  `--acercamiento`, en `datos/secuencias_canal_sin_limpiar.npz` y `datos/secuencias_canal_acercamiento_sin_limpiar.npz`),
  de `extraer limpiar` sobre cada una (`datos/secuencias_canal_limpia.npz` y `datos/secuencias_canal_acercamiento_limpia.npz`)
  y de `python -m lsm.palabras.revision_manos`, que escribe solo puntos en `web/revision_manos/`. El generador se niega si
  una base ya está limpia. Para que salgan los mismos archivos hacen falta los videos en `datos/crudos/canal_lsm/`: sin
  ellos los tiempos de cada cuadro son aproximados (cambian `t0` y `dt` en 66 de los 110 archivos de seña e `indice.json`)
  y la página ya no pone el video debajo de los puntos.

## Vocabulario

`src/lsm/palabras/vocabulario.csv` asigna a cada clase una glosa en español y sinónimos (para la
voz). Lo tradujimos nosotros desde los nombres en inglés de UAEMex y los nombres en español de
ITESO, así que puede tener errores. Las glosas que aparecen en los dos datasets se unen; la
misma glosa puede tener variantes regionales distintas.

## Herramientas

- MediaPipe Python `mediapipe==1.2.3` (Apache 2.0, publicado el 2026-11-11), con ruedas `py3` para
  macOS arm64, Linux x86_64/aarch64 y Windows.
- Web: `@mediapipe/tasks-vision@1.2.3` (Apache 2.0).
- Modelo `hand_landmarker.task`: 7.8 MB (más de 5 MB, **nunca va al repo**). La página oficial lo
  enlaza en https://huggingface.co/litert-community/MediaPipe-HandLandmarker-Full ; también responde
  `storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task`.
  Licencia del modelo: sin verificar (falta leer la tarjeta del modelo).
- Modelo `pose_landmarker_full.task`: 9,398,198 bytes, bajado de
  `storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task`.
  También va en `modelos/` y nunca al repo.
- Lateralidad: según la documentación, izquierda y derecha son las del sujeto, y una imagen reflejada
  invierte la etiqueta. Hay que probarlo con la cámara en modo espejo.

## Trabajo previo (pendiente de leer)

- Gortarez-Pelayo, Navarrete-López, López-Nava, «Enhancing Keypoint Selection for Hand Model in
  Recognition of Mexican Sign Language Alphabet», *Computación y Sistemas*: **no lo encontramos todavía**
  (ni URL ni DOI); no citaremos su F1 hasta leerlo.
- daktilos.cicese.mx: el certificado TLS del sitio falló al consultarlo; sin verificar.
