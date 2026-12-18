import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, hasCredentials, DEFAULT_CONFIG } from '../src/config.js';

test('normalizeConfig returns the defaults and no credentials with no argument', () => {
  const config = normalizeConfig();
  assert.equal(config.poll_frequency, DEFAULT_CONFIG.poll_frequency);
  assert.equal(config.low_battery_threshold, DEFAULT_CONFIG.low_battery_threshold);
  assert.equal(hasCredentials(config), false);
});

test('normalizeConfig coerces numeric strings and trims the e-mail', () => {
  const config = normalizeConfig({
    username: ' a@b.c ',
    password: 'x',
    poll_frequency: '900',
    low_battery_threshold: '15',
  });
  assert.equal(config.username, 'a@b.c');
  assert.equal(config.poll_frequency, 900);
  assert.equal(config.low_battery_threshold, 15);
  assert.equal(hasCredentials(config), true);
});

test('the refresh interval stays within what the Smart cloud tolerates', () => {
  assert.equal(normalizeConfig({ poll_frequency: 10 }).poll_frequency, 300);
  assert.equal(normalizeConfig({ poll_frequency: 99999 }).poll_frequency, 3600);
  assert.equal(normalizeConfig({ poll_frequency: 'abc' }).poll_frequency, 600);
});
