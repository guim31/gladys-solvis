// -----------------------------------------------------------------------------
// The "Solvis regulation" widget: within the core's budget, its tiles bound to
// features that exist, the status list hideable, the placeholders.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { CHANNEL_CODES } from '../src/channels.js';
import { MESSAGES } from '../src/i18n.js';
import { addRegulation, createWorld, cycle, device } from './helpers/world.js';

async function world(t, options) {
  const w = await createWorld(options);
  t.after(() => w.close());
  await addRegulation(w);
  return w;
}

const show = (w, settings = {}, language = 'fr') =>
  w.fake.widgetGet('regulation', {
    settings: { device: device(w).external_id, ...settings },
    language,
  });

const budget = (content) => {
  assert.ok(content.components.length <= 8);
  assert.ok(content.components.filter((c) => c.type === 'text').length <= 2);
  assert.doesNotThrow(() => validateWidgetContent(content));
};

test('four tiles bound to real features, one status list', async (t) => {
  const w = await world(t, { config: { channels: CHANNEL_CODES }, raw: { A12: 100, SL: 42 } });
  const { data } = await show(w);
  const { content } = data;
  budget(content);
  const features = new Set(device(w).features.map((f) => f.external_id));
  const tiles = content.components.filter((c) => c.type === 'value');
  assert.equal(tiles.length, 4);
  for (const tile of tiles) {
    assert.ok(features.has(tile.device_feature), tile.device_feature);
  }
  const status = content.components.find((c) => c.type === 'status');
  assert.deepEqual(
    status.items.map((item) => [item.label, item.value]),
    [
      ['Régulation', 'En ligne'],
      ['Brûleur', 'En marche'],
      ['Pompe solaire', 'Arrêt'],
      ['Puissance solaire', '4.2 kW'],
      ['Heures brûleur', '13909 h'],
    ],
  );
});

test('the status list can be hidden, and says when the link is lost', async (t) => {
  const w = await world(t);
  const hidden = (await show(w, { show_details: false }, 'en')).data.content;
  budget(hidden);
  assert.ok(!hidden.components.some((c) => c.type === 'status'));
  w.solvis.mode = 'reset';
  await cycle(w);
  const shown = (await show(w, {}, 'de')).data.content;
  budget(shown);
  const status = shown.components.find((c) => c.type === 'status');
  assert.deepEqual([status.items[0].value, status.items[0].color], ['Nicht erreichbar', 'danger']);
});

test('only the imported channels appear', async (t) => {
  const w = await world(t, { config: { channels: ['S2', 'A1'] } });
  const { content } = (await show(w)).data;
  budget(content);
  assert.equal(content.components.filter((c) => c.type === 'value').length, 1);
  const status = content.components.find((c) => c.type === 'status');
  assert.deepEqual(
    status.items.map((item) => item.label),
    ['Régulation', 'Pompe solaire'],
  );
});

test('placeholders: no device chosen, not configured', async (t) => {
  const w = await world(t);
  const none = await w.fake.widgetGet('regulation', { settings: {}, language: 'es' });
  assert.equal(none.data.content.components[0].text, MESSAGES.pickDevice.es);
  await w.fake.configUpdated({ ...w.config, host: '' });
  const unconfigured = await show(w, {}, 'en');
  assert.equal(unconfigured.data.content.components[0].text, MESSAGES.notConfigured.en);
});
