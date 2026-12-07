// Durable upload storage (Dec 7, 2026 readiness build): the S3-compatible
// object store behind the same put/get interface as the local and memory
// stores, plus the configuration rules that decide durability. The store is
// exercised against a captured-request mock — no live bucket is touched.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S3UploadStore } from '../src/lib/uploads.mjs';
import { configFromEnv } from '../src/server.mjs';

const SECRET = 'test-session-secret-0123456789abcdef';

function mockS3() {
  const objects = new Map();
  const requests = [];
  const fetchImpl = async (url, init = {}) => {
    requests.push({ url, init });
    if (init.method === 'PUT') { objects.set(url, Buffer.from(init.body)); return { ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(0) }; }
    const data = objects.get(url);
    if (!data) return { ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) };
    return { ok: true, status: 200, arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) };
  };
  return { fetchImpl, requests, objects };
}

test('S3UploadStore signs requests and round-trips bytes through the mock endpoint', async () => {
  const { fetchImpl, requests } = mockS3();
  const store = new S3UploadStore({ endpoint: 'https://s3.example.com', bucket: 'qp-uploads', accessKeyId: 'AKIDTEST', secretAccessKey: 'secret-test-key', region: 'us-east-1', fetchImpl });
  const payload = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
  const ref = await store.put('upl_abc123.png', payload);
  assert.equal(ref, 'upl_abc123.png');
  const putReq = requests.find((r) => r.init.method === 'PUT');
  assert.equal(putReq.url, 'https://s3.example.com/qp-uploads/upl_abc123.png');
  assert.match(putReq.init.headers.Authorization, /^AWS4-HMAC-SHA256 Credential=AKIDTEST\/\d{8}\/us-east-1\/s3\/aws4_request, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/);
  assert.ok(putReq.init.headers['x-amz-content-sha256']);
  assert.ok(putReq.init.headers['x-amz-date']);
  const back = await store.get('upl_abc123.png');
  assert.deepEqual(back, payload);
});

test('S3UploadStore maps a missing object to 404 and a write failure to 502', async () => {
  const { fetchImpl } = mockS3();
  const store = new S3UploadStore({ endpoint: 'https://s3.example.com', bucket: 'b', accessKeyId: 'k', secretAccessKey: 's', fetchImpl });
  await assert.rejects(() => store.get('upl_missing.png'), /Stored file not found/);
  const failing = new S3UploadStore({ endpoint: 'https://s3.example.com', bucket: 'b', accessKeyId: 'k', secretAccessKey: 's', fetchImpl: async () => ({ ok: false, status: 500, arrayBuffer: async () => new ArrayBuffer(0) }) });
  await assert.rejects(() => failing.put('upl_x.png', Buffer.from([1])), /write failed \(500\)/);
});

test('S3UploadStore refuses incomplete configuration and unsafe refs', () => {
  assert.throws(() => new S3UploadStore({ endpoint: 'https://s3.example.com', bucket: 'b' }), /requires endpoint, bucket, accessKeyId and secretAccessKey/);
  assert.throws(() => new S3UploadStore({ endpoint: 'not a url', bucket: 'b', accessKeyId: 'k', secretAccessKey: 's' }), /valid URL/);
  const store = new S3UploadStore({ endpoint: 'https://s3.example.com', bucket: 'b', accessKeyId: 'k', secretAccessKey: 's', fetchImpl: async () => ({ ok: true, status: 200 }) });
  return assert.rejects(() => store.put('../escape.png', Buffer.from([1])), /Invalid storage reference/);
});

const S3_ENV = { QP_UPLOAD_S3_ENDPOINT: 'https://s3.example.com', QP_UPLOAD_S3_BUCKET: 'qp-uploads', QP_UPLOAD_S3_ACCESS_KEY_ID: 'AKIDTEST', QP_UPLOAD_S3_SECRET_ACCESS_KEY: 'secret-test-key' };

test('configFromEnv: S3 upload configuration is all-or-nothing and marks storage durable', () => {
  const base = { QP_DATA_MODE: 'demo', QP_ALLOW_DEMO: '1', HOST: '127.0.0.1', QP_SESSION_SECRET: SECRET };
  assert.throws(() => configFromEnv({ ...base, QP_UPLOAD_S3_ENDPOINT: 'https://s3.example.com' }), /incomplete/);
  const cfg = configFromEnv({ ...base, ...S3_ENV });
  assert.equal(cfg.uploadStorage, 's3');
  assert.equal(cfg.uploadDurable, true);
  assert.equal(cfg.uploadS3.region, 'us-east-1');
  const local = configFromEnv({ ...base, QP_UPLOAD_DIR: '/tmp/qp-uploads' });
  assert.equal(local.uploadStorage, 'local');
  assert.equal(local.uploadDurable, false); // /tmp is ephemeral — pilot-grade only
  const memory = configFromEnv(base);
  assert.equal(memory.uploadStorage, 'memory');
  assert.equal(memory.uploadDurable, false);
});

test('configFromEnv: production uploads require S3 or a directory, and S3 satisfies the gate', () => {
  const prod = { QP_DATA_MODE: 'airtable', NODE_ENV: 'production', QP_SESSION_SECRET: SECRET, AIRTABLE_TOKEN: 'tok',
    QP_USERS_JSON: JSON.stringify([{ email: 'op@example.com', businessKey: 'BIZ-1', role: 'owner', passwordHash: `${'a'.repeat(32)}:${'b'.repeat(128)}` }]),
    QP_ALLOWED_ORIGINS: 'https://app.example.com', QP_SHARED_STATE_PROVIDER: 'sqlite', QP_SHARED_STATE_SQLITE_PATH: '/tmp/qp-state.sqlite',
    QP_AIRTABLE_EXTRA_TABLES_JSON: JSON.stringify({ Uploads: 'tblUPLOADSTEST012' }),
    QP_UPLOADS_ENABLED: '1' };
  assert.throws(() => configFromEnv(prod), /durable storage/);
  const tmpOnly = configFromEnv({ ...prod, QP_UPLOAD_DIR: '/tmp/qp-uploads' });
  assert.equal(tmpOnly.uploadDurable, false); // boots, but createApp warns loudly — /tmp is not durable
  const withS3 = configFromEnv({ ...prod, ...S3_ENV });
  assert.equal(withS3.uploadStorage, 's3');
  assert.equal(withS3.uploadDurable, true);
  assert.throws(() => configFromEnv({ ...prod, ...S3_ENV, QP_UPLOAD_S3_ENDPOINT: 'http://s3.example.com' }), /must be HTTPS in production/);
});
