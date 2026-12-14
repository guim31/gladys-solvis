// -----------------------------------------------------------------------------
// Every text the container produces, in the four languages of the Gladys
// interface. German says "du", Spanish says "usted" (maintainer's choice).
//
// Gladys tells an integration of type `device` nothing about the user's
// language: the `language` config field picks it (French by default) for the
// feature names, which are frozen when the device is added to Gladys. The
// messages below are multi-language objects: Gladys picks the language.
// -----------------------------------------------------------------------------

/** Picks the text of a language, English when it is missing. */
export const pick = (texts, language) => texts[language] ?? texts.en;

/** Renders a template table ({ en: (…) => string, … }) into a multi-language object. */
export const render = (templates, ...args) =>
  Object.fromEntries(Object.entries(templates).map(([code, fn]) => [code, fn(...args)]));

/** Messages: connection status, action failures, widget placeholders (≤ 200). */
export const MESSAGES = {
  notConfigured: {
    en: 'Enter the address of the Solvis regulation in the configuration.',
    fr: 'Indiquez l’adresse de la régulation Solvis dans la configuration.',
    de: 'Gib die Adresse der Solvis-Regelung in der Konfiguration ein.',
    es: 'Indique la dirección de la regulación Solvis en la configuración.',
  },
  unreachable: {
    en: 'The Solvis regulation does not answer: check its address and that it is on the network.',
    fr: 'La régulation Solvis ne répond pas : vérifiez son adresse et qu’elle est bien sur le réseau.',
    de: 'Die Solvis-Regelung antwortet nicht: prüfe ihre Adresse und ob sie im Netzwerk ist.',
    es: 'La regulación Solvis no responde: compruebe su dirección y que esté en la red.',
  },
  authFailed: {
    en: 'The Solvis regulation refuses the user name or the password.',
    fr: 'La régulation Solvis refuse le nom d’utilisateur ou le mot de passe.',
    de: 'Die Solvis-Regelung lehnt den Benutzernamen oder das Passwort ab.',
    es: 'La regulación Solvis rechaza el nombre de usuario o la contraseña.',
  },
  notSolvis: {
    en: 'This address answers, but not like a SolvisControl regulation (no sc2_val.xml page).',
    fr: 'Cette adresse répond, mais pas comme une régulation SolvisControl (pas de page sc2_val.xml).',
    de: 'Diese Adresse antwortet, aber nicht wie eine SolvisControl-Regelung (keine Seite sc2_val.xml).',
    es: 'Esta dirección responde, pero no como una regulación SolvisControl (sin página sc2_val.xml).',
  },
  initFailed: {
    en: 'The integration could not start: see its logs in Gladys.',
    fr: 'L’intégration n’a pas pu démarrer : consultez ses journaux dans Gladys.',
    de: 'Die Integration konnte nicht starten: sieh dir ihre Protokolle in Gladys an.',
    es: 'La integración no pudo iniciarse: consulte sus registros en Gladys.',
  },
  unknownChannel: {
    en: 'Unknown measurement: choose one in the list.',
    fr: 'Mesure inconnue : choisissez-en une dans la liste.',
    de: 'Unbekannter Messwert: wähle einen aus der Liste.',
    es: 'Medida desconocida: elija una de la lista.',
  },
  notConnected: {
    en: 'This sensor is not connected to the regulation (250 °C, or 0 °C for a room sensor).',
    fr: 'Cette sonde n’est pas branchée sur la régulation (250 °C, ou 0 °C pour une sonde d’ambiance).',
    de: 'Dieser Fühler ist nicht an der Regelung angeschlossen (250 °C, bei einem Raumfühler 0 °C).',
    es: 'Esta sonda no está conectada a la regulación (250 °C, o 0 °C para una sonda de ambiente).',
  },
  pickDevice: {
    en: 'Choose the Solvis regulation in the widget settings.',
    fr: 'Choisissez la régulation Solvis dans les réglages du widget.',
    de: 'Wähle die Solvis-Regelung in den Widget-Einstellungen.',
    es: 'Elija la regulación Solvis en los ajustes del widget.',
  },
  widgetNotReady: {
    en: 'No reading of the regulation yet: it comes within a minute or two.',
    fr: 'Pas encore de lecture de la régulation : elle arrive d’ici une à deux minutes.',
    de: 'Noch keine Messung der Regelung: sie kommt in ein bis zwei Minuten.',
    es: 'Aún no hay lectura de la regulación: llegará en uno o dos minutos.',
  },
};

/** Short widget texts (≤ 24). */
export const TEXT = {
  connection: { en: 'Regulation', fr: 'Régulation', de: 'Regelung', es: 'Regulación' },
  online: { en: 'Online', fr: 'En ligne', de: 'Online', es: 'En línea' },
  offline: { en: 'Unreachable', fr: 'Injoignable', de: 'Nicht erreichbar', es: 'Inaccesible' },
  burner: { en: 'Burner', fr: 'Brûleur', de: 'Brenner', es: 'Quemador' },
  solarPump: { en: 'Solar pump', fr: 'Pompe solaire', de: 'Solarpumpe', es: 'Bomba solar' },
  on: { en: 'On', fr: 'En marche', de: 'An', es: 'Encendido' },
  off: { en: 'Off', fr: 'Arrêt', de: 'Aus', es: 'Apagado' },
  solarPower: {
    en: 'Solar power',
    fr: 'Puissance solaire',
    de: 'Solarleistung',
    es: 'Potencia solar',
  },
  burnerHours: {
    en: 'Burner hours',
    fr: 'Heures brûleur',
    de: 'Brennerstunden',
    es: 'Horas quemador',
  },
  bufferTop: { en: 'Buffer top', fr: 'Ballon haut', de: 'Speicher oben', es: 'Acumulador arriba' },
  hotWater: { en: 'Hot water', fr: 'Eau chaude', de: 'Warmwasser', es: 'Agua caliente' },
  outdoor: { en: 'Outdoor', fr: 'Extérieur', de: 'Außen', es: 'Exterior' },
  flow1: {
    en: 'Flow circuit 1',
    fr: 'Départ circuit 1',
    de: 'Vorlauf HK 1',
    es: 'Impulsión circuito 1',
  },
};

/** Templates of the action messages (≤ 200 once rendered). */
export const TEMPLATES = {
  /** (model, connected sensors, outdoor text or null) */
  connectionOk: {
    en: (model, sensors, outdoor) =>
      `Connected to the ${model} regulation: ${sensors} temperature sensor(s) connected${outdoor ? `, outdoor ${outdoor}` : ''}.`,
    fr: (model, sensors, outdoor) =>
      `Connecté à la régulation ${model} : ${sensors} sonde(s) de température branchée(s)${outdoor ? `, extérieur ${outdoor}` : ''}.`,
    de: (model, sensors, outdoor) =>
      `Mit der Regelung ${model} verbunden: ${sensors} Temperaturfühler angeschlossen${outdoor ? `, außen ${outdoor}` : ''}.`,
    es: (model, sensors, outdoor) =>
      `Conectado a la regulación ${model}: ${sensors} sonda(s) de temperatura conectada(s)${outdoor ? `, exterior ${outdoor}` : ''}.`,
  },
  /** (list "S1 63 °C, S2 49.1 °C, …") */
  sensorList: {
    en: (list) => `Connected sensors: ${list}`,
    fr: (list) => `Sondes branchées : ${list}`,
    de: (list) => `Angeschlossene Fühler: ${list}`,
    es: (list) => `Sondas conectadas: ${list}`,
  },
};
