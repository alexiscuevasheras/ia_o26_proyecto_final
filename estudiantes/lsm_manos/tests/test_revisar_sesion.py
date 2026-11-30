from lsm.palabras.revisar_sesion import MAXIMO_CUADROS, revisar

MANO = [[0.5, 0.5, 0.0]] * 21


def sesion(largos, alias="p3", glosa="DORMIR"):
    cuadro = {"manos": [None, MANO]}
    return {"alias": alias, "muestras": [{"glosa": glosa, "cuadros": [cuadro] * n} for n in largos]}


def test_una_sesion_bien_cortada_se_puede_usar():
    resumen, problemas = revisar(sesion([45] * 10))
    assert problemas == []
    assert resumen["cortadas_por_tiempo"] == 0
    assert resumen["segundos_por_repeticion"] == 1.5


def test_muchas_repeticiones_cortadas_por_tiempo_no_se_usan():
    # Como la primera sesión de p2: casi todas llegaron al límite de cuadros.
    resumen, problemas = revisar(sesion([MAXIMO_CUADROS] * 9 + [45]))
    assert resumen["cortadas_por_tiempo"] == 9
    assert any("cortadas por tiempo" in p for p in problemas)


def test_sin_alias_o_con_pocas_repeticiones_se_avisa():
    _, problemas = revisar(sesion([45] * 3, alias=""))
    assert "sin alias" in problemas
    assert any("DORMIR" in p for p in problemas)
