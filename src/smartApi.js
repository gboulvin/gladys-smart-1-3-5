// -----------------------------------------------------------------------------
// Client of the Smart (Hello Smart EU) cloud, for the #1, #3 and #5.
//
// Ported from the open-source Python library behind the Home Assistant
// integration (https://github.com/DasBasti/pySmartHashtag): a Gigya + OIDC
// login, a signed session exchange, then signed requests. This file only talks
// HTTP: it knows nothing about Gladys. `fetch` is injectable, so the tests
// never touch the network.
//
// Never log the password or a token.
// -----------------------------------------------------------------------------

import { createHash, createHmac, randomBytes } from 'node:crypto';

const API_KEY = '3_L94eyQ-wvJhWm7Afp1oBhfTGXZArUfSHHW9p9Pncg513hZELXsxCfMWHrF8f5P5a';
const SERVER_URL = 'https://awsapi.future.smart.com/login-app/api/v1/authorize?uiLocales=de-DE';
const AUTH_URL = `https://auth.smart.com/oidc/op/v1.0/${API_KEY}/authorize/continue`;
const LOGIN_URL = 'https://auth.smart.com/accounts.login';
const GIGYA_URL = 'https://socialize.eu1.gigya.com';
const API_BASE_URL = 'https://api.ecloudeu.com';
const API_BASE_URL_V2 = 'https://apiv2.ecloudeu.com';
const API_CARS_PATH = '/device-platform/user/vehicle/secure';
const API_SESSION_PATH = '/auth/account/session/secure';
const API_SELECT_CAR_PATH = '/device-platform/user/session/update';
const STATUS_PATH = '/remote-control/vehicle/status/';

// Vehicle series, from the `seriesCodeVs` prefix: the #5 talks to the v2 API.
const SERIES_SMART_5 = 'HY';

const MAX_REDIRECT_HOPS = 8;
const REQUEST_TIMEOUT_MS = 30_000;
const OK_CODES = new Set(['1000', '200', '0']);
// Gigya codes meaning "wrong credentials" / "locked out": retrying only risks
// locking the account.
const GIGYA_INVALID_CREDENTIALS = new Set([403042, 403043]);
const GIGYA_LOCKOUT = 403120;

const WEBVIEW_USER_AGENT =
  'Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) ' +
  'Chrome/120.0.0.0 Mobile Safari/537.36';

// Key of the request signature (HMAC-SHA1), published by the library above.
const SIGNATURE_SECRET = Buffer.from('NzRlNzQ2OWFmZjUwNDJiYmJlZDdiYmIxYjM2YzE1ZTk=', 'base64');
// MD5 (base64) the cloud expects for a request without a body.
const EMPTY_BODY_MD5 = '1B2M2Y8AsgTpgAmY7PhCfg==';

/** The login was refused: wrong credentials or locked account. Do not retry. */
export class SmartAuthError extends Error {
  constructor(message) {
    super(message);
    this.name = 'SmartAuthError';
  }
}

/** Any other failure of the cloud (network, unexpected answer, error code). */
export class SmartApiError extends Error {
  constructor(message, code) {
    super(message);
    this.name = 'SmartApiError';
    this.code = code;
  }
}

export const joinParams = (params) =>
  Object.entries(params)
    .map(([key, value]) => `${key}=${value}`)
    .join('&');

/** Signature of a request, as computed by the Hello Smart app. */
export function createSignature({ nonce, params, timestamp, method, url, body }) {
  const md5 = body ? createHash('md5').update(body).digest('base64') : EMPTY_BODY_MD5;
  const payload = [
    'application/json;responseformat=3',
    `x-api-signature-nonce:${nonce}`,
    'x-api-signature-version:1.0',
    '',
    joinParams(params),
    md5,
    timestamp,
    method,
    url,
  ].join('\n');
  return createHmac('sha1', SIGNATURE_SECRET).update(payload).digest('base64');
}

export function buildHeaders({ deviceId, token, params = {}, method, url, body, vehicle }) {
  const nonce = randomBytes(8).toString('hex');
  const timestamp = String(Date.now());
  const headers = {
    'x-app-id': 'SmartAPPEU',
    accept: 'application/json;responseformat=3',
    'x-agent-type': 'iOS',
    'x-device-type': 'mobile',
    'x-operator-code': 'SMART',
    'x-device-identifier': deviceId,
    'x-env-type': 'production',
    'x-version': 'smartNew',
    'accept-language': 'en_US',
    'x-api-signature-version': '1.0',
    'x-api-signature-nonce': nonce,
    'x-device-manufacture': 'Apple',
    'x-device-brand': 'Apple',
    'x-device-model': 'iPhone',
    'x-agent-version': '17.1',
    'content-type': 'application/json; charset=utf-8',
    'user-agent': 'Hello smart/1.4.0 (iPhone; iOS 17.1; Scale/3.00)',
    'x-signature': createSignature({ nonce, params, timestamp, method, url, body }),
    'x-timestamp': timestamp,
  };
  if (token) {
    headers.authorization = token;
  }
  // Per-request vehicle binding: the account-wide "active vehicle" can be
  // stolen by another client.
  if (vehicle?.vin && vehicle.matCode) {
    const code = encodeURIComponent(vehicle.matCode);
    headers['X-Vehicle-IDENTIFIER'] = vehicle.vin;
    headers['X-VEHICLE-SERIES'] = code;
    headers['X-VEHICLE-MODEL'] = code;
  }
  return headers;
}

/** API host serving a vehicle: the #5 is on v2. */
export const baseUrlOf = (vehicle) =>
  String(vehicle.seriesCodeVs ?? '').startsWith(SERIES_SMART_5) ? API_BASE_URL_V2 : API_BASE_URL;

const toNumber = (value) => {
  if (value === null || value === undefined || value === '') {
    return undefined;
  }
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
};

// `chargerState` values meaning a plug is connected (index of the library's
// ChargingState list: CHARGING, COMPLETE, PLUGGED_IN) ...
const CHARGER_STATE_CHARGING = 2;
const CHARGER_STATE_PLUGGED = new Set([2, 4, 9]);
// ... and `statusOfChargerConnection`: 1 DC connected, 2 plugged, 3 charging.
const CONNECTION_PLUGGED = new Set([1, 2, 3]);
const CONNECTION_CHARGING = 3;
// Raw "time to full" value meaning unknown.
const TIME_TO_FULL_UNKNOWN = 2047;

/**
 * Reduce a raw vehicle status (`data` of /remote-control/vehicle/status) to
 * the values the integration publishes. A missing value stays `undefined`.
 */
export function parseStatus(data) {
  const ev = data?.vehicleStatus?.additionalVehicleStatus?.electricVehicleStatus ?? {};
  const chargerState = toNumber(ev.chargerState);
  const connection = toNumber(ev.statusOfChargerConnection);
  const voltage = toNumber(ev.chargeUAct);
  const current = toNumber(ev.chargeIAct);

  const charging =
    chargerState === undefined && connection === undefined
      ? undefined
      : chargerState === CHARGER_STATE_CHARGING || connection === CONNECTION_CHARGING;
  const plugged =
    chargerState === undefined && connection === undefined
      ? undefined
      : CHARGER_STATE_PLUGGED.has(chargerState) || CONNECTION_PLUGGED.has(connection);

  let power;
  if (charging === false) {
    power = 0;
  } else if (voltage !== undefined && current !== undefined) {
    // Three-phase chargers report the phase-to-phase voltage.
    power = Math.round(voltage < 260 ? voltage * current : voltage * current * Math.sqrt(3));
  }

  const minutes = toNumber(ev.timeToFullyCharged);
  const updateTime = toNumber(data?.vehicleStatus?.updateTime);
  return {
    batteryLevel: toNumber(ev.chargeLevel),
    range: toNumber(ev.distanceToEmptyOnBatteryOnly),
    charging,
    plugged,
    chargePower: power,
    minutesToFull: minutes === undefined || minutes === TIME_TO_FULL_UNKNOWN ? undefined : minutes,
    updatedAt: updateTime === undefined ? undefined : new Date(updateTime).toISOString(),
  };
}

export class SmartCloud {
  /**
   * @param {{ username: string, password: string, fetch?: typeof fetch }} options
   */
  constructor({ username, password, fetch: fetchImpl = globalThis.fetch }) {
    this.username = username;
    this.password = password;
    this.fetch = fetchImpl;
    this.deviceId = randomBytes(8).toString('hex');
    this.oauthToken = undefined;
    this.apiToken = undefined;
    this.userId = undefined;
    this.vehicles = new Map();
    // After a credential refusal, wait for new credentials instead of
    // retrying (the account would get locked).
    this.blockedError = undefined;
  }

  async #request(url, { method = 'GET', headers = {}, body, redirect = 'follow' } = {}) {
    const response = await this.fetch(url, {
      method,
      headers,
      body,
      redirect,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    return response;
  }

  async #json(response, what) {
    try {
      return await response.json();
    } catch {
      throw new SmartApiError(`${what}: answer is not JSON (HTTP ${response.status})`);
    }
  }

  // Follow the redirect chain by hand: the values we look for (context,
  // access_token) travel in the Location headers.
  async #walk(startUrl, headers, pick) {
    let url = startUrl;
    for (let hop = 0; hop < MAX_REDIRECT_HOPS; hop += 1) {
      const response = await this.#request(url, { headers, redirect: 'manual' });
      const location = response.headers.get('location');
      if (![301, 302, 303, 307, 308].includes(response.status) || !location) {
        return { status: response.status };
      }
      const next = new URL(location, url);
      if (next.searchParams.get('mode') === 'error') {
        throw new SmartApiError(
          `authorization refused (code=${next.searchParams.get('errorCode') ?? '?'})`,
        );
      }
      const found = pick(next);
      if (found) {
        return { found };
      }
      url = next.toString();
    }
    return {};
  }

  /** Full login: Gigya + OIDC, then the API session. */
  async login() {
    if (this.blockedError) {
      throw this.blockedError;
    }
    // 1. The OIDC context travels in the redirect chain of the app URL.
    const { found: context } = await this.#walk(
      SERVER_URL,
      {
        'x-app-id': 'SmartAPPEU',
        'x-requested-with': 'com.smart.hellosmart',
        'user-agent': WEBVIEW_USER_AGENT,
      },
      (next) => next.searchParams.get('context'),
    );
    if (!context) {
      throw new SmartApiError('login: could not get the context from the login page');
    }

    // 2. Bootstrap a Gigya session (gmid + ucid), mandatory before the login.
    const ids = await this.#json(
      await this.#request(
        `${GIGYA_URL}/socialize.getIDs?APIKey=${API_KEY}&format=json&includeTicket=true`,
      ),
      'login',
    );
    if (ids.errorCode !== 0 || !ids.gmid) {
      throw new SmartApiError('login: Gigya session bootstrap failed');
    }
    const cookie = `gmid=${ids.gmid}; ucid=${ids.ucid}; hasGmid=ver4; gig_bootstrap_${API_KEY}=auth_ver4`;

    // 3. Gigya login with the credentials.
    const form = new URLSearchParams({
      loginID: this.username,
      password: this.password,
      sessionExpiration: '2592000',
      targetEnv: 'jssdk',
      include: 'profile,data,emails,subscriptions,preferences,',
      includeUserInfo: 'true',
      loginMode: 'standard',
      lang: 'de',
      APIKey: API_KEY,
      source: 'showScreenSet',
      sdk: 'js_latest',
      pageURL: 'https://app.id.smart.com/login?gig_ui_locales=de-DE',
      sdkBuild: '15482',
      format: 'json',
    });
    const login = await this.#json(
      await this.#request(LOGIN_URL, {
        method: 'POST',
        body: form.toString(),
        headers: {
          accept: '*/*',
          'content-type': 'application/x-www-form-urlencoded',
          'x-requested-with': 'com.smart.hellosmart',
          cookie,
          origin: 'https://app.id.smart.com',
          'user-agent': WEBVIEW_USER_AGENT,
        },
      }),
      'login',
    );
    if ((login.errorCode ?? 0) !== 0) {
      const message = `Gigya login error (code=${login.errorCode})`;
      if (GIGYA_INVALID_CREDENTIALS.has(login.errorCode) || login.errorCode === GIGYA_LOCKOUT) {
        this.blockedError = new SmartAuthError(message);
        throw this.blockedError;
      }
      throw new SmartApiError(message, login.errorCode);
    }
    const loginToken = login.sessionInfo?.login_token;
    if (!loginToken) {
      throw new SmartApiError('login: no login token in the answer');
    }

    // 4. authorize/continue hands the OAuth access token back in a redirect.
    const authorizeUrl = `${AUTH_URL}?${new URLSearchParams({ context, login_token: loginToken })}`;
    const { found: accessToken } = await this.#walk(
      authorizeUrl,
      {
        accept: '*/*',
        cookie: `${cookie}; glt_${API_KEY}=${loginToken}`,
        'x-requested-with': 'com.smart.hellosmart',
        'user-agent': WEBVIEW_USER_AGENT,
      },
      (next) =>
        next.searchParams.get('access_token') ??
        new URLSearchParams(next.hash.replace(/^#/, '')).get('access_token'),
    );
    if (!accessToken) {
      throw new SmartApiError('login: could not get the access token');
    }
    this.oauthToken = accessToken;
    await this.#exchangeSession();
  }

  // Exchange the OAuth token for an API session token.
  async #exchangeSession() {
    const body = JSON.stringify({ accessToken: this.oauthToken });
    const response = await this.#request(`${API_BASE_URL}${API_SESSION_PATH}?identity_type=smart`, {
      method: 'POST',
      body,
      headers: buildHeaders({
        deviceId: this.deviceId,
        params: { identity_type: 'smart' },
        method: 'POST',
        url: API_SESSION_PATH,
        body,
      }),
    });
    const result = await this.#json(response, 'session');
    if (!result?.data?.accessToken) {
      throw new SmartApiError(
        `session: refused (HTTP ${response.status}, code=${result?.code})`,
        String(result?.code),
      );
    }
    this.apiToken = result.data.accessToken;
    this.userId = result.data.userId;
  }

  // Signed call of the vehicle API. A session expired (1402) is renewed once.
  async #call({ base, path, method = 'GET', params = {}, body, vehicle }, retried = false) {
    if (!this.apiToken) {
      await this.#refreshSession();
    }
    const query = Object.keys(params).length > 0 ? `?${joinParams(params)}` : '';
    const response = await this.#request(`${base}${path}${query}`, {
      method,
      body,
      headers: buildHeaders({
        deviceId: this.deviceId,
        token: this.apiToken,
        params,
        method,
        url: path,
        body,
        vehicle,
      }),
    });
    const result = await this.#json(response, path);
    const code = result?.code === undefined ? undefined : String(result.code);
    if (code === undefined || OK_CODES.has(code)) {
      return result;
    }
    if ((code === '1402' || code === '1501') && !retried) {
      this.apiToken = undefined;
      return this.#call({ base, path, method, params, body, vehicle }, true);
    }
    if ((code === '8006' || code === '4038') && vehicle && !retried) {
      await this.#selectVehicle(vehicle);
      return this.#call({ base, path, method, params, body, vehicle }, true);
    }
    throw new SmartApiError(`${path}: cloud error ${code}`, code);
  }

  // Cheapest first: the stored OAuth token, else a full login.
  async #refreshSession() {
    if (this.oauthToken) {
      try {
        await this.#exchangeSession();
        return;
      } catch (err) {
        if (!(err instanceof SmartApiError)) {
          throw err;
        }
      }
    }
    await this.login();
  }

  async #selectVehicle(vehicle) {
    if (!this.apiToken) {
      await this.#refreshSession();
    }
    const body = JSON.stringify({ vin: vehicle.vin, sessionToken: this.apiToken, language: '' });
    await this.#call({
      base: baseUrlOf(vehicle),
      path: API_SELECT_CAR_PATH,
      method: 'POST',
      body,
    }).catch(() => {});
  }

  /** The vehicles of the account: [{ vin, name, series, matCode, ... }]. */
  async listVehicles() {
    if (!this.apiToken) {
      await this.#refreshSession();
    }
    const result = await this.#call({
      base: API_BASE_URL,
      path: API_CARS_PATH,
      params: { needSharedCar: 1, userId: this.userId },
    });
    this.vehicles.clear();
    for (const raw of result?.data?.list ?? []) {
      if (raw?.vin) {
        this.vehicles.set(raw.vin, raw);
      }
    }
    return [...this.vehicles.values()].map((raw) => ({
      vin: raw.vin,
      name: raw.modelName ?? raw.vin,
      series: raw.seriesCodeVs,
    }));
  }

  /** Current status of one vehicle (see parseStatus). */
  async getStatus(vin) {
    const vehicle = this.vehicles.get(vin);
    if (!vehicle) {
      throw new SmartApiError(`unknown vehicle ${vin}`);
    }
    await this.#selectVehicle(vehicle);
    const result = await this.#call({
      base: baseUrlOf(vehicle),
      path: `${STATUS_PATH}${vin}`,
      params: { latest: 'True', target: 'basic%2Cmore', userId: this.userId },
      vehicle,
    });
    return parseStatus(result?.data);
  }
}
