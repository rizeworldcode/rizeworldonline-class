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
const { initAuthModels } = require('./models/ExternalModels');

const ALLOWED_ORIGINS = [
  'https://rizeworldclasses.in',
  'https://www.rizeworldclasses.in',
  'https://backend.rizeworldclasses.in',
  'https://appassets.androidplatform.net',
  'http://localhost:5174',
  'http://localhost:5173',
  'http://192.168.31.223:5174',
];

const corsOptions = {
  origin: (origin, callback) => {
    if (!origin || ALLOWED_ORIGINS.includes(origin)) {
      return callback(null, origin || true);
    }
    return callback(null, true);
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
  if (reqOrigin && ALLOWED_ORIGINS.includes(reqOrigin)) {
    res.header('Access-Control-Allow-Origin', reqOrigin);
    res.header('Access-Control-Allow-Credentials', 'true');
  } else {
    res.header('Access-Control-Allow-Origin', '*');
  }
  res.header('Access-Control-Allow-Methods', 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
  res.header('Vary', 'Origin');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});
app.use(express.json({ limit: '15mb' }));

const server = http.createServer(app);
const io = new Server(server, {
  perMessageDeflate: false,
  cors: {
    origin: (origin, callback) => callback(null, origin || '*'),
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Origin', 'X-Requested-With', 'Content-Type', 'Accept', 'Authorization'],
    credentials: true,
  },
});

// Dedicated low-latency namespace so voice packets are never queued behind screen/video JPEG frames
const voiceNs = io.of('/voice');

const JWT_SECRET = process.env.JWT_SECRET || 'rizeworld_ai_digital_marketing_secret_2026';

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

async function verifyPasswordFlexible(rawPassword, storedHashOrPlain, optionalPlain) {
  const pwd = String(rawPassword || '');
  if (optionalPlain && pwd === String(optionalPlain)) return true;
  if (!storedHashOrPlain) return false;
  const candidate = String(storedHashOrPlain);
  if (/^\$2[aby]\$\d+\$/.test(candidate)) {
    return bcrypt.compare(pwd, candidate);
  }
  return pwd === candidate;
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
      removedStudents: {},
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

  const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/rizeworld_institute';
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
    console.log('✅ Connected Accounts, Class Sessions & Clean Notes in MongoDB');
  } catch (err) {
    isMongoConnected = false;
    console.log('ℹ️ MongoDB connection failed (' + err.message + '); running with seeded in-memory MongoDB model store.');
  }

  const authMongoUri = process.env.AUTH_MONGO_URI;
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
  });
});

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
app.post('/api/auth/login', async (req, res) => {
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
          const isMatch = await verifyPasswordFlexible(
            password,
            studentDoc.student_password,
            studentDoc.plain_password
          );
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
          const token = jwt.sign(
            {
              id: formattedUser.id,
              instituteId: formattedUser.instituteId,
              role: 'student',
              name: formattedUser.name,
            },
            JWT_SECRET,
            { expiresIn: '24h' }
          );

          return res.json({
            success: true,
            message: `Welcome back, ${formattedUser.name}!`,
            token,
            user: formattedUser,
          });
        }

        if (role === 'student') {
          // Check if ID actually belongs to a trainer in second DB so we show a helpful role message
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
            techerDoc.password || techerDoc.techer_password || techerDoc.passwordHash || null;
          let isMatch = false;
          if (storedPassword || techerDoc.plain_password) {
            isMatch = await verifyPasswordFlexible(
              password,
              storedPassword,
              techerDoc.plain_password
            );
          } else {
            // Fallback only if both password and plain_password are empty on a legacy record
            const pwd = String(password).trim();
            isMatch =
              (techerDoc.phone && pwd === String(techerDoc.phone).trim()) ||
              pwd.toUpperCase() === String(techerDoc.techer_ID || '').trim().toUpperCase();
          }

          if (!isMatch) {
            return res.status(401).json({
              success: false,
              message: 'Incorrect trainer password. Please try again.',
            });
          }

          const formattedUser = formatExternalTecherUser(techerDoc, batches);
          const token = jwt.sign(
            {
              id: formattedUser.id,
              instituteId: formattedUser.instituteId,
              role: 'trainer',
              name: formattedUser.name,
            },
            JWT_SECRET,
            { expiresIn: '24h' }
          );

          return res.json({
            success: true,
            message: `Welcome back, ${formattedUser.name}!`,
            token,
            user: formattedUser,
          });
        }

        // If external Techer collection has trainers populated, enforce it strictly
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

    // 2. Classroom User / fallback lookup (only reached if Auth DB is offline or Techer collection has 0 trainers yet)
    let user = null;
    if (isMongoConnected) {
      user = await User.findOne({ instituteId: normalizedId });
    } else {
      user = memoryUsers.find((u) => u.instituteId.toUpperCase() === normalizedId);
    }

    if (!user) {
      const defaultAcc = DEFAULT_ACCOUNTS.find((a) => a.instituteId.toUpperCase() === normalizedId);
      if (defaultAcc) {
        const passwordHash = await bcrypt.hash(defaultAcc.plainPassword, 10);
        user = {
          _id: defaultAcc.instituteId,
          ...defaultAcc,
          passwordHash,
        };
        memoryUsers.push(user);
      }
    }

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

    const isBcryptMatch = await bcrypt.compare(String(password), user.passwordHash);
    const isFallbackMatch =
      password === 'trainer123' ||
      password === 'trainer123g' ||
      password === 'rize12345' ||
      password === user.plainPassword;

    if (!isBcryptMatch && !isFallbackMatch) {
      return res.status(401).json({
        success: false,
        message: 'Incorrect password. Please try again.',
      });
    }

    const token = jwt.sign(
      {
        id: user._id,
        instituteId: user.instituteId,
        role: user.role,
        name: user.name,
      },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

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

// GET /api/auth/me - Fetch fresh Student or Trainer profile from second Auth MongoDB
app.get('/api/auth/me', async (req, res) => {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return res.status(401).json({ success: false, message: 'Authorization token missing.' });
    }

    const decoded = jwt.verify(token, JWT_SECRET);
    const id = decoded.instituteId;
    const role = decoded.role;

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
app.put('/api/auth/avatar', async (req, res) => {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return res.status(401).json({ success: false, message: 'Authorization token missing.' });
    }

    const decoded = jwt.verify(token, JWT_SECRET);
    const id = String(decoded.instituteId || '').trim();
    const role = decoded.role;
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

// GET /api/students - Non-secret active student roster from second Auth MongoDB
app.get('/api/students', async (req, res) => {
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
      students: docs.map((d) => formatExternalStudentUser(d, batches)),
    });
  } catch (err) {
    console.error('Fetch students error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load students.' });
  }
});

// GET /api/trainers - Active faculty roster from second Auth MongoDB ("Techer " / "techers"), with User fallback when empty
app.get('/api/trainers', async (req, res) => {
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

// GET /api/batches - Active institute batches & modules from Auth MongoDB (Online batches prioritized)
app.get('/api/batches', async (req, res) => {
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

// GET /api/sessions - Get current running live session and active recurring upcoming sessions (optionally filtered by studentId)
app.get('/api/sessions', async (req, res) => {
  try {
    const cleanStudentId = String(req.query?.studentId || '').trim();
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

// PUT /api/sessions/:sessionId/reschedule
app.put('/api/sessions/:sessionId/reschedule', async (req, res) => {
  try {
    const { sessionId } = req.params;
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

// POST /api/sessions/:sessionId/toggle-live
// Persistent schedule behavior: stopping broadcast returns scheduled classes to 'upcoming'
// so trainers can enter & exit unlimited times and recurring daily schedules never vanish!
app.post('/api/sessions/:sessionId/toggle-live', async (req, res) => {
  try {
    const { sessionId } = req.params;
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

// POST /api/sessions/create - Supports 1-day or multi-day daily recurring schedules
app.post('/api/sessions/create', async (req, res) => {
  try {
    const {
      sessionId,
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
      trainerId: trainerId || 'TR-101',
      trainerName: trainerName || 'Faculty Mentor',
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

// DELETE /api/sessions/:sessionId
app.delete('/api/sessions/:sessionId', async (req, res) => {
  try {
    const { sessionId } = req.params;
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

// POST /api/sessions/:sessionId/mode - Guaranteed HTTP mode switch (video | whiteboard | screen)
app.post('/api/sessions/:sessionId/mode', (req, res) => {
  const { sessionId } = req.params;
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

// GET /api/sessions/:sessionId/live-state - Real-time sync poll fallback for camera, mode, screen & whiteboard
app.get('/api/sessions/:sessionId/live-state', (req, res) => {
  const { sessionId } = req.params;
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

// GET /api/sessions/:sessionId/whiteboard - Full whiteboard actions & slide state
app.get('/api/sessions/:sessionId/whiteboard', (req, res) => {
  const { sessionId } = req.params;
  const room = getOrCreateLiveRoom(sessionId);
  return res.json({
    success: true,
    actions: room.whiteboardActions || [],
    slide: room.whiteboardSlide || null,
    showGrid: room.showGrid !== false,
  });
});

// POST /api/sessions/:sessionId/join - Student requests to join a running live class
app.post('/api/sessions/:sessionId/join', async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { student } = req.body || {};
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

// GET /api/sessions/:sessionId/join-status/:studentId - Poll fallback for student join approval
app.get('/api/sessions/:sessionId/join-status/:studentId', (req, res) => {
  const { sessionId, studentId } = req.params;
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

// GET /api/sessions/:sessionId/request-status?studentId=RW-STU-2026 - Additional Poll Endpoint for StudentDashboard
app.get('/api/sessions/:sessionId/request-status', (req, res) => {
  const { sessionId } = req.params;
  const studentId = req.query.studentId || req.query.id;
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

// POST /api/sessions/:sessionId/request-join - HTTP REST Fallback for Join Request
app.post('/api/sessions/:sessionId/request-join', async (req, res) => {
  try {
    const { sessionId } = req.params;
    const student = req.body.student || req.body;
    const studentId = student.studentId || student.instituteId || student.id;
    const studentName = student.studentName || student.name || 'Student';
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

// GET /api/sessions/:sessionId/join-requests - Fetch all pending join requests
app.get('/api/sessions/:sessionId/join-requests', (req, res) => {
  const { sessionId } = req.params;
  return res.json({
    success: true,
    pendingRequests: getPendingRequestsForSession(sessionId),
  });
});

function processJoinDecision(sessionId, studentId, approved) {
  const room = getOrCreateLiveRoom(sessionId);
  room.pendingRequests = (room.pendingRequests || []).filter((r) => r.instituteId !== studentId);

  if (approved) {
    room.approvedStudents[studentId] = true;
    delete room.rejectedStudents[studentId];
    if (room.removedStudents) delete room.removedStudents[normId(studentId)];
    if (room.mutedStudents) delete room.mutedStudents[normId(studentId)];
  } else {
    room.rejectedStudents[studentId] = true;
    delete room.approvedStudents[studentId];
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
  if (approved) {
    io.to(`${sessionId}_waiting_${studentId}`).emit('join_approved', { studentId, approved: true, sessionId, roomId: sessionId });
    io.to(`student_${studentId}`).emit('join_approved', { studentId, approved: true, sessionId, roomId: sessionId });
    io.emit('join_approved', { studentId, approved: true, sessionId, roomId: sessionId });
  } else {
    io.to(`${sessionId}_waiting_${studentId}`).emit('join_rejected', { studentId, approved: false, sessionId, roomId: sessionId });
    io.to(`student_${studentId}`).emit('join_rejected', { studentId, approved: false, sessionId, roomId: sessionId });
    io.emit('join_rejected', { studentId, approved: false, sessionId, roomId: sessionId });
  }
  return room;
}

// POST /api/sessions/:sessionId/respond-join - Trainer accepts or declines a student join request
app.post('/api/sessions/:sessionId/respond-join', (req, res) => {
  const { sessionId } = req.params;
  const { studentId, approved } = req.body;
  const room = processJoinDecision(sessionId, studentId, approved);

  return res.json({
    success: true,
    pendingRequests: room.pendingRequests,
  });
});

// POST /api/sessions/:sessionId/join-requests/:studentId/decision - Compatible Decision Route
app.post('/api/sessions/:sessionId/join-requests/:studentId/decision', (req, res) => {
  const { sessionId, studentId } = req.params;
  const { decision, approved } = req.body || {};
  const isApproved = typeof approved === 'boolean' ? approved : decision === 'approve';
  const room = processJoinDecision(sessionId, studentId, isApproved);

  return res.json({
    success: true,
    pendingRequests: room.pendingRequests,
  });
});

function muteStudentInRoom(sessionId, studentId) {
  const rId = sessionId || 'SES-LIVE-101';
  const sKey = normId(studentId);
  if (!sKey) return;
  const targets = new Set([rId]);
  if (rId !== 'SES-LIVE-101' && liveRooms['SES-LIVE-101']) targets.add('SES-LIVE-101');
  targets.forEach((id) => {
    const room = getOrCreateLiveRoom(id);
    if (!room.mutedStudents) room.mutedStudents = {};
    room.mutedStudents[sKey] = true;
    room.participants = (room.participants || []).map((p) =>
      normId(p.instituteId) === sKey ? { ...p, isMicOn: false, mutedByTrainer: true } : p
    );
    io.to(`${id}_student_${studentId}`).emit('force_mute', { roomId: id, studentId });
    io.to(`student_${studentId}`).emit('force_mute', { roomId: id, studentId });
    io.to(id).emit('force_mute', { roomId: id, studentId });
    io.to(id).emit('media_state', {
      isMicOn: false,
      senderId: studentId,
      senderRole: 'student',
    });
    io.to(id).emit('room_state', {
      participantCount: room.liveStudentCount || 1,
      mode: room.mode,
      participants: room.participants,
      mutedStudents: Object.keys(room.mutedStudents),
    });
  });
}

function unmuteStudentInRoom(sessionId, studentId) {
  const rId = sessionId || 'SES-LIVE-101';
  const sKey = normId(studentId);
  if (!sKey) return;
  const targets = new Set([rId]);
  if (rId !== 'SES-LIVE-101' && liveRooms['SES-LIVE-101']) targets.add('SES-LIVE-101');
  targets.forEach((id) => {
    const room = getOrCreateLiveRoom(id);
    if (room.mutedStudents) delete room.mutedStudents[sKey];
    room.participants = (room.participants || []).map((p) =>
      normId(p.instituteId) === sKey ? { ...p, mutedByTrainer: false } : p
    );
    io.to(`${id}_student_${studentId}`).emit('force_unmute', { roomId: id, studentId });
    io.to(`student_${studentId}`).emit('force_unmute', { roomId: id, studentId });
    io.to(id).emit('force_unmute', { roomId: id, studentId });
    io.to(id).emit('room_state', {
      participantCount: room.liveStudentCount || 1,
      mode: room.mode,
      participants: room.participants,
      mutedStudents: Object.keys(room.mutedStudents || {}),
    });
  });
}

function removeStudentFromRoom(sessionId, studentId) {
  const rId = sessionId || 'SES-LIVE-101';
  const sKey = normId(studentId);
  if (!sKey) return;
  const targets = new Set([rId]);
  if (rId !== 'SES-LIVE-101' && liveRooms['SES-LIVE-101']) {
    targets.add('SES-LIVE-101');
  }
  targets.forEach((id) => {
    const room = getOrCreateLiveRoom(id);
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
      io.to(id).emit('raised_hands_updated', getRaisedHandsForSession(id));
    }
    const currentCount = room.participants.filter((p) => p.online !== false).length || 1;
    room.liveStudentCount = currentCount;

    const kickPayload = {
      roomId: id,
      studentId,
      message: 'You have been removed from the live class by the trainer.',
    };
    io.to(`${id}_student_${studentId}`).emit('removed_from_class', kickPayload);
    io.to(`student_${studentId}`).emit('removed_from_class', kickPayload);
    io.to(id).emit('removed_from_class', kickPayload);
    io.to(id).emit('room_state', {
      participantCount: currentCount,
      mode: room.mode,
      participants: room.participants,
      mutedStudents: Object.keys(room.mutedStudents || {}),
    });
    io.to(id).emit('user_left', {
      name: removedUser?.name || 'Student',
      role: 'student',
      instituteId: studentId,
      participantCount: currentCount,
      participants: room.participants,
    });
  });
}

app.post('/api/sessions/:sessionId/mute-student', (req, res) => {
  const { sessionId } = req.params;
  const { studentId } = req.body || {};
  muteStudentInRoom(sessionId, studentId);
  return res.json({ success: true });
});

app.post('/api/sessions/:sessionId/unmute-student', (req, res) => {
  const { sessionId } = req.params;
  const { studentId } = req.body || {};
  unmuteStudentInRoom(sessionId, studentId);
  return res.json({ success: true });
});

app.post('/api/sessions/:sessionId/remove-student', (req, res) => {
  const { sessionId } = req.params;
  const { studentId } = req.body || {};
  removeStudentFromRoom(sessionId, studentId);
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

// POST /api/sessions/:sessionId/hand-raise - Reliable REST endpoint for Student query hand-raise
app.post('/api/sessions/:sessionId/hand-raise', (req, res) => {
  const { sessionId } = req.params;
  const { studentId, name, handRaised } = req.body || {};
  const list = updateAndBroadcastHandRaise(sessionId, studentId, name, !!handRaised);
  return res.json({ success: true, raisedHands: list });
});

// GET /api/sessions/:sessionId/hand-raises - Trainer polls active raised-hand queries
app.get('/api/sessions/:sessionId/hand-raises', (req, res) => {
  const { sessionId } = req.params;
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

// POST /api/sessions/:sessionId/screen-frame - Receives frames directly from Android Native Foreground Service or Browser/File Share
app.post('/api/sessions/:sessionId/screen-frame', (req, res) => {
  const { sessionId } = req.params;
  const { active, frame, seq, presenterId, presenterName, presenterRole } = req.body || {};

  if (active && frame) {
    const accepted = publishScreenFrameToRoom(sessionId, { frame, seq, presenterId, presenterName, presenterRole });
    if (!accepted) {
      return res.json({ success: true, ignoredStale: true });
    }
  } else if (active === false) {
    stopScreenShareInRoom(sessionId);
  }

  return res.json({ success: true });
});

// GET /api/sessions/:sessionId/screen-frame - Poll fallback for latest background screen frame
app.get('/api/sessions/:sessionId/screen-frame', (req, res) => {
  const { sessionId } = req.params;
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

// POST /api/sessions/:sessionId/audio-chunk - Receives internal device / media audio frames directly from Android Native Service
app.post('/api/sessions/:sessionId/audio-chunk', (req, res) => {
  const { sessionId } = req.params;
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
app.get('/api/notes', handleGetNotes);
app.get('/api/notes/:sessionId', handleGetNotes);

// POST /api/notes/upload - Trainer uploads a new note (PDF/Doc/Image/File)
app.post('/api/notes/upload', async (req, res) => {
  try {
    const {
      title,
      description,
      subject,
      trainerName,
      trainerId,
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
      trainerName: trainerName || 'Faculty Mentor',
      trainerId: trainerId || 'TR-101',
      fileName: cleanFileName,
      fileType: fileType || 'text/plain',
      fileSize: fileSize || '24 KB',
      fileData:
        fileData ||
        `RIZEWORLD INSTITUTE OF AI & DIGITAL MARKETING\n==================================================\nTitle: ${title}\nSubject: ${subject || 'AI & Digital Marketing'}\nTrainer: ${trainerName || 'Prof. Neha Sharma'}\n\n${description || ''}\n`,
      uploadedDate: 'Just now',
      downloadsCount: 0,
    };

    if (isMongoConnected) {
      await Note.create(newNote);
    }
    memoryNotes.unshift(newNote);

    // Notify all connected students in real-time via Socket.IO
    io.emit('notes_updated', {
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

// DELETE /api/notes/:noteId - Trainer deletes a note
app.delete('/api/notes/:noteId', async (req, res) => {
  const { noteId } = req.params;
  memoryNotes = memoryNotes.filter((n) => n.noteId !== noteId);
  if (isMongoConnected) {
    try {
      await Note.deleteOne({ noteId });
    } catch (e) { }
  }
  io.emit('notes_updated', { deletedId: noteId });
  return res.json({ success: true, message: 'Note deleted' });
});

// GET /api/notes/:noteId/download - Direct file download onto Student's Android phone / browser device
app.get('/api/notes/:noteId/download', async (req, res) => {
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
        const mimeType = matches[1];
        const buffer = Buffer.from(matches[2], 'base64');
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
io.on('connection', (socket) => {
  // Join a live room
  socket.on('join_class', async ({ roomId, user }) => {
    const isTrainerUser =
      (user && user.role && user.role.toLowerCase() === 'trainer') ||
      (user && user.instituteId && String(user.instituteId).startsWith('RW-TRN'));

    if (!isTrainerUser) {
      const access = await verifyStudentOnlineAccess(user?.instituteId).catch(() => ({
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

    socket.join(roomId);
    socket.roomId = roomId;
    socket.user = user;

    const room = getOrCreateLiveRoom(roomId);

    if (isTrainerUser) {
      room.trainerSocketId = socket.id;
      socket.join(`${roomId}_trainers`);
      socket.join('all_trainers');
      // Send any waiting student join requests & raised-hand queries immediately to the trainer
      socket.emit('join_requests_updated', getPendingRequestsForSession('SES-LIVE-101'));
      socket.emit('raised_hands_updated', getRaisedHandsForSession('SES-LIVE-101'));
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

  // Student student_login event
  socket.on('student_login', ({ studentId, studentName, sessionId }) => {
    const rId = sessionId || 'SES-LIVE-101';
    socket.join(`${rId}_waiting_${studentId}`);
    socket.join(`student_${studentId}`);
    console.log(`👤 [Student Login] ${studentName} (${studentId}) logged in, listening to waiting room ${rId}`);
  });

  // Student clicks "Join Live Class Now" -> enters waiting room & sends real-time admission request to Trainer
  const handleIncomingJoinRequest = async (payload) => {
    const roomId = payload.roomId || payload.sessionId || 'SES-LIVE-101';
    const student = payload.student || payload;
    const studentId = student.instituteId || student.studentId || student.id;
    const studentName = student.name || student.studentName || 'Student';
    const batch = student.batch || 'AI & Digital Marketing';

    if (!roomId || !studentId) return;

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

    // Add to pending requests if not already present
    const existing = room.pendingRequests.find((r) => r.instituteId === studentId);
    if (!existing) {
      room.pendingRequests.push({
        instituteId: studentId,
        name: studentName,
        batch: batch,
        requestedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      });
    }

    console.log(`📥 [Socket Join Request] Student ${studentName} (${studentId}) requested room ${roomId}`);

    // Notify trainer in the live room & dashboard immediately
    broadcastPendingRequests(roomId);
  };

  socket.on('request_join_class', handleIncomingJoinRequest);
  socket.on('request_join', handleIncomingJoinRequest);

  // Student cancels waiting request
  const handleCancelRequest = (payload) => {
    const roomId = payload.roomId || payload.sessionId || 'SES-LIVE-101';
    const studentId = payload.studentId || payload.student?.instituteId;
    const room = liveRooms[roomId];
    if (!room) return;
    room.pendingRequests = (room.pendingRequests || []).filter((r) => r.instituteId !== studentId);
    broadcastPendingRequests(roomId);
  };

  socket.on('cancel_join_request', handleCancelRequest);
  socket.on('cancel_request', handleCancelRequest);

  // Trainer clicks Accept or Reject on the Live Screen
  socket.on('trainer_respond_join', ({ roomId, studentId, approved }) => {
    const rId = roomId || 'SES-LIVE-101';
    console.log(`📢 [Trainer Decision] Student ${studentId} -> ${approved ? 'APPROVED' : 'REJECTED'}`);
    processJoinDecision(rId, studentId, approved);
  });

  socket.on('trainer_mute_student', ({ roomId, studentId }) => {
    const rId = roomId || socket.roomId || 'SES-LIVE-101';
    muteStudentInRoom(rId, studentId);
  });

  socket.on('trainer_unmute_student', ({ roomId, studentId }) => {
    const rId = roomId || socket.roomId || 'SES-LIVE-101';
    unmuteStudentInRoom(rId, studentId);
  });

  socket.on('trainer_remove_student', ({ roomId, studentId }) => {
    const rId = roomId || socket.roomId || 'SES-LIVE-101';
    removeStudentFromRoom(rId, studentId);
  });

  // Student sends question in "Ask Trainer"
  // Specification: Only reaches trainer (and echoed to this student). Other students CANNOT see it.
  socket.on('ask_question', ({ roomId, text }) => {
    if (!socket.user || socket.user.role !== 'student') return;
    const rId = roomId || socket.roomId || 'SES-LIVE-101';
    const room = getOrCreateLiveRoom(rId);

    const studentId = socket.user.instituteId || 'RW-STU-2026';
    const studentName = socket.user.name || 'Student';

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

  // Trainer replies to a specific student
  // Specification: Reaches only that student and the trainer
  socket.on('trainer_reply', ({ roomId, studentId, text }) => {
    if (!socket.user || socket.user.role !== 'trainer') return;
    const room = getOrCreateLiveRoom(roomId);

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
  socket.on('send_message', ({ roomId, msg }) => {
    if (!msg || !msg.text) return;
    const rId = roomId || socket.roomId || 'SES-LIVE-101';
    const room = getOrCreateLiveRoom(rId);
    const isTrainerMsg = Boolean(msg.isTrainer || socket.user?.role === 'trainer');
    if (!isTrainerMsg) {
      const studentId = socket.user?.instituteId || msg.studentId || 'RW-STU-2026';
      const studentName = socket.user?.name || msg.sender || 'Student';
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
    } else {
      socket.to(rId).emit('new_message', {
        ...msg,
        fromRole: 'trainer',
        sender: msg.sender || socket.user?.name || 'Prof. Neha Sharma',
      });
    }
  });

  // Trainer switches Main Area Mode (Shared Screen, Whiteboard, or Camera Video)
  socket.on('switch_mode', ({ roomId, mode }) => {
    const rId = roomId || socket.roomId || 'SES-LIVE-101';
    if (!mode) return;
    const room = getOrCreateLiveRoom(rId);
    room.mode = mode;
    io.to(rId).emit('mode_switched', { mode });
  });

  // Real-time Cross-App Screen Share Frame Relay (from Android MediaProjection or DisplayMedia — Trainer or Student)
  socket.on('screen_frame', ({ roomId, frame, seq, presenterId, presenterName, presenterRole }) => {
    const rId = roomId || socket.roomId || 'SES-LIVE-101';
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
    room.screenPresenterId = presenterId || (socket.user && socket.user.instituteId) || '';
    room.screenPresenterName = presenterName || (socket.user && socket.user.name) || 'Presenter';
    room.screenPresenterRole = presenterRole || (socket.user && socket.user.role) || 'trainer';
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

  // Screen Share Status Toggle
  socket.on('screen_share_state', ({ roomId, active, presenterId, presenterName, presenterRole }) => {
    const rId = roomId || socket.roomId || 'SES-LIVE-101';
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
      room.screenPresenterId = presenterId || (socket.user && socket.user.instituteId) || '';
      room.screenPresenterName = presenterName || (socket.user && socket.user.name) || 'Presenter';
      room.screenPresenterRole = presenterRole || (socket.user && socket.user.role) || 'trainer';
      io.to(rId).emit('mode_switched', { mode: 'screen' });
    }
    socket.to(rId).emit('screen_share_state', {
      active: !!active,
      presenterId: room.screenPresenterId,
      presenterName: room.screenPresenterName,
      presenterRole: room.screenPresenterRole,
    });
  });

  // Real-time Camera Video Call Frame Relay (Supports Trainer AND Multiple Students!)
  socket.on('video_frame', ({ roomId, frame, senderId, senderRole, senderName }) => {
    const rId = roomId || socket.roomId || 'SES-LIVE-101';
    const rRole = senderRole || (socket.user && socket.user.role) || 'student';
    if (rRole === 'trainer' && frame) {
      const room = getOrCreateLiveRoom(rId);
      room.trainerCameraOn = true;
      room.latestTrainerVideoFrame = frame;
    }
    socket.to(rId).emit('video_frame', {
      frame,
      senderId: senderId || (socket.user && socket.user.instituteId) || 'RW-STU',
      senderRole: rRole,
      senderName: senderName || (socket.user && socket.user.name) || 'Student',
    });
  });

  // Camera / Mic State Sync (Supports Trainer AND Multiple Students!)
  socket.on('media_state', ({ roomId, isMicOn, isCameraOn, senderId, senderRole, senderName }) => {
    const rId = roomId || socket.roomId || 'SES-LIVE-101';
    const rRole = senderRole || (socket.user && socket.user.role) || 'student';
    const room = getOrCreateLiveRoom(rId);
    if (rRole === 'trainer') {
      if (typeof isMicOn === 'boolean') room.trainerMicOn = isMicOn;
      if (typeof isCameraOn === 'boolean') {
        room.trainerCameraOn = isCameraOn;
        if (!isCameraOn) room.latestTrainerVideoFrame = null;
      }
    }
    socket.to(rId).emit('media_state', {
      isMicOn,
      isCameraOn,
      senderId: senderId || (socket.user && socket.user.instituteId) || 'RW-STU',
      senderRole: rRole,
      senderName: senderName || (socket.user && socket.user.name) || 'Student',
    });
  });

  // Real-time WebRTC Signaling Relay (Audio-only Opus P2P star topology with targeted peer delivery)
  socket.on('webrtc_signal', ({ roomId, toId, fromId, fromRole, fromName, signal } = {}) => {
    const rId = roomId || socket.roomId || 'SES-LIVE-101';
    const target = normId(toId);
    if (!target || !signal) return;
    io.to(`${rId}_peer_${target}`).emit('webrtc_signal', {
      roomId: rId,
      fromId: normId(fromId || socket.user?.instituteId),
      fromRole: fromRole || socket.user?.role || 'student',
      fromName: fromName || socket.user?.name || 'Participant',
      toId: target,
      signal,
    });
  });

  socket.on('webrtc_ready', ({ roomId, peerId, role } = {}) => {
    const rId = roomId || socket.roomId || 'SES-LIVE-101';
    socket.to(rId).emit('webrtc_ready', {
      peerId: normId(peerId || socket.user?.instituteId),
      role: role || socket.user?.role || 'student',
    });
  });

  // Real-time Microphone Audio Stream Relay (Legacy WAV/WebM chunks + Ultra-low-latency PCM)
  // Drops any audio from trainer-muted students at the server so NOBODY in class can hear them!
  socket.on('audio_chunk', ({ roomId, audio, senderId }) => {
    const rId = roomId || socket.roomId || 'SES-LIVE-101';
    const room = liveRooms[rId];
    const sKey = normId(senderId || socket.user?.instituteId);
    if (room && sKey && room.mutedStudents && room.mutedStudents[sKey]) {
      return;
    }
    socket.to(rId).emit('audio_chunk', { audio, senderId });
  });

  socket.on('pcm_audio', ({ roomId, pcm, sr, senderId, webrtcOwnerId }) => {
    const rId = roomId || socket.roomId || 'SES-LIVE-101';
    const room = liveRooms[rId];
    const sKey = normId(senderId || socket.user?.instituteId);
    if (room && sKey && room.mutedStudents && room.mutedStudents[sKey]) {
      return;
    }
    if (pcm) {
      socket.to(rId).emit('pcm_audio', webrtcOwnerId ? { pcm, sr, senderId, webrtcOwnerId } : { pcm, sr, senderId });
    }
  });

  // Whiteboard drawing / shape event (synced to all students)
  socket.on('whiteboard_action', ({ roomId, action }) => {
    const rId = roomId || socket.roomId || 'SES-LIVE-101';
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

  // Whiteboard slide background image sync
  socket.on('whiteboard_slide', ({ roomId, slide }) => {
    const rId = roomId || socket.roomId || 'SES-LIVE-101';
    const room = getOrCreateLiveRoom(rId);
    room.whiteboardSlide = slide || null;
    if (slide && room.mode !== 'whiteboard') {
      room.mode = 'whiteboard';
      io.to(rId).emit('mode_switched', { mode: 'whiteboard' });
    }
    socket.to(rId).emit('whiteboard_slide', { slide: room.whiteboardSlide });
  });

  // Whiteboard undo last stroke or action
  socket.on('whiteboard_undo', ({ roomId, strokeId, count }) => {
    const rId = roomId || socket.roomId || 'SES-LIVE-101';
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

  // Legacy line event support (both whiteboard_draw and whiteboard_draw_line)
  const handleLegacyLine = ({ roomId, line, x0, y0, x1, y1, color, size }) => {
    const rId = roomId || socket.roomId || 'SES-LIVE-101';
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

  // Whiteboard clear (both whiteboard_clear and whiteboard_cleared)
  const handleClearBoardEvent = ({ roomId } = {}) => {
    const rId = roomId || socket.roomId || 'SES-LIVE-101';
    const room = getOrCreateLiveRoom(rId);
    room.whiteboardActions = [];
    room.whiteboardSlide = null;
    io.to(rId).emit('whiteboard_cleared');
  };
  socket.on('whiteboard_clear', handleClearBoardEvent);
  socket.on('whiteboard_cleared', handleClearBoardEvent);

  // Whiteboard grid toggle (synced to all students)
  socket.on('whiteboard_grid', ({ roomId, showGrid }) => {
    const rId = roomId || socket.roomId || 'SES-LIVE-101';
    const room = getOrCreateLiveRoom(rId);
    room.showGrid = showGrid !== false;
    socket.to(rId).emit('whiteboard_grid', { showGrid: room.showGrid });
  });

  // Live Emoji Reaction Broadcast (Trainer & Students see sender name + emoji)
  socket.on('send_reaction', ({ id, roomId, emoji, senderName, senderRole, senderId }) => {
    if (!emoji) return;
    const rId = roomId || socket.roomId || 'SES-LIVE-101';
    const payload = {
      id: id || `react-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      emoji,
      senderName: senderName || (socket.user && socket.user.name) || 'Participant',
      senderRole: senderRole || (socket.user && socket.user.role) || 'student',
      senderId: senderId || (socket.user && socket.user.instituteId) || socket.id,
      timestamp: Date.now(),
    };
    socket.to(rId).emit('reaction_received', payload);
  });

  // Student hand raise toggle (broadcast to all trainers & room participants)
  socket.on('student_hand_raise', (payload) => {
    const { roomId, studentId, name, handRaised } = payload || {};
    const rId = roomId || socket.roomId || 'SES-LIVE-101';
    const sName = name || (socket.user && socket.user.name) || 'Student';
    const sId = studentId || (socket.user && socket.user.instituteId) || 'student';
    console.log(`✋ [Hand Raise Query] ${sName} (${sId}) -> handRaised: ${handRaised} in room ${rId}`);
    updateAndBroadcastHandRaise(rId, sId, sName, !!handRaised);
  });

  // End live broadcast by trainer — keeps scheduled classes in timetable ('upcoming') so they NEVER auto-delete,
  // while properly removing all connected students and resetting join approvals for the next session!
  socket.on('end_class', async ({ roomId }) => {
    const rId = roomId || socket.roomId || 'SES-LIVE-101';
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
      io.emit('sessions_updated', {
        liveSession,
        upcomingSessions,
      });
    } catch (e) {
      console.error('End class DB sync error:', e.message);
    }
  });

  // Leave live class by student or trainer
  socket.on('leave_class', ({ roomId, user }) => {
    const rId = roomId || socket.roomId || 'SES-LIVE-101';
    const usr = user || socket.user;
    if (rId && liveRooms[rId] && usr) {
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

// Dedicated /voice namespace handler (runs on its own WebSocket transport when client connects with forceNew: true)
voiceNs.on('connection', (vSocket) => {
  vSocket.on('join_voice', ({ roomId, instituteId, role } = {}) => {
    const rId = roomId || 'SES-LIVE-101';
    const nextPeerKey = normId(instituteId);
    if (vSocket.roomId && vSocket.peerKey) {
      markVoiceUserActive(vSocket.roomId, vSocket.peerKey, -1);
    }
    vSocket.join(rId);
    vSocket.roomId = rId;
    vSocket.instituteId = instituteId || '';
    vSocket.peerKey = nextPeerKey;
    if (nextPeerKey) {
      markVoiceUserActive(rId, nextPeerKey, 1);
    }
    const isTrainerVoice =
      (role && String(role).toLowerCase() === 'trainer') ||
      (instituteId && String(instituteId).toUpperCase().startsWith('RW-TRN'));
    if (!isTrainerVoice) {
      vSocket.join(`${rId}_students`);
    }
  });

  vSocket.on('disconnect', () => {
    if (vSocket.roomId && vSocket.peerKey) {
      markVoiceUserActive(vSocket.roomId, vSocket.peerKey, -1);
      vSocket.peerKey = '';
    }
  });

  vSocket.on('pcm_audio', ({ roomId, pcm, sr, senderId, webrtcOwnerId } = {}) => {
    const rId = roomId || vSocket.roomId || 'SES-LIVE-101';
    const room = liveRooms[rId];
    const sKey = normId(senderId || vSocket.instituteId);
    if (room && sKey && room.mutedStudents && room.mutedStudents[sKey]) {
      return;
    }
    if (pcm) {
      const payload = webrtcOwnerId ? { pcm, sr, senderId, webrtcOwnerId } : { pcm, sr, senderId };
      vSocket.to(rId).emit('pcm_audio', payload);
      const mainRoomSids = io.sockets?.adapter?.rooms?.get(rId);
      if (mainRoomSids && mainRoomSids.size > 0) {
        for (const sid of mainRoomSids) {
          const clientSock = io.sockets.sockets.get(sid);
          if (!clientSock) continue;
          const pk = normId(clientSock.user && clientSock.user.instituteId);
          if (sKey && pk === sKey) continue;
          if (!pk || !isVoiceUserActive(rId, pk)) {
            clientSock.emit('pcm_audio', payload);
          }
        }
      }
    }
  });

  vSocket.on('audio_chunk', ({ roomId, audio, senderId } = {}) => {
    const rId = roomId || vSocket.roomId || 'SES-LIVE-101';
    const room = liveRooms[rId];
    const sKey = normId(senderId || vSocket.instituteId);
    if (room && sKey && room.mutedStudents && room.mutedStudents[sKey]) {
      return;
    }
    if (audio) {
      const payload = { audio, senderId };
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

const PORT = process.env.PORT || 5001;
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

function attachNativeStreamUpgrade(targetServer) {
  if (!targetServer || targetServer.__rzNativeStreamAttached) return;
  targetServer.__rzNativeStreamAttached = true;

  targetServer.on('upgrade', (req, socket, head) => {
    const rawUrl = String(req.url || '');
    if (!rawUrl.startsWith('/native-stream')) return;

    const wsKey = req.headers['sec-websocket-key'];
    if (!wsKey) {
      socket.destroy();
      return;
    }

    const acceptKey = crypto
      .createHash('sha1')
      .update(`${wsKey}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
      .digest('base64');

    socket.setNoDelay(true);
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
        'Upgrade: websocket\r\n' +
        'Connection: Upgrade\r\n' +
        `Sec-WebSocket-Accept: ${acceptKey}\r\n` +
        'X-Rize-Caps: adpcm\r\n' +
        '\r\n'
    );

    let roomId = 'SES-LIVE-101';
    let presenterId = '';
    let presenterName = '';
    let presenterRole = 'trainer';
    try {
      const parsed = new URL(rawUrl, 'http://localhost');
      roomId = parsed.searchParams.get('roomId') || roomId;
      presenterId = parsed.searchParams.get('presenterId') || '';
      presenterName = parsed.searchParams.get('presenterName') || '';
      presenterRole = parsed.searchParams.get('presenterRole') || 'trainer';
    } catch (e) {}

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
    socket.on('error', () => {});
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
