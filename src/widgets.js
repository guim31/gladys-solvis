// -----------------------------------------------------------------------------
// The "Solvis regulation" dashboard widget: four temperatures, and a status
// list (link, burner, solar pump, solar power, burner hours).
//
// Pure builders (no I/O): the content is made from the last reading. Rules of
// the core worth knowing:
// - at most 8 components, 2 texts, cut BEFORE the references are resolved:
//   4 tiles and 1 status list stay within them;
// - the tiles are bound to the device features (live, no refresh needed);
// - the status list can be hidden by a widget setting.
// -----------------------------------------------------------------------------

import { WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { channelValue } from './channels.js';
import { deviceIds } from './devices.js';
import { MESSAGES, TEXT, pick } from './i18n.js';

// The regulation is read every minute or more; the tiles are live anyway.
const TTL_SECONDS = 120;

const textContent = (message, language) => ({
  ttl_seconds: 60,
  components: [{ type: 'text', variant: 'body', text: pick(message, language) }],
});

export const pickDeviceContent = (language) => textContent(MESSAGES.pickDevice, language);
export const notReadyContent = (language) => textContent(MESSAGES.widgetNotReady, language);
export const notConfiguredContent = (language) => textContent(MESSAGES.notConfigured, language);

/** The tiles, in order: channel, label. */
export const TILES = [
  ['S1', TEXT.bufferTop],
  ['S2', TEXT.hotWater],
  ['S10', TEXT.outdoor],
  ['S12', TEXT.flow1],
];

/**
 * @param {object} options
 * @param {object} options.gladys
 * @param {object} options.snapshot regulation.snapshot(): codes, values, connected
 * @param {string} options.language
 * @param {boolean} [options.showDetails] widget setting (true by default)
 */
export function buildRegulationContent({ gladys, snapshot, language, showDetails = true }) {
  const ids = deviceIds(gladys);
  const { codes, values } = snapshot;
  const has = (code) => codes.includes(code);
  const components = [];

  for (const [code, label] of TILES) {
    if (has(code)) {
      components.push({
        type: 'value',
        label: pick(label, language),
        icon: 'thermometer',
        device_feature: ids.feature(code),
      });
    }
  }

  // Without any tile, the status list stays: an empty widget says nothing.
  if (showDetails || components.length === 0) {
    const items = [
      {
        label: pick(TEXT.connection, language),
        value: pick(snapshot.connected ? TEXT.online : TEXT.offline, language),
        color: snapshot.connected ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.DANGER,
        icon: snapshot.connected ? 'check-circle' : 'alert-triangle',
      },
    ];
    for (const [code, label, icon] of [
      ['A12', TEXT.burner, 'zap'],
      ['A1', TEXT.solarPump, 'sun'],
    ]) {
      if (has(code)) {
        const on = channelValue(values, code) > 0;
        items.push({
          label: pick(label, language),
          value: pick(on ? TEXT.on : TEXT.off, language),
          color: on ? WIDGET_COLORS.WARNING : WIDGET_COLORS.NEUTRAL,
          icon,
        });
      }
    }
    if (has('SL')) {
      items.push({
        label: pick(TEXT.solarPower, language),
        value: `${channelValue(values, 'SL')} kW`,
        color: WIDGET_COLORS.INFO,
        icon: 'sun',
      });
    }
    if (has('Z1')) {
      items.push({
        label: pick(TEXT.burnerHours, language),
        value: `${channelValue(values, 'Z1')} h`,
        color: WIDGET_COLORS.NEUTRAL,
        icon: 'clock',
      });
    }
    components.push({ type: 'status', items });
  }

  return { ttl_seconds: TTL_SECONDS, components };
}
