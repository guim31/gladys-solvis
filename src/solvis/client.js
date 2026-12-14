// -----------------------------------------------------------------------------
// HTTP client of the regulation's web interface.
//
// The SolvisRemote (and the web interface of the SolvisControl 3) protects
// its pages with HTTP Digest authentication (RFC 2617/7616, MD5): a first
// request without credentials gets a 401 and a `WWW-Authenticate: Digest`
// challenge, the second one answers it. Node has no Digest client built in:
// this one is small (node:http and node:crypto only) and handles qop "auth"
// or no qop, and falls back to Basic should a device ask for it.
//
// Plain HTTP on the local network: the regulation has no HTTPS.
// -----------------------------------------------------------------------------

import { createHash, randomBytes } from 'node:crypto';
import http from 'node:http';
import { FrameError, extractData, parseFrame } from './frame.js';

export const DEFAULT_TIMEOUT_MS = 10_000;
/** sc2_val.xml is under 1 KB; anything far larger is not a regulation. */
const MAX_BODY_BYTES = 64 * 1024;

/** Why a reading failed. */
export const ERROR_KIND = {
  UNREACHABLE: 'unreachable', // refused, timeout, unknown host
  AUTH: 'auth', // 401 after the credentials
  PROTOCOL: 'protocol', // an answer, but not a SolvisControl one
};

export class SolvisError extends Error {
  /**
   * @param {string} kind ERROR_KIND
   * @param {string} message never holds a password
   */
  constructor(kind, message) {
    super(message);
    this.kind = kind;
  }
}

const md5 = (text) => createHash('md5').update(text).digest('hex');

/** The parameters of a `Digest realm="…", nonce="…", qop="auth"` challenge. */
export function parseChallenge(header) {
  const text = String(header ?? '');
  const scheme = text.match(/^\s*(\w+)/)?.[1]?.toLowerCase() ?? '';
  const params = {};
  for (const [, key, quoted, bare] of text.matchAll(/(\w+)=(?:"([^"]*)"|([^\s,]+))/g)) {
    params[key.toLowerCase()] = quoted ?? bare;
  }
  return { scheme, params };
}

/**
 * The Authorization header answering a Digest challenge.
 * @param {{ params: Record<string, string> }} challenge
 * @param {{ username: string, password: string, method: string, uri: string, cnonce?: string, nc?: number }} request
 */
export function digestAuthorization(
  challenge,
  { username, password, method, uri, cnonce, nc = 1 },
) {
  const { realm = '', nonce = '', opaque, algorithm = 'MD5' } = challenge.params;
  const qops = (challenge.params.qop ?? '').split(',').map((q) => q.trim());
  const qop = qops.includes('auth') ? 'auth' : null;
  const clientNonce = cnonce ?? randomBytes(8).toString('hex');
  const count = nc.toString(16).padStart(8, '0');
  let ha1 = md5(`${username}:${realm}:${password}`);
  if (/^md5-sess$/i.test(algorithm)) {
    ha1 = md5(`${ha1}:${nonce}:${clientNonce}`);
  }
  const ha2 = md5(`${method}:${uri}`);
  const response = qop
    ? md5(`${ha1}:${nonce}:${count}:${clientNonce}:${qop}:${ha2}`)
    : md5(`${ha1}:${nonce}:${ha2}`);
  const parts = [
    `username="${username}"`,
    `realm="${realm}"`,
    `nonce="${nonce}"`,
    `uri="${uri}"`,
    `algorithm=${algorithm}`,
    `response="${response}"`,
  ];
  if (opaque !== undefined) {
    parts.push(`opaque="${opaque}"`);
  }
  if (qop) {
    parts.push(`qop=${qop}`, `nc=${count}`, `cnonce="${clientNonce}"`);
  }
  return `Digest ${parts.join(', ')}`;
}

/** One GET: { status, headers, body }. Network failures are SolvisErrors. */
function get({ host, port, path, headers = {}, timeoutMs }) {
  return new Promise((resolve, reject) => {
    const request = http.get(
      { host, port, path, headers: { Connection: 'close', ...headers }, timeout: timeoutMs },
      (response) => {
        const chunks = [];
        let size = 0;
        response.on('data', (chunk) => {
          size += chunk.length;
          if (size > MAX_BODY_BYTES) {
            request.destroy(new SolvisError(ERROR_KIND.PROTOCOL, 'answer too large'));
            return;
          }
          chunks.push(chunk);
        });
        response.on('end', () =>
          resolve({
            status: response.statusCode,
            headers: response.headers,
            body: Buffer.concat(chunks).toString('latin1'),
          }),
        );
        response.on('error', (err) => reject(networkError(err)));
      },
    );
    const tooLong = () =>
      request.destroy(new SolvisError(ERROR_KIND.UNREACHABLE, `no answer within ${timeoutMs} ms`));
    // `timeout` only watches an idle socket: the overall timer also stops a
    // device that trickles its answer.
    const timer = setTimeout(tooLong, timeoutMs);
    request.on('timeout', tooLong);
    request.on('close', () => clearTimeout(timer));
    request.on('error', (err) => reject(networkError(err)));
  });
}

function networkError(err) {
  if (err instanceof SolvisError) {
    return err;
  }
  return new SolvisError(ERROR_KIND.UNREACHABLE, err.code ?? err.message);
}

/**
 * @param {object} options
 * @param {() => { host: string, port: number, username: string, password: string }} options.getConfig
 * @param {number} [options.timeoutMs]
 */
export function createClient({ getConfig, timeoutMs = DEFAULT_TIMEOUT_MS }) {
  /** GET with the authentication the device asks for. */
  async function fetchPage(path) {
    const { host, port, username, password } = getConfig();
    const first = await get({ host, port, path, timeoutMs });
    if (first.status !== 401) {
      return first;
    }
    // Several challenges may come in one header: Digest is preferred.
    const header = String(first.headers['www-authenticate'] ?? '');
    const digestAt = header.search(/digest\s/i);
    const challenge = parseChallenge(digestAt >= 0 ? header.slice(digestAt) : header);
    if (
      challenge.scheme === 'digest' &&
      !/^(md5|md5-sess)$/i.test(challenge.params.algorithm ?? 'MD5')
    ) {
      throw new SolvisError(ERROR_KIND.PROTOCOL, `unsupported Digest algorithm`);
    }
    let authorization;
    if (challenge.scheme === 'digest') {
      authorization = digestAuthorization(challenge, {
        username,
        password,
        method: 'GET',
        uri: path,
      });
    } else if (challenge.scheme === 'basic') {
      authorization = `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`;
    } else {
      throw new SolvisError(ERROR_KIND.PROTOCOL, 'unknown authentication scheme');
    }
    return get({ host, port, path, headers: { Authorization: authorization }, timeoutMs });
  }

  return {
    /**
     * One reading of the measurement frame.
     * @returns {Promise<{ hex: string, values: ReturnType<typeof parseFrame> }>}
     */
    async read() {
      // A random parameter, as the regulation's own page does: no cache on the way.
      const path = `/sc2_val.xml?dummy=${randomBytes(4).readUInt32BE(0)}`;
      const { status, body } = await fetchPage(path);
      if (status === 401) {
        throw new SolvisError(ERROR_KIND.AUTH, 'user name or password refused (HTTP 401)');
      }
      if (status !== 200) {
        throw new SolvisError(ERROR_KIND.PROTOCOL, `HTTP ${status} on sc2_val.xml`);
      }
      try {
        const hex = extractData(body);
        return { hex, values: parseFrame(hex) };
      } catch (err) {
        if (err instanceof FrameError) {
          throw new SolvisError(ERROR_KIND.PROTOCOL, err.message);
        }
        throw err;
      }
    },
  };
}
