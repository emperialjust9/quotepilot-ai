// Native Gumroad ping translator (Dec 7, 2026 readiness build; audit item
// N-03a). Gumroad posts form-encoded sale data and cannot send the custom
// header or bespoke JSON the internal /api/billing/webhook expects. These
// tests exercise the translator end-to-end in demo mode: a realistic
// Gumroad ping payload maps onto the internal subscription contract, a bad
// secret is rejected, and malformed payloads are refused.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp, configFromEnv } from '../src/server.mjs';

const SECRET = 'test-session-secret-0123456789abcdef';
const WEBHOOK_SECRET = 'whsec-test-123456';
const FULL_ENV = {
  QP_DATA_MODE: 'demo', QP_ALLOW_DEMO: '1', HOST: '127.0.0.1', QP_SESSION_SECRET: SECRET,
  QP_ALLOW_CUSTOMER_SENDS: '1', QP_EMAIL_PROVIDER: 'outbox', QP_EMAIL_FROM: 'quotes@example.com',
  QP_ALLOW_LIVE_BILLING: '1', QP_GUMROAD_CHECKOUT_URL: 'https://gumroad.com/l/quotepilot-test', QP_GUMROAD_WEBHOOK_SECRET: WEBHOOK_SECRET,
  QP_ALLOW_SIGNUP: '1',
};
const PLAIN_ENV = { QP_DATA_MODE: 'demo', QP_ALLOW_DEMO: '1', HOST: '127.0.0.1', QP_SESSION_SECRET: SECRET };

async function serve(t, env) {
  const app = createApp({ config: configFromEnv(env) });
  const server = http.createServer(app.handler);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => new Promise((r) => server.close(r)));
  return { app, base: `http://127.0.0.1:${server.address().port}` };
}
async function call(base, path, { method = 'GET', body, headers = {}, form = false } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { Origin: base, ...(body ? { 'Content-Type': form ? 'application/x-www-form-urlencoded' : 'application/json' } : {}), ...headers },
    ...(body ? { body: form ? body : JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  let data = {};
  try { data = JSON.parse(text); } catch { /* HTML pages */ }
  return { status: res.status, data, text };
}
async function signupBuyer(base, email) {
  const res = await call(base, '/api/signup', { method: 'POST', body: { companyName: 'Buyer Co', email, password: 'a-strong-password' } });
  assert.equal(res.status, 201, `signup for ${email}`);
  return res.data.businessKey;
}
// A realistic Gumroad sale ping for the recurring QuotePilot product.
const gumroadPing = (over = {}) => new URLSearchParams({
  seller_id: 'seller-123', product_id: 'prod-abc', product_name: 'QuotePilot Monthly',
  permalink: 'quotepilot-test', product_permalink: 'https://russellmadisongroup.gumroad.com/l/quotepilot-test',
  email: 'buyer@example.invalid', price: '4900', currency: 'USD', quantity: '1',
  order_number: '1001', sale_id: 'sale-xyz', sale_timestamp: '2026-12-07T12:00:00Z',
  purchaser_id: 'purchaser-1', subscription_id: 'sub-gum-123', is_recurring_billing_subscriber: 'true',
  ...over,
}).toString();

test('gumroad ping: a native sale ping maps onto the internal subscription contract', async (t) => {
  const { base } = await serve(t, FULL_ENV);
  const businessKey = await signupBuyer(base, 'buyer@example.invalid');
  const good = await call(base, `/api/billing/gumroad-ping?key=${WEBHOOK_SECRET}`, { method: 'POST', body: gumroadPing(), form: true });
  assert.equal(good.status, 200);
  assert.equal(good.data.ok, true);
  assert.equal(good.data.state, 'Active');
  // The subscription record landed on the buyer's own tenant at the ruled price.
  const subs = await call(base, '/api/billing/webhook', { method: 'POST', body: { businessKey, externalSubscriptionId: 'sub-gum-123', state: 'Active', email: 'buyer@example.invalid', event: 'probe' }, headers: { 'x-qp-webhook-secret': WEBHOOK_SECRET } });
  assert.equal(subs.status, 200);
  assert.equal(subs.data.recordId, good.data.recordId); // same record the ping created
  // A later cancellation ping moves the same record to Cancelled.
  const cancelled = await call(base, `/api/billing/gumroad-ping?key=${WEBHOOK_SECRET}`, { method: 'POST', body: gumroadPing({ cancelled: 'true', ended: 'true' }), form: true });
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.data.state, 'Cancelled');
  assert.equal(cancelled.data.recordId, good.data.recordId);
});

test('gumroad ping: refund and chargeback pings map to Past Due', async (t) => {
  const { base } = await serve(t, FULL_ENV);
  await signupBuyer(base, 'refundee@example.invalid');
  const ping = (over) => call(base, `/api/billing/gumroad-ping?key=${WEBHOOK_SECRET}`, { method: 'POST', body: gumroadPing({ email: 'refundee@example.invalid', subscription_id: 'sub-gum-777', ...over }), form: true });
  assert.equal((await ping({})).data.state, 'Active');
  assert.equal((await ping({ refunded: 'true' })).data.state, 'Past Due');
  assert.equal((await ping({})).data.state, 'Active');
  assert.equal((await ping({ chargebacked: 'true' })).data.state, 'Past Due');
});

test('gumroad ping: a bad secret is rejected (query key and header alike)', async (t) => {
  const { base } = await serve(t, FULL_ENV);
  await signupBuyer(base, 'buyer@example.invalid');
  const wrongKey = await call(base, '/api/billing/gumroad-ping?key=wrong-secret-value', { method: 'POST', body: gumroadPing(), form: true });
  assert.equal(wrongKey.status, 401);
  const noKey = await call(base, '/api/billing/gumroad-ping', { method: 'POST', body: gumroadPing(), form: true });
  assert.equal(noKey.status, 401);
  const headerOk = await call(base, '/api/billing/gumroad-ping', { method: 'POST', body: gumroadPing(), form: true, headers: { 'x-qp-webhook-secret': WEBHOOK_SECRET } });
  assert.equal(headerOk.status, 200);
});

test('gumroad ping: malformed payloads are refused', async (t) => {
  const { base } = await serve(t, FULL_ENV);
  await signupBuyer(base, 'buyer@example.invalid');
  const url = `/api/billing/gumroad-ping?key=${WEBHOOK_SECRET}`;
  // No subscription_id and no sale_id.
  const noId = new URLSearchParams({ email: 'buyer@example.invalid', permalink: 'quotepilot-test' }).toString();
  assert.equal((await call(base, url, { method: 'POST', body: noId, form: true })).status, 400);
  // No buyer email.
  const noEmail = new URLSearchParams({ subscription_id: 'sub-1', permalink: 'quotepilot-test' }).toString();
  assert.equal((await call(base, url, { method: 'POST', body: noEmail, form: true })).status, 400);
  // A ping for a different product must not touch this product's billing.
  assert.equal((await call(base, url, { method: 'POST', body: gumroadPing({ permalink: 'someone-elses-product' }), form: true })).status, 400);
  // Garbage body.
  assert.equal((await call(base, url, { method: 'POST', body: '%%%', form: true })).status, 400);
});

test('gumroad ping: an unknown buyer email resolves no tenant', async (t) => {
  const { base } = await serve(t, FULL_ENV);
  const res = await call(base, `/api/billing/gumroad-ping?key=${WEBHOOK_SECRET}`, { method: 'POST', body: gumroadPing({ email: 'stranger@example.invalid' }), form: true });
  assert.equal(res.status, 404);
});

test('gumroad ping: closed when live billing is off', async (t) => {
  const { base } = await serve(t, PLAIN_ENV);
  const res = await call(base, `/api/billing/gumroad-ping?key=${WEBHOOK_SECRET}`, { method: 'POST', body: gumroadPing(), form: true });
  assert.equal(res.status, 404);
});
