import React, { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import { getInitialApiBase, resolveWorkingApiBase } from '../apiConfig.js';
import { authFetch, fetchStreamToken, attachStreamTokenReconnect, getStoredToken } from '../utils/authFetch.js';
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

// Real notes only — fetched from Trainer uploads in backend
const REFERENCE_NOTES = [];

const CARD_THEMES = [
  { bgColor: 'bg-[#EBF9F1]', borderColor: 'border-emerald-200/80', tagBg: 'bg-[#D2F4E2] text-emerald-800' },
  { bgColor: 'bg-[#FDF2F2]', borderColor: 'border-rose-200/80', tagBg: 'bg-rose-100 text-rose-700' },
  { bgColor: 'bg-[#F0F5FF]', borderColor: 'border-blue-200/80', tagBg: 'bg-blue-100 text-blue-700' },
  { bgColor: 'bg-[#FAF5FF]', borderColor: 'border-purple-200/80', tagBg: 'bg-purple-100 text-purple-700' },
];

const formatBackendSession = (session, idx = 0) => {
  const theme = CARD_THEMES[idx % CARD_THEMES.length];
  const isLive = session.status === 'live';
  const rawTime = (session.timeSlot || '').replace(/^(Today|Tomorrow)\s*•\s*/i, '');
  const shortTime = rawTime.replace(/\s*(AM|PM)/gi, '').replace(/\s+/g, '') || 'Live';
  const isTomorrow = session.dayCategory === 'tomorrow' || session.timeSlot?.toLowerCase().includes('tomorrow');
  const dLabel = isLive ? 'TODAY (LIVE)' : isTomorrow ? 'TOMORROW' : 'TODAY';
  const dBadge = session.countdownBadge || (isTomorrow ? 'Tomorrow' : 'Today');
  return {
    ...session,
    tag: session.domain || 'Marketing',
    shortTime,
    badge: dLabel,
    dateBadge: dBadge,
    bgColor: theme.bgColor,
    borderColor: theme.borderColor,
    tagBg: theme.tagBg,
  };
};

const normalizeCardAssetUrl = (url, fallback) => {
  if (!url || typeof url !== 'string') return fallback;
  const trimmed = url.trim();
  if (!trimmed || trimmed === 'null' || trimmed === 'undefined') return fallback;
  if (trimmed.startsWith('/assets/')) return `.${trimmed}`;
  return trimmed;
};

function StudentTrainerClassCard({ session, onJoinLive, onSetReminder }) {
  const isLive = session.status === 'live';
  const rawCardSrc =
    session.bannerImage ||
    (session.trainerAvatar && !/featured_course_girl\.jpg$/i.test(session.trainerAvatar)
      ? session.trainerAvatar
      : '') ||
    (session.avatar && !/featured_course_girl\.jpg$/i.test(session.avatar)
      ? session.avatar
      : '');
  const cardImg = normalizeCardAssetUrl(rawCardSrc, './assets/mentor_custom.png');
  const isCutoutPng =
    Boolean(session.bannerImage) ||
    cardImg.toLowerCase().endsWith('.png') ||
    cardImg.toLowerCase().startsWith('data:image/png');
  const topRightBadge = isLive
    ? '● LIVE NOW'
    : session.countdownBadge || (session.dayCategory === 'tomorrow' ? 'Tomorrow' : 'Today');

  return (
    <div className="w-full max-w-[440px] bg-white rounded-[26px] p-3.5 border border-slate-100 shadow-sm flex items-stretch gap-3.5 relative overflow-hidden group hover:shadow-md transition-all min-h-[195px] sm:min-h-[210px]">
      {/* Left Side: Trainer / Custom Cutout Image + Room Code */}
      <div
        className={`w-28 sm:w-32 rounded-2xl overflow-hidden flex items-center justify-center relative shrink-0 ${
          isCutoutPng ? 'bg-gradient-to-br from-[#003882] to-[#0A5CD6]' : 'bg-slate-100'
        }`}
      >
        <img
          src={cardImg}
          alt={session.title}
          className={`w-full h-full ${
            isCutoutPng ? 'object-contain object-bottom pt-2' : 'object-cover object-[center_18%]'
          } group-hover:scale-105 transition-transform duration-300`}
          onError={(e) => {
            e.currentTarget.src = './assets/mentor_custom.png';
          }}
        />
      </div>

      {/* Right Side: Trainer Name, Countdown Badge, Class Title, Time Slot & Action CTA */}
      <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-1.5 flex-wrap">
            <span className="text-[11px] font-black text-slate-800 truncate min-w-0">
              {session.trainerName || 'Faculty Mentor'}
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[9px] font-black text-white shadow-2xs shrink-0 ${
                isLive ? 'bg-rose-600 animate-pulse' : 'bg-blue-600/90'
              }`}
            >
              {topRightBadge}
            </span>
          </div>

          <div className="space-y-1">
            <h4 className="text-sm sm:text-base font-black text-slate-900 leading-snug line-clamp-2">
              {session.title}
            </h4>
            <div className="flex items-center gap-1 text-[11px] font-bold text-blue-700 min-w-0">
              <FiClock className="w-3 h-3 shrink-0 text-blue-500" />
              <span className="truncate">{session.timeSlot}</span>
            </div>
          </div>
        </div>

        {isLive ? (
          <button
            type="button"
            onClick={() => onJoinLive && onJoinLive(session)}
            className="mt-3 w-full py-2.5 rounded-full bg-[#2F80ED] hover:bg-[#005FE6] text-white font-black text-xs shadow-md shadow-blue-500/20 active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <span className="w-2 h-2 rounded-full bg-white animate-ping" />
            <span>Join Live Class</span>
            <span>→</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onSetReminder && onSetReminder(session)}
            className="mt-3 w-full py-2.5 rounded-full bg-[#2F80ED] hover:bg-[#005FE6] text-white font-black text-xs shadow-md shadow-blue-500/20 active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <span>Set Reminder</span>
            <span>→</span>
          </button>
        )}
      </div>
    </div>
  );
}

// No dummy sessions — populated solely from Trainer-scheduled backend sessions
const SCHEDULE_SESSIONS = [];

export default function StudentDashboard({
  user,
  onJoinLive,
  onLogout,
  activeTab = 'home',
  onTabChange,
  onSwitchRole,
  onUpdateUser,
}) {
  const [scheduleFilter, setScheduleFilter] = useState('all'); // 'all', 'today', 'tomorrow'
  const [menuOpen, setMenuOpen] = useState(false);
  const [downloadToast, setDownloadToast] = useState(null);
  const [apiBase, setApiBase] = useState(getInitialApiBase());
  const [liveSessionData, setLiveSessionData] = useState(null);
  const [upcomingSessionsData, setUpcomingSessionsData] = useState([]);
  const [serverNotes, setServerNotes] = useState([]);
  const [joinRequestState, setJoinRequestState] = useState('idle'); // 'idle' | 'waiting' | 'approved' | 'rejected'
  const [pendingSession, setPendingSession] = useState(null);
  const [avatarLoadError, setAvatarLoadError] = useState(false);
  const [avatarSaving, setAvatarSaving] = useState(false);
  const socketRef = useRef(null);
  const pollTimerRef = useRef(null);
  const pendingSessionRef = useRef(null);
  const liveSessionDataRef = useRef(null);
  const photoInputRef = useRef(null);

  const rawStudentAvatar =
    typeof user?.avatarUrl === 'string'
      ? user.avatarUrl.trim()
      : typeof user?.avatar === 'string'
        ? user.avatar.trim()
        : '';
  const studentAvatarUrl =
    rawStudentAvatar && !/avatar_boy\.png$/i.test(rawStudentAvatar)
      ? rawStudentAvatar
      : '';

  useEffect(() => {
    setAvatarLoadError(false);
  }, [studentAvatarUrl]);

  const showToastMessage = (title, msg = '') => {
    setDownloadToast({ title, msg });
    setTimeout(() => setDownloadToast(null), 3000);
  };

  const compressImageToDataUrl = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const maxDim = 320;
          const scale = Math.min(1, maxDim / Math.max(img.width || maxDim, img.height || maxDim));
          const w = Math.max(64, Math.round((img.width || maxDim) * scale));
          const h = Math.max(64, Math.round((img.height || maxDim) * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        img.onerror = reject;
        img.src = reader.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  const saveStudentAvatarToDb = async (nextAvatarUrl) => {
    const token = localStorage.getItem('rizeworld_token');
    if (!token || token.startsWith('demo-') || token.startsWith('offline-')) {
      showToastMessage('Login required', 'Please login with a real student account to save photo.');
      return;
    }
    setAvatarSaving(true);
    try {
      const host = apiBase || (await resolveWorkingApiBase());
      const res = await authFetch(`${host}/api/auth/avatar`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ avatarUrl: nextAvatarUrl }),
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.user) {
        showToastMessage('Photo update failed', data.message || 'Could not save photo to database.');
        return;
      }
      if (onUpdateUser) onUpdateUser(data.user);
      setAvatarLoadError(false);
      showToastMessage(
        nextAvatarUrl ? 'Profile photo updated!' : 'Profile photo removed',
        nextAvatarUrl ? 'Saved in your student database profile.' : 'Placeholder restored.'
      );
    } catch (e) {
      showToastMessage('Network error', 'Could not connect to server to update photo.');
    } finally {
      setAvatarSaving(false);
    }
  };

  const handleAvatarFileSelected = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToastMessage('Invalid file', 'Please choose an image file.');
      return;
    }
    try {
      const compressed = await compressImageToDataUrl(file);
      await saveStudentAvatarToDb(compressed);
    } catch (err) {
      showToastMessage('Image error', 'Could not process the selected image.');
    }
  };

  useEffect(() => {
    liveSessionDataRef.current = liveSessionData;
    if (liveSessionData?.sessionId && socketRef.current?.connected) {
      socketRef.current.emit('student_login', {
        studentId: user?.instituteId || 'RW-STU-2026',
        studentName: user?.name || 'Student',
        sessionId: liveSessionData.sessionId,
      });
    }
  }, [liveSessionData, user?.instituteId, user?.name]);

  const fetchServerSessions = async (host = apiBase) => {
    if (!host) return;
    try {
      const sid = encodeURIComponent(String(user?.instituteId || '').trim());
      const sessionsUrl = sid ? `${host}/api/sessions?studentId=${sid}` : `${host}/api/sessions`;
      const res = await authFetch(sessionsUrl);
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setLiveSessionData(data.liveSession || null);
          setUpcomingSessionsData(
            Array.isArray(data.upcomingSessions) ? data.upcomingSessions : []
          );
          if (!data.liveSession) {
            if (pollTimerRef.current) clearInterval(pollTimerRef.current);
            setJoinRequestState('idle');
          }
        }
      }
    } catch (e) {}
  };

  useEffect(() => {
    resolveWorkingApiBase().then((host) => {
      setApiBase(host);
      if (host) {
        fetchServerSessions(host);
        fetchServerNotes(host);
      }
    });
  }, []);

  useEffect(() => {
    if (!apiBase) return;
    fetchServerSessions(apiBase);
    fetchServerNotes(apiBase);
    const interval = setInterval(() => fetchServerSessions(apiBase), 8000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') fetchServerSessions(apiBase);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [apiBase, activeTab, user?.instituteId]);

  // Real-time Socket.IO connection for Student Join Request approval & live class sync
  useEffect(() => {
    if (!apiBase) return;
    let cancelled = false;
    let activeSocket = null;
    const myId = user?.instituteId || 'RW-STU-2026';
    const myName = user?.name || 'Aarav Kumar';

    (async () => {
      try {
        const streamToken = await fetchStreamToken(apiBase, 'DASHBOARD', 'socket_stream');
        if (cancelled) return;
        const socket = io(apiBase, {
          transports: ['polling', 'websocket'],
          reconnectionAttempts: 5,
          auth: { token: streamToken },
        });
        attachStreamTokenReconnect(socket, apiBase, 'DASHBOARD');
        activeSocket = socket;
        socketRef.current = socket;

        socket.on('connect', () => {
          socket.emit('student_login', {
            studentId: myId,
            studentName: myName,
            sessionId: pendingSessionRef.current?.sessionId || liveSessionDataRef.current?.sessionId || 'SES-LIVE-101',
          });
        });

    socket.on('sessions_updated', () => {
      fetchServerSessions(apiBase);
    });

    socket.on('notes_updated', () => {
      fetchServerNotes(apiBase);
    });

    const enterApprovedClass = (data) => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
      setJoinRequestState('approved');
      const target =
        pendingSessionRef.current ||
        liveSessionDataRef.current ||
        (data?.sessionId ? { sessionId: data.sessionId, roomId: data.sessionId, title: 'Live Class' } : null);
      if (!target) return;
      const resolvedSid = data?.sessionId || data?.roomId || target.sessionId || 'SES-LIVE-101';
      onJoinLive({
        ...target,
        sessionId: resolvedSid,
        roomId: resolvedSid,
        userRole: 'student',
        studentId: myId,
        studentName: myName,
      });
    };

    socket.on('join_approved', (data) => {
      if (!data || data.studentId === myId) {
        enterApprovedClass(data);
      }
    });

    socket.on('join_request_decision', (data) => {
      if (data && data.studentId === myId) {
        if (data.approved) {
          enterApprovedClass(data);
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
      } catch (_) {}
    })();

    return () => {
      cancelled = true;
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
      if (activeSocket) activeSocket.disconnect();
    };
  }, [apiBase, user?.instituteId]);

  const handleRequestJoinLive = (targetSession = null) => {
    const sessionToJoin =
      targetSession && targetSession.sessionId ? targetSession : liveSessionData;
    if (!sessionToJoin) {
      setDownloadToast('No live class is running right now.');
      setTimeout(() => setDownloadToast(null), 3000);
      return;
    }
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

    authFetch(`${apiBase}/api/sessions/${sId}/request-join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentId, studentName, batch, sessionId: sId, roomId: sId }),
    })
      .then(async (r) => {
        if (r.status === 403) {
          const d = await r.json().catch(() => ({}));
          if (pollTimerRef.current) clearInterval(pollTimerRef.current);
          setJoinRequestState('idle');
          if (d?.message) {
            try { sessionStorage.setItem('rizeworld_auth_notice', d.message); } catch (err) {}
          }
          if (d?.code === 'ONLINE_BATCH_REQUIRED' && onLogout) {
            onLogout();
          } else {
            setDownloadToast(d?.message || 'Only Online Batch students can join online live classes.');
            setTimeout(() => setDownloadToast(null), 4000);
          }
        }
      })
      .catch(() => {});

    if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    pollTimerRef.current = setInterval(async () => {
      try {
        const res = await authFetch(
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
      const res = await authFetch(`${host}/api/notes`);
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

  const allBackendSessions = [
    ...(liveSessionData ? [formatBackendSession(liveSessionData, 0)] : []),
    ...upcomingSessionsData.map((s, idx) => formatBackendSession(s, idx + (liveSessionData ? 1 : 0))),
  ];

  const filteredSchedule = allBackendSessions.filter((s) => {
    if (scheduleFilter === 'today') return s.dayCategory === 'today';
    if (scheduleFilter === 'tomorrow') return s.dayCategory === 'tomorrow' || Boolean(s.repeatsTomorrow);
    return true;
  });

  const liveSession = liveSessionData ? formatBackendSession(liveSessionData, 0) : null;

  return (
    <div className="flex-1 w-full overflow-x-hidden bg-gradient-to-b from-[#FDF5EE] via-[#FBF9FC] to-[#F6F8FB] min-h-screen pb-28 overflow-y-auto selection:bg-blue-100">
      {/* Toast Notification for Downloads */}
      {downloadToast && (
        <div className="fixed top-20 right-6 z-50 bg-slate-900 text-white px-5 py-3 rounded-2xl shadow-2xl flex items-center gap-3 text-xs font-bold animate-bounce border border-slate-700">
          <FiCheck className="w-4 h-4 text-emerald-400" />
          <span>
            {typeof downloadToast === 'string'
              ? downloadToast
              : `${downloadToast.title || ''}${downloadToast.msg ? ` — ${downloadToast.msg}` : ''}`}
          </span>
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
                disabled={!liveSession}
                onClick={() => {
                  setMenuOpen(false);
                  handleRequestJoinLive(liveSession);
                }}
                className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-emerald-700 bg-emerald-50/70 hover:bg-emerald-50 disabled:opacity-50 flex items-center gap-2 cursor-pointer"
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
          className="w-10 h-10 rounded-full overflow-hidden border-2 border-white shadow-sm ring-1 ring-slate-200/70 bg-slate-100 text-slate-500 flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
          title="Student Profile"
        >
          {studentAvatarUrl && !avatarLoadError ? (
            <img
              src={studentAvatarUrl}
              alt={user?.name || 'Student'}
              className="w-full h-full object-cover object-top"
              onError={() => setAvatarLoadError(true)}
            />
          ) : (
            <FiUser className="w-5 h-5" />
          )}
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

              {/* Dark Institute Banner (Seamless right-side photo blend on both mobile & desktop) */}
              <div className="bg-[#160518] rounded-[24px] text-white shadow-xl relative overflow-hidden min-h-[168px] sm:min-h-[225px] flex flex-row items-stretch justify-between border border-purple-950/50">
                <div className="relative z-10 flex-1 min-w-0 p-4 sm:p-8 flex flex-col justify-center max-w-xl">
                  <div className="text-[9px] sm:text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                    RIZEWORLD INSTITUTE
                  </div>
                  <h3 className="text-[16px] sm:text-[28px] font-black text-white leading-tight mt-1">
                    AI &amp; Digital Marketing
                  </h3>
                  <p className="text-[11px] sm:text-xs text-slate-300/80 font-medium mt-1">
                    Live Project Learning
                  </p>

                  {/* 3 Rounded Square Tool Badges (Meta, Photoshop, React) */}
                  <div className="pt-3.5 sm:pt-5 flex items-center gap-2 sm:gap-2.5">
                    <div
                      className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-[#0F1830] border border-[#2563EB]/55 flex items-center justify-center shadow-inner p-1 sm:p-1.5"
                      title="Meta Certified"
                    >
                      <img
                        src="./assets/icon_meta_3d.png"
                        alt="Meta"
                        className="w-5 h-5 sm:w-6 sm:h-6 object-contain select-none"
                      />
                    </div>

                    <div
                      className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-[#071D32] border border-[#00C8FF]/45 flex items-center justify-center text-[#38BDF8] font-black text-[11px] sm:text-xs shadow-inner"
                      title="Photoshop Design"
                    >
                      <span>Ps</span>
                    </div>

                    <div
                      className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-[#0A1F2C] border border-[#38BDF8]/40 flex items-center justify-center text-[#38BDF8] shadow-inner"
                      title="React & AI Development"
                    >
                      <svg
                        className="w-4 h-4 sm:w-5 sm:h-5"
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
                <div className="relative w-[42%] sm:w-[44%] md:w-[38%] flex-shrink-0 overflow-hidden">
                  <img
                    src="./assets/featured_course_girl.jpg"
                    alt="Student with laptop"
                    className="w-full h-full object-cover object-center"
                  />
                  <div className="absolute inset-0 bg-gradient-to-r from-[#160518] via-[#160518]/35 to-transparent" />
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
                    {allBackendSessions.length} {allBackendSessions.length === 1 ? 'Class' : 'Classes'}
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
                  All ({allBackendSessions.length})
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

              {/* Class Schedule Cards (Matches Trainer Card Design) */}
              <div className="pt-1">
                {filteredSchedule.length === 0 ? (
                  <div className="bg-white rounded-2xl p-6 text-center border border-slate-100 shadow-xs">
                    <p className="text-sm font-bold text-slate-700">No classes scheduled</p>
                    <p className="text-xs text-slate-400 mt-1">
                      Classes scheduled by your trainer will appear here automatically.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {filteredSchedule.map((session) => (
                      <StudentTrainerClassCard
                        key={session.sessionId}
                        session={session}
                        onJoinLive={handleRequestJoinLive}
                        onSetReminder={(ses) =>
                          showToastMessage(
                            'Reminder set!',
                            `You will be notified for "${ses.title}" (${ses.timeSlot}).`
                          )
                        }
                      />
                    ))}
                  </div>
                )}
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

            {/* Hero Blue Banner Card (Matches Trainer Studio Hero Design) */}
            {(() => {
              const nextScheduled = !liveSession && upcomingSessionsData.length > 0 ? upcomingSessionsData[0] : null;
              const heroSession = liveSession || nextScheduled;
              const rawHeroImg =
                heroSession?.bannerImage ||
                (heroSession?.trainerAvatar && !/featured_course_girl\.jpg$/i.test(heroSession.trainerAvatar)
                  ? heroSession.trainerAvatar
                  : '') ||
                (heroSession?.avatar && !/featured_course_girl\.jpg$/i.test(heroSession.avatar)
                  ? heroSession.avatar
                  : '');
              const heroImg = normalizeCardAssetUrl(rawHeroImg, './assets/mentor_custom.png');
              const heroTrainerName = heroSession?.trainerName || 'Faculty Mentor';
              const isHeroCutout =
                Boolean(heroSession?.bannerImage) ||
                heroImg.toLowerCase().endsWith('.png') ||
                heroImg.toLowerCase().startsWith('data:image/png');

              return (
                <div className="relative rounded-[28px] bg-gradient-to-r from-[#003882] via-[#004DAF] to-[#0A5CD6] text-white shadow-xl shadow-blue-900/30 overflow-hidden min-h-[195px] sm:min-h-[245px] md:min-h-[270px] flex items-stretch justify-between gap-2 sm:gap-4">
                  <div className="relative z-10 flex-1 min-w-0 p-4 sm:p-7 md:p-8 flex flex-col justify-center space-y-2.5 sm:space-y-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-[10px] font-black uppercase tracking-wider text-white backdrop-blur-xs">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            liveSession
                              ? 'bg-rose-400 animate-pulse'
                              : nextScheduled
                              ? 'bg-emerald-400'
                              : 'bg-slate-300'
                          }`}
                        />
                        <span>
                          {liveSession
                            ? 'Live Now'
                            : nextScheduled
                            ? nextScheduled.countdownBadge || (nextScheduled.dayCategory === 'tomorrow' ? 'Tomorrow' : 'Today')
                            : 'No Live Class'}
                        </span>
                      </div>
                    </div>

                    <div>
                      <h2 className="text-sm sm:text-xl md:text-2xl font-black text-white leading-tight tracking-tight">
                        {liveSession?.title || nextScheduled?.title || 'No Active Live Class'}
                      </h2>
                      <p className="text-[11px] sm:text-sm font-semibold text-blue-100/90 mt-1 leading-snug">
                        {liveSession
                          ? `${liveSession.batch || 'AI & Digital Marketing'} • ${liveSession.trainerName || 'Faculty Mentor'}`
                          : nextScheduled
                          ? `${nextScheduled.timeSlot || 'Scheduled'} • ${nextScheduled.trainerName || 'Faculty Mentor'}`
                          : 'Scheduled classes will appear here once started by your trainer.'}
                      </p>
                    </div>

                    <div className="pt-1 sm:pt-2 flex items-center gap-2 flex-wrap">
                      {liveSession ? (
                        <button
                          type="button"
                          onClick={() => handleRequestJoinLive(liveSession)}
                          className="px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-full bg-white text-slate-900 font-black text-[11px] sm:text-sm shadow-md hover:bg-slate-50 active:scale-95 transition-all cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
                          <span>Join Live Class</span>
                          <span>→</span>
                        </button>
                      ) : nextScheduled ? (
                        <button
                          type="button"
                          onClick={() =>
                            showToastMessage(
                              'Reminder set!',
                              `You will be notified for "${nextScheduled.title}" (${nextScheduled.timeSlot || ''}).`
                            )
                          }
                          className="px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-full bg-white text-slate-900 font-black text-[11px] sm:text-sm shadow-md hover:bg-slate-50 active:scale-95 transition-all cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <span>Set Reminder</span>
                          <span>→</span>
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {isHeroCutout ? (
                    <div className="w-[38%] sm:w-[40%] md:w-[34%] max-w-[260px] flex items-end justify-end pr-1 sm:pr-4 pt-3 shrink-0 pointer-events-none select-none overflow-hidden">
                      <img
                        src={heroImg}
                        alt={heroTrainerName}
                        className="w-full max-h-[185px] sm:max-h-[235px] md:max-h-[260px] object-contain object-bottom pointer-events-none select-none drop-shadow-2xl"
                        onError={(e) => {
                          e.currentTarget.src = './assets/mentor_custom.png';
                        }}
                      />
                    </div>
                  ) : (
                    <div className="my-3 mr-3 sm:my-4 sm:mr-5 w-[112px] sm:w-[155px] md:w-[180px] rounded-[22px] overflow-hidden border border-white/25 shadow-lg bg-slate-100 shrink-0 pointer-events-none select-none">
                      <img
                        src={heroImg}
                        alt={heroTrainerName}
                        className="w-full h-full object-cover object-[center_18%] pointer-events-none select-none"
                        onError={(e) => {
                          e.currentTarget.src = './assets/mentor_custom.png';
                        }}
                      />
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Upcoming Classes Section */}
            <div className="space-y-4 pt-2">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-black text-slate-900 tracking-tight">
                  Upcoming Classes
                </h2>
                <span className="px-3 py-1 bg-slate-100 text-slate-600 text-xs font-bold rounded-full">
                  {filteredSchedule.length} of {allBackendSessions.length} Classes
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

              {/* Lecture Cards Grid (Matches Trainer Card Design) */}
              <div>
                {filteredSchedule.length === 0 ? (
                  <div className="bg-white border border-slate-100 rounded-3xl p-8 text-center shadow-xs">
                    <p className="text-sm font-bold text-slate-700">No upcoming classes scheduled</p>
                    <p className="text-xs text-slate-400 mt-1">
                      New sessions scheduled by your trainer will appear here.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {filteredSchedule.map((session) => (
                      <StudentTrainerClassCard
                        key={session.sessionId}
                        session={session}
                        onJoinLive={handleRequestJoinLive}
                        onSetReminder={(ses) =>
                          showToastMessage(
                            'Reminder set!',
                            `You will be notified for "${ses.title}" (${ses.timeSlot}).`
                          )
                        }
                      />
                    ))}
                  </div>
                )}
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
                {serverNotes.length} Notes Available
              </span>
            </div>

            {/* Notes Cards List */}
            <div className="space-y-4">
              {serverNotes.length === 0 ? (
                <div className="bg-white border border-slate-100 rounded-3xl p-8 text-center shadow-sm">
                  <p className="text-sm font-bold text-slate-700">No study material uploaded yet</p>
                  <p className="text-xs text-slate-400 mt-1">
                    Notes uploaded by your trainer will appear here automatically.
                  </p>
                </div>
              ) : (
                serverNotes.map((sn) => (
                  <div
                    key={sn.noteId || sn._id || sn.id}
                    className="bg-white border border-slate-100 rounded-3xl p-4 sm:p-6 shadow-sm space-y-3 hover:border-slate-200 transition-all"
                  >
                    <div className="flex items-start gap-4">
                      <div className="w-12 h-12 rounded-2xl bg-[#FFF8EC] border border-amber-200/60 flex items-center justify-center text-amber-600 flex-shrink-0">
                        <FiFileText className="w-6 h-6 stroke-[2]" />
                      </div>
                      <div className="space-y-1 min-w-0">
                        <h3 className="text-base font-black text-slate-900 leading-snug truncate">
                          {sn.title}
                        </h3>
                        <p className="text-xs text-slate-500 font-medium leading-relaxed truncate">
                          {sn.trainerName ? `Uploaded by ${sn.trainerName}` : sn.fileName || 'Study Material'}
                        </p>
                      </div>
                    </div>

                    <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs font-medium text-slate-500">
                        {sn.fileSize || '18 KB'} • {sn.uploadedDate || 'Today'}
                      </div>
                      <a
                        href={`${apiBase}/api/notes/${sn.noteId}/download`}
                        download={sn.fileName || `${sn.title}.txt`}
                        onClick={() => handleDownload(sn.title)}
                        className="px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-full font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                      >
                        <FiDownload className="w-3.5 h-3.5" />
                        <span>Download</span>
                      </a>
                    </div>
                  </div>
                ))
              )}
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
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarFileSelected}
                className="hidden"
              />
              <div className="flex justify-end items-center gap-2">
                {studentAvatarUrl && (
                  <button
                    type="button"
                    disabled={avatarSaving}
                    onClick={() => saveStudentAvatarToDb('')}
                    className="px-3.5 py-1.5 bg-white/90 border border-rose-200 text-rose-600 text-xs font-bold rounded-full shadow-sm hover:bg-rose-50 transition-all disabled:opacity-50"
                  >
                    Remove
                  </button>
                )}
                <button
                  type="button"
                  disabled={avatarSaving}
                  onClick={() => photoInputRef.current?.click()}
                  className="px-4 py-1.5 bg-white/90 border border-slate-200 text-slate-700 text-xs font-bold rounded-full shadow-sm hover:bg-white flex items-center gap-1.5 transition-all disabled:opacity-50"
                >
                  <FiCamera className="w-3.5 h-3.5" />
                  <span>{avatarSaving ? 'Saving...' : 'Change Photo'}</span>
                </button>
              </div>

              {/* Avatar & Experience Level Ticks */}
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-4 sm:gap-5">
                <button
                  type="button"
                  disabled={avatarSaving}
                  onClick={() => photoInputRef.current?.click()}
                  className="relative shrink-0 group cursor-pointer"
                  title="Update Profile Photo"
                >
                  {studentAvatarUrl && !avatarLoadError ? (
                    <img
                      src={studentAvatarUrl}
                      alt={user?.name || 'Student'}
                      className="w-20 h-20 sm:w-24 sm:h-24 rounded-full object-cover object-top ring-4 ring-white shadow-md"
                      onError={() => setAvatarLoadError(true)}
                    />
                  ) : (
                    <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center ring-4 ring-white shadow-md">
                      <FiUser className="w-10 h-10 sm:w-12 sm:h-12" />
                    </div>
                  )}
                  <div className="absolute bottom-0 right-0 w-6 h-6 rounded-full bg-slate-900 text-white flex items-center justify-center border-2 border-white shadow">
                    <FiCamera className="w-3 h-3" />
                  </div>
                </button>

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
                  {user?.name || 'Student'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 font-medium">
                  {(Array.isArray(user?.courses) && user.courses.length > 0
                    ? user.courses.join(', ')
                    : 'AI & Digital Marketing') +
                    (user?.courseDuration ? ` • ${user.courseDuration}` : '')}
                </p>
              </div>

              {/* Badges Row */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3.5 py-1.5 bg-slate-100 text-slate-700 font-mono font-bold text-xs rounded-full">
                  ID: {user?.instituteId || 'RW-STU'}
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
                    {user?.attendanceRate || 94}%
                  </div>
                  <div className="text-xs font-semibold text-slate-500">
                    Attendance
                  </div>
                </div>

                <div className="space-y-0.5">
                  <div className="text-2xl sm:text-3xl font-black text-slate-900">
                    {user?.admissionsCount || 1}
                  </div>
                  <div className="text-xs font-semibold text-slate-500">
                    Admissions
                  </div>
                </div>

                <div className="space-y-0.5">
                  <div className="text-2xl sm:text-3xl font-black text-slate-900">
                    {Array.isArray(user?.completedModules) && user.completedModules.length > 0
                      ? user.completedModules.length
                      : 'Active'}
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
                  {user?.feesStatus || 'Active Student'}
                </span>
              </div>

              <div className="space-y-3.5 text-xs sm:text-sm">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-slate-400 font-semibold shrink-0">Course</span>
                  <span className="font-bold text-slate-900 text-right">
                    {Array.isArray(user?.courses) && user.courses.length > 0
                      ? user.courses.join(', ')
                      : 'AI & Digital Marketing'}
                  </span>
                </div>

                {user?.courseDuration && (
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-slate-400 font-semibold shrink-0">Duration</span>
                    <span className="font-bold text-slate-900 text-right">
                      {user.courseDuration}
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between gap-4">
                  <span className="text-slate-400 font-semibold shrink-0">Batch</span>
                  <span className="font-bold text-slate-900 text-right">
                    {user?.batch || 'AI & Digital Marketing'}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-slate-400 font-semibold shrink-0">Phone / WhatsApp</span>
                  <span className="font-bold text-slate-900 font-mono text-right">
                    {user?.phone || 'Not provided'}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-slate-400 font-semibold shrink-0">Email</span>
                  <span className="font-bold text-slate-900 font-mono text-right truncate max-w-[220px] sm:max-w-none">
                    {user?.email || 'Not provided'}
                  </span>
                </div>

                {user?.address && (
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-slate-400 font-semibold shrink-0">Address</span>
                    <span className="font-bold text-slate-900 text-right">
                      {user.address}
                    </span>
                  </div>
                )}

                {typeof user?.totalFee === 'number' && (
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-slate-400 font-semibold shrink-0">Fees Summary</span>
                    <span className="font-bold text-slate-900 text-right">
                      Paid ₹{user.totalPaidFee || 0} / ₹{user.totalFee} (Pending ₹{user.pendingFee || 0})
                    </span>
                  </div>
                )}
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
              Student ID: {user?.instituteId || 'RW-STU-2026'} • {user?.name || 'Student'}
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
