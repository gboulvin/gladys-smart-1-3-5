// -----------------------------------------------------------------------------
// The fleet: the vehicles of the Smart account, their last known status, and
// what happens when it changes (states published, scene triggers fired).
// One instance lives in index.js; the cloud client is injectable for the tests.
// -----------------------------------------------------------------------------

import { createLogger, DEVICE_POLL_FREQUENCIES } from '@gladysassistant/integration-sdk';
import { hasCredentials } from './config.js';
import { SmartCloud } from './smartApi.js';
import { buildStates, vehicleExternalId } from './devices/index.js';

const logger = createLogger({ name: 'fleet' });

// Scene trigger keys, as declared in the manifest `scene_triggers`. Scenes
// store them: never renamed.
export const CHARGING_STARTED_TRIGGER = 'charging_started';
export const CHARGING_FINISHED_TRIGGER = 'charging_finished';
export const BATTERY_LOW_TRIGGER = 'battery_low';
export const SCENE_TRIGGER_KEYS = [
  CHARGING_STARTED_TRIGGER,
  CHARGING_FINISHED_TRIGGER,
  BATTERY_LOW_TRIGGER,
];

// Gladys' poll ticks drift by a few milliseconds: a read due within the next
// half-minute runs now, so a 600 s interval does not slip to 660 s.
const POLL_TOLERANCE_MS = DEVICE_POLL_FREQUENCIES.EVERY_MINUTES / 2;

export class Fleet {
  /**
   * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
   * @param {{ createCloud?: (config: object) => object, now?: () => number }} [options]
   */
  constructor(gladys, { createCloud, now = Date.now } = {}) {
    this.gladys = gladys;
    this.createCloud =
      createCloud ??
      ((config) => new SmartCloud({ username: config.username, password: config.password }));
    this.now = now;
    this.cloud = undefined;
    this.credentialsKey = undefined;
    this.vehicles = [];
    this.snapshots = new Map();
    this.lastReads = new Map();
  }

  /** Apply a (new) configuration: a new account means a new session. */
  configure(config) {
    const key = hasCredentials(config) ? `${config.username}\n${config.password}` : undefined;
    if (key !== this.credentialsKey) {
      this.credentialsKey = key;
      this.cloud = key ? this.createCloud(config) : undefined;
      this.vehicles = [];
      this.snapshots.clear();
      this.lastReads.clear();
    }
  }

  isConfigured() {
    return this.cloud !== undefined;
  }

  /** Ask the cloud for the vehicles of the account. */
  async discover() {
    if (!this.cloud) {
      return [];
    }
    this.vehicles = await this.cloud.listVehicles();
    logger.info(`Found ${this.vehicles.length} vehicle(s)`);
    return this.vehicles;
  }

  vehicleByDevice(device) {
    return this.vehicles.find((v) => vehicleExternalId(this.gladys, v.vin) === device.external_id);
  }

  vehicleByExternalId(externalId) {
    return this.vehicleByDevice({ external_id: externalId });
  }

  snapshotOf(vin) {
    return this.snapshots.get(vin);
  }

  /**
   * Read a vehicle now: publish its states and fire the scene triggers for
   * what changed since the previous read.
   */
  async refresh(vehicle, config) {
    const status = await this.cloud.getStatus(vehicle.vin);
    const previous = this.snapshots.get(vehicle.vin);
    this.snapshots.set(vehicle.vin, status);
    this.lastReads.set(vehicle.vin, this.now());

    const states = buildStates(this.gladys, vehicle.vin, status);
    if (states.length > 0) {
      await this.gladys.publishStates(states);
    }
    await this.#fireTriggers(vehicle, previous, status, config);
    return status;
  }

  /**
   * `onPoll` dispatcher, at the interval the user chose (`poll_frequency`).
   * Resolves `true` when the vehicle was read, `false` when skipped.
   */
  async poll(device, config) {
    const vehicle = this.vehicleByDevice(device);
    if (!vehicle || !this.cloud) {
      return false;
    }
    const lastRead = this.lastReads.get(vehicle.vin);
    if (
      lastRead !== undefined &&
      this.now() - lastRead < config.poll_frequency * 1000 - POLL_TOLERANCE_MS
    ) {
      return false;
    }
    await this.refresh(vehicle, config);
    return true;
  }

  // One event per TRANSITION, never one per read: the first read of a vehicle
  // only sets the baseline (a restart must not look like a new charge).
  async #fireTriggers(vehicle, previous, status, config) {
    if (!previous) {
      return;
    }
    const data = {
      device: vehicleExternalId(this.gladys, vehicle.vin),
      vehicle: vehicle.name,
      ...(status.batteryLevel !== undefined && { battery_level: status.batteryLevel }),
      ...(status.range !== undefined && { range: status.range }),
    };
    const events = [];
    if (previous.charging === false && status.charging === true) {
      events.push(CHARGING_STARTED_TRIGGER);
    }
    if (previous.charging === true && status.charging === false) {
      events.push(CHARGING_FINISHED_TRIGGER);
    }
    const threshold = config.low_battery_threshold;
    if (
      previous.batteryLevel !== undefined &&
      status.batteryLevel !== undefined &&
      previous.batteryLevel >= threshold &&
      status.batteryLevel < threshold
    ) {
      events.push(BATTERY_LOW_TRIGGER);
    }
    for (const key of events) {
      try {
        await this.gladys.publishSceneEvent(key, data);
      } catch (err) {
        logger.error(`Scene event ${key} refused`, err);
      }
    }
  }
}
