// -----------------------------------------------------------------------------
// Entry point of the Gladys external integration "Smart #1 / #3 / #5".
//
// SDK wiring only: the cloud logic lives in src/smartApi.js, the vehicles in
// src/fleet.js. Handlers are registered BEFORE connect().
//
// Environment variables provided by the Gladys supervisor (read by the SDK):
// GLADYS_HOST_API_URL, GLADYS_INTEGRATION_TOKEN, GLADYS_INTEGRATION_SELECTOR.
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { hasCredentials, normalizeConfig } from './src/config.js';
import { buildDiscoveredDevices } from './src/devices/index.js';
import { Fleet } from './src/fleet.js';
import { SCENE_ACTIONS } from './src/scenes.js';
import { WIDGETS, refreshWidgets } from './src/widgets.js';

const gladys = new GladysIntegration();
const fleet = new Fleet(gladys);

// Current configuration (hot-reloaded via onConfigUpdated).
let config = normalizeConfig();

const MESSAGES = {
  noCredentials: {
    en: 'Enter your Smart account e-mail and password.',
    fr: 'Saisissez l’e-mail et le mot de passe de votre compte Smart.',
    de: 'Gib E-Mail und Passwort deines Smart-Kontos ein.',
    es: 'Introduce el correo y la contraseña de tu cuenta Smart.',
  },
  cloudFailed: {
    en: 'The Smart cloud refused the connection, check the credentials and the logs.',
    fr: 'Le cloud Smart a refusé la connexion, vérifiez les identifiants et les logs.',
    de: 'Die Smart-Cloud hat die Verbindung abgelehnt, prüfe Zugangsdaten und Logs.',
    es: 'La nube de Smart rechazó la conexión, revisa las credenciales y los logs.',
  },
};

// Log in, list the vehicles and publish them. Reports the connection status
// shown in the Configuration screen.
async function syncVehicles() {
  if (!fleet.isConfigured()) {
    await gladys.setConnectionStatus(false, MESSAGES.noCredentials);
    return [];
  }
  try {
    const vehicles = await fleet.discover();
    await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys, vehicles));
    await gladys.setConnectionStatus(true);
    return vehicles;
  } catch (err) {
    // The message never carries the password or a token.
    logger.error(`Smart cloud: ${err.message}`);
    await gladys.setConnectionStatus(false, MESSAGES.cloudFailed).catch(() => {});
    throw err;
  }
}

// --- Discovery: Gladys asks for the list of devices --------------------------
gladys.onScanRequest(async () => {
  logger.info('onScanRequest -> publishing the vehicles');
  await syncVehicles();
});

// --- Polling: Gladys asks to refresh a device --------------------------------
gladys.onPoll(async (device) => {
  if (fleet.vehicles.length === 0 && fleet.isConfigured()) {
    await fleet.discover();
  }
  if (!(await fleet.poll(device, config))) {
    logger.debug(`onPoll skipped (not due) for ${device.external_id}`);
  }
});

// --- Manifest actions: buttons in the Configuration screen -------------------
gladys.onAction('test_connection', async () => {
  if (!fleet.isConfigured()) {
    return MESSAGES.noCredentials;
  }
  const vehicles = await fleet.discover();
  return {
    en: `Connected: ${vehicles.length} vehicle(s) found.`,
    fr: `Connecté : ${vehicles.length} véhicule(s) trouvé(s).`,
    de: `Verbunden: ${vehicles.length} Fahrzeug(e) gefunden.`,
    es: `Conectado: ${vehicles.length} vehículo(s) encontrado(s).`,
  };
});

// --- Scene actions -----------------------------------------------------------
for (const [actionKey, handler] of Object.entries(SCENE_ACTIONS)) {
  gladys.onSceneAction(actionKey, (fields) => handler(gladys, { fields, config, fleet }));
}

// --- Dashboard widgets -------------------------------------------------------
for (const [widgetKey, widget] of Object.entries(WIDGETS)) {
  gladys.onWidgetGet(widgetKey, (request) => widget.get(gladys, { ...request, config, fleet }));
  gladys.onWidgetAction(widgetKey, (actionKey, params, { settings }) =>
    widget.action(gladys, { actionKey, params, settings, config, fleet }),
  );
}

// --- Configuration updated by the user ---------------------------------------
gladys.onConfigUpdated(async (newConfig) => {
  logger.info('onConfigUpdated -> new configuration received');
  config = normalizeConfig(newConfig);
  fleet.configure(config);
  await syncVehicles().catch(() => {});
  refreshWidgets(gladys);
});

// --- Connection lifecycle ----------------------------------------------------
gladys.on('connected', async () => {
  try {
    config = normalizeConfig(await gladys.getConfig());
    fleet.configure(config);
    if (hasCredentials(config)) {
      await syncVehicles();
    } else {
      await gladys.setConnectionStatus(false, MESSAGES.noCredentials);
    }
    refreshWidgets(gladys);
  } catch (err) {
    logger.error('Post-connection initialization failed', err);
  }
});

gladys.handleShutdown((signal) => {
  logger.info(`Received ${signal} -> graceful shutdown`);
});

logger.info('Starting the Smart #1 / #3 / #5 integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
