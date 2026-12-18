import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SmartApiError,
  SmartAuthError,
  SmartCloud,
  baseUrlOf,
  buildHeaders,
  createSignature,
  joinParams,
  parseStatus,
} from '../src/smartApi.js';

const STATUS = {
  vehicleStatus: {
    updateTime: '1700000000000',
    additionalVehicleStatus: {
      electricVehicleStatus: {
        chargeLevel: '64',
        distanceToEmptyOnBatteryOnly: '211',
        chargerState: '2',
        statusOfChargerConnection: '3',
        chargeUAct: '230',
        chargeIAct: '16',
        timeToFullyCharged: '95',
      },
    },
  },
};

test('joinParams builds the query string the signature covers', () => {
  assert.equal(joinParams({ a: 1, b: 'x' }), 'a=1&b=x');
});

test('the signature is deterministic and depends on every part of the request', () => {
  const base = { nonce: 'n', params: { a: 1 }, timestamp: '1', method: 'GET', url: '/x' };
  assert.equal(createSignature(base), createSignature(base));
  assert.notEqual(createSignature(base), createSignature({ ...base, url: '/y' }));
  assert.notEqual(createSignature(base), createSignature({ ...base, body: '{}' }));
});

test('request headers carry the signature, and the vehicle binding when known', () => {
  const headers = buildHeaders({
    deviceId: 'd',
    token: 'tok',
    method: 'GET',
    url: '/x',
    vehicle: { vin: 'VIN', matCode: 'A B' },
  });
  assert.ok(headers['x-signature']);
  assert.equal(headers.authorization, 'tok');
  assert.equal(headers['X-Vehicle-IDENTIFIER'], 'VIN');
  assert.equal(headers['X-VEHICLE-MODEL'], 'A%20B');
  assert.equal(buildHeaders({ deviceId: 'd', method: 'GET', url: '/x' }).authorization, undefined);
});

test('the #5 uses the v2 API, the #1 and #3 the v1', () => {
  assert.match(baseUrlOf({ seriesCodeVs: 'HY11' }), /apiv2/);
  assert.doesNotMatch(baseUrlOf({ seriesCodeVs: 'HX11' }), /apiv2/);
  assert.doesNotMatch(baseUrlOf({ seriesCodeVs: 'HC11' }), /apiv2/);
});

test('parseStatus reads battery, range, charging and power', () => {
  const status = parseStatus(STATUS);
  assert.equal(status.batteryLevel, 64);
  assert.equal(status.range, 211);
  assert.equal(status.charging, true);
  assert.equal(status.plugged, true);
  assert.equal(status.chargePower, 3680);
  assert.equal(status.minutesToFull, 95);
  assert.equal(status.updatedAt, new Date(1700000000000).toISOString());
});

test('parseStatus: not charging means 0 W, and unknown values stay undefined', () => {
  const idle = structuredClone(STATUS);
  const ev = idle.vehicleStatus.additionalVehicleStatus.electricVehicleStatus;
  ev.chargerState = '0';
  ev.statusOfChargerConnection = '0';
  ev.timeToFullyCharged = '2047';
  const status = parseStatus(idle);
  assert.equal(status.charging, false);
  assert.equal(status.plugged, false);
  assert.equal(status.chargePower, 0);
  assert.equal(status.minutesToFull, undefined);

  const empty = parseStatus({});
  assert.equal(empty.batteryLevel, undefined);
  assert.equal(empty.charging, undefined);
  assert.equal(empty.chargePower, undefined);
});

// A scripted fetch: answers are consumed by URL prefix, in order.
function scriptedFetch(routes) {
  const calls = [];
  const impl = async (url, options = {}) => {
    calls.push({ url: String(url), options });
    const index = routes.findIndex((route) => String(url).startsWith(route.prefix));
    assert.notEqual(index, -1, `unexpected request ${url}`);
    const [route] = routes.splice(index, 1);
    const headers = new Headers(route.headers ?? {});
    return new Response(route.body === undefined ? null : JSON.stringify(route.body), {
      status: route.status ?? 200,
      headers,
    });
  };
  impl.calls = calls;
  return impl;
}

const loginRoutes = ({ gigya = { errorCode: 0, sessionInfo: { login_token: 'LT' } } } = {}) => [
  {
    prefix: 'https://awsapi.future.smart.com/',
    status: 302,
    headers: { location: 'https://app.id.smart.com/proxy?context=CTX' },
  },
  { prefix: 'https://socialize.eu1.gigya.com/', body: { errorCode: 0, gmid: 'g', ucid: 'u' } },
  { prefix: 'https://auth.smart.com/accounts.login', body: gigya },
  {
    prefix: 'https://auth.smart.com/oidc/',
    status: 302,
    headers: { location: 'https://app.id.smart.com/cb#access_token=OAUTH' },
  },
  {
    prefix: 'https://api.ecloudeu.com/auth/account/session/secure',
    body: { code: 1000, data: { accessToken: 'API', userId: 'U1' } },
  },
];

test('login, vehicle list and status through the cloud', async () => {
  const fetch = scriptedFetch([
    ...loginRoutes(),
    {
      prefix: 'https://api.ecloudeu.com/device-platform/user/vehicle/secure',
      body: {
        code: 1000,
        data: { list: [{ vin: 'V1', modelName: '#1', seriesCodeVs: 'HX1', matCode: 'M' }] },
      },
    },
    {
      prefix: 'https://api.ecloudeu.com/device-platform/user/session/update',
      body: { code: 1000 },
    },
    {
      prefix: 'https://api.ecloudeu.com/remote-control/vehicle/status/V1',
      body: { code: 1000, data: STATUS },
    },
  ]);
  const cloud = new SmartCloud({ username: 'a@b.c', password: 'secret', fetch });
  const vehicles = await cloud.listVehicles();
  assert.deepEqual(vehicles, [{ vin: 'V1', name: '#1', series: 'HX1' }]);
  const status = await cloud.getStatus('V1');
  assert.equal(status.batteryLevel, 64);

  const statusCall = fetch.calls.at(-1);
  assert.match(statusCall.url, /latest=True&target=basic%2Cmore&userId=U1$/);
  assert.equal(statusCall.options.headers.authorization, 'API');
  assert.equal(statusCall.options.headers['X-Vehicle-IDENTIFIER'], 'V1');
});

test('a refused login is not retried, so the account is not locked', async () => {
  const fetch = scriptedFetch(loginRoutes({ gigya: { errorCode: 403042 } }));
  const cloud = new SmartCloud({ username: 'a@b.c', password: 'bad', fetch });
  await assert.rejects(cloud.listVehicles(), SmartAuthError);
  const requests = fetch.calls.length;
  await assert.rejects(cloud.listVehicles(), SmartAuthError);
  assert.equal(fetch.calls.length, requests, 'no new request after the refusal');
});

test('the error messages never carry the password', async () => {
  const fetch = scriptedFetch(loginRoutes({ gigya: { errorCode: 500000 } }));
  const cloud = new SmartCloud({ username: 'a@b.c', password: 'hunter2', fetch });
  await assert.rejects(cloud.listVehicles(), (err) => {
    assert.ok(err instanceof SmartApiError);
    assert.doesNotMatch(err.message, /hunter2/);
    return true;
  });
});

test('an expired session (1402) is renewed once', async () => {
  const fetch = scriptedFetch([
    ...loginRoutes(),
    {
      prefix: 'https://api.ecloudeu.com/device-platform/user/vehicle/secure',
      body: { code: 1402 },
    },
    {
      prefix: 'https://api.ecloudeu.com/auth/account/session/secure',
      body: { code: 1000, data: { accessToken: 'API2', userId: 'U1' } },
    },
    {
      prefix: 'https://api.ecloudeu.com/device-platform/user/vehicle/secure',
      body: { code: 1000, data: { list: [] } },
    },
  ]);
  const cloud = new SmartCloud({ username: 'a@b.c', password: 'x', fetch });
  assert.deepEqual(await cloud.listVehicles(), []);
  assert.equal(cloud.apiToken, 'API2');
});
