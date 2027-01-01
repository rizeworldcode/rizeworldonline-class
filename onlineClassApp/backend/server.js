const express = require('express');
const http = require('http');
const https = require('https');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const { Server } = require('socket.io');
const cors = require('cors');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
require('dotenv').config({ path: path.join(__dirname, '.env') });
if (fs.existsSync(path.join(__dirname, '.env.local'))) {
  require('dotenv').config({ path: path.join(__dirname, '.env.local'), override: true });
}

const User = require('./models/User');
const Session = require('./models/Session');
const Note = require('./models/Note');
const RevokedToken = require('./models/RevokedToken');
const RoomRevocation = require('./models/RoomRevocation');
const ActiveStreamConnection = require('./models/ActiveStreamConnection');
const { initAuthModels } = require('./models/ExternalModels');
const {
  getJwtSecret,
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
} = require('./security/phase2Auth');

const PROD_ALLOWED_ORIGINS = [
  'https://rizeworldclasses.in',
  'https://www.rizeworldclasses.in',
  'https://backend.rizeworldclasses.in',
  'https://appassets.androidplatform.net',
];

const DEV_ALLOWED_ORIGINS = [
  'http://localhost:5174',
  'http://localhost:5173',
  'http://localhost:5001',
  'https://localhost:5443',
  'http://192.168.31.223:5174',
  'http://192.168.31.19:5001',
  'http://192.168.31.17:5001',
];

const EXTRA_CORS_ORIGINS = String(process.env.CORS_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const ALLOWED_ORIGINS = [
  ...PROD_ALLOWED_ORIGINS,
  ...EXTRA_CORS_ORIGINS,
  ...(process.env.NODE_ENV === 'production' ? [] : DEV_ALLOWED_ORIGINS),
];

function isOriginAllowed(origin) {
  if (!origin) return true; // Native Android / non-browser clients without Origin header
  if (ALLOWED_ORIGINS.includes(origin)) return true;
  if (process.env.NODE_ENV !== 'production') {
    if (/^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/i.test(origin)) {
      return true;
    }
  }
  return false;
}

const corsOptions = {
  origin: (origin, callback) => {
    if (isOriginAllowed(origin)) {
      return callback(null, origin || true);
    }
    return callback(new Error('Origin not allowed by CORS'));
  },
  methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Origin', 'X-Requested-With', 'Content-Type', 'Accept', 'Authorization'],
  credentials: true,
  optionsSuccessStatus: 204,
};

const app = express();
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));
app.use((req, res, next) => {
  const reqOrigin = req.headers.origin;
  if (reqOrigin && isOriginAllowed(reqOrigin)) {
    res.header('Access-Control-Allow-Origin', reqOrigin);
    res.header('Access-Control-Allow-Credentials', 'true');
  }
  res.header('Access-Control-Allow-Methods', 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
  res.header('Vary', 'Origin');
  if (req.method === 'OPTIONS') {
    return isOriginAllowed(reqOrigin) ? res.sendStatus(204) : res.sendStatus(403);
  }
  next();
});
app.use(express.json({ limit: '15mb' }));

const server = http.createServer(app);
const io = new Server(server, {
  perMessageDeflate: false,
  cors: {
    origin: (origin, callback) => {
      if (isOriginAllowed(origin)) return callback(null, origin || true);
      return callback(new Error('Socket origin not allowed by CORS'));
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Origin', 'X-Requested-With', 'Content-Type', 'Accept', 'Authorization'],
    credentials: true,
  },
});

// Dedicated low-latency namespace so voice packets are never queued behind screen/video JPEG frames
const voiceNs = io.of('/voice');

// Validate JWT secret on startup (fail-fast in production)
getJwtSecret();

const loginRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 25,
  message: 'Too many login attempts. Please wait 15 minutes and try again.',
});
const streamTokenRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 120,
  message: 'Too many stream token requests. Please try again shortly.',
});
const uploadRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 60,
  message: 'Too many upload requests. Please slow down.',
});

async function requireAuth(req, res, next) {
  try {
    if (!isMongoConnected || !isSecurityIndexesVerified() || !revocationSyncHealthy) {
      return res.status(503).json({
        success: false,
        code: 'AUTH_VERIFICATION_UNAVAILABLE',
        message: 'Authorization verification unavailable. Please try again shortly.',
      });
    }
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return res.status(401).json({ success: false, code: 'AUTH_REQUIRED', message: 'Authorization token missing.' });
    }
    const decoded = verifyJwtStrict(token, 'access');
    await assertNotRevoked(decoded, isMongoConnected);
    req.user = {
      id: String(decoded.id || decoded.sub || ''),
      instituteId: normId(decoded.instituteId),
      role: String(decoded.role || 'student').toLowerCase(),
      name: String(decoded.name || ''),
      jti: String(decoded.jti || ''),
      exp: decoded.exp,
    };
    return next();
  } catch (err) {
    if (err && err.code === 'AUTH_VERIFICATION_UNAVAILABLE') {
      return res.status(503).json({
        success: false,
        code: 'AUTH_VERIFICATION_UNAVAILABLE',
        message: 'Authorization verification unavailable. Please try again shortly.',
      });
    }
    return res.status(401).json({
      success: false,
      code: err?.code || 'INVALID_TOKEN',
      message: 'Invalid, expired, or revoked session token.',
    });
  }
}

function requireRole(...roles) {
  const allowed = roles.map((r) => String(r).toLowerCase());
  return (req, res, next) => {
    if (!req.user || !allowed.includes(String(req.user.role || '').toLowerCase())) {
      return res.status(403).json({
        success: false,
        code: 'FORBIDDEN_ROLE',
        message: 'You do not have permission to perform this action.',
      });
    }
    return next();
  };
}

async function assertStrictTrainerSessionOwner(sessionId, reqUser) {
  if (!reqUser || String(reqUser.role || '').toLowerCase() !== 'trainer') {
    return { ok: false, status: 403, code: 'FORBIDDEN_ROLE', message: 'Trainer role required.' };
  }
  if (!isMongoConnected || !isSecurityIndexesVerified() || !revocationSyncHealthy) {
    return { ok: false, status: 503, code: 'AUTH_VERIFICATION_UNAVAILABLE', message: 'Session verification unavailable.' };
  }
  const cleanSessionId = String(sessionId || '').trim();
  if (!cleanSessionId) {
    return { ok: false, status: 400, code: 'SESSION_ID_REQUIRED', message: 'sessionId is required.' };
  }
  const sessionDoc = await Session.findOne({ sessionId: cleanSessionId }, { sessionId: 1, trainerId: 1 }).lean();
  if (!sessionDoc) {
    return { ok: false, status: 404, code: 'SESSION_NOT_FOUND', message: 'Class session not found.' };
  }
  const assignedTrainerId = normId(sessionDoc.trainerId);
  const authTrainerId = normId(reqUser.instituteId);
  if (!assignedTrainerId || !authTrainerId || assignedTrainerId !== authTrainerId) {
    return {
      ok: false,
      status: 403,
      code: 'FORBIDDEN_SESSION_OWNER',
      message: 'Strict ownership denied: you are not the assigned trainer for this session.',
    };
  }
  return { ok: true, sessionDoc };
}

// Default seeded Institute accounts
const DEFAULT_ACCOUNTS = [
  {
    instituteId: 'RW-STU-2026',
    name: 'Aarav Kumar',
    plainPassword: 'rize12345',
    role: 'student',
    batch: 'AI & Digital Marketing',
    attendanceRate: 94,
  },
  {
    instituteId: 'RW-STU-2027',
    name: 'Priya Sharma',
    plainPassword: 'rize12345',
    role: 'student',
    batch: 'AI & Digital Marketing',
    attendanceRate: 97,
  },
  {
    instituteId: 'RW-STU-2028',
    name: 'Rohan Mehta',
    plainPassword: 'rize12345',
    role: 'student',
    batch: 'AI & Digital Marketing',
    attendanceRate: 91,
  },
  {
    instituteId: 'RW-STU-2029',
    name: 'Ananya Patel',
    plainPassword: 'rize12345',
    role: 'student',
    batch: 'AI & Digital Marketing',
    attendanceRate: 96,
  },
  {
    instituteId: 'RW-STU-2030',
    name: 'Kabir Singh',
    plainPassword: 'rize12345',
    role: 'student',
    batch: 'AI & Digital Marketing',
    attendanceRate: 89,
  },
  {
    instituteId: 'RW-STU-2031',
    name: 'Sneha Gupta',
    plainPassword: 'rize12345',
    role: 'student',
    batch: 'AI & Digital Marketing',
    attendanceRate: 95,
  },
  {
    instituteId: 'RW-STU-2032',
    name: 'Aditya Verma',
    plainPassword: 'rize12345',
    role: 'student',
    batch: 'AI & Digital Marketing',
    attendanceRate: 92,
  },
  {
    instituteId: 'RW-STU-2033',
    name: 'Ishita Roy',
    plainPassword: 'rize12345',
    role: 'student',
    batch: 'AI & Digital Marketing',
    attendanceRate: 98,
  },
  {
    instituteId: 'RW-STU-2034',
    name: 'Vikram Joshi',
    plainPassword: 'rize12345',
    role: 'student',
    batch: 'AI & Digital Marketing',
    attendanceRate: 90,
  },
  {
    instituteId: 'RW-TRN-104',
    name: 'Prof. Neha Sharma',
    plainPassword: 'trainer123',
    role: 'trainer',
    batch: 'Senior Faculty • AI & Growth Marketing',
    specialization: 'Generative AI & Meta/Google Ads',
    avatar: '/assets/trainer_avatar.jpg',
  },
  {
    instituteId: 'RW-TRN-105',
    name: 'Rajesh Verma',
    plainPassword: 'trainer123',
    role: 'trainer',
    batch: 'Lead Faculty • Performance & Search Ads',
    specialization: 'Google PPC, Keyword Bidding & Tag Manager',
    avatar: '/assets/featured_course_girl.jpg',
  },
  {
    instituteId: 'RW-TRN-108',
    name: 'Vikram Mehta',
    plainPassword: 'trainer123',
    role: 'trainer',
    batch: 'Senior Faculty • SEO & Organic Growth',
    specialization: 'Technical SEO, AI Content & SERP Ranking',
    avatar: '/assets/avatar_boy.png',
  },
];

// Default seeded Live & Upcoming Class Sessions (kept empty so only real classes appear)
const DEFAULT_SESSIONS = [];
const DUMMY_SESSION_IDS = ['SES-LIVE-101', 'SES-UP-102', 'SES-UP-103', 'SES-UP-104'];

let isMongoConnected = false;
let isAuthMongoConnected = false;
let authModels = null;
const memoryUsers = [];
let memorySessions = [...DEFAULT_SESSIONS];

function escapeRegex(value) {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function verifyPasswordFlexible(rawPassword, storedHashOrPlain) {
  const pwd = String(rawPassword || '');
  const candidate = String(storedHashOrPlain || '');
  if (!pwd || !candidate) return false;
  if (/^\$2[aby]\$\d+\$/.test(candidate)) {
    return bcrypt.compare(pwd, candidate);
  }
  // Reject non-bcrypt legacy plaintext passwords in production runtime
  return false;
}

const INACTIVE_BATCH_STUDENT_STATUSES = new Set([
  'inactive',
  'removed',
  'suspended',
  'deleted',
  'dropped',
  'blocked',
]);

function findStudentBatchEntries(studentObj, batches = []) {
  const sid = String(studentObj?.student_ID || studentObj?.instituteId || '').trim().toUpperCase();
  const objId = String(studentObj?._id || studentObj?.id || '').trim();
  const matches = [];
  for (const b of batches || []) {
    if (!b || !Array.isArray(b.students)) continue;
    const entry = b.students.find((item) => {
      if (item && typeof item === 'object') {
        const itemSid = String(item.student_id || item.student_ID || item.instituteId || '')
          .trim()
          .toUpperCase();
        const itemObjId = String(item._id || item.id || '').trim();
        return (sid && itemSid === sid) || (objId && itemObjId === objId);
      }
      const raw = String(item || '').trim();
      return (objId && raw === objId) || (sid && raw.toUpperCase() === sid);
    });
    if (!entry) continue;
    const entryStatus =
      entry && typeof entry === 'object' ? String(entry.status || '').trim().toLowerCase() : '';
    if (entryStatus && INACTIVE_BATCH_STUDENT_STATUSES.has(entryStatus)) continue;
    matches.push(b);
  }
  return matches;
}

function isBatchOnlineMode(batch) {
  if (!batch) return false;
  const mode = String(batch.mode || '').trim().toLowerCase();
  const bStatus = String(batch.status || '').trim().toLowerCase();
  if (mode !== 'online') return false;
  if (bStatus === 'cancelled' || bStatus === 'deleted' || bStatus === 'archived') return false;
  return true;
}

function getStudentOnlineRestrictionMessage(studentObj, batches = []) {
  const matchedBatches = findStudentBatchEntries(studentObj, batches);
  const offlineBatch = matchedBatches[0] || null;
  if (offlineBatch) {
    return `Access denied: "${offlineBatch.batch_name || 'Your batch'}" is an ${offlineBatch.mode || 'Offline'} batch. Only Online Batch students can login and join online classes.`;
  }
  return 'Access denied: Only students assigned to an Online Batch in RizeWorld Admin Panel can login and join online classes.';
}

async function verifyStudentOnlineAccess(studentId) {
  if (!isAuthMongoConnected || !authModels) {
    return {
      allowed: false,
      reason: 'Institute student database is currently connecting. Please try again in a moment.',
    };
  }
  const cleanId = String(studentId || '').trim();
  if (!cleanId) {
    return { allowed: false, reason: 'Student ID is required.' };
  }
  const [studentDoc, batches] = await Promise.all([
    findExternalStudentDoc(cleanId),
    authModels.ExternalBatch.find().lean().catch(() => []),
  ]);
  if (!studentDoc) {
    return {
      allowed: false,
      reason: `Access denied: Student "${cleanId.toUpperCase()}" is not enrolled in any Online Batch.`,
    };
  }
  const matchedBatches = findStudentBatchEntries(studentDoc, batches);
  const onlineBatch = matchedBatches.find(isBatchOnlineMode) || null;
  if (!onlineBatch) {
    return {
      allowed: false,
      reason: getStudentOnlineRestrictionMessage(studentDoc, batches),
    };
  }
  return { allowed: true, studentDoc, onlineBatch, batches };
}

function formatExternalStudentUser(doc, batches = []) {
  const studentObj = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  const admissions = Array.isArray(studentObj.admissions) ? studentObj.admissions : [];
  const latestAdmission = admissions.length > 0 ? admissions[admissions.length - 1] : null;
  const courses =
    latestAdmission?.courses?.length > 0
      ? latestAdmission.courses
      : Array.isArray(studentObj.selected_course_name)
        ? studentObj.selected_course_name
        : [];
  const courseDuration = latestAdmission?.courseDuration || studentObj.course_duration || '';
  const totalFee =
    latestAdmission && typeof latestAdmission.totalFee === 'number'
      ? latestAdmission.totalFee
      : studentObj.total_fee || 0;
  const totalPaidFee =
    latestAdmission && typeof latestAdmission.totalPaidFee === 'number'
      ? latestAdmission.totalPaidFee
      : studentObj.total_paid_fee || 0;
  const pendingFee =
    latestAdmission && typeof latestAdmission.pendingFee === 'number'
      ? latestAdmission.pendingFee
      : studentObj.pending_fee || 0;
  const feesStatus = latestAdmission?.feesStatus || studentObj.status || 'Pending';

  const matchedBatches = findStudentBatchEntries(studentObj, batches);
  const onlineBatch = matchedBatches.find(isBatchOnlineMode) || null;
  const matchedBatch = onlineBatch || matchedBatches[0] || null;

  const certificates = [
    ...(Array.isArray(studentObj.certificates) ? studentObj.certificates : []),
    ...admissions.flatMap((a) => (Array.isArray(a.certificates) ? a.certificates : [])),
  ];

  return {
    id: studentObj._id,
    instituteId: String(studentObj.student_ID || '').trim().toUpperCase(),
    name: String(studentObj.student_name || '').trim(),
    role: 'student',
    email: studentObj.email || '',
    phone: studentObj.phone || '',
    address: studentObj.address || '',
    courses,
    courseDuration,
    batch: matchedBatch
      ? `${matchedBatch.batch_name || matchedBatch.course_name}${matchedBatch.timing ? ' • ' + matchedBatch.timing : ''}`
      : courses.join(', ') || 'AI & Digital Marketing',
    batchId: matchedBatch?.batch_id || '',
    batchMode: matchedBatch?.mode || '',
    isOnlineStudent: Boolean(onlineBatch),
    trainerName: matchedBatch?.trainer_name || '',
    totalFee,
    totalPaidFee,
    pendingFee,
    feesStatus,
    feesInstallment: latestAdmission?.feesInstallment ?? studentObj.fee_installment ?? 0,
    courseStartDate: latestAdmission?.startDate || studentObj.course_start_date || null,
    courseEndDate: latestAdmission?.endDate || studentObj.course_end_date || null,
    completedModules: Array.isArray(studentObj.completed_modules) ? studentObj.completed_modules : [],
    certificates,
    admissionsCount: admissions.length,
    attendanceRate: typeof studentObj.attendanceRate === 'number' ? studentObj.attendanceRate : 94,
    avatarUrl: extractAvatarUrl(studentObj),
    source: 'auth-db',
  };
}

function extractAvatarUrl(userObj) {
  if (!userObj || typeof userObj !== 'object') return '';
  const candidates = [
    userObj.avatarUrl,
    userObj.avatar_url,
    userObj.profile_pic,
    userObj.profile_image,
    userObj.profilePic,
    userObj.profileImage,
    userObj.profilePhoto,
    userObj.profile_photo,
    userObj.avatar,
    userObj.photo,
    userObj.image,
    userObj.img,
  ];

  let rawUrl = '';
  for (const cand of candidates) {
    if (typeof cand === 'string' && cand.trim()) {
      rawUrl = cand.trim();
      break;
    }
    if (cand && typeof cand === 'object' && typeof cand.url === 'string' && cand.url.trim()) {
      rawUrl = cand.url.trim();
      break;
    }
  }

  if (
    !rawUrl ||
    rawUrl.toLowerCase() === 'null' ||
    rawUrl.toLowerCase() === 'undefined' ||
    /avatar_boy\.png$/i.test(rawUrl)
  ) {
    return '';
  }

  if (/^(https?:\/\/|data:image\/|blob:)/i.test(rawUrl)) {
    return rawUrl;
  }

  const adminBaseUrl = String(process.env.ADMIN_PANEL_BASE_URL || '').trim().replace(/\/+$/, '');
  if (adminBaseUrl) {
    return `${adminBaseUrl}/${rawUrl.replace(/^\/+/, '')}`;
  }

  return rawUrl;
}

const extractTecherAvatarUrl = extractAvatarUrl;

function formatExternalTecherUser(doc, batches = []) {
  const techerObj = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  const name = String(techerObj.techer_name || '').trim();
  const matchedBatches = (batches || []).filter(
    (b) =>
      b.trainer_name &&
      name &&
      String(b.trainer_name).trim().toLowerCase() === name.toLowerCase()
  );

  return {
    id: techerObj._id,
    instituteId: String(techerObj.techer_ID || '').trim().toUpperCase(),
    name,
    role: 'trainer',
    specialization: techerObj.course_name || 'AI & Digital Marketing',
    courseName: techerObj.course_name || 'AI & Digital Marketing',
    batch:
      matchedBatches.length > 0
        ? matchedBatches.map((b) => `${b.batch_name} (${b.timing || ''})`).join(' • ')
        : techerObj.course_name || 'AI & Digital Marketing',
    avatarUrl: extractTecherAvatarUrl(techerObj),
    phone: techerObj.phone || '',
    email: techerObj.email || '',
    address: techerObj.address || '',
    isActive: techerObj.is_active !== false,
    assignedBatches: matchedBatches.map((b) => ({
      batchId: b.batch_id,
      batchName: b.batch_name,
      courseName: b.course_name,
      timing: b.timing,
    })),
    source: 'auth-db',
  };
}

async function findExternalStudentDoc(identifier) {
  if (!authModels?.ExternalStudent) return null;
  const regex = new RegExp(`^${escapeRegex(String(identifier || '').trim())}$`, 'i');
  return authModels.ExternalStudent.findOne({
    is_deleted: { $ne: true },
    $or: [{ student_ID: regex }, { email: regex }],
  }).lean();
}

async function findExternalTecherDoc(identifier) {
  if (!authModels) return null;
  const regex = new RegExp(`^${escapeRegex(String(identifier || '').trim())}$`, 'i');
  const query = { $or: [{ techer_ID: regex }, { email: regex }] };
  const fromSpace = await authModels.ExternalTecher.findOne(query).lean();
  if (fromSpace) return fromSpace;
  return authModels.ExternalTecherPlural.findOne(query).lean();
}

async function countExternalTechers() {
  if (!authModels) return 0;
  const [c1, c2] = await Promise.all([
    authModels.ExternalTecher.countDocuments(),
    authModels.ExternalTecherPlural.countDocuments(),
  ]);
  return c1 + c2;
}

// Default seeded Class Notes (kept empty so only real trainer-uploaded notes appear)
const DEFAULT_NOTES = [];

let memoryNotes = [];

const liveRooms = {};

function normId(val) {
  return String(val || '').trim().toUpperCase();
}

// Helper to initialize a live room state in memory
function getOrCreateLiveRoom(roomId) {
  if (!liveRooms[roomId]) {
    const initialRemoved = {};
    const revSet = authoritativeRevocations.get(normId(roomId));
    if (revSet) {
      for (const pId of revSet) {
        initialRemoved[pId] = true;
      }
    }
    liveRooms[roomId] = {
      trainerSocketId: null,
      mode: 'video', // 'screen' | 'whiteboard' | 'video'
      trainerCameraOn: false,
      trainerMicOn: false,
      latestTrainerVideoFrame: null,
      isScreenSharing: false,
      latestScreenFrame: null,
      participants: [],
      pendingRequests: [],
      approvedStudents: {},
      rejectedStudents: {},
      mutedStudents: {},
      removedStudents: initialRemoved,
      raisedHands: {},
      liveStudentCount: 0,
      messagesByStudent: {},
      whiteboardActions: [],
      whiteboardSlide: null,
      showGrid: true,
    };
  }
  return liveRooms[roomId];
}

function getLocalDateKey(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDaysToDateKey(dateKey, daysToAdd) {
  const [y, m, d] = String(dateKey || getLocalDateKey(0)).split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + Number(daysToAdd || 0));
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function formatShortDateLabel(dateKey) {
  if (!dateKey) return '';
  const [y, m, d] = String(dateKey).split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${d} ${months[(m - 1) % 12]}`;
}

function normalizeDynamicSession(rawDoc, todayKey, tomorrowKey) {
  const s = typeof rawDoc.toObject === 'function' ? rawDoc.toObject() : { ...rawDoc };
  if (s.status === 'completed') return null;

  const cleanTimeRange =
    s.dailyTimeRange ||
    String(s.timeSlot || '')
      .replace(/^(Today|Tomorrow|Daily)\s*•\s*/i, '')
      .trim() ||
    '05:00 PM – 06:30 PM';
  const startLabel = cleanTimeRange.split(/[–-]/)[0]?.trim() || cleanTimeRange;
  const durDays = Number(s.durationDays) || 1;

  if (s.startDate && s.endDate) {
    if (todayKey > s.endDate && s.status !== 'live') {
      return null; // Multi-day schedule period finished
    }
    if (todayKey >= s.startDate && todayKey <= s.endDate) {
      s.dayCategory = 'today';
      s.timeSlot = `Today • ${cleanTimeRange}`;
      s.repeatsTomorrow = tomorrowKey <= s.endDate;
      s.scheduleBadge =
        durDays > 1
          ? `Daily • ${durDays} Days (till ${formatShortDateLabel(s.endDate)})`
          : 'Today';
      s.countdownBadge =
        s.status === 'live'
          ? 'LIVE NOW'
          : durDays > 1
            ? `Daily • ${startLabel}`
            : `Today • ${startLabel}`;
    } else if (s.startDate === tomorrowKey) {
      s.dayCategory = 'tomorrow';
      s.timeSlot = `Tomorrow • ${cleanTimeRange}`;
      s.repeatsTomorrow = true;
      s.scheduleBadge =
        durDays > 1
          ? `Starts Tomorrow • ${durDays} Days`
          : 'Tomorrow';
      s.countdownBadge = `Tomorrow • ${startLabel}`;
    } else if (s.startDate > tomorrowKey) {
      s.dayCategory = 'tomorrow';
      s.timeSlot = `${formatShortDateLabel(s.startDate)} • ${cleanTimeRange}`;
      s.repeatsTomorrow = false;
      s.scheduleBadge = `${durDays} Days from ${formatShortDateLabel(s.startDate)}`;
      s.countdownBadge = `Starts ${formatShortDateLabel(s.startDate)}`;
    }
  } else {
    s.repeatsTomorrow = durDays > 1 || s.dayCategory === 'tomorrow';
  }

  const room = liveRooms[s.sessionId];
  if (room) {
    const activeCount = (room.participants || []).filter((p) => p.online !== false && p.role !== 'trainer').length;
    s.joinedCount = activeCount;
  }

  return s;
}

const GENERIC_CLASS_TITLES = new Set([
  'live class session',
  'live institute class',
  'online class',
  'live class',
  'class session',
  'study material',
]);

function normalizeModuleTopic(rawValue) {
  const clean = String(rawValue || '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean || GENERIC_CLASS_TITLES.has(clean)) return '';

  if (
    /\b(web|website|html|css|javascript|react|mern|node|frontend|backend|fullstack|full stack|wordpress|php)\b/.test(
      clean
    )
  ) {
    return 'web-development';
  }
  if (/\b(smm|social media|instagram|facebook|reels|content creation)\b/.test(clean)) {
    return 'smm';
  }
  if (/\b(seo|search engine|backlink|keyword|analytics|search console)\b/.test(clean)) {
    return 'seo';
  }
  if (
    /\b(graphic|graphics|photoshop|illustrator|corel|coreldraw|canva|figma|ui ux|uiux|branding)\b/.test(
      clean
    )
  ) {
    return 'graphic-design';
  }
  if (/\b(video|editing|premiere|after effects|capcut|davinci|motion)\b/.test(clean)) {
    return 'video-editing';
  }
  if (/\b(ppc|ads|google ads|meta ads|performance marketing|media buying)\b/.test(clean)) {
    return 'performance-marketing';
  }
  if (/\b(portfolio|ai tools|chatgpt|automation|prompt)\b/.test(clean)) {
    return 'ai-tools';
  }
  return clean;
}

function getBatchRunningModules(batch) {
  if (!batch) return [];
  const running = [];
  if (Array.isArray(batch.modules)) {
    for (const m of batch.modules) {
      if (!m || !m.module_name) continue;
      if (String(m.status || '').trim().toLowerCase() === 'running') {
        running.push(String(m.module_name).trim());
      }
    }
  }
  if (batch.current_module) {
    const cm = String(batch.current_module).trim();
    if (cm && !running.some((r) => r.toLowerCase() === cm.toLowerCase())) {
      running.push(cm);
    }
  }
  return running;
}

function extractSessionModuleKey(session) {
  if (!session) return '';
  if (session.moduleName) {
    const k = normalizeModuleTopic(session.moduleName);
    if (k) return k;
  }
  if (session.title) {
    const k = normalizeModuleTopic(session.title);
    if (k) return k;
  }
  if (session.domain) {
    const d = String(session.domain).trim().toLowerCase();
    if (d && d !== 'marketing' && d !== 'general') {
      const k = normalizeModuleTopic(session.domain);
      if (k) return k;
    }
  }
  return '';
}

function filterSessionsForStudent(activeSessions = [], studentDoc = null, batches = []) {
  if (!studentDoc) return activeSessions;
  const matchedBatches = findStudentBatchEntries(studentDoc, batches);
  const onlineBatches = matchedBatches.filter(isBatchOnlineMode);
  if (onlineBatches.length === 0) return [];

  const onlineBatchIds = new Set(
    onlineBatches.map((b) => String(b.batch_id || b._id || '').trim().toUpperCase()).filter(Boolean)
  );
  const onlineBatchNames = new Set(
    onlineBatches.map((b) => String(b.batch_name || '').trim().toLowerCase()).filter(Boolean)
  );

  const activeModuleKeys = new Set();
  for (const b of onlineBatches) {
    for (const modName of getBatchRunningModules(b)) {
      const key = normalizeModuleTopic(modName);
      if (key) activeModuleKeys.add(key);
    }
  }

  return activeSessions.filter((s) => {
    const sBatchId = String(s.batchId || '').trim().toUpperCase();
    if (sBatchId && !onlineBatchIds.has(sBatchId)) {
      return false;
    }

    if (!sBatchId && s.batch) {
      const sBatchLower = String(s.batch).trim().toLowerCase();
      const mentionsKnownBatch = (batches || []).some((b) => {
        const bName = String(b?.batch_name || '').trim().toLowerCase();
        const bId = String(b?.batch_id || '').trim().toLowerCase();
        return (bName && sBatchLower === bName) || (bId && sBatchLower === bId);
      });
      if (mentionsKnownBatch && !onlineBatchNames.has(sBatchLower)) {
        return false;
      }
    }

    if (activeModuleKeys.size > 0) {
      const sModuleKey = extractSessionModuleKey(s);
      if (sModuleKey && !activeModuleKeys.has(sModuleKey)) {
        return false;
      }
    }

    return true;
  });
}

async function getActiveSessionsPayload(studentDoc = null, batches = []) {
  const rawList = isMongoConnected
    ? await Session.find().sort({ updatedAt: -1, createdAt: -1 }).lean()
    : [...memorySessions].sort(
      (a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0)
    );
  const todayKey = getLocalDateKey(0);
  const tomorrowKey = getLocalDateKey(1);

  const active = rawList
    .filter((doc) => doc && !DUMMY_SESSION_IDS.includes(doc.sessionId))
    .map((doc) => normalizeDynamicSession(doc, todayKey, tomorrowKey))
    .filter(Boolean);

  const scoped = studentDoc ? filterSessionsForStudent(active, studentDoc, batches) : active;
  const liveSession = scoped.find((s) => s.status === 'live') || null;
  const upcomingSessions = scoped.filter((s) => s.status === 'upcoming');
  return { liveSession, upcomingSessions, allActive: scoped };
}

async function initStore() {
  for (const acc of DEFAULT_ACCOUNTS) {
    const passwordHash = await bcrypt.hash(acc.plainPassword, 10);
    memoryUsers.push({
      _id: acc.instituteId,
      instituteId: acc.instituteId,
      name: acc.name,
      plainPassword: acc.plainPassword,
      passwordHash,
      role: acc.role,
      batch: acc.batch,
      specialization: acc.specialization || '',
      attendanceRate: acc.attendanceRate || 94,
    });
  }

  const mongoUri = process.env.MONGO_URI_OVERRIDE || process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/rizeworld_institute';
  const safeUri = mongoUri.replace(/:([^:@]+)@/, ':****@');
  try {
    await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 10000 });
    isMongoConnected = true;
    console.log('✅ Connected to MongoDB:', safeUri);

    for (const u of memoryUsers) {
      await User.findOneAndUpdate(
        { instituteId: u.instituteId },
        {
          instituteId: u.instituteId,
          name: u.name,
          passwordHash: u.passwordHash,
          role: u.role,
          batch: u.batch,
          specialization: u.specialization,
          attendanceRate: u.attendanceRate,
        },
        { upsert: true, new: true }
      );
    }

    if (DEFAULT_SESSIONS.length > 0) {
      for (const s of DEFAULT_SESSIONS) {
        await Session.findOneAndUpdate({ sessionId: s.sessionId }, s, {
          upsert: true,
          new: true,
        });
      }
    }

    await Session.deleteMany({ sessionId: { $in: DUMMY_SESSION_IDS } });
    await Note.deleteMany({ noteId: { $in: ['NOTE-101', 'NOTE-102', 'NOTE-103'] } });
    mongoose.connection.on('disconnected', () => {
      isMongoConnected = false;
      revocationSyncHealthy = false;
      ensureSecurityIndexes(false).catch(() => {});
    });
    mongoose.connection.on('error', () => {
      isMongoConnected = false;
      revocationSyncHealthy = false;
      ensureSecurityIndexes(false).catch(() => {});
    });
    mongoose.connection.on('reconnected', () => {
      isMongoConnected = true;
      revocationSyncHealthy = false;
      ensureSecurityIndexes(false).catch(() => {});
    });
    await ensureSecurityIndexes(isMongoConnected);
    startRoomRevocationSync();
    console.log('✅ Connected Accounts, Class Sessions & Clean Notes in MongoDB');
  } catch (err) {
    isMongoConnected = false;
    console.log('ℹ️ MongoDB connection failed (' + err.message + '); running with seeded in-memory MongoDB model store.');
  }

  const authMongoUri = process.env.AUTH_MONGO_URI_OVERRIDE || process.env.AUTH_MONGO_URI;
  if (authMongoUri) {
    const safeAuthUri = authMongoUri.replace(/:([^:@]+)@/, ':****@');
    try {
      authModels = await initAuthModels(authMongoUri);
      isAuthMongoConnected = true;
      const [stuCount, trnCount] = await Promise.all([
        authModels.ExternalStudent.countDocuments({ is_deleted: { $ne: true } }),
        countExternalTechers(),
      ]);
      console.log(`✅ Connected to Auth MongoDB: ${safeAuthUri} (students: ${stuCount}, trainers: ${trnCount})`);
    } catch (err) {
      isAuthMongoConnected = false;
      console.error('❌ Auth MongoDB connection failed:', err.message);
    }
  }
}

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    institute: 'RizeWorld Institute of AI & Digital Marketing',
    dbMode: isMongoConnected ? 'mongodb' : 'in-memory-fallback',
    authDbMode: isAuthMongoConnected ? 'mongodb' : 'disconnected',
    securityIndexesVerified: isSecurityIndexesVerified(),
    revocationSyncHealthy,
  });
});

// Client minimum version check for legacy APK update-required workflow
app.get('/api/app/version', (req, res) => {
  res.json({
    success: true,
    minAndroidVersionCode: 7,
    latestVersionCode: 7,
    latestVersionName: '1.6',
    downloadUrl: '/download',
  });
});

if (process.env.NODE_ENV === 'test' && process.env.ENABLE_GROUPA_FAULT_HOOK === '1') {
  app.post('/api/__test/sync-fault', async (req, res) => {
    const action = String(req.body?.action || '');
    if (action === 'break_sync') {
      revocationSyncHealthy = false;
      return res.json({ success: true, revocationSyncHealthy });
    }
    if (action === 'recover_sync') {
      const ok = await reconcileRoomRevocationsFromDb();
      return res.json({ success: ok, revocationSyncHealthy });
    }
    if (action === 'break_indexes') {
      await ensureSecurityIndexes(false);
      return res.json({ success: true, securityIndexesVerified: isSecurityIndexesVerified() });
    }
    if (action === 'recover_indexes') {
      const ok = await ensureSecurityIndexes(true);
      return res.json({ success: ok, securityIndexesVerified: isSecurityIndexesVerified() });
    }
    if (action === 'simulate_mongo_down') {
      isMongoConnected = false;
      return res.json({ success: true, isMongoConnected });
    }
    if (action === 'simulate_mongo_up') {
      isMongoConnected = true;
      return res.json({ success: true, isMongoConnected });
    }
    if (action === 'simulate_mongo_reconnect') {
      isMongoConnected = true;
      revocationSyncHealthy = false;
      await ensureSecurityIndexes(false);
      return res.json({
        success: true,
        isMongoConnected,
        securityIndexesVerified: isSecurityIndexesVerified(),
        revocationSyncHealthy,
      });
    }
    if (action === 'simulate_changestream_error') {
      if (roomRevocationChangeStream) {
        roomRevocationChangeStream.emit('error', new Error('Simulated invalid resume token'));
        return res.json({ success: true, triggered: true });
      }
      return res.json({ success: false, triggered: false });
    }
    if (action === 'arm_reconcile_barrier') {
      revocationSyncHealthy = false;
      testReconcileGate = {};
      testReconcileGate.started = new Promise((resolve) => { testReconcileGate.markStarted = resolve; });
      testReconcileGate.releasePromise = new Promise((resolve) => { testReconcileGate.release = resolve; });
      return res.json({ success: true, revocationSyncHealthy });
    }
    if (action === 'start_reconcile_async') {
      const donePromise = reconcileRoomRevocationsFromDb();
      if (testReconcileGate?.started) await testReconcileGate.started;
      testReconcileGate.donePromise = donePromise;
      return res.json({ success: true, pausedAtBarrier: true, revocationSyncHealthy });
    }
    if (action === 'release_reconcile_barrier') {
      if (testReconcileGate?.release) testReconcileGate.release();
      if (testReconcileGate?.donePromise) await testReconcileGate.donePromise;
      testReconcileGate = null;
      return res.json({ success: true, revocationSyncHealthy });
    }
    return res.status(400).json({ success: false });
  });
}

// Direct Android APK File Download for Physical Phone Testing (No-Cache so updated build always downloads)
const serveApkFile = (req, res) => {
  const apkPath = path.join(__dirname, '../android-app/RizeWorldLiveClass.apk');
  if (!fs.existsSync(apkPath)) {
    return res.status(404).send('APK file not found. Please build APK first.');
  }
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Content-Type', 'application/vnd.android.package-archive');
  res.setHeader('Content-Disposition', 'attachment; filename="RizeWorldLiveClass.apk"');
  return res.sendFile(apkPath);
};
app.get('/RizeWorldLiveClass.apk', serveApkFile);
app.get('/RizeWorldLiveClass_v1.1.apk', serveApkFile);
app.get('/RizeWorldLiveClass_v1.2.apk', serveApkFile);
app.get('/RizeWorldLiveClass_v1.3.apk', serveApkFile);

// Direct Windows PC Desktop App (.exe) Download (APK equivalent for Windows PC)
const servePcExeFile = (req, res) => {
  const exePath = path.join(__dirname, '../../pc-app/RizeWorldLiveClass.exe');
  if (!fs.existsSync(exePath)) {
    return res.status(404).send('PC executable not found. Please build RizeWorldLiveClass.exe first.');
  }
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Content-Type', 'application/octet-stream');
  res.setHeader('Content-Disposition', 'attachment; filename="RizeWorldLiveClass.exe"');
  return res.sendFile(exePath);
};
app.get('/RizeWorldLiveClass.exe', servePcExeFile);
app.get('/RizeWorldLiveClass_PC.exe', servePcExeFile);

// Mobile & PC Download Landing Page
app.get('/download', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Download RizeWorld Live Class (PC & Android)</title>
  <style>
    body {
      margin: 0;
      padding: 24px 16px;
      font-family: -apple-system, BlinkMacSystemFont, 'Poppins', sans-serif;
      background: #0f172a;
      color: #ffffff;
      display: flex;
      justify-content: center;
      align-items: center;
      min-height: 90vh;
    }
    .card {
      background: #ffffff;
      color: #0f172a;
      max-width: 440px;
      width: 100%;
      border-radius: 24px;
      padding: 28px 24px;
      box-shadow: 0 20px 50px rgba(0,0,0,0.4);
      text-align: center;
    }
    .badge {
      display: inline-block;
      background: #dcfce7;
      color: #166534;
      font-size: 11px;
      font-weight: 700;
      padding: 4px 12px;
      border-radius: 999px;
      margin-bottom: 12px;
    }
    h1 {
      font-size: 21px;
      margin: 0 0 6px 0;
      color: #0f172a;
    }
    p {
      font-size: 13px;
      color: #64748b;
      margin: 0 0 20px 0;
      line-height: 1.5;
    }
    .btn-pc {
      display: block;
      background: #0f172a;
      color: #ffffff;
      text-decoration: none;
      font-weight: 700;
      font-size: 15px;
      padding: 15px 20px;
      border-radius: 14px;
      box-shadow: 0 8px 20px rgba(15, 23, 42, 0.28);
      margin-bottom: 10px;
    }
    .btn-download {
      display: block;
      background: #005FE6;
      color: #ffffff;
      text-decoration: none;
      font-weight: 700;
      font-size: 15px;
      padding: 15px 20px;
      border-radius: 14px;
      box-shadow: 0 8px 20px rgba(0, 95, 230, 0.35);
      margin-bottom: 10px;
    }
    .btn-web {
      display: block;
      background: #eff6ff;
      color: #0066FF;
      text-decoration: none;
      font-weight: 700;
      font-size: 13px;
      padding: 12px 16px;
      border-radius: 12px;
      border: 1px solid #bfdbfe;
      margin-bottom: 18px;
    }
    .creds {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      padding: 12px;
      text-align: left;
      font-size: 12px;
    }
    .creds div {
      margin-bottom: 6px;
    }
    code {
      background: #e2e8f0;
      padding: 2px 6px;
      border-radius: 4px;
      font-weight: 700;
    }
  </style>
</head>
<body>
  <div class="card">
    <span class="badge">● PC &amp; Android Apps Ready</span>
    <h1>RizeWorld Live Class App</h1>
    <p>Institute of AI &amp; Digital Marketing<br/>Live Classroom, Whiteboard, Screen Share &amp; Timetable.</p>
    <a class="btn-pc" href="/RizeWorldLiveClass.exe" download="RizeWorldLiveClass.exe">
      💻 Download for Windows PC (.exe)
    </a>
    <a class="btn-download" href="/RizeWorldLiveClass.apk" download="RizeWorldLiveClass.apk">
      📱 Download for Android (.apk)
    </a>
    <a class="btn-web" href="/pc/">
      ▶ Open PC Web Portal in Browser
    </a>
    <div class="creds">
      <div style="font-weight:700;color:#334155;margin-bottom:8px;">Test Login Credentials:</div>
      <div>🎓 <b>Student ID:</b> <code>RW-STU-2026</code> | <b>Pass:</b> <code>rize12345</code></div>
      <div>👨‍🏫 <b>Trainer ID:</b> <code>RW-TRN-104</code> | <b>Pass:</b> <code>trainer123</code></div>
    </div>
  </div>
</body>
</html>`);
});

// Serve built React Desktop PC Web Portal at /pc/ (http://192.168.31.223:5001/pc/)
const webDistDir = path.join(__dirname, '../../web/dist');
app.get(/^\/pc$/, (req, res) => res.redirect(301, '/pc/'));
if (fs.existsSync(webDistDir)) {
  app.use(
    '/pc',
    express.static(webDistDir, {
      setHeaders: (res) => {
        res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
        res.set('Pragma', 'no-cache');
        res.set('Expires', '0');
      },
    })
  );
}

// Serve built React mobile frontend at root (http://192.168.31.20:5001/)
const distDir = path.join(__dirname, '../frontend/dist');
if (fs.existsSync(distDir)) {
  app.use(
    express.static(distDir, {
      setHeaders: (res) => {
        res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
        res.set('Pragma', 'no-cache');
        res.set('Expires', '0');
      },
    })
  );
}

// POST /api/auth/login
app.post('/api/auth/login', loginRateLimiter, async (req, res) => {
  try {
    const { instituteId, password, role } = req.body;

    if (!instituteId || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please enter both your RizeWorld ID and Password.',
      });
    }

    const rawId = String(instituteId).trim();
    const normalizedId = rawId.toUpperCase();

    // 1. Primary authentication against second Auth MongoDB (Student + Techer models)
    if (isAuthMongoConnected && authModels) {
      const batches = await authModels.ExternalBatch.find().lean().catch(() => []);

      if (!role || role === 'student') {
        const studentDoc = await findExternalStudentDoc(rawId);
        if (studentDoc) {
          const isMatch = await verifyPasswordFlexible(password, studentDoc.student_password);
          if (!isMatch) {
            return res.status(401).json({
              success: false,
              message: 'Incorrect student password. Please try again.',
            });
          }

          const formattedUser = formatExternalStudentUser(studentDoc, batches);
          if (!formattedUser.isOnlineStudent) {
            return res.status(403).json({
              success: false,
              code: 'ONLINE_BATCH_REQUIRED',
              message: getStudentOnlineRestrictionMessage(studentDoc, batches),
            });
          }
          const { token } = signAccessToken({
            id: formattedUser.id,
            instituteId: formattedUser.instituteId,
            role: 'student',
            name: formattedUser.name,
          });

          return res.json({
            success: true,
            message: `Welcome back, ${formattedUser.name}!`,
            token,
            user: formattedUser,
          });
        }

        if (role === 'student') {
          const maybeTrainer = await findExternalTecherDoc(rawId);
          if (maybeTrainer) {
            return res.status(403).json({
              success: false,
              message: `ID "${normalizedId}" is registered as a TRAINER, not a STUDENT. Please switch the role tab above.`,
            });
          }
          return res.status(401).json({
            success: false,
            message: `No student found with ID "${normalizedId}". Check your Student ID.`,
          });
        }
      }

      if (!role || role === 'trainer') {
        const techerDoc = await findExternalTecherDoc(rawId);
        if (techerDoc) {
          if (techerDoc.is_active === false) {
            return res.status(403).json({
              success: false,
              message: 'This trainer account is deactivated. Please contact RizeWorld admin.',
            });
          }

          const storedPassword =
            techerDoc.password || techerDoc.techer_password || techerDoc.passwordHash || '';
          const isMatch = await verifyPasswordFlexible(password, storedPassword);

          if (!isMatch) {
            return res.status(401).json({
              success: false,
              message: 'Incorrect trainer password. Please try again.',
            });
          }

          const formattedUser = formatExternalTecherUser(techerDoc, batches);
          const { token } = signAccessToken({
            id: formattedUser.id,
            instituteId: formattedUser.instituteId,
            role: 'trainer',
            name: formattedUser.name,
          });

          return res.json({
            success: true,
            message: `Welcome back, ${formattedUser.name}!`,
            token,
            user: formattedUser,
          });
        }

        const externalTecherCount = await countExternalTechers();
        if (externalTecherCount > 0 && role === 'trainer') {
          return res.status(401).json({
            success: false,
            message: `No trainer found with ID "${normalizedId}". Check your Trainer ID.`,
          });
        }
      }
    } else if (!role || role === 'student') {
      return res.status(503).json({
        success: false,
        code: 'ONLINE_BATCH_REQUIRED',
        message: 'Institute student verification database is connecting. Please try again in a moment.',
      });
    }

    // 2. Classroom User fallback lookup (strictly bcrypt-verified in MongoDB; no hardcoded password bypasses)
    if (!isMongoConnected) {
      return res.status(503).json({
        success: false,
        code: 'AUTH_VERIFICATION_UNAVAILABLE',
        message: 'Authentication database unavailable. Please try again in a moment.',
      });
    }

    const user = await User.findOne({ instituteId: normalizedId });
    if (!user) {
      return res.status(401).json({
        success: false,
        message: `No account found with ID "${normalizedId}". Check your Student/Trainer ID.`,
      });
    }

    if (role && user.role !== role) {
      return res.status(403).json({
        success: false,
        message: `ID "${normalizedId}" is registered as a ${user.role.toUpperCase()}, not a ${role.toUpperCase()}. Please switch the role tab above.`,
      });
    }

    if (user.role === 'student') {
      return res.status(403).json({
        success: false,
        code: 'ONLINE_BATCH_REQUIRED',
        message: 'Access denied: Only Online Batch students registered in RizeWorld Admin Panel can login.',
      });
    }

    const isBcryptMatch = await bcrypt.compare(String(password), String(user.passwordHash || ''));
    if (!isBcryptMatch) {
      return res.status(401).json({
        success: false,
        message: 'Incorrect password. Please try again.',
      });
    }

    const { token } = signAccessToken({
      id: user._id,
      instituteId: user.instituteId,
      role: user.role,
      name: user.name,
    });

    return res.json({
      success: true,
      message: `Welcome back, ${user.name}!`,
      token,
      user: {
        instituteId: user.instituteId,
        name: user.name,
        role: user.role,
        batch: user.batch,
        specialization: user.specialization,
        attendanceRate: user.attendanceRate,
        avatarUrl: user.avatarUrl || '',
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error during authentication.',
    });
  }
});

// POST /api/auth/logout - Persistent JWT revocation in MongoDB
app.post('/api/auth/logout', requireAuth, async (req, res) => {
  try {
    if (!isMongoConnected) {
      return res.status(503).json({ success: false, code: 'AUTH_VERIFICATION_UNAVAILABLE', message: 'Cannot persist logout right now.' });
    }
    const expMs = req.user.exp ? req.user.exp * 1000 : Date.now() + 4 * 60 * 60 * 1000;
    await RevokedToken.updateOne(
      { jti: req.user.jti },
      {
        $setOnInsert: {
          jti: req.user.jti,
          instituteId: req.user.instituteId,
          reason: 'logout',
          expiresAt: new Date(expMs),
        },
      },
      { upsert: true }
    );
    await disconnectParticipantEverywhere(null, req.user.instituteId, 'Your session was logged out.');
    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to revoke session.' });
  }
});

// POST /api/auth/stream-token - Short-lived (5m) scoped token for Socket.IO or /native-stream
app.post('/api/auth/stream-token', requireAuth, streamTokenRateLimiter, async (req, res) => {
  try {
    if (!isMongoConnected || !isSecurityIndexesVerified() || !revocationSyncHealthy) {
      return res.status(503).json({
        success: false,
        code: 'AUTH_VERIFICATION_UNAVAILABLE',
        message: 'Stream authorization unavailable. Please try again.',
      });
    }
    const sessionId = String(req.body?.sessionId || '').trim();
    const purpose = String(req.body?.purpose || 'socket_stream').trim();
    if (!sessionId) {
      return res.status(400).json({ success: false, code: 'SESSION_ID_REQUIRED', message: 'sessionId is required.' });
    }
    if (!['socket_stream', 'native_stream'].includes(purpose)) {
      return res.status(400).json({ success: false, code: 'INVALID_PURPOSE', message: 'Invalid stream token purpose.' });
    }
    if (purpose === 'native_stream' && req.user.role !== 'trainer') {
      return res.status(403).json({ success: false, code: 'FORBIDDEN_ROLE', message: 'Only trainers can open native stream channels.' });
    }

    if (sessionId !== 'DASHBOARD') {
      if (req.user.role === 'trainer') {
        const ownerCheck = await assertStrictTrainerSessionOwner(sessionId, req.user);
        if (!ownerCheck.ok) {
          return res.status(ownerCheck.status).json({ success: false, code: ownerCheck.code, message: ownerCheck.message });
        }
      } else {
        const access = await verifyStudentOnlineAccess(req.user.instituteId);
        if (!access.allowed) {
          return res.status(403).json({ success: false, code: 'ONLINE_BATCH_REQUIRED', message: access.reason });
        }
        const removed = await isParticipantRemovedPersistent(sessionId, req.user.instituteId, isMongoConnected);
        if (removed) {
          return res.status(403).json({
            success: false,
            code: 'REMOVED_FROM_CLASS',
            message: 'You were removed from this class by the trainer. Request join approval to re-enter.',
          });
        }
      }
    } else if (purpose !== 'socket_stream') {
      return res.status(400).json({ success: false, code: 'SESSION_ID_REQUIRED', message: 'Valid sessionId required for native stream.' });
    }

    const { token: streamToken } = signStreamToken({
      user: req.user,
      sessionId,
      purpose,
    });
    return res.json({ success: true, streamToken, expiresInSeconds: 300 });
  } catch (err) {
    if (err && err.code === 'AUTH_VERIFICATION_UNAVAILABLE') {
      return res.status(503).json({ success: false, code: 'AUTH_VERIFICATION_UNAVAILABLE', message: 'Authorization unavailable.' });
    }
    return res.status(500).json({ success: false, message: 'Could not issue stream token.' });
  }
});

// GET /api/auth/me - Fetch fresh Student or Trainer profile from second Auth MongoDB
app.get('/api/auth/me', requireAuth, async (req, res) => {
  try {
    const id = req.user.instituteId;
    const role = req.user.role;

    if (isAuthMongoConnected && authModels) {
      const batches = await authModels.ExternalBatch.find().lean().catch(() => []);
      if (role === 'student') {
        const studentDoc = await findExternalStudentDoc(id);
        if (studentDoc) {
          const formattedUser = formatExternalStudentUser(studentDoc, batches);
          if (!formattedUser.isOnlineStudent) {
            return res.status(403).json({
              success: false,
              code: 'ONLINE_BATCH_REQUIRED',
              message: getStudentOnlineRestrictionMessage(studentDoc, batches),
            });
          }
          return res.json({ success: true, user: formattedUser });
        }
        return res.status(403).json({
          success: false,
          code: 'ONLINE_BATCH_REQUIRED',
          message: 'Access denied: Only Online Batch students can access this portal.',
        });
      } else if (role === 'trainer') {
        const techerDoc = await findExternalTecherDoc(id);
        if (techerDoc && techerDoc.is_active !== false) {
          return res.json({ success: true, user: formatExternalTecherUser(techerDoc, batches) });
        }
      }
    } else if (role === 'student') {
      return res.status(503).json({
        success: false,
        code: 'ONLINE_BATCH_REQUIRED',
        message: 'Institute student verification database is connecting. Please try again.',
      });
    }

    if (isMongoConnected) {
      const user = await User.findOne({ instituteId: String(id || '').toUpperCase() }).lean();
      if (user) {
        return res.json({
          success: true,
          user: {
            instituteId: user.instituteId,
            name: user.name,
            role: user.role,
            batch: user.batch,
            specialization: user.specialization,
            attendanceRate: user.attendanceRate,
            avatarUrl: user.avatarUrl || '',
          },
        });
      }
    }

    return res.status(404).json({ success: false, message: 'User profile not found.' });
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Invalid or expired session token.' });
  }
});

// PUT /api/auth/avatar - Persist student or trainer profile photo in MongoDB
app.put('/api/auth/avatar', requireAuth, async (req, res) => {
  try {
    const id = req.user.instituteId;
    const role = req.user.role;
    const rawAvatar = typeof req.body?.avatarUrl === 'string' ? req.body.avatarUrl.trim() : '';
    const cleanAvatar = rawAvatar && !/avatar_boy\.png$/i.test(rawAvatar) ? rawAvatar : '';

    if (cleanAvatar && !/^(https?:\/\/|data:image\/)/i.test(cleanAvatar)) {
      return res.status(400).json({ success: false, message: 'Invalid image format.' });
    }

    if (isAuthMongoConnected && authModels) {
      const regex = new RegExp(`^${escapeRegex(id)}$`, 'i');
      const batches = await authModels.ExternalBatch.find().lean().catch(() => []);

      if (role === 'student') {
        const updatedStudent = await authModels.ExternalStudent.findOneAndUpdate(
          { is_deleted: { $ne: true }, $or: [{ student_ID: regex }, { email: regex }] },
          { $set: { avatarUrl: cleanAvatar, profile_pic: cleanAvatar, updatedAt: new Date() } },
          { new: true }
        ).lean();

        if (updatedStudent) {
          return res.json({
            success: true,
            avatarUrl: cleanAvatar,
            user: formatExternalStudentUser(updatedStudent, batches),
          });
        }
      } else if (role === 'trainer') {
        const query = { $or: [{ techer_ID: regex }, { email: regex }] };
        let updatedTecher = await authModels.ExternalTecher.findOneAndUpdate(
          query,
          { $set: { avatarUrl: cleanAvatar, profile_pic: cleanAvatar, updated_at: new Date() } },
          { new: true }
        ).lean();
        if (!updatedTecher) {
          updatedTecher = await authModels.ExternalTecherPlural.findOneAndUpdate(
            query,
            { $set: { avatarUrl: cleanAvatar, profile_pic: cleanAvatar, updated_at: new Date() } },
            { new: true }
          ).lean();
        }
        if (updatedTecher) {
          return res.json({
            success: true,
            avatarUrl: cleanAvatar,
            user: formatExternalTecherUser(updatedTecher, batches),
          });
        }
      }
    }

    if (isMongoConnected) {
      const updatedUser = await User.findOneAndUpdate(
        { instituteId: id.toUpperCase() },
        { $set: { avatarUrl: cleanAvatar } },
        { new: true }
      ).lean();
      if (updatedUser) {
        return res.json({
          success: true,
          avatarUrl: cleanAvatar,
          user: {
            instituteId: updatedUser.instituteId,
            name: updatedUser.name,
            role: updatedUser.role,
            batch: updatedUser.batch,
            specialization: updatedUser.specialization,
            attendanceRate: updatedUser.attendanceRate,
            avatarUrl: updatedUser.avatarUrl || '',
          },
        });
      }
    } else {
      const memUser = memoryUsers.find((u) => String(u.instituteId || '').toUpperCase() === id.toUpperCase());
      if (memUser) {
        memUser.avatarUrl = cleanAvatar;
        return res.json({
          success: true,
          avatarUrl: cleanAvatar,
          user: {
            instituteId: memUser.instituteId,
            name: memUser.name,
            role: memUser.role,
            batch: memUser.batch,
            specialization: memUser.specialization,
            attendanceRate: memUser.attendanceRate,
            avatarUrl: cleanAvatar,
          },
        });
      }
    }

    return res.status(404).json({ success: false, message: 'User account not found.' });
  } catch (err) {
    console.error('Update avatar error:', err);
    return res.status(401).json({ success: false, message: 'Failed to update profile photo.' });
  }
});

// GET /api/students - Non-secret active student roster from second Auth MongoDB (Trainer-only)
app.get('/api/students', requireAuth, requireRole('trainer'), async (req, res) => {
  try {
    if (!isAuthMongoConnected || !authModels) {
      return res.json({ success: true, students: [] });
    }
    const [docs, batches] = await Promise.all([
      authModels.ExternalStudent.find({ is_deleted: { $ne: true } }).lean(),
      authModels.ExternalBatch.find().lean().catch(() => []),
    ]);
    return res.json({
      success: true,
      students: docs.map((d) => {
        const u = formatExternalStudentUser(d, batches);
        return {
          id: u.id,
          instituteId: u.instituteId,
          name: u.name,
          role: u.role,
          batch: u.batch,
          batchId: u.batchId,
          isOnlineStudent: u.isOnlineStudent,
          attendanceRate: u.attendanceRate,
          avatarUrl: u.avatarUrl,
        };
      }),
    });
  } catch (err) {
    console.error('Fetch students error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load students.' });
  }
});

// GET /api/trainers - Active faculty roster (Trainer-only)
app.get('/api/trainers', requireAuth, requireRole('trainer'), async (req, res) => {
  try {
    if (isAuthMongoConnected && authModels) {
      const [docs1, docs2, batches] = await Promise.all([
        authModels.ExternalTecher.find({ is_active: { $ne: false } }).lean(),
        authModels.ExternalTecherPlural.find({ is_active: { $ne: false } }).lean(),
        authModels.ExternalBatch.find().lean().catch(() => []),
      ]);
      const merged = [...docs1, ...docs2];
      if (merged.length > 0) {
        return res.json({
          success: true,
          trainers: merged.map((d) => formatExternalTecherUser(d, batches)),
        });
      }
    }

    const fallbackUsers = isMongoConnected
      ? await User.find({ role: 'trainer' }).lean()
      : memoryUsers.filter((u) => u.role === 'trainer');
    return res.json({
      success: true,
      trainers: fallbackUsers.map((u) => ({
        instituteId: u.instituteId,
        name: u.name,
        role: 'trainer',
        specialization: u.specialization || 'AI & Digital Marketing',
        batch: u.batch || 'AI & Digital Marketing',
        phone: '',
        email: '',
        address: '',
      })),
    });
  } catch (err) {
    console.error('Fetch trainers error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load trainers.' });
  }
});

// GET /api/batches - Active institute batches & modules (Trainer-only)
app.get('/api/batches', requireAuth, requireRole('trainer'), async (req, res) => {
  try {
    if (!isAuthMongoConnected || !authModels) {
      return res.json({ success: true, batches: [] });
    }
    const docs = await authModels.ExternalBatch.find().lean().catch(() => []);
    const formatted = (docs || [])
      .filter((b) => {
        const st = String(b?.status || '').trim().toLowerCase();
        return st !== 'cancelled' && st !== 'deleted' && st !== 'archived';
      })
      .map((b) => {
        const runningMods = getBatchRunningModules(b);
        return {
          batchId: String(b.batch_id || b._id || '').trim(),
          batchName: b.batch_name || b.batch_id || 'Institute Batch',
          courseName: b.course_name || '',
          mode: b.mode || 'Offline',
          isOnline: isBatchOnlineMode(b),
          status: b.status || '',
          trainerName: b.trainer_name || '',
          currentModule: b.current_module || runningMods[0] || '',
          modules: (Array.isArray(b.modules) ? b.modules : [])
            .filter((m) => m && m.module_name)
            .map((m) => ({
              name: String(m.module_name).trim(),
              trainerName: m.trainer_name || '',
              status: m.status || '',
            })),
          studentCount: Array.isArray(b.students) ? b.students.length : 0,
        };
      })
      .sort((a, b) => Number(b.isOnline) - Number(a.isOnline));

    return res.json({ success: true, batches: formatted });
  } catch (err) {
    console.error('Fetch batches error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load batches.' });
  }
});

// GET /api/sessions - Get current running live session and active recurring upcoming sessions (Authenticated)
app.get('/api/sessions', requireAuth, async (req, res) => {
  try {
    // Students are always scoped to their own verified instituteId
    const cleanStudentId =
      req.user.role === 'student'
        ? req.user.instituteId
        : String(req.query?.studentId || '').trim();
    if (cleanStudentId) {
      if (!isAuthMongoConnected || !authModels) {
        return res.json({
          success: true,
          liveSession: null,
          upcomingSessions: [],
          filteredForStudent: true,
        });
      }
      const [studentDoc, batches] = await Promise.all([
        findExternalStudentDoc(cleanStudentId),
        authModels.ExternalBatch.find().lean().catch(() => []),
      ]);
      if (!studentDoc) {
        return res.json({
          success: true,
          liveSession: null,
          upcomingSessions: [],
          filteredForStudent: true,
        });
      }
      const { liveSession, upcomingSessions } = await getActiveSessionsPayload(studentDoc, batches);
      const matchedOnline = findStudentBatchEntries(studentDoc, batches).filter(isBatchOnlineMode);
      return res.json({
        success: true,
        liveSession,
        upcomingSessions,
        filteredForStudent: true,
        activeBatches: matchedOnline.map((b) => ({
          batchId: b.batch_id || '',
          batchName: b.batch_name || '',
          runningModules: getBatchRunningModules(b),
        })),
      });
    }

    const { liveSession, upcomingSessions } = await getActiveSessionsPayload();

    return res.json({
      success: true,
      liveSession,
      upcomingSessions,
    });
  } catch (err) {
    console.error('Fetch sessions error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to load class sessions.',
    });
  }
});

// PUT /api/sessions/:sessionId/reschedule (Strict Trainer Owner)
app.put('/api/sessions/:sessionId/reschedule', requireAuth, requireRole('trainer'), async (req, res) => {
  try {
    const { sessionId } = req.params;
    const ownerCheck = await assertStrictTrainerSessionOwner(sessionId, req.user);
    if (!ownerCheck.ok) {
      return res.status(ownerCheck.status).json({ success: false, code: ownerCheck.code, message: ownerCheck.message });
    }
    const {
      title,
      trainerId,
      trainerName,
      trainerAvatar,
      batchId,
      batch,
      moduleName,
      domain,
      timeSlot,
      dayCategory,
      countdownBadge,
      reason,
      durationDays,
      dailyStartTime,
      dailyEndTime,
      dailyTimeRange,
      bannerImage,
    } = req.body;

    const cleanTitle = typeof title === 'string' ? title.trim() : '';
    const cleanBatchId = typeof batchId === 'string' ? batchId.trim() : undefined;
    const cleanBatch = typeof batch === 'string' ? batch.trim() : undefined;
    const cleanModuleName = typeof moduleName === 'string' ? moduleName.trim() : undefined;
    const cleanDomain = typeof domain === 'string' ? domain.trim() : undefined;

    const cleanRange =
      dailyTimeRange ||
      String(timeSlot || '')
        .replace(/^(Today|Tomorrow|Daily)\s*•\s*/i, '')
        .trim();

    let dateUpdates = {};
    if (durationDays || dayCategory) {
      const existing = isMongoConnected
        ? await Session.findOne({ sessionId }).lean()
        : memorySessions.find((s) => s.sessionId === sessionId);
      const nextDays = Math.max(1, Number(durationDays || existing?.durationDays || 30));
      const baseStart =
        dayCategory === 'tomorrow'
          ? getLocalDateKey(1)
          : dayCategory === 'today'
            ? getLocalDateKey(0)
            : existing?.startDate || getLocalDateKey(0);
      dateUpdates = {
        startDate: baseStart,
        endDate: addDaysToDateKey(baseStart, nextDays - 1),
        durationDays: nextDays,
        isRecurring: nextDays > 1,
      };
    }

    let target = null;
    if (isMongoConnected) {
      target = await Session.findOneAndUpdate(
        { sessionId },
        {
          ...(cleanTitle && { title: cleanTitle }),
          ...(trainerId && { trainerId }),
          ...(trainerName && { trainerName }),
          ...(typeof trainerAvatar === 'string' && trainerAvatar && { trainerAvatar }),
          ...(cleanBatchId !== undefined && { batchId: cleanBatchId }),
          ...(cleanBatch && { batch: cleanBatch }),
          ...(cleanModuleName !== undefined && { moduleName: cleanModuleName }),
          ...(cleanDomain && { domain: cleanDomain }),
          ...(timeSlot && { timeSlot }),
          ...(dayCategory && { dayCategory }),
          ...(countdownBadge && { countdownBadge }),
          ...(dailyStartTime && { dailyStartTime }),
          ...(dailyEndTime && { dailyEndTime }),
          ...(cleanRange && { dailyTimeRange: cleanRange }),
          ...(reason && { notice: reason }),
          ...(typeof bannerImage === 'string' && { bannerImage }),
          ...dateUpdates,
        },
        { new: true }
      );
    } else {
      target = memorySessions.find((s) => s.sessionId === sessionId);
      if (target) {
        if (cleanTitle) target.title = cleanTitle;
        if (trainerId) target.trainerId = trainerId;
        if (trainerName) target.trainerName = trainerName;
        if (trainerAvatar) target.trainerAvatar = trainerAvatar;
        if (cleanBatchId !== undefined) target.batchId = cleanBatchId;
        if (cleanBatch) target.batch = cleanBatch;
        if (cleanModuleName !== undefined) target.moduleName = cleanModuleName;
        if (cleanDomain) target.domain = cleanDomain;
        if (timeSlot) target.timeSlot = timeSlot;
        if (dayCategory) target.dayCategory = dayCategory;
        if (countdownBadge) target.countdownBadge = countdownBadge;
        if (dailyStartTime) target.dailyStartTime = dailyStartTime;
        if (dailyEndTime) target.dailyEndTime = dailyEndTime;
        if (cleanRange) target.dailyTimeRange = cleanRange;
        if (reason) target.notice = reason;
        if (typeof bannerImage === 'string') target.bannerImage = bannerImage;
        Object.assign(target, dateUpdates);
      }
    }

    if (!target) {
      return res.status(404).json({ success: false, message: 'Session not found to reschedule' });
    }

    const { liveSession, upcomingSessions } = await getActiveSessionsPayload();
    const normalizedTarget =
      normalizeDynamicSession(target, getLocalDateKey(0), getLocalDateKey(1)) || target;
    io.emit('sessions_updated', {
      liveSession,
      upcomingSessions,
      updatedSession: normalizedTarget,
    });

    return res.json({
      success: true,
      message: `Class timing updated to ${normalizedTarget.timeSlot}`,
      session: normalizedTarget,
    });
  } catch (err) {
    console.error('Reschedule error:', err);
    return res.status(500).json({ success: false, message: 'Failed to reschedule class' });
  }
});

function resetLiveRoomOnEnd(sessionId) {
  const rId = sessionId || 'SES-LIVE-101';
  const targets = new Set([rId]);
  if (rId !== 'SES-LIVE-101' && liveRooms['SES-LIVE-101']) {
    targets.add('SES-LIVE-101');
  }
  targets.forEach((id) => {
    const room = liveRooms[id];
    if (!room) return;
    room.approvedStudents = {};
    room.rejectedStudents = {};
    room.mutedStudents = {};
    room.removedStudents = {};
    room.pendingRequests = [];
    room.participants = [];
    room.raisedHands = {};
    room.isScreenSharing = false;
    room.latestScreenFrame = null;
    room.screenPresenterId = '';
    room.screenPresenterName = '';
    room.screenPresenterRole = '';
    room.trainerCameraOn = false;
    room.latestTrainerVideoFrame = null;
    room.mode = 'video';
    room.liveStudentCount = 0;
    broadcastPendingRequests(id);
    io.to(id).emit('class_ended', {
      roomId: id,
      message: 'The trainer has ended this live class.',
    });
  });
}

// POST /api/sessions/:sessionId/toggle-live (Strict Trainer Owner)
app.post('/api/sessions/:sessionId/toggle-live', requireAuth, requireRole('trainer'), async (req, res) => {
  try {
    const { sessionId } = req.params;
    const ownerCheck = await assertStrictTrainerSessionOwner(sessionId, req.user);
    if (!ownerCheck.ok) {
      return res.status(ownerCheck.status).json({ success: false, code: ownerCheck.code, message: ownerCheck.message });
    }
    const {
      startLive,
      title,
      trainerId,
      trainerName,
      trainerAvatar,
      batchId,
      batch,
      moduleName,
      domain,
      dayCategory,
      timeSlot,
      roomCode,
      avatar,
    } = req.body || {};

    let target = null;
    if (isMongoConnected) {
      if (startLive) {
        // Return any other currently-live scheduled class back to 'upcoming' (not 'completed'!)
        await Session.updateMany(
          { sessionId: { $ne: sessionId }, status: 'live' },
          { status: 'upcoming', countdownBadge: 'Scheduled', startedAgo: '' }
        );
      }
      target = await Session.findOne({ sessionId });
      if (target) {
        if (startLive) {
          target.status = 'live';
          target.countdownBadge = 'LIVE NOW';
          target.startedAgo = 'Live Now';
          if (title) target.title = title;
          if (batchId) target.batchId = batchId;
          if (batch) target.batch = batch;
          if (moduleName) target.moduleName = moduleName;
          if (domain) target.domain = domain;
          await target.save();
        } else if (sessionId === 'SES-LIVE-101' && !target.startDate) {
          await Session.deleteOne({ sessionId });
        } else {
          // Keep scheduled class alive in timetable so trainer can re-enter anytime & daily repeat continues!
          target.status = 'upcoming';
          target.countdownBadge = 'Scheduled';
          target.startedAgo = '';
          await target.save();
        }
      } else if (startLive) {
        const todayKey = getLocalDateKey(0);
        target = await Session.create({
          sessionId,
          title: title || 'Live Class Session',
          trainerId: trainerId || 'TR-101',
          trainerName: trainerName || 'Faculty Mentor',
          trainerAvatar: trainerAvatar || '/assets/trainer_avatar.jpg',
          batchId: batchId || '',
          batch: batch || 'Online Live Batch',
          moduleName: moduleName || '',
          domain: domain || 'Marketing',
          status: 'live',
          dayCategory: dayCategory || 'today',
          timeSlot: timeSlot || 'Today • Live Now',
          countdownBadge: 'LIVE NOW',
          startedAgo: 'Live Now',
          joinedCount: 0,
          roomCode: roomCode || 'RW-LIVE-101',
          avatar: avatar || trainerAvatar || '/assets/trainer_avatar.jpg',
          startDate: sessionId === 'SES-LIVE-101' ? '' : todayKey,
          endDate: sessionId === 'SES-LIVE-101' ? '' : todayKey,
          durationDays: 1,
          isRecurring: false,
        });
      }
    } else {
      if (startLive) {
        memorySessions.forEach((s) => {
          if (s.sessionId !== sessionId && s.status === 'live') {
            s.status = 'upcoming';
            s.countdownBadge = 'Scheduled';
          }
        });
      }
      target = memorySessions.find((s) => s.sessionId === sessionId);
      if (target) {
        target.status = startLive ? 'live' : 'upcoming';
        target.countdownBadge = startLive ? 'LIVE NOW' : 'Scheduled';
      }
    }

    if (!target) {
      return res.status(404).json({ success: false, message: 'Session not found' });
    }

    if (!startLive) {
      resetLiveRoomOnEnd(sessionId);
    }

    const { liveSession, upcomingSessions } = await getActiveSessionsPayload();
    const normalizedTarget =
      normalizeDynamicSession(target, getLocalDateKey(0), getLocalDateKey(1)) || target;
    io.emit('sessions_updated', {
      liveSession,
      upcomingSessions,
      updatedSession: normalizedTarget,
    });

    return res.json({
      success: true,
      message: startLive ? 'Broadcast started! Students can now join.' : 'Live stream paused; class schedule remains active.',
      session: normalizedTarget,
    });
  } catch (err) {
    console.error('Toggle live error:', err);
    return res.status(500).json({ success: false, message: 'Failed to toggle live session' });
  }
});

// POST /api/sessions/create - Supports 1-day or multi-day daily recurring schedules (Trainer-only; server forces trainerId)
app.post('/api/sessions/create', requireAuth, requireRole('trainer'), async (req, res) => {
  try {
    const {
      sessionId,
      title,
      trainerAvatar,
      batchId,
      batch,
      moduleName,
      domain,
      timeSlot,
      dayCategory,
      countdownBadge,
      roomCode,
      avatar,
      bannerImage,
      durationDays,
      dailyStartTime,
      dailyEndTime,
      dailyTimeRange,
    } = req.body;

    const repeatDays = Math.max(1, Math.min(365, Number(durationDays) || 30));
    const startOffset = dayCategory === 'tomorrow' ? 1 : 0;
    const startDate = getLocalDateKey(startOffset);
    const endDate = addDaysToDateKey(startDate, repeatDays - 1);
    const cleanRange =
      dailyTimeRange ||
      String(timeSlot || 'Today • 04:00 PM – 05:30 PM')
        .replace(/^(Today|Tomorrow|Daily)\s*•\s*/i, '')
        .trim();

    const newSession = {
      sessionId: sessionId || `SES-SCH-${Date.now()}`,
      title: title || 'Live Institute Class',
      trainerId: normId(req.user.instituteId),
      trainerName: req.user.name || 'Faculty Mentor',
      trainerAvatar: trainerAvatar || '/assets/trainer_avatar.jpg',
      batchId: batchId || '',
      batch: batch || domain || 'Online Live Batch',
      moduleName: moduleName || '',
      domain: domain || moduleName || 'Marketing',
      status: 'upcoming',
      dayCategory: dayCategory || 'today',
      timeSlot: timeSlot || `${dayCategory === 'tomorrow' ? 'Tomorrow' : 'Today'} • ${cleanRange}`,
      countdownBadge: countdownBadge || (dayCategory === 'tomorrow' ? 'Tomorrow' : 'Scheduled'),
      joinedCount: 0,
      roomCode: roomCode || `RW-LIVE-${Math.floor(100 + Math.random() * 900)}`,
      avatar: avatar || trainerAvatar || '/assets/trainer_avatar.jpg',
      bannerImage: typeof bannerImage === 'string' ? bannerImage : '',
      startDate,
      endDate,
      durationDays: repeatDays,
      dailyStartTime: dailyStartTime || '',
      dailyEndTime: dailyEndTime || '',
      dailyTimeRange: cleanRange,
      isRecurring: repeatDays > 1,
    };

    if (isMongoConnected) {
      await Session.create(newSession);
    } else {
      memorySessions.unshift(newSession);
    }

    const { liveSession, upcomingSessions } = await getActiveSessionsPayload();
    const normalizedNew =
      normalizeDynamicSession(newSession, getLocalDateKey(0), getLocalDateKey(1)) || newSession;
    io.emit('sessions_updated', {
      liveSession,
      upcomingSessions,
      updatedSession: normalizedNew,
    });

    return res.json({
      success: true,
      message:
        repeatDays > 1
          ? `Class scheduled daily for ${repeatDays} days (${startDate} to ${endDate}).`
          : 'New session scheduled and published to student timetables.',
      session: normalizedNew,
    });
  } catch (err) {
    console.error('Create session error:', err);
    return res.status(500).json({ success: false, message: 'Failed to create new session' });
  }
});

// DELETE /api/sessions/:sessionId (Strict Trainer Owner)
app.delete('/api/sessions/:sessionId', requireAuth, requireRole('trainer'), async (req, res) => {
  try {
    const { sessionId } = req.params;
    const ownerCheck = await assertStrictTrainerSessionOwner(sessionId, req.user);
    if (!ownerCheck.ok) {
      return res.status(ownerCheck.status).json({ success: false, code: ownerCheck.code, message: ownerCheck.message });
    }
    if (isMongoConnected) {
      await Session.deleteOne({ sessionId });
    } else {
      memorySessions = memorySessions.filter((s) => s.sessionId !== sessionId);
    }

    const { liveSession, upcomingSessions } = await getActiveSessionsPayload();
    io.emit('sessions_updated', {
      liveSession,
      upcomingSessions,
    });

    return res.json({ success: true, message: 'Scheduled session removed.' });
  } catch (err) {
    console.error('Delete session error:', err);
    return res.status(500).json({ success: false, message: 'Failed to delete session' });
  }
});

// POST /api/sessions/:sessionId/mode - Guaranteed HTTP mode switch (Strict Trainer Owner)
app.post('/api/sessions/:sessionId/mode', requireAuth, requireRole('trainer'), async (req, res) => {
  const { sessionId } = req.params;
  const ownerCheck = await assertStrictTrainerSessionOwner(sessionId, req.user);
  if (!ownerCheck.ok) {
    return res.status(ownerCheck.status).json({ success: false, code: ownerCheck.code, message: ownerCheck.message });
  }
  const { mode } = req.body || {};
  if (!mode) return res.status(400).json({ success: false, message: 'Mode is required' });
  const room = getOrCreateLiveRoom(sessionId);
  room.mode = mode;
  io.to(sessionId).emit('mode_switched', { mode });
  return res.json({ success: true, mode });
});

function getLatestScreenFrameDataUrl(room) {
  if (!room || !room.isScreenSharing) return null;
  if (room.latestScreenFrame) return room.latestScreenFrame;
  if (room.latestScreenJpegBuf) {
    room.latestScreenFrame = `data:image/jpeg;base64,${room.latestScreenJpegBuf.toString('base64')}`;
    return room.latestScreenFrame;
  }
  return null;
}

function findActiveScreenRoom(sessionId) {
  const direct = getOrCreateLiveRoom(sessionId);
  if (direct.isScreenSharing && (direct.latestScreenFrame || direct.latestScreenJpegBuf)) {
    return direct;
  }
  for (const key of Object.keys(liveRooms)) {
    const r = liveRooms[key];
    if (r && r.isScreenSharing && (r.latestScreenFrame || r.latestScreenJpegBuf)) {
      return r;
    }
  }
  return direct;
}

const activeNativeStreams = new Map(); // connectionId -> { socket, userId, participantId, sessionId, channel, connectedAt }
const authoritativeRevocations = new Map(); // normId(sessionId) -> Set<normId(participantId)>
let revocationSyncHealthy = false;
let roomRevocationChangeStream = null;
let roomRevocationResumeToken = null;
let revocationSyncQueue = Promise.resolve();
let testReconcileGate = null;

function enqueueRevocationSync(taskFn) {
  revocationSyncQueue = revocationSyncQueue
    .then(() => taskFn())
    .catch((err) => {
      revocationSyncHealthy = false;
      console.error('❌ Serialized revocation sync error:', err?.message || err);
      return false;
    });
  return revocationSyncQueue;
}

async function applyAuthoritativeRevocationSnapshot() {
  if (!isMongoConnected || !isSecurityIndexesVerified()) {
    revocationSyncHealthy = false;
    return false;
  }
  try {
    const docs = await RoomRevocation.find({}).lean();
    if (testReconcileGate && testReconcileGate.releasePromise) {
      if (testReconcileGate.markStarted) testReconcileGate.markStarted();
      await testReconcileGate.releasePromise;
    }
    if (!isMongoConnected || !isSecurityIndexesVerified()) {
      revocationSyncHealthy = false;
      return false;
    }
    const nextBySession = new Map();
    for (const doc of docs) {
      const sKey = normId(doc.sessionId);
      const pKey = normId(doc.participantId);
      if (!sKey || !pKey) continue;
      if (!nextBySession.has(sKey)) nextBySession.set(sKey, new Set());
      nextBySession.get(sKey).add(pKey);
    }

    authoritativeRevocations.clear();
    for (const [sKey, set] of nextBySession.entries()) {
      authoritativeRevocations.set(sKey, set);
    }

    for (const rId of Object.keys(liveRooms)) {
      const room = liveRooms[rId];
      if (!room) continue;
      const activeSet = nextBySession.get(normId(rId)) || new Set();
      if (!room.removedStudents) room.removedStudents = {};

      // Clear re-approved students whose RoomRevocation record was deleted on another worker
      for (const existingPid of Object.keys(room.removedStudents)) {
        if (!activeSet.has(normId(existingPid))) {
          delete room.removedStudents[existingPid];
        }
      }

      // Enforce active revocations
      for (const pKey of activeSet) {
        room.removedStudents[pKey] = true;
        delete room.approvedStudents[pKey];
        await disconnectParticipantEverywhere(rId, pKey, 'You have been removed from the live class by the trainer.');
      }

      // Sync approvedStudentIds from Session so re-approvals on another worker take effect locally
      const sessDoc = await Session.collection.findOne({ sessionId: rId }, { projection: { approvedStudentIds: 1 } }).catch(() => null);
      if (sessDoc && Array.isArray(sessDoc.approvedStudentIds)) {
        for (const apId of sessDoc.approvedStudentIds) {
          const apKey = normId(apId);
          if (apKey && !activeSet.has(apKey)) {
            room.approvedStudents[apKey] = true;
          }
        }
      }
    }

    revocationSyncHealthy = true;
    return true;
  } catch (err) {
    revocationSyncHealthy = false;
    console.error('❌ RoomRevocation reconciliation error:', err.message);
    return false;
  }
}

function reconcileRoomRevocationsFromDb() {
  return enqueueRevocationSync(() => applyAuthoritativeRevocationSnapshot());
}

function startRoomRevocationSync() {
  reconcileRoomRevocationsFromDb();
  const watchStream = () => {
    if (!isMongoConnected) return;
    try {
      const opts = roomRevocationResumeToken ? { resumeAfter: roomRevocationResumeToken } : {};
      roomRevocationChangeStream = RoomRevocation.watch([], opts);
      roomRevocationChangeStream.on('change', (change) => {
        if (change && change._id) roomRevocationResumeToken = change._id;
        enqueueRevocationSync(async () => {
          if (change.operationType === 'delete' || change.operationType === 'invalidate') {
            if (change.operationType === 'invalidate') {
              revocationSyncHealthy = false;
              roomRevocationResumeToken = null;
            }
            return applyAuthoritativeRevocationSnapshot();
          }
          if (change.operationType === 'insert' || change.operationType === 'replace' || change.operationType === 'update') {
            const doc = change.fullDocument;
            if (doc?.sessionId && doc?.participantId) {
              const sKey = normId(doc.sessionId);
              const pKey = normId(doc.participantId);
              if (!authoritativeRevocations.has(sKey)) authoritativeRevocations.set(sKey, new Set());
              authoritativeRevocations.get(sKey).add(pKey);
              const room = getOrCreateLiveRoom(doc.sessionId);
              if (!room.removedStudents) room.removedStudents = {};
              room.removedStudents[pKey] = true;
              delete room.approvedStudents[pKey];
              await disconnectParticipantEverywhere(
                doc.sessionId,
                pKey,
                'You have been removed from the live class by the trainer.'
              );
            }
          }
          return true;
        });
      });
      roomRevocationChangeStream.on('error', async () => {
        revocationSyncHealthy = false;
        roomRevocationResumeToken = null;
        try { await roomRevocationChangeStream.close(); } catch (_) {}
        await reconcileRoomRevocationsFromDb();
        setTimeout(watchStream, 5000);
      });
    } catch (_) {
      // Standalone MongoDB without replica set: rely on serialized 5s heartbeat reconciliation
    }
  };
  watchStream();
  setInterval(() => {
    if (isMongoConnected) reconcileRoomRevocationsFromDb();
  }, 5000);
}

async function disconnectParticipantEverywhere(sessionId, participantId, message) {
  const pKey = normId(participantId);
  const sKey = sessionId ? normId(sessionId) : null;
  if (!pKey) return;

  for (const [connId, entry] of activeNativeStreams.entries()) {
    if (entry.participantId === pKey && (!sKey || normId(entry.sessionId) === sKey)) {
      activeNativeStreams.delete(connId);
      try { entry.socket.destroy(); } catch (_) {}
      await releaseStreamSlot({
        participantId: entry.participantId,
        sessionId: entry.sessionId,
        channel: entry.channel,
        connectionId: connId,
        isMongoConnected,
      });
    }
  }

  for (const [, sock] of io.sockets.sockets.entries()) {
    const uKey = normId(sock.data?.user?.instituteId || sock.user?.instituteId);
    const sockRoom = normId(sock.roomId || sock.data?.streamSessionId);
    if (uKey === pKey && (!sKey || sockRoom === sKey)) {
      try {
        sock.emit('removed_from_class', { roomId: sessionId || sock.roomId, studentId: pKey, message });
      } catch (_) {}
      try { sock.disconnect(true); } catch (_) {}
    }
  }

  for (const [, vSock] of voiceNs.sockets.entries()) {
    const uKey = normId(vSock.data?.user?.instituteId || vSock.instituteId);
    const sockRoom = normId(vSock.roomId || vSock.data?.streamSessionId);
    if (uKey === pKey && (!sKey || sockRoom === sKey)) {
      try { vSock.disconnect(true); } catch (_) {}
    }
  }
}

async function assertSessionReadAccess(sessionId, reqUser) {
  if (!isMongoConnected || !isSecurityIndexesVerified() || !revocationSyncHealthy) {
    return { ok: false, status: 503, code: 'AUTH_VERIFICATION_UNAVAILABLE', message: 'Authorization unavailable.' };
  }
  const cleanId = String(sessionId || '').trim();
  if (!cleanId) {
    return { ok: false, status: 400, code: 'SESSION_ID_REQUIRED', message: 'sessionId is required.' };
  }
  if (reqUser.role === 'trainer') {
    return assertStrictTrainerSessionOwner(cleanId, reqUser);
  }
  const removed = await isParticipantRemovedPersistent(cleanId, reqUser.instituteId, isMongoConnected);
  if (removed) {
    return { ok: false, status: 403, code: 'REMOVED_FROM_CLASS', message: 'You were removed from this class.' };
  }
  const room = liveRooms[cleanId];
  const sKey = normId(reqUser.instituteId);
  const approved = Boolean(room && (room.approvedStudents?.[sKey] || room.approvedStudents?.[reqUser.instituteId]));
  if (!approved) {
    return { ok: false, status: 403, code: 'APPROVAL_REQUIRED', message: 'Trainer approval required to access this class.' };
  }
  return { ok: true };
}

// GET /api/sessions/:sessionId/live-state - Real-time sync poll fallback (Authenticated & Room-Scoped)
app.get('/api/sessions/:sessionId/live-state', requireAuth, async (req, res) => {
  const { sessionId } = req.params;
  const accessCheck = await assertSessionReadAccess(sessionId, req.user);
  if (!accessCheck.ok) {
    return res.status(accessCheck.status).json({ success: false, code: accessCheck.code, message: accessCheck.message });
  }
  const room = getOrCreateLiveRoom(sessionId);
  const screenRoom = findActiveScreenRoom(sessionId);
  const latestDataUrl = getLatestScreenFrameDataUrl(screenRoom);
  const sharing = !!(screenRoom.isScreenSharing && latestDataUrl);
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  return res.json({
    success: true,
    mode: sharing && room.mode !== 'whiteboard' ? 'screen' : (room.mode || 'video'),
    trainerCameraOn: !!room.trainerCameraOn,
    trainerMicOn: !!room.trainerMicOn,
    latestTrainerVideoFrame: room.latestTrainerVideoFrame || null,
    isScreenSharing: sharing,
    latestScreenFrame: sharing ? latestDataUrl : null,
    screenPresenterId: sharing ? (screenRoom.screenPresenterId || '') : '',
    screenPresenterName: sharing ? (screenRoom.screenPresenterName || '') : '',
    screenPresenterRole: sharing ? (screenRoom.screenPresenterRole || '') : '',
    whiteboardActionsCount: (room.whiteboardActions || []).length,
    whiteboardSlide: room.whiteboardSlide || null,
    showGrid: room.showGrid !== false,
    mutedStudents: Object.keys(room.mutedStudents || {}),
    removedStudents: Object.keys(room.removedStudents || {}),
    participantCount: (room.participants || []).filter((p) => p.online !== false).length,
  });
});

// GET /api/sessions/:sessionId/whiteboard - Full whiteboard actions & slide state (Authenticated & Room-Scoped)
app.get('/api/sessions/:sessionId/whiteboard', requireAuth, async (req, res) => {
  const { sessionId } = req.params;
  const accessCheck = await assertSessionReadAccess(sessionId, req.user);
  if (!accessCheck.ok) {
    return res.status(accessCheck.status).json({ success: false, code: accessCheck.code, message: accessCheck.message });
  }
  const room = getOrCreateLiveRoom(sessionId);
  return res.json({
    success: true,
    actions: room.whiteboardActions || [],
    slide: room.whiteboardSlide || null,
    showGrid: room.showGrid !== false,
  });
});

// POST /api/sessions/:sessionId/join - Student requests to join a running live class (Authenticated)
app.post('/api/sessions/:sessionId/join', requireAuth, async (req, res) => {
  try {
    const { sessionId } = req.params;
    const student = {
      instituteId: req.user.instituteId,
      name: req.user.name,
      batch: req.body?.student?.batch || 'AI & Digital Marketing',
    };
    let target = null;

    if (isMongoConnected) {
      target = await Session.findOne({ sessionId });
    } else {
      target = memorySessions.find((s) => s.sessionId === sessionId);
    }

    if (!target) {
      return res.status(404).json({ success: false, message: 'Live session not found' });
    }

    const room = getOrCreateLiveRoom(sessionId);
    if (student && student.instituteId) {
      const access = await verifyStudentOnlineAccess(student.instituteId);
      if (!access.allowed) {
        return res.status(403).json({
          success: false,
          code: 'ONLINE_BATCH_REQUIRED',
          message: access.reason,
        });
      }
      delete room.rejectedStudents[student.instituteId];
      if (!room.approvedStudents[student.instituteId]) {
        const exists = room.pendingRequests.find((r) => r.instituteId === student.instituteId);
        if (!exists) {
          room.pendingRequests.push({
            instituteId: student.instituteId,
            name: student.name || 'Student',
            batch: student.batch || 'AI & Digital Marketing',
            sessionId,
            roomId: sessionId,
            requestedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          });
        }
        io.to(sessionId).emit('join_requests_updated', room.pendingRequests);
        // io.emit removed — only send to room, not globally
      }
    }

    return res.json({
      success: true,
      status:
        student && room.approvedStudents[student.instituteId] ? 'approved' : 'pending_approval',
      message: 'Join request sent to trainer. Waiting for approval...',
      session: target,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Could not request live session join' });
  }
});

// GET /api/sessions/:sessionId/join-status/:studentId - Poll fallback for student join approval (Authenticated)
app.get('/api/sessions/:sessionId/join-status/:studentId', requireAuth, async (req, res) => {
  const { sessionId, studentId } = req.params;
  if (req.user.role === 'student' && normId(studentId) !== req.user.instituteId) {
    return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'Cannot query another student join status.' });
  }
  const removed = await isParticipantRemovedPersistent(sessionId, studentId, isMongoConnected).catch(() => true);
  if (removed) {
    return res.json({ success: true, status: 'rejected', removed: true });
  }
  const room = liveRooms[sessionId];
  if (!room) {
    return res.json({ success: true, status: 'pending' });
  }
  if (room.approvedStudents && room.approvedStudents[studentId]) {
    return res.json({ success: true, status: 'approved' });
  }
  if (room.rejectedStudents && room.rejectedStudents[studentId]) {
    return res.json({ success: true, status: 'rejected' });
  }
  return res.json({ success: true, status: 'pending' });
});

// GET /api/sessions/:sessionId/request-status - Additional Poll Endpoint (Authenticated)
app.get('/api/sessions/:sessionId/request-status', requireAuth, async (req, res) => {
  const { sessionId } = req.params;
  const studentId = req.user.role === 'student' ? req.user.instituteId : (req.query.studentId || req.query.id);
  const removed = studentId
    ? await isParticipantRemovedPersistent(sessionId, studentId, isMongoConnected).catch(() => true)
    : false;
  if (removed) {
    return res.json({ success: true, status: 'rejected', removed: true });
  }
  const room = liveRooms[sessionId] || liveRooms['SES-LIVE-101'];
  if (!room) {
    return res.json({ success: true, status: 'pending' });
  }
  if (studentId && room.approvedStudents && room.approvedStudents[studentId]) {
    return res.json({ success: true, status: 'approved' });
  }
  if (studentId && room.rejectedStudents && room.rejectedStudents[studentId]) {
    return res.json({ success: true, status: 'rejected' });
  }
  return res.json({ success: true, status: 'pending' });
});

// Helper to collect pending requests for a session (or across all rooms for default live desk)
function getPendingRequestsForSession(sessionId) {
  if (!sessionId || sessionId === 'all' || sessionId === 'SES-LIVE-101') {
    const combined = [];
    const seen = new Set();
    for (const rKey of Object.keys(liveRooms)) {
      const list = liveRooms[rKey]?.pendingRequests || [];
      for (const req of list) {
        const key = `${req.instituteId}_${req.sessionId || rKey}`;
        if (!seen.has(key)) {
          seen.add(key);
          combined.push({ ...req, sessionId: req.sessionId || rKey, roomId: req.roomId || rKey });
        }
      }
    }
    return combined;
  }
  const room = liveRooms[sessionId];
  return room ? (room.pendingRequests || []) : [];
}

function broadcastPendingRequests(sessionId) {
  const room = liveRooms[sessionId];
  const roomList = room ? (room.pendingRequests || []) : [];
  const allList = getPendingRequestsForSession('SES-LIVE-101');
  io.to(sessionId).emit('join_requests_updated', roomList);
  io.to(`${sessionId}_trainers`).emit('join_requests_updated', allList);
  io.to('all_trainers').emit('join_requests_updated', allList);
}

// POST /api/sessions/:sessionId/request-join - HTTP REST Fallback for Join Request (Authenticated)
app.post('/api/sessions/:sessionId/request-join', requireAuth, async (req, res) => {
  try {
    const { sessionId } = req.params;
    const student = req.body.student || req.body || {};
    const studentId = req.user.instituteId;
    const studentName = req.user.name || 'Student';
    const batch = student.batch || 'AI & Digital Marketing';

    if (!studentId) {
      return res.status(400).json({ success: false, message: 'Missing student ID' });
    }

    const access = await verifyStudentOnlineAccess(studentId);
    if (!access.allowed) {
      return res.status(403).json({
        success: false,
        code: 'ONLINE_BATCH_REQUIRED',
        message: access.reason,
      });
    }

    const room = getOrCreateLiveRoom(sessionId);
    delete room.rejectedStudents[studentId];

    const existing = room.pendingRequests.find((r) => r.instituteId === studentId);
    if (!existing) {
      room.pendingRequests.push({
        instituteId: studentId,
        name: access.studentDoc?.student_name || studentName,
        batch: access.onlineBatch?.batch_name || batch,
        sessionId,
        roomId: sessionId,
        requestedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      });
    }

    console.log(`📥 [REST Join Request] Student ${studentName} (${studentId}) requested room ${sessionId}`);
    broadcastPendingRequests(sessionId);

    return res.json({
      success: true,
      status: room.approvedStudents[studentId] ? 'approved' : 'pending',
      pendingRequests: room.pendingRequests,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Could not validate online student access' });
  }
});

// GET /api/sessions/:sessionId/join-requests - Fetch all pending join requests (Strict Trainer Owner)
app.get('/api/sessions/:sessionId/join-requests', requireAuth, requireRole('trainer'), async (req, res) => {
  const { sessionId } = req.params;
  const ownerCheck = await assertStrictTrainerSessionOwner(sessionId, req.user);
  if (!ownerCheck.ok) {
    return res.status(ownerCheck.status).json({ success: false, code: ownerCheck.code, message: ownerCheck.message });
  }
  return res.json({
    success: true,
    pendingRequests: getPendingRequestsForSession(sessionId),
  });
});

async function processJoinDecision(sessionId, studentId, approved) {
  const room = getOrCreateLiveRoom(sessionId);
  const sKey = normId(studentId);
  room.pendingRequests = (room.pendingRequests || []).filter((r) => normId(r.instituteId) !== sKey);

  if (approved) {
    room.approvedStudents[studentId] = true;
    room.approvedStudents[sKey] = true;
    delete room.rejectedStudents[studentId];
    delete room.rejectedStudents[sKey];
    if (room.removedStudents) delete room.removedStudents[sKey];
    if (room.mutedStudents) delete room.mutedStudents[sKey];
    if (isMongoConnected && sessionId && sKey) {
      await RoomRevocation.deleteOne({ sessionId: normId(sessionId), participantId: sKey }).catch(() => {});
      await Session.collection.updateOne({ sessionId }, { $addToSet: { approvedStudentIds: sKey } }).catch(() => {});
    }
  } else {
    room.rejectedStudents[studentId] = true;
    room.rejectedStudents[sKey] = true;
    delete room.approvedStudents[studentId];
    delete room.approvedStudents[sKey];
    if (isMongoConnected && sessionId && sKey) {
      await Session.collection.updateOne({ sessionId }, { $pull: { approvedStudentIds: sKey } }).catch(() => {});
    }
  }

  broadcastPendingRequests(sessionId);

  const decisionPayload = {
    roomId: sessionId,
    sessionId,
    studentId,
    approved: !!approved,
  };
  io.to(`${sessionId}_waiting_${studentId}`).emit('join_request_decision', decisionPayload);
  io.to(`student_${studentId}`).emit('join_request_decision', decisionPayload);
  io.to(`user_${sKey}`).emit('join_request_decision', decisionPayload);
  if (approved) {
    io.to(`${sessionId}_waiting_${studentId}`).emit('join_approved', { studentId, approved: true, sessionId, roomId: sessionId });
    io.to(`student_${studentId}`).emit('join_approved', { studentId, approved: true, sessionId, roomId: sessionId });
    io.to(`user_${sKey}`).emit('join_approved', { studentId, approved: true, sessionId, roomId: sessionId });
  } else {
    io.to(`${sessionId}_waiting_${studentId}`).emit('join_rejected', { studentId, approved: false, sessionId, roomId: sessionId });
    io.to(`student_${studentId}`).emit('join_rejected', { studentId, approved: false, sessionId, roomId: sessionId });
    io.to(`user_${sKey}`).emit('join_rejected', { studentId, approved: false, sessionId, roomId: sessionId });
  }
  return room;
}

// POST /api/sessions/:sessionId/respond-join (Strict Trainer Owner)
app.post('/api/sessions/:sessionId/respond-join', requireAuth, requireRole('trainer'), async (req, res) => {
  const { sessionId } = req.params;
  const ownerCheck = await assertStrictTrainerSessionOwner(sessionId, req.user);
  if (!ownerCheck.ok) {
    return res.status(ownerCheck.status).json({ success: false, code: ownerCheck.code, message: ownerCheck.message });
  }
  const { studentId, approved } = req.body || {};
  const room = await processJoinDecision(sessionId, studentId, approved);

  return res.json({
    success: true,
    pendingRequests: room.pendingRequests,
  });
});

// POST /api/sessions/:sessionId/join-requests/:studentId/decision (Strict Trainer Owner)
app.post('/api/sessions/:sessionId/join-requests/:studentId/decision', requireAuth, requireRole('trainer'), async (req, res) => {
  const { sessionId, studentId } = req.params;
  const ownerCheck = await assertStrictTrainerSessionOwner(sessionId, req.user);
  if (!ownerCheck.ok) {
    return res.status(ownerCheck.status).json({ success: false, code: ownerCheck.code, message: ownerCheck.message });
  }
  const { decision, approved } = req.body || {};
  const isApproved = typeof approved === 'boolean' ? approved : decision === 'approve';
  const room = await processJoinDecision(sessionId, studentId, isApproved);

  return res.json({
    success: true,
    pendingRequests: room.pendingRequests,
  });
});

function muteStudentInRoom(sessionId, studentId) {
  const rId = String(sessionId || '').trim();
  const sKey = normId(studentId);
  if (!rId || !sKey) return;
  const room = getOrCreateLiveRoom(rId);
  if (!room.mutedStudents) room.mutedStudents = {};
  room.mutedStudents[sKey] = true;
  room.participants = (room.participants || []).map((p) =>
    normId(p.instituteId) === sKey ? { ...p, isMicOn: false, mutedByTrainer: true } : p
  );
  io.to(`${rId}_student_${studentId}`).emit('force_mute', { roomId: rId, studentId });
  io.to(`student_${studentId}`).emit('force_mute', { roomId: rId, studentId });
  io.to(`user_${sKey}`).emit('force_mute', { roomId: rId, studentId });
  io.to(rId).emit('media_state', {
    isMicOn: false,
    senderId: studentId,
    senderRole: 'student',
  });
  io.to(rId).emit('room_state', {
    participantCount: room.liveStudentCount || 1,
    mode: room.mode,
    participants: room.participants,
    mutedStudents: Object.keys(room.mutedStudents),
  });
}

function unmuteStudentInRoom(sessionId, studentId) {
  const rId = String(sessionId || '').trim();
  const sKey = normId(studentId);
  if (!rId || !sKey) return;
  const room = getOrCreateLiveRoom(rId);
  if (room.mutedStudents) delete room.mutedStudents[sKey];
  room.participants = (room.participants || []).map((p) =>
    normId(p.instituteId) === sKey ? { ...p, mutedByTrainer: false } : p
  );
  io.to(`${rId}_student_${studentId}`).emit('force_unmute', { roomId: rId, studentId });
  io.to(`student_${studentId}`).emit('force_unmute', { roomId: rId, studentId });
  io.to(`user_${sKey}`).emit('force_unmute', { roomId: rId, studentId });
  io.to(rId).emit('room_state', {
    participantCount: room.liveStudentCount || 1,
    mode: room.mode,
    participants: room.participants,
    mutedStudents: Object.keys(room.mutedStudents || {}),
  });
}

async function removeStudentFromRoom(sessionId, studentId, removedBy = '') {
  const rId = String(sessionId || '').trim();
  const sKey = normId(studentId);
  if (!rId || !sKey) return;
  const room = getOrCreateLiveRoom(rId);
  if (!room.removedStudents) room.removedStudents = {};
  room.removedStudents[sKey] = true;
  delete room.approvedStudents[studentId];
  delete room.approvedStudents[sKey];
  if (room.mutedStudents) delete room.mutedStudents[sKey];
  room.pendingRequests = (room.pendingRequests || []).filter((r) => normId(r.instituteId) !== sKey);
  const removedUser = (room.participants || []).find((p) => normId(p.instituteId) === sKey);
  room.participants = (room.participants || []).filter((p) => normId(p.instituteId) !== sKey);
  if (room.raisedHands && room.raisedHands[studentId]) {
    delete room.raisedHands[studentId];
    io.to(rId).emit('raised_hands_updated', getRaisedHandsForSession(rId));
  }
  const currentCount = room.participants.filter((p) => p.online !== false).length || 1;
  room.liveStudentCount = currentCount;

  if (isMongoConnected) {
    await RoomRevocation.updateOne(
      { sessionId: normId(rId), participantId: sKey },
      { $set: { sessionId: normId(rId), participantId: sKey, role: 'student', removedBy: normId(removedBy), removedAt: new Date() } },
      { upsert: true }
    ).catch(() => {});
    await Session.collection.updateOne({ sessionId: rId }, { $pull: { approvedStudentIds: sKey } }).catch(() => {});
  }

  const kickPayload = {
    roomId: rId,
    studentId,
    message: 'You have been removed from the live class by the trainer.',
  };
  io.to(`${rId}_student_${studentId}`).emit('removed_from_class', kickPayload);
  io.to(`student_${studentId}`).emit('removed_from_class', kickPayload);
  io.to(`user_${sKey}`).emit('removed_from_class', kickPayload);
  io.to(rId).emit('room_state', {
    participantCount: currentCount,
    mode: room.mode,
    participants: room.participants,
    mutedStudents: Object.keys(room.mutedStudents || {}),
  });
  io.to(rId).emit('user_left', {
    name: removedUser?.name || 'Student',
    role: 'student',
    instituteId: studentId,
    participantCount: currentCount,
    participants: room.participants,
  });

  await disconnectParticipantEverywhere(rId, sKey, kickPayload.message);
}

app.post('/api/sessions/:sessionId/mute-student', requireAuth, requireRole('trainer'), async (req, res) => {
  const { sessionId } = req.params;
  const ownerCheck = await assertStrictTrainerSessionOwner(sessionId, req.user);
  if (!ownerCheck.ok) {
    return res.status(ownerCheck.status).json({ success: false, code: ownerCheck.code, message: ownerCheck.message });
  }
  const { studentId } = req.body || {};
  muteStudentInRoom(sessionId, studentId);
  return res.json({ success: true });
});

app.post('/api/sessions/:sessionId/unmute-student', requireAuth, requireRole('trainer'), async (req, res) => {
  const { sessionId } = req.params;
  const ownerCheck = await assertStrictTrainerSessionOwner(sessionId, req.user);
  if (!ownerCheck.ok) {
    return res.status(ownerCheck.status).json({ success: false, code: ownerCheck.code, message: ownerCheck.message });
  }
  const { studentId } = req.body || {};
  unmuteStudentInRoom(sessionId, studentId);
  return res.json({ success: true });
});

app.post('/api/sessions/:sessionId/remove-student', requireAuth, requireRole('trainer'), async (req, res) => {
  const { sessionId } = req.params;
  const ownerCheck = await assertStrictTrainerSessionOwner(sessionId, req.user);
  if (!ownerCheck.ok) {
    return res.status(ownerCheck.status).json({ success: false, code: ownerCheck.code, message: ownerCheck.message });
  }
  const { studentId } = req.body || {};
  await removeStudentFromRoom(sessionId, studentId, req.user.instituteId);
  return res.json({ success: true });
});

// Helper to collect raised-hand student queries across a room (or all active rooms)
function getRaisedHandsForSession(sessionId) {
  if (!sessionId || sessionId === 'all' || sessionId === 'SES-LIVE-101') {
    const combined = {};
    for (const rKey of Object.keys(liveRooms)) {
      const map = liveRooms[rKey]?.raisedHands || {};
      for (const sId of Object.keys(map)) {
        combined[sId] = map[sId];
      }
    }
    return Object.values(combined);
  }
  const room = liveRooms[sessionId];
  return room && room.raisedHands ? Object.values(room.raisedHands) : [];
}

function updateAndBroadcastHandRaise(sessionId, studentId, name, handRaised) {
  const rId = sessionId || 'SES-LIVE-101';
  const room = getOrCreateLiveRoom(rId);
  if (!room.raisedHands) room.raisedHands = {};
  const sId = studentId || 'student';
  const sName = name || 'Student';

  if (handRaised) {
    room.raisedHands[sId] = {
      studentId: sId,
      name: sName,
      roomId: rId,
      queryLabel: 'Has a query for trainer',
      raisedAt: Date.now(),
    };
  } else {
    delete room.raisedHands[sId];
  }

  const broadcastPayload = {
    roomId: rId,
    studentId: sId,
    name: sName,
    handRaised: !!handRaised,
    queryLabel: 'Has a query for trainer',
  };
  const list = getRaisedHandsForSession('SES-LIVE-101');
  io.to(rId).emit('student_hand_raise', broadcastPayload);
  io.to(`${rId}_trainers`).emit('student_hand_raise', broadcastPayload);
  io.to('all_trainers').emit('student_hand_raise', broadcastPayload);
  io.to(rId).emit('raised_hands_updated', list);
  io.to(`${rId}_trainers`).emit('raised_hands_updated', list);
  io.to('all_trainers').emit('raised_hands_updated', list);
  return list;
}

// POST /api/sessions/:sessionId/hand-raise - Reliable REST endpoint for Student query hand-raise (Authenticated & Room-Scoped)
app.post('/api/sessions/:sessionId/hand-raise', requireAuth, async (req, res) => {
  const { sessionId } = req.params;
  const accessCheck = await assertSessionReadAccess(sessionId, req.user);
  if (!accessCheck.ok) {
    return res.status(accessCheck.status).json({ success: false, code: accessCheck.code, message: accessCheck.message });
  }
  const { handRaised } = req.body || {};
  const list = updateAndBroadcastHandRaise(sessionId, req.user.instituteId, req.user.name, !!handRaised);
  return res.json({ success: true, raisedHands: list });
});

// GET /api/sessions/:sessionId/hand-raises - Trainer or approved student polls active raised-hand queries
app.get('/api/sessions/:sessionId/hand-raises', requireAuth, async (req, res) => {
  const { sessionId } = req.params;
  const accessCheck = await assertSessionReadAccess(sessionId, req.user);
  if (!accessCheck.ok) {
    return res.status(accessCheck.status).json({ success: false, code: accessCheck.code, message: accessCheck.message });
  }
  return res.json({ success: true, raisedHands: getRaisedHandsForSession(sessionId) });
});

function publishScreenFrameToRoom(sessionId, { frame, jpegBuf, seq, presenterId, presenterName, presenterRole }) {
  const room = getOrCreateLiveRoom(sessionId);
  const frameSeq = Number(seq) || 0;
  if (
    frameSeq > 3 &&
    room.isScreenSharing &&
    room.screenFrameSeq > 0 &&
    frameSeq < room.screenFrameSeq &&
    room.screenFrameSeq - frameSeq < 200
  ) {
    return false;
  }
  const prevMode = room.mode;
  room.isScreenSharing = true;
  room.latestScreenJpegBuf = jpegBuf || null;
  room.latestScreenFrame = frame || null;
  room.screenFrameSeq = frameSeq > 0 ? frameSeq : (room.screenFrameSeq || 0) + 1;
  room.mode = 'screen';
  if (presenterId !== undefined) room.screenPresenterId = presenterId || '';
  if (presenterName !== undefined) room.screenPresenterName = presenterName || '';
  if (presenterRole !== undefined) room.screenPresenterRole = presenterRole || 'trainer';

  const wireFrame = jpegBuf || frame;
  const payload = {
    frame: wireFrame,
    active: true,
    seq: room.screenFrameSeq,
    roomId: sessionId,
    presenterId: room.screenPresenterId || '',
    presenterName: room.screenPresenterName || '',
    presenterRole: room.screenPresenterRole || 'trainer',
  };
  if (prevMode !== 'screen') {
    io.to(sessionId).emit('mode_switched', { mode: 'screen' });
  }
  io.to(sessionId).emit('screen_frame', payload);
  if (sessionId !== 'SES-LIVE-101') {
    if (prevMode !== 'screen') {
      io.to('SES-LIVE-101').emit('mode_switched', { mode: 'screen' });
    }
    io.to('SES-LIVE-101').emit('screen_frame', payload);
  }
  return true;
}

function stopScreenShareInRoom(sessionId) {
  for (const key of Object.keys(liveRooms)) {
    if (key === sessionId || liveRooms[key]?.isScreenSharing) {
      liveRooms[key].isScreenSharing = false;
      liveRooms[key].latestScreenFrame = null;
      liveRooms[key].latestScreenJpegBuf = null;
      liveRooms[key].screenFrameSeq = 0;
      liveRooms[key].screenPresenterId = '';
      liveRooms[key].screenPresenterName = '';
      liveRooms[key].screenPresenterRole = '';
      if (liveRooms[key].mode === 'screen') {
        liveRooms[key].mode = 'video';
      }
    }
  }
  io.to(sessionId).emit('mode_switched', { mode: 'video' });
  io.to(sessionId).emit('screen_share_state', { active: false });
  if (sessionId !== 'SES-LIVE-101') {
    io.to('SES-LIVE-101').emit('mode_switched', { mode: 'video' });
    io.to('SES-LIVE-101').emit('screen_share_state', { active: false });
  }
}

const activeVoiceUsersByRoom = new Map(); // roomId -> Map<peerKey, count>

function markVoiceUserActive(roomId, peerKey, delta) {
  if (!roomId || !peerKey) return;
  let roomMap = activeVoiceUsersByRoom.get(roomId);
  if (delta > 0) {
    if (!roomMap) {
      roomMap = new Map();
      activeVoiceUsersByRoom.set(roomId, roomMap);
    }
    roomMap.set(peerKey, (roomMap.get(peerKey) || 0) + delta);
  } else if (roomMap) {
    const next = (roomMap.get(peerKey) || 0) + delta;
    if (next <= 0) {
      roomMap.delete(peerKey);
      if (roomMap.size === 0) activeVoiceUsersByRoom.delete(roomId);
    } else {
      roomMap.set(peerKey, next);
    }
  }
}

function isVoiceUserActive(roomId, peerKey) {
  if (!roomId || !peerKey) return false;
  const roomMap = activeVoiceUsersByRoom.get(roomId);
  return !!(roomMap && (roomMap.get(peerKey) || 0) > 0);
}

function emitInternalMediaPcmToRoom(sessionId, pcmBuf, sampleRate = 24000, seq = 0, senderId = 'RW-MEDIA-AUDIO') {
  const sUpper = String(senderId || '').trim().toUpperCase();
  const isMediaRelay = sUpper === 'RW-MEDIA-AUDIO' || sUpper === 'RW-SYSTEM-AUDIO';
  const targetVoiceRoom = isMediaRelay ? `${sessionId}_students` : sessionId;
  const targetMainRoom = isMediaRelay ? `${sessionId}_students` : sessionId;
  const payload = { pcm: pcmBuf, sr: Number(sampleRate) || 24000, seq: Number(seq) || 0, senderId };
  voiceNs.to(targetVoiceRoom).emit('pcm_audio', payload);
  // Fall back per-socket for any main-socket student whose /voice namespace is disconnected/unavailable
  const mainRoomSids = io.sockets?.adapter?.rooms?.get(targetMainRoom);
  if (mainRoomSids && mainRoomSids.size > 0) {
    for (const sid of mainRoomSids) {
      const clientSock = io.sockets.sockets.get(sid);
      if (!clientSock) continue;
      const pk = normId(clientSock.user && clientSock.user.instituteId);
      if (!pk || !isVoiceUserActive(sessionId, pk)) {
        clientSock.emit('pcm_audio', payload);
      }
    }
  }
}

// POST /api/sessions/:sessionId/screen-frame - Strict Trainer Owner Only
app.post('/api/sessions/:sessionId/screen-frame', requireAuth, requireRole('trainer'), async (req, res) => {
  const { sessionId } = req.params;
  const ownerCheck = await assertStrictTrainerSessionOwner(sessionId, req.user);
  if (!ownerCheck.ok) {
    return res.status(ownerCheck.status).json({ success: false, code: ownerCheck.code, message: ownerCheck.message });
  }
  const { active, frame, seq } = req.body || {};

  if (active && frame) {
    const accepted = publishScreenFrameToRoom(sessionId, {
      frame,
      seq,
      presenterId: req.user.instituteId,
      presenterName: req.user.name,
      presenterRole: 'trainer',
    });
    if (!accepted) {
      return res.json({ success: true, ignoredStale: true });
    }
  } else if (active === false) {
    stopScreenShareInRoom(sessionId);
  }

  return res.json({ success: true });
});

// GET /api/sessions/:sessionId/screen-frame - Poll fallback (Authenticated & Room-Scoped)
app.get('/api/sessions/:sessionId/screen-frame', requireAuth, async (req, res) => {
  const { sessionId } = req.params;
  const accessCheck = await assertSessionReadAccess(sessionId, req.user);
  if (!accessCheck.ok) {
    return res.status(accessCheck.status).json({ success: false, code: accessCheck.code, message: accessCheck.message });
  }
  const screenRoom = findActiveScreenRoom(sessionId);
  const latestDataUrl = getLatestScreenFrameDataUrl(screenRoom);
  const sharing = !!(screenRoom.isScreenSharing && latestDataUrl);
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  return res.json({
    success: true,
    active: sharing,
    seq: sharing ? (screenRoom.screenFrameSeq || 0) : 0,
    frame: sharing ? latestDataUrl : null,
    presenterId: sharing ? (screenRoom.screenPresenterId || '') : '',
    presenterName: sharing ? (screenRoom.screenPresenterName || '') : '',
    presenterRole: sharing ? (screenRoom.screenPresenterRole || '') : '',
  });
});

// POST /api/sessions/:sessionId/audio-chunk - Strict Trainer Owner Only
app.post('/api/sessions/:sessionId/audio-chunk', requireAuth, requireRole('trainer'), async (req, res) => {
  const { sessionId } = req.params;
  const ownerCheck = await assertStrictTrainerSessionOwner(sessionId, req.user);
  if (!ownerCheck.ok) {
    return res.status(ownerCheck.status).json({ success: false, code: ownerCheck.code, message: ownerCheck.message });
  }
  const { audio, pcmBase64, sr, seq, senderId } = req.body || {};
  const sId = senderId || 'RW-MEDIA-AUDIO';
  const sUpper = String(sId).trim().toUpperCase();
  const isMediaRelay = sUpper === 'RW-MEDIA-AUDIO' || sUpper === 'RW-SYSTEM-AUDIO';
  const targetVoiceRoom = isMediaRelay ? `${sessionId}_students` : sessionId;
  const targetMainRoom = isMediaRelay ? `${sessionId}_students` : sessionId;
  const audioSeq = Number(seq) || 0;

  if (pcmBase64) {
    try {
      const pcmBuf = Buffer.from(pcmBase64, 'base64');
      emitInternalMediaPcmToRoom(sessionId, pcmBuf, Number(sr) || 16000, audioSeq, sId);
    } catch (e) { }
  } else if (audio) {
    const payload = { audio, senderId: sId };
    voiceNs.to(targetVoiceRoom).emit('audio_chunk', payload);
    io.to(targetMainRoom).emit('audio_chunk', payload);
  }
  return res.json({ success: true });
});

// ==========================================
// CLASS NOTES UPLOAD & DEVICE DOWNLOAD APIs
// ==========================================

// GET /api/notes - List all uploaded class notes for Students & Trainers
const handleGetNotes = async (req, res) => {
  try {
    let notes = [];
    if (isMongoConnected) {
      notes = await Note.find().sort({ createdAt: -1 });
    } else {
      notes = memoryNotes;
    }

    // Return metadata list (omit large base64 payload in list response for speed)
    const list = notes.map((n) => ({
      noteId: n.noteId,
      title: n.title,
      description: n.description || '',
      subject: n.subject,
      trainerName: n.trainerName,
      trainerId: n.trainerId,
      fileName: n.fileName,
      fileType: n.fileType,
      fileSize: n.fileSize,
      uploadedDate: n.uploadedDate || 'Today',
      downloadsCount: n.downloadsCount || 0,
    }));

    return res.json({
      success: true,
      notes: list,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load class notes' });
  }
};
app.get('/api/notes', requireAuth, handleGetNotes);
app.get('/api/notes/:sessionId', requireAuth, handleGetNotes);

// POST /api/notes/upload - Trainer uploads a new note (Trainer-only)
app.post('/api/notes/upload', requireAuth, requireRole('trainer'), uploadRateLimiter, async (req, res) => {
  try {
    const {
      title,
      description,
      subject,
      fileName,
      fileType,
      fileSize,
      fileData,
    } = req.body || {};

    const resolvedTitle = String(title || fileName || '').trim();
    if (!resolvedTitle) {
      return res.status(400).json({ success: false, message: 'Please select a file or enter a Note Title.' });
    }

    const cleanFileName =
      fileName ||
      `${resolvedTitle.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 45)}.txt`;

    const newNote = {
      noteId: `NOTE-${Date.now().toString().slice(-6)}`,
      title: resolvedTitle,
      description: (description || '').trim(),
      subject: subject || 'Study Material',
      trainerName: req.user.name || 'Faculty Mentor',
      trainerId: req.user.instituteId,
      fileName: cleanFileName,
      fileType: fileType || 'text/plain',
      fileSize: fileSize || '24 KB',
      fileData:
        fileData ||
        `RIZEWORLD INSTITUTE OF AI & DIGITAL MARKETING\n==================================================\nTitle: ${title}\nSubject: ${subject || 'AI & Digital Marketing'}\nTrainer: ${req.user.name || 'Trainer'}\n\n${description || ''}\n`,
      uploadedDate: 'Just now',
      downloadsCount: 0,
    };

    if (isMongoConnected) {
      await Note.create(newNote);
    }
    memoryNotes.unshift(newNote);

    io.to('authenticated_users').emit('notes_updated', {
      noteId: newNote.noteId,
      title: newNote.title,
      description: newNote.description,
      subject: newNote.subject,
      trainerName: newNote.trainerName,
      fileName: newNote.fileName,
      fileType: newNote.fileType,
      fileSize: newNote.fileSize,
      uploadedDate: newNote.uploadedDate,
      downloadsCount: 0,
    });

    return res.json({
      success: true,
      message: 'Notes uploaded & published to all students!',
      note: {
        noteId: newNote.noteId,
        title: newNote.title,
        description: newNote.description,
        subject: newNote.subject,
        trainerName: newNote.trainerName,
        fileName: newNote.fileName,
        fileType: newNote.fileType,
        fileSize: newNote.fileSize,
        uploadedDate: newNote.uploadedDate,
        downloadsCount: 0,
      },
    });
  } catch (err) {
    console.error('Upload note error:', err);
    return res.status(500).json({ success: false, message: 'Failed to upload note' });
  }
});

// DELETE /api/notes/:noteId - Trainer deletes own note
app.delete('/api/notes/:noteId', requireAuth, requireRole('trainer'), async (req, res) => {
  const { noteId } = req.params;
  if (isMongoConnected) {
    const existing = await Note.findOne({ noteId }).lean();
    if (existing && existing.trainerId && normId(existing.trainerId) !== req.user.instituteId) {
      return res.status(403).json({ success: false, code: 'FORBIDDEN_NOTE_OWNER', message: 'You can only delete your own notes.' });
    }
    await Note.deleteOne({ noteId }).catch(() => {});
  }
  memoryNotes = memoryNotes.filter((n) => n.noteId !== noteId);
  io.to('authenticated_users').emit('notes_updated', { deletedId: noteId });
  return res.json({ success: true, message: 'Note deleted' });
});

const SAFE_NOTE_MIME_ALLOWLIST = new Set([
  'application/pdf',
  'text/plain',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

// GET /api/notes/:noteId/download - Direct file download onto Student's Android phone / browser device (Authenticated)
app.get('/api/notes/:noteId/download', requireAuth, async (req, res) => {
  try {
    const { noteId } = req.params;
    let note = memoryNotes.find((n) => n.noteId === noteId);
    if (!note && isMongoConnected) {
      note = await Note.findOne({ noteId });
    }

    if (!note) {
      return res.status(404).send('Note file not found');
    }

    note.downloadsCount = (note.downloadsCount || 0) + 1;

    const safeFileName = (note.fileName || `${note.noteId}.txt`).replace(/[^a-zA-Z0-9._-]/g, '_');

    // If fileData is a base64 Data URL (e.g. data:application/pdf;base64,JVBERi0...)
    if (note.fileData && note.fileData.startsWith('data:')) {
      const matches = note.fileData.match(/^data:([^;]+);base64,(.+)$/);
      if (matches) {
        const rawMime = String(matches[1] || '').toLowerCase().trim();
        const mimeType = SAFE_NOTE_MIME_ALLOWLIST.has(rawMime) ? rawMime : 'application/octet-stream';
        const buffer = Buffer.from(matches[2], 'base64');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Type', mimeType);
        res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"`);
        res.setHeader('Content-Length', buffer.length);
        return res.send(buffer);
      }
    }

    // Otherwise serve as a downloadable text/study-guide file
    const textContent =
      note.fileData ||
      `RIZEWORLD INSTITUTE OF AI & DIGITAL MARKETING\nTitle: ${note.title}\nTrainer: ${note.trainerName}\n\n${note.description}`;
    const buffer = Buffer.from(textContent, 'utf-8');
    res.setHeader('Content-Type', note.fileType || 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"`);
    res.setHeader('Content-Length', buffer.length);
    return res.send(buffer);
  } catch (err) {
    return res.status(500).send('Could not download note file');
  }
});

// ==========================================
// SOCKET.IO REAL-TIME LIVE CLASSROOM EVENTS
// ==========================================
async function authenticateSocketStream(socket, channelName) {
  if (!isMongoConnected || !isSecurityIndexesVerified() || !revocationSyncHealthy) {
    const err = new Error('AUTH_VERIFICATION_UNAVAILABLE');
    err.data = { code: 'AUTH_VERIFICATION_UNAVAILABLE' };
    throw err;
  }
  const token = String(socket.handshake?.auth?.token || '').trim();
  if (!token) {
    const err = new Error('AUTH_REQUIRED');
    err.data = { code: 'AUTH_REQUIRED' };
    throw err;
  }
  const decoded = verifyJwtStrict(token, 'socket_stream');
  await assertNotRevoked(decoded, isMongoConnected);

  const sessionId = normId(decoded.sessionId);
  const participantId = normId(decoded.instituteId);
  const role = String(decoded.role || 'student').toLowerCase();
  if (!sessionId || !participantId) {
    const err = new Error('INVALID_STREAM_TOKEN');
    err.data = { code: 'INVALID_STREAM_TOKEN' };
    throw err;
  }

  if (sessionId !== 'DASHBOARD') {
    if (role === 'trainer') {
      const ownerCheck = await assertStrictTrainerSessionOwner(sessionId, { instituteId: participantId, role });
      if (!ownerCheck.ok) {
        const err = new Error(ownerCheck.code || 'FORBIDDEN_SESSION_OWNER');
        err.data = { code: ownerCheck.code || 'FORBIDDEN_SESSION_OWNER' };
        throw err;
      }
    } else {
      const removed = await isParticipantRemovedPersistent(sessionId, participantId, isMongoConnected);
      if (removed) {
        const err = new Error('REMOVED_FROM_CLASS');
        err.data = { code: 'REMOVED_FROM_CLASS' };
        throw err;
      }
    }
  }

  const connectionId = crypto.randomUUID();
  const slotRes = await reserveStreamSlot({
    connectionId,
    userId: String(decoded.id || decoded.sub || participantId),
    participantId,
    sessionId,
    channel: channelName,
    isMongoConnected,
  });
  if (!slotRes.ok) {
    const err = new Error(slotRes.code || 'CONNECTION_LIMIT_EXCEEDED');
    err.data = { code: slotRes.code || 'CONNECTION_LIMIT_EXCEEDED' };
    throw err;
  }

  socket.data.user = {
    id: String(decoded.id || decoded.sub || participantId),
    instituteId: participantId,
    role,
    name: String(decoded.name || ''),
    jti: String(decoded.jti || ''),
    parentAccessJti: String(decoded.parentAccessJti || ''),
  };
  socket.data.streamSessionId = sessionId;
  socket.data.streamChannel = channelName;
  socket.data.connectionId = connectionId;
}

io.use((socket, next) => {
  authenticateSocketStream(socket, 'socket_main')
    .then(() => next())
    .catch((err) => next(err));
});

voiceNs.use((socket, next) => {
  authenticateSocketStream(socket, 'socket_voice')
    .then(() => next())
    .catch((err) => next(err));
});

function recordSocketPermissionDenial(socket, code = 'FORBIDDEN', message = 'Permission denied') {
  try {
    const now = Date.now();
    const history = (socket.data.denialTimestamps || []).filter((ts) => now - ts < 10000);
    history.push(now);
    socket.data.denialTimestamps = history;
    if (history.length >= 5) {
      socket.emit('auth_error', { code: 'FORBIDDEN_ABUSE', message: 'Repeated unauthorized operations.' });
      socket.disconnect(true);
      return;
    }
    socket.emit('permission_denied', { code, message });
  } catch (_) {}
}

async function verifySocketSensitiveOp(socket, rId, { requireTrainer = false, requireApprovedStudent = false } = {}) {
  const user = socket.data?.user;
  if (!user) return false;
  if (!isMongoConnected || !isSecurityIndexesVerified() || !revocationSyncHealthy) {
    socket.emit('auth_error', { code: 'AUTH_VERIFICATION_UNAVAILABLE', message: 'Authorization verification unavailable.' });
    socket.disconnect(true);
    return false;
  }
  try {
    await assertNotRevoked({ jti: user.jti, parentAccessJti: user.parentAccessJti }, isMongoConnected);
    if (requireTrainer) {
      if (socket.data.streamSessionId === 'DASHBOARD') {
        recordSocketPermissionDenial(socket, 'FORBIDDEN_DASHBOARD_SCOPE', 'Dashboard sockets cannot moderate sessions.');
        return false;
      }
      const ownerCheck = await assertStrictTrainerSessionOwner(rId, user);
      if (!ownerCheck.ok) {
        if (ownerCheck.status === 503) {
          socket.emit('auth_error', { code: 'AUTH_VERIFICATION_UNAVAILABLE', message: ownerCheck.message });
          socket.disconnect(true);
        } else {
          recordSocketPermissionDenial(socket, ownerCheck.code || 'FORBIDDEN_SESSION_OWNER', ownerCheck.message);
        }
        return false;
      }
      return true;
    }
    if (user.role !== 'trainer') {
      const removed = await isParticipantRemovedPersistent(rId, user.instituteId, isMongoConnected);
      if (removed) {
        socket.emit('removed_from_class', { roomId: rId, studentId: user.instituteId, message: 'Removed from class.' });
        socket.disconnect(true);
        return false;
      }
      if (requireApprovedStudent) {
        const room = liveRooms[rId];
        const sKey = user.instituteId;
        if (!room || !room.approvedStudents?.[sKey]) {
          recordSocketPermissionDenial(socket, 'APPROVAL_REQUIRED', 'Trainer approval required.');
          return false;
        }
      }
    }
    return true;
  } catch (err) {
    const code = err?.code === 'TOKEN_REVOKED' ? 'TOKEN_REVOKED' : 'AUTH_VERIFICATION_UNAVAILABLE';
    socket.emit('auth_error', { code, message: err?.message || 'Authorization verification failed.' });
    socket.disconnect(true);
    return false;
  }
}

io.on('connection', (socket) => {
  const authUser = socket.data.user;
  const connId = socket.data.connectionId;
  const streamSessionId = socket.data.streamSessionId;
  socket.join('authenticated_users');
  socket.join(`user_${authUser.instituteId}`);

  const hbTimer = setInterval(async () => {
    const ok = await renewStreamSlot({
      participantId: authUser.instituteId,
      sessionId: streamSessionId,
      channel: 'socket_main',
      connectionId: connId,
      isMongoConnected,
    });
    if (!ok) {
      clearInterval(hbTimer);
      try { socket.disconnect(true); } catch (_) {}
    }
  }, 15000);

  socket.on('disconnect', () => {
    clearInterval(hbTimer);
    releaseStreamSlot({
      participantId: authUser.instituteId,
      sessionId: streamSessionId,
      channel: 'socket_main',
      connectionId: connId,
      isMongoConnected,
    });
  });

  // Join a live room (identity always derived from verified JWT; DASHBOARD sockets cannot join live rooms)
  socket.on('join_class', async ({ roomId }) => {
    const user = socket.data.user;
    if (normId(streamSessionId) === 'DASHBOARD') {
      recordSocketPermissionDenial(socket, 'FORBIDDEN_DASHBOARD_SCOPE', 'Dashboard sockets cannot join live rooms.');
      return;
    }
    const targetRoomId = String(roomId || streamSessionId || '').trim();
    if (!targetRoomId || normId(targetRoomId) !== normId(streamSessionId)) {
      socket.emit('join_error', { code: 'FORBIDDEN_SESSION', message: 'Stream token not scoped for this session.' });
      return;
    }
    if (!isMongoConnected || !isSecurityIndexesVerified() || !revocationSyncHealthy) {
      socket.emit('auth_error', { code: 'AUTH_VERIFICATION_UNAVAILABLE', message: 'Authorization verification unavailable.' });
      socket.disconnect(true);
      return;
    }
    const isTrainerUser = user.role === 'trainer';

    if (!isTrainerUser) {
      const removed = await isParticipantRemovedPersistent(targetRoomId, user.instituteId, isMongoConnected).catch(() => true);
      if (removed) {
        socket.emit('removed_from_class', { roomId: targetRoomId, studentId: user.instituteId });
        socket.disconnect(true);
        return;
      }
      const access = await verifyStudentOnlineAccess(user.instituteId).catch(() => ({
        allowed: false,
        reason: 'Could not verify Online Batch enrollment.',
      }));
      if (!access.allowed) {
        socket.emit('join_error', {
          code: 'ONLINE_BATCH_REQUIRED',
          message: access.reason,
        });
        return;
      }
    }

    socket.join(targetRoomId);
    socket.roomId = targetRoomId;
    socket.user = user;

    const room = getOrCreateLiveRoom(targetRoomId);
    if (!isTrainerUser && isMongoConnected) {
      const sessDoc = await Session.collection.findOne({ sessionId: targetRoomId }, { projection: { approvedStudentIds: 1 } }).catch(() => null);
      if (sessDoc && Array.isArray(sessDoc.approvedStudentIds) && sessDoc.approvedStudentIds.includes(user.instituteId) && !room.removedStudents?.[user.instituteId]) {
        room.approvedStudents[user.instituteId] = true;
      }
    }

    if (isTrainerUser) {
      room.trainerSocketId = socket.id;
      socket.join(`${targetRoomId}_trainers`);
      socket.join('all_trainers');
      socket.emit('join_requests_updated', getPendingRequestsForSession(targetRoomId));
      socket.emit('raised_hands_updated', getRaisedHandsForSession(targetRoomId));
    }

    // Join student/trainer targeted peer room for 1-to-1 WebRTC signaling
    const peerKey = normId(user && user.instituteId);
    if (peerKey) {
      socket.join(`${roomId}_peer_${peerKey}`);
      // Notify existing peers AFTER targeted signaling room is guaranteed joined (prevents offer loss during async auth check)
      socket.to(roomId).emit('webrtc_ready', {
        peerId: peerKey,
        role: isTrainerUser ? 'trainer' : (user.role || 'student'),
      });
    }
    if (!isTrainerUser) {
      socket.join(`${roomId}_student_${user.instituteId}`);
      socket.join(`${roomId}_students`);
    }

    // Add or update participant
    const existingIdx = room.participants.findIndex((p) => p.instituteId === user.instituteId);
    let isNewParticipant = false;
    if (existingIdx >= 0) {
      room.participants[existingIdx] = { ...room.participants[existingIdx], ...user, online: true };
    } else {
      isNewParticipant = true;
      room.participants.push({ ...user, online: true, joinedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) });
    }

    const currentCount = room.participants.filter((p) => p.online !== false).length || 1;
    room.liveStudentCount = currentCount;

    // Emit updated participant count & current media/whiteboard state to all in room
    io.to(roomId).emit('room_state', {
      participantCount: currentCount,
      mode: room.mode,
      participants: room.participants,
      trainerCameraOn: !!room.trainerCameraOn,
      trainerMicOn: !!room.trainerMicOn,
      latestTrainerVideoFrame: room.latestTrainerVideoFrame || null,
      isScreenSharing: !!room.isScreenSharing,
      latestScreenFrame: getLatestScreenFrameDataUrl(room),
      screenPresenterId: room.screenPresenterId || '',
      screenPresenterName: room.screenPresenterName || '',
      screenPresenterRole: room.screenPresenterRole || '',
      whiteboardSlide: room.whiteboardSlide || null,
      showGrid: room.showGrid !== false,
    });

    // Broadcast user_joined notification to everyone in the room
    io.to(roomId).emit('user_joined', {
      name: user.name || (user.role === 'trainer' ? 'Prof. Neha Sharma' : 'Student'),
      role: user.role || 'student',
      instituteId: user.instituteId,
      participantCount: currentCount,
      participants: room.participants,
    });

    // Send whiteboard history
    if (room.whiteboardActions.length) {
      socket.emit('whiteboard_history', room.whiteboardActions);
    }

    // If student joins, send their private message history
    if (user.role === 'student') {
      const studentMsgs = room.messagesByStudent[user.instituteId] || [];
      socket.emit('my_questions', studentMsgs);
    } else if (user.role === 'trainer') {
      // Send trainer all student conversations
      socket.emit('all_student_questions', room.messagesByStudent);
    }
  });

  // Student student_login event (identity forced from verified JWT; requires valid Session + online batch + not removed)
  socket.on('student_login', async ({ sessionId } = {}) => {
    const user = socket.data.user;
    if (!user || user.role !== 'student') {
      recordSocketPermissionDenial(socket, 'FORBIDDEN_ROLE', 'Student role required.');
      return;
    }
    if (!isMongoConnected || !isSecurityIndexesVerified() || !revocationSyncHealthy) {
      socket.emit('auth_error', { code: 'AUTH_VERIFICATION_UNAVAILABLE', message: 'Authorization unavailable.' });
      socket.disconnect(true);
      return;
    }
    const rId = String(sessionId || '').trim();
    if (!rId) return;
    if (normId(streamSessionId) !== 'DASHBOARD' && normId(rId) !== normId(streamSessionId)) {
      socket.emit('join_rejected', { roomId: rId, studentId: user.instituteId, code: 'FORBIDDEN_SESSION', message: 'Stream token not scoped for this session.' });
      return;
    }
    const studentId = user.instituteId;
    const sessionExists = await Session.exists({ sessionId: rId }).catch(() => null);
    if (!sessionExists) {
      socket.emit('join_rejected', { roomId: rId, studentId, code: 'SESSION_NOT_FOUND', message: 'Class session not found.' });
      return;
    }
    const removed = await isParticipantRemovedPersistent(rId, studentId, isMongoConnected).catch(() => true);
    if (removed) {
      socket.emit('join_rejected', { roomId: rId, studentId, code: 'REMOVED_FROM_CLASS', message: 'Removed from class.' });
      return;
    }
    const access = await verifyStudentOnlineAccess(studentId).catch(() => ({ allowed: false, reason: 'Verification failed.' }));
    if (!access.allowed) {
      socket.emit('join_rejected', { roomId: rId, studentId, code: 'ONLINE_BATCH_REQUIRED', message: access.reason });
      return;
    }
    socket.join(`${rId}_waiting_${studentId}`);
    socket.join(`student_${studentId}`);
    console.log(`👤 [Student Login] ${user.name} (${studentId}) listening to waiting room ${rId}`);
  });

  // Student clicks "Join Live Class Now" (identity forced from verified JWT; fails closed on DB outage)
  const handleIncomingJoinRequest = async (payload = {}) => {
    const user = socket.data.user;
    if (!user || user.role !== 'student') {
      recordSocketPermissionDenial(socket, 'FORBIDDEN_ROLE', 'Student role required.');
      return;
    }
    if (!isMongoConnected || !isSecurityIndexesVerified() || !revocationSyncHealthy) {
      socket.emit('auth_error', { code: 'AUTH_VERIFICATION_UNAVAILABLE', message: 'Authorization unavailable.' });
      socket.disconnect(true);
      return;
    }
    const roomId = String(payload.roomId || payload.sessionId || '').trim();
    const studentId = user.instituteId;
    const studentName = user.name || 'Student';
    const batch = payload.student?.batch || payload.batch || 'AI & Digital Marketing';
    if (!roomId || !studentId) return;
    if (normId(streamSessionId) !== 'DASHBOARD' && normId(roomId) !== normId(streamSessionId)) {
      socket.emit('join_rejected', { roomId, studentId, code: 'FORBIDDEN_SESSION', message: 'Stream token not scoped for this session.' });
      return;
    }

    const sessionExists = await Session.exists({ sessionId: roomId }).catch(() => null);
    if (!sessionExists) {
      socket.emit('join_rejected', { roomId, studentId, code: 'SESSION_NOT_FOUND', message: 'Class session not found.' });
      return;
    }

    const removed = await isParticipantRemovedPersistent(roomId, studentId, isMongoConnected).catch(() => true);
    if (removed) {
      socket.emit('join_rejected', { roomId, studentId, code: 'REMOVED_FROM_CLASS', message: 'You were removed from this class.' });
      return;
    }

    const access = await verifyStudentOnlineAccess(studentId).catch(() => ({
      allowed: false,
      reason: 'Could not verify Online Batch enrollment.',
    }));
    if (!access.allowed) {
      socket.emit('join_rejected', {
        roomId,
        studentId,
        code: 'ONLINE_BATCH_REQUIRED',
        message: access.reason,
      });
      return;
    }

    socket.join(`${roomId}_waiting_${studentId}`);
    socket.join(`student_${studentId}`);

    const room = getOrCreateLiveRoom(roomId);
    delete room.rejectedStudents[studentId];

    const existing = room.pendingRequests.find((r) => normId(r.instituteId) === studentId);
    if (!existing) {
      room.pendingRequests.push({
        instituteId: studentId,
        name: studentName,
        batch: access.onlineBatch?.batch_name || batch,
        sessionId: roomId,
        roomId,
        requestedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      });
    }

    console.log(`📥 [Socket Join Request] Student ${studentName} (${studentId}) requested room ${roomId}`);
    broadcastPendingRequests(roomId);
  };

  socket.on('request_join_class', handleIncomingJoinRequest);
  socket.on('request_join', handleIncomingJoinRequest);

  // Student cancels waiting request (identity forced from verified JWT)
  const handleCancelRequest = (payload = {}) => {
    const user = socket.data.user;
    if (!user) return;
    const roomId = String(payload.roomId || payload.sessionId || '').trim();
    if (!roomId || (normId(streamSessionId) !== 'DASHBOARD' && normId(roomId) !== normId(streamSessionId))) return;
    const studentId = user.instituteId;
    const room = liveRooms[roomId];
    if (!room) return;
    room.pendingRequests = (room.pendingRequests || []).filter((r) => normId(r.instituteId) !== studentId);
    broadcastPendingRequests(roomId);
  };

  socket.on('cancel_join_request', handleCancelRequest);
  socket.on('cancel_request', handleCancelRequest);

  // Trainer clicks Accept or Reject on the Live Screen (Strict Trainer Owner)
  socket.on('trainer_respond_join', async ({ roomId, studentId, approved }) => {
    const rId = roomId || socket.roomId || socket.data.streamSessionId;
    if (!(await verifySocketSensitiveOp(socket, rId, { requireTrainer: true }))) return;
    console.log(`📢 [Trainer Decision] Student ${studentId} -> ${approved ? 'APPROVED' : 'REJECTED'}`);
    await processJoinDecision(rId, studentId, approved);
  });

  socket.on('trainer_mute_student', async ({ roomId, studentId }) => {
    const rId = roomId || socket.roomId || socket.data.streamSessionId;
    if (!(await verifySocketSensitiveOp(socket, rId, { requireTrainer: true }))) return;
    muteStudentInRoom(rId, studentId);
  });

  socket.on('trainer_unmute_student', async ({ roomId, studentId }) => {
    const rId = roomId || socket.roomId || socket.data.streamSessionId;
    if (!(await verifySocketSensitiveOp(socket, rId, { requireTrainer: true }))) return;
    unmuteStudentInRoom(rId, studentId);
  });

  socket.on('trainer_remove_student', async ({ roomId, studentId }) => {
    const rId = roomId || socket.roomId || socket.data.streamSessionId;
    if (!(await verifySocketSensitiveOp(socket, rId, { requireTrainer: true }))) return;
    await removeStudentFromRoom(rId, studentId, socket.data.user.instituteId);
  });

  // Student sends question in "Ask Trainer" (Approved student only)
  socket.on('ask_question', async ({ roomId, text }) => {
    const rId = roomId || socket.roomId || socket.data.streamSessionId;
    if (!socket.data.user || socket.data.user.role !== 'student') {
      recordSocketPermissionDenial(socket, 'FORBIDDEN_ROLE', 'Student role required.');
      return;
    }
    if (!(await verifySocketSensitiveOp(socket, rId, { requireApprovedStudent: true }))) return;
    const room = getOrCreateLiveRoom(rId);

    const studentId = socket.data.user.instituteId;
    const studentName = socket.data.user.name || 'Student';

    const msg = {
      id: `msg-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      roomId: rId,
      studentId,
      studentName,
      sender: studentName,
      fromRole: 'student',
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    if (!room.messagesByStudent[studentId]) {
      room.messagesByStudent[studentId] = [];
    }
    room.messagesByStudent[studentId].push(msg);

    // Send only to the asking student
    socket.emit('new_message', msg);

    // Send to trainers inside this room AND all connected trainer dashboard sockets
    io.to(`${rId}_trainers`).emit('trainer_received_question', msg);
    io.to('all_trainers').emit('trainer_received_question', msg);
    if (room.trainerSocketId) {
      io.to(room.trainerSocketId).emit('trainer_received_question', msg);
    }
  });

  // Trainer replies to a specific student (Strict Trainer Owner)
  socket.on('trainer_reply', async ({ roomId, studentId, text }) => {
    const rId = roomId || socket.roomId || socket.data.streamSessionId;
    if (!(await verifySocketSensitiveOp(socket, rId, { requireTrainer: true }))) return;
    const room = getOrCreateLiveRoom(rId);

    const existingStudentMsg = (room.messagesByStudent[studentId] || []).find(
      (m) => m.studentName
    );
    const replyMsg = {
      id: `reply-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      studentId,
      studentName: existingStudentMsg?.studentName || studentId,
      sender: socket.user.name,
      fromRole: 'trainer',
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    if (!room.messagesByStudent[studentId]) {
      room.messagesByStudent[studentId] = [];
    }
    room.messagesByStudent[studentId].push(replyMsg);

    // Send to that specific student's private channel ONLY
    io.to(`${roomId}_student_${studentId}`).emit('new_message', replyMsg);

    // Send back to trainer sockets so trainer's chat thread updates immediately
    io.to(`${roomId}_trainers`).emit('trainer_reply_sent', replyMsg);
    io.to('all_trainers').emit('trainer_reply_sent', replyMsg);
  });

  // Web chat bridge: routes student chat into private trainer Q&A alert or trainer reply broadcast
  socket.on('send_message', async ({ roomId, msg }) => {
    if (!msg || !msg.text) return;
    const rId = roomId || socket.roomId || socket.data.streamSessionId;
    const user = socket.data.user;
    if (!user) return;
    const isTrainerMsg = user.role === 'trainer';
    if (isTrainerMsg) {
      if (!(await verifySocketSensitiveOp(socket, rId, { requireTrainer: true }))) return;
      socket.to(rId).emit('new_message', {
        ...msg,
        fromRole: 'trainer',
        sender: user.name || 'Trainer',
      });
    } else {
      if (!(await verifySocketSensitiveOp(socket, rId, { requireApprovedStudent: true }))) return;
      const room = getOrCreateLiveRoom(rId);
      const studentId = user.instituteId;
      const studentName = user.name || 'Student';
      const normalized = {
        id: msg.id || `msg-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
        roomId: rId,
        studentId,
        studentName,
        sender: studentName,
        fromRole: 'student',
        text: msg.text,
        timestamp: msg.time || msg.timestamp || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      if (!room.messagesByStudent[studentId]) room.messagesByStudent[studentId] = [];
      room.messagesByStudent[studentId].push(normalized);
      io.to(`${rId}_trainers`).emit('trainer_received_question', normalized);
      io.to('all_trainers').emit('trainer_received_question', normalized);
      if (room.trainerSocketId) {
        io.to(room.trainerSocketId).emit('trainer_received_question', normalized);
      }
    }
  });

  // Trainer switches Main Area Mode (Strict Trainer Owner)
  socket.on('switch_mode', async ({ roomId, mode }) => {
    const rId = roomId || socket.roomId || socket.data.streamSessionId;
    if (!mode) return;
    if (!(await verifySocketSensitiveOp(socket, rId, { requireTrainer: true }))) return;
    const room = getOrCreateLiveRoom(rId);
    room.mode = mode;
    io.to(rId).emit('mode_switched', { mode });
  });

  // Real-time Cross-App Screen Share Frame Relay (Strict Trainer Owner)
  socket.on('screen_frame', async ({ roomId, frame, seq }) => {
    const rId = roomId || socket.roomId || socket.data.streamSessionId;
    if (!(await verifySocketSensitiveOp(socket, rId, { requireTrainer: true }))) return;
    const room = getOrCreateLiveRoom(rId);
    const frameSeq = Number(seq) || 0;
    if (
      frameSeq > 3 &&
      room.isScreenSharing &&
      room.screenFrameSeq > 0 &&
      frameSeq < room.screenFrameSeq &&
      room.screenFrameSeq - frameSeq < 200
    ) {
      return;
    }
    room.isScreenSharing = true;
    room.latestScreenFrame = frame;
    room.screenFrameSeq = frameSeq > 0 ? frameSeq : (room.screenFrameSeq || 0) + 1;
    room.screenPresenterId = socket.data.user.instituteId;
    room.screenPresenterName = socket.data.user.name || 'Presenter';
    room.screenPresenterRole = 'trainer';
    if (room.mode !== 'screen') {
      room.mode = 'screen';
      io.to(rId).emit('mode_switched', { mode: 'screen' });
    }
    socket.to(rId).emit('screen_frame', {
      frame,
      active: true,
      seq: room.screenFrameSeq,
      presenterId: room.screenPresenterId,
      presenterName: room.screenPresenterName,
      presenterRole: room.screenPresenterRole,
    });
  });

  // Screen Share Status Toggle (Strict Trainer Owner)
  socket.on('screen_share_state', async ({ roomId, active }) => {
    const rId = roomId || socket.roomId || socket.data.streamSessionId;
    if (!(await verifySocketSensitiveOp(socket, rId, { requireTrainer: true }))) return;
    const room = getOrCreateLiveRoom(rId);
    room.isScreenSharing = !!active;
    if (!active) {
      room.latestScreenFrame = null;
      room.screenFrameSeq = 0;
      room.screenPresenterId = '';
      room.screenPresenterName = '';
      room.screenPresenterRole = '';
      if (room.mode === 'screen') {
        room.mode = 'video';
        io.to(rId).emit('mode_switched', { mode: 'video' });
      }
    } else {
      room.mode = 'screen';
      room.screenPresenterId = socket.data.user.instituteId;
      room.screenPresenterName = socket.data.user.name || 'Presenter';
      room.screenPresenterRole = 'trainer';
      io.to(rId).emit('mode_switched', { mode: 'screen' });
    }
    socket.to(rId).emit('screen_share_state', {
      active: !!active,
      presenterId: room.screenPresenterId,
      presenterName: room.screenPresenterName,
      presenterRole: room.screenPresenterRole,
    });
  });

  // Real-time Camera Video Call Frame Relay (Trainer OR Approved Student — independent of mic mute!)
  socket.on('video_frame', ({ roomId, frame }) => {
    if (!isMongoConnected || !isSecurityIndexesVerified() || !revocationSyncHealthy) {
      socket.emit('auth_error', { code: 'AUTH_VERIFICATION_UNAVAILABLE', message: 'Authorization unavailable.' });
      socket.disconnect(true);
      return;
    }
    const rId = roomId || socket.roomId || socket.data.streamSessionId;
    const user = socket.data.user;
    if (!user || !frame || !rId || normId(rId) !== normId(streamSessionId) || normId(streamSessionId) === 'DASHBOARD') return;
    const sKey = user.instituteId;
    if (user.role !== 'trainer') {
      const existingRoom = liveRooms[rId];
      if (existingRoom?.removedStudents?.[sKey]) {
        socket.disconnect(true);
        return;
      }
      if (!existingRoom?.approvedStudents?.[sKey]) {
        recordSocketPermissionDenial(socket, 'APPROVAL_REQUIRED', 'Approval required to publish camera.');
        return;
      }
    }
    const room = getOrCreateLiveRoom(rId);
    if (user.role === 'trainer') {
      room.trainerCameraOn = true;
      room.latestTrainerVideoFrame = frame;
    }
    socket.volatile.to(rId).emit('video_frame', {
      frame,
      senderId: sKey,
      senderRole: user.role,
      senderName: user.name || 'Participant',
    });
  });

  // Camera / Mic State Sync (Identity from verified JWT; mic mute enforced)
  socket.on('media_state', ({ roomId, isMicOn, isCameraOn }) => {
    if (!isMongoConnected || !isSecurityIndexesVerified() || !revocationSyncHealthy) {
      socket.emit('auth_error', { code: 'AUTH_VERIFICATION_UNAVAILABLE', message: 'Authorization unavailable.' });
      socket.disconnect(true);
      return;
    }
    const rId = roomId || socket.roomId || socket.data.streamSessionId;
    const user = socket.data.user;
    if (!user || !rId || normId(rId) !== normId(streamSessionId) || normId(streamSessionId) === 'DASHBOARD') return;
    const sKey = user.instituteId;
    const existingRoom = liveRooms[rId];
    if (user.role !== 'trainer' && (!existingRoom || existingRoom.removedStudents?.[sKey] || !existingRoom.approvedStudents?.[sKey])) return;
    const room = getOrCreateLiveRoom(rId);
    const effectiveMicOn = user.role !== 'trainer' && room.mutedStudents?.[sKey] ? false : isMicOn;
    if (user.role === 'trainer') {
      if (typeof effectiveMicOn === 'boolean') room.trainerMicOn = effectiveMicOn;
      if (typeof isCameraOn === 'boolean') {
        room.trainerCameraOn = isCameraOn;
        if (!isCameraOn) room.latestTrainerVideoFrame = null;
      }
    }
    socket.to(rId).emit('media_state', {
      isMicOn: effectiveMicOn,
      isCameraOn,
      senderId: sKey,
      senderRole: user.role,
      senderName: user.name || 'Participant',
    });
  });

  // Real-time WebRTC Signaling Relay (fromId forced from verified JWT)
  socket.on('webrtc_signal', async ({ roomId, toId, signal } = {}) => {
    const rId = roomId || socket.roomId || socket.data.streamSessionId;
    const user = socket.data.user;
    const target = normId(toId);
    if (!user || !target || !signal || socket.data.streamSessionId === 'DASHBOARD') return;
    if (!(await verifySocketSensitiveOp(socket, rId, { requireApprovedStudent: user.role !== 'trainer' }))) return;
    io.to(`${rId}_peer_${target}`).emit('webrtc_signal', {
      roomId: rId,
      fromId: user.instituteId,
      fromRole: user.role,
      fromName: user.name || 'Participant',
      toId: target,
      signal,
    });
  });

  socket.on('webrtc_ready', ({ roomId } = {}) => {
    if (!isMongoConnected || !isSecurityIndexesVerified() || !revocationSyncHealthy) {
      socket.emit('auth_error', { code: 'AUTH_VERIFICATION_UNAVAILABLE', message: 'Authorization unavailable.' });
      socket.disconnect(true);
      return;
    }
    const rId = roomId || socket.roomId || socket.data.streamSessionId;
    const user = socket.data.user;
    if (!user || !socket.roomId || !rId || normId(rId) !== normId(streamSessionId) || normId(streamSessionId) === 'DASHBOARD') return;
    socket.to(rId).emit('webrtc_ready', {
      peerId: user.instituteId,
      role: user.role,
    });
  });

  // Real-time Microphone Audio Stream Relay (Identity from verified JWT; drops muted/unapproved students)
  socket.on('audio_chunk', ({ roomId, audio }) => {
    if (!isMongoConnected || !isSecurityIndexesVerified() || !revocationSyncHealthy) {
      socket.emit('auth_error', { code: 'AUTH_VERIFICATION_UNAVAILABLE', message: 'Authorization unavailable.' });
      socket.disconnect(true);
      return;
    }
    const rId = roomId || socket.roomId || socket.data.streamSessionId;
    const user = socket.data.user;
    const room = liveRooms[rId];
    if (!user || !room || !rId || normId(rId) !== normId(streamSessionId) || normId(streamSessionId) === 'DASHBOARD') return;
    const sKey = user.instituteId;
    if (user.role !== 'trainer' && (room.removedStudents?.[sKey] || !room.approvedStudents?.[sKey] || room.mutedStudents?.[sKey])) {
      return;
    }
    socket.to(rId).emit('audio_chunk', { audio, senderId: sKey });
  });

  socket.on('pcm_audio', ({ roomId, pcm, sr, webrtcOwnerId }) => {
    if (!isMongoConnected || !isSecurityIndexesVerified() || !revocationSyncHealthy) {
      socket.emit('auth_error', { code: 'AUTH_VERIFICATION_UNAVAILABLE', message: 'Authorization unavailable.' });
      socket.disconnect(true);
      return;
    }
    const rId = roomId || socket.roomId || socket.data.streamSessionId;
    const user = socket.data.user;
    const room = liveRooms[rId];
    if (!user || !room || !pcm || !rId || normId(rId) !== normId(streamSessionId) || normId(streamSessionId) === 'DASHBOARD') return;
    const sKey = user.instituteId;
    if (user.role !== 'trainer' && (room.removedStudents?.[sKey] || !room.approvedStudents?.[sKey] || room.mutedStudents?.[sKey])) {
      return;
    }
    socket.volatile.to(rId).emit('pcm_audio', webrtcOwnerId ? { pcm, sr, senderId: sKey, webrtcOwnerId } : { pcm, sr, senderId: sKey });
  });

  // Whiteboard drawing / shape event (Strict Trainer Owner)
  socket.on('whiteboard_action', async ({ roomId, action }) => {
    const rId = roomId || socket.roomId || socket.data.streamSessionId;
    if (!(await verifySocketSensitiveOp(socket, rId, { requireTrainer: true }))) return;
    const room = getOrCreateLiveRoom(rId);
    if (action) {
      room.whiteboardActions.push(action);
      if (room.mode !== 'whiteboard') {
        room.mode = 'whiteboard';
        io.to(rId).emit('mode_switched', { mode: 'whiteboard' });
      }
      socket.to(rId).emit('whiteboard_action', action);
    }
  });

  // Whiteboard slide background image sync (Strict Trainer Owner)
  socket.on('whiteboard_slide', async ({ roomId, slide }) => {
    const rId = roomId || socket.roomId || socket.data.streamSessionId;
    if (!(await verifySocketSensitiveOp(socket, rId, { requireTrainer: true }))) return;
    const room = getOrCreateLiveRoom(rId);
    room.whiteboardSlide = slide || null;
    if (slide && room.mode !== 'whiteboard') {
      room.mode = 'whiteboard';
      io.to(rId).emit('mode_switched', { mode: 'whiteboard' });
    }
    socket.to(rId).emit('whiteboard_slide', { slide: room.whiteboardSlide });
  });

  // Whiteboard undo last stroke or action (Strict Trainer Owner)
  socket.on('whiteboard_undo', async ({ roomId, strokeId, count }) => {
    const rId = roomId || socket.roomId || socket.data.streamSessionId;
    if (!(await verifySocketSensitiveOp(socket, rId, { requireTrainer: true }))) return;
    const room = getOrCreateLiveRoom(rId);
    if (strokeId) {
      room.whiteboardActions = room.whiteboardActions.filter((a) => a.strokeId !== strokeId);
    } else {
      const removeCount = Math.max(1, Number(count) || 1);
      for (let i = 0; i < removeCount && room.whiteboardActions.length > 0; i += 1) {
        room.whiteboardActions.pop();
      }
    }
    socket.to(rId).emit('whiteboard_history', room.whiteboardActions);
  });

  // Legacy line event support (Strict Trainer Owner)
  const handleLegacyLine = async ({ roomId, line, x0, y0, x1, y1, color, size } = {}) => {
    const rId = roomId || socket.roomId || socket.data.streamSessionId;
    if (!(await verifySocketSensitiveOp(socket, rId, { requireTrainer: true }))) return;
    const room = getOrCreateLiveRoom(rId);
    const action = line ? { tool: 'pen', ...line } : { tool: 'pen', x0, y0, x1, y1, color, size };
    room.whiteboardActions.push(action);
    if (room.mode !== 'whiteboard') {
      room.mode = 'whiteboard';
      io.to(rId).emit('mode_switched', { mode: 'whiteboard' });
    }
    socket.to(rId).emit('whiteboard_action', action);
  };
  socket.on('whiteboard_draw', handleLegacyLine);
  socket.on('whiteboard_draw_line', handleLegacyLine);

  // Whiteboard clear (Strict Trainer Owner)
  const handleClearBoardEvent = async ({ roomId } = {}) => {
    const rId = roomId || socket.roomId || socket.data.streamSessionId;
    if (!(await verifySocketSensitiveOp(socket, rId, { requireTrainer: true }))) return;
    const room = getOrCreateLiveRoom(rId);
    room.whiteboardActions = [];
    room.whiteboardSlide = null;
    io.to(rId).emit('whiteboard_cleared');
  };
  socket.on('whiteboard_clear', handleClearBoardEvent);
  socket.on('whiteboard_cleared', handleClearBoardEvent);

  // Whiteboard grid toggle (Strict Trainer Owner)
  socket.on('whiteboard_grid', async ({ roomId, showGrid }) => {
    const rId = roomId || socket.roomId || socket.data.streamSessionId;
    if (!(await verifySocketSensitiveOp(socket, rId, { requireTrainer: true }))) return;
    const room = getOrCreateLiveRoom(rId);
    room.showGrid = showGrid !== false;
    socket.to(rId).emit('whiteboard_grid', { showGrid: room.showGrid });
  });

  // Live Emoji Reaction Broadcast (Identity forced from JWT; approved students or trainer only)
  socket.on('send_reaction', async ({ id, roomId, emoji }) => {
    if (!emoji) return;
    const rId = roomId || socket.roomId || socket.data.streamSessionId;
    const user = socket.data.user;
    if (!user || !rId || normId(rId) !== normId(streamSessionId) || normId(streamSessionId) === 'DASHBOARD') return;
    if (!(await verifySocketSensitiveOp(socket, rId, { requireApprovedStudent: user.role !== 'trainer' }))) return;
    const payload = {
      id: id || `react-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      emoji,
      senderName: user.name || 'Participant',
      senderRole: user.role,
      senderId: user.instituteId,
      timestamp: Date.now(),
    };
    socket.to(rId).emit('reaction_received', payload);
  });

  // Student hand raise toggle (Identity forced from JWT; approved student or trainer)
  socket.on('student_hand_raise', async (payload = {}) => {
    const { roomId, handRaised } = payload || {};
    const rId = roomId || socket.roomId || socket.data.streamSessionId;
    const user = socket.data.user;
    if (!user || !rId || normId(rId) !== normId(streamSessionId) || normId(streamSessionId) === 'DASHBOARD') return;
    if (!(await verifySocketSensitiveOp(socket, rId, { requireApprovedStudent: user.role !== 'trainer' }))) return;
    const sName = user.name || 'Student';
    const sId = user.instituteId;
    console.log(`✋ [Hand Raise Query] ${sName} (${sId}) -> handRaised: ${handRaised} in room ${rId}`);
    updateAndBroadcastHandRaise(rId, sId, sName, !!handRaised);
  });

  // End live broadcast by trainer (Strict Trainer Owner)
  socket.on('end_class', async ({ roomId }) => {
    const rId = roomId || socket.roomId || socket.data.streamSessionId;
    if (!(await verifySocketSensitiveOp(socket, rId, { requireTrainer: true }))) return;
    resetLiveRoomOnEnd(rId);
    try {
      if (isMongoConnected) {
        await Session.deleteOne({ sessionId: 'SES-LIVE-101', startDate: '' });
        await Session.updateMany(
          { status: 'live' },
          { status: 'upcoming', countdownBadge: 'Scheduled', startedAgo: '' }
        );
      } else {
        memorySessions.forEach((s) => {
          if (s.status === 'live') {
            s.status = 'upcoming';
            s.countdownBadge = 'Scheduled';
          }
        });
      }
      const { liveSession, upcomingSessions } = await getActiveSessionsPayload();
      io.to('authenticated_users').emit('sessions_updated', {
        liveSession,
        upcomingSessions,
      });
    } catch (e) {
      console.error('End class DB sync error:', e.message);
    }
  });

  // Leave live class by student or trainer (identity forced from verified JWT)
  socket.on('leave_class', ({ roomId } = {}) => {
    const rId = socket.roomId || roomId || socket.data.streamSessionId;
    const usr = socket.data.user;
    if (rId && normId(rId) === normId(streamSessionId) && liveRooms[rId] && usr) {
      const room = liveRooms[rId];
      const wasPresent = (room.participants || []).some((p) => p.instituteId === usr.instituteId);
      room.participants = (room.participants || []).filter((p) => p.instituteId !== usr.instituteId);
      if (wasPresent && usr.role === 'student') {
        room.liveStudentCount = Math.max(1, (room.liveStudentCount || 28) - 1);
      }
      const currentCount = room.liveStudentCount || 27;
      io.to(rId).emit('room_state', {
        participantCount: currentCount,
        mode: room.mode,
        participants: room.participants,
      });
      io.to(rId).emit('user_left', {
        name: usr.name || 'Student',
        role: usr.role || 'student',
        instituteId: usr.instituteId,
        participantCount: currentCount,
        participants: room.participants,
      });
      console.log(`🚪 [Leave Class] ${usr.name} (${usr.instituteId}) left room ${rId}. Remaining: ${currentCount}`);
    }
  });

  socket.on('disconnect', () => {
    if (socket.roomId && liveRooms[socket.roomId]) {
      const room = liveRooms[socket.roomId];
      if (socket.user) {
        const wasPresent = (room.participants || []).some((p) => p.instituteId === socket.user.instituteId);
        room.participants = (room.participants || []).filter(
          (p) => p.instituteId !== socket.user.instituteId
        );
        if (wasPresent && socket.user.role === 'student') {
          room.liveStudentCount = Math.max(1, (room.liveStudentCount || 28) - 1);
        }
        const currentCount = room.liveStudentCount || 27;
        io.to(socket.roomId).emit('room_state', {
          participantCount: currentCount,
          mode: room.mode,
          participants: room.participants,
        });
        io.to(socket.roomId).emit('user_left', {
          name: socket.user.name || 'Student',
          role: socket.user.role || 'student',
          instituteId: socket.user.instituteId,
          participantCount: currentCount,
          participants: room.participants,
        });
        console.log(`🔌 [Disconnect] ${socket.user.name} disconnected from room ${socket.roomId}`);
      }
    }
  });
});

// Dedicated /voice namespace handler (Authenticated via socket_stream token)
voiceNs.on('connection', (vSocket) => {
  const authUser = vSocket.data.user;
  const connId = vSocket.data.connectionId;
  const streamSessionId = vSocket.data.streamSessionId;

  const hbTimer = setInterval(async () => {
    const ok = await renewStreamSlot({
      participantId: authUser.instituteId,
      sessionId: streamSessionId,
      channel: 'socket_voice',
      connectionId: connId,
      isMongoConnected,
    });
    if (!ok) {
      clearInterval(hbTimer);
      try { vSocket.disconnect(true); } catch (_) {}
    }
  }, 15000);

  vSocket.on('join_voice', ({ roomId } = {}) => {
    if (!isMongoConnected || !isSecurityIndexesVerified() || !revocationSyncHealthy) {
      vSocket.emit('auth_error', { code: 'AUTH_VERIFICATION_UNAVAILABLE', message: 'Authorization unavailable.' });
      vSocket.disconnect(true);
      return;
    }
    const rId = String(roomId || streamSessionId || '').trim();
    if (!rId || normId(rId) !== normId(streamSessionId) || normId(rId) === 'DASHBOARD') return;
    const nextPeerKey = authUser.instituteId;
    if (vSocket.roomId && vSocket.peerKey) {
      markVoiceUserActive(vSocket.roomId, vSocket.peerKey, -1);
    }
    vSocket.join(rId);
    vSocket.roomId = rId;
    vSocket.instituteId = nextPeerKey;
    vSocket.peerKey = nextPeerKey;
    markVoiceUserActive(rId, nextPeerKey, 1);
    if (authUser.role !== 'trainer') {
      vSocket.join(`${rId}_students`);
    }
  });

  vSocket.on('disconnect', () => {
    clearInterval(hbTimer);
    if (vSocket.roomId && vSocket.peerKey) {
      markVoiceUserActive(vSocket.roomId, vSocket.peerKey, -1);
      vSocket.peerKey = '';
    }
    releaseStreamSlot({
      participantId: authUser.instituteId,
      sessionId: streamSessionId,
      channel: 'socket_voice',
      connectionId: connId,
      isMongoConnected,
    });
  });

  vSocket.on('pcm_audio', ({ roomId, pcm, sr, webrtcOwnerId } = {}) => {
    if (!isMongoConnected || !isSecurityIndexesVerified() || !revocationSyncHealthy) {
      vSocket.emit('auth_error', { code: 'AUTH_VERIFICATION_UNAVAILABLE', message: 'Authorization unavailable.' });
      vSocket.disconnect(true);
      return;
    }
    const rId = roomId || vSocket.roomId || streamSessionId;
    if (!rId || normId(rId) !== normId(streamSessionId) || normId(streamSessionId) === 'DASHBOARD') return;
    const room = liveRooms[rId];
    const sKey = authUser.instituteId;
    if (authUser.role !== 'trainer' && (!room || room.removedStudents?.[sKey] || !room.approvedStudents?.[sKey] || room.mutedStudents?.[sKey])) {
      return;
    }
    if (pcm) {
      const payload = webrtcOwnerId ? { pcm, sr, senderId: sKey, webrtcOwnerId } : { pcm, sr, senderId: sKey };
      vSocket.volatile.to(rId).emit('pcm_audio', payload);
      const mainRoomSids = io.sockets?.adapter?.rooms?.get(rId);
      if (mainRoomSids && mainRoomSids.size > 0) {
        for (const sid of mainRoomSids) {
          const clientSock = io.sockets.sockets.get(sid);
          if (!clientSock) continue;
          const pk = normId(clientSock.user && clientSock.user.instituteId);
          if (sKey && pk === sKey) continue;
          if (!pk || !isVoiceUserActive(rId, pk)) {
            clientSock.volatile.emit('pcm_audio', payload);
          }
        }
      }
    }
  });

  vSocket.on('audio_chunk', ({ roomId, audio } = {}) => {
    if (!isMongoConnected || !isSecurityIndexesVerified() || !revocationSyncHealthy) {
      vSocket.emit('auth_error', { code: 'AUTH_VERIFICATION_UNAVAILABLE', message: 'Authorization unavailable.' });
      vSocket.disconnect(true);
      return;
    }
    const rId = roomId || vSocket.roomId || streamSessionId;
    if (!rId || normId(rId) !== normId(streamSessionId) || normId(streamSessionId) === 'DASHBOARD') return;
    const room = liveRooms[rId];
    const sKey = authUser.instituteId;
    if (authUser.role !== 'trainer' && (!room || room.removedStudents?.[sKey] || !room.approvedStudents?.[sKey] || room.mutedStudents?.[sKey])) {
      return;
    }
    if (audio) {
      const payload = { audio, senderId: sKey };
      vSocket.to(rId).emit('audio_chunk', payload);
      const mainRoomSids = io.sockets?.adapter?.rooms?.get(rId);
      if (mainRoomSids && mainRoomSids.size > 0) {
        for (const sid of mainRoomSids) {
          const clientSock = io.sockets.sockets.get(sid);
          if (!clientSock) continue;
          const pk = normId(clientSock.user && clientSock.user.instituteId);
          if (sKey && pk === sKey) continue;
          if (!pk || !isVoiceUserActive(rId, pk)) {
            clientSock.emit('audio_chunk', payload);
          }
        }
      }
    }
  });
});

const os = require('os');

function getLocalIp() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return '192.168.31.224';
}

const PORT = Number(process.env.PORT_OVERRIDE || process.env.PORT || 5001);
const HTTPS_PORT = process.env.HTTPS_PORT || 5443;
const certKeyPath = path.join(__dirname, 'certs', 'server.key');
const certCrtPath = path.join(__dirname, 'certs', 'server.crt');

function sendWsControlFrame(socket, opcode, payload = Buffer.alloc(0)) {
  if (!socket || !socket.writable) return;
  const len = Math.min(payload.length, 125);
  const frame = Buffer.alloc(2 + len);
  frame[0] = 0x80 | (opcode & 0x0f);
  frame[1] = len;
  if (len > 0) payload.copy(frame, 2, 0, len);
  try {
    socket.write(frame);
  } catch (e) {}
}

const IMA_INDEX_TABLE = [
  -1, -1, -1, -1, 2, 4, 6, 8,
  -1, -1, -1, -1, 2, 4, 6, 8,
];

const IMA_STEP_TABLE = [
  7, 8, 9, 10, 11, 12, 13, 14, 16, 17,
  19, 21, 23, 25, 28, 31, 34, 37, 41, 45,
  50, 55, 60, 66, 73, 80, 88, 97, 107, 118,
  130, 143, 157, 173, 190, 209, 230, 253, 279, 307,
  337, 371, 408, 449, 494, 544, 598, 658, 724, 796,
  876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066,
  2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358,
  5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899,
  15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767,
];

function decodeImaAdpcmToPcm(adpcmBuf) {
  if (!adpcmBuf || adpcmBuf.length < 4) return null;
  let predictor = adpcmBuf.readInt16LE(0);
  let stepIndex = Math.max(0, Math.min(88, adpcmBuf[2]));
  const oddRemaining = adpcmBuf[3] & 1;
  const packedBytes = adpcmBuf.length - 4;
  const totalSamples = packedBytes === 0 ? 1 : 1 + packedBytes * 2 - oddRemaining;
  const pcm = Buffer.allocUnsafe(totalSamples * 2);
  pcm.writeInt16LE(predictor, 0);

  let sampleIdx = 1;
  const stepNibble = (nibble) => {
    const step = IMA_STEP_TABLE[stepIndex];
    let delta = step >> 3;
    if (nibble & 4) delta += step;
    if (nibble & 2) delta += step >> 1;
    if (nibble & 1) delta += step >> 2;
    predictor = nibble & 8 ? predictor - delta : predictor + delta;
    if (predictor > 32767) predictor = 32767;
    else if (predictor < -32768) predictor = -32768;
    stepIndex += IMA_INDEX_TABLE[nibble];
    if (stepIndex < 0) stepIndex = 0;
    else if (stepIndex > 88) stepIndex = 88;
    pcm.writeInt16LE(predictor, sampleIdx * 2);
    sampleIdx += 1;
  };

  for (let b = 4; b < adpcmBuf.length && sampleIdx < totalSamples; b += 1) {
    const byteVal = adpcmBuf[b];
    stepNibble(byteVal & 0x0f);
    if (sampleIdx < totalSamples) {
      stepNibble((byteVal >> 4) & 0x0f);
    }
  }
  return pcm;
}

function rejectUpgradeHttp(socket, statusLine, bodyText) {
  try {
    socket.write(`${statusLine}\r\nContent-Type: text/plain\r\nConnection: close\r\n\r\n${bodyText}`);
  } catch (_) {}
  try { socket.destroy(); } catch (_) {}
}

function attachNativeStreamUpgrade(targetServer) {
  if (!targetServer || targetServer.__rzNativeStreamAttached) return;
  targetServer.__rzNativeStreamAttached = true;

  targetServer.on('upgrade', async (req, socket, head) => {
    const rawUrl = String(req.url || '');
    if (!rawUrl.startsWith('/native-stream')) return;

    const wsKey = req.headers['sec-websocket-key'];
    if (!wsKey) {
      socket.destroy();
      return;
    }

    if (!isMongoConnected || !isSecurityIndexesVerified() || !revocationSyncHealthy) {
      rejectUpgradeHttp(socket, 'HTTP/1.1 503 Service Unavailable', 'Authorization verification unavailable');
      return;
    }

    // Require Authorization: Bearer <native_stream> header (never accept token in URL query string)
    const authHeader = String(req.headers['authorization'] || '');
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!bearerToken) {
      rejectUpgradeHttp(socket, 'HTTP/1.1 401 Unauthorized', 'Authorization header required');
      return;
    }

    let decoded;
    try {
      decoded = verifyJwtStrict(bearerToken, 'native_stream');
      await assertNotRevoked(decoded, isMongoConnected);
    } catch (err) {
      if (err && err.code === 'AUTH_VERIFICATION_UNAVAILABLE') {
        rejectUpgradeHttp(socket, 'HTTP/1.1 503 Service Unavailable', 'Authorization verification unavailable');
      } else {
        rejectUpgradeHttp(socket, 'HTTP/1.1 401 Unauthorized', 'Invalid, expired, or revoked stream token');
      }
      return;
    }

    let channelParam = 'screen';
    let queryRoomId = '';
    try {
      const parsed = new URL(rawUrl, 'http://localhost');
      channelParam = String(parsed.searchParams.get('channel') || 'screen').trim().toLowerCase();
      queryRoomId = String(parsed.searchParams.get('roomId') || '').trim();
    } catch (e) {}

    if (!['screen', 'audio'].includes(channelParam)) {
      rejectUpgradeHttp(socket, 'HTTP/1.1 400 Bad Request', 'Invalid native stream channel');
      return;
    }

    const sessionId = String(decoded.sessionId || '').trim();
    if (!sessionId || (queryRoomId && normId(queryRoomId) !== normId(sessionId))) {
      rejectUpgradeHttp(socket, 'HTTP/1.1 403 Forbidden', 'Token sessionId mismatch');
      return;
    }

    const participantId = normId(decoded.instituteId);
    const userId = String(decoded.id || decoded.sub || participantId);
    const presenterName = String(decoded.name || 'Trainer');
    const presenterRole = String(decoded.role || 'student').toLowerCase();
    if (presenterRole !== 'trainer') {
      rejectUpgradeHttp(socket, 'HTTP/1.1 403 Forbidden', 'Trainer role required');
      return;
    }

    const ownerCheck = await assertStrictTrainerSessionOwner(sessionId, { instituteId: participantId, role: presenterRole });
    if (!ownerCheck.ok) {
      const statusLine = ownerCheck.status === 503 ? 'HTTP/1.1 503 Service Unavailable' : 'HTTP/1.1 403 Forbidden';
      rejectUpgradeHttp(socket, statusLine, ownerCheck.message || 'Forbidden');
      return;
    }

    const nativeChannel = channelParam === 'audio' ? 'native_audio' : 'native_screen';
    const connectionId = crypto.randomUUID();
    const slotRes = await reserveStreamSlot({
      connectionId,
      userId,
      participantId,
      sessionId,
      channel: nativeChannel,
      isMongoConnected,
    });
    if (!slotRes.ok) {
      const statusLine = slotRes.status === 503 ? 'HTTP/1.1 503 Service Unavailable' : 'HTTP/1.1 429 Too Many Requests';
      rejectUpgradeHttp(socket, statusLine, slotRes.code || 'Connection limit exceeded');
      return;
    }

    const acceptKey = crypto
      .createHash('sha1')
      .update(`${wsKey}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
      .digest('base64');

    socket.setNoDelay(true);
    socket.setTimeout(90000);
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
        'Upgrade: websocket\r\n' +
        'Connection: Upgrade\r\n' +
        `Sec-WebSocket-Accept: ${acceptKey}\r\n` +
        'X-Rize-Caps: adpcm\r\n' +
        '\r\n'
    );

    const roomId = sessionId;
    const presenterId = participantId;
    activeNativeStreams.set(connectionId, {
      socket,
      userId,
      participantId,
      sessionId: normId(sessionId),
      channel: nativeChannel,
      connectedAt: Date.now(),
    });

    let cleanedUp = false;
    const hbTimer = setInterval(async () => {
      const ok = await renewStreamSlot({
        participantId,
        sessionId,
        channel: nativeChannel,
        connectionId,
        isMongoConnected,
      });
      if (!ok) {
        cleanupNativeStream();
        try { socket.destroy(); } catch (_) {}
      }
    }, 15000);

    const cleanupNativeStream = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      clearInterval(hbTimer);
      activeNativeStreams.delete(connectionId);
      releaseStreamSlot({
        participantId,
        sessionId,
        channel: nativeChannel,
        connectionId,
        isMongoConnected,
      });
    };

    socket.on('close', cleanupNativeStream);
    socket.on('end', cleanupNativeStream);
    socket.on('timeout', () => {
      cleanupNativeStream();
      try { socket.destroy(); } catch (_) {}
    });

    let recvBuf = head && head.length > 0 ? Buffer.from(head) : Buffer.alloc(0);
    let fragChunks = [];
    let fragOpcode = 0;

    const handleCompleteMessage = (opcode, msgBuf) => {
      if (opcode !== 0x2 || !msgBuf || msgBuf.length < 1) return;
      const msgType = msgBuf[0];
      if (msgType === 0x01 && msgBuf.length > 5) {
        const seq = msgBuf.readUInt32BE(1);
        const jpegBuf = Buffer.from(msgBuf.subarray(5));
        publishScreenFrameToRoom(roomId, {
          jpegBuf,
          seq,
          presenterId: presenterId || undefined,
          presenterName: presenterName || undefined,
          presenterRole: presenterRole || undefined,
        });
      } else if (msgType === 0x02 && msgBuf.length > 9) {
        const seq = msgBuf.readUInt32BE(1);
        const sr = msgBuf.readUInt32BE(5) || 24000;
        const pcmBuf = Buffer.from(msgBuf.subarray(9));
        emitInternalMediaPcmToRoom(roomId, pcmBuf, sr, seq, 'RW-MEDIA-AUDIO');
      } else if (msgType === 0x04 && msgBuf.length > 13) {
        const seq = msgBuf.readUInt32BE(1);
        const sr = msgBuf.readUInt32BE(5) || 24000;
        const pcmBuf = decodeImaAdpcmToPcm(msgBuf.subarray(9));
        if (pcmBuf) {
          emitInternalMediaPcmToRoom(roomId, pcmBuf, sr, seq, 'RW-MEDIA-AUDIO');
        }
      } else if (msgType === 0x03) {
        stopScreenShareInRoom(roomId);
      }
    };

    const parseBufferedFrames = () => {
      while (recvBuf.length >= 2) {
        const b0 = recvBuf[0];
        const b1 = recvBuf[1];
        const fin = (b0 & 0x80) !== 0;
        const opcode = b0 & 0x0f;
        const masked = (b1 & 0x80) !== 0;
        let payloadLen = b1 & 0x7f;
        let offset = 2;

        if (payloadLen === 126) {
          if (recvBuf.length < 4) return;
          payloadLen = recvBuf.readUInt16BE(2);
          offset = 4;
        } else if (payloadLen === 127) {
          if (recvBuf.length < 10) return;
          payloadLen = Number(recvBuf.readBigUInt64BE(2));
          offset = 10;
        }

        if (payloadLen > 12 * 1024 * 1024) {
          socket.destroy();
          return;
        }

        const maskLen = masked ? 4 : 0;
        if (recvBuf.length < offset + maskLen + payloadLen) return;

        const payload = Buffer.from(recvBuf.subarray(offset + maskLen, offset + maskLen + payloadLen));
        if (masked) {
          const m0 = recvBuf[offset];
          const m1 = recvBuf[offset + 1];
          const m2 = recvBuf[offset + 2];
          const m3 = recvBuf[offset + 3];
          const maskBytes = [m0, m1, m2, m3];
          for (let i = 0; i < payload.length; i += 1) {
            payload[i] ^= maskBytes[i & 3];
          }
        }

        recvBuf = recvBuf.subarray(offset + maskLen + payloadLen);

        if (opcode === 0x8) {
          sendWsControlFrame(socket, 0x8);
          socket.end();
          return;
        }
        if (opcode === 0x9) {
          sendWsControlFrame(socket, 0xA, payload);
          continue;
        }
        if (opcode === 0xA) {
          continue;
        }

        if (opcode === 0x1 || opcode === 0x2) {
          fragOpcode = opcode;
          fragChunks = [payload];
        } else if (opcode === 0x0) {
          fragChunks.push(payload);
        }

        if (fin && (fragOpcode === 0x1 || fragOpcode === 0x2)) {
          const complete = fragChunks.length === 1 ? fragChunks[0] : Buffer.concat(fragChunks);
          fragChunks = [];
          handleCompleteMessage(fragOpcode, complete);
        }
      }
    };

    socket.on('data', (chunk) => {
      recvBuf = recvBuf.length === 0 ? chunk : Buffer.concat([recvBuf, chunk]);
      parseBufferedFrames();
    });
    socket.on('error', () => {
      cleanupNativeStream();
    });
    if (recvBuf.length > 0) parseBufferedFrames();
  });
}

attachNativeStreamUpgrade(server);

initStore().then(() => {
  server.listen(PORT, '0.0.0.0', () => {
    const localIp = getLocalIp();
    console.log(`🚀 RizeWorld MERN Live Classroom Server running on:`);
    console.log(`   • Local (HTTP):   http://localhost:${PORT}`);
    console.log(`   • PC Web Portal:  http://${localIp}:${PORT}/pc/`);
    console.log(`   • Direct PC EXE:  http://${localIp}:${PORT}/RizeWorldLiveClass.exe`);
    console.log(`   • Download Page:  http://${localIp}:${PORT}/download`);
    console.log(`   • Direct APK URL: http://${localIp}:${PORT}/RizeWorldLiveClass.apk`);

      if (process.env.DISABLE_HTTPS !== 'true' && fs.existsSync(certKeyPath) && fs.existsSync(certCrtPath)) {
        try {
          const httpsServer = https.createServer(
            {
              key: fs.readFileSync(certKeyPath),
              cert: fs.readFileSync(certCrtPath),
            },
            app
          );
          httpsServer.on('error', (tlsErr) => {
            console.warn(`⚠️ HTTPS server skipped on port ${HTTPS_PORT} (${tlsErr.code || 'ERR'}):`, tlsErr.message);
          });
          httpsServer.listen(HTTPS_PORT, '0.0.0.0', () => {
            io.attach(httpsServer);
            attachNativeStreamUpgrade(httpsServer);
            console.log(`🔒 HTTPS Secure Portal running on:`);
            console.log(`   • Secure Web/PC:  https://${localIp}:${HTTPS_PORT}/pc/`);
            console.log(`   • Secure Local:   https://localhost:${HTTPS_PORT}/pc/`);
          });
        } catch (tlsErr) {
          console.warn('⚠️ HTTPS server startup skipped:', tlsErr.message);
        }
      }
    });
});
