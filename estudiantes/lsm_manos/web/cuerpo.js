// Medidas del cuerpo del avatar, en un solo lugar y sin three.js. avatar.js dibuja con ellas
// (crearCabeza, el torso, las falanges) y senalar.js las usa para saber dónde está la piel al tocar
// y para que la mano no atraviese la cabeza. Antes había una copia en cada archivo y nada las
// mantenía iguales: si alguien agrandaba la oreja dibujada, el dedo entraba en ella sin que nada
// lo notara (revisión de N17).

// Radio de cada dedo en fracciones de la palma, en su base y en la punta (pulgar a
// meñique). Entre las dos el dedo se afina igual en cada falange (FINO).
export const RADIO_DEDO = [[0.13, 0.085], [0.105, 0.072], [0.108, 0.074], [0.1, 0.07], [0.088, 0.062]];
export const FINO = 0.88;
// Medio grosor de la palma en largos de palma (el radio z de los volúmenes de la palma).
export const MEDIO_GROSOR_PALMA = 0.13;

// Torso como sólido de revolución: perfil (radio, altura) en metros para un ancho de hombros de
// 0.36 m, aplanado de frente a atrás. La camisa se ciñe en la cintura; arriba cierra en el cuello.
export const PERFIL_TORSO = [
  [0.0, -0.5], [0.148, -0.5], [0.15, -0.47], [0.137, -0.36], [0.132, -0.28], [0.148, -0.16],
  [0.165, -0.06], [0.17, 0.0], [0.15, 0.035], [0.09, 0.06], [0.055, 0.07], [0.0, 0.07],
];
export const APLANADO_TORSO = 0.62;

// Piezas de la cabeza que se tocan, en el marco de la cabeza (x a la izquierda de la persona, y
// arriba, z adelante) y en radios de la cabeza: elipsoides con centro y radios. El cabello es un
// casquete de esfera (hasta `casquete`·π desde arriba) girado `giroX` radianes alrededor de x.
export const PIEZAS_CABEZA = {
  craneo: { centro: [0, 0, 0], radios: [0.86, 1.08, 0.95] },
  menton: { centro: [0, -0.42, 0.18], radios: [0.55, 0.5, 0.6] },
  nariz: { centro: [0, -0.1, 0.95], radios: [0.11, 0.16, 0.12] },
  oreja_izq: { centro: [0.84, -0.02, -0.02], radios: [0.12, 0.22, 0.14] },
  oreja_der: { centro: [-0.84, -0.02, -0.02], radios: [0.12, 0.22, 0.14] },
  cabello: { centro: [0, 0.06, -0.04], radios: [0.9, 1.1, 1.0], giroX: -0.35, casquete: 0.55 },
};

// El elipsoide único con que se sacaba la mano de la cara antes de N17 (el cráneo con la nariz).
// Solo se usa con OPCIONES_SENALAR.piezas = false, para comparar con lo de antes.
export const CARA_UNICA = [0.86, 1.08, 1.05];
