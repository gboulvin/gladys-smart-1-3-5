import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { Fleet } from '../src/fleet.js';
import { VEHICLE_STATUS_WIDGET, WIDGETS, refreshWidgets } from '../src/widgets.js';
import { buildDiscoveredDevices, vehicleExternalId } from '../src/devices/index.js';
import { normalizeConfig } from '../src/config.js';

const config = normalizeConfig({ username: 'a@b.c', password: 'x' });
const VEHICLE = { vin: 'V1', name: '#5' };
const widget = WIDGETS[VEHICLE_STATUS_WIDGET];

async function setup(status = { batteryLevel: 60, range: 200, charging: false, plugged: true }) {
  const gladys = createFakeGladys();
  const cloud = { listVehicles: async () => [VEHICLE], getStatus: async () => status };
  const fleet = new Fleet(gladys, { createCloud: () => cloud });
  fleet.configure(config);
  await fleet.discover();
  await fleet.refresh(VEHICLE, config);
  return { gladys, fleet, settings: { device: vehicleExternalId(gladys, 'V1') } };
}

const get = ({ gladys, fleet, settings }) =>
  widget.get(gladys, { settings, language: 'en', units: 'metric', config, fleet });

test('the content is rendered exactly as sent', async () => {
  assert.deepEqual(validateWidgetContent(await get(await setup())), []);
});

test('the live tiles reference features the integration publishes', async () => {
  const ctx = await setup();
  const content = await get(ctx);
  const ids = new Set(
    buildDiscoveredDevices(ctx.gladys, [VEHICLE]).flatMap((d) =>
      d.features.map((f) => f.external_id),
    ),
  );
  const tiles = content.components.filter((c) => c.device_feature);
  assert.equal(tiles.length, 2);
  for (const tile of tiles) {
    assert.ok(ids.has(tile.device_feature), tile.device_feature);
  }
});

test('the charging row follows the last status', async () => {
  const content = await get(await setup({ charging: true }));
  const status = content.components.find((c) => c.type === 'status');
  assert.equal(status.items[0].color, 'success');
});

test('without a chosen vehicle the widget asks for one, still valid', async () => {
  const ctx = await setup();
  const content = await get({ ...ctx, settings: {} });
  assert.deepEqual(validateWidgetContent(content), []);
  assert.equal(content.components[0].type, 'text');
});

test('the refresh button reads the vehicle', async () => {
  const ctx = await setup();
  const before = ctx.gladys.fake.states.length;
  const toast = await widget.action(ctx.gladys, { actionKey: 'refresh', config, ...ctx });
  assert.ok(toast.en);
  assert.ok(ctx.gladys.fake.states.length > before);
  await assert.rejects(widget.action(ctx.gladys, { actionKey: 'nope', config, ...ctx }), /Unknown/);
});

test('refreshWidgets nudges every widget', () => {
  const gladys = createFakeGladys();
  refreshWidgets(gladys);
});
