'use strict';

const assert = require('assert');
const net = require('net');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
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

const { signAccessToken } = require('../security/phase2Auth');
const { initAuthModels } = require('../models/ExternalModels');
const Session = require('../models/Session');
const RoomRevocation = require('../models/RoomRevocation');
const ActiveStreamConnection = require('../models/ActiveStreamConnection');

const PORT_A = 5082;
const PORT_B = 5083;
const PORT_OUTAGE = 5084;
const URL_A = `http://127.0.0.1:${PORT_A}`;
const URL_B = `http://127.0.0.1:${PORT_B}`;
const URL_OUTAGE = `http://127.0.0.1:${PORT_OUTAGE}`;
const SESSION_ID = 'SES-TEST-GROUPA-1';

async function waitForHealth(baseUrl, requireMongo = true) {
  for (let i = 0; i < 75; i++) {
    try {
      const r = await fetch(`${baseUrl}/api/health`);
      if (r.ok) {
        const d = await r.json();
        if (!requireMongo || (d.dbMode === 'mongodb' && d.securityIndexesVerified)) return d;
      }
    } catch (_) {}
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Worker at ${baseUrl} did not become healthy`);
}

async function getStreamToken(baseUrl, accessToken, sessionId, purpose = 'socket_stream') {
  const r = await fetch(`${baseUrl}/api/auth/stream-token`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId, purpose }),
  });
  const data = await r.json();
  return { status: r.status, data };
}

function connectSocket(baseUrl, token) {
  return new Promise((resolve, reject) => {
    const s = ioClient(baseUrl, {
      transports: ['websocket'],
      auth: { token },
      reconnection: false,
      timeout: 5000,
    });
    s.on('connect', () => resolve(s));
    s.on('connect_error', (err) => reject(err));
  });
}

function rawWsUpgradePort(port, pathWithQuery) {
  return new Promise((resolve, reject) => {
    const sock = net.createConnection({ host: '127.0.0.1', port }, () => {
      const wsKey = crypto.randomBytes(16).toString('base64');
      sock.write(
        `GET ${pathWithQuery} HTTP/1.1\r\n` +
          `Host: 127.0.0.1:${port}\r\n` +
          `Authorization: Bearer dummy\r\n` +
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
    setTimeout(() => { sock.destroy(); reject(new Error('WS timeout')); }, 5000);
  });
}

async function run() {
  await mongoose.connect(TEST_MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  const authBundle = await initAuthModels(TEST_AUTH_MONGO_URI);
  const hash = await bcrypt.hash('TestPass#2026', 8);

  await Session.deleteMany({ sessionId: /^SES-TEST-/ });
  await RoomRevocation.deleteMany({ sessionId: /^SES-TEST-/ });
  await ActiveStreamConnection.deleteMany({ sessionId: /^SES-TEST-/ });
  await Session.create({
    sessionId: SESSION_ID,
    title: 'Group A Test Class',
    trainerId: 'TEST-TRN-1',
    trainerName: 'Test Trainer 1',
    timeSlot: 'Today • 04:00 PM',
  });
  await authBundle.ExternalTecher.deleteMany({ techer_ID: /^TEST-TRN-/ });
  await authBundle.ExternalTecher.create({ techer_ID: 'TEST-TRN-1', techer_name: 'Test Trainer 1', password: hash, is_active: true });
  await authBundle.ExternalStudent.deleteMany({ student_ID: /^TEST-STU-/ });
  await authBundle.ExternalStudent.create([
    { student_ID: 'TEST-STU-ONLINE', student_name: 'Online Test Student', student_password: hash, phone: '9000000001' },
    { student_ID: 'TEST-STU-OFFLINE', student_name: 'Offline Test Student', student_password: hash, phone: '9000000002' },
  ]);
  await authBundle.ExternalBatch.deleteMany({ batch_id: /^BAT-TEST-/ });
  await authBundle.ExternalBatch.create({
    batch_id: 'BAT-TEST-ONLINE',
    batch_name: 'Test Online Batch',
    mode: 'Online',
    status: 'Active',
    students: [{ student_id: 'TEST-STU-ONLINE', status: 'Active' }],
  });

  const commonEnv = {
    ...process.env,
    NODE_ENV: 'test',
    ENABLE_GROUPA_FAULT_HOOK: '1',
    DISABLE_HTTPS: 'true',
    MONGO_URI_OVERRIDE: TEST_MONGO_URI,
    AUTH_MONGO_URI_OVERRIDE: TEST_AUTH_MONGO_URI,
  };

  const procA = spawn('node', [path.join(envDir, 'server.js')], { env: { ...commonEnv, PORT_OVERRIDE: String(PORT_A) }, stdio: ['ignore', 'pipe', 'pipe'] });
  const procB = spawn('node', [path.join(envDir, 'server.js')], { env: { ...commonEnv, PORT_OVERRIDE: String(PORT_B) }, stdio: ['ignore', 'pipe', 'pipe'] });
  const procOutage = spawn('node', [path.join(envDir, 'server.js')], {
    env: {
      ...commonEnv,
      PORT_OVERRIDE: String(PORT_OUTAGE),
      MONGO_URI_OVERRIDE: 'mongodb://127.0.0.1:27999/rizeworld_test_groupA?serverSelectionTimeoutMS=300',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    await Promise.all([waitForHealth(URL_A), waitForHealth(URL_B), waitForHealth(URL_OUTAGE, false)]);
    console.log('✅ PASS: Multi-worker startup (:5071 & :5072) + Outage worker (:5073) ready');

    const { token: trToken } = signAccessToken({ id: 'trn-1', instituteId: 'TEST-TRN-1', role: 'trainer', name: 'Test Trainer 1' });
    const { token: stuToken } = signAccessToken({ id: 'stu-on', instituteId: 'TEST-STU-ONLINE', role: 'student', name: 'Online Test Student' });
    const { token: offToken } = signAccessToken({ id: 'stu-off', instituteId: 'TEST-STU-OFFLINE', role: 'student', name: 'Offline Test Student' });

    // Offline eligibility denial
    const offTokRes = await getStreamToken(URL_A, offToken, SESSION_ID);
    assert.strictEqual(offTokRes.status, 403);
    assert.strictEqual(offTokRes.data.code, 'ONLINE_BATCH_REQUIRED');
    console.log('✅ PASS: Non-online-batch student rejected (403 ONLINE_BATCH_REQUIRED)');

    // DASHBOARD socket isolation
    const dashTokRes = await getStreamToken(URL_A, stuToken, 'DASHBOARD');
    assert.strictEqual(dashTokRes.status, 200);
    const dashSock = await connectSocket(URL_A, dashTokRes.data.streamToken);
    const dashDenied = await new Promise((resolve) => {
      dashSock.once('permission_denied', (p) => resolve(p));
      dashSock.emit('join_class', { roomId: SESSION_ID });
    });
    assert.strictEqual(dashDenied.code, 'FORBIDDEN_DASHBOARD_SCOPE');
    dashSock.disconnect();
    console.log('✅ PASS: DASHBOARD socket blocked from join_class (FORBIDDEN_DASHBOARD_SCOPE)');

    // Approve student on Worker A, connect trainer & student
    assert.strictEqual((await fetch(`${URL_A}/api/sessions/${SESSION_ID}/respond-join`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${trToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentId: 'TEST-STU-ONLINE', approved: true }),
    })).status, 200);

    const trSock = await connectSocket(URL_A, (await getStreamToken(URL_A, trToken, SESSION_ID)).data.streamToken);
    const stuSock = await connectSocket(URL_A, (await getStreamToken(URL_A, stuToken, SESSION_ID)).data.streamToken);
    trSock.emit('join_class', { roomId: SESSION_ID });
    stuSock.emit('join_class', { roomId: SESSION_ID });
    await new Promise((r) => setTimeout(r, 300));

    // Camera continuity while mic-muted + whiteboard permission_denied
    const wbDenied = await new Promise((resolve) => {
      stuSock.once('permission_denied', (p) => resolve(p));
      stuSock.emit('whiteboard_slide', { roomId: SESSION_ID, slide: 'x' });
    });
    assert.strictEqual(wbDenied.code, 'FORBIDDEN_ROLE');
    assert.strictEqual(stuSock.connected, true);

    await fetch(`${URL_A}/api/sessions/${SESSION_ID}/mute-student`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${trToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentId: 'TEST-STU-ONLINE' }),
    });
    let gotAudio = false;
    let gotVideo = false;
    trSock.on('pcm_audio', () => { gotAudio = true; });
    trSock.on('video_frame', (p) => { if (p.senderId === 'TEST-STU-ONLINE') gotVideo = true; });
    stuSock.emit('pcm_audio', { roomId: SESSION_ID, pcm: Buffer.alloc(64), sr: 16000 });
    stuSock.emit('video_frame', { roomId: SESSION_ID, frame: 'data:image/jpeg;base64,/9j/4AAQ' });
    await new Promise((r) => setTimeout(r, 300));
    assert.strictEqual(gotAudio, false);
    assert.strictEqual(gotVideo, true);
    console.log('✅ PASS: Camera continuity while mic-muted & single permission_denied preserves connection');

    // Case 31: Concurrent multi-worker removal & re-approval race
    const discPromise = new Promise((resolve) => {
      stuSock.once('disconnect', () => resolve(true));
      setTimeout(() => resolve(false), 7500);
    });
    await fetch(`${URL_B}/api/sessions/${SESSION_ID}/remove-student`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${trToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentId: 'TEST-STU-ONLINE' }),
    });
    assert.strictEqual(await discPromise, true, 'Worker A must disconnect student removed on Worker B');
    assert.strictEqual((await getStreamToken(URL_A, stuToken, SESSION_ID)).status, 403);

    // Case 31A: Deterministic Change Stream INSERT during in-progress full reconciliation
    assert.strictEqual((await fetch(`${URL_A}/api/__test/sync-fault`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'arm_reconcile_barrier' }) })).status, 200);
    const startRec1 = await fetch(`${URL_A}/api/__test/sync-fault`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'start_reconcile_async' }) });
    assert.strictEqual((await startRec1.json()).pausedAtBarrier, true);
    // While paused mid-reconciliation, revocationSyncHealthy must remain false (503)
    assert.strictEqual((await getStreamToken(URL_A, stuToken, SESSION_ID)).status, 503);
    // Trigger Change Stream INSERT via Worker B while Worker A is paused mid-reconciliation
    assert.strictEqual((await fetch(`${URL_B}/api/sessions/${SESSION_ID}/remove-student`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${trToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentId: 'TEST-STU-ONLINE' }),
    })).status, 200);
    const rel1 = await (await fetch(`${URL_A}/api/__test/sync-fault`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'release_reconcile_barrier' }) })).json();
    assert.strictEqual(rel1.revocationSyncHealthy, true);
    // Give Change Stream queue a brief tick if needed, then verify BOTH Worker A & Worker B reject with 403 REMOVED_FROM_CLASS
    await new Promise((r) => setTimeout(r, 300));
    assert.strictEqual((await getStreamToken(URL_A, stuToken, SESSION_ID)).status, 403);
    assert.strictEqual((await getStreamToken(URL_B, stuToken, SESSION_ID)).status, 403);
    console.log('✅ PASS (Case 31A): Change Stream INSERT during full reconciliation not overwritten by stale find()');

    // Case 31B: Deterministic Change Stream DELETE during in-progress full reconciliation
    assert.strictEqual((await fetch(`${URL_A}/api/__test/sync-fault`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'arm_reconcile_barrier' }) })).status, 200);
    const startRec2 = await fetch(`${URL_A}/api/__test/sync-fault`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'start_reconcile_async' }) });
    assert.strictEqual((await startRec2.json()).pausedAtBarrier, true);
    assert.strictEqual((await getStreamToken(URL_A, stuToken, SESSION_ID)).status, 503);
    // Trigger Change Stream DELETE (re-approval) via Worker B while Worker A is paused with stale RoomRevocation in its find()
    assert.strictEqual((await fetch(`${URL_B}/api/sessions/${SESSION_ID}/respond-join`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${trToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentId: 'TEST-STU-ONLINE', approved: true }),
    })).status, 200);
    const rel2 = await (await fetch(`${URL_A}/api/__test/sync-fault`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'release_reconcile_barrier' }) })).json();
    assert.strictEqual(rel2.revocationSyncHealthy, true);
    await new Promise((r) => setTimeout(r, 300));
    const postRaceTok = await getStreamToken(URL_A, stuToken, SESSION_ID);
    assert.strictEqual(postRaceTok.status, 200, 'Case 31B: Worker A must converge to deleted RoomRevocation state');
    assert.strictEqual((await getStreamToken(URL_B, stuToken, SESSION_ID)).status, 200);
    const revDocAfter = await RoomRevocation.findOne({ sessionId: SESSION_ID, participantId: 'TEST-STU-ONLINE' }).lean();
    assert.strictEqual(revDocAfter, null, 'Case 8/31: RoomRevocation doc must be deleted after re-approval');

    // Prove student can actually reconnect, join_class, and publish video_frame on Worker A after re-approval
    const stuRejoinSock = await connectSocket(URL_A, postRaceTok.data.streamToken);
    stuRejoinSock.emit('join_class', { roomId: SESSION_ID });
    await new Promise((r) => setTimeout(r, 300));
    let gotRejoinedVideo = false;
    trSock.once('video_frame', (p) => { if (p.senderId === 'TEST-STU-ONLINE') gotRejoinedVideo = true; });
    stuRejoinSock.emit('video_frame', { roomId: SESSION_ID, frame: 'data:image/jpeg;base64,/9j/4AAQ' });
    await new Promise((r) => setTimeout(r, 300));
    assert.strictEqual(gotRejoinedVideo, true, 'Case 8/31: Re-approved student must be able to rejoin and publish on Worker A');
    stuRejoinSock.disconnect();
    console.log('✅ PASS (Case 8 & 31B): Change Stream DELETE during reconciliation, DB cleanup, and Worker A rejoin verified');

    // Case 32A: Real unreachable-MongoDB outage worker fails closed (503 on REST & /native-stream)
    const outRest = await fetch(`${URL_OUTAGE}/api/sessions`, { headers: { Authorization: `Bearer ${trToken}` } });
    assert.strictEqual(outRest.status, 503);
    const outWs = await rawWsUpgradePort(PORT_OUTAGE, `/native-stream?channel=screen&roomId=${SESSION_ID}`);
    assert(outWs.includes('503'), `Expected 503 on outage /native-stream, got ${outWs}`);

    // Case 32B: Simulate MongoDB down on live Worker A -> existing socket fails closed & disconnects
    await fetch(`${URL_A}/api/__test/sync-fault`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'simulate_mongo_down' }) });
    assert.strictEqual((await getStreamToken(URL_A, trToken, SESSION_ID)).status, 503);
    const mongoDownDisc = await new Promise((resolve) => {
      let gotCode = false;
      trSock.on('auth_error', (p) => { if (p?.code === 'AUTH_VERIFICATION_UNAVAILABLE') gotCode = true; });
      trSock.once('disconnect', () => resolve(gotCode));
      trSock.emit('whiteboard_slide', { roomId: SESSION_ID, slide: 'mongo-down' });
      setTimeout(() => resolve(false), 3000);
    });
    assert.strictEqual(mongoDownDisc, true);
    await fetch(`${URL_A}/api/__test/sync-fault`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'simulate_mongo_up' }) });
    // Clear the slot orphaned during the simulated MongoDB outage before Case 32C connects a fresh socket
    await ActiveStreamConnection.deleteMany({ participantId: 'TEST-TRN-1', sessionId: SESSION_ID });

    // Case 32C: Security indexes unverified -> new requests 503 + existing socket fails closed & disconnects
    const trSockIdx = await connectSocket(URL_A, (await getStreamToken(URL_A, trToken, SESSION_ID)).data.streamToken);
    await fetch(`${URL_A}/api/__test/sync-fault`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'break_indexes' }) });
    assert.strictEqual((await getStreamToken(URL_A, trToken, SESSION_ID)).status, 503);
    assert((await rawWsUpgradePort(PORT_A, `/native-stream?channel=screen&roomId=${SESSION_ID}`)).includes('503'));
    const idxDisc = await new Promise((resolve) => {
      let gotCode = false;
      trSockIdx.on('auth_error', (p) => { if (p?.code === 'AUTH_VERIFICATION_UNAVAILABLE') gotCode = true; });
      trSockIdx.once('disconnect', () => resolve(gotCode));
      trSockIdx.emit('whiteboard_slide', { roomId: SESSION_ID, slide: 'idx-down' });
      setTimeout(() => resolve(false), 3000);
    });
    assert.strictEqual(idxDisc, true);
    await fetch(`${URL_A}/api/__test/sync-fault`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'recover_indexes' }) });

    // Case 32D: Change Stream error / invalid resume token triggers full reconciliation & recovers
    const csErrRes = await (await fetch(`${URL_A}/api/__test/sync-fault`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'simulate_changestream_error' }) })).json();
    assert.strictEqual(csErrRes.triggered, true);
    await new Promise((r) => setTimeout(r, 400));
    assert.strictEqual((await getStreamToken(URL_A, trToken, SESSION_ID)).status, 200);
    console.log('✅ PASS (Case 32): Outage 503, Mongo-down existing socket disconnect, unverified-index 503/disconnect, & Change Stream error recovery');

    // Abuse disconnect check
    const stuSock2 = await connectSocket(URL_A, postRaceTok.data.streamToken);
    stuSock2.emit('join_class', { roomId: SESSION_ID });
    await new Promise((r) => setTimeout(r, 200));
    const abuseDisc = await new Promise((resolve) => {
      let gotAbuse = false;
      stuSock2.on('auth_error', (p) => { if (p?.code === 'FORBIDDEN_ABUSE') gotAbuse = true; });
      stuSock2.once('disconnect', () => resolve(gotAbuse));
      for (let i = 0; i < 6; i++) stuSock2.emit('whiteboard_clear', { roomId: SESSION_ID });
      setTimeout(() => resolve(false), 3000);
    });
    assert.strictEqual(abuseDisc, true);
    console.log('✅ PASS: Repeated unauthorized attempts disconnected with FORBIDDEN_ABUSE');

    console.log('\n🎉 All Group A isolated multi-worker & fault-simulation tests PASSED!');
  } finally {
    procA.kill('SIGTERM');
    procB.kill('SIGTERM');
    procOutage.kill('SIGTERM');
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
  console.error('❌ Group A test suite failed:', err);
  process.exit(1);
});
