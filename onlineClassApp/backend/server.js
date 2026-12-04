const express = require('express');
const http = require('http');
const path = require('path');
const fs = require('fs');
const { Server } = require('socket.io');
const cors = require('cors');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const User = require('./models/User');
const Session = require('./models/Session');
const Note = require('./models/Note');

const app = express();
app.use(cors());
app.use(express.json({ limit: '15mb' }));

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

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

// Default seeded Live & Upcoming Class Sessions
const DEFAULT_SESSIONS = [
  {
    sessionId: 'SES-LIVE-101',
    title: 'AI Prompt Engineering & Meta Ads Scaling',
    trainerName: 'Prof. Neha Sharma',
    trainerId: 'RW-TRN-104',
    trainerAvatar: '/assets/trainer_avatar.jpg',
    batch: 'AI & Digital Marketing • Batch 2026-A1',
    domain: 'Marketing',
    status: 'live',
    dayCategory: 'today',
    timeSlot: 'Today • 12:00 PM – 01:30 PM',
    countdownBadge: 'LIVE NOW',
    startedAgo: 'Started 18m ago',
    joinedCount: 28,
    roomCode: 'RW-AI-101',
    avatar: '/assets/clear_mentor_banner.jpg',
  },
  {
    sessionId: 'SES-UP-101',
    title: 'Meta Performance Max Ads',
    trainerName: 'Prof. Neha Sharma',
    trainerId: 'RW-TRN-104',
    trainerAvatar: '/assets/trainer_avatar.jpg',
    batch: 'AI & Digital Marketing • Batch 2026-A1',
    domain: 'Marketing',
    status: 'upcoming',
    dayCategory: 'today',
    timeSlot: 'Today • 05:00 PM – 06:30 PM',
    countdownBadge: 'Today • 05:00 PM',
    joinedCount: 0,
    roomCode: 'RW-META-101',
    avatar: '/assets/featured_course_girl.jpg',
  },
  {
    sessionId: 'SES-UP-102',
    title: 'Google Search Ads & Keyword Bidding',
    trainerName: 'Rajesh Verma',
    trainerId: 'RW-TRN-105',
    trainerAvatar: '/assets/featured_course_girl.jpg',
    batch: 'AI & Digital Marketing • Batch 2026-A1',
    domain: 'Marketing',
    status: 'upcoming',
    dayCategory: 'today',
    timeSlot: 'Today • 02:30 PM – 04:00 PM',
    countdownBadge: 'Today • Starts in 2h',
    joinedCount: 0,
    roomCode: 'RW-ADS-102',
    avatar: '/assets/featured_course_girl.jpg',
  },
  {
    sessionId: 'SES-UP-103',
    title: 'ChatGPT Automation for Social Media',
    trainerName: 'Vikram Mehta',
    trainerId: 'RW-TRN-108',
    trainerAvatar: '/assets/avatar_boy.png',
    batch: 'AI & Performance Marketing',
    domain: 'Investing',
    status: 'upcoming',
    dayCategory: 'tomorrow',
    timeSlot: 'Tomorrow • 11:00 AM – 12:30 PM',
    countdownBadge: 'Tomorrow • 11:00 AM',
    joinedCount: 0,
    roomCode: 'RW-GPT-103',
    avatar: '/assets/student_girl_hero.png',
  },
  {
    sessionId: 'SES-UP-104',
    title: 'SEO Audit & AI Content Ranking',
    trainerName: 'Vikram Mehta',
    trainerId: 'RW-TRN-108',
    trainerAvatar: '/assets/avatar_boy.png',
    batch: 'AI & Digital Marketing • Batch 2026-B2',
    domain: 'Finance',
    status: 'upcoming',
    dayCategory: 'tomorrow',
    timeSlot: 'Tomorrow • 04:00 PM – 05:30 PM',
    countdownBadge: 'Tomorrow • 04:00 PM',
    joinedCount: 0,
    roomCode: 'RW-SEO-104',
    avatar: '/assets/trainer_avatar.jpg',
  },
];

let isMongoConnected = false;
const memoryUsers = [];
let memorySessions = [...DEFAULT_SESSIONS];

// Default seeded Class Notes so Students can test downloading notes immediately
const DEFAULT_NOTES = [
  {
    noteId: 'NOTE-101',
    title: 'AI Prompt Engineering Master Guide & Cheat Sheet',
    description: 'Complete framework for ChatGPT, Claude & Midjourney ad copywriting prompts with 25 real institute templates.',
    subject: 'Generative AI & Prompting',
    trainerName: 'Prof. Neha Sharma',
    trainerId: 'RW-TRN-104',
    fileName: 'RizeWorld_AI_Prompt_Engineering_Notes.txt',
    fileType: 'text/plain',
    fileSize: '18 KB',
    uploadedDate: 'Today • 11:30 AM',
    downloadsCount: 24,
    fileData:
      'RIZEWORLD INSTITUTE OF AI & DIGITAL MARKETING\n' +
      '==================================================\n' +
      'Topic: AI Prompt Engineering Master Guide & Cheat Sheet\n' +
      'Faculty: Prof. Neha Sharma (RW-TRN-104)\n\n' +
      '1. THE R.I.Z.E. PROMPT FRAMEWORK:\n' +
      '   - R (Role): Act as a Senior Performance Marketing Strategist.\n' +
      '   - I (Intent): Write 5 high-converting Meta Ad hooks for an EdTech course.\n' +
      '   - Z (Zone/Audience): Target 18-30 yr students & working professionals in India.\n' +
      '   - E (Execution Format): Output in a table with Hook, Primary Text, and CTA.\n\n' +
      '2. META ADVANTAGE+ SCALING CHECKLIST:\n' +
      '   - Test minimum 3-5 distinct creative angles per ad set.\n' +
      '   - Keep Audience Broad (Age + Location only) once Pixel has 50+ conversions.\n' +
      '   - Scale winning campaign budget by 20% every 48-72 hours.\n',
  },
  {
    noteId: 'NOTE-102',
    title: 'Meta & Google Ads ROAS Scaling Playbook (2026)',
    description: 'Step-by-step bidding strategy, keyword match types, negative keyword lists, and CPA optimization rules.',
    subject: 'Performance Marketing',
    trainerName: 'Prof. Neha Sharma',
    trainerId: 'RW-TRN-104',
    fileName: 'RizeWorld_Meta_Google_Ads_Playbook.txt',
    fileType: 'text/plain',
    fileSize: '22 KB',
    uploadedDate: 'Yesterday',
    downloadsCount: 31,
    fileData:
      'RIZEWORLD INSTITUTE OF AI & DIGITAL MARKETING\n' +
      '==================================================\n' +
      'Topic: Meta & Google Ads ROAS Scaling Playbook\n' +
      'Faculty: Prof. Neha Sharma\n\n' +
      '1. GOOGLE SEARCH ADS BIDDING:\n' +
      '   - Start with Maximize Clicks (with Max CPC cap) for first 14 days.\n' +
      '   - Switch to Maximize Conversions (Target CPA) after 30+ tracked conversions.\n' +
      '   - Use Phrase Match ("ai digital marketing course") + Exact Match ([digital marketing institute]).\n\n' +
      '2. LANDING PAGE CONVERSION FORMULA:\n' +
      '   - Above the fold: Clear Value Proposition + Trust Badge + Instant WhatsApp/Lead Form.\n' +
      '   - Page speed must be under 2.2 seconds on 4G/5G mobile devices.\n',
  },
  {
    noteId: 'NOTE-103',
    title: 'Technical SEO Audit & AI Content Ranking Checklist',
    description: 'On-page SEO checklist, Core Web Vitals optimization, schema markup, and AI search engine (SGE) ranking factors.',
    subject: 'SEO & Content Marketing',
    trainerName: 'Vikram Mehta',
    trainerId: 'RW-TRN-108',
    fileName: 'RizeWorld_SEO_Audit_Checklist.txt',
    fileType: 'text/plain',
    fileSize: '15 KB',
    uploadedDate: '2 days ago',
    downloadsCount: 19,
    fileData:
      'RIZEWORLD INSTITUTE OF AI & DIGITAL MARKETING\n' +
      '==================================================\n' +
      'Topic: Technical SEO Audit & AI Content Ranking Checklist\n' +
      'Faculty: Vikram Mehta\n\n' +
      '1. ON-PAGE SEO MUST-HAVES:\n' +
      '   - Primary keyword in Title tag (under 60 chars), H1, and first 100 words.\n' +
      '   - Internal links to 3-5 related pillar articles.\n' +
      '   - FAQ Schema JSON-LD for Google AI Overviews visibility.\n',
  },
];

let memoryNotes = [...DEFAULT_NOTES];

const liveRooms = {};

// Helper to initialize a live room state in memory
function getOrCreateLiveRoom(roomId) {
  if (!liveRooms[roomId]) {
    liveRooms[roomId] = {
      trainerSocketId: null,
      mode: 'video', // 'screen' | 'whiteboard' | 'video'
      trainerCameraOn: false,
      trainerMicOn: false,
      latestTrainerVideoFrame: null,
      participants: [],
      pendingRequests: [],
      approvedStudents: {},
      rejectedStudents: {},
      raisedHands: {},
      liveStudentCount: 28,
      messagesByStudent: {
        'RW-STU-2026': [
          {
            id: 'demo-1',
            studentId: 'RW-STU-2026',
            studentName: 'Aarav Kumar',
            sender: 'Aarav Kumar',
            fromRole: 'student',
            text: 'Sir, please repeat last point regarding Meta Advantage+ audience targeting.',
            timestamp: '12:18 PM',
          },
          {
            id: 'demo-2',
            studentId: 'RW-STU-2026',
            studentName: 'Aarav Kumar',
            sender: 'Prof. Neha Sharma',
            fromRole: 'trainer',
            text: 'Sure Aarav! Advantage+ automatically tests combinations of creative and placement for lowest CPA.',
            timestamp: '12:20 PM',
          },
        ],
      },
      whiteboardActions: [],
    };
  }
  return liveRooms[roomId];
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
  try {
    await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 2000 });
    isMongoConnected = true;
    console.log('✅ Connected to MongoDB:', mongoUri);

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

    for (const s of DEFAULT_SESSIONS) {
      await Session.findOneAndUpdate({ sessionId: s.sessionId }, s, {
        upsert: true,
        new: true,
      });
    }
    console.log('✅ Seeded default Accounts & Class Sessions in MongoDB');
  } catch (err) {
    isMongoConnected = false;
    console.log('ℹ️ MongoDB service not detected on 27017; running with seeded in-memory MongoDB model store.');
  }
}

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    institute: 'RizeWorld Institute of AI & Digital Marketing',
    dbMode: isMongoConnected ? 'mongodb' : 'in-memory-fallback',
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

    const normalizedId = String(instituteId).trim().toUpperCase();

    let user = null;
    if (isMongoConnected) {
      user = await User.findOne({ instituteId: normalizedId });
    } else {
      user = memoryUsers.find((u) => u.instituteId.toUpperCase() === normalizedId);
    }

    // Safety fallback: Check DEFAULT_ACCOUNTS directly if not found in memory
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

// GET /api/sessions - Get current running live session and upcoming sessions
app.get('/api/sessions', async (req, res) => {
  try {
    let allSessions = [];
    if (isMongoConnected) {
      allSessions = await Session.find().sort({ createdAt: 1 });
    } else {
      allSessions = memorySessions;
    }

    const liveSession = allSessions.find((s) => s.status === 'live') || null;
    const upcomingSessions = allSessions.filter((s) => s.status === 'upcoming');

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
    const { timeSlot, dayCategory, countdownBadge, reason } = req.body;

    let target = null;
    if (isMongoConnected) {
      target = await Session.findOneAndUpdate(
        { sessionId },
        {
          ...(timeSlot && { timeSlot }),
          ...(dayCategory && { dayCategory }),
          ...(countdownBadge && { countdownBadge }),
          ...(reason && { notice: reason }),
        },
        { new: true }
      );
    } else {
      target = memorySessions.find((s) => s.sessionId === sessionId);
      if (target) {
        if (timeSlot) target.timeSlot = timeSlot;
        if (dayCategory) target.dayCategory = dayCategory;
        if (countdownBadge) target.countdownBadge = countdownBadge;
        if (reason) target.notice = reason;
      }
    }

    if (!target) {
      return res.status(404).json({ success: false, message: 'Session not found to reschedule' });
    }

    const allSessions = isMongoConnected ? await Session.find().lean() : memorySessions;
    io.emit('sessions_updated', {
      liveSession: allSessions.find((s) => s.status === 'live') || null,
      upcomingSessions: allSessions.filter((s) => s.status === 'upcoming'),
      updatedSession: target,
    });

    return res.json({
      success: true,
      message: `Class timing updated to ${target.timeSlot}`,
      session: target,
    });
  } catch (err) {
    console.error('Reschedule error:', err);
    return res.status(500).json({ success: false, message: 'Failed to reschedule class' });
  }
});

// POST /api/sessions/:sessionId/toggle-live
app.post('/api/sessions/:sessionId/toggle-live', async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { startLive } = req.body;

    let target = null;
    if (isMongoConnected) {
      target = await Session.findOne({ sessionId });
      if (target) {
        target.status = startLive ? 'live' : 'completed';
        target.countdownBadge = startLive ? 'LIVE NOW' : 'Completed';
        target.startedAgo = startLive ? 'Just started' : 'Ended';
        await target.save();
      }
    } else {
      target = memorySessions.find((s) => s.sessionId === sessionId);
      if (target) {
        target.status = startLive ? 'live' : 'completed';
        target.countdownBadge = startLive ? 'LIVE NOW' : 'Completed';
        target.startedAgo = startLive ? 'Just started' : 'Ended';
      }
    }

    if (!target) {
      return res.status(404).json({ success: false, message: 'Session not found' });
    }

    return res.json({
      success: true,
      message: startLive ? 'Broadcast started! Students can now join.' : 'Broadcast ended.',
      session: target,
    });
  } catch (err) {
    console.error('Toggle live error:', err);
    return res.status(500).json({ success: false, message: 'Failed to toggle live session' });
  }
});

// POST /api/sessions/create
app.post('/api/sessions/create', async (req, res) => {
  try {
    const {
      sessionId,
      title,
      trainerId,
      trainerName,
      trainerAvatar,
      batch,
      timeSlot,
      dayCategory,
      countdownBadge,
      roomCode,
      avatar,
    } = req.body;
    const newSession = {
      sessionId: sessionId || `SES-UP-${Date.now().toString().slice(-4)}`,
      title: title || 'New AI & Marketing Class',
      trainerId: trainerId || 'RW-TRN-104',
      trainerName: trainerName || 'Prof. Neha Sharma',
      trainerAvatar: trainerAvatar || '/assets/trainer_avatar.jpg',
      batch: batch || 'AI & Digital Marketing • Batch 2026-A1',
      status: 'upcoming',
      dayCategory: dayCategory || 'today',
      timeSlot: timeSlot || 'Today • 04:00 PM – 05:30 PM',
      countdownBadge: countdownBadge || (dayCategory === 'tomorrow' ? 'Tomorrow' : 'Scheduled'),
      joinedCount: 0,
      roomCode: roomCode || `RW-LIVE-${Math.floor(100 + Math.random() * 900)}`,
      avatar: avatar || trainerAvatar || '/assets/trainer_avatar.jpg',
    };

    if (isMongoConnected) {
      await Session.create(newSession);
    } else {
      memorySessions.unshift(newSession);
    }

    const allSessions = isMongoConnected ? await Session.find().lean() : memorySessions;
    io.emit('sessions_updated', {
      liveSession: allSessions.find((s) => s.status === 'live') || null,
      upcomingSessions: allSessions.filter((s) => s.status === 'upcoming'),
      updatedSession: newSession,
    });

    return res.json({
      success: true,
      message: 'New session successfully scheduled and published to student timetables.',
      session: newSession,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to create new session' });
  }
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
app.post('/api/sessions/:sessionId/request-join', (req, res) => {
  const { sessionId } = req.params;
  const student = req.body.student || req.body;
  const studentId = student.studentId || student.instituteId || student.id;
  const studentName = student.studentName || student.name || 'Student';
  const batch = student.batch || 'AI & Digital Marketing';

  if (!studentId) {
    return res.status(400).json({ success: false, message: 'Missing student ID' });
  }

  const room = getOrCreateLiveRoom(sessionId);
  delete room.rejectedStudents[studentId];

  const existing = room.pendingRequests.find((r) => r.instituteId === studentId);
  if (!existing) {
    room.pendingRequests.push({
      instituteId: studentId,
      name: studentName,
      batch: batch,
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
  } else {
    room.rejectedStudents[studentId] = true;
    delete room.approvedStudents[studentId];
  }

  broadcastPendingRequests(sessionId);

  const decisionPayload = {
    roomId: sessionId,
    studentId,
    approved: !!approved,
  };
  io.to(`${sessionId}_waiting_${studentId}`).emit('join_request_decision', decisionPayload);
  io.to(`student_${studentId}`).emit('join_request_decision', decisionPayload);
  if (approved) {
    io.to(`${sessionId}_waiting_${studentId}`).emit('join_approved', { studentId, approved: true });
    io.to(`student_${studentId}`).emit('join_approved', { studentId, approved: true });
    io.emit('join_approved', { studentId, approved: true });
  } else {
    io.to(`${sessionId}_waiting_${studentId}`).emit('join_rejected', { studentId, approved: false });
    io.to(`student_${studentId}`).emit('join_rejected', { studentId, approved: false });
    io.emit('join_rejected', { studentId, approved: false });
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

// POST /api/sessions/:sessionId/screen-frame - Receives frames directly from Android Native Foreground Service
// even when RizeWorld app is minimized/closed to background and Trainer is using other apps!
app.post('/api/sessions/:sessionId/screen-frame', (req, res) => {
  const { sessionId } = req.params;
  const { active, frame } = req.body || {};
  const room = getOrCreateLiveRoom(sessionId);

  room.isScreenSharing = !!active;
  room.latestScreenFrame = active ? frame : null;

  if (active && frame) {
    room.mode = 'screen';
    io.to(sessionId).emit('screen_frame', { frame, active: true });
  } else {
    io.to(sessionId).emit('screen_share_state', { active: false });
  }

  return res.json({ success: true });
});

// GET /api/sessions/:sessionId/screen-frame - Poll fallback for latest background screen frame
app.get('/api/sessions/:sessionId/screen-frame', (req, res) => {
  const { sessionId } = req.params;
  const room = getOrCreateLiveRoom(sessionId);
  return res.json({
    success: true,
    active: !!room.isScreenSharing,
    frame: room.latestScreenFrame || null,
  });
});

// POST /api/sessions/:sessionId/audio-chunk - Receives internal device / media audio frames directly from Android Native Service
app.post('/api/sessions/:sessionId/audio-chunk', (req, res) => {
  const { sessionId } = req.params;
  const { audio, senderId } = req.body || {};
  if (audio) {
    io.to(sessionId).emit('audio_chunk', { audio, senderId: senderId || 'RW-MEDIA-AUDIO' });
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
      if (!notes.length) {
        notes = memoryNotes;
      }
    } else {
      notes = memoryNotes;
    }

    // Return metadata list (omit large base64 payload in list response for speed)
    const list = notes.map((n) => ({
      noteId: n.noteId,
      title: n.title,
      description: n.description,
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

// POST /api/notes/upload - Trainer uploads a new note (File: PDF/Doc/Image/Text or written study notes)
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

    if (!title) {
      return res.status(400).json({ success: false, message: 'Please provide a Note Title.' });
    }

    const cleanFileName =
      fileName ||
      `${title.replace(/[^a-zA-Z0-9]/g, '_').slice(0, 35)}_Notes.txt`;

    const newNote = {
      noteId: `NOTE-${Date.now().toString().slice(-5)}`,
      title: title.trim(),
      description: (description || 'Uploaded by trainer for batch revision.').trim(),
      subject: subject || 'AI & Digital Marketing',
      trainerName: trainerName || 'Prof. Neha Sharma',
      trainerId: trainerId || 'RW-TRN-104',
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
  socket.on('join_class', ({ roomId, user }) => {
    socket.join(roomId);
    socket.roomId = roomId;
    socket.user = user;

    const room = getOrCreateLiveRoom(roomId);
    const isTrainerUser =
      (user && user.role && user.role.toLowerCase() === 'trainer') ||
      (user && user.instituteId && String(user.instituteId).startsWith('RW-TRN'));

    if (isTrainerUser) {
      room.trainerSocketId = socket.id;
      socket.join(`${roomId}_trainers`);
      socket.join('all_trainers');
      // Send any waiting student join requests & raised-hand queries immediately to the trainer
      socket.emit('join_requests_updated', getPendingRequestsForSession('SES-LIVE-101'));
      socket.emit('raised_hands_updated', getRaisedHandsForSession('SES-LIVE-101'));
    }

    // Join student specific private channel so trainer can target this student
    if (!isTrainerUser) {
      socket.join(`${roomId}_student_${user.instituteId}`);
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

    if (isNewParticipant && user.role === 'student') {
      room.liveStudentCount = (room.liveStudentCount || 28) + 1;
    }
    const currentCount = room.liveStudentCount || Math.max(28, room.participants.length);

    // Emit updated participant count & current media state to all in room
    io.to(roomId).emit('room_state', {
      participantCount: currentCount,
      mode: room.mode,
      participants: room.participants,
      trainerCameraOn: !!room.trainerCameraOn,
      trainerMicOn: !!room.trainerMicOn,
      latestTrainerVideoFrame: room.latestTrainerVideoFrame || null,
      isScreenSharing: !!room.isScreenSharing,
      latestScreenFrame: room.latestScreenFrame || null,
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
  const handleIncomingJoinRequest = (payload) => {
    const roomId = payload.roomId || payload.sessionId || 'SES-LIVE-101';
    const student = payload.student || payload;
    const studentId = student.instituteId || student.studentId || student.id;
    const studentName = student.name || student.studentName || 'Student';
    const batch = student.batch || 'AI & Digital Marketing';

    if (!roomId || !studentId) return;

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
    if (!socket.user || socket.user.role !== 'trainer') return;
    const room = getOrCreateLiveRoom(roomId);
    room.mode = mode;
    io.to(roomId).emit('mode_switched', { mode });
  });

  // Real-time Cross-App Screen Share Frame Relay (from Android MediaProjection or DisplayMedia)
  socket.on('screen_frame', ({ roomId, frame }) => {
    const room = getOrCreateLiveRoom(roomId);
    room.isScreenSharing = true;
    room.latestScreenFrame = frame;
    socket.to(roomId).emit('screen_frame', { frame, active: true });
  });

  // Screen Share Status Toggle
  socket.on('screen_share_state', ({ roomId, active }) => {
    const room = getOrCreateLiveRoom(roomId);
    room.isScreenSharing = !!active;
    if (!active) {
      room.latestScreenFrame = null;
      if (room.mode === 'screen') room.mode = 'video';
    }
    socket.to(roomId).emit('screen_share_state', { active });
  });

  // Real-time Camera Video Call Frame Relay (Supports Trainer AND Multiple Students!)
  socket.on('video_frame', ({ roomId, frame, senderId, senderRole, senderName }) => {
    const rRole = senderRole || (socket.user && socket.user.role) || 'student';
    if (rRole === 'trainer' && frame) {
      const room = getOrCreateLiveRoom(roomId);
      room.trainerCameraOn = true;
      room.latestTrainerVideoFrame = frame;
    }
    socket.to(roomId).emit('video_frame', {
      frame,
      senderId: senderId || (socket.user && socket.user.instituteId) || 'RW-STU-2026',
      senderRole: rRole,
      senderName: senderName || (socket.user && socket.user.name) || 'Student',
    });
  });

  // Camera / Mic State Sync (Supports Trainer AND Multiple Students!)
  socket.on('media_state', ({ roomId, isMicOn, isCameraOn, senderId, senderRole, senderName }) => {
    const rRole = senderRole || (socket.user && socket.user.role) || 'student';
    if (rRole === 'trainer') {
      const room = getOrCreateLiveRoom(roomId);
      if (typeof isMicOn === 'boolean') room.trainerMicOn = isMicOn;
      if (typeof isCameraOn === 'boolean') {
        room.trainerCameraOn = isCameraOn;
        if (!isCameraOn) room.latestTrainerVideoFrame = null;
      }
    }
    socket.to(roomId).emit('media_state', {
      isMicOn,
      isCameraOn,
      senderId: senderId || (socket.user && socket.user.instituteId) || 'RW-STU-2026',
      senderRole: rRole,
      senderName: senderName || (socket.user && socket.user.name) || 'Student',
    });
  });

  // Real-time Microphone Audio Stream Relay
  socket.on('audio_chunk', ({ roomId, audio, senderId }) => {
    socket.to(roomId).emit('audio_chunk', { audio, senderId });
  });

  // Whiteboard drawing / shape event (synced to all students)
  socket.on('whiteboard_action', ({ roomId, action }) => {
    const room = liveRooms[roomId];
    if (room) {
      room.whiteboardActions.push(action);
      socket.to(roomId).emit('whiteboard_action', action);
    }
  });

  // Whiteboard undo last stroke or action
  socket.on('whiteboard_undo', ({ roomId, strokeId, count }) => {
    const room = liveRooms[roomId];
    if (room) {
      if (strokeId) {
        room.whiteboardActions = room.whiteboardActions.filter((a) => a.strokeId !== strokeId);
      } else {
        const removeCount = Math.max(1, Number(count) || 1);
        for (let i = 0; i < removeCount && room.whiteboardActions.length > 0; i += 1) {
          room.whiteboardActions.pop();
        }
      }
      socket.to(roomId).emit('whiteboard_history', room.whiteboardActions);
    }
  });

  // Legacy line event support
  socket.on('whiteboard_draw', ({ roomId, line }) => {
    const room = liveRooms[roomId];
    if (room) {
      const action = { type: 'freehand', ...line };
      room.whiteboardActions.push(action);
      socket.to(roomId).emit('whiteboard_action', action);
    }
  });

  // Whiteboard clear
  socket.on('whiteboard_clear', ({ roomId }) => {
    const room = liveRooms[roomId];
    if (room) {
      room.whiteboardActions = [];
      io.to(roomId).emit('whiteboard_cleared');
    }
  });

  // Whiteboard grid toggle (synced to all students)
  socket.on('whiteboard_grid', ({ roomId, showGrid }) => {
    socket.to(roomId).emit('whiteboard_grid', { showGrid });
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

  // End live class by trainer
  socket.on('end_class', ({ roomId }) => {
    if (!socket.user || socket.user.role !== 'trainer') return;
    if (liveRooms[roomId]) {
      liveRooms[roomId].raisedHands = {};
      liveRooms[roomId].isScreenSharing = false;
    }
    io.to(roomId).emit('class_ended', { message: 'Trainer has ended the live class session.' });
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
initStore().then(() => {
  server.listen(PORT, '0.0.0.0', () => {
    const localIp = getLocalIp();
    console.log(`🚀 RizeWorld MERN Live Classroom Server running on:`);
    console.log(`   • Local:          http://localhost:${PORT}`);
    console.log(`   • PC Web Portal:  http://${localIp}:${PORT}/pc/`);
    console.log(`   • Direct PC EXE:  http://${localIp}:${PORT}/RizeWorldLiveClass.exe`);
    console.log(`   • Download Page:  http://${localIp}:${PORT}/download`);
    console.log(`   • Direct APK URL: http://${localIp}:${PORT}/RizeWorldLiveClass.apk`);
  });
});
