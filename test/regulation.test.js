// -----------------------------------------------------------------------------
// The regulation end to end, against the fake SolvisRemote and the SDK's fake
// Gladys: discovery, the container's own timer, the states, the link lost and
// back, a sensor that fails, the actions and the scene action.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CHANNELS } from '../src/channels.js';
import { normalizeConfig, parseHost } from '../src/config.js';
import { TRIGGERS } from '../src/regulation.js';
import { addRegulation, createWorld, cycle, device, featureId } from './helpers/world.js';

const codesOf = (world) =>
  device(world).features.map((feature) => feature.external_id.split(':').at(-1));

test('discovery: the ticked channels, minus the sensors that are not wired', async (t) => {
  const world = await createWorld();
  t.after(() => world.close());
  const dev = device(world);
  assert.equal(dev.name, 'SolvisMax');
  assert.equal(dev.external_id, 'ext:test-integration:regulation:solvis');
  assert.equal(dev.should_poll, false);
  assert.deepEqual(
    codesOf(world),
    DEFAULT_CHANNELS.filter((code) => !['S14', 'RF1', 'RF2', 'RF3'].includes(code)),
  );
  assert.equal(dev.features.find((f) => f.external_id.endsWith(':S1')).name, 'S1 Ballon haut');
  assert.equal(world.fake.connectionStatus.connected, true);
});

test('nothing is published before the device is added; everything once it is', async (t) => {
  const world = await createWorld();
  t.after(() => world.close());
  assert.equal(world.fake.states.length, 0);
  await addRegulation(world);
  assert.equal(world.fake.lastState(featureId(world, 'S1')), 63);
  assert.equal(world.fake.lastState(featureId(world, 'S10')), 14.4);
  assert.equal(world.fake.lastState(featureId(world, 'A3')), 1);
  assert.equal(world.fake.transports.at(-1).transport, 'local');
  assert.ok(world.fake.widgetRefreshes.includes('regulation'));
});

test('the container reads on its own timer, without onPoll; only changes are published', async (t) => {
  const world = await createWorld();
  t.after(() => world.close());
  await addRegulation(world);
  const before = world.fake.states.length;
  const requests = world.solvis.authorized;
  await cycle(world);
  assert.equal(world.solvis.authorized, requests + 1, 'the timer read the regulation');
  assert.equal(world.fake.states.length, before, 'nothing changed, nothing published');
  world.solvis.raw.S10 = -55;
  world.solvis.raw.A12 = 100;
  await cycle(world);
  assert.equal(world.fake.lastState(featureId(world, 'S10')), -5.5);
  assert.equal(world.fake.lastState(featureId(world, 'A12')), 1);
  assert.equal(world.fake.states.length, before + 2);
});

test('the core onPoll is a fallback: skipped right after a timer reading', async (t) => {
  const world = await createWorld();
  t.after(() => world.close());
  await addRegulation(world);
  await cycle(world);
  const requests = world.solvis.authorized;
  await world.fake.poll(device(world));
  assert.equal(world.solvis.authorized, requests);
  world.clock.advance(60_000);
  await world.fake.poll(device(world));
  assert.equal(world.solvis.authorized, requests + 1);
});

test('the link lost after two failures, back with the outage duration', async (t) => {
  const world = await createWorld();
  t.after(() => world.close());
  await addRegulation(world);
  world.solvis.mode = 'reset';
  await cycle(world);
  assert.equal(world.fake.sceneEvents.length, 0, 'one miss is not a loss');
  assert.equal(world.fake.connectionStatus.connected, false);
  await cycle(world);
  assert.deepEqual(world.fake.sceneEvents.at(-1), {
    key: TRIGGERS.LOST,
    data: { device: device(world).external_id },
  });
  assert.equal(world.fake.transports.at(-1).transport, 'unreachable');
  world.solvis.mode = 'ok';
  await cycle(world, 5);
  assert.deepEqual(world.fake.sceneEvents.at(-1), {
    key: TRIGGERS.RESTORED,
    data: { device: device(world).external_id, down_minutes: 5 },
  });
  assert.equal(world.fake.transports.at(-1).transport, 'local');
  assert.equal(world.fake.connectionStatus.connected, true);
});

test('the connection status says what is wrong, in the four languages', async (t) => {
  const world = await createWorld({ config: { password: 'wrong' } });
  t.after(() => world.close());
  const status = world.fake.connectionStatus;
  assert.equal(status.connected, false);
  assert.match(status.message.fr, /mot de passe/);
  assert.deepEqual(Object.keys(status.message).sort(), ['de', 'en', 'es', 'fr']);
  assert.equal(world.fake.discoveredDevices.length, 0);
});

test('a sensor that stops reading fires the trigger once, and comes back quietly', async (t) => {
  const world = await createWorld();
  t.after(() => world.close());
  await addRegulation(world);
  world.solvis.raw.S8 = 2500;
  await cycle(world);
  await cycle(world);
  const faults = world.fake.sceneEvents.filter((e) => e.key === TRIGGERS.SENSOR_FAULT);
  assert.deepEqual(faults, [
    { key: TRIGGERS.SENSOR_FAULT, data: { device: device(world).external_id, sensor: 'S8' } },
  ]);
  assert.equal(world.fake.lastState(featureId(world, 'S8')), 14.6, 'no 250 °C published');
  delete world.solvis.raw.S8;
  world.solvis.raw.S8 = 21;
  await cycle(world);
  assert.equal(world.fake.lastState(featureId(world, 'S8')), 2.1);
  assert.equal(world.fake.sceneEvents.filter((e) => e.key === TRIGGERS.SENSOR_FAULT).length, 1);
});

test('a ticked sensor plugged in later: the device grows its feature', async (t) => {
  const world = await createWorld();
  t.after(() => world.close());
  await addRegulation(world);
  assert.ok(!codesOf(world).includes('S14'));
  world.solvis.raw.S14 = 600;
  await cycle(world);
  assert.ok(codesOf(world).includes('S14'));
});

test('a feature of the device in Gladys is kept even when its sensor is unplugged', async (t) => {
  const world = await createWorld({ raw: { S14: 600 } });
  t.after(() => world.close());
  await addRegulation(world);
  world.solvis.raw.S14 = 2500;
  await world.fake.scanRequest();
  assert.ok(codesOf(world).includes('S14'));
});

test('a new configuration: new channels, new language, read again', async (t) => {
  const world = await createWorld();
  t.after(() => world.close());
  await world.fake.configUpdated({ ...world.config, channels: ['S1', 'A12'], language: 'de' });
  assert.deepEqual(codesOf(world), ['S1', 'A12']);
  assert.equal(device(world).features[1].name, 'A12 Brenner');
});

test('test the connection: green on success, red with the reason on failure', async (t) => {
  const world = await createWorld();
  t.after(() => world.close());
  const ok = await world.fake.action('test_connection', {});
  assert.equal(ok.success, true);
  assert.match(ok.data.message.fr, /SolvisMax.*12 sonde\(s\).*extérieur 14.4 °C/);
  world.solvis.password = 'changed';
  const refused = await world.fake.action('test_connection', {});
  assert.equal(refused.success, false);
  assert.match(refused.error.fr, /mot de passe/);
});

test('list the sensors: the connected ones, within the toast', async (t) => {
  const world = await createWorld();
  t.after(() => world.close());
  const ok = await world.fake.action('list_sensors', {});
  assert.equal(ok.success, true);
  for (const text of Object.values(ok.data.message)) {
    assert.ok(text.length <= 200, text);
  }
  assert.match(ok.data.message.en, /^Connected sensors: S1 63 °C, S2 49.1 °C/);
  assert.doesNotMatch(ok.data.message.en, /S14|S7 /);
  world.solvis.mode = 'html';
  const failed = await world.fake.action('list_sensors', {});
  assert.equal(failed.success, false);
  assert.match(failed.error.fr, /sc2_val\.xml/);
});

test('the scene action reads one measurement now, imported or not', async (t) => {
  const world = await createWorld({ config: { channels: ['S1'] } });
  t.after(() => world.close());
  world.solvis.raw.S18 = 123;
  const ok = await world.fake.sceneAction('read_value', { channel: 'S18' });
  assert.equal(ok.success, true);
  assert.deepEqual(ok.data.outputs, { value: 12.3, unit: 'l/min' });
  const unwired = await world.fake.sceneAction('read_value', { channel: 'S14' });
  assert.equal(unwired.success, false);
  assert.match(unwired.error.fr, /pas branchée/);
  const unknown = await world.fake.sceneAction('read_value', { channel: 'X9' });
  assert.equal(unknown.success, false);
  assert.match(unknown.error.en, /Unknown measurement/);
  world.solvis.mode = 'reset';
  const down = await world.fake.sceneAction('read_value', { channel: 'S1' });
  assert.equal(down.success, false);
  assert.match(down.error.fr, /ne répond pas/);
});

test('not configured: a clear status, no reading', async (t) => {
  const world = await createWorld({ config: { host: '' } });
  t.after(() => world.close());
  assert.equal(world.fake.connectionStatus.connected, false);
  assert.match(world.fake.connectionStatus.message.en, /Enter the address/);
  assert.equal(world.solvis.requests, 0);
  const action = await world.fake.action('test_connection', {});
  assert.equal(action.success, false);
});

test('configuration: pasted addresses, channels, bounds', () => {
  assert.deepEqual(parseHost('http://192.0.2.40:8080/remote.html'), {
    host: '192.0.2.40',
    port: 8080,
  });
  assert.deepEqual(parseHost('http://solvis:pw@192.0.2.40/'), { host: '192.0.2.40', port: null });
  assert.deepEqual(parseHost('[2001:db8::5]:81'), { host: '2001:db8::5', port: 81 });
  assert.deepEqual(parseHost('2001:db8::5'), { host: '2001:db8::5', port: null });
  const config = normalizeConfig({
    host: '192.0.2.40:8080',
    poll_interval: '0',
    channels: ['a12', 'S1', 'S7', 'nope'],
    username: ' ',
  });
  assert.equal(config.port, 8080);
  assert.equal(config.poll_interval, 1);
  assert.deepEqual(config.channels, ['S1', 'A12']);
  assert.equal(config.username, 'solvis');
  assert.equal(normalizeConfig({ host: 'h:8080', port: 81 }).port, 81);
  assert.deepEqual(normalizeConfig({}).channels, DEFAULT_CHANNELS);
});

test('a configuration changed during a reading: the old reading is never applied', async (t) => {
  const world = await createWorld();
  t.after(() => world.close());
  await addRegulation(world);
  world.solvis.mode = 'hang';
  world.clock.advance(60_000);
  const stale = world.app.poller.tick();
  await new Promise((resolve) => setTimeout(resolve, 50));
  world.solvis.mode = 'ok';
  await world.fake.configUpdated({ ...world.config, channels: ['S1'] });
  await stale;
  assert.equal(world.fake.connectionStatus.connected, true);
  assert.deepEqual(codesOf(world), ['S1']);
  assert.equal(world.fake.sceneEvents.length, 0);
});

test('the widget is redrawn when the burner starts or the link drops', async (t) => {
  const world = await createWorld();
  t.after(() => world.close());
  await addRegulation(world);
  await cycle(world);
  const before = world.fake.widgetRefreshes.length;
  await cycle(world);
  assert.equal(world.fake.widgetRefreshes.length, before, 'nothing changed');
  world.solvis.raw.A12 = 100;
  await cycle(world);
  assert.equal(world.fake.widgetRefreshes.length, before + 1);
  world.solvis.mode = 'reset';
  await cycle(world);
  assert.equal(world.fake.widgetRefreshes.length, before + 2);
});
