// -----------------------------------------------------------------------------
// Conformity with the Gladys core, on every device discovered from realistic
// fixtures: the real SolvisMax frame with the default channels, with every
// channel ticked, and with every sensor wired and running — in every
// feature-name language.
//
// The table (test/fixtures/gladys-feature-table.json) is extracted from the
// core code: a category/type couple missing there shows as "undefined" or
// without icon in Gladys, a poll frequency outside its list is a 400 on
// discovery, a feature without min/max is a 422 on "Add to Gladys".
// Do not loosen this test to make it pass: fix the integration.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { CHANNEL_CODES } from '../src/channels.js';
import { addRegulation, createWorld, featureId } from './helpers/world.js';

const table = JSON.parse(
  await readFile(new URL('./fixtures/gladys-feature-table.json', import.meta.url), 'utf8'),
);

/** Every sensor wired, the burner and the solar pump running. */
const RUNNING = {
  S14: 652,
  S15: 121,
  S16: 455,
  RF1: 205,
  RF2: 198,
  RF3: 213,
  S17: 340,
  S18: 123,
  A1: 65,
  A12: 100,
  SL: 42,
};

const setups = [
  ['real frame, default channels', {}, {}],
  ['real frame, every channel', { channels: CHANNEL_CODES }, {}],
  ['everything running, every channel', { channels: CHANNEL_CODES }, RUNNING],
];

for (const language of ['en', 'fr', 'de', 'es']) {
  for (const [label, config, raw] of setups) {
    test(`the discovered device follows the Gladys rules (${label}, ${language})`, async (t) => {
      const world = await createWorld({ config: { ...config, language }, raw });
      t.after(() => world.close());
      const devices = world.fake.discoveredDevices;
      assert.equal(devices.length, 1);

      for (const device of devices) {
        const where = device.name;
        if (device.poll_frequency === undefined) {
          assert.notEqual(device.should_poll, true, `${where}: should_poll without poll_frequency`);
        } else {
          assert.equal(device.should_poll, true, `${where}: poll_frequency without should_poll`);
          assert.ok(table.poll_frequencies_ms.includes(device.poll_frequency));
        }

        assert.ok(device.features.length >= 10, `${where}: features missing`);
        const externalIds = new Set();
        const names = new Set();
        for (const feature of device.features) {
          const at = `${where} / ${feature.name}`;
          const pair = table.pairs[`${feature.category}/${feature.type}`];
          assert.ok(
            pair,
            `${at}: ${feature.category}/${feature.type} is not a couple Gladys knows`,
          );
          assert.ok(pair.label_en && pair.label_fr && pair.icon, `${at}: couple without label`);

          assert.equal(typeof feature.min, 'number', `${at}: min must be a number`);
          assert.equal(typeof feature.max, 'number', `${at}: max must be a number`);
          assert.ok(Number.isFinite(feature.min) && Number.isFinite(feature.max), at);
          assert.ok(feature.min <= feature.max, `${at}: min > max`);
          assert.equal(typeof feature.read_only, 'boolean', `${at}: read_only`);
          assert.equal(feature.read_only, true, `${at}: the integration never writes`);
          assert.equal(typeof feature.has_feedback, 'boolean', `${at}: has_feedback`);
          if (feature.unit !== undefined) {
            assert.ok(table.units.includes(feature.unit), `${at}: unknown unit ${feature.unit}`);
            const allowed = table.units_by_category[feature.category];
            if (allowed) {
              assert.ok(
                allowed.flat().includes(feature.unit),
                `${at}: ${feature.unit} not allowed`,
              );
            }
          }
          assert.ok(feature.name.trim() !== '' && feature.name.length <= 40, at);
          assert.ok(!externalIds.has(feature.external_id), `${at}: duplicate external_id`);
          externalIds.add(feature.external_id);
          assert.ok(!names.has(feature.name), `${at}: duplicate feature name on the device`);
          names.add(feature.name);
        }
      }
    });
  }
}

test('the published states only ever target features of the discovered device', async (t) => {
  for (const [, config, raw] of setups) {
    const world = await createWorld({ config, raw });
    t.after(() => world.close());
    await addRegulation(world);
    const known = new Set(world.fake.discoveredDevices[0].features.map((f) => f.external_id));
    assert.ok(world.fake.states.length >= 10);
    for (const state of world.fake.states) {
      assert.ok(known.has(state.device_feature_external_id), state.device_feature_external_id);
      assert.ok(Number.isFinite(state.state), state.device_feature_external_id);
      const feature = world.fake.discoveredDevices[0].features.find(
        (f) => f.external_id === state.device_feature_external_id,
      );
      assert.ok(
        state.state >= feature.min && state.state <= feature.max,
        `${feature.name}: ${state.state} outside ${feature.min}…${feature.max}`,
      );
    }
  }
});

test('outputs are 0/1, flows in m³/h, units converted', async (t) => {
  const world = await createWorld({ config: { channels: CHANNEL_CODES }, raw: RUNNING });
  t.after(() => world.close());
  await addRegulation(world);
  const last = (code) => world.fake.lastState(featureId(world, code));
  assert.equal(last('A1'), 1); // 65 % pump speed: on
  assert.equal(last('A12'), 1);
  assert.equal(last('A2'), 0);
  assert.equal(last('S18'), 0.738); // 12.3 l/min
  assert.equal(last('S17'), 0.34); // 340 l/h
  assert.equal(last('S14'), 65.2);
  assert.equal(last('SL'), 4.2);
  assert.equal(last('SE'), 53120);
  assert.equal(last('Z1'), 13909);
});
