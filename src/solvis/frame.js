// -----------------------------------------------------------------------------
// The measurement frame of a SolvisControl 2 regulation (SolvisMax, SolvisBen
// with the SolvisRemote or its built-in web interface).
//
// `GET /sc2_val.xml` answers `<xml><data>AA5555AA056B…</data></xml>`: one
// string of hexadecimal digits. Every value is little-endian (`B402` is
// 0x02B4 = 692). Positions below count hexadecimal characters, from the start
// of the data string, header included. Layout cross-checked between three
// independent readers of the same frame (credited in the README):
// SolvisSmartHomeServer (control.xml, MIT), sc2xmlreader (MIT) and
// SolvisRemoteFetcher (MIT).
//
//   0  header (12)          AA5555AA056B
//  12  clock (6)            hour, minute, second
//  18  system type (4)      I1
//  22  system number (4)    I2
//  26  S1…S16 (4 each)      signed, tenths of °C
//  90  S18 (4)              hot water flow, tenths of l/min
//  94  S17 (4)              solar flow, l/h
//  98  analog inputs (3×4), analog outputs (4×2)
// 118  RF1…RF3 (4 each)     room sensors, signed, tenths of °C
// 130  A1…A14 (2 each)      outputs: 0 off, 1…100 on (A1, A2 carry a speed %)
// 158  Z1…Z4 (4 each)       burner hours, burner starts, stage 2 starts,
//                           solar pump hours
// 174  SE (4)               solar yield, kWh
// 208  SL (4)               solar power, tenths of kW
//
// A sensor that is not wired reads 2500 (250.0 °C): seen on S14 to S16 of the
// real frame of test/fixtures/sc2_val.xml. It is "not connected", never a
// temperature. The room sensors (RF1…RF3) of that frame, not fitted, read
// exactly 0: a room at 0.0 °C to the tenth is taken as "not connected" too.
// -----------------------------------------------------------------------------

const HEADER_LENGTH = 12;

/** Raw value of an unwired temperature sensor (250.0 °C). */
export const NOT_CONNECTED_RAW = 2500;

/** The data string must reach the solar power field at least. */
export const MIN_FRAME_LENGTH = HEADER_LENGTH + 196 + 4;

export class FrameError extends Error {}

/** Little-endian unsigned integer of `length` hexadecimal characters at `position`. */
export function readUnsigned(hex, position, length) {
  const bytes = hex.slice(position, position + length).match(/../g) ?? [];
  return parseInt(bytes.reverse().join(''), 16);
}

/** Same, as a signed 16-bit integer. */
export function readSigned16(hex, position) {
  const value = readUnsigned(hex, position, 4);
  return value > 0x7fff ? value - 0x10000 : value;
}

const at = (offset) => HEADER_LENGTH + offset;

/** Field positions, in hexadecimal characters from the start of the data string. */
export const POSITIONS = {
  ...Object.fromEntries(Array.from({ length: 16 }, (_, i) => [`S${i + 1}`, at(14 + 4 * i)])),
  S18: at(78),
  S17: at(82),
  RF1: at(106),
  RF2: at(110),
  RF3: at(114),
  ...Object.fromEntries(Array.from({ length: 14 }, (_, i) => [`A${i + 1}`, at(118 + 2 * i)])),
  Z1: at(146),
  Z2: at(150),
  Z3: at(154),
  Z4: at(158),
  SE: at(162),
  SL: at(196),
};

/**
 * The data string of an `sc2_val.xml` answer.
 * @param {string} body
 * @returns {string} upper-case hexadecimal digits
 */
export function extractData(body) {
  const match = String(body ?? '').match(/<data>\s*([0-9A-Fa-f]*)\s*<\/data>/);
  if (!match) {
    throw new FrameError('no <data> element: not a SolvisControl answer');
  }
  const hex = match[1].toUpperCase();
  if (hex.length < MIN_FRAME_LENGTH) {
    throw new FrameError(`frame too short (${hex.length} characters, ${MIN_FRAME_LENGTH} needed)`);
  }
  return hex;
}

/**
 * Every value of a frame.
 * @param {string} hex the data string (extractData)
 * @returns {{
 *   clock: string, systemType: number, systemNumber: number,
 *   temperatures: Record<string, number | null>,
 *   outputs: Record<string, number>,
 *   counters: Record<string, number>,
 *   flows: { S17: number, S18: number },
 *   solar: { SE: number, SL: number },
 * }} temperatures in °C (null: not connected), outputs 0…100, flows in l/h
 * and l/min, solar yield in kWh, solar power in kW
 */
export function parseFrame(hex) {
  const temperatures = {};
  for (const code of [...Array.from({ length: 16 }, (_, i) => `S${i + 1}`), 'RF1', 'RF2', 'RF3']) {
    const raw = readSigned16(hex, POSITIONS[code]);
    const unwired = raw === NOT_CONNECTED_RAW || (code.startsWith('RF') && raw === 0);
    temperatures[code] = unwired ? null : raw / 10;
  }
  const outputs = {};
  for (let i = 1; i <= 14; i += 1) {
    outputs[`A${i}`] = readUnsigned(hex, POSITIONS[`A${i}`], 2);
  }
  const counters = {};
  for (const code of ['Z1', 'Z2', 'Z3', 'Z4']) {
    counters[code] = readUnsigned(hex, POSITIONS[code], 4);
  }
  const clock = [0, 2, 4]
    .map((offset) => String(parseInt(hex.slice(at(offset), at(offset) + 2), 16)).padStart(2, '0'))
    .join(':');
  return {
    clock,
    systemType: readUnsigned(hex, at(6), 4),
    systemNumber: readUnsigned(hex, at(10), 4),
    temperatures,
    outputs,
    counters,
    flows: {
      S17: readUnsigned(hex, POSITIONS.S17, 4),
      S18: readUnsigned(hex, POSITIONS.S18, 4) / 10,
    },
    solar: {
      SE: readUnsigned(hex, POSITIONS.SE, 4),
      SL: readUnsigned(hex, POSITIONS.SL, 4) / 10,
    },
  };
}
