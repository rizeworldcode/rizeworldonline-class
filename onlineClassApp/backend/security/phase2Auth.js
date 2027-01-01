const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const RevokedToken = require('../models/RevokedToken');
const RoomRevocation = require('../models/RoomRevocation');
const ActiveStreamConnection = require('../models/ActiveStreamConnection');

const JWT_ISSUER = 'rizeworld-liveclass';
const JWT_AUDIENCE = 'rizeworld-clients';
const ACCESS_TOKEN_TTL = '4h';
const STREAM_TOKEN_TTL = '5m';
const SLOT_TTL_MS = 45000;
const WORKER_ID = `${process.pid}-${crypto.randomBytes(4).toString('hex')}`;

let ephemeralDevSecret = '';
function getJwtSecret() {
  const envSecret = String(process.env.JWT_SECRET || '').trim();
  if (process.env.NODE_ENV === 'production') {
    if (envSecret.length < 16) {
      throw new Error('FATAL: JWT_SECRET must be set (>= 16 chars) in production.');
    }
    return envSecret;
  }
  if (envSecret) return envSecret;
  if (!ephemeralDevSecret) {
    ephemeralDevSecret = crypto.randomBytes(32).toString('hex');
  }
  return ephemeralDevSecret;
}

function normId(val) {
  return String(val || '').trim().toUpperCase();
}

function signAccessToken({ id, instituteId, role, name }) {
  const jti = crypto.randomUUID();
  const payload = {
    sub: String(id || instituteId),
    id: String(id || instituteId),
    instituteId: normId(instituteId),
    role: String(role || 'student').toLowerCase(),
    name: String(name || ''),
    purpose: 'access',
    jti,
  };
  const token = jwt.sign(payload, getJwtSecret(), {
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
    expiresIn: ACCESS_TOKEN_TTL,
  });
  return { token, jti };
}

function signStreamToken({ user, sessionId, purpose }) {
  const jti = crypto.randomUUID();
  const payload = {
    sub: String(user.id || user.instituteId),
    id: String(user.id || user.instituteId),
    instituteId: normId(user.instituteId),
    role: String(user.role || 'student').toLowerCase(),
    name: String(user.name || ''),
    sessionId: normId(sessionId),
    purpose,
    parentAccessJti: String(user.jti || ''),
    jti,
  };
  const token = jwt.sign(payload, getJwtSecret(), {
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
    expiresIn: STREAM_TOKEN_TTL,
  });
  return { token, jti };
}

function verifyJwtStrict(token, expectedPurpose) {
  const decoded = jwt.verify(token, getJwtSecret(), {
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });
  if (expectedPurpose) {
    const allowed = Array.isArray(expectedPurpose) ? expectedPurpose : [expectedPurpose];
    if (!allowed.includes(decoded.purpose)) {
      const err = new Error('Token purpose mismatch');
      err.code = 'TOKEN_PURPOSE_MISMATCH';
      throw err;
    }
  }
  return decoded;
}

let securityIndexesVerified = false;
function isSecurityIndexesVerified() {
  return securityIndexesVerified;
}

async function ensureSecurityIndexes(isMongoConnected) {
  if (!isMongoConnected) {
    securityIndexesVerified = false;
    return false;
  }
  try {
    // Explicit controlled index creation — never call syncIndexes() in production startup
    await Promise.all([
      RevokedToken.createIndexes(),
      RoomRevocation.createIndexes(),
      ActiveStreamConnection.createIndexes(),
    ]);

    const [rtIdx, rrIdx, ascIdx] = await Promise.all([
      RevokedToken.collection.indexes(),
      RoomRevocation.collection.indexes(),
      ActiveStreamConnection.collection.indexes(),
    ]);

    const hasIdx = (list, keyMap, requireUnique = false) =>
      list.some((idx) => {
        if (requireUnique && !idx.unique) return false;
        const keys = Object.keys(keyMap);
        return keys.every((k) => idx.key && idx.key[k] === keyMap[k]);
      });

    const ok =
      hasIdx(rtIdx, { jti: 1 }, true) &&
      hasIdx(rtIdx, { expiresAt: 1 }) &&
      hasIdx(rrIdx, { sessionId: 1, participantId: 1 }, true) &&
      hasIdx(ascIdx, { participantId: 1, sessionId: 1, channel: 1, slot: 1 }, true) &&
      hasIdx(ascIdx, { expiresAt: 1 });

    securityIndexesVerified = ok;
    if (!ok) {
      console.error('❌ Security index verification failed: missing required indexes');
    } else {
      console.log('✅ Security indexes verified (RevokedToken, RoomRevocation, ActiveStreamConnection)');
    }
    return ok;
  } catch (err) {
    securityIndexesVerified = false;
    console.error('❌ Security index creation/verification error:', err.message);
    return false;
  }
}

async function assertNotRevoked(decoded, isMongoConnected) {
  if (!isMongoConnected) {
    const err = new Error('Authorization verification unavailable');
    err.code = 'AUTH_VERIFICATION_UNAVAILABLE';
    throw err;
  }
  const jtis = [decoded.jti, decoded.parentAccessJti].filter(Boolean);
  if (jtis.length === 0) {
    const err = new Error('Token missing jti');
    err.code = 'INVALID_TOKEN';
    throw err;
  }
  const revoked = await RevokedToken.exists({ jti: { $in: jtis } });
  if (revoked) {
    const err = new Error('Token has been revoked');
    err.code = 'TOKEN_REVOKED';
    throw err;
  }
}

async function isParticipantRemovedPersistent(sessionId, participantId, isMongoConnected) {
  if (!isMongoConnected) {
    const err = new Error('Room revocation verification unavailable');
    err.code = 'AUTH_VERIFICATION_UNAVAILABLE';
    throw err;
  }
  const found = await RoomRevocation.exists({
    sessionId: normId(sessionId),
    participantId: normId(participantId),
  });
  return Boolean(found);
}

async function reserveStreamSlot({ connectionId, userId, participantId, sessionId, channel, isMongoConnected }) {
  if (!isMongoConnected || !securityIndexesVerified) {
    return { ok: false, status: 503, code: 'AUTH_VERIFICATION_UNAVAILABLE' };
  }
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SLOT_TTL_MS);
  const pId = normId(participantId);
  const sId = normId(sessionId);

  try {
    await ActiveStreamConnection.findOneAndUpdate(
      {
        participantId: pId,
        sessionId: sId,
        channel,
        slot: 0,
        expiresAt: { $lte: now },
      },
      {
        $set: {
          connectionId,
          workerId: WORKER_ID,
          userId: String(userId),
          participantId: pId,
          sessionId: sId,
          channel,
          slot: 0,
          lastHeartbeatAt: now,
          expiresAt,
        },
      },
      { upsert: true, new: true }
    );
    return { ok: true };
  } catch (err) {
    if (err && err.code === 11000) {
      return { ok: false, status: 429, code: 'CONNECTION_LIMIT_EXCEEDED' };
    }
    return { ok: false, status: 503, code: 'AUTH_VERIFICATION_UNAVAILABLE' };
  }
}

async function renewStreamSlot({ participantId, sessionId, channel, connectionId, isMongoConnected }) {
  if (!isMongoConnected) return false;
  try {
    const now = new Date();
    const res = await ActiveStreamConnection.updateOne(
      {
        participantId: normId(participantId),
        sessionId: normId(sessionId),
        channel,
        slot: 0,
        connectionId,
        workerId: WORKER_ID,
      },
      {
        $set: {
          lastHeartbeatAt: now,
          expiresAt: new Date(now.getTime() + SLOT_TTL_MS),
        },
      }
    );
    return res.matchedCount > 0;
  } catch (_) {
    return false;
  }
}

async function releaseStreamSlot({ participantId, sessionId, channel, connectionId, isMongoConnected }) {
  if (!isMongoConnected) return;
  try {
    await ActiveStreamConnection.deleteOne({
      participantId: normId(participantId),
      sessionId: normId(sessionId),
      channel,
      slot: 0,
      connectionId,
      workerId: WORKER_ID,
    });
  } catch (_) {}
}

function createRateLimiter({ windowMs, maxRequests, message }) {
  const hits = new Map();
  return (req, res, next) => {
    const key = req.ip || req.socket?.remoteAddress || 'unknown';
    const now = Date.now();
    const entry = hits.get(key) || [];
    const recent = entry.filter((ts) => now - ts < windowMs);
    if (recent.length >= maxRequests) {
      return res.status(429).json({ success: false, code: 'RATE_LIMITED', message });
    }
    recent.push(now);
    hits.set(key, recent);
    if (hits.size > 5000) {
      for (const [k, v] of hits.entries()) {
        if (v.every((ts) => now - ts >= windowMs)) hits.delete(k);
      }
    }
    next();
  };
}

module.exports = {
  JWT_ISSUER,
  JWT_AUDIENCE,
  WORKER_ID,
  getJwtSecret,
  normId,
  signAccessToken,
  signStreamToken,
  verifyJwtStrict,
  ensureSecurityIndexes,
  isSecurityIndexesVerified,
  assertNotRevoked,
  isParticipantRemovedPersistent,
  reserveStreamSlot,
  renewStreamSlot,
  releaseStreamSlot,
  createRateLimiter,
};
