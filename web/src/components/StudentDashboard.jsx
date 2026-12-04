import React, { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import { getInitialApiBase, resolveWorkingApiBase } from '../apiConfig.js';
import {
  FiArrowLeft,
  FiArrowUpRight,
  FiClock,
  FiCalendar,
  FiCheckCircle,
  FiCheck,
  FiSearch,
  FiCode,
  FiTarget,
  FiCpu,
  FiZap,
  FiDownload,
  FiFileText,
  FiUser,
  FiCamera,
  FiHome,
  FiTrendingUp,
  FiMessageSquare,
  FiPlay,
  FiLogOut,
  FiRadio,
  FiX,
  FiMenu,
  FiShield,
} from './icons.jsx';

// Built-in static notes matching reference image 4
const REFERENCE_NOTES = [
  {
    id: 'ref-note-1',
    title: 'AI Prompt Engineering Master Guide & Cheat Sheet',
    description:
      'Complete framework for ChatGPT, Claude & Midjourney ad copywriting prompts with 25+ real campaign examples and token optimization techniques.',
    fileSize: '18 KB',
    timeAgo: 'Today • 11:30 AM',
    fileUrl: null,
  },
  {
    id: 'ref-note-2',
    title: 'Meta & Google Ads ROAS Scaling Playbook (2026)',
    description:
      'Step-by-step bidding strategy, keyword match types, negative keyword lists, and CPA reduction frameworks used by top growth agencies.',
    fileSize: '22 KB',
    timeAgo: 'Yesterday',
    fileUrl: null,
  },
  {
    id: 'ref-note-3',
    title: 'Technical SEO Audit & AI Content Ranking Checklist',
    description:
      'On-page SEO checklist, Core Web Vitals optimization, schema markup, and AI search indexing tactics for Google Search Console and Bing.',
    fileSize: '15 KB',
    timeAgo: '2 days ago',
    fileUrl: null,
  },
];

// Schedule sessions matching reference image 2 & 3
const SCHEDULE_SESSIONS = [
  {
    sessionId: 'SES-LIVE-101',
    title: 'AI Prompt Engineering & Meta Ads Scaling',
    domain: 'Paid Social & Gen AI',
    tag: 'Paid Social',
    trainerName: 'Prof. Neha Sharma',
    batch: 'Batch 2026-A1',
    timeSlot: 'Today • 12:00 PM – 01:30 PM',
    shortTime: '12:00–1:30',
    status: 'live',
    dayCategory: 'today',
    badge: 'TODAY (LIVE)',
    dateBadge: 'Mon 30 Nov',
    roomCode: 'RW-AI-101',
    bgColor: 'bg-[#EBF9F1]',
    borderColor: 'border-emerald-200/80',
    tagBg: 'bg-[#D2F4E2] text-emerald-800',
  },
  {
    sessionId: 'SES-UP-102',
    title: 'Google Search Ads & Keyword Bidding',
    domain: 'Search & PPC',
    tag: 'Search & PPC',
    trainerName: 'Rajesh Verma',
    batch: 'Batch 2026-A1',
    timeSlot: 'Today • 02:30 PM – 04:00 PM',
    shortTime: '2:30–4:00',
    status: 'upcoming',
    dayCategory: 'today',
    badge: 'TODAY',
    dateBadge: 'Mon 30 Nov',
    roomCode: 'RW-ADS-102',
    bgColor: 'bg-[#FDF2F2]',
    borderColor: 'border-rose-200/80',
    tagBg: 'bg-rose-100 text-rose-700',
  },
  {
    sessionId: 'SES-UP-104',
    title: 'SEO Audit & AI Content Ranking',
    domain: 'Generative AI',
    tag: 'Generative AI',
    trainerName: 'Vikram Mehta',
    batch: 'Batch 2026-A1',
    timeSlot: 'Today • 04:00 PM – 05:30 PM',
    shortTime: '4:00–5:30',
    status: 'upcoming',
    dayCategory: 'today',
    badge: 'TODAY',
    dateBadge: 'Mon 30 Nov',
    roomCode: 'RW-SEO-104',
    bgColor: 'bg-[#EDFAF3]',
    borderColor: 'border-emerald-200/80',
    tagBg: 'bg-emerald-100 text-emerald-800',
  },
  {
    sessionId: 'SES-UP-101',
    title: 'Meta Performance Max Ads & Conversion API',
    domain: 'Paid Social',
    tag: 'Paid Social',
    trainerName: 'Prof. Neha Sharma',
    batch: 'Batch 2026-A1',
    timeSlot: 'Today • 05:00 PM – 06:30 PM',
    shortTime: '5:00–6:30',
    status: 'upcoming',
    dayCategory: 'today',
    badge: 'TODAY',
    dateBadge: 'Mon 30 Nov',
    roomCode: 'RW-META-101',
    bgColor: 'bg-[#F0F5FF]',
    borderColor: 'border-blue-200/80',
    tagBg: 'bg-blue-100 text-blue-700',
  },
  {
    sessionId: 'SES-UP-103',
    title: 'ChatGPT Automation for Social Media Campaigns',
    domain: 'Automation & AI',
    tag: 'Automation',
    trainerName: 'Vikram Mehta',
    batch: 'Batch 2026-A1',
    timeSlot: 'Tomorrow • 11:00 AM – 12:30 PM',
    shortTime: '11:00–12:30',
    status: 'upcoming',
    dayCategory: 'tomorrow',
    badge: 'TOMORROW',
    dateBadge: 'Tue 01 Dec',
    roomCode: 'RW-GPT-103',
    bgColor: 'bg-[#FAF5FF]',
    borderColor: 'border-purple-200/80',
    tagBg: 'bg-purple-100 text-purple-700',
  },
];

export default function StudentDashboard({
  user,
  onJoinLive,
  onLogout,
  activeTab = 'home',
  onTabChange,
  onSwitchRole,
}) {
  const [scheduleFilter, setScheduleFilter] = useState('all'); // 'all', 'today', 'tomorrow'
  const [menuOpen, setMenuOpen] = useState(false);
  const [downloadToast, setDownloadToast] = useState(null);
  const [apiBase, setApiBase] = useState(getInitialApiBase());
  const [serverNotes, setServerNotes] = useState([]);
  const [joinRequestState, setJoinRequestState] = useState('idle'); // 'idle' | 'waiting' | 'approved' | 'rejected'
  const [pendingSession, setPendingSession] = useState(null);
  const socketRef = useRef(null);
  const pollTimerRef = useRef(null);
  const pendingSessionRef = useRef(null);

  useEffect(() => {
    resolveWorkingApiBase().then((host) => {
      setApiBase(host);
      if (host) fetchServerNotes(host);
    });
  }, []);

  // Real-time Socket.IO connection for Student Join Request approval
  useEffect(() => {
    if (!apiBase) return;
    const myId = user?.instituteId || 'RW-STU-2026';
    const myName = user?.name || 'Aarav Kumar';

    const socket = io(apiBase, {
      transports: ['polling', 'websocket'],
      reconnectionAttempts: 5,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      socket.emit('student_login', {
        studentId: myId,
        studentName: myName,
        sessionId: 'SES-LIVE-101',
      });
    });

    const enterApprovedClass = () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
      setJoinRequestState('approved');
      const target = pendingSessionRef.current || SCHEDULE_SESSIONS[0];
      onJoinLive({
        ...target,
        userRole: 'student',
        studentId: myId,
        studentName: myName,
      });
    };

    socket.on('join_approved', (data) => {
      if (!data || data.studentId === myId) {
        enterApprovedClass();
      }
    });

    socket.on('join_request_decision', (data) => {
      if (data && data.studentId === myId) {
        if (data.approved) {
          enterApprovedClass();
        } else {
          if (pollTimerRef.current) clearInterval(pollTimerRef.current);
          setJoinRequestState('rejected');
          setDownloadToast('Trainer declined your join request.');
          setTimeout(() => setDownloadToast(null), 3500);
        }
      }
    });

    socket.on('join_rejected', (data) => {
      if (data && data.studentId === myId) {
        if (pollTimerRef.current) clearInterval(pollTimerRef.current);
        setJoinRequestState('rejected');
        setDownloadToast('Trainer declined your join request.');
        setTimeout(() => setDownloadToast(null), 3500);
      }
    });

    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
      socket.disconnect();
    };
  }, [apiBase, user?.instituteId]);

  const handleRequestJoinLive = (targetSession = null) => {
    const sessionToJoin =
      targetSession && targetSession.sessionId ? targetSession : SCHEDULE_SESSIONS[0];
    const sId = sessionToJoin.sessionId || 'SES-LIVE-101';
    const studentId = user?.instituteId || 'RW-STU-2026';
    const studentName = user?.name || 'Aarav Kumar';
    const batch = user?.batch || 'AI & Digital Marketing';

    setPendingSession(sessionToJoin);
    pendingSessionRef.current = sessionToJoin;
    setJoinRequestState('waiting');

    if (!apiBase) {
      setJoinRequestState('approved');
      onJoinLive({
        ...sessionToJoin,
        userRole: 'student',
        studentId,
        studentName,
      });
      return;
    }

    if (socketRef.current) {
      socketRef.current.emit('request_join', {
        studentId,
        studentName,
        batch,
        sessionId: sId,
        roomId: sId,
      });
      socketRef.current.emit('request_join_class', {
        roomId: sId,
        sessionId: sId,
        student: { instituteId: studentId, name: studentName, batch },
      });
    }

    fetch(`${apiBase}/api/sessions/${sId}/request-join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentId, studentName, batch, sessionId: sId, roomId: sId }),
    }).catch(() => {});

    if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    pollTimerRef.current = setInterval(async () => {
      try {
        const res = await fetch(
          `${apiBase}/api/sessions/${sId}/request-status?studentId=${encodeURIComponent(studentId)}`
        );
        const data = await res.json();
        if (res.ok && data.success) {
          if (data.status === 'approved') {
            clearInterval(pollTimerRef.current);
            setJoinRequestState('approved');
            onJoinLive({
              ...sessionToJoin,
              userRole: 'student',
              studentId,
              studentName,
            });
          } else if (data.status === 'rejected') {
            clearInterval(pollTimerRef.current);
            setJoinRequestState('rejected');
            setDownloadToast('Trainer declined your join request.');
            setTimeout(() => setDownloadToast(null), 3500);
          }
        }
      } catch (e) {}
    }, 1200);
  };

  const handleCancelJoinRequest = () => {
    if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    setJoinRequestState('idle');
    const sId = pendingSession?.sessionId || 'SES-LIVE-101';
    const studentId = user?.instituteId || 'RW-STU-2026';
    if (!apiBase || !socketRef.current) return;
    socketRef.current.emit('cancel_request', { studentId, sessionId: sId, roomId: sId });
    socketRef.current.emit('cancel_join_request', { studentId, roomId: sId });
  };

  const fetchServerNotes = async (host = apiBase) => {
    if (!host) return;
    try {
      const res = await fetch(`${host}/api/notes`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.notes)) {
          setServerNotes(data.notes);
        }
      }
    } catch (e) {}
  };

  const handleDownload = (noteTitle) => {
    setDownloadToast(`Downloaded: "${noteTitle}"`);
    setTimeout(() => {
      setDownloadToast(null);
    }, 3000);
  };

  const filteredSchedule = SCHEDULE_SESSIONS.filter((s) => {
    if (scheduleFilter === 'today') return s.dayCategory === 'today';
    if (scheduleFilter === 'tomorrow') return s.dayCategory === 'tomorrow';
    return true;
  });

  const liveSession = SCHEDULE_SESSIONS[0];

  return (
    <div className="flex-1 w-full overflow-x-hidden bg-gradient-to-b from-[#FDF5EE] via-[#FBF9FC] to-[#F6F8FB] min-h-screen pb-28 overflow-y-auto selection:bg-blue-100">
      {/* Toast Notification for Downloads */}
      {downloadToast && (
        <div className="fixed top-20 right-6 z-50 bg-slate-900 text-white px-5 py-3 rounded-2xl shadow-2xl flex items-center gap-3 text-xs font-bold animate-bounce border border-slate-700">
          <FiCheck className="w-4 h-4 text-emerald-400" />
          <span>{downloadToast}</span>
        </div>
      )}

      {/* Top Reference Header: Hamburger (Left), Centered Institute Logo, Student Avatar (Right) */}
      <header className="w-full max-w-6xl mx-auto px-5 sm:px-8 pt-3.5 pb-1 flex items-center justify-between relative z-30">
        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="w-10 h-10 rounded-full bg-white shadow-xs border border-slate-200/70 flex items-center justify-center text-slate-700 hover:bg-slate-50 active:scale-95 transition-all cursor-pointer"
            title="Student Menu"
          >
            {menuOpen ? <FiX className="w-4 h-4" /> : <FiMenu className="w-4 h-4" />}
          </button>

          {menuOpen && (
            <div className="absolute left-0 mt-2 w-56 bg-white rounded-2xl shadow-2xl border border-slate-100 p-2 space-y-1 z-50">
              <div className="px-3 py-2 border-b border-slate-100">
                <div className="text-xs font-black text-slate-900 truncate">
                  {user?.name || 'Aarav Kumar'}
                </div>
                <div className="text-[10px] font-semibold text-slate-400">
                  ID: {user?.instituteId || 'RW-STU-2026'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onTabChange && onTabChange('home');
                }}
                className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
              >
                <FiHome className="w-3.5 h-3.5 text-slate-500" />
                <span>Learning Hub</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onTabChange && onTabChange('schedule');
                }}
                className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
              >
                <FiCalendar className="w-3.5 h-3.5 text-slate-500" />
                <span>Class Schedule</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onTabChange && onTabChange('notes');
                }}
                className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
              >
                <FiFileText className="w-3.5 h-3.5 text-slate-500" />
                <span>Study Materials</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  handleRequestJoinLive(liveSession);
                }}
                className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-emerald-700 bg-emerald-50/70 hover:bg-emerald-50 flex items-center gap-2 cursor-pointer"
              >
                <FiRadio className="w-3.5 h-3.5 text-emerald-600" />
                <span>Join Live Class</span>
              </button>
              {onSwitchRole && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onSwitchRole('trainer');
                  }}
                  className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-blue-700 hover:bg-blue-50 flex items-center gap-2 cursor-pointer"
                >
                  <FiShield className="w-3.5 h-3.5 text-blue-600" />
                  <span>Switch to Trainer View</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onLogout && onLogout();
                }}
                className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 flex items-center gap-2 border-t border-slate-100 mt-1 pt-2 cursor-pointer"
              >
                <FiLogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>

        {/* Center Brand Logo */}
        <div
          onClick={() => onTabChange && onTabChange('home')}
          className="flex items-center justify-center cursor-pointer"
        >
          <img
            src="./assets/rizeworld_logo.png"
            alt="RizeWorld Institute"
            className="h-9 sm:h-10 w-auto object-contain"
            onError={(e) => {
              e.currentTarget.src = './assets/rizeworld-logo.png';
            }}
          />
        </div>

        {/* Right Student Avatar */}
        <button
          type="button"
          onClick={() => onTabChange && onTabChange('profile')}
          className="w-10 h-10 rounded-full overflow-hidden border-2 border-white shadow-sm ring-1 ring-slate-200/70 active:scale-95 transition-transform cursor-pointer"
          title="Student Profile"
        >
          <img
            src="./assets/avatar_boy.png"
            alt={user?.name || 'Student'}
            className="w-full h-full object-cover object-top"
          />
        </button>
      </header>

      <div className="max-w-6xl mx-auto px-5 sm:px-8 py-3 space-y-5">
        {/* ========================================================================= */}
        {/* VIEW 1: LEARNING HUB (STUDENT HOME - Matches Reference Screenshot)        */}
        {/* ========================================================================= */}
        {activeTab === 'home' && (
          <div className="space-y-5">
            {/* Greeting Header */}
            <div>
              <h1 className="text-2xl sm:text-[28px] font-black text-slate-900 tracking-tight leading-tight">
                Welcome Back!
              </h1>
              <p className="text-xs font-semibold text-slate-400 mt-0.5">
                Learn • Practice • Grow
              </p>
            </div>

            {/* About Institute Section */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
                  About Institute
                </h2>
                <span className="px-3 py-0.5 bg-[#F3E8FF] text-[#7E22CE] rounded-full text-[11px] font-bold">
                  RizeWorld
                </span>
              </div>

              {/* Dark Institute Banner (Seamless right-side photo blend) */}
              <div className="bg-[#160518] rounded-[24px] text-white shadow-xl relative overflow-hidden min-h-[195px] sm:min-h-[225px] flex flex-col sm:flex-row items-stretch justify-between border border-purple-950/50">
                <div className="relative z-10 p-6 sm:p-8 flex flex-col justify-center max-w-xl">
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                    RIZEWORLD INSTITUTE
                  </div>
                  <h3 className="text-xl sm:text-[28px] font-black text-white leading-tight mt-1">
                    AI &amp; Digital Marketing
                  </h3>
                  <p className="text-xs text-slate-300/80 font-medium mt-1">
                    Live Project Learning
                  </p>

                  {/* 3 Rounded Square Tool Badges (Meta, Photoshop, React) */}
                  <div className="pt-5 flex items-center gap-2.5">
                    <div
                      className="w-10 h-10 rounded-xl bg-[#0F1830] border border-[#2563EB]/55 flex items-center justify-center shadow-inner p-1.5"
                      title="Meta Certified"
                    >
                      <img
                        src="./assets/icon_meta_3d.png"
                        alt="Meta"
                        className="w-6 h-6 object-contain select-none"
                      />
                    </div>

                    <div
                      className="w-10 h-10 rounded-xl bg-[#071D32] border border-[#00C8FF]/45 flex items-center justify-center text-[#38BDF8] font-black text-xs shadow-inner"
                      title="Photoshop Design"
                    >
                      <span>Ps</span>
                    </div>

                    <div
                      className="w-10 h-10 rounded-xl bg-[#0A1F2C] border border-[#38BDF8]/40 flex items-center justify-center text-[#38BDF8] shadow-inner"
                      title="React & AI Development"
                    >
                      <svg
                        className="w-5 h-5"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.6"
                      >
                        <ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(0 12 12)" />
                        <ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(60 12 12)" />
                        <ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(120 12 12)" />
                        <circle cx="12" cy="12" r="1.5" fill="currentColor" />
                      </svg>
                    </div>
                  </div>
                </div>

                {/* Right-side blended student with laptop photo */}
                <div className="relative w-full h-44 sm:h-auto sm:w-[44%] md:w-[38%] flex-shrink-0 overflow-hidden">
                  <img
                    src="./assets/featured_course_girl.jpg"
                    alt="Student with laptop"
                    className="w-full h-full object-cover object-center"
                  />
                  <div className="hidden sm:block absolute inset-0 bg-gradient-to-r from-[#160518] via-[#160518]/35 to-transparent" />
                  <div className="sm:hidden absolute inset-0 bg-gradient-to-b from-[#160518] via-transparent to-transparent" />
                </div>
              </div>
            </div>

            {/* Class Schedule Preview Section */}
            <div className="space-y-3.5 pt-1">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
                    Class Schedule
                  </h2>
                  <span className="px-2.5 py-0.5 bg-[#F3E8FF] text-[#7E22CE] text-[11px] font-bold rounded-full">
                    {SCHEDULE_SESSIONS.length} Classes
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onTabChange && onTabChange('schedule')}
                  className="text-xs font-bold text-[#2563EB] hover:text-blue-800 flex items-center gap-0.5 cursor-pointer"
                >
                  <span>See All</span>
                  <FiArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Full-width 3-Segment White Pill Filter Bar */}
              <div className="w-full bg-white rounded-full p-1 border border-slate-200/70 shadow-xs grid grid-cols-3 gap-1">
                <button
                  type="button"
                  onClick={() => setScheduleFilter('all')}
                  className={`py-2 px-1.5 sm:px-3 rounded-full text-[11px] sm:text-xs font-bold transition-all text-center whitespace-nowrap cursor-pointer ${
                    scheduleFilter === 'all'
                      ? 'bg-[#111827] text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All ({SCHEDULE_SESSIONS.length})
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleFilter('today')}
                  className={`py-2 px-1.5 sm:px-3 rounded-full text-[11px] sm:text-xs font-bold transition-all flex items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap cursor-pointer ${
                    scheduleFilter === 'today'
                      ? 'bg-[#111827] text-white shadow-sm'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span>Today</span>
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleFilter('tomorrow')}
                  className={`py-2 px-1.5 sm:px-3 rounded-full text-[11px] sm:text-xs font-bold transition-all flex items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap cursor-pointer ${
                    scheduleFilter === 'tomorrow'
                      ? 'bg-[#111827] text-white shadow-sm'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                  <span>Tomorrow</span>
                </button>
              </div>

              {/* Schedule Timeline Student Cards */}
              <div className="space-y-3 pt-1">
                {filteredSchedule.map((session) => {
                  const rawStart = (session.shortTime || '12:00').split('–')[0].trim();
                  const displayTime = rawStart.includes(':') && rawStart.indexOf(':') === 1 ? `0${rawStart}` : rawStart;
                  const isLive = session.status === 'live';

                  return (
                    <div key={session.sessionId} className="flex items-start gap-2.5 sm:gap-3">
                      <div className="w-10 sm:w-11 pt-2 text-[11px] font-bold text-slate-400 tabular-nums text-left flex-shrink-0">
                        {displayTime}
                      </div>
                      <div className="flex-1 min-w-0 border-t border-slate-200/75 pt-2.5">
                        <div
                          onClick={() =>
                            isLive
                              ? handleRequestJoinLive(session)
                              : onTabChange && onTabChange('schedule')
                          }
                          className={`w-full sm:w-[295px] ${session.bgColor} border ${session.borderColor} rounded-2xl p-4 cursor-pointer hover:shadow-md transition-all group`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className={`px-2.5 py-0.5 ${session.tagBg} text-[10px] font-bold rounded-full`}>
                                {session.tag}
                              </span>
                              {isLive && (
                                <span className="px-2 py-0.5 bg-[#00A859] text-white text-[10px] font-extrabold rounded-full inline-flex items-center gap-1">
                                  <span className="w-1.5 h-1.5 rounded-full bg-white" />
                                  <span>LIVE</span>
                                </span>
                              )}
                            </div>
                            <FiArrowUpRight className="w-3.5 h-3.5 text-slate-500 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0" />
                          </div>
                          <h4 className="text-[13px] font-black text-slate-900 leading-snug">
                            {session.title}
                          </h4>
                          <div className="text-[11px] text-slate-500 font-medium mt-2.5 flex items-center justify-between gap-2">
                            <span>{session.shortTime}</span>
                            <span className="text-slate-500 truncate">{session.trainerName}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 2 Month Free Internship Program Banner */}
            <div className="relative overflow-hidden rounded-[30px] bg-[#E4F2FE] border border-sky-200/70 p-6 sm:p-7 shadow-sm">
              {/* Subtle Grid Background */}
              <div
                className="absolute inset-0 opacity-20 pointer-events-none"
                style={{
                  backgroundImage:
                    'linear-gradient(#0284c7 1px, transparent 1px), linear-gradient(90deg, #0284c7 1px, transparent 1px)',
                  backgroundSize: '24px 24px',
                }}
              />

              <div className="relative z-10 flex flex-col sm:flex-row items-center justify-between gap-6">
                <div className="space-y-1.5 text-center sm:text-left">
                  <h3 className="text-2xl sm:text-3xl font-black text-slate-900 leading-tight">
                    2 Month Free
                  </h3>
                  <div className="text-xl sm:text-2xl font-black text-[#1A5A96] leading-tight">
                    Internship Program
                  </div>
                  <p className="text-xs sm:text-sm font-bold text-slate-600 pt-1">
                    After Course Completion
                  </p>
                </div>

                <div className="relative w-40 h-40 sm:w-48 sm:h-48 flex-shrink-0 rounded-2xl overflow-hidden shadow-lg border-2 border-white/80">
                  <img
                    src="./assets/internship_student.jpg"
                    alt="Internship Student"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </div>

            {/* Our Courses Section */}
            <div className="space-y-4 pt-2">
              <h2 className="text-2xl font-black text-slate-900 tracking-tight">
                Our Courses
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-2 gap-4">
                {/* 1. SEO Course */}
                <div className="bg-[#FFF3EC] border border-orange-200/60 rounded-3xl p-5 space-y-3 hover:shadow-md transition-all">
                  <div className="w-12 h-12 rounded-full bg-[#FFE2D1] flex items-center justify-center text-orange-600">
                    <FiSearch className="w-5 h-5 stroke-[2.5]" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-slate-900">
                      SEO Course
                    </h3>
                    <p className="text-xs text-slate-500 font-medium mt-0.5">
                      Rank Higher. Grow Faster.
                    </p>
                  </div>
                </div>

                {/* 2. Social Media Marketing */}
                <div className="bg-[#F0F5FF] border border-blue-200/60 rounded-3xl p-5 space-y-3 hover:shadow-md transition-all">
                  <div className="w-12 h-12 rounded-full bg-[#DCE8FF] flex items-center justify-center p-2">
                    <img
                      src="./assets/icon_meta_3d.png"
                      alt="Social Media Marketing"
                      className="w-7 h-7 object-contain select-none"
                    />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-slate-900">
                      Social Media Marketing
                    </h3>
                    <p className="text-xs text-slate-500 font-medium mt-0.5">
                      Viral Reach & Brand Scale
                    </p>
                  </div>
                </div>

                {/* 3. Performance Marketing */}
                <div className="bg-[#FFF2EE] border border-rose-200/60 rounded-3xl p-5 space-y-3 hover:shadow-md transition-all">
                  <div className="w-12 h-12 rounded-full bg-[#FFE0D7] flex items-center justify-center text-rose-600">
                    <FiTarget className="w-5 h-5 stroke-[2.5]" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-slate-900">
                      Performance Marketing
                    </h3>
                    <p className="text-xs text-slate-500 font-medium mt-0.5">
                      Paid Ads, ROAS & Funnels
                    </p>
                  </div>
                </div>

                {/* 4. Website Development */}
                <div className="bg-[#FEFCE8] border border-yellow-200/80 rounded-3xl p-5 space-y-3 hover:shadow-md transition-all">
                  <div className="w-12 h-12 rounded-full bg-[#FEF08A] flex items-center justify-center text-yellow-800">
                    <FiCode className="w-5 h-5 stroke-[2.5]" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-slate-900">
                      Website Development
                    </h3>
                    <p className="text-xs text-slate-500 font-medium mt-0.5">
                      Code. Build. Innovate.
                    </p>
                  </div>
                </div>

                {/* 5. Graphic Design */}
                <div className="bg-[#F0FDF4] border border-emerald-200/60 rounded-3xl p-5 space-y-3 hover:shadow-md transition-all">
                  <div className="w-12 h-12 rounded-full bg-[#DCFCE7] flex items-center justify-center text-emerald-600">
                    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <path d="M12 19l7-7 3 3-7 7-3-3z" />
                      <path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z" />
                      <path d="M2 2l7.586 7.586" />
                      <circle cx="11" cy="11" r="2" />
                    </svg>
                  </div>
                  <div>
                    <h3 className="text-base font-black text-slate-900">
                      Graphic Design
                    </h3>
                    <p className="text-xs text-slate-500 font-medium mt-0.5">
                      Design. Create. Inspire.
                    </p>
                  </div>
                </div>

                {/* 6. Video Editing */}
                <div className="bg-[#FAF5FF] border border-purple-200/60 rounded-3xl p-5 space-y-3 hover:shadow-md transition-all">
                  <div className="w-12 h-12 rounded-full bg-[#F3E8FF] flex items-center justify-center text-purple-600">
                    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <rect x="2" y="4" width="14" height="16" rx="2" />
                      <path d="M16 10l6-4v12l-6-4v-4z" />
                    </svg>
                  </div>
                  <div>
                    <h3 className="text-base font-black text-slate-900">
                      Video Editing
                    </h3>
                    <p className="text-xs text-slate-500 font-medium mt-0.5">
                      Reels, YouTube & Premiere
                    </p>
                  </div>
                </div>

                {/* 7. AI Digital Marketing (Wide Card) */}
                <div className="sm:col-span-2 bg-gradient-to-r from-[#ECFDF5] to-[#F0FDFA] border border-teal-200/60 rounded-3xl p-5 flex items-center gap-4 hover:shadow-md transition-all">
                  <div className="w-12 h-12 rounded-full bg-[#CCFBF1] flex-shrink-0 flex items-center justify-center text-teal-700">
                    <FiCpu className="w-6 h-6 stroke-[2.5]" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-slate-900">
                      AI Digital Marketing
                    </h3>
                    <p className="text-xs text-slate-500 font-medium mt-0.5">
                      Automation, GenAI & Future Strategy
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* New Batch Starting Soon! 4 Month Master Course Banner */}
            <div className="rounded-[30px] bg-[#E8F8F0] border border-emerald-200/70 p-6 sm:p-7 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-6 overflow-hidden">
              <div className="relative w-44 h-44 sm:w-52 sm:h-52 flex-shrink-0 rounded-2xl overflow-hidden shadow-md">
                <img
                  src="./assets/student_girl_hero.png"
                  alt="Student Girl with Books"
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="space-y-2 text-center sm:text-left flex-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 bg-emerald-100/80 px-3 py-1 rounded-full">
                  <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
                  <span>New Batch Starting Soon!</span>
                </div>
                <h3 className="text-2xl sm:text-3xl font-black text-[#0F4D33] leading-tight">
                  4 Month Master Course
                </h3>
                <p className="text-xs font-bold text-slate-600">
                  Live Project Learning
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => onTabChange && onTabChange('schedule')}
                    className="px-5 py-2.5 bg-[#0F4D33] hover:bg-[#0b3825] text-white text-xs font-bold rounded-full transition-all shadow-sm"
                  >
                    View Batch & Timings
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* VIEW 2: CLASS SCHEDULE / TODAY'S CLASS (Reference Image 3) */}
        {/* ========================================================================= */}
        {activeTab === 'schedule' && (
          <div className="space-y-6">
            {/* Header with Circular Back Arrow */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onTabChange && onTabChange('home')}
                className="w-10 h-10 rounded-full bg-white border border-slate-200 text-slate-700 flex items-center justify-center shadow-sm hover:bg-slate-50 transition-all"
                title="Back to Learning Hub"
              >
                <FiArrowLeft className="w-5 h-5" />
              </button>
              <h1 className="text-2xl font-black text-slate-900 tracking-tight">
                Today's Class
              </h1>
            </div>

            {/* Hero Mint Card: Live Class in Session */}
            <div className="relative overflow-hidden rounded-[32px] bg-gradient-to-br from-[#E2F7EB] via-[#D8F3E5] to-[#C9EFE0] border border-emerald-200/60 p-6 sm:p-8 shadow-sm">
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 relative z-10">
                <div className="space-y-3 max-w-lg">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-900">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 animate-ping" />
                    <span>Live Class in Session</span>
                  </div>

                  <h2 className="text-2xl sm:text-3xl font-black text-slate-900 leading-tight">
                    {liveSession.title}
                  </h2>

                  <p className="text-xs text-slate-600 font-medium">
                    Batch: AI & Digital Marketing • {liveSession.batch} • {liveSession.trainerName}
                  </p>

                  {/* STEP 06/10 Progress Slider */}
                  <div className="pt-2 space-y-1.5 max-w-xs">
                    <div className="text-xs font-black text-slate-900 tracking-wider">
                      STEP 06/10
                    </div>
                    <div className="relative w-full h-1.5 bg-slate-300 rounded-full flex items-center">
                      <div className="h-full bg-slate-900 rounded-full w-3/5" />
                      <div className="absolute left-[60%] -translate-x-1/2 w-4 h-4 bg-slate-900 rounded-full border-2 border-white shadow" />
                    </div>
                  </div>

                  {/* Tap to Enter Live Stream Action */}
                  <div className="pt-3">
                    <button
                      type="button"
                      onClick={() => handleRequestJoinLive(liveSession)}
                      className="flex items-center gap-3.5 group cursor-pointer"
                    >
                      <div className="w-12 h-12 rounded-full bg-slate-900 text-white flex items-center justify-center shadow-xl group-hover:scale-105 group-hover:bg-slate-800 transition-all">
                        <FiPlay className="w-5 h-5 fill-white ml-0.5" />
                      </div>
                      <span className="text-sm font-black text-slate-900 group-hover:text-emerald-900 transition-colors">
                        Tap to Enter Live Stream
                      </span>
                    </button>
                  </div>
                </div>

                {/* Right 3D Art Illustration */}
                <div className="relative w-44 h-44 sm:w-52 sm:h-52 flex-shrink-0 self-center">
                  <img
                    src="./assets/art_digital_marketing_3d.png"
                    alt="Digital Marketing 3D"
                    className="w-full h-full object-contain drop-shadow-md"
                  />
                </div>
              </div>
            </div>

            {/* Upcoming Classes Section */}
            <div className="space-y-4 pt-2">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-black text-slate-900 tracking-tight">
                  Upcoming Classes
                </h2>
                <span className="px-3 py-1 bg-slate-100 text-slate-600 text-xs font-bold rounded-full">
                  5 of 5 Classes
                </span>
              </div>

              {/* Filter Pills */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setScheduleFilter('all')}
                  className={`px-3.5 sm:px-5 py-2 rounded-full text-xs font-bold transition-all cursor-pointer ${
                    scheduleFilter === 'all'
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  All Classes
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleFilter('today')}
                  className={`px-3.5 sm:px-5 py-2 rounded-full text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                    scheduleFilter === 'today'
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'bg-[#E8FAF0] text-emerald-800 border border-emerald-200 hover:bg-emerald-100/60'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  <span>Today (Live)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleFilter('tomorrow')}
                  className={`px-3.5 sm:px-5 py-2 rounded-full text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                    scheduleFilter === 'tomorrow'
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'bg-[#FEF8EC] text-amber-800 border border-amber-200 hover:bg-amber-100/60'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-amber-500" />
                  <span>Tomorrow</span>
                </button>
              </div>

              {/* Lecture Cards List */}
              <div className="space-y-4">
                {filteredSchedule.map((session) => (
                  <div
                    key={session.sessionId}
                    className="bg-white border border-slate-100 rounded-3xl p-4 sm:p-6 shadow-sm space-y-4 hover:border-slate-200 transition-all"
                  >
                    {/* Top Row Badges */}
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-3 py-1 text-[11px] font-black rounded-full uppercase tracking-wider ${
                          session.status === 'live'
                            ? 'bg-[#D2F4E2] text-emerald-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {session.badge}
                      </span>
                      <span className="px-3 py-1 bg-slate-50 text-slate-600 text-[11px] font-bold rounded-full flex items-center gap-1">
                        <FiCalendar className="w-3.5 h-3.5 text-slate-400" />
                        <span>{session.dateBadge}</span>
                      </span>
                    </div>

                    {/* Time Slot Pill */}
                    <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-slate-50 border border-slate-200/60 rounded-xl text-xs font-semibold text-slate-700">
                      <FiClock className="w-3.5 h-3.5 text-slate-500" />
                      <span>{session.timeSlot}</span>
                    </div>

                    {/* Class Details */}
                    <div className="flex items-start gap-3.5">
                      <div className="w-10 h-10 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center flex-shrink-0">
                        <FiCode className="w-5 h-5" />
                      </div>
                      <div className="space-y-1">
                        <h3 className="text-base font-black text-slate-900 leading-snug">
                          {session.title}
                        </h3>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="px-2.5 py-0.5 bg-emerald-50 text-emerald-700 font-bold rounded-full">
                            {session.domain}
                          </span>
                          <span className="text-slate-400">•</span>
                          <span className="text-slate-600 font-medium">
                            {session.trainerName}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Action Row */}
                    <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                      {session.status === 'live' ? (
                        <>
                          <div className="flex items-center gap-2 text-xs font-bold text-slate-600">
                            <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
                            <span>Live Session In Progress</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRequestJoinLive(session)}
                            className="px-6 py-2.5 bg-[#0B7A4B] hover:bg-[#08613B] text-white rounded-full font-bold text-xs flex items-center gap-2 shadow-sm transition-all"
                          >
                            <span className="w-2 h-2 rounded-full bg-white animate-ping" />
                            <span>Join Live Class</span>
                          </button>
                        </>
                      ) : (
                        <>
                          <div className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                            <FiClock className="w-3.5 h-3.5 text-slate-400" />
                            <span>Upcoming Session • Starts {session.shortTime}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRequestJoinLive(session)}
                            className="px-5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-full font-bold text-xs transition-all"
                          >
                            Classroom Link
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* VIEW 3: CLASS NOTES & STUDY MATERIALS (Reference Image 4) */}
        {/* ========================================================================= */}
        {activeTab === 'notes' && (
          <div className="space-y-6">
            {/* Header with Circular Back Arrow */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onTabChange && onTabChange('home')}
                className="w-10 h-10 rounded-full bg-white border border-slate-200 text-slate-700 flex items-center justify-center shadow-sm hover:bg-slate-50 transition-all"
                title="Back to Learning Hub"
              >
                <FiArrowLeft className="w-5 h-5" />
              </button>
              <h1 className="text-2xl font-black text-slate-900 tracking-tight">
                Study Materials
              </h1>
            </div>

            {/* Sub-header with badge count */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                Study Materials
              </h2>
              <span className="px-3.5 py-1 bg-slate-100 text-slate-600 text-xs font-bold rounded-full shrink-0">
                {REFERENCE_NOTES.length + serverNotes.length} Notes Available
              </span>
            </div>

            {/* Notes Cards List */}
            <div className="space-y-4">
              {/* Server Uploaded Notes (if any) */}
              {serverNotes.map((sn) => (
                <div
                  key={sn._id || sn.id}
                  className="bg-white border border-slate-100 rounded-3xl p-4 sm:p-6 shadow-sm space-y-3 hover:border-slate-200 transition-all"
                >
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-[#FFF8EC] border border-amber-200/60 flex items-center justify-center text-amber-600 flex-shrink-0">
                      <FiFileText className="w-6 h-6 stroke-[2]" />
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-base font-black text-slate-900 leading-snug">
                        {sn.title}
                      </h3>
                      <p className="text-xs text-slate-500 font-medium leading-relaxed">
                        Uploaded by {sn.author || 'Prof. Neha Sharma'} for live curriculum study.
                      </p>
                    </div>
                  </div>

                  <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs font-medium text-slate-500">
                      {sn.fileSize || '35 KB'} • Today • {new Date(sn.uploadedAt || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                    {sn.fileUrl ? (
                      <a
                        href={sn.fileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-full font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all"
                      >
                        <FiDownload className="w-3.5 h-3.5" />
                        <span>Download</span>
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleDownload(sn.title)}
                        className="px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-full font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all"
                      >
                        <FiDownload className="w-3.5 h-3.5" />
                        <span>Download</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}

              {/* Reference Notes from Image 4 */}
              {REFERENCE_NOTES.map((note) => (
                <div
                  key={note.id}
                  className="bg-white border border-slate-100 rounded-3xl p-4 sm:p-6 shadow-sm space-y-3 hover:border-slate-200 transition-all"
                >
                  <div className="flex items-start gap-3.5 sm:gap-4">
                    <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-[#FFF8EC] border border-amber-200/60 flex items-center justify-center text-amber-600 flex-shrink-0">
                      <FiFileText className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2]" />
                    </div>
                    <div className="space-y-1 min-w-0">
                      <h3 className="text-sm sm:text-base font-black text-slate-900 leading-snug">
                        {note.title}
                      </h3>
                      <p className="text-xs text-slate-500 font-medium leading-relaxed">
                        {note.description}
                      </p>
                    </div>
                  </div>

                  <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs font-medium text-slate-500">
                      {note.fileSize} • {note.timeAgo}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDownload(note.title)}
                      className="px-5 sm:px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-full font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all active:scale-95 cursor-pointer"
                    >
                      <FiDownload className="w-3.5 h-3.5" />
                      <span>Download</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* VIEW 4: STUDENT PROFILE (Reference Image 6) */}
        {/* ========================================================================= */}
        {activeTab === 'profile' && (
          <div className="space-y-6">
            {/* Header with Circular Back Arrow */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onTabChange && onTabChange('home')}
                className="w-10 h-10 rounded-full bg-white border border-slate-200 text-slate-700 flex items-center justify-center shadow-sm hover:bg-slate-50 transition-all"
                title="Back to Learning Hub"
              >
                <FiArrowLeft className="w-5 h-5" />
              </button>
              <h1 className="text-2xl font-black text-slate-900 tracking-tight">
                Student Profile
              </h1>
            </div>

            {/* Profile Header Card */}
            <div className="bg-gradient-to-b from-[#E2F0FD] via-[#F2F7FE] to-white rounded-[32px] p-5 sm:p-8 shadow-sm border border-slate-100 relative space-y-6">
              {/* Top Row: Change Photo Pill Button */}
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => alert('Profile photo change modal opened')}
                  className="px-4 py-1.5 bg-white/90 border border-slate-200 text-slate-700 text-xs font-bold rounded-full shadow-sm hover:bg-white flex items-center gap-1.5 transition-all"
                >
                  <FiCamera className="w-3.5 h-3.5" />
                  <span>Change Photo</span>
                </button>
              </div>

              {/* Avatar & Experience Level Ticks */}
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-4 sm:gap-5">
                <div className="relative shrink-0">
                  <img
                    src="./assets/avatar_boy.png"
                    alt="Aarav Kumar"
                    className="w-20 h-20 sm:w-24 sm:h-24 rounded-full object-cover ring-4 ring-white shadow-md"
                  />
                  <div className="absolute bottom-0 right-0 w-6 h-6 rounded-full bg-slate-900 text-white flex items-center justify-center border-2 border-white shadow">
                    <FiCamera className="w-3 h-3" />
                  </div>
                </div>

                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-slate-500 font-mono">exp.</span>
                    {/* 24 Tick Marks (Purple, Pink, Orange, Yellow, Green, Gray) */}
                    <div className="flex flex-wrap items-center gap-0.5">
                      {/* 3 Purple */}
                      <span className="w-1 h-3.5 bg-purple-500 rounded-sm" />
                      <span className="w-1 h-3.5 bg-purple-500 rounded-sm" />
                      <span className="w-1 h-3.5 bg-purple-500 rounded-sm" />
                      {/* 4 Pink */}
                      <span className="w-1 h-3.5 bg-pink-500 rounded-sm" />
                      <span className="w-1 h-3.5 bg-pink-500 rounded-sm" />
                      <span className="w-1 h-3.5 bg-pink-500 rounded-sm" />
                      <span className="w-1 h-3.5 bg-pink-500 rounded-sm" />
                      {/* 4 Orange */}
                      <span className="w-1 h-3.5 bg-orange-500 rounded-sm" />
                      <span className="w-1 h-3.5 bg-orange-500 rounded-sm" />
                      <span className="w-1 h-3.5 bg-orange-500 rounded-sm" />
                      <span className="w-1 h-3.5 bg-orange-500 rounded-sm" />
                      {/* 3 Yellow */}
                      <span className="w-1 h-3.5 bg-amber-400 rounded-sm" />
                      <span className="w-1 h-3.5 bg-amber-400 rounded-sm" />
                      <span className="w-1 h-3.5 bg-amber-400 rounded-sm" />
                      {/* 4 Green */}
                      <span className="w-1 h-3.5 bg-emerald-500 rounded-sm" />
                      <span className="w-1 h-3.5 bg-emerald-500 rounded-sm" />
                      <span className="w-1 h-3.5 bg-emerald-500 rounded-sm" />
                      <span className="w-1 h-3.5 bg-emerald-500 rounded-sm" />
                      {/* 6 Gray / Unearned */}
                      <span className="w-1 h-3.5 bg-slate-200 rounded-sm" />
                      <span className="w-1 h-3.5 bg-slate-200 rounded-sm" />
                      <span className="w-1 h-3.5 bg-slate-200 rounded-sm" />
                      <span className="w-1 h-3.5 bg-slate-200 rounded-sm" />
                      <span className="w-1 h-3.5 bg-slate-200 rounded-sm" />
                      <span className="w-1 h-3.5 bg-slate-200 rounded-sm" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Name & Bio */}
              <div className="space-y-1">
                <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                  Aarav Kumar
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 font-medium">
                  AI & Digital Marketing Scholar • Live Project Learning
                </p>
              </div>

              {/* Badges Row */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3.5 py-1.5 bg-slate-100 text-slate-700 font-mono font-bold text-xs rounded-full">
                  ID: RW-STU-2026
                </span>
                <span className="px-3.5 py-1.5 bg-[#E8FAF0] text-emerald-800 font-bold text-xs rounded-full flex items-center gap-1.5">
                  <FiCheck className="w-3.5 h-3.5 stroke-[3]" />
                  <span>Verified Student</span>
                </span>
              </div>

              {/* Stats Row */}
              <div className="grid grid-cols-3 divide-x divide-slate-100 pt-4 border-t border-slate-100 text-center">
                <div className="space-y-0.5">
                  <div className="text-2xl sm:text-3xl font-black text-slate-900">
                    94%
                  </div>
                  <div className="text-xs font-semibold text-slate-500">
                    Attendance
                  </div>
                </div>

                <div className="space-y-0.5">
                  <div className="text-2xl sm:text-3xl font-black text-slate-900">
                    28
                  </div>
                  <div className="text-xs font-semibold text-slate-500">
                    Classes
                  </div>
                </div>

                <div className="space-y-0.5">
                  <div className="text-2xl sm:text-3xl font-black text-slate-900">
                    10/10
                  </div>
                  <div className="text-xs font-semibold text-slate-500">
                    Modules
                  </div>
                </div>
              </div>
            </div>

            {/* Academic Enrollment Card */}
            <div className="bg-white border border-slate-100 rounded-[32px] p-6 sm:p-8 shadow-sm space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <h3 className="text-lg font-black text-slate-900 tracking-tight">
                  Academic Enrollment
                </h3>
                <span className="px-3 py-1 bg-[#E8FAF0] text-emerald-800 text-xs font-bold rounded-full">
                  Active Student
                </span>
              </div>

              <div className="space-y-3.5 text-xs sm:text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 font-semibold">Course</span>
                  <span className="font-bold text-slate-900 text-right">
                    4 Month Master Course
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-400 font-semibold">Batch</span>
                  <span className="font-bold text-slate-900 text-right">
                    AI & Digital Marketing
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-400 font-semibold">Phone / WhatsApp</span>
                  <span className="font-bold text-slate-900 font-mono text-right">
                    +91 98765 43210
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-400 font-semibold">Email</span>
                  <span className="font-bold text-slate-900 font-mono text-right truncate max-w-[220px] sm:max-w-none">
                    aarav.kumar@student.rizeworld.in
                  </span>
                </div>
              </div>
            </div>

            {/* Bottom Action Buttons */}
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => alert('Profile photo change modal opened')}
                className="w-full py-3.5 bg-white border border-slate-200 text-slate-800 rounded-full font-bold text-xs hover:bg-slate-50 flex items-center justify-center gap-2 shadow-sm transition-all"
              >
                <FiCamera className="w-4 h-4" />
                <span>Change Profile Photo</span>
              </button>

              <button
                type="button"
                onClick={onLogout}
                className="w-full py-3.5 bg-slate-900 hover:bg-slate-800 text-white rounded-full font-bold text-xs flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer"
              >
                <FiLogOut className="w-4 h-4" />
                <span>Sign Out of Student Account</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* FLOATING BOTTOM NAVIGATION PILL BAR (Reference Images 2, 3, 4, 5, 6) */}
      {/* ========================================================================= */}
      <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100%-24px)] bg-white/95 backdrop-blur-md border border-slate-200 shadow-2xl rounded-full p-1.5 flex items-center gap-1.5">
        {/* Tab 1: Home */}
        <button
          type="button"
          onClick={() => onTabChange && onTabChange('home')}
          className={`flex items-center gap-1.5 transition-all ${
            activeTab === 'home'
              ? 'bg-slate-900 text-white font-bold text-xs px-4 py-2 rounded-full shadow-sm'
              : 'p-2.5 text-slate-500 hover:text-slate-900 rounded-full'
          }`}
          title="Learning Hub"
        >
          <FiHome className="w-4 h-4" />
          {activeTab === 'home' && <span>Home</span>}
        </button>

        {/* Tab 2: Lessons / Schedule */}
        <button
          type="button"
          onClick={() => onTabChange && onTabChange('schedule')}
          className={`flex items-center gap-1.5 transition-all ${
            activeTab === 'schedule'
              ? 'bg-slate-900 text-white font-bold text-xs px-4 py-2 rounded-full shadow-sm'
              : 'p-2.5 text-slate-500 hover:text-slate-900 rounded-full'
          }`}
          title="Class Schedule"
        >
          <FiTrendingUp className="w-4 h-4" />
          {activeTab === 'schedule' && <span>Lessons</span>}
        </button>

        {/* Tab 3: Notes */}
        <button
          type="button"
          onClick={() => onTabChange && onTabChange('notes')}
          className={`flex items-center gap-1.5 transition-all ${
            activeTab === 'notes'
              ? 'bg-slate-900 text-white font-bold text-xs px-4 py-2 rounded-full shadow-sm'
              : 'p-2.5 text-slate-500 hover:text-slate-900 rounded-full'
          }`}
          title="Study Materials"
        >
          <FiMessageSquare className="w-4 h-4" />
          {activeTab === 'notes' && <span>Notes</span>}
        </button>

        {/* Tab 4: Profile */}
        <button
          type="button"
          onClick={() => onTabChange && onTabChange('profile')}
          className={`flex items-center gap-1.5 transition-all ${
            activeTab === 'profile'
              ? 'bg-slate-900 text-white font-bold text-xs px-4 py-2 rounded-full shadow-sm'
              : 'p-2.5 text-slate-500 hover:text-slate-900 rounded-full'
          }`}
          title="Student Profile"
        >
          <FiUser className="w-4 h-4" />
          {activeTab === 'profile' && <span>Profile</span>}
        </button>
      </div>

      {/* ========================================================================= */}
      {/* ADMISSION REQUEST WAITING MODAL (Only joins when Trainer accepts)         */}
      {/* ========================================================================= */}
      {joinRequestState === 'waiting' && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-[32px] max-w-md w-full p-6 sm:p-8 shadow-2xl border border-slate-100 space-y-5 text-center animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping" />
                <h3 className="text-base font-black text-slate-900">Admission Request Sent</h3>
              </div>
              <button
                type="button"
                onClick={handleCancelJoinRequest}
                className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 hover:text-slate-900 flex items-center justify-center"
                title="Cancel request"
              >
                <FiX className="w-4 h-4" />
              </button>
            </div>

            <div className="w-16 h-16 rounded-full bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center mx-auto animate-pulse">
              <FiRadio className="w-7 h-7" />
            </div>

            <div className="space-y-1">
              <h4 className="text-base font-black text-slate-900">
                {pendingSession?.title || 'AI Prompt Engineering & Meta Ads Scaling'}
              </h4>
              <p className="text-xs font-semibold text-slate-500">
                Trainer: {pendingSession?.trainerName || 'Prof. Neha Sharma'}
              </p>
            </div>

            <div className="bg-blue-50/70 border border-blue-200/80 rounded-2xl p-4 text-xs font-semibold text-slate-700 leading-relaxed">
              Your admission request has been delivered to the trainer in real time. Please wait, you will enter the live class automatically once approved.
            </div>

            <div className="inline-block px-4 py-1.5 bg-slate-100 rounded-full text-[11px] font-bold text-slate-600 font-mono">
              Student ID: {user?.instituteId || 'RW-STU-2026'} • {user?.name || 'Aarav Kumar'}
            </div>

            <button
              type="button"
              onClick={handleCancelJoinRequest}
              className="w-full py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl text-xs font-bold transition-all cursor-pointer"
            >
              Cancel Join Request
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
