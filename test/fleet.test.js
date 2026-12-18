import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import {
  BATTERY_LOW_TRIGGER,
  CHARGING_FINISHED_TRIGGER,
  CHARGING_STARTED_TRIGGER,
  Fleet,
} from '../src/fleet.js';
import { buildDiscoveredDevices } from '../src/devices/index.js';
import { normalizeConfig } from '../src/config.js';

const VEHICLE = { vin: 'V1', name: '#3', series: 'HC1' };
const config = normalizeConfig({ username: 'a@b.c', password: 'x', low_battery_threshold: 20 });

// A cloud whose next statuses are scripted.
function fakeFleet(statuses) {
  const gladys = createFakeGladys();
  let now = 1_000_000;
  const cloud = {
    listVehicles: async () => [VEHICLE],
    getStatus: async () => statuses.shift(),
  };
  const fleet = new Fleet(gladys, { createCloud: () => cloud, now: () => now });
  fleet.configure(config);
  return { gladys, fleet, advance: (ms) => (now += ms) };
}

const deviceOf = (gladys) => buildDiscoveredDevices(gladys, [VEHICLE])[0];

test('without credentials the fleet is not configured and finds nothing', async () => {
  const fleet = new Fleet(createFakeGladys(), { createCloud: () => assert.fail('no cloud') });
  fleet.configure(normalizeConfig());
  assert.equal(fleet.isConfigured(), false);
  assert.deepEqual(await fleet.discover(), []);
});

test('a poll publishes the states, and the first read fires no event', async () => {
  const { gladys, fleet } = fakeFleet([
    { batteryLevel: 80, range: 300, charging: false, plugged: false },
  ]);
  await fleet.discover();
  assert.equal(await fleet.poll(deviceOf(gladys), config), true);
  assert.equal(gladys.fake.states.length, 4);
  assert.equal(gladys.fake.sceneEvents.length, 0);
});

test('polls closer than the user interval are skipped', async () => {
  const idle = { batteryLevel: 80, charging: false };
  const { gladys, fleet, advance } = fakeFleet([idle, idle]);
  await fleet.discover();
  const device = deviceOf(gladys);
  assert.equal(await fleet.poll(device, config), true);
  advance(60_000);
  assert.equal(await fleet.poll(device, config), false);
  advance(600_000);
  assert.equal(await fleet.poll(device, config), true);
});

test('charging transitions fire one event each, with the declared variables', async () => {
  const { gladys, fleet, advance } = fakeFleet([
    { batteryLevel: 50, range: 150, charging: false },
    { batteryLevel: 50, range: 150, charging: true },
    { batteryLevel: 55, range: 160, charging: true },
    { batteryLevel: 100, range: 300, charging: false },
  ]);
  await fleet.discover();
  const device = deviceOf(gladys);
  for (let i = 0; i < 4; i += 1) {
    await fleet.poll(device, config);
    advance(700_000);
  }
  assert.deepEqual(
    gladys.fake.sceneEvents.map((e) => e.key),
    [CHARGING_STARTED_TRIGGER, CHARGING_FINISHED_TRIGGER],
  );
  assert.equal(gladys.fake.sceneEvents[0].data.device, device.external_id);
  assert.equal(gladys.fake.sceneEvents[0].data.vehicle, '#3');
  assert.equal(gladys.fake.sceneEvents[0].data.battery_level, 50);
});

test('battery_low fires once, when the level crosses the threshold', async () => {
  const { gladys, fleet, advance } = fakeFleet([
    { batteryLevel: 22 },
    { batteryLevel: 19 },
    { batteryLevel: 18 },
  ]);
  await fleet.discover();
  const device = deviceOf(gladys);
  for (let i = 0; i < 3; i += 1) {
    await fleet.poll(device, config);
    advance(700_000);
  }
  assert.deepEqual(
    gladys.fake.sceneEvents.map((e) => e.key),
    [BATTERY_LOW_TRIGGER],
  );
});

test('a new account drops the vehicles and the snapshots of the previous one', async () => {
  const { gladys, fleet } = fakeFleet([{ batteryLevel: 80 }]);
  await fleet.discover();
  await fleet.poll(deviceOf(gladys), config);
  fleet.configure({ ...config, password: 'other' });
  assert.deepEqual(fleet.vehicles, []);
  assert.equal(fleet.snapshotOf('V1'), undefined);
});
