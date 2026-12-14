// -----------------------------------------------------------------------------
// One Gladys device per regulation: its features are the imported channels
// (src/channels.js), its states come from a reading of the frame.
//
// Pure functions: no I/O, no SDK call besides gladys.externalIds.
//
// Choices worth knowing (Gladys core constraints):
// - the device is read by the container (src/poller.js), never by the core:
//   `should_poll: false`, the refresh interval is minutes;
// - read-only everywhere: the frame is a measurement page, the integration
//   never writes to the regulation;
// - the outputs (pumps, mixers, burner) are `input/binary`: on as soon as the
//   output is above 0 (A1 and A2 carry a pump speed in %);
// - the flows are the Gladys "water flow" feature, in m³/h (the core has no
//   l/min nor l/h unit): 12 l/min is 0.72 m³/h;
// - min/max are set on every feature: without them "Add to Gladys" fails
//   with a 422.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES as CATEGORIES,
  DEVICE_FEATURE_TYPES as TYPES,
  DEVICE_FEATURE_UNITS as UNITS,
} from '@gladysassistant/integration-sdk';
import { CHANNEL_BY_CODE, KIND, channelValue } from './channels.js';

/** Device type namespace of the external ids (never renamed). */
export const DEVICE_TYPE = 'regulation';
/** One regulation per integration: a fixed id, whatever its address. */
export const PLATFORM_ID = 'solvis';

export const deviceIds = (gladys) => gladys.externalIds(DEVICE_TYPE, PLATFORM_ID);

const readOnly = { read_only: true, has_feedback: false, keep_history: true };

/** The Gladys feature of one channel. */
export function featureOf(gladys, code, language) {
  const channel = CHANNEL_BY_CODE.get(code);
  const base = {
    name: channel.names[language] ?? channel.names.en,
    external_id: deviceIds(gladys).feature(code),
    ...readOnly,
  };
  switch (channel.kind) {
    case KIND.TEMPERATURE:
      return {
        ...base,
        category: CATEGORIES.TEMPERATURE_SENSOR,
        type: TYPES.SENSOR.DECIMAL,
        unit: UNITS.CELSIUS,
        min: -50,
        max: 250,
      };
    case KIND.FLOW_LH:
    case KIND.FLOW_LMIN:
      return {
        ...base,
        category: CATEGORIES.WATER_VALVE,
        type: TYPES.WATER_VALVE.FLOW,
        unit: UNITS.CUBIC_METER_PER_HOUR,
        min: 0,
        max: 100,
      };
    case KIND.OUTPUT:
      return { ...base, category: CATEGORIES.INPUT, type: TYPES.SENSOR.BINARY, min: 0, max: 1 };
    case KIND.HOURS:
      return {
        ...base,
        category: CATEGORIES.DURATION,
        type: TYPES.DURATION.INTEGER,
        unit: UNITS.HOURS,
        min: 0,
        max: 1_000_000,
      };
    case KIND.COUNTER:
      return {
        ...base,
        category: CATEGORIES.COUNTER_SENSOR,
        type: TYPES.SENSOR.INTEGER,
        min: 0,
        max: 100_000_000,
      };
    case KIND.ENERGY:
      return {
        ...base,
        category: CATEGORIES.ENERGY_PRODUCTION_SENSOR,
        type: TYPES.ENERGY_PRODUCTION_SENSOR.INDEX,
        unit: UNITS.KILOWATT_HOUR,
        min: 0,
        max: 100_000_000,
      };
    default:
      // KIND.POWER
      return {
        ...base,
        category: CATEGORIES.ENERGY_PRODUCTION_SENSOR,
        type: TYPES.ENERGY_PRODUCTION_SENSOR.POWER,
        unit: UNITS.KILOWATT,
        min: 0,
        max: 100,
      };
  }
}

/**
 * The state of one channel from a parsed frame, or null (nothing to publish).
 * @returns {number | null}
 */
export function stateOf(code, values) {
  const value = channelValue(values, code);
  if (value === null || !Number.isFinite(value)) {
    return null;
  }
  switch (CHANNEL_BY_CODE.get(code).kind) {
    case KIND.TEMPERATURE:
      return Math.round(value * 10) / 10;
    case KIND.FLOW_LH:
      return Math.round(value) / 1000; // l/h -> m³/h
    case KIND.FLOW_LMIN:
      return Math.round(value * 60) / 1000; // l/min -> m³/h
    case KIND.OUTPUT:
      return value > 0 ? 1 : 0;
    case KIND.POWER:
      return Math.round(value * 10) / 10;
    default:
      return Math.round(value);
  }
}

/** "SolvisMax" for the system types the community tools know, "Solvis" otherwise. */
export function deviceName(info) {
  return [6, 7].includes(info?.systemType) ? 'SolvisMax' : 'Solvis';
}

/**
 * The device Gladys discovers.
 * @param {object} gladys
 * @param {string[]} codes the imported channels
 * @param {{ systemType: number, systemNumber: number } | null} info
 * @param {string} language
 */
export function buildDevice(gladys, codes, info, language) {
  return {
    name: deviceName(info),
    external_id: deviceIds(gladys).device,
    // The container reads the regulation on its own timer (src/poller.js).
    should_poll: false,
    params: [
      { name: 'system_type', value: String(info?.systemType ?? '-') },
      { name: 'system_number', value: String(info?.systemNumber ?? '-') },
    ],
    features: codes.map((code) => featureOf(gladys, code, language)),
  };
}

/**
 * Every state of the imported channels, in the publishStates format.
 * @param {object} gladys
 * @param {string[]} codes
 * @param {object} values parsed frame
 */
export function buildStates(gladys, codes, values) {
  const ids = deviceIds(gladys);
  const states = [];
  for (const code of codes) {
    const state = stateOf(code, values);
    if (state !== null) {
      states.push({ device_feature_external_id: ids.feature(code), state });
    }
  }
  return states;
}
