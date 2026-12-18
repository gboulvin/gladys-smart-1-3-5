// -----------------------------------------------------------------------------
// Devices of the integration: the vehicles of the Smart account.
//
// The device list is dynamic (one device per vehicle found in the account), so
// the blueprint is a function of the vehicle, see ./vehicle.js. The cloud
// session, the last status and the scene triggers live in ../fleet.js.
// -----------------------------------------------------------------------------

import { buildVehicleDevice } from './vehicle.js';

/** Discovery payload for Gladys: one device per vehicle. */
export function buildDiscoveredDevices(gladys, vehicles) {
  return vehicles.map((vehicle) => buildVehicleDevice(gladys, vehicle));
}

export {
  FEATURE,
  buildVehicleDevice,
  buildStates,
  vehicleExternalId,
  featureExternalId,
} from './vehicle.js';
