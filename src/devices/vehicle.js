// -----------------------------------------------------------------------------
// Device type: VEHICLE (a Smart #1, #3 or #5).
//
// One Gladys device per vehicle of the Smart account, read-only sensors
// refreshed by polling. The platform id is the VIN: unique, and stable for the
// life of the car (never the model name or the nickname).
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';

export const DEVICE_TYPE = 'vehicle';

// Feature keys: stored by Gladys (history, scenes, dashboards), never renamed.
export const FEATURE = {
  BATTERY_LEVEL: 'battery_level',
  RANGE: 'range',
  CHARGING: 'charging',
  PLUGGED: 'plugged',
  CHARGE_POWER: 'charge_power',
};

export const vehicleExternalId = (gladys, vin) => gladys.externalIds(DEVICE_TYPE, vin).device;

export const featureExternalId = (gladys, vin, key) =>
  gladys.externalIds(DEVICE_TYPE, vin).feature(key);

/**
 * Discovery payload of one vehicle ({ vin, name }).
 */
export function buildVehicleDevice(gladys, vehicle) {
  const ids = gladys.externalIds(DEVICE_TYPE, vehicle.vin);
  const sensor = { read_only: true, has_feedback: false, keep_history: true };
  return {
    name: `Smart ${vehicle.name}`,
    external_id: ids.device,
    // Polled by Gladys once a minute; the user's own interval is applied by
    // the fleet, which skips the polls in between.
    should_poll: true,
    poll_frequency: DEVICE_POLL_FREQUENCIES.EVERY_MINUTES,
    features: [
      {
        ...sensor,
        name: 'Battery level',
        external_id: ids.feature(FEATURE.BATTERY_LEVEL),
        category: DEVICE_FEATURE_CATEGORIES.ELECTRICAL_VEHICLE_BATTERY,
        type: DEVICE_FEATURE_TYPES.ELECTRICAL_VEHICLE_BATTERY.BATTERY_LEVEL,
        unit: DEVICE_FEATURE_UNITS.PERCENT,
        min: 0,
        max: 100,
      },
      {
        ...sensor,
        name: 'Range',
        external_id: ids.feature(FEATURE.RANGE),
        category: DEVICE_FEATURE_CATEGORIES.ELECTRICAL_VEHICLE_BATTERY,
        type: DEVICE_FEATURE_TYPES.ELECTRICAL_VEHICLE_BATTERY.BATTERY_RANGE_ESTIMATE,
        unit: DEVICE_FEATURE_UNITS.KM,
        min: 0,
        max: 1000,
      },
      {
        ...sensor,
        name: 'Charging',
        external_id: ids.feature(FEATURE.CHARGING),
        category: DEVICE_FEATURE_CATEGORIES.ELECTRICAL_VEHICLE_CHARGE,
        type: DEVICE_FEATURE_TYPES.ELECTRICAL_VEHICLE_CHARGE.CHARGE_ON,
        min: 0,
        max: 1,
      },
      {
        ...sensor,
        name: 'Plugged in',
        external_id: ids.feature(FEATURE.PLUGGED),
        category: DEVICE_FEATURE_CATEGORIES.ELECTRICAL_VEHICLE_CHARGE,
        type: DEVICE_FEATURE_TYPES.ELECTRICAL_VEHICLE_CHARGE.PLUGGED,
        min: 0,
        max: 1,
      },
      {
        ...sensor,
        name: 'Charging power',
        external_id: ids.feature(FEATURE.CHARGE_POWER),
        category: DEVICE_FEATURE_CATEGORIES.ELECTRICAL_VEHICLE_CHARGE,
        type: DEVICE_FEATURE_TYPES.ELECTRICAL_VEHICLE_CHARGE.CHARGE_POWER,
        unit: DEVICE_FEATURE_UNITS.WATT,
        min: 0,
        max: 300000,
      },
    ],
  };
}

/**
 * The `publishStates` batch of a status snapshot. A value the car did not
 * report is left out: publishing a guess would pollute the history.
 */
export function buildStates(gladys, vin, status) {
  const values = {
    [FEATURE.BATTERY_LEVEL]: status.batteryLevel,
    [FEATURE.RANGE]: status.range,
    [FEATURE.CHARGING]: status.charging === undefined ? undefined : Number(status.charging),
    [FEATURE.PLUGGED]: status.plugged === undefined ? undefined : Number(status.plugged),
    [FEATURE.CHARGE_POWER]: status.chargePower,
  };
  return Object.entries(values)
    .filter(([, state]) => state !== undefined)
    .map(([key, state]) => ({
      device_feature_external_id: featureExternalId(gladys, vin, key),
      state,
    }));
}
