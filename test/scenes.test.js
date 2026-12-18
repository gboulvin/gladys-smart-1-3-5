import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { Fleet } from '../src/fleet.js';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { vehicleExternalId } from '../src/devices/index.js';
import { normalizeConfig } from '../src/config.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const config = normalizeConfig({ username: 'a@b.c', password: 'x' });
const VEHICLE = { vin: 'V1', name: '#1' };

async function setup(status) {
  const gladys = createFakeGladys();
  const cloud = { listVehicles: async () => [VEHICLE], getStatus: async () => status };
  const fleet = new Fleet(gladys, { createCloud: () => cloud });
  fleet.configure(config);
  await fleet.discover();
  return { gladys, fleet };
}

test('refresh_vehicle reads the car now and returns the declared outputs', async () => {
  const { gladys, fleet } = await setup({ batteryLevel: 71, range: 230, charging: true });
  const fields = { device: vehicleExternalId(gladys, 'V1') };
  const outputs = await SCENE_ACTIONS.refresh_vehicle(gladys, { fields, config, fleet });
  assert.deepEqual(outputs, { battery_level: 71, range: 230, charging: true });
  assert.ok(gladys.fake.states.length > 0, 'the states are published too');

  const declared = manifest.scene_actions.find((a) => a.key === 'refresh_vehicle').outputs;
  assert.deepEqual(Object.keys(outputs).sort(), declared.map((o) => o.key).sort());
});

test('refresh_vehicle fails for an unknown device', async () => {
  const { gladys, fleet } = await setup({});
  await assert.rejects(
    SCENE_ACTIONS.refresh_vehicle(gladys, {
      fields: { device: 'ext:x:vehicle:nope' },
      config,
      fleet,
    }),
    /Unknown vehicle/,
  );
});

test('every scene trigger declares a device filter and the shared variables', () => {
  assert.equal(manifest.scene_triggers.length, 3);
  for (const trigger of manifest.scene_triggers) {
    assert.ok(
      trigger.fields.some((f) => f.key === 'device'),
      trigger.key,
    );
    assert.deepEqual(
      trigger.variables.map((v) => v.key),
      ['vehicle', 'battery_level', 'range'],
    );
  }
});
