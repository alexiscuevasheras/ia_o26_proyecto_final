"""Saca de cada seña la secuencia de puntos de las dos manos y del cuerpo.

Por cada cuadro: 33 puntos del cuerpo (PoseLandmarker) y hasta 2 manos de
21 puntos (HandLandmarker). Las manos se asignan al brazo del cuerpo cuya
muñeca queda más cerca, no a la etiqueta Left/Right de MediaPipe: con dos
manos esa etiqueta se confunde a menudo y el cuerpo es más estable.

Las fotos de una seña de UAEMex son cuadros seguidos. Con --video se leen
como un video (cuadros a 15 fps inventados): MediaPipe sigue cada mano desde
el cuadro anterior en vez de buscar la palma desde cero en cada foto, igual
que la página en vivo (web/camara.js). Con --recortes, en las fotos con
menos de dos manos se vuelven a buscar en 6 recortes que se traslapan
(2/3 del alto, así que el detector ve la mano el doble de grande). Ver P8.

Solo se guardan puntos. Las fotos y los videos (que muestran caras) se
quedan en datos/crudos/ y nunca se suben.

Con «conadis» la raíz es el manifiesto de anotaciones (resultados/conadis_anotaciones.json):
por video, la glosa (la dice el título del short), un alias de intérprete, el recorte que deja
solo a la persona y el tramo de la seña. Los videos están en datos/crudos/conadis/videos/.

Con «cicese» la raíz es la carpeta de videos del dataset «Mexican Sign Language Glosses (Dynamic
Signs)» del CICESE (Zenodo 10.5281/zenodo.18330565, CC BY 4.0): <GLOSA>/<GLOSA>_<sujeto>.mp4, 12
personas. Se extraen las 119 glosas; cuáles entran al vocabulario lo dice cicese_glosas.csv.

Con «canal» la raíz es resultados/canal_lsm_anotaciones.json: videos de un canal de enseñanza de LSM
(autorizado por su dueña) con varias señas cada uno; por seña, la glosa y el tramo (sin la
repetición). Los videos están en datos/crudos/canal_lsm/.

Uso:
    python -m lsm.palabras.extraer uaemex datos/crudos/uaemex datos/secuencias_uaemex.npz
    python -m lsm.palabras.extraer iteso datos/crudos/iteso datos/secuencias_iteso.npz
    python -m lsm.palabras.extraer conadis resultados/conadis_anotaciones.json datos/secuencias_conadis.npz
    python -m lsm.palabras.extraer cicese datos/crudos/cicese/videos datos/secuencias_cicese.npz
    python -m lsm.palabras.extraer canal resultados/canal_lsm_anotaciones.json datos/secuencias_canal.npz
"""

import argparse
import os
import re
import unicodedata
from concurrent.futures import ProcessPoolExecutor
from dataclasses import dataclass
from pathlib import Path

import cv2
import mediapipe as mp
import numpy as np
from mediapipe.tasks.python import BaseOptions, vision

MODELO_MANOS = Path("modelos/hand_landmarker.task")
MODELO_CUERPO = Path("modelos/pose_landmarker_full.task")
MUNECA_IZQ, MUNECA_DER = 15, 16  # en el cuerpo: lados anatómicos de la persona
FPS_ITESO = 15  # los videos van a 30 o 60 fps; 15 basta para el movimiento de una seña


@dataclass(frozen=True)
class Muestra:
    """Una repetición de una seña: sus cuadros vienen de fotos o de un video."""
    dataset: str
    clase: str
    persona: str
    ident: str
    archivos: tuple  # fotos en orden, o un solo video
    recorte: tuple = None  # (x0, y0, x1, y1) en fracciones del cuadro: solo la persona
    tramo: tuple = None  # (t_inicio, t_fin) en segundos: solo la seña
    tapar: tuple = ()  # cajas (x0, y0, x1, y1) en fracciones del cuadro que se pintan antes de MediaPipe
    manos_juntas: bool = False  # canal: la seña lleva una mano encima de la otra (acomodar_manos)


def muestras_uaemex(raiz):
    """.../MSLwords1/<clase>/<persona><clase>/<cuadros>.jpg (el zip de Mendeley
    agrega carpetas arriba de MSLwords1)."""
    muestras = []
    base = next(raiz.rglob("MSLwords1"))
    for carpeta in sorted(base.glob("*/*")):
        fotos = tuple(sorted(carpeta.glob("*.jpg")))
        if carpeta.is_dir() and fotos:
            clase = carpeta.parent.name
            muestras.append(Muestra("uaemex", clase, carpeta.name[:-len(clase)] or "?", carpeta.name, fotos))
    return muestras


def sin_acentos(texto):
    return unicodedata.normalize("NFKD", texto).encode("ascii", "ignore").decode().upper()


def muestras_iteso(raiz):
    """<Palabra>/<video>. La página no dice quién es quién: el nombre del
    archivo («12», «12_1», «12_2», «IMG_5922») es la única pista y se guarda."""
    muestras = []
    for video in sorted(p for p in raiz.glob("*/*") if p.suffix.lower() in (".mp4", ".mov")):
        clase = sin_acentos(re.sub(r"\s+\d+$", "", video.parent.name))
        muestras.append(Muestra("iteso", clase, "?", f"{video.parent.name}/{video.stem}", (video,)))
    return muestras


CARPETA_CONADIS = Path("datos/crudos/conadis/videos")


def muestras_conadis(manifiesto, carpeta=CARPETA_CONADIS):
    """Los shorts de CONADIS marcados como usables en el manifiesto. La clase es la glosa y
    la persona, el alias del intérprete (nunca su nombre)."""
    import json
    muestras = []
    for v in json.loads(Path(manifiesto).read_text())["videos"]:
        if not v["usable"]:
            continue
        r = v["recorte"]
        muestras.append(Muestra("conadis", v["glosa"], v["interprete"], v["id"], (carpeta / f"{v['id']}.mp4",),
                                (r["x0"], r["y0"], r["x1"], r["y1"]), (v["t_inicio"], v["t_fin"])))
    return muestras


CARPETA_CICESE = Path("datos/crudos/cicese/videos")


def muestras_cicese(raiz=CARPETA_CICESE):
    """Un video por glosa y sujeto: <GLOSA>/<GLOSA>_<sujeto>.mp4 (el .7z de Zenodo agrega una carpeta
    arriba). La clase es el nombre de la carpeta del CICESE (cicese_glosas.csv la traduce) y la
    persona, el número de sujeto (0 intérprete, 11 persona sorda, 1–10 personas que no señan)."""
    def igual(nombre):  # algunos archivos escriben la Ñ como «NY» (DAÑAR/DANYAR_0.mp4)
        return unicodedata.normalize("NFC", nombre).replace("Ñ", "NY")

    muestras, saltados = [], []
    for video in sorted(Path(raiz).rglob("*.mp4")):
        m = re.fullmatch(r"(.+)_(\d+)", unicodedata.normalize("NFC", video.stem))
        carpeta = unicodedata.normalize("NFC", video.parent.name)
        if m is None:
            raise ValueError(f"nombre inesperado en CICESE: {video}")
        if igual(m.group(1)) != igual(carpeta):  # TEMPERATURA/ trae copias exactas de FIEBRE_*.mp4
            saltados.append(f"{carpeta}/{video.name}")
            continue
        muestras.append(Muestra("cicese", carpeta, m.group(2), f"{carpeta}/{carpeta}_{m.group(2)}", (video,)))
    if saltados:
        print(f"CICESE: se saltan {len(saltados)} videos con el nombre de otra glosa: {', '.join(saltados[:3])}…")
    return muestras


CARPETA_CANAL = Path("datos/crudos/canal_lsm")


def muestras_canal(manifiesto, carpeta=CARPETA_CANAL):
    """Una muestra por seña anotada: el mismo video con su tramo (sin la repetición). La clase es la
    glosa y la persona, el alias de la intérprete (nunca su nombre)."""
    import json
    muestras = []
    for v in json.loads(Path(manifiesto).read_text())["videos"]:
        recorte = v.get("recorte")
        caja = None if recorte is None else (recorte["x0"], recorte["y0"], recorte["x1"], recorte["y1"])
        for n, s in enumerate(v["senas"]):
            video = carpeta / f"{v['id']}.mp4"
            muestras.append(Muestra("canal", s["glosa"], v["interprete"], f"{v['id']}/{n:02d}", (video,), caja,
                                    (s["t_inicio"], s["t_fin"]), tuple(tuple(c) for c in s.get("tapar", ())),
                                    bool(s.get("manos_juntas", False))))
    return muestras


def tapar(bgr, cajas):
    """Copia del cuadro con cada caja (x0, y0, x1, y1), en fracciones, pintada de gris. Es para los
    dibujos que el video pone junto a la persona: en PIES del canal, el dibujo de un pie con color de piel
    que MediaPipe toma por mano. Como busca máximo dos manos, el dibujo le quitaba el lugar a la segunda
    mano real (salía en todos los cuadros), y acomodar_manos lo quitaba después, ya sin la otra mano."""
    if not cajas:
        return bgr
    bgr = bgr.copy()
    alto, ancho = bgr.shape[:2]
    for x0, y0, x1, y1 in cajas:
        bgr[int(round(y0 * alto)):int(round(y1 * alto)), int(round(x0 * ancho)):int(round(x1 * ancho))] = 128
    return bgr


def recortar(bgr, recorte):
    """El cuadro reducido a la caja (x0, y0, x1, y1) en fracciones; sin caja, igual."""
    if not recorte:
        return bgr
    alto, ancho = bgr.shape[:2]
    x0, y0, x1, y1 = recorte
    return bgr[int(round(y0 * alto)):int(round(y1 * alto)), int(round(x0 * ancho)):int(round(x1 * ancho))]


# Con 0.3, en UAEMex no se ve mano en 27 % de los cuadros; con 0.1, en 15 %, y la GRU
# reconoce mejor (P7). La página usa el mismo valor (web/camara.js).
CONFIANZA_MANOS = 0.1
_detectores = None
_confianza_manos = CONFIANZA_MANOS
_fotos_como_video = False
_recortes = False
_solo_piel = False
SEPARACION_MINIMA = 0.08  # entre muñecas, en fracción de la imagen: más cerca es la misma mano

# Canal (alias B): en el video de pronombres MediaPipe ve manos en el estampado de la blusa, y con más
# confianza que la mano real (en YO, a 0.5 solo queda la falsa), así que subir la confianza no sirve.
# Lo que sí las separa es el color bajo los huesos de la mano: en las reales casi todo es piel (mediana
# 1.00) y en las falsas, tela blanca con estampado (0.21–0.36). PIEL_MINIMA es el valle del histograma
# de los pronombres (casi nada entre 0.5 y 0.9). Solo se usa donde se comprobó: el rango de piel en
# YCrCb es fijo y con otra piel u otra luz habría que volver a medirlo.
SOLO_PIEL_EN = {"canal"}
PIEL_MINIMA = 0.5
PIEL_CR, PIEL_CB, PIEL_Y_MINIMA = (135, 175), (80, 130), 60
# El rango fijo se midió con los dos primeros videos; en otros videos del canal la imagen tira a azul o a
# rosa y hasta la cara queda fuera (Interrogativas: 0 % de manos reales pasaban; Días y Meses, 31 %). Por
# eso un punto también es piel si su color queda a ±PIEL_CERCA_DE_LA_CARA (en Cr y en Cb) del color de las
# mejillas de ella en ese video (color_de_la_cara). La unión de las dos reglas deja pasar 98–100 % de las
# manos reales en ocho videos, también las levantadas frente a la ventana que la luz pinta de azul, y
# ninguna de las 163 manos falsas de la blusa (la más alta llega a 0.49).
PIEL_CERCA_DE_LA_CARA = 10
_cara = None  # color (Y, Cr, Cb) de la cara en el video que se está extrayendo
HUESOS_MANO = [(0, 1), (1, 2), (2, 3), (3, 4), (0, 5), (5, 6), (6, 7), (7, 8), (5, 9), (9, 10), (10, 11), (11, 12),
               (9, 13), (13, 14), (14, 15), (15, 16), (13, 17), (17, 18), (18, 19), (19, 20), (0, 17)]
# Y después, por seña (acomodar_manos): una mano que queda lejos de las dos muñecas del cuerpo cuando la
# pose ve las dos es otra cosa (en PIES, el dibujo del pie de la orilla del video); dos manos casi encimadas
# son la misma detectada dos veces; y si la pose no ve la muñeca del brazo no dominante (los pronombres: la
# mano izquierda está abajo, fuera del cuadro) solo hay una mano, la dominante: si quedan dos (la otra suele
# ser la cara o el cuello, que también son piel), la que sigue de donde iba. B es diestra.
DOMINANTE_CANAL = 1
LEJOS_DE_LAS_MUNECAS = 1.0  # anchos de hombro
ENCIMADAS = 0.5  # distancia entre los centros de dos manos, en largos de palma: menos es la misma mano
MUNECA_VISIBLE = 0.5


def _iniciar(modo, confianza_manos=CONFIANZA_MANOS, fotos_como_video=False, recortes=False, solo_piel=False):
    global _detectores, _confianza_manos, _fotos_como_video, _recortes, _solo_piel
    _confianza_manos, _fotos_como_video, _recortes, _solo_piel = confianza_manos, fotos_como_video, recortes, solo_piel
    corriendo = vision.RunningMode.VIDEO if modo == "video" else vision.RunningMode.IMAGE
    manos = vision.HandLandmarker.create_from_options(vision.HandLandmarkerOptions(
        base_options=BaseOptions(model_asset_path=str(MODELO_MANOS)), running_mode=corriendo,
        num_hands=2, min_hand_detection_confidence=confianza_manos, min_hand_presence_confidence=confianza_manos))
    # Con 0.5 (el valor por defecto) el cuerpo sale en 47 % de los cuadros de UAEMex
    # (ropa negra sobre fondo negro y caras pixeladas); con 0.2, en 74 %.
    cuerpo = vision.PoseLandmarker.create_from_options(vision.PoseLandmarkerOptions(
        base_options=BaseOptions(model_asset_path=str(MODELO_CUERPO)), running_mode=corriendo,
        min_pose_detection_confidence=0.2, min_pose_presence_confidence=0.2))
    _detectores = (manos, cuerpo)


def puntos_de_cuadro(rgb, tiempo_ms=None):
    """Puntos de un cuadro. Mano 0 = la del brazo izquierdo de la persona,
    mano 1 = la del derecho; NaN si falta. Además de las coordenadas de imagen
    se guardan las «world» de MediaPipe (metros, origen en la cadera o en el
    centro de la mano): con ellas se anima el avatar en 3D."""
    manos_det, cuerpo_det = _detectores
    imagen = mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(rgb))
    if tiempo_ms is None:
        r_manos, r_cuerpo = manos_det.detect(imagen), cuerpo_det.detect(imagen)
    else:
        r_manos = manos_det.detect_for_video(imagen, tiempo_ms)
        r_cuerpo = cuerpo_det.detect_for_video(imagen, tiempo_ms)

    cuerpo = np.full((33, 4), np.nan, np.float32)
    cuerpo_3d = np.full((33, 3), np.nan, np.float32)
    if r_cuerpo.pose_landmarks:
        cuerpo[:] = [(p.x, p.y, p.z, p.visibility) for p in r_cuerpo.pose_landmarks[0]]
        cuerpo_3d[:] = [(p.x, p.y, p.z) for p in r_cuerpo.pose_world_landmarks[0]]
    detectadas = _manos_de(r_manos)
    if _recortes and tiempo_ms is None and len(detectadas) < 2:
        detectadas += manos_en_recortes(rgb, manos_det, detectadas)
    if _solo_piel:
        detectadas = [(mano, mundo) for mano, mundo in detectadas if fraccion_de_piel(rgb, mano, _cara) >= PIEL_MINIMA]
    manos = np.full((2, 21, 3), np.nan, np.float32)
    manos_3d = np.full((2, 21, 3), np.nan, np.float32)
    for mano, mundo in detectadas:
        lado = lado_de_mano(mano, cuerpo, manos)
        manos[lado], manos_3d[lado] = mano, mundo
    return cuerpo, manos, cuerpo_3d, manos_3d


def fraccion_de_piel(rgb, mano, cara=None):
    """Fracción de puntos sobre los huesos de la mano (5 por hueso) con color de piel en YCrCb: dentro del
    rango fijo o, si se da `cara` (Y, Cr, Cb), cerca del color de la cara."""
    alto, ancho = rgb.shape[:2]
    ycc = cv2.cvtColor(np.ascontiguousarray(rgb), cv2.COLOR_RGB2YCrCb)
    t = np.linspace(0, 1, 5)[:, None]
    puntos = np.concatenate([mano[u, :2] * (1 - t) + mano[v, :2] * t for u, v in HUESOS_MANO])
    x = np.clip((puntos[:, 0] * ancho).astype(int), 0, ancho - 1)
    y = np.clip((puntos[:, 1] * alto).astype(int), 0, alto - 1)
    Y, cr, cb = ycc[y, x].T.astype(int)
    piel = (cr >= PIEL_CR[0]) & (cr <= PIEL_CR[1]) & (cb >= PIEL_CB[0]) & (cb <= PIEL_CB[1])
    if cara is not None:
        piel |= (np.abs(cr - cara[1]) <= PIEL_CERCA_DE_LA_CARA) & (np.abs(cb - cara[2]) <= PIEL_CERCA_DE_LA_CARA)
    return float((piel & (Y > PIEL_Y_MINIMA)).mean())


_pose_imagen = None


def color_de_la_cara(video, t_inicio, t_fin, muestras=8):
    """Mediana (Y, Cr, Cb) de las dos mejillas (entre el ojo y la comisura de cada lado, lejos de la nariz,
    que la mano suele tapar) en `muestras` cuadros del tramo; None si la pose no ve la cara."""
    global _pose_imagen
    if _pose_imagen is None:
        _pose_imagen = vision.PoseLandmarker.create_from_options(vision.PoseLandmarkerOptions(
            base_options=BaseOptions(model_asset_path=str(MODELO_CUERPO)), running_mode=vision.RunningMode.IMAGE))
    cap = cv2.VideoCapture(str(video))
    colores = []
    for t in np.linspace(t_inicio, t_fin, muestras):
        cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000)
        ok, bgr = cap.read()
        if not ok:
            continue
        r = _pose_imagen.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB))))
        if not r.pose_landmarks:
            continue
        lm, (alto, ancho) = r.pose_landmarks[0], bgr.shape[:2]
        for ojo, boca in ((2, 9), (5, 10)):
            x, y = int((lm[ojo].x + lm[boca].x) / 2 * ancho), int((lm[ojo].y + lm[boca].y) / 2 * alto)
            parche = bgr[max(0, y - 3):y + 4, max(0, x - 3):x + 4]
            if parche.size:
                colores.append(np.median(cv2.cvtColor(parche, cv2.COLOR_BGR2YCrCb).reshape(-1, 3), axis=0))
    cap.release()
    return np.median(colores, axis=0) if colores else None


def _muneca_visible(cuerpo, brazo):
    w = cuerpo[(MUNECA_IZQ, MUNECA_DER)[brazo]]
    return bool(np.isfinite(w[:2]).all() and 0 <= w[0] <= 1 and 0 <= w[1] <= 1 and w[3] >= MUNECA_VISIBLE)


def acomodar_manos(cuerpo, manos, manos_3d, aspecto, dominante=DOMINANTE_CANAL, lejos=LEJOS_DE_LAS_MUNECAS,
                   manos_juntas=False):
    """Copias de `manos` y `manos_3d` (F, 2, 21, 3) con las reglas de arriba, cuadro por cuadro. Con
    `manos_juntas` (marcado a mano en el manifiesto, p. ej. PIES: una mano sobre la otra) no se aplica la
    regla de las encimadas: ahí dos manos reales tienen los centros a menos de media palma. En las 268
    señas del canal la distancia punto a punto de los pares que esa regla quita va de 0.22 a 1.96 palmas,
    sin un corte limpio entre «la misma mano dos veces» y «dos manos encimadas», así que no se cambió la
    regla para todas."""
    manos, manos_3d = manos.copy(), manos_3d.copy()
    a = np.array([aspecto, 1.0])
    hombros = np.linalg.norm((cuerpo[:, 11, :2] - cuerpo[:, 12, :2]) * a, axis=1)
    ancho = float(np.nanmedian(hombros)) if np.isfinite(hombros).any() else 0.25
    nd = 1 - dominante
    ultima = None  # dónde iba la mano dominante
    quitar = lambda f, s: (manos[f, s].fill(np.nan), manos_3d[f, s].fill(np.nan))
    for f in range(len(manos)):
        visibles = [b for b in (0, 1) if _muneca_visible(cuerpo[f], b)]
        vistas = lambda: [s for s in (0, 1) if np.isfinite(manos[f, s, 0, 0])]
        if len(visibles) == 2:
            for s in vistas():
                d = min(np.linalg.norm((manos[f, s, 0, :2] - cuerpo[f, (MUNECA_IZQ, MUNECA_DER)[b], :2]) * a) for b in (0, 1))
                if d / ancho > lejos:
                    quitar(f, s)
        if len(vistas()) == 2 and not manos_juntas:
            palma = np.mean([np.linalg.norm((manos[f, s, 9, :2] - manos[f, s, 0, :2]) * a) for s in (0, 1)])
            centros = [manos[f, s, :, :2].mean(axis=0) * a for s in (0, 1)]
            if np.linalg.norm(centros[0] - centros[1]) < ENCIMADAS * palma:
                quitar(f, nd)
        if nd not in visibles and vistas():
            if len(vistas()) == 2:
                referencia = ultima if ultima is not None else cuerpo[f, (MUNECA_IZQ, MUNECA_DER)[dominante], :2] * a
                lejana = max((0, 1), key=lambda s: np.linalg.norm(manos[f, s, 0, :2] * a - referencia)
                             if np.isfinite(referencia).all() else s == nd)
                quitar(f, lejana)
            s = vistas()[0]
            if s != dominante:
                manos[f, dominante], manos_3d[f, dominante] = manos[f, s].copy(), manos_3d[f, s].copy()
                quitar(f, s)
        if np.isfinite(manos[f, dominante, 0, 0]):
            ultima = manos[f, dominante, 0, :2] * a
    return manos, manos_3d


def _manos_de(resultado):
    """[(puntos de imagen, puntos «world»)] de un resultado de HandLandmarker."""
    def arreglo(puntos):
        return np.array([(p.x, p.y, p.z) for p in puntos], np.float32)
    pares = zip(resultado.hand_landmarks, resultado.hand_world_landmarks)
    return [(arreglo(lm), arreglo(mundo)) for lm, mundo in pares]


def manos_en_recortes(rgb, detector, ya):
    """Manos nuevas (hasta completar dos) halladas en recortes cuadrados de 2/3 del
    alto: tres a lo ancho por dos a lo alto. Las coordenadas se pasan a las de la
    imagen completa; una mano cuya muñeca queda a menos de SEPARACION_MINIMA de
    otra ya hallada es la misma y se ignora."""
    alto, ancho = rgb.shape[:2]
    lado = 2 * alto // 3
    nuevas = []
    for x0 in (0, (ancho - lado) // 2, ancho - lado):
        for y0 in (0, alto - lado):
            recorte = np.ascontiguousarray(rgb[y0:y0 + lado, x0:x0 + lado])
            for mano, mundo in _manos_de(detector.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=recorte))):
                mano[:, 0] = (mano[:, 0] * lado + x0) / ancho
                mano[:, 1] = (mano[:, 1] * lado + y0) / alto
                mano[:, 2] *= lado / ancho  # z viene en la escala del ancho del recorte
                vistas = [m for m, _ in ya + nuevas]
                if len(vistas) < 2 and all(np.linalg.norm(mano[0, :2] - v[0, :2]) > SEPARACION_MINIMA for v in vistas):
                    nuevas.append((mano, mundo))
    return nuevas


def lado_de_mano(mano, cuerpo, ya):
    """0 o 1 según la muñeca del cuerpo más cercana; si no hay cuerpo, por
    posición en la imagen (sin espejo, el brazo izquierdo sale a la derecha)."""
    libres = [i for i in (0, 1) if np.isnan(ya[i, 0, 0])] or [0, 1]
    if not np.isnan(cuerpo[MUNECA_IZQ, 0]):
        d = [np.linalg.norm(mano[0, :2] - cuerpo[(MUNECA_IZQ, MUNECA_DER)[i], :2]) for i in (0, 1)]
        orden = np.argsort(d)
    else:
        orden = [0, 1] if mano[0, 0] > 0.5 else [1, 0]
    return next(int(i) for i in orden if i in libres)


def procesar(muestra):
    cuadros, aspecto = [], 1.0
    if muestra.dataset == "uaemex":
        if _fotos_como_video:
            _iniciar("video", _confianza_manos, True, _recortes)
        for i, foto in enumerate(muestra.archivos):
            bgr = cv2.imread(str(foto))
            if bgr is None:
                continue
            aspecto = bgr.shape[1] / bgr.shape[0]
            tiempo = int(1000 * i / FPS_ITESO) if _fotos_como_video else None
            cuadros.append(puntos_de_cuadro(cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB), tiempo))
    else:
        global _cara
        _iniciar("video", _confianza_manos, solo_piel=muestra.dataset in SOLO_PIEL_EN)  # detectores nuevos por video
        _cara = color_de_la_cara(muestra.archivos[0], *muestra.tramo) if muestra.dataset in SOLO_PIEL_EN and muestra.tramo else None
        cap = cv2.VideoCapture(str(muestra.archivos[0]))
        fps = cap.get(cv2.CAP_PROP_FPS) or 30
        paso = max(1, round(fps / FPS_ITESO))
        i = 0
        while True:
            ok, bgr = cap.read()
            if not ok:
                break
            t = i / fps
            if muestra.tramo and t > muestra.tramo[1] + 1e-6:
                break  # el resto del video ya no es de esta seña (en el canal, cada video trae muchas)
            fuera = muestra.tramo and not (muestra.tramo[0] - 1e-6 <= t <= muestra.tramo[1] + 1e-6)
            if i % paso == 0 and not fuera:
                bgr = reducir(recortar(tapar(bgr, muestra.tapar), muestra.recorte))
                aspecto = bgr.shape[1] / bgr.shape[0]
                cuadros.append(puntos_de_cuadro(cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB), int(1000 * i / fps)))
            i += 1
        cap.release()
    if not cuadros:
        return muestra, None
    campos = [np.stack(c) for c in zip(*cuadros)]
    if muestra.dataset in SOLO_PIEL_EN:
        campos[1], campos[3] = acomodar_manos(campos[0], campos[1], campos[3], aspecto,
                                              manos_juntas=muestra.manos_juntas)
    return muestra, (campos, aspecto)


def reducir(bgr, lado_mayor=960):
    """Los videos de teléfono vienen en 1080p o 4K; MediaPipe trabaja a 256 px de todos modos."""
    escala = lado_mayor / max(bgr.shape[:2])
    return cv2.resize(bgr, None, fx=escala, fy=escala, interpolation=cv2.INTER_AREA) if escala < 1 else bgr


CAMPOS_POR_CUADRO = ("cuerpo", "manos", "cuerpo_3d", "manos_3d")


def guardar(salida, resultados):
    """Secuencias de largo variable concatenadas; `inicio[i]:inicio[i+1]` es la i-ésima."""
    validos = [(m, r) for m, r in resultados if r is not None]
    largos = np.array([len(r[0][0]) for _, r in validos])
    por_cuadro = {campo: np.concatenate([r[0][j] for _, r in validos])
                  for j, campo in enumerate(CAMPOS_POR_CUADRO)}
    np.savez_compressed(
        salida,
        **por_cuadro,
        inicio=np.concatenate([[0], np.cumsum(largos)]),
        aspecto=np.array([r[1] for _, r in validos], np.float32),
        dataset=np.array([m.dataset for m, _ in validos]),
        clase=np.array([m.clase for m, _ in validos]),
        persona=np.array([m.persona for m, _ in validos]),
        ident=np.array([m.ident for m, _ in validos]),
    )
    return len(validos), len(resultados) - len(validos)


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("dataset", choices=("uaemex", "iteso", "conadis", "cicese", "canal"))
    ap.add_argument("raiz", type=Path)
    ap.add_argument("salida", type=Path)
    ap.add_argument("--procesos", type=int, default=max(1, (os.cpu_count() or 2) - 1))
    ap.add_argument("--confianza-manos", type=float, default=CONFIANZA_MANOS,
                    help="umbral de detección y presencia de manos de MediaPipe")
    ap.add_argument("--video", action="store_true", help="UAEMex: leer las fotos de cada seña como un video")
    ap.add_argument("--recortes", action="store_true", help="UAEMex: buscar las manos que falten en recortes")
    args = ap.parse_args()

    muestras = {"uaemex": muestras_uaemex, "iteso": muestras_iteso, "conadis": muestras_conadis,
                "cicese": muestras_cicese, "canal": muestras_canal}[args.dataset](args.raiz)
    print(f"{args.dataset}: {len(muestras)} muestras", flush=True)
    resultados = []
    opciones = ("imagen", args.confianza_manos, args.video, args.recortes)
    with ProcessPoolExecutor(args.procesos, initializer=_iniciar, initargs=opciones) as ejecutor:
        for i, r in enumerate(ejecutor.map(procesar, muestras, chunksize=4), 1):
            resultados.append(r)
            if i % 200 == 0:
                print(f"  {i} de {len(muestras)}", flush=True)
    ok, vacias = guardar(args.salida, resultados)
    print(f"escrito {args.salida}: {ok} secuencias, {vacias} sin cuadros", flush=True)


if __name__ == "__main__":
    main()
