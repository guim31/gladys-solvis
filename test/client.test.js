// -----------------------------------------------------------------------------
// The HTTP Digest client, against the fake SolvisRemote (real Digest check):
// a reading, the wrong password, another web server, a cut, a timeout.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import {
  ERROR_KIND,
  SolvisError,
  createClient,
  digestAuthorization,
} from '../src/solvis/client.js';
import { PASSWORD, USERNAME, startFakeSolvis } from './helpers/fakeSolvis.js';

async function setup(t, overrides = {}) {
  const server = await startFakeSolvis();
  t.after(() => server.close());
  const config = {
    host: server.host,
    port: server.port,
    username: USERNAME,
    password: PASSWORD,
    ...overrides,
  };
  return { server, client: createClient({ getConfig: () => config, timeoutMs: 300 }) };
}

const rejectsWith = (promise, kind) =>
  assert.rejects(promise, (err) => err instanceof SolvisError && err.kind === kind);

test('RFC 2617 example: the Digest response is the published one', () => {
  const header = digestAuthorization(
    {
      params: {
        realm: 'testrealm@host.com',
        qop: 'auth,auth-int',
        nonce: 'dcd98b7102dd2f0e8b11d0f600bfb0c093',
        opaque: '5ccc069c403ebaf9f0171e9517f40e41',
      },
    },
    {
      username: 'Mufasa',
      password: 'Circle Of Life',
      method: 'GET',
      uri: '/dir/index.html',
      cnonce: '0a4f113b',
    },
  );
  assert.match(header, /response="6629fae49393a05397450978507c4ef1"/);
  assert.match(header, /qop=auth, nc=00000001, cnonce="0a4f113b"/);
});

test('a reading through the Digest authentication', async (t) => {
  const { server, client } = await setup(t);
  const { values } = await client.read();
  assert.equal(values.temperatures.S1, 63);
  assert.equal(server.state.requests, 2); // the challenge, then the answer
  assert.equal(server.state.authorized, 1);
});

test('the wrong password is an authentication error', async (t) => {
  const { client } = await setup(t, { password: 'wrong' });
  await rejectsWith(client.read(), ERROR_KIND.AUTH);
});

test('another web server, or a truncated frame, is a protocol error', async (t) => {
  const { server, client } = await setup(t);
  server.state.mode = 'html';
  await rejectsWith(client.read(), ERROR_KIND.PROTOCOL);
  server.state.mode = 'short';
  await rejectsWith(client.read(), ERROR_KIND.PROTOCOL);
});

test('a cut connection, a silent device, a closed port: unreachable', async (t) => {
  const { server, client } = await setup(t);
  server.state.mode = 'reset';
  await rejectsWith(client.read(), ERROR_KIND.UNREACHABLE);
  server.state.mode = 'hang';
  await rejectsWith(client.read(), ERROR_KIND.UNREACHABLE);

  const probe = net.createServer();
  await new Promise((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const { port } = probe.address();
  await new Promise((resolve) => probe.close(resolve));
  const closed = createClient({
    getConfig: () => ({ host: '127.0.0.1', port, username: USERNAME, password: PASSWORD }),
    timeoutMs: 300,
  });
  await rejectsWith(closed.read(), ERROR_KIND.UNREACHABLE);
});

test('no error message ever holds the password', async (t) => {
  const { server, client } = await setup(t, { password: 'S3cret-pass' });
  for (const mode of ['ok', 'html', 'reset', 'hang']) {
    server.state.mode = mode;
    const err = await client.read().catch((e) => e);
    assert.ok(err instanceof SolvisError, mode);
    assert.doesNotMatch(err.message, /S3cret/);
  }
});

test('a Digest algorithm other than MD5 is a protocol error, not a wrong password', async (t) => {
  const { server, client } = await setup(t);
  server.state.algorithm = 'SHA-256';
  await rejectsWith(client.read(), ERROR_KIND.PROTOCOL);
});
