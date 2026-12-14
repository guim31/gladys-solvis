// -----------------------------------------------------------------------------
// A fake SolvisRemote on 127.0.0.1: the `sc2_val.xml` page behind a real HTTP
// Digest authentication (RFC 2617, MD5, qop "auth", the response checked), and
// the real frame of test/fixtures/sc2_val.xml, whose values a test can change.
//
// Modes: `ok`; `reset` (the connection is cut: the device went away);
// `hang` (no answer: timeout); `html` (another web server at that address);
// `short` (a truncated frame).
// -----------------------------------------------------------------------------

import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { POSITIONS } from '../../src/solvis/frame.js';
import { parseChallenge } from '../../src/solvis/client.js';

export const REAL_BODY = readFileSync(
  new URL('../fixtures/sc2_val.xml', import.meta.url),
  'latin1',
);
export const REAL_HEX = REAL_BODY.match(/<data>\s*([0-9A-F]+)/)[1];

export const USERNAME = 'solvis';
export const PASSWORD = 'not-the-factory-one';
const REALM = 'SolvisRemote';

const md5 = (text) => createHash('md5').update(text).digest('hex');

/** Little-endian hexadecimal of `value` on `length` characters. */
export function toHex(value, length) {
  const unsigned = value < 0 ? value + 0x10000 : value;
  const big = unsigned.toString(16).toUpperCase().padStart(length, '0');
  return big.match(/../g).reverse().join('');
}

/** The real frame with some raw values replaced: { S10: -55, A12: 100, Z1: 14000 }. */
export function patchFrame(hex, raw) {
  let out = hex;
  for (const [code, value] of Object.entries(raw)) {
    const length = /^A\d+$/.test(code) ? 2 : 4;
    const at = POSITIONS[code];
    out = out.slice(0, at) + toHex(value, length) + out.slice(at + length);
  }
  return out;
}

/** @param {{ listen?: string }} [options] listen address (127.0.0.1; 0.0.0.0 for the Docker check) */
export async function startFakeSolvis({ listen = '127.0.0.1' } = {}) {
  const state = {
    mode: 'ok',
    password: PASSWORD,
    /** Raw values replacing the real frame's ones. */
    raw: {},
    /** Digest algorithm announced in the challenge. */
    algorithm: 'MD5',
    requests: 0,
    authorized: 0,
  };
  const nonces = new Set();

  const server = http.createServer((req, res) => {
    state.requests += 1;
    if (state.mode === 'reset') {
      req.socket.destroy();
      return;
    }
    if (state.mode === 'hang') {
      return; // never answers
    }
    if (state.mode === 'html') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<html><body>Router login</body></html>');
      return;
    }
    const challenge = () => {
      const nonce = randomBytes(8).toString('hex');
      nonces.add(nonce);
      res.writeHead(401, {
        'WWW-Authenticate': `Digest realm="${REALM}", nonce="${nonce}", qop="auth", algorithm=${state.algorithm}`,
      });
      res.end('401 Unauthorized');
    };
    const { scheme, params } = parseChallenge(req.headers.authorization);
    if (scheme !== 'digest' || !nonces.has(params.nonce)) {
      challenge();
      return;
    }
    const ha1 = md5(`${params.username}:${REALM}:${state.password}`);
    const ha2 = md5(`GET:${params.uri}`);
    const expected = md5(`${ha1}:${params.nonce}:${params.nc}:${params.cnonce}:auth:${ha2}`);
    if (
      params.username !== USERNAME ||
      params.response !== expected ||
      params.uri !== req.url ||
      params.realm !== REALM
    ) {
      challenge();
      return;
    }
    state.authorized += 1;
    if (!req.url.startsWith('/sc2_val.xml')) {
      res.writeHead(404);
      res.end();
      return;
    }
    let hex = patchFrame(REAL_HEX, state.raw);
    if (state.mode === 'short') {
      hex = hex.slice(0, 100);
    }
    res.writeHead(200, { 'Content-Type': 'text/xml' });
    res.end(`<xml>\n<data>\n${hex}\n</data>\n</xml>`);
  });

  await new Promise((resolve) => server.listen(listen === '127.0.0.1' ? 0 : 8080, listen, resolve));
  return {
    host: '127.0.0.1',
    port: server.address().port,
    state,
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections?.();
        server.close(() => resolve());
      }),
  };
}
