import { cargarDetectores, cicloDeVideo, encenderCamara } from "./camara.js";

const $ = (id) => document.getElementById(id);
const plan = ["BUENOS-DIAS", "GORDO", "ALTO"].flatMap((g) => Array.from({ length: 5 }, () => [g]))
  .concat(Array.from({ length: 5 }, () => ["BUENOS-DIAS", "ALTO"]));
const sesion = { version: 1, tipo: "captura_b6", inicio: new Date().toISOString(), errores: [], intentos: [] };
let activo = null;
let motor = null;
let guardado = true;
function mostrar() {
  const siguiente = plan[sesion.intentos.length];
  $("objetivo").textContent = siguiente ? `Intento ${sesion.intentos.length + 1}/20: ${siguiente.join(" → ")}` : "Listo: descarga la sesión.";
  $("inicio").disabled = !motor || !!activo || !siguiente;
  $("fin").disabled = !activo;
}
$("camara").onclick = async () => {
  $("camara").disabled = true;
  try {
    const detectores = await cargarDetectores({ recortes: true });
    await encenderCamara($("video"), $("puntos"));
    // El estado de captura no depende de ningún segmentador: ambas reglas reciben
    // los mismos puntos, con búsqueda de recortes fuera de seña.
    motor = true;
    cicloDeVideo($("video"), detectores, (cuadro) => {
      if (activo) activo.cuadros.push(structuredClone(cuadro));
    }, (e) => {
      sesion.errores.push({ t: performance.now(), intento: activo ? sesion.intentos.length + 1 : null, mensaje: e.message });
      $("estado").textContent = `Error de captura: ${e.message}`;
    });
    $("estado").textContent = "Cámara lista. Mantén dos segundos de reposo al principio y al final.";
    mostrar();
  } catch (e) {
    $("estado").textContent = e.message;
    $("camara").disabled = false;
  }
};
$("inicio").onclick = () => {
  if (!$("alias").checkValidity()) return $("alias").reportValidity();
  $("alias").disabled = true;
  activo = { esperadas: plan[sesion.intentos.length], aspecto: $("video").videoWidth / $("video").videoHeight, cuadros: [] };
  guardado = false;
  $("estado").textContent = "Capturando: reposo → seña(s) → reposo. Luego termina el intento.";
  mostrar();
};
$("fin").onclick = () => {
  if (!activo.cuadros.length) { $("estado").textContent = "Todavía no hay cuadros; espera antes de terminar."; return; }
  sesion.intentos.push(activo);
  activo = null;
  $("descargar").disabled = false;
  $("estado").textContent = `${sesion.intentos.length} intentos guardados en esta pestaña.`;
  mostrar();
};
$("descargar").onclick = () => {
  if (activo) { $("estado").textContent = "Termina el intento antes de descargar."; return; }
  const url = URL.createObjectURL(new Blob([JSON.stringify({ ...sesion, alias: $("alias").value })], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url; a.download = `b6_${$("alias").value}_${sesion.inicio.replaceAll(":", "-")}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  guardado = true;
};
addEventListener("beforeunload", (e) => { if (!guardado) { e.preventDefault(); e.returnValue = ""; } });
mostrar();
