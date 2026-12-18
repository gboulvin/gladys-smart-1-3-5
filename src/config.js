// -----------------------------------------------------------------------------
// Integration configuration.
//
// Filled in by the user in Gladys from the `config_schema` of the manifest. The
// SDK fetches it (`gladys.getConfig()`) and notifies every change
// (`gladys.onConfigUpdated()`). This module provides the defaults and
// normalizes the received object, so the rest of the code never meets
// `undefined`.
// -----------------------------------------------------------------------------

// Defaults: they MUST stay consistent with the `default` values declared in
// the `config_schema` of the manifest.
export const DEFAULT_CONFIG = {
  // Seconds between two reads of a vehicle. Gladys polls at most once a
  // minute: slower intervals are applied by skipping polls (see the fleet).
  // Five minutes at least: the Smart cloud throttles frequent callers.
  poll_frequency: 600,
  // Battery level (%) under which the `battery_low` scene trigger fires.
  low_battery_threshold: 20,
};

const MIN_POLL_FREQUENCY = 300;
const MAX_POLL_FREQUENCY = 3600;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const numberOr = (value, fallback) => {
  const number = Number(value ?? fallback);
  return Number.isFinite(number) ? number : fallback;
};

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    username: String(raw.username ?? '').trim(),
    password: String(raw.password ?? ''),
    // Numbers may arrive as strings from a form.
    poll_frequency: clamp(
      numberOr(raw.poll_frequency, DEFAULT_CONFIG.poll_frequency),
      MIN_POLL_FREQUENCY,
      MAX_POLL_FREQUENCY,
    ),
    low_battery_threshold: clamp(
      numberOr(raw.low_battery_threshold, DEFAULT_CONFIG.low_battery_threshold),
      1,
      99,
    ),
  };
}

export const hasCredentials = (config) => Boolean(config.username && config.password);
