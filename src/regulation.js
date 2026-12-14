// -----------------------------------------------------------------------------
// The regulation: what the frame says, what Gladys gets.
//
// - discover(): one reading, the channels to import (ticked by the user and
//   connected, or already on the device in Gladys), the device published;
// - refresh(): one reading, when the regulation was added to Gladys: the
//   states that changed, the connection state, the scene triggers (link lost
//   or back, a sensor that stops reading);
// - testConnection(), listSensors(), readChannel(): the manifest actions and
//   the scene action. Read-only: nothing is ever written to the regulation.
// -----------------------------------------------------------------------------

import { DEVICE_TRANSPORTS, createLogger } from '@gladysassistant/integration-sdk';
import { CHANNEL_BY_CODE, KIND, RAW_UNIT, channelValue } from './channels.js';
import { isConfigured } from './config.js';
import { buildDevice, buildStates, deviceIds, deviceName } from './devices.js';
import { MESSAGES, TEMPLATES, render } from './i18n.js';
import { createIssueLog } from './issues.js';
import { ERROR_KIND, SolvisError } from './solvis/client.js';

/** Scene triggers and widget (keys frozen once published). */
export const TRIGGERS = {
  LOST: 'connection_lost',
  RESTORED: 'connection_restored',
  SENSOR_FAULT: 'sensor_fault',
};
export const WIDGET_KEY = 'regulation';

// Re-send an unchanged value this often, so Gladys never shows "no recent
// value" for a counter that holds still (it does past 48 hours).
export const HEARTBEAT_MS = 6 * 60 * 60 * 1000;

// A link is "lost" after this many failed cycles in a row: one missed answer
// of a small embedded web server must not fire a scene.
export const LOST_AFTER = 2;

const TOAST_MAX = 200;

const logger = createLogger({ name: 'solvis' });

/**
 * A failure shown to the user in red: its message is the multi-language
 * object, Gladys picks the language (actions, widget, scene action).
 */
export class ActionFailure extends Error {
  constructor(text) {
    super(text.en);
    this.message = text;
  }
}

/** The connection status message of a client error. */
export function messageOf(err) {
  if (err.kind === ERROR_KIND.AUTH) {
    return MESSAGES.authFailed;
  }
  if (err.kind === ERROR_KIND.PROTOCOL) {
    return MESSAGES.notSolvis;
  }
  return MESSAGES.unreachable;
}

const formatNumber = (value) => String(Math.round(value * 10) / 10);

const isTemperature = (code) => CHANNEL_BY_CODE.get(code)?.kind === KIND.TEMPERATURE;

/**
 * @param {object} options
 * @param {object} options.gladys GladysIntegration
 * @param {ReturnType<import('./solvis/client.js').createClient>} options.client
 * @param {() => object} options.getConfig
 * @param {() => number} [options.now]
 */
export function createRegulation({ gladys, client, getConfig, now = () => Date.now() }) {
  const issues = createIssueLog(logger);
  let info = null; // { systemType, systemNumber }
  let values = null; // the last good reading
  let readingAt = null;
  let codes = []; // the imported channels, features of the device
  let discovered = false;
  let lastStatus = null;
  let lastRefreshAt = null;
  let refreshing = null;
  let discovering = null;
  let reading = null;
  let failures = 0;
  let lost = null; // { since } while the link is lost
  let transport = null;
  const faulty = new Set(); // temperature channels reading "not connected"
  /** Incremented by every new configuration: a discovery of an older one applies nothing. */
  let generation = 0;
  let discoveringGen = -1;

  const config = () => getConfig();
  const ids = () => deviceIds(gladys);

  /** The device as Gladys has it, once the user added it. */
  const createdDevice = () =>
    (gladys.devices ?? []).find((device) => device.external_id === ids().device);
  const isCreated = () => Boolean(createdDevice());

  /** One frame at a time: a second caller shares the reading in progress. */
  function readFrame() {
    // A reading started with an older configuration (address, password) is
    // never shared with a newer one.
    if (!reading || reading.gen !== generation) {
      const run = client.read().finally(() => {
        if (reading === run) {
          reading = null;
        }
      });
      run.gen = generation;
      reading = run;
    }
    return reading;
  }

  /** What the widget's status list shows: a change asks Gladys to redraw it. */
  let widgetKey = null;
  function refreshWidgetOnChange() {
    const key = JSON.stringify([
      !lost && failures === 0,
      ...['A12', 'A1', 'SL', 'Z1'].map((code) => (values ? channelValue(values, code) : null)),
    ]);
    if (widgetKey !== null && key !== widgetKey) {
      gladys.requestWidgetRefresh?.(WIDGET_KEY);
    }
    widgetKey = key;
  }

  /** Connection status in the Configuration screen, sent on change only. */
  async function setStatus(connected, message) {
    const key = connected ? 'ok' : JSON.stringify(message ?? null);
    if (key === lastStatus) {
      return;
    }
    lastStatus = key;
    await gladys.setConnectionStatus(connected, message).catch((err) => {
      lastStatus = null;
      logger.debug(`setConnectionStatus failed (${err.message})`);
    });
  }

  async function publishTransport() {
    if (!isCreated()) {
      return;
    }
    const wanted = lost ? DEVICE_TRANSPORTS.UNREACHABLE : DEVICE_TRANSPORTS.LOCAL;
    if (transport === wanted) {
      return;
    }
    try {
      await gladys.publishTransports([{ external_id: ids().device, transport: wanted }]);
      transport = wanted;
    } catch (err) {
      logger.debug(`publishTransports failed (${err.message})`);
    }
  }

  async function publishDevice() {
    try {
      await gladys.publishDiscoveredDevices([buildDevice(gladys, codes, info, config().language)]);
    } catch (err) {
      logger.error(`Publishing the device failed: ${err.message}`);
    }
  }

  async function publishStates() {
    if (!values || !isCreated()) {
      return;
    }
    const states = buildStates(gladys, codes, values);
    if (states.length > 0) {
      await gladys
        .publishChangedStates(states, { heartbeat: HEARTBEAT_MS })
        .catch((err) => logger.warn(`Publishing the states failed (${err.message})`));
    }
  }

  async function fire(key, data) {
    if (!isCreated()) {
      return;
    }
    await gladys
      .publishSceneEvent(key, { device: ids().device, ...data })
      .catch((err) => logger.warn(`Scene trigger ${key} refused (${err.message})`));
  }

  /** A cycle that could not read the regulation. */
  async function failed(err, context) {
    failures += 1;
    issues.fail('link', `${context}: ${err.message}`);
    await setStatus(false, messageOf(err));
    if (failures >= LOST_AFTER && !lost) {
      lost = { since: now() };
      await publishTransport();
      await fire(TRIGGERS.LOST, {});
    }
  }

  /** A cycle that read the regulation. */
  async function succeeded() {
    failures = 0;
    issues.ok('link', 'The Solvis regulation answers again');
    await setStatus(true);
    if (lost) {
      const minutes = Math.max(0, Math.round((now() - lost.since) / 60000));
      lost = null;
      logger.info(`Regulation readable again after ${minutes} min`);
      await publishTransport();
      await fire(TRIGGERS.RESTORED, { down_minutes: minutes });
    } else {
      await publishTransport();
    }
  }

  /**
   * The channels to import: ticked by the user, and connected now or already a
   * feature of the device (a sensor unplugged for a while keeps its feature).
   */
  function channelsFor(frame, kept) {
    const onDevice = new Set(
      (createdDevice()?.features ?? []).map((feature) => feature.external_id),
    );
    return config().channels.filter(
      (code) =>
        channelValue(frame, code) !== null ||
        kept.includes(code) ||
        onDevice.has(ids().feature(code)),
    );
  }

  /** Temperature sensors of the device that stop (or start again) reading. */
  async function checkSensors(frame) {
    for (const code of codes.filter(isTemperature)) {
      const reads = frame.temperatures[code] !== null;
      if (!reads && !faulty.has(code)) {
        faulty.add(code);
        logger.warn(`Sensor ${code} reads "not connected": wire or sensor broken?`);
        await fire(TRIGGERS.SENSOR_FAULT, { sensor: code });
      } else if (reads && faulty.delete(code)) {
        logger.info(`Sensor ${code} reads again`);
      }
    }
  }

  async function runDiscovery(gen) {
    const cfg = config();
    if (!isConfigured(cfg)) {
      logger.info('Not configured yet: waiting for the address of the regulation');
      discovered = false;
      await setStatus(false, MESSAGES.notConfigured);
      return false;
    }
    let frame;
    try {
      ({ values: frame } = await readFrame());
    } catch (err) {
      if (!(err instanceof SolvisError)) {
        throw err;
      }
      if (gen === generation) {
        lastRefreshAt = now();
        await failed(err, 'Discovery failed');
      }
      return false;
    }
    if (gen !== generation) {
      return false; // read with an old configuration: the next discovery applies the new one
    }
    info = { systemType: frame.systemType, systemNumber: frame.systemNumber };
    values = frame;
    readingAt = now();
    lastRefreshAt = now();
    codes = channelsFor(frame, []);
    // Sensors unplugged at discovery but kept from the device in Gladys are
    // known faults, not new ones.
    for (const code of codes.filter(isTemperature)) {
      if (frame.temperatures[code] === null) {
        faulty.add(code);
      }
    }
    discovered = true;
    await succeeded();
    const skipped = cfg.channels.filter((code) => !codes.includes(code));
    logger.info(
      `Connected to the ${deviceName(info)} regulation: ${codes.length} channel(s) imported` +
        (skipped.length ? `, not connected: ${skipped.join(', ')}` : ''),
    );
    await publishDevice();
    await publishStates();
    return true;
  }

  async function runRefresh() {
    const gen = generation;
    if (!discovered) {
      return regulation.discover();
    }
    if (!isCreated()) {
      logger.debug('The regulation is not in Gladys yet: nothing read');
      return false;
    }
    let frame;
    try {
      ({ values: frame } = await readFrame());
    } catch (err) {
      if (!(err instanceof SolvisError)) {
        throw err;
      }
      if (gen !== generation) {
        return false; // the configuration changed meanwhile: its discovery decides
      }
      lastRefreshAt = now();
      await failed(err, 'Reading failed');
      refreshWidgetOnChange();
      return false;
    }
    if (gen !== generation) {
      return false;
    }
    lastRefreshAt = now();
    values = frame;
    readingAt = now();
    await succeeded();
    const next = channelsFor(frame, codes);
    if (next.length !== codes.length) {
      // A ticked sensor was plugged in: the device grows a feature, the
      // Discovery screen offers "Update".
      codes = next;
      logger.info('A new sensor reads: the device offers an update in Discovery');
      await publishDevice();
    }
    await checkSensors(frame);
    await publishStates();
    refreshWidgetOnChange();
    logger.debug(`Reading done: ${codes.length} channel(s)`);
    return true;
  }

  /** A fresh reading for an action; failures become ActionFailures. */
  async function readForAction(label) {
    if (!isConfigured(config())) {
      throw new ActionFailure(MESSAGES.notConfigured);
    }
    try {
      return (await readFrame()).values;
    } catch (err) {
      if (!(err instanceof SolvisError)) {
        throw err;
      }
      logger.info(`${label}: ${err.message}`);
      throw new ActionFailure(messageOf(err));
    }
  }

  const regulation = {
    get lastRefreshAt() {
      return lastRefreshAt;
    },

    /** (Re)discovers the regulation and publishes the device. Never throws. */
    discover() {
      const gen = generation;
      if (discovering && discoveringGen === gen) {
        return discovering;
      }
      // A discovery of an older configuration may still run: this one waits
      // for it, and the old one applies nothing.
      const previous = discovering ?? Promise.resolve();
      discoveringGen = gen;
      const run = previous
        .then(() => runDiscovery(gen))
        .catch((err) => {
          logger.error(`Discovery failed: ${err.message}`);
          return false;
        })
        .finally(() => {
          if (discovering === run) {
            discovering = null;
          }
        });
      discovering = run;
      return run;
    },

    /** New configuration: start over. */
    reset() {
      generation += 1;
      discovered = false;
      lastStatus = null;
      failures = 0;
      lost = null;
      transport = null;
      faulty.clear();
      // Nothing of the old regulation is shown while the new one is read.
      values = null;
      readingAt = null;
      info = null;
      codes = [];
      widgetKey = null;
    },

    /**
     * One reading cycle, unless one ran less than `minAgeMs` ago. Never throws.
     * @param {{ minAgeMs?: number }} [options]
     */
    async refresh({ minAgeMs = 0 } = {}) {
      if (discovering) {
        await discovering;
      }
      if (refreshing) {
        return refreshing;
      }
      if (minAgeMs > 0 && lastRefreshAt !== null && now() - lastRefreshAt < minAgeMs) {
        logger.debug(`Read ${now() - lastRefreshAt} ms ago, skipped`);
        return false;
      }
      if (!isConfigured(config())) {
        return false;
      }
      refreshing = runRefresh()
        .catch((err) => {
          logger.error(`Reading failed: ${err.message}`);
          return false;
        })
        .finally(() => {
          refreshing = null;
        });
      return refreshing;
    },

    /** The regulation was just added (or updated) in Gladys: every state now, then the widget. */
    async deviceCreated(device) {
      if (device?.external_id !== ids().device) {
        return;
      }
      transport = null;
      if (!values) {
        await regulation.refresh();
      } else {
        await publishTransport();
        // The SDK forgets the published values on creation: everything goes again.
        await publishStates();
      }
      gladys.requestWidgetRefresh?.(WIDGET_KEY);
    },

    /** What the widget needs. */
    snapshot() {
      return {
        discovered,
        info,
        values,
        readingAt,
        codes: [...codes],
        connected: discovered && !lost && failures === 0,
      };
    },

    /** "Test the connection": a sentence, or an ActionFailure. */
    async testConnection() {
      const frame = await readForAction('Connection test');
      const connected = Object.entries(frame.temperatures).filter(
        ([code, value]) => value !== null && CHANNEL_BY_CODE.has(code),
      );
      const outdoor = frame.temperatures.S10;
      const model = deviceName({ systemType: frame.systemType });
      logger.info(`Connection test: ${model}, ${connected.length} sensor(s) connected`);
      return render(
        TEMPLATES.connectionOk,
        model,
        connected.length,
        outdoor === null ? null : `${formatNumber(outdoor)} °C`,
      );
    },

    /** "List the connected sensors": every one in the logs, as many as fit in the toast. */
    async listSensors() {
      const frame = await readForAction('Sensor list');
      const items = Object.entries(frame.temperatures)
        .filter(([code, value]) => value !== null && CHANNEL_BY_CODE.has(code))
        .map(([code, value]) => `${code} ${formatNumber(value)} °C`);
      logger.info(`Connected sensors: ${items.join(', ') || 'none'}`);
      const message = {};
      for (const [code, template] of Object.entries(TEMPLATES.sensorList)) {
        let list = '';
        for (const item of items) {
          const next = list ? `${list}, ${item}` : item;
          if (template(`${next}, …`).length > TOAST_MAX) {
            list = `${list}, …`;
            break;
          }
          list = next;
        }
        message[code] = template(list || '-');
      }
      return message;
    },

    /**
     * The scene action: one channel read now, for the next actions.
     * @param {unknown} rawCode
     * @returns {Promise<{ value: number, unit: string }>}
     */
    async readChannel(rawCode) {
      const code = String(rawCode ?? '')
        .trim()
        .toUpperCase();
      const channel = CHANNEL_BY_CODE.get(code);
      if (!channel) {
        throw new ActionFailure(MESSAGES.unknownChannel);
      }
      const frame = await readForAction('Scene action');
      const value = channelValue(frame, code);
      if (value === null) {
        throw new ActionFailure(MESSAGES.notConnected);
      }
      logger.info(`Scene action: ${code} read`);
      return { value, unit: RAW_UNIT[channel.kind] };
    },
  };
  return regulation;
}
