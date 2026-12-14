// -----------------------------------------------------------------------------
// The channels of the measurement frame Gladys can import: the code printed
// on the regulation's terminals (S1…S18, RF1…RF3, A1…A14) or used by the
// community tools (Z1…Z4, SE, SL), what it measures, and its feature name in
// the four languages.
//
// The channel code is the feature key: frozen once published. The meaning of
// a terminal depends on how the installer wired and configured the system
// (SolvisSmartHomeServer lists up to six roles for A6 or A13): the names say
// the usual role of a SolvisMax with solar and fresh-water station, and keep
// the code in front so the user can match the wiring plan. A terminal without
// a usual role is named after its code only.
//
// S7 is left out: depending on the system it is a solar pressure sensor or a
// temperature, and the frame does not say which.
// -----------------------------------------------------------------------------

/** What a channel measures: decides the Gladys feature and the state. */
export const KIND = {
  TEMPERATURE: 'temperature',
  FLOW_LH: 'flow_lh', // litres per hour in the frame
  FLOW_LMIN: 'flow_lmin', // litres per minute in the frame
  OUTPUT: 'output',
  HOURS: 'hours',
  COUNTER: 'counter',
  ENERGY: 'energy',
  POWER: 'power',
};

const t = (code, kind, en, fr, de, es) => ({
  code,
  kind,
  names: {
    en: `${code} ${en}`.trim(),
    fr: `${code} ${fr}`.trim(),
    de: `${code} ${de}`.trim(),
    es: `${code} ${es}`.trim(),
  },
});

const { TEMPERATURE, FLOW_LH, FLOW_LMIN, OUTPUT, HOURS, COUNTER, ENERGY, POWER } = KIND;

/** Every channel, in the order of the configuration list. */
export const CHANNELS = [
  t('S1', TEMPERATURE, 'Buffer top', 'Ballon haut', 'Speicher oben', 'Acumulador arriba'),
  t('S2', TEMPERATURE, 'Hot water', 'Eau chaude', 'Warmwasser', 'Agua caliente'),
  t(
    'S3',
    TEMPERATURE,
    'Buffer reference',
    'Ballon référence',
    'Speicherreferenz',
    'Acumulador referencia',
  ),
  t(
    'S4',
    TEMPERATURE,
    'Heating buffer top',
    'Ballon chauffage haut',
    'Heizungspuffer oben',
    'Acumulador calefacción arriba',
  ),
  t('S5', TEMPERATURE, 'Solar flow', 'Départ solaire', 'Solarvorlauf', 'Impulsión solar'),
  t('S6', TEMPERATURE, 'Solar return', 'Retour solaire', 'Solarrücklauf', 'Retorno solar'),
  t('S8', TEMPERATURE, 'Collector', 'Capteur solaire', 'Kollektor', 'Colector solar'),
  t(
    'S9',
    TEMPERATURE,
    'Heating buffer bottom',
    'Ballon chauffage bas',
    'Heizungspuffer unten',
    'Acumulador calefacción abajo',
  ),
  t('S10', TEMPERATURE, 'Outdoor', 'Extérieur', 'Außen', 'Exterior'),
  t('S11', TEMPERATURE, 'Circulation', 'Bouclage', 'Zirkulation', 'Recirculación'),
  t(
    'S12',
    TEMPERATURE,
    'Flow circuit 1',
    'Départ circuit 1',
    'Vorlauf Heizkreis 1',
    'Impulsión circuito 1',
  ),
  t(
    'S13',
    TEMPERATURE,
    'Flow circuit 2',
    'Départ circuit 2',
    'Vorlauf Heizkreis 2',
    'Impulsión circuito 2',
  ),
  t('S14', TEMPERATURE, 'Boiler', 'Chaudière', 'Kessel', 'Caldera'),
  t('S15', TEMPERATURE, 'Sensor', 'Sonde', 'Fühler', 'Sonda'),
  t('S16', TEMPERATURE, 'Sensor', 'Sonde', 'Fühler', 'Sonda'),
  t(
    'RF1',
    TEMPERATURE,
    'Room circuit 1',
    'Ambiance circuit 1',
    'Raum Heizkreis 1',
    'Ambiente circuito 1',
  ),
  t(
    'RF2',
    TEMPERATURE,
    'Room circuit 2',
    'Ambiance circuit 2',
    'Raum Heizkreis 2',
    'Ambiente circuito 2',
  ),
  t(
    'RF3',
    TEMPERATURE,
    'Room circuit 3',
    'Ambiance circuit 3',
    'Raum Heizkreis 3',
    'Ambiente circuito 3',
  ),
  t('S17', FLOW_LH, 'Solar flow rate', 'Débit solaire', 'Durchfluss Solar', 'Caudal solar'),
  t(
    'S18',
    FLOW_LMIN,
    'Hot water flow rate',
    'Débit eau chaude',
    'Durchfluss Warmwasser',
    'Caudal agua caliente',
  ),
  t('A1', OUTPUT, 'Solar pump', 'Pompe solaire', 'Solarpumpe', 'Bomba solar'),
  t('A2', OUTPUT, 'Hot water pump', 'Pompe eau chaude', 'Warmwasserpumpe', 'Bomba agua caliente'),
  t('A3', OUTPUT, 'Pump circuit 1', 'Pompe circuit 1', 'Pumpe Heizkreis 1', 'Bomba circuito 1'),
  t('A4', OUTPUT, 'Pump circuit 2', 'Pompe circuit 2', 'Pumpe Heizkreis 2', 'Bomba circuito 2'),
  t(
    'A5',
    OUTPUT,
    'Circulation pump',
    'Pompe de bouclage',
    'Zirkulationspumpe',
    'Bomba recirculación',
  ),
  t('A6', OUTPUT, 'Output', 'Sortie', 'Ausgang', 'Salida'),
  t('A7', OUTPUT, 'Output', 'Sortie', 'Ausgang', 'Salida'),
  t('A8', OUTPUT, 'Mixer 1 opening', 'Vanne 1 ouverture', 'Mischer 1 auf', 'Mezcladora 1 abriendo'),
  t('A9', OUTPUT, 'Mixer 1 closing', 'Vanne 1 fermeture', 'Mischer 1 zu', 'Mezcladora 1 cerrando'),
  t(
    'A10',
    OUTPUT,
    'Mixer 2 opening',
    'Vanne 2 ouverture',
    'Mischer 2 auf',
    'Mezcladora 2 abriendo',
  ),
  t('A11', OUTPUT, 'Mixer 2 closing', 'Vanne 2 fermeture', 'Mischer 2 zu', 'Mezcladora 2 cerrando'),
  t('A12', OUTPUT, 'Burner', 'Brûleur', 'Brenner', 'Quemador'),
  t('A13', OUTPUT, 'Output', 'Sortie', 'Ausgang', 'Salida'),
  t('A14', OUTPUT, 'Output', 'Sortie', 'Ausgang', 'Salida'),
  t('Z1', HOURS, 'Burner hours', 'Heures brûleur', 'Brennerstunden', 'Horas quemador'),
  t('Z2', COUNTER, 'Burner starts', 'Démarrages brûleur', 'Brennerstarts', 'Arranques quemador'),
  t('Z3', COUNTER, 'Stage 2 starts', 'Démarrages allure 2', 'Starts Stufe 2', 'Arranques etapa 2'),
  t(
    'Z4',
    HOURS,
    'Solar pump hours',
    'Heures pompe solaire',
    'Stunden Solarpumpe',
    'Horas bomba solar',
  ),
  t('SE', ENERGY, 'Solar yield', 'Production solaire', 'Solarertrag', 'Producción solar'),
  t('SL', POWER, 'Solar power', 'Puissance solaire', 'Solarleistung', 'Potencia solar'),
];

export const CHANNEL_CODES = CHANNELS.map((channel) => channel.code);
export const CHANNEL_BY_CODE = new Map(CHANNELS.map((channel) => [channel.code, channel]));

/**
 * Imported by default: the sensors and outputs of a usual SolvisMax. The
 * temperature sensors that read "not connected" are left out at discovery
 * anyway, so a wide default costs nothing.
 */
export const DEFAULT_CHANNELS = [
  'S1',
  'S2',
  'S3',
  'S4',
  'S8',
  'S9',
  'S10',
  'S11',
  'S12',
  'S13',
  'S14',
  'RF1',
  'RF2',
  'RF3',
  'S17',
  'S18',
  'A1',
  'A2',
  'A3',
  'A4',
  'A5',
  'A12',
  'Z1',
  'Z2',
  'SE',
  'SL',
];

/**
 * The value of a channel in a parsed frame, in the frame's own unit, or null
 * (an unwired sensor).
 * @param {ReturnType<import('./solvis/frame.js').parseFrame>} values
 * @param {string} code
 * @returns {number | null}
 */
export function channelValue(values, code) {
  if (code in values.temperatures) {
    return values.temperatures[code];
  }
  if (code in values.outputs) {
    return values.outputs[code];
  }
  if (code in values.counters) {
    return values.counters[code];
  }
  if (code in values.flows) {
    return values.flows[code];
  }
  if (code in values.solar) {
    return values.solar[code];
  }
  return null;
}

/** The display unit of a channel's raw value (scene action, logs). */
export const RAW_UNIT = {
  [TEMPERATURE]: '°C',
  [FLOW_LH]: 'l/h',
  [FLOW_LMIN]: 'l/min',
  [OUTPUT]: '%',
  [HOURS]: 'h',
  [COUNTER]: '',
  [ENERGY]: 'kWh',
  [POWER]: 'kW',
};
