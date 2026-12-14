// -----------------------------------------------------------------------------
// Integration configuration.
//
// Filled in by the user in Gladys from the `config_schema` of
// `gladys-assistant-integration.json`; this module provides the defaults and
// normalizes the received object, so the rest of the code never deals with
// `undefined` or with a number typed as a string.
// -----------------------------------------------------------------------------

import { CHANNEL_CODES, DEFAULT_CHANNELS } from './channels.js';

/** The languages of the Gladys interface: feature names, messages, widget. */
export const LANGUAGES = ['en', 'fr', 'de', 'es'];

/** Refresh interval bounds, in minutes. */
export const POLL_MINUTES = { min: 1, max: 60, default: 1 };

// Defaults: they MUST stay consistent with the `default` values of the
// manifest `config_schema` (checked by test/manifest.test.js).
export const DEFAULT_CONFIG = {
  host: '',
  port: 80,
  username: 'solvis',
  password: '',
  poll_interval: POLL_MINUTES.default, // minutes
  channels: DEFAULT_CHANNELS,
  language: 'fr',
};

/**
 * "192.0.2.10", "solvisremote.local", or a pasted "http://host:8080/remote.html":
 * the bare host, and the port when one was pasted.
 * @param {unknown} raw
 * @returns {{ host: string, port: number | null }}
 */
export function parseHost(raw) {
  const text = String(raw ?? '')
    .trim()
    .replace(/^[a-z]+:\/\//i, '')
    .replace(/[/?#].*$/, '')
    .replace(/^.*@/, ''); // never keep credentials pasted in the address
  const bracketed = text.match(/^\[([^\]]*)\](?::(\d+))?$/);
  if (bracketed) {
    return { host: bracketed[1], port: bracketed[2] ? Number(bracketed[2]) : null };
  }
  const colons = (text.match(/:/g) ?? []).length;
  if (colons === 1) {
    const [host, port] = text.split(':');
    return { host, port: /^\d+$/.test(port) ? Number(port) : null };
  }
  return { host: text, port: null }; // a name, IPv4, or a bare IPv6 address
}

const validPort = (value) => Number.isInteger(value) && value >= 1 && value <= 65535;

/** The channels the user ticked, in the canonical order, unknown codes dropped. */
export function parseChannels(raw) {
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
      ? raw.split(/[\s,;]+/)
      : DEFAULT_CHANNELS;
  const wanted = new Set(list.map((code) => String(code).trim().toUpperCase()));
  return CHANNEL_CODES.filter((code) => wanted.has(code));
}

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} [raw] config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const minutes = Math.round(Number(raw.poll_interval ?? DEFAULT_CONFIG.poll_interval));
  const { host, port: pastedPort } = parseHost(raw.host);
  const port = Math.round(Number(raw.port ?? DEFAULT_CONFIG.port));
  const username = String(raw.username ?? '').trim();
  return {
    host,
    // A port typed in the address wins over the default one.
    port:
      pastedPort &&
      validPort(pastedPort) &&
      (raw.port === undefined || port === DEFAULT_CONFIG.port)
        ? pastedPort
        : validPort(port)
          ? port
          : DEFAULT_CONFIG.port,
    username: username || DEFAULT_CONFIG.username,
    password: typeof raw.password === 'string' ? raw.password : '',
    poll_interval: Number.isFinite(minutes)
      ? Math.min(POLL_MINUTES.max, Math.max(POLL_MINUTES.min, minutes))
      : DEFAULT_CONFIG.poll_interval,
    channels: parseChannels(raw.channels ?? DEFAULT_CONFIG.channels),
    language: LANGUAGES.includes(raw.language) ? raw.language : DEFAULT_CONFIG.language,
  };
}

/** The integration can only read the regulation once its address is set. */
export function isConfigured(config) {
  return Boolean(config.host);
}

/** The refresh period, in milliseconds. */
export const pollPeriodMs = (config) => config.poll_interval * 60 * 1000;
