// -----------------------------------------------------------------------------
// The frame parser, on the real frame of a SolvisMax (test/fixtures/sc2_val.xml,
// from the tests of sc2xmlreader, MIT) and on patched copies of it.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FrameError, extractData, parseFrame, readUnsigned } from '../src/solvis/frame.js';
import { REAL_BODY, REAL_HEX, patchFrame } from './helpers/fakeSolvis.js';

test('the real frame: header, clock, system, temperatures', () => {
  const hex = extractData(REAL_BODY);
  assert.equal(hex, REAL_HEX);
  assert.equal(hex.slice(0, 12), 'AA5555AA056B');
  const values = parseFrame(hex);
  assert.equal(values.clock, '18:56:27');
  assert.equal(values.systemType, 6);
  assert.equal(values.systemNumber, 18);
  assert.deepEqual(Object.fromEntries(Object.entries(values.temperatures).slice(0, 13)), {
    S1: 63,
    S2: 49.1,
    S3: 28.9,
    S4: 43.9,
    S5: 21.9,
    S6: 22,
    S7: -35,
    S8: 14.6,
    S9: 31.1,
    S10: 14.4,
    S11: 39.1,
    S12: 31.7,
    S13: 35.9,
  });
});

test('the real frame: unwired sensors read 250.0 °C and come out as null', () => {
  const values = parseFrame(REAL_HEX);
  assert.equal(values.temperatures.S14, null);
  assert.equal(values.temperatures.S15, null);
  assert.equal(values.temperatures.S16, null);
  // Room sensors not fitted read exactly 0.
  assert.equal(values.temperatures.RF1, null);
  assert.equal(parseFrame(patchFrame(REAL_HEX, { RF1: 205 })).temperatures.RF1, 20.5);
});

test('the real frame: outputs, counters, flows, solar', () => {
  const values = parseFrame(REAL_HEX);
  assert.deepEqual(values.outputs, {
    A1: 0,
    A2: 0,
    A3: 100,
    A4: 100,
    A5: 0,
    A6: 100,
    A7: 0,
    A8: 0,
    A9: 0,
    A10: 0,
    A11: 0,
    A12: 0,
    A13: 0,
    A14: 0,
  });
  assert.deepEqual(values.counters, { Z1: 13909, Z2: 11457, Z3: 1479, Z4: 13772 });
  assert.deepEqual(values.flows, { S17: 0, S18: 0 });
  assert.deepEqual(values.solar, { SE: 53120, SL: 0 });
});

test('little-endian and signed values', () => {
  assert.equal(readUnsigned('B402', 0, 4), 692);
  const values = parseFrame(
    patchFrame(REAL_HEX, { S10: -125, S18: 123, S17: 340, SL: 42, A12: 1, Z1: 14000 }),
  );
  assert.equal(values.temperatures.S10, -12.5);
  assert.equal(values.flows.S18, 12.3);
  assert.equal(values.flows.S17, 340);
  assert.equal(values.solar.SL, 4.2);
  assert.equal(values.outputs.A12, 1);
  assert.equal(values.counters.Z1, 14000);
  // Neighbours untouched.
  assert.equal(values.temperatures.S9, 31.1);
  assert.equal(values.temperatures.S11, 39.1);
});

test('what is not a frame is refused', () => {
  assert.throws(() => extractData('<html>login</html>'), FrameError);
  assert.throws(() => extractData(`<xml><data>${REAL_HEX.slice(0, 150)}</data></xml>`), FrameError);
  assert.throws(() => extractData('<xml><data>ZZZZ</data></xml>'), FrameError);
  assert.equal(extractData(`<xml><data>${REAL_HEX.toLowerCase()}</data></xml>`), REAL_HEX);
});
