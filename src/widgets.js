// -----------------------------------------------------------------------------
// Dashboard widgets (SDK v0.14+, Gladys 5.1+).
//
// `vehicle_status`: the essentials of one vehicle (chosen in the widget
// settings): live battery and range tiles, the charging state, and a button
// that reads the car now. Contents are declarative (no HTML), localized by the
// core from multi-language objects.
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { FEATURE, featureExternalId } from './devices/index.js';

const logger = createLogger({ name: 'widgets' });

export const VEHICLE_STATUS_WIDGET = 'vehicle_status';
const ACTION_REFRESH = 'refresh';

const text = (en, fr, de, es) => ({ en, fr, de, es });

function chargingStatus(status) {
  if (!status || status.charging === undefined) {
    return {
      value: text('Unknown', 'Inconnu', 'Unbekannt', 'Desconocido'),
      color: WIDGET_COLORS.NEUTRAL,
    };
  }
  if (status.charging) {
    return {
      value: text('Charging', 'En charge', 'Lädt', 'Cargando'),
      color: WIDGET_COLORS.SUCCESS,
    };
  }
  if (status.plugged) {
    return {
      value: text('Plugged in', 'Branché', 'Angesteckt', 'Enchufado'),
      color: WIDGET_COLORS.INFO,
    };
  }
  return {
    value: text('Not plugged in', 'Non branché', 'Nicht angesteckt', 'No enchufado'),
    color: WIDGET_COLORS.NEUTRAL,
  };
}

export const WIDGETS = {
  [VEHICLE_STATUS_WIDGET]: {
    async get(gladys, { settings, fleet }) {
      logger.debug(`onWidgetGet <- ${VEHICLE_STATUS_WIDGET}`);
      const vehicle = fleet.vehicleByExternalId(settings.device);
      if (!vehicle) {
        return {
          ttl_seconds: 60,
          components: [
            {
              type: 'text',
              text: text(
                'Choose a vehicle in the widget settings.',
                'Choisissez un véhicule dans les réglages du widget.',
                'Wähle ein Fahrzeug in den Widget-Einstellungen.',
                'Elige un vehículo en los ajustes del widget.',
              ),
            },
          ],
        };
      }
      return {
        ttl_seconds: 300,
        components: [
          // LIVE tiles: they follow the published states, no TTL involved.
          {
            type: 'value',
            label: text('Battery', 'Batterie', 'Batterie', 'Batería'),
            icon: 'battery-charging',
            device_feature: featureExternalId(gladys, vehicle.vin, FEATURE.BATTERY_LEVEL),
          },
          {
            type: 'value',
            label: text('Range', 'Autonomie', 'Reichweite', 'Autonomía'),
            icon: 'navigation',
            device_feature: featureExternalId(gladys, vehicle.vin, FEATURE.RANGE),
          },
          {
            type: 'status',
            items: [
              {
                label: text('Charging', 'Charge', 'Laden', 'Carga'),
                icon: 'zap',
                ...chargingStatus(fleet.snapshotOf(vehicle.vin)),
              },
            ],
          },
          {
            type: 'button',
            label: text('Refresh now', 'Actualiser', 'Jetzt aktualisieren', 'Actualizar ahora'),
            icon: 'refresh-cw',
            style: 'secondary',
            action: { key: ACTION_REFRESH },
          },
        ],
      };
    },

    async action(gladys, { actionKey, settings, config, fleet }) {
      logger.info(`onWidgetAction <- ${VEHICLE_STATUS_WIDGET}.${actionKey}`);
      if (actionKey !== ACTION_REFRESH) {
        throw new Error(`Unknown widget action: ${actionKey}`);
      }
      const vehicle = fleet.vehicleByExternalId(settings.device);
      if (!vehicle) {
        throw new Error('Unknown vehicle: choose one in the widget settings.');
      }
      await fleet.refresh(vehicle, config);
      return text(
        'Vehicle refreshed.',
        'Véhicule actualisé.',
        'Fahrzeug aktualisiert.',
        'Vehículo actualizado.',
      );
    },
  },
};

/**
 * Freshness nudge: ask the core to re-pull every widget now instead of waiting
 * for the content TTL. Fire-and-forget, rate-limited core-side.
 */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
