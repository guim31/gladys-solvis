// -----------------------------------------------------------------------------
// Wires the Gladys SDK to the regulation (src/regulation.js), the refresh
// timer (src/poller.js) and the widget (src/widgets.js). Every handler is
// registered here, before connect().
//
// Takes the gladys client as a parameter: index.js passes the real one, the
// tests the SDK's fake Gladys (@gladysassistant/integration-sdk/testing).
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { LANGUAGES, isConfigured, normalizeConfig } from './config.js';
import { MESSAGES } from './i18n.js';
import { createPoller } from './poller.js';
import { TRIGGERS, WIDGET_KEY, createRegulation } from './regulation.js';
import { createClient } from './solvis/client.js';
import {
  buildRegulationContent,
  notConfiguredContent,
  notReadyContent,
  pickDeviceContent,
} from './widgets.js';

/** Manifest action keys (frozen once published). */
export const ACTIONS = { TEST_CONNECTION: 'test_connection', LIST_SENSORS: 'list_sensors' };
/** Scene action keys (frozen once published). */
export const SCENE_ACTIONS = { READ_VALUE: 'read_value' };

export { TRIGGERS, WIDGET_KEY };

const logger = createLogger({ name: 'app' });

/**
 * @param {object} gladys GladysIntegration (or the SDK's fake Gladys)
 * @param {object} [options]
 * @param {number} [options.timeoutMs] HTTP timeout of a reading
 * @param {boolean} [options.timers] run the refresh timer
 * @param {() => number} [options.now]
 */
export function registerHandlers(gladys, { timeoutMs, timers = true, now } = {}) {
  let config = normalizeConfig();
  const getConfig = () => config;
  const client = createClient({ getConfig, timeoutMs });
  const regulation = createRegulation({ gladys, client, getConfig, now });
  const poller = createPoller({ gladys, regulation, getConfig, timers });

  async function start() {
    await regulation.discover();
    poller.start();
  }

  // --- Discovery: the Discovery screen asks for the list ----------------------
  gladys.onScanRequest(async () => {
    logger.debug('onScanRequest');
    await regulation.discover();
  });

  // --- Refresh: own timer, the core's onPoll as the fallback, new devices -------
  poller.register();

  // --- Manifest actions -----------------------------------------------------------
  gladys.onAction(ACTIONS.TEST_CONNECTION, () => regulation.testConnection());
  gladys.onAction(ACTIONS.LIST_SENSORS, () => regulation.listSensors());

  // --- Scene action: read one measurement now ---------------------------------------
  gladys.onSceneAction(SCENE_ACTIONS.READ_VALUE, (fields = {}) =>
    regulation.readChannel(fields.channel),
  );

  // --- Dashboard widget ----------------------------------------------------------
  gladys.onWidgetGet(WIDGET_KEY, async ({ settings, language } = {}) => {
    const lang = LANGUAGES.includes(language) ? language : config.language;
    if (!isConfigured(config)) {
      return notConfiguredContent(lang);
    }
    const known = (gladys.devices ?? []).some((d) => d.external_id === settings?.device);
    if (!settings?.device || !known) {
      return pickDeviceContent(lang);
    }
    const snapshot = regulation.snapshot();
    if (!snapshot.values) {
      return notReadyContent(lang);
    }
    return buildRegulationContent({
      gladys,
      snapshot,
      language: lang,
      showDetails: settings.show_details !== false,
    });
  });

  // --- Configuration updated by the user ----------------------------------------
  gladys.onConfigUpdated(async (newConfig) => {
    logger.info('Configuration updated');
    config = normalizeConfig(newConfig);
    regulation.reset();
    await start();
  });

  // --- Connection lifecycle --------------------------------------------------------
  // The SDK logs the WebSocket lifecycle itself; this only (re)initializes.
  gladys.on('connected', async () => {
    try {
      config = normalizeConfig(await gladys.getConfig());
      await start();
    } catch (err) {
      logger.error('Post-connection initialization failed', err);
      await gladys.setConnectionStatus(false, MESSAGES.initFailed).catch(() => {});
    }
  });

  return {
    regulation,
    poller,
    client,
    getConfig,
    /** Graceful shutdown: no timer left. */
    async stop() {
      poller.stop();
    },
  };
}
