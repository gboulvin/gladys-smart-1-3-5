import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEVICE_POLL_FREQUENCIES } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { buildDiscoveredDevices, buildStates } from '../src/devices/index.js';
import { FEATURE } from '../src/devices/vehicle.js';

const gladys = createFakeGladys();
const vehicles = [
  { vin: 'LDP11111111111111', name: '#1' },
  { vin: 'LDP22222222222222', name: '#5' },
];

test('one device per vehicle, keyed by the VIN', () => {
  const devices = buildDiscoveredDevices(gladys, vehicles);
  assert.equal(devices.length, 2);
  assert.ok(devices[0].external_id.endsWith(':vehicle:LDP11111111111111'));
  assert.notEqual(devices[0].external_id, devices[1].external_id);
});

test('Gladys accepts the discovery payload', async () => {
  const fresh = createFakeGladys();
  await fresh.publishDiscoveredDevices(buildDiscoveredDevices(fresh, vehicles));
  assert.equal(fresh.fake.discoveredDevices.length, 2);
});

test('every feature carries the columns Gladys needs to create it', () => {
  for (const device of buildDiscoveredDevices(gladys, vehicles)) {
    for (const feature of device.features) {
      const where = `${device.name} / ${feature.name}`;
      assert.ok(feature.name, `${where}: name`);
      assert.ok(Number.isFinite(feature.min), `${where}: min`);
      assert.ok(Number.isFinite(feature.max), `${where}: max`);
      assert.ok(feature.min <= feature.max, `${where}: min <= max`);
      assert.equal(typeof feature.read_only, 'boolean', `${where}: read_only`);
      assert.equal(typeof feature.has_feedback, 'boolean', `${where}: has_feedback`);
    }
  }
});

test('the device is polled once a minute, the user interval is applied by the fleet', () => {
  const [device] = buildDiscoveredDevices(gladys, vehicles);
  assert.equal(device.should_poll, true);
  assert.equal(device.poll_frequency, DEVICE_POLL_FREQUENCIES.EVERY_MINUTES);
});

test('buildStates publishes only the values the car reported', () => {
  const states = buildStates(gladys, vehicles[0].vin, {
    batteryLevel: 80,
    range: 250,
    charging: false,
    plugged: true,
  });
  assert.deepEqual(
    states.map((s) => s.state),
    [80, 250, 0, 1],
  );
  const ids = new Set(
    buildDiscoveredDevices(gladys, vehicles)[0].features.map((f) => f.external_id),
  );
  for (const state of states) {
    assert.ok(ids.has(state.device_feature_external_id));
  }
  assert.ok(Object.values(FEATURE).length === 5);
});
