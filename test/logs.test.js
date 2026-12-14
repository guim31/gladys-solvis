// -----------------------------------------------------------------------------
// Quiet logs (maintainer's rule): a normal reading cycle writes nothing at the
// info level, a repeated error one line when it starts and one when it ends,
// and no log line ever holds the password.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PASSWORD } from './helpers/fakeSolvis.js';
import { addRegulation, createWorld, cycle, device } from './helpers/world.js';

/** Captures every log line (debug included) while `run` runs. */
async function captureLogs(t, run) {
  const lines = [];
  const previous = process.env.LOG_LEVEL;
  process.env.LOG_LEVEL = 'debug';
  const record = (...args) =>
    lines.push(args.map((arg) => (typeof arg === 'string' ? arg : JSON.stringify(arg))).join(' '));
  t.mock.method(console, 'log', record);
  t.mock.method(console, 'error', record);
  t.mock.method(console, 'warn', record);
  try {
    await run();
  } finally {
    process.env.LOG_LEVEL = previous;
    t.mock.restoreAll();
  }
  return lines;
}

const atLeastInfo = (lines) => lines.filter((line) => /\[(INFO|WARN|ERROR)\]/.test(line));

test('a normal reading cycle writes nothing at the info level', async (t) => {
  const world = await createWorld();
  t.after(() => world.close());
  await addRegulation(world);
  world.solvis.raw.S10 = -70;
  const lines = await captureLogs(t, async () => {
    await cycle(world);
    await cycle(world);
    await world.fake.poll(device(world));
  });
  assert.ok(lines.length > 0, 'the debug level shows the cycle');
  assert.deepEqual(atLeastInfo(lines), []);
});

test('a failure repeated over cycles: one warning, then one line when it ends', async (t) => {
  const world = await createWorld();
  t.after(() => world.close());
  await addRegulation(world);
  const lines = await captureLogs(t, async () => {
    world.solvis.mode = 'reset';
    for (let i = 0; i < 4; i += 1) {
      await cycle(world);
    }
    world.solvis.mode = 'ok';
    await cycle(world);
    await cycle(world);
  });
  const loud = atLeastInfo(lines);
  assert.equal(loud.filter((line) => /\[WARN\]/.test(line)).length, 1, loud.join('\n'));
  assert.equal(loud.filter((line) => /answers again/.test(line)).length, 1, loud.join('\n'));
  assert.equal(loud.filter((line) => /readable again after/.test(line)).length, 1, loud.join('\n'));
  assert.equal(loud.length, 3, loud.join('\n'));
});

test('the password never reaches the logs, whatever happens', async (t) => {
  const lines = await captureLogs(t, async () => {
    const world = await createWorld();
    await addRegulation(world);
    world.solvis.password = 'other';
    await cycle(world);
    world.solvis.mode = 'html';
    await cycle(world);
    await world.fake.action('test_connection', {});
    await world.close();
  });
  assert.ok(lines.length > 2, lines.join('\n'));
  for (const line of lines) {
    assert.doesNotMatch(line, new RegExp(PASSWORD));
  }
});
