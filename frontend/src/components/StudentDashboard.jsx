import React, { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import { getInitialApiBase, resolveWorkingApiBase } from '../apiConfig.js';

const FALLBACK_LIVE_SESSION = {
  sessionId: 'SES-LIVE-101',
  title: 'AI Prompt Engineering & Meta Ads Scaling',
  trainerName: 'Prof. Neha Sharma',
  batch: 'AI & Digital Marketing',
  status: 'live',
  dayCategory: 'today',
  timeSlot: '12:00 PM – 01:30 PM',
  startedAgo: 'Started 18m ago',
  joinedCount: 28,
  roomCode: 'RW-AI-101',
};

const FALLBACK_UPCOMING_SESSIONS = [
  {
    sessionId: 'SES-UP-102',
    title: 'Google Search Ads & Keyword Bidding',
    trainerName: 'Rajesh Verma',
    dayCategory: 'today',
    timeSlot: 'Today • 02:30 PM',
    countdownBadge: 'Starts in 2h 15m',
  },
  {
    sessionId: 'SES-UP-103',
    title: 'ChatGPT Automation for Social Media',
    trainerName: 'Prof. Neha Sharma',
    dayCategory: 'tomorrow',
    timeSlot: '11:00 AM – 12:30 PM',
    countdownBadge: 'Tomorrow',
  },
  {
    sessionId: 'SES-UP-104',
    title: 'SEO Audit & AI Content Ranking',
    trainerName: 'Vikram Mehta',
    dayCategory: 'tomorrow',
    timeSlot: '04:00 PM – 05:00 PM',
    countdownBadge: 'Tomorrow',
  },
];

const FALLBACK_NOTES = [
  {
    noteId: 'NOTE-101',
    title: 'AI Prompt Engineering Master Guide & Cheat Sheet',
    description:
      'Complete framework for ChatGPT, Claude & Midjourney ad copywriting prompts with 25 real institute templates.',
    subject: 'Generative AI & Prompting',
    trainerName: 'Prof. Neha Sharma',
    fileName: 'RizeWorld_AI_Prompt_Engineering_Notes.txt',
    fileSize: '18 KB',
    uploadedDate: 'Today • 11:30 AM',
    downloadsCount: 24,
  },
  {
    noteId: 'NOTE-102',
    title: 'Meta & Google Ads ROAS Scaling Playbook (2026)',
    description:
      'Step-by-step bidding strategy, keyword match types, negative keyword lists, and CPA optimization rules.',
    subject: 'Performance Marketing',
    trainerName: 'Prof. Neha Sharma',
    fileName: 'RizeWorld_Meta_Google_Ads_Playbook.txt',
    fileSize: '22 KB',
    uploadedDate: 'Yesterday',
    downloadsCount: 31,
  },
  {
    noteId: 'NOTE-103',
    title: 'Technical SEO Audit & AI Content Ranking Checklist',
    description:
      'On-page SEO checklist, Core Web Vitals optimization, schema markup, and AI search engine (SGE) ranking factors.',
    subject: 'SEO & Content Marketing',
    trainerName: 'Vikram Mehta',
    fileName: 'RizeWorld_SEO_Audit_Checklist.txt',
    fileSize: '15 KB',
    uploadedDate: '2 days ago',
    downloadsCount: 19,
  },
];

export default function StudentDashboard({ user, onLogout, onJoinLive }) {
  const [liveSession, setLiveSession] = useState(FALLBACK_LIVE_SESSION);
  const [upcomingSessions, setUpcomingSessions] = useState(FALLBACK_UPCOMING_SESSIONS);
  const [dayFilter, setDayFilter] = useState('all'); // 'all' | 'today' | 'tomorrow'
  const [activeNav, setActiveNav] = useState('live'); // 'live' | 'notes' | 'schedule' | 'profile'
  const [reminders, setReminders] = useState({});

  // Class Notes State for Students
  const [notesList, setNotesList] = useState(FALLBACK_NOTES);
  const [downloadedNotes, setDownloadedNotes] = useState({});
  const [noteToast, setNoteToast] = useState('');

  // Join Request / Waiting Room State
  const [joinRequestState, setJoinRequestState] = useState('idle'); // 'idle' | 'waiting' | 'approved' | 'rejected'
  const socketRef = useRef(null);
  const pollTimerRef = useRef(null);

  const [apiBase, setApiBase] = useState(getInitialApiBase());
  const socketHost = apiBase;

  useEffect(() => {
    resolveWorkingApiBase().then((host) => setApiBase(host));
  }, []);

  useEffect(() => {
    async function fetchSessions() {
      try {
        const res = await fetch(`${apiBase}/api/sessions`);
        const data = await res.json();
        if (res.ok && data.success) {
          if (data.liveSession) setLiveSession(data.liveSession);
          if (data.upcomingSessions?.length) setUpcomingSessions(data.upcomingSessions);
        }
      } catch (err) {
        // Fallback already populated
      }
    }
    async function fetchNotes() {
      try {
        const res = await fetch(`${apiBase}/api/notes`);
        const data = await res.json();
        if (res.ok && data.success && data.notes?.length) {
          setNotesList(data.notes);
        }
      } catch (err) {
        // Fallback already populated
      }
    }
    fetchSessions();
    fetchNotes();
  }, [apiBase, activeNav]);

  // Student downloads a Note file directly onto their Android device or browser
  const handleDownloadNoteToDevice = (note) => {
    const downloadUrl = `${apiBase}/api/notes/${note.noteId}/download`;
    const cleanFileName = note.fileName || `${note.noteId}_Notes.txt`;

    // 1. Inside Android APK: Enqueue system DownloadManager to save into Device Downloads folder
    if (window.AndroidNative?.downloadFileToDevice) {
      window.AndroidNative.downloadFileToDevice(downloadUrl, cleanFileName, note.title);
    } else {
      // 2. Standard Browser / Fallback download link
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.setAttribute('download', cleanFileName);
      link.target = '_blank';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }

    setDownloadedNotes((prev) => ({ ...prev, [note.noteId]: true }));
    setNotesList((prev) =>
      prev.map((n) =>
        n.noteId === note.noteId
          ? { ...n, downloadsCount: (n.downloadsCount || 0) + 1 }
          : n
      )
    );
    setNoteToast(`⬇ Saved "${cleanFileName}" to your device Downloads!`);
    setTimeout(() => setNoteToast(''), 4000);
  };

  // Cleanup socket and polling on unmount
  useEffect(() => {
    return () => {
      if (socketRef.current) {
        socketRef.current.disconnect();
      }
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
      }
    };
  }, []);

  const getInitials = (name = 'Aarav Kumar') => {
    const parts = name.trim().split(' ');
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return name.slice(0, 2).toUpperCase();
  };

  // Student clicks "Join Live Class Now" -> Sends Join Request to Trainer's Live Screen
  const handleJoinLiveClass = async () => {
    if (!liveSession) return;

    const studentInfo = {
      instituteId: user?.instituteId || 'RW-STU-2026',
      name: user?.name || 'Aarav Kumar',
      batch: user?.batch || 'AI & Digital Marketing',
    };
    const roomId = liveSession.sessionId || 'SES-LIVE-101';

    setJoinRequestState('waiting');

    // 1. Connect Socket.IO to send real-time join request & listen for Trainer approval
    if (socketRef.current) {
      socketRef.current.disconnect();
    }
    const socket = io(socketHost, { transports: ['websocket', 'polling'] });
    socketRef.current = socket;

    socket.on('connect', () => {
      socket.emit('request_join_class', {
        roomId,
        student: studentInfo,
      });
    });

    socket.on('join_request_decision', ({ approved }) => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
      if (approved) {
        setJoinRequestState('approved');
        setTimeout(() => {
          if (onJoinLive) onJoinLive(liveSession);
        }, 500);
      } else {
        setJoinRequestState('rejected');
      }
    });

    // 2. Also send REST POST /api/sessions/:sessionId/join
    try {
      await fetch(`${apiBase}/api/sessions/${roomId}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ student: studentInfo }),
      });
    } catch (err) {
      // Socket handles real-time request
    }

    // 3. Poll status every 2s as fallback
    if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    pollTimerRef.current = setInterval(async () => {
      try {
        const res = await fetch(
          `${apiBase}/api/sessions/${roomId}/join-status/${studentInfo.instituteId}`
        );
        const data = await res.json();
        if (data.status === 'approved') {
          clearInterval(pollTimerRef.current);
          setJoinRequestState('approved');
          setTimeout(() => {
            if (onJoinLive) onJoinLive(liveSession);
          }, 400);
        } else if (data.status === 'rejected') {
          clearInterval(pollTimerRef.current);
          setJoinRequestState('rejected');
        }
      } catch (e) {
        // ignore
      }
    }, 2000);
  };

  const handleCancelJoinRequest = () => {
    const roomId = liveSession?.sessionId || 'SES-LIVE-101';
    const studentId = user?.instituteId || 'RW-STU-2026';
    if (socketRef.current) {
      socketRef.current.emit('cancel_join_request', { roomId, studentId });
      socketRef.current.disconnect();
    }
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
    }
    setJoinRequestState('idle');
  };

  const toggleReminder = (sessionId) => {
    setReminders((prev) => ({
      ...prev,
      [sessionId]: !prev[sessionId],
    }));
  };

  const filteredUpcoming = upcomingSessions.filter((s) => {
    if (dayFilter === 'all') return true;
    return s.dayCategory === dayFilter;
  });

  return (
    <div
      className="flex-1 flex flex-col justify-between bg-slate-50 h-full overflow-hidden select-none relative"
      style={{ fontFamily: "'Poppins', 'Plus Jakarta Sans', sans-serif" }}
    >
      {/* 1. Top Student App Bar */}
      <div className="bg-white px-4 pt-4 pb-3 border-b border-slate-200/80 flex items-center justify-between shrink-0 z-20 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#0066FF] text-white flex items-center justify-center font-bold text-sm shadow-sm">
            {getInitials(user?.name)}
          </div>
          <div>
            <div className="text-[14px] font-bold text-slate-900 leading-tight">
              {user?.name || 'Aarav Kumar'}
            </div>
            <div className="text-[11px] font-medium text-[#0066FF]">
              {user?.batch || 'AI & Digital Marketing'}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveNav(activeNav === 'notes' ? 'live' : 'notes')}
            className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition flex items-center gap-1 ${
              activeNav === 'notes'
                ? 'bg-[#0066FF] text-white border-[#0066FF]'
                : 'bg-blue-50 border-blue-200 text-[#0066FF]'
            }`}
          >
            <span>📚</span>
            <span>Notes ({notesList.length})</span>
          </button>
          <span className="px-2 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[#2E7D32] text-[10px] font-semibold">
            {user?.attendanceRate || 94}%
          </span>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {activeNav === 'profile' ? (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3">
              <div className="flex items-center gap-3.5">
                <div className="w-14 h-14 rounded-2xl bg-[#0066FF] text-white flex items-center justify-center font-bold text-lg">
                  {getInitials(user?.name)}
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    {user?.name || 'Aarav Kumar'}
                  </h2>
                  <p className="text-xs font-medium text-slate-500">
                    Student ID:{' '}
                    <span className="text-slate-800">{user?.instituteId || 'RW-STU-2026'}</span>
                  </p>
                  <p className="text-xs font-medium text-[#0066FF]">
                    {user?.batch || 'AI & Digital Marketing'}
                  </p>
                </div>
              </div>
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-500">Overall Attendance</span>
                <span className="font-bold text-[#2E7D32]">
                  {user?.attendanceRate || 94}% Present
                </span>
              </div>
            </div>

            <button
              onClick={onLogout}
              className="w-full py-3.5 rounded-xl font-semibold text-sm text-white bg-gradient-to-r from-[#F15A24] to-[#FF7043] shadow-md hover:opacity-95 transition"
            >
              Sign Out of Student Account
            </button>
          </div>
        ) : activeNav === 'notes' ? (
          /* ===================================================================== */
          /* STUDENT CLASS NOTES & STUDY MATERIAL DOWNLOAD SECTION                 */
          /* ===================================================================== */
          <div className="space-y-3.5">
            {/* Header Banner */}
            <div className="rounded-2xl bg-gradient-to-br from-[#0052D4] via-[#0066FF] to-[#1565C0] p-4 text-white shadow-md space-y-1">
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-[10px] font-bold">
                  📚 BATCH STUDY MATERIAL
                </span>
                <span className="text-[11px] text-blue-100 font-semibold">
                  {notesList.length} Notes Available
                </span>
              </div>
              <h2 className="text-base font-bold">Class Notes &amp; PDFs</h2>
              <p className="text-xs text-blue-100">
                Download trainer-uploaded notes anytime directly to your phone storage.
              </p>
            </div>

            {noteToast && (
              <div className="rounded-xl bg-[#2E7D32] text-white px-3.5 py-2.5 text-xs font-semibold flex items-center justify-between shadow-md">
                <span>{noteToast}</span>
                <button
                  type="button"
                  onClick={() => setNoteToast('')}
                  className="text-[10px] underline font-bold ml-2"
                >
                  OK
                </button>
              </div>
            )}

            {/* Notes List */}
            <div className="space-y-3">
              {notesList.map((note) => {
                const isDownloaded = !!downloadedNotes[note.noteId];
                return (
                  <div
                    key={note.noteId}
                    className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-sm space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2.5 py-0.5 rounded-md bg-blue-50 text-[#0066FF] text-[10px] font-bold">
                        {note.subject}
                      </span>
                      <span className="text-[10px] text-slate-400 font-medium">
                        {note.uploadedDate} • {note.fileSize || '18 KB'}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-[13px] font-bold text-slate-900 leading-snug">
                        {note.title}
                      </h3>
                      <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                        {note.description}
                      </p>
                    </div>

                    <div className="text-[11px] text-slate-500 flex items-center justify-between pt-1">
                      <span>
                        Trainer: <b className="text-slate-700">{note.trainerName}</b>
                      </span>
                      <span className="font-mono text-[10px] text-slate-400 truncate max-w-[150px]">
                        📄 {note.fileName}
                      </span>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold text-slate-400">
                        {note.downloadsCount || 0} student downloads
                      </span>

                      <button
                        type="button"
                        onClick={() => handleDownloadNoteToDevice(note)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold shadow-sm transition flex items-center gap-1.5 ${
                          isDownloaded
                            ? 'bg-emerald-50 border border-emerald-200 text-[#2E7D32]'
                            : 'bg-gradient-to-r from-[#F15A24] to-[#FF7043] text-white hover:opacity-95'
                        }`}
                      >
                        <span>
                          {isDownloaded ? '✓ Downloaded (Save Again)' : '⬇ Download to Device'}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <>
            {/* 2. CURRENT RUNNING LIVE SESSION CARD */}
            {liveSession && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#2E7D32] flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#2E7D32] animate-ping"></span>
                    Current Running Session
                  </span>
                  <span className="text-[11px] font-medium text-slate-500">
                    {liveSession.startedAgo || 'Started 18m ago'}
                  </span>
                </div>

                {/* Active Live Hero Card */}
                <div className="rounded-2xl bg-gradient-to-br from-[#0052D4] via-[#0066FF] to-[#1565C0] p-4 text-white shadow-lg shadow-blue-600/20 space-y-3 relative overflow-hidden">
                  <div className="flex items-center justify-between">
                    <span className="px-2.5 py-0.5 rounded-full bg-[#2E7D32] text-white text-[11px] font-bold tracking-wide flex items-center gap-1 shadow-sm">
                      ● LIVE NOW
                    </span>
                    <span className="px-2.5 py-0.5 rounded-md bg-white/15 text-[11px] font-medium">
                      {liveSession.timeSlot}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-[16px] font-bold leading-snug">{liveSession.title}</h3>
                    <p className="text-[12px] text-blue-100 mt-1">
                      Trainer:{' '}
                      <span className="font-semibold text-white">{liveSession.trainerName}</span> •{' '}
                      {liveSession.joinedCount || 28} Joined
                    </p>
                  </div>

                  {/* Join Button in Rize Orange (#F15A24) -> Sends Request to Trainer */}
                  <button
                    type="button"
                    onClick={handleJoinLiveClass}
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-[#F15A24] to-[#FF7043] text-white text-[13px] font-semibold shadow-md hover:opacity-95 active:scale-[0.99] transition flex items-center justify-center gap-1.5"
                  >
                    <span>▶ Request to Join Live Class</span>
                  </button>
                </div>
              </div>
            )}

            {/* 3. NEXT LIVE SESSIONS SECTION */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[14px] font-bold text-slate-800">Next Live Sessions</span>

                <div className="flex gap-1.5 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setDayFilter('all')}
                    className={`px-2.5 py-1 rounded-lg transition ${
                      dayFilter === 'all'
                        ? 'bg-[#0066FF] text-white shadow-sm'
                        : 'bg-white border border-slate-200 text-slate-600'
                    }`}
                  >
                    All ({upcomingSessions.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setDayFilter('today')}
                    className={`px-2.5 py-1 rounded-lg transition ${
                      dayFilter === 'today'
                        ? 'bg-[#0066FF] text-white shadow-sm'
                        : 'bg-white border border-slate-200 text-slate-600'
                    }`}
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => setDayFilter('tomorrow')}
                    className={`px-2.5 py-1 rounded-lg transition ${
                      dayFilter === 'tomorrow'
                        ? 'bg-[#0066FF] text-white shadow-sm'
                        : 'bg-white border border-slate-200 text-slate-600'
                    }`}
                  >
                    Tomorrow
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                {filteredUpcoming.map((session) => {
                  const isToday = session.dayCategory === 'today';
                  const isReminded = !!reminders[session.sessionId];

                  return (
                    <div
                      key={session.sessionId}
                      className="bg-white rounded-2xl p-3.5 border border-slate-200/90 shadow-sm flex items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                              isToday
                                ? 'bg-[#FFC107]/25 text-amber-900'
                                : 'bg-blue-50 text-[#0066FF]'
                            }`}
                          >
                            {session.countdownBadge}
                          </span>
                          <span className="text-[11px] font-medium text-slate-500">
                            {session.timeSlot}
                          </span>
                        </div>

                        <div className="text-[13px] font-semibold text-slate-900 leading-snug">
                          {session.title}
                        </div>

                        <div className="text-[11px] text-slate-500">
                          Trainer:{' '}
                          <span className="text-slate-700 font-medium">{session.trainerName}</span>
                        </div>
                      </div>

                      {isToday ? (
                        <button
                          type="button"
                          onClick={() => toggleReminder(session.sessionId)}
                          className={`px-3 py-1.5 rounded-xl border text-[11px] font-semibold shrink-0 transition ${
                            isReminded
                              ? 'border-emerald-200 bg-emerald-50 text-[#2E7D32]'
                              : 'border-slate-200 bg-slate-50 text-slate-700'
                          }`}
                        >
                          {isReminded ? '✓ Set' : '🔔 Remind'}
                        </button>
                      ) : (
                        <span className="px-2.5 py-1.5 rounded-xl bg-slate-100 text-slate-500 text-[11px] font-semibold shrink-0">
                          Scheduled
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>

      {/* 4. Bottom Navigation Bar (4 Tabs: Live Classes, Class Notes, Schedule, Profile) */}
      <div className="bg-white border-t border-slate-200 px-3 py-2.5 grid grid-cols-4 text-center text-[11px] font-semibold sticky bottom-0 z-20">
        <button
          type="button"
          onClick={() => {
            setActiveNav('live');
            setDayFilter('all');
          }}
          className={`flex flex-col items-center gap-0.5 ${
            activeNav === 'live' ? 'text-[#0066FF]' : 'text-slate-400'
          }`}
        >
          <span className="text-base">📺</span>
          <span>Live Classes</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveNav('notes')}
          className={`flex flex-col items-center gap-0.5 ${
            activeNav === 'notes' ? 'text-[#0066FF]' : 'text-slate-400'
          }`}
        >
          <span className="text-base">📚</span>
          <span>Class Notes</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveNav('schedule');
            setDayFilter('tomorrow');
          }}
          className={`flex flex-col items-center gap-0.5 ${
            activeNav === 'schedule' ? 'text-[#0066FF]' : 'text-slate-400'
          }`}
        >
          <span className="text-base">📅</span>
          <span>Schedule</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveNav('profile')}
          className={`flex flex-col items-center gap-0.5 ${
            activeNav === 'profile' ? 'text-[#0066FF]' : 'text-slate-400'
          }`}
        >
          <span className="text-base">👤</span>
          <span>Profile</span>
        </button>
      </div>

      {/* ===================================================================== */}
      {/* STUDENT WAITING FOR TRAINER APPROVAL MODAL                            */}
      {/* ===================================================================== */}
      {joinRequestState !== 'idle' && (
        <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-40 flex items-center justify-center p-5">
          <div className="bg-white w-full max-w-sm rounded-3xl p-6 text-center space-y-4 shadow-2xl border border-slate-100">
            {joinRequestState === 'waiting' && (
              <>
                <div className="w-16 h-16 rounded-full bg-blue-50 border-4 border-[#0066FF] border-t-transparent animate-spin mx-auto flex items-center justify-center" />
                <div className="space-y-1">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FFC107]/30 text-amber-900 text-[10px] font-bold uppercase tracking-wider">
                    Waiting Room
                  </span>
                  <h3 className="text-base font-bold text-slate-900">
                    Waiting for Trainer to Accept...
                  </h3>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Your join request has been sent to{' '}
                    <span className="font-semibold text-slate-800">
                      {liveSession?.trainerName || 'Prof. Neha Sharma'}
                    </span>
                    . You will automatically enter the live class once accepted.
                  </p>
                </div>

                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-left text-xs space-y-1">
                  <div className="font-bold text-slate-800">{liveSession?.title}</div>
                  <div className="text-[11px] text-slate-500">
                    Student: {user?.name || 'Aarav Kumar'} ({user?.instituteId || 'RW-STU-2026'})
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCancelJoinRequest}
                  className="w-full py-2.5 rounded-xl border border-slate-200 text-slate-600 text-xs font-bold hover:bg-slate-100 transition"
                >
                  Cancel Request
                </button>
              </>
            )}

            {joinRequestState === 'approved' && (
              <>
                <div className="w-14 h-14 rounded-full bg-emerald-100 text-[#2E7D32] flex items-center justify-center text-2xl font-bold mx-auto">
                  ✓
                </div>
                <h3 className="text-base font-bold text-[#2E7D32]">
                  Trainer Accepted Your Request!
                </h3>
                <p className="text-xs text-slate-500">Connecting you to the Live Class Room...</p>
              </>
            )}

            {joinRequestState === 'rejected' && (
              <>
                <div className="w-14 h-14 rounded-full bg-red-100 text-red-600 flex items-center justify-center text-2xl font-bold mx-auto">
                  ✕
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-slate-900">Join Request Declined</h3>
                  <p className="text-xs text-slate-500">
                    The trainer could not admit you at this moment. You may try requesting again.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setJoinRequestState('idle')}
                  className="w-full py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold"
                >
                  Back to Dashboard
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
