// -----------------------------------------------------------------------------
// A complete test world: the SDK's fake Gladys, a fake SolvisRemote on
// 127.0.0.1, and the integration wired on top through registerHandlers.
// -----------------------------------------------------------------------------

import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../../src/app.js';
import { PASSWORD, USERNAME, startFakeSolvis } from './fakeSolvis.js';

// The integration logs its lifecycle; keep the test output readable
// (LOG_LEVEL is read on every log call). LOG_LEVEL=debug npm test shows them.
process.env.LOG_LEVEL ??= 'silent';

export const MINUTE = 60 * 1000;

/** A controllable clock. */
export function createClock(start = Date.parse('2026-12-14T08:00:00Z')) {
  let current = start;
  return {
    now: () => current,
    advance(ms) {
      current += ms;
    },
  };
}

/**
 * @param {object} [options]
 * @param {object} [options.config] raw integration config, merged over host, port and login
 * @param {object} [options.raw] raw frame values replacing the real ones before the start
 * @param {boolean} [options.connect]
 */
export async function createWorld({
  config = {},
  raw = {},
  connect = true,
  clock = createClock(),
} = {}) {
  const server = await startFakeSolvis();
  Object.assign(server.state.raw, raw);
  const fullConfig = {
    host: server.host,
    port: server.port,
    username: USERNAME,
    password: PASSWORD,
    language: 'fr',
    ...config,
  };
  const gladys = createFakeGladys({ config: fullConfig, devices: [] });
  const app = registerHandlers(gladys, { timers: false, now: clock.now, timeoutMs: 500 });
  if (connect) {
    await gladys.connect();
  }
  return {
    gladys,
    fake: gladys.fake,
    server,
    solvis: server.state,
    app,
    regulation: app.regulation,
    clock,
    config: fullConfig,
    async close() {
      await app.stop();
      await server.close();
    },
  };
}

/** The discovered regulation. */
export const device = (world) => world.fake.discoveredDevices.at(-1);

/** Adds the regulation to Gladys, as the user would. */
export async function addRegulation(world) {
  await world.fake.deviceCreated(device(world));
}

/** The external id of a feature of the regulation. */
export const featureId = (world, code) =>
  world.gladys.externalIds('regulation', 'solvis').feature(code);

/** One refresh cycle, as the timer runs it, minutes later. */
export async function cycle(world, minutes = 1) {
  world.clock.advance(minutes * MINUTE);
  await world.app.poller.tick();
}
