// Dashboard UI wiring — the send/confirm endpoints themselves are covered
// end-to-end in features.test.mjs (features 2 and 5). These tests pin the
// client side: public/app.js must actually call those endpoints from the
// Follow-ups and Bookings views, and the stale "sending disabled" copy must
// not come back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const appJs = await readFile(new URL('../public/app.js', import.meta.url), 'utf8');
const indexHtml = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
const accountJs = await readFile(new URL('../public/account.js', import.meta.url), 'utf8');
const forgotHtml = await readFile(new URL('../public/forgot-password.html', import.meta.url), 'utf8');

test('dashboard wires the follow-up send endpoint into the Follow-ups view', () => {
  assert.match(appJs, /\/api\/followups\/'\+encodeURIComponent\(id\)\+'\/send/);
  assert.match(appJs, /data-send-followup/);
  assert.match(indexHtml, /<th>Sent on<\/th><th>Action<\/th>/);
});

test('dashboard wires the booking confirm endpoint into the Bookings view', () => {
  assert.match(appJs, /\/api\/bookings\/'\+encodeURIComponent\(id\)\+'\/confirm/);
  assert.match(appJs, /data-confirm-booking/);
});

test('stale "sending disabled" copy is gone from the dashboard', () => {
  assert.ok(!appJs.includes('Sending remains disabled'));
  assert.ok(!indexHtml.includes('Customer messaging remains disabled'));
});

test('login page links to forgot-password and signup, gated by public-info', () => {
  assert.match(indexHtml, /id="authLinks" hidden/);
  assert.match(indexHtml, /href="\/forgot-password">Forgot password\?/);
  assert.match(indexHtml, /href="\/signup">Create account/);
  assert.match(indexHtml, /id="planPrice">\$49\/month/);
  assert.match(appJs, /\/api\/public-info/);
  assert.match(appJs, /info\.signupEnabled/);
  assert.match(appJs, /info\.billingEnabled&&info\.checkoutUrl/);
});

test('forgot-password page posts to the existing reset-request endpoint', () => {
  assert.match(forgotHtml, /id="forgotForm"/);
  assert.match(accountJs, /post\('\/api\/password-reset\/request',\{email:f\.get\('email'\)\}\)/);
  assert.match(accountJs, /If an account exists for that email/);
});
