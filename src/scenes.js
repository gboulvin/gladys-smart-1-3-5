// -----------------------------------------------------------------------------
// Scene actions (SDK v0.14+, Gladys 5.1+), declared in the manifest
// `scene_actions` and registered by index.js with `gladys.onSceneAction`.
//
// Scene TRIGGERS are the other direction ("this happened"): they are fired by
// the fleet when a vehicle changes (src/fleet.js).
//
// Rules: `fields` arrive resolved; resolve an object of the declared scalar
// `outputs`; a throw fails THIS action only; never fire a scene event as a
// consequence of a received action (a bound scene would loop).
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'scenes' });

export const SCENE_ACTIONS = {
  // Read the vehicle now instead of waiting for the next poll.
  async refresh_vehicle(gladys, { fields, config, fleet }) {
    logger.info(`Scene action refresh_vehicle <- ${fields.device}`);
    const vehicle = fleet.vehicleByExternalId(fields.device);
    if (!vehicle) {
      throw new Error('Unknown vehicle: discover the devices again.');
    }
    const status = await fleet.refresh(vehicle, config);
    return {
      battery_level: status.batteryLevel ?? 0,
      range: status.range ?? 0,
      charging: status.charging === true,
    };
  },
};
