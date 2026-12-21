'use strict';

const assert = require('assert');
const net = require('net');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { io: ioClient } = require('../../frontend/node_modules/socket.io-client');
const dotenv = require('dotenv');
const mongoose = require('mongoose');

const envDir = path.resolve(__dirname, '..');
dotenv.config({ path: path.join(envDir, '.env') });
if (fs.existsSync(path.join(envDir, '.env.local'))) {
  dotenv.config({ path: path.join(envDir, '.env.local'), override: true });
}

const APPROVED_TEST_DB = 'rizeworld_test_groupA';
const APPROVED_TEST_AUTH_DB = 'rizeworld_auth_test_groupA';

function extractDbName(uri) {
  const u = new URL(uri);
  return u.pathname.replace(/^\/+/, '').split('/')[0];
}

function buildDisposableUri(baseUri, targetDbName) {
  if (!baseUri) throw new Error('Base MongoDB URI missing; cannot construct disposable test URI');
  const u = new URL(baseUri);
  u.pathname = `/${targetDbName}`;
  return u.toString();
}

function assertIsolatedTestDbs(mongoUri, authUri) {
  const db1 = extractDbName(mongoUri);
  const db2 = extractDbName(authUri);
  if (db1 !== APPROVED_TEST_DB || db2 !== APPROVED_TEST_AUTH_DB) {
    throw new Error(`ABORT: Unsafe DB names detected (${db1}, ${db2}). Expected (${APPROVED_TEST_DB}, ${APPROVED_TEST_AUTH_DB}).`);
  }
  if (db1 === 'rizeworld_institute' || db2 === 'test') {
    throw new Error('ABORT: Production database name rejected by isolation guard.');
  }
  return { db1, db2 };
}

const TEST_MONGO_URI = buildDisposableUri(process.env.MONGO_URI, APPROVED_TEST_DB);
const TEST_AUTH_MONGO_URI = buildDisposableUri(process.env.AUTH_MONGO_URI, APPROVED_TEST_AUTH_DB);
const { db1, db2 } = assertIsolatedTestDbs(TEST_MONGO_URI, TEST_AUTH_MONGO_URI);
console.log(`🛡️ DB Isolation Guard OK: MONGO_DB=${db1}, AUTH_MONGO_DB=${db2}`);

const {
  JWT_ISSUER,
  JWT_AUDIENCE,
  getJwtSecret,
  signAccessToken,
  signStreamToken,
  ensureSecurityIndexes,
  reserveStreamSlot,
  renewStreamSlot,
  releaseStreamSlot,
} = require('../security/phase2Auth');
const { initAuthModels } = require('../models/ExternalModels');
const Session = require('../models/Session');
const RevokedToken = require('../models/RevokedToken');
const RoomRevocation = require('../models/RoomRevocation');
const ActiveStreamConnection = require('../models/ActiveStreamConnection');

const TEST_PORT = 5081;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;

function rawWsUpgrade(pathWithQuery, headers = {}) {
  return new Promise((resolve, reject) => {
    const sock = net.createConnection({ host: '127.0.0.1', port: TEST_PORT }, () => {
      const wsKey = crypto.randomBytes(16).toString('base64');
      const extra = Object.entries(headers)
        .map(([k, v]) => `${k}: ${v}\r\n`)
        .join('');
      sock.write(
        `GET ${pathWithQuery} HTTP/1.1\r\n` +
          `Host: 127.0.0.1:${TEST_PORT}\r\n` +
          extra +
          `Upgrade: websocket\r\n` +
          `Connection: Upgrade\r\n` +
          `Sec-WebSocket-Key: ${wsKey}\r\n` +
          `Sec-WebSocket-Version: 13\r\n\r\n`
      );
    });
    let buf = '';
    sock.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      if (buf.includes('\r\n\r\n')) {
        sock.destroy();
        resolve(buf.split('\r\n')[0]);
      }
    });
    sock.on('error', reject);
    setTimeout(() => {
      sock.destroy();
      reject(new Error('WS upgrade timeout'));
    }, 5000);
  });
}

function connectSocketExpectError(url, token) {
  return new Promise((resolve, reject) => {
    const s = ioClient(url, {
      transports: ['websocket'],
      auth: token ? { token } : {},
      reconnection: false,
      timeout: 5000,
    });
    s.on('connect', () => {
      s.disconnect();
      reject(new Error(`Expected connection error for ${url} but connected`));
    });
    s.on('connect_error', (err) => {
      s.disconnect();
      resolve(err);
    });
  });
}

async function waitForHealth() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) {
        const data = await res.json();
        if (data.dbMode === 'mongodb' && data.securityIndexesVerified) return data;
      }
    } catch (_) {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('Test server did not become healthy with disposable MongoDB indexes verified');
}

async function run() {
  // Verify isolation guard rejects production DB names
  let guardRejectedProd = false;
  try {
    assertIsolatedTestDbs('mongodb://localhost:27017/rizeworld_institute', 'mongodb://localhost:27017/test');
  } catch (_) {
    guardRejectedProd = true;
  }
  assert.strictEqual(guardRejectedProd, true, 'Isolation guard must reject production DB names');

  // Seed disposable test DBs
  await mongoose.connect(TEST_MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  const authBundle = await initAuthModels(TEST_AUTH_MONGO_URI);
  const hash = await bcrypt.hash('TestPass#2026', 8);

  await Session.deleteMany({ sessionId: /^SES-TEST-/ });
  await Session.create([
    { sessionId: 'SES-TEST-1', title: 'Test Class 1', trainerId: 'TEST-TRN-1', trainerName: 'Test Trainer 1', timeSlot: 'Today • 04:00 PM' },
    { sessionId: 'SES-TEST-2', title: 'Test Class 2', trainerId: 'TEST-TRN-2', trainerName: 'Test Trainer 2', timeSlot: 'Today • 05:00 PM' },
  ]);
  await authBundle.ExternalTecher.deleteMany({ techer_ID: /^TEST-TRN-/ });
  await authBundle.ExternalTecher.create([
    { techer_ID: 'TEST-TRN-1', techer_name: 'Test Trainer 1', password: hash, is_active: true },
    { techer_ID: 'TEST-TRN-2', techer_name: 'Test Trainer 2', password: hash, is_active: true },
  ]);
  await authBundle.ExternalStudent.deleteMany({ student_ID: /^TEST-STU-/ });
  await authBundle.ExternalStudent.create([
    { student_ID: 'TEST-STU-ONLINE', student_name: 'Online Test Student', student_password: hash, phone: '9000000001' },
    { student_ID: 'TEST-STU-OFFLINE', student_name: 'Offline Test Student', student_password: hash, phone: '9000000002' },
  ]);
  await authBundle.ExternalBatch.deleteMany({ batch_id: /^BAT-TEST-/ });
  await authBundle.ExternalBatch.create([
    { batch_id: 'BAT-TEST-ONLINE', batch_name: 'Test Online Batch', mode: 'Online', status: 'Active', students: [{ student_id: 'TEST-STU-ONLINE', status: 'Active' }] },
  ]);

  const serverProc = spawn('node', [path.join(envDir, 'server.js')], {
    env: {
      ...process.env,
      PORT_OVERRIDE: String(TEST_PORT),
      DISABLE_HTTPS: 'true',
      MONGO_URI_OVERRIDE: TEST_MONGO_URI,
      AUTH_MONGO_URI_OVERRIDE: TEST_AUTH_MONGO_URI,
    },
    stdio: ['ignore', 'inherit', 'inherit'],
  });

  let lastHealth = null;
  const waitForHealthLocal = async () => {
    for (let i = 0; i < 60; i++) {
      try {
        const res = await fetch(`${BASE_URL}/api/health`);
        if (res.ok) {
          lastHealth = await res.json();
          if (lastHealth.dbMode === 'mongodb' && lastHealth.securityIndexesVerified) return lastHealth;
        }
      } catch (e) { lastHealth = `${e.message}: ${e.cause?.code || e.cause?.message || ''}`; }
      await new Promise((r) => setTimeout(r, 500));
    }
    throw new Error(`Test server did not become healthy (${JSON.stringify(lastHealth)})`);
  };

  try {
    const health = await waitForHealthLocal();
    console.log(`✅ PASS: Server health & securityIndexesVerified (dbMode=${health.dbMode})`);

    const verRes = await fetch(`${BASE_URL}/api/app/version`);
    const verData = await verRes.json();
    assert.strictEqual(verRes.status, 200);
    assert.strictEqual(verData.minAndroidVersionCode, 7);
    console.log('✅ PASS: App version gate endpoint');

    const protectedGet = ['/api/auth/me', '/api/students', '/api/trainers', '/api/batches', '/api/sessions', '/api/notes', '/api/sessions/SES-TEST-1/live-state'];
    for (const p of protectedGet) {
      const r = await fetch(`${BASE_URL}${p}`);
      assert.strictEqual(r.status, 401, `Expected 401 on GET ${p}, got ${r.status}`);
    }
    console.log(`✅ PASS: Missing JWT rejected (401) on ${protectedGet.length} protected GET routes`);

    const badRes = await fetch(`${BASE_URL}/api/sessions`, { headers: { Authorization: 'Bearer invalid.jwt.token' } });
    assert.strictEqual(badRes.status, 401);
    const expiredJwt = jwt.sign(
      { id: '1', instituteId: 'TEST-TRN-1', role: 'trainer', purpose: 'access', jti: 'exp-1' },
      getJwtSecret(),
      { issuer: JWT_ISSUER, audience: JWT_AUDIENCE, expiresIn: -10 }
    );
    const expRes = await fetch(`${BASE_URL}/api/sessions`, { headers: { Authorization: `Bearer ${expiredJwt}` } });
    assert.strictEqual(expRes.status, 401);
    console.log('✅ PASS: Invalid & expired JWT rejected (401)');

    const { token: stuToken } = signAccessToken({ id: 'stu-test', instituteId: 'TEST-STU-ONLINE', role: 'student', name: 'Online Test Student' });
    const trainerRoutes = [
      ['GET', '/api/students'],
      ['GET', '/api/trainers'],
      ['GET', '/api/batches'],
      ['POST', '/api/sessions/create'],
      ['POST', '/api/sessions/SES-TEST-2/mute-student'],
      ['POST', '/api/sessions/SES-TEST-2/remove-student'],
      ['POST', '/api/sessions/SES-TEST-2/screen-frame'],
      ['POST', '/api/notes/upload'],
    ];
    for (const [m, p] of trainerRoutes) {
      const r = await fetch(`${BASE_URL}${p}`, {
        method: m,
        headers: { Authorization: `Bearer ${stuToken}`, 'Content-Type': 'application/json' },
        body: m === 'POST' ? '{}' : undefined,
      });
      assert.strictEqual(r.status, 403, `Expected 403 for student on ${m} ${p}, got ${r.status}`);
    }
    console.log(`✅ PASS: Student calling ${trainerRoutes.length} trainer-only routes rejected (403)`);

    const { token: tr1Token } = signAccessToken({ id: 'trn-1', instituteId: 'TEST-TRN-1', role: 'trainer', name: 'Test Trainer 1' });
    const crossOwnerRes = await fetch(`${BASE_URL}/api/sessions/SES-TEST-2/mute-student`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tr1Token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentId: 'TEST-STU-ONLINE' }),
    });
    assert.strictEqual(crossOwnerRes.status, 403);
    console.log('✅ PASS: Strict trainer ownership blocks non-owner trainer (403)');

    await connectSocketExpectError(`${BASE_URL}`, null);
    await connectSocketExpectError(`${BASE_URL}/voice`, null);
    const { token: nativeTok } = signStreamToken({
      user: { id: 'trn-1', instituteId: 'TEST-TRN-1', role: 'trainer', name: 'Test Trainer 1', jti: 'j1' },
      sessionId: 'SES-TEST-1',
      purpose: 'native_stream',
    });
    await connectSocketExpectError(`${BASE_URL}`, nativeTok);
    console.log('✅ PASS: Socket.IO / and /voice reject missing & wrong-purpose tokens');

    const wsNoAuth = await rawWsUpgrade('/native-stream?channel=screen&roomId=SES-TEST-1');
    assert(wsNoAuth.includes('401'), `Expected 401, got ${wsNoAuth}`);
    const { token: sockTok } = signStreamToken({
      user: { id: 'trn-1', instituteId: 'TEST-TRN-1', role: 'trainer', name: 'Test Trainer 1', jti: 'j2' },
      sessionId: 'SES-TEST-1',
      purpose: 'socket_stream',
    });
    const wsWrongPurpose = await rawWsUpgrade('/native-stream?channel=screen&roomId=SES-TEST-1', {
      Authorization: `Bearer ${sockTok}`,
    });
    assert(wsWrongPurpose.includes('401'), `Expected 401, got ${wsWrongPurpose}`);
    console.log('✅ PASS: Raw /native-stream rejects unauthenticated & wrong-purpose handshakes');

    const { token: logoutTok, jti: logoutJti } = signAccessToken({ id: 'trn-1', instituteId: 'TEST-TRN-1', role: 'trainer', name: 'Test Trainer 1' });
    const outRes = await fetch(`${BASE_URL}/api/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${logoutTok}` },
    });
    assert.strictEqual(outRes.status, 200);
    const afterOutRes = await fetch(`${BASE_URL}/api/sessions`, {
      headers: { Authorization: `Bearer ${logoutTok}` },
    });
    assert.strictEqual(afterOutRes.status, 401);
    console.log('✅ PASS: Logout persists RevokedToken and immediately blocks subsequent calls (401)');

    await ensureSecurityIndexes(true);
    const testSess = 'SES-TEST-SLOT-1';
    const r1 = await reserveStreamSlot({ connectionId: 'conn-1', userId: 'u-1', participantId: 'TEST-TRN-1', sessionId: testSess, channel: 'native_screen', isMongoConnected: true });
    assert.strictEqual(r1.ok, true);
    const r2 = await reserveStreamSlot({ connectionId: 'conn-2', userId: 'u-1', participantId: 'TEST-TRN-1', sessionId: testSess, channel: 'native_screen', isMongoConnected: true });
    assert.strictEqual(r2.ok, false);
    assert.strictEqual(r2.status, 429);
    assert.strictEqual(await renewStreamSlot({ participantId: 'TEST-TRN-1', sessionId: testSess, channel: 'native_screen', connectionId: 'conn-1', isMongoConnected: true }), true);
    assert.strictEqual(await renewStreamSlot({ participantId: 'TEST-TRN-1', sessionId: testSess, channel: 'native_screen', connectionId: 'conn-stale', isMongoConnected: true }), false);
    await releaseStreamSlot({ participantId: 'TEST-TRN-1', sessionId: testSess, channel: 'native_screen', connectionId: 'conn-1', isMongoConnected: true });
    console.log('✅ PASS: ActiveStreamConnection atomic slot reservation (429), conditional heartbeat & release');

    console.log('\n🎉 All 10 Phase 2 security tests PASSED on isolated disposable DBs!');
  } finally {
    serverProc.kill('SIGTERM');
    await RevokedToken.deleteMany({ instituteId: /^TEST-/ }).catch(() => {});
    await RoomRevocation.deleteMany({ sessionId: /^SES-TEST-/ }).catch(() => {});
    await ActiveStreamConnection.deleteMany({ sessionId: /^SES-TEST-/ }).catch(() => {});
    await Session.deleteMany({ sessionId: /^SES-TEST-/ }).catch(() => {});
    await authBundle.ExternalTecher.deleteMany({ techer_ID: /^TEST-TRN-/ }).catch(() => {});
    await authBundle.ExternalStudent.deleteMany({ student_ID: /^TEST-STU-/ }).catch(() => {});
    await authBundle.ExternalBatch.deleteMany({ batch_id: /^BAT-TEST-/ }).catch(() => {});
    await authBundle.conn.close().catch(() => {});
    await mongoose.disconnect().catch(() => {});
  }
}

run().catch((err) => {
  console.error('❌ Test suite failed:', err);
  process.exit(1);
});
