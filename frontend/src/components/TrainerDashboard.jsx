import React, { useState, useEffect } from 'react';
import { getInitialApiBase, resolveWorkingApiBase } from '../apiConfig.js';

const INITIAL_LIVE_SESSION = {
  sessionId: 'SES-LIVE-101',
  title: 'AI Prompt Engineering & Meta Ads Scaling',
  trainerName: 'Prof. Neha Sharma',
  batch: 'AI & Digital Marketing • Batch 2026-A1',
  status: 'upcoming',
  timeSlot: 'Today • 12:00 PM – 01:30 PM',
  startedAgo: 'Ready to stream',
  joinedCount: 28,
  roomCode: 'RW-AI-101',
};

const INITIAL_UPCOMING_SESSIONS = [
  {
    sessionId: 'SES-UP-102',
    title: 'Google Search Ads & Keyword Bidding',
    batch: 'AI & Digital Marketing',
    dayCategory: 'today',
    timeSlot: 'Today • 02:30 PM – 04:00 PM',
    countdownBadge: 'Starts in 2h 15m',
    roomCode: 'RW-ADS-102',
  },
  {
    sessionId: 'SES-UP-103',
    title: 'ChatGPT Automation for Social Media',
    batch: 'AI & Performance Marketing',
    dayCategory: 'tomorrow',
    timeSlot: 'Tomorrow • 11:00 AM – 12:30 PM',
    countdownBadge: 'Tomorrow',
    roomCode: 'RW-GPT-103',
  },
  {
    sessionId: 'SES-UP-104',
    title: 'SEO Audit & AI Content Ranking',
    batch: 'AI & Digital Marketing',
    dayCategory: 'tomorrow',
    timeSlot: 'Tomorrow • 04:00 PM – 05:00 PM',
    countdownBadge: 'Tomorrow',
    roomCode: 'RW-SEO-104',
  },
];

const INITIAL_NOTES = [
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

export default function TrainerDashboard({ user, onLogout, onStartLive }) {
  const [liveSession, setLiveSession] = useState(INITIAL_LIVE_SESSION);
  const [upcomingSessions, setUpcomingSessions] = useState(INITIAL_UPCOMING_SESSIONS);
  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [activeTab, setActiveTab] = useState('studio'); // 'studio' | 'notes' | 'profile'
  const [toastMsg, setToastMsg] = useState('');

  // Class Notes Upload & Library State
  const [notesList, setNotesList] = useState(INITIAL_NOTES);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteSubject, setNoteSubject] = useState('Generative AI & Prompting');
  const [noteDescription, setNoteDescription] = useState('');
  const [selectedFile, setSelectedFile] = useState(null); // { name, type, size, data }
  const [uploadingNote, setUploadingNote] = useState(false);

  // Reschedule Modal State
  const [rescheduleTarget, setRescheduleTarget] = useState(null); // session object
  const [selectedSlot, setSelectedSlot] = useState('');
  const [customSlot, setCustomSlot] = useState('');
  const [rescheduleReason, setRescheduleReason] = useState('Adjusted for extended live project demonstration');

  // New Class Schedule Modal State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newTime, setNewTime] = useState('Today • 05:00 PM');
  const [newDay, setNewDay] = useState('today');

  const [apiBase, setApiBase] = useState(getInitialApiBase());

  useEffect(() => {
    resolveWorkingApiBase().then((host) => setApiBase(host));
  }, []);

  useEffect(() => {
    async function loadSessions() {
      try {
        const res = await fetch(`${apiBase}/api/sessions`);
        const data = await res.json();
        if (res.ok && data.success) {
          if (data.liveSession) {
            setLiveSession(data.liveSession);
            setIsBroadcasting(data.liveSession.status === 'live');
          }
          if (data.upcomingSessions?.length) {
            setUpcomingSessions(data.upcomingSessions);
          }
        }
      } catch (err) {
        // Fallback initialized
      }
    }
    async function loadNotes() {
      try {
        const res = await fetch(`${apiBase}/api/notes`);
        const data = await res.json();
        if (res.ok && data.success && data.notes?.length) {
          setNotesList(data.notes);
        }
      } catch (e) {
        // Fallback initialized
      }
    }
    loadSessions();
    loadNotes();
  }, [apiBase]);

  // Handle Trainer choosing a file (PDF, Doc, Image, TXT) from phone storage
  const handleNoteFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const sizeKB = Math.max(1, Math.round(file.size / 1024));
    const formattedSize = sizeKB > 1024 ? `${(sizeKB / 1024).toFixed(1)} MB` : `${sizeKB} KB`;

    const reader = new FileReader();
    reader.onload = () => {
      setSelectedFile({
        name: file.name,
        type: file.type || 'application/octet-stream',
        size: formattedSize,
        data: typeof reader.result === 'string' ? reader.result : '',
      });
      if (!noteTitle.trim()) {
        setNoteTitle(file.name.replace(/\.[^/.]+$/, '').replace(/[_-]/g, ' '));
      }
    };
    reader.readAsDataURL(file);
  };

  // Trainer submits & uploads class notes for students
  const handleUploadNote = async (e) => {
    e.preventDefault();
    if (!noteTitle.trim()) return;
    setUploadingNote(true);

    const payload = {
      title: noteTitle.trim(),
      subject: noteSubject,
      description:
        noteDescription.trim() ||
        'Important class notes and study material uploaded by faculty.',
      trainerName: user?.name || 'Prof. Neha Sharma',
      trainerId: user?.instituteId || 'RW-TRN-104',
      fileName:
        selectedFile?.name ||
        `${noteTitle.trim().replace(/[^a-zA-Z0-9]/g, '_').slice(0, 35)}_Notes.txt`,
      fileType: selectedFile?.type || 'text/plain',
      fileSize: selectedFile?.size || '16 KB',
      fileData: selectedFile?.data || '',
    };

    try {
      const res = await fetch(`${apiBase}/api/notes/upload`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok && data.note) {
        setNotesList((prev) => [data.note, ...prev]);
      } else {
        setNotesList((prev) => [
          {
            ...payload,
            noteId: `NOTE-${Date.now().toString().slice(-4)}`,
            uploadedDate: 'Just now',
            downloadsCount: 0,
          },
          ...prev,
        ]);
      }
    } catch (err) {
      setNotesList((prev) => [
        {
          ...payload,
          noteId: `NOTE-${Date.now().toString().slice(-4)}`,
          uploadedDate: 'Just now',
          downloadsCount: 0,
        },
        ...prev,
      ]);
    } finally {
      setUploadingNote(false);
      setNoteTitle('');
      setNoteDescription('');
      setSelectedFile(null);
      showToast('📚 Notes uploaded! Students can now download them anytime.');
    }
  };

  const handleDeleteNote = async (noteId) => {
    setNotesList((prev) => prev.filter((n) => n.noteId !== noteId));
    try {
      await fetch(`${apiBase}/api/notes/${noteId}`, { method: 'DELETE' });
    } catch (e) {}
    showToast('🗑️ Note removed.');
  };

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 4000);
  };

  // Toggle Live Broadcast
  const handleToggleBroadcast = async () => {
    const nextState = !isBroadcasting;
    setIsBroadcasting(nextState);

    const targetId = liveSession?.sessionId || 'SES-LIVE-101';
    try {
      const res = await fetch(`${apiBase}/api/sessions/${targetId}/toggle-live`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ startLive: nextState }),
      });
      const data = await res.json();
      if (res.ok && data.session) {
        setLiveSession(data.session);
      }
    } catch (err) {
      // optimistic update
      setLiveSession((prev) => ({
        ...prev,
        status: nextState ? 'live' : 'upcoming',
      }));
    }

    if (nextState) {
      showToast('🟢 You are now LIVE! Students can now join your room.');
      if (onStartLive) {
        onStartLive(liveSession || { sessionId: 'SES-LIVE-101', batch: 'AI & Digital Marketing' });
      }
    } else {
      showToast('⏹ Broadcast ended. Session completed.');
    }
  };

  // Open Reschedule Modal
  const openReschedule = (session) => {
    setRescheduleTarget(session);
    setSelectedSlot(session.timeSlot);
    setCustomSlot('');
    setRescheduleReason('Adjusted for live project practice');
  };

  // Confirm Reschedule
  const handleConfirmReschedule = async () => {
    if (!rescheduleTarget) return;

    const finalSlot = customSlot.trim() || selectedSlot || 'Today • 03:30 PM';
    const isTomorrow = finalSlot.toLowerCase().includes('tomorrow');

    try {
      const res = await fetch(`${apiBase}/api/sessions/${rescheduleTarget.sessionId}/reschedule`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          timeSlot: finalSlot,
          dayCategory: isTomorrow ? 'tomorrow' : 'today',
          countdownBadge: isTomorrow ? 'Tomorrow' : 'Rescheduled',
          reason: rescheduleReason,
        }),
      });
      const data = await res.json();

      if (res.ok && data.session) {
        if (rescheduleTarget.sessionId === liveSession?.sessionId) {
          setLiveSession(data.session);
        } else {
          setUpcomingSessions((prev) =>
            prev.map((s) => (s.sessionId === data.session.sessionId ? data.session : s))
          );
        }
      } else {
        // local update
        if (rescheduleTarget.sessionId === liveSession?.sessionId) {
          setLiveSession((prev) => ({ ...prev, timeSlot: finalSlot }));
        } else {
          setUpcomingSessions((prev) =>
            prev.map((s) =>
              s.sessionId === rescheduleTarget.sessionId
                ? { ...s, timeSlot: finalSlot, countdownBadge: isTomorrow ? 'Tomorrow' : 'Rescheduled' }
                : s
            )
          );
        }
      }
    } catch (err) {
      // local update
      if (rescheduleTarget.sessionId === liveSession?.sessionId) {
        setLiveSession((prev) => ({ ...prev, timeSlot: finalSlot }));
      } else {
        setUpcomingSessions((prev) =>
          prev.map((s) =>
            s.sessionId === rescheduleTarget.sessionId
              ? { ...s, timeSlot: finalSlot, countdownBadge: isTomorrow ? 'Tomorrow' : 'Rescheduled' }
              : s
          )
        );
      }
    }

    showToast(`✓ Timing updated: ${finalSlot}`);
    setRescheduleTarget(null);
  };

  // Create New Scheduled Session
  const handleCreateSession = async (e) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    try {
      const res = await fetch(`${apiBase}/api/sessions/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: newTitle.trim(),
          trainerName: user?.name || 'Prof. Neha Sharma',
          timeSlot: newTime,
          dayCategory: newDay,
        }),
      });
      const data = await res.json();
      if (res.ok && data.session) {
        setUpcomingSessions((prev) => [data.session, ...prev]);
      } else {
        setUpcomingSessions((prev) => [
          {
            sessionId: `SES-UP-${Date.now()}`,
            title: newTitle.trim(),
            batch: 'AI & Digital Marketing',
            dayCategory: newDay,
            timeSlot: newTime,
            countdownBadge: newDay === 'tomorrow' ? 'Tomorrow' : 'Scheduled',
            roomCode: `RW-${Math.floor(100 + Math.random() * 900)}`,
          },
          ...prev,
        ]);
      }
    } catch (err) {
      setUpcomingSessions((prev) => [
        {
          sessionId: `SES-UP-${Date.now()}`,
          title: newTitle.trim(),
          batch: 'AI & Digital Marketing',
          dayCategory: newDay,
          timeSlot: newTime,
          countdownBadge: newDay === 'tomorrow' ? 'Tomorrow' : 'Scheduled',
          roomCode: `RW-${Math.floor(100 + Math.random() * 900)}`,
        },
        ...prev,
      ]);
    }

    showToast('✓ New class published to student timetables!');
    setShowCreateModal(false);
    setNewTitle('');
  };

  return (
    <div
      className="flex-1 flex flex-col justify-between bg-slate-50 h-full overflow-hidden select-none relative"
      style={{ fontFamily: "'Poppins', 'Plus Jakarta Sans', sans-serif" }}
    >
      {/* 1. Top Trainer App Bar */}
      <div className="bg-white px-4 pt-4 pb-3 border-b border-slate-200/80 flex items-center justify-between shrink-0 z-20 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-[#2E7D32] text-white flex items-center justify-center font-bold text-sm shadow-sm">
            {user?.name
              ? user.name
                  .split(' ')
                  .map((n) => n[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase()
              : 'NS'}
          </div>
          <div>
            <div className="text-[14px] font-bold text-slate-900 leading-tight">
              {user?.name || 'Prof. Neha Sharma'}
            </div>
            <div className="text-[11px] font-medium text-[#2E7D32]">
              Trainer Studio • AI &amp; Digital Marketing
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab(activeTab === 'notes' ? 'studio' : 'notes')}
            className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold transition flex items-center gap-1 ${
              activeTab === 'notes'
                ? 'bg-[#2E7D32] text-white border-[#2E7D32]'
                : 'bg-blue-50 border-blue-200 text-[#0066FF]'
            }`}
          >
            <span>📚</span>
            <span>Notes</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="px-2.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[#2E7D32] text-[11px] font-bold hover:bg-emerald-100 transition flex items-center gap-1"
          >
            <span>+</span>
            <span>Schedule</span>
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {/* Toast Alert */}
        {toastMsg && (
          <div className="rounded-xl bg-[#2E7D32] text-white px-3.5 py-2.5 text-xs font-semibold flex items-center justify-between shadow-md transition-all">
            <span>{toastMsg}</span>
            <button
              type="button"
              onClick={() => setToastMsg('')}
              className="text-[11px] font-bold underline ml-2"
            >
              OK
            </button>
          </div>
        )}

        {activeTab === 'profile' ? (
          /* Profile & Logout View */
          <div className="space-y-4">
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3">
              <div className="flex items-center gap-3.5">
                <div className="w-14 h-14 rounded-2xl bg-[#2E7D32] text-white flex items-center justify-center font-bold text-lg">
                  NS
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    {user?.name || 'Prof. Neha Sharma'}
                  </h2>
                  <p className="text-xs font-medium text-slate-500">
                    Trainer ID: <span className="text-slate-800">{user?.instituteId || 'RW-TRN-104'}</span>
                  </p>
                  <p className="text-xs font-medium text-[#2E7D32]">
                    Senior Faculty • AI &amp; Performance Marketing
                  </p>
                </div>
              </div>
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-500">Live Authority</span>
                <span className="font-bold text-[#2E7D32]">Full Broadcast &amp; Timetable Editor</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onLogout}
              className="w-full py-3.5 rounded-xl font-semibold text-sm text-white bg-gradient-to-r from-[#F15A24] to-[#FF7043] shadow-md hover:opacity-95 transition"
            >
              Sign Out of Trainer Studio
            </button>
          </div>
        ) : activeTab === 'notes' ? (
          /* ===================================================================== */
          /* TRAINER CLASS NOTES UPLOAD & MANAGEMENT SECTION                       */
          /* ===================================================================== */
          <div className="space-y-4">
            {/* Upload New Note Form Card */}
            <form
              onSubmit={handleUploadNote}
              className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-3"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <span>📚</span> Upload Class Notes for Students
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Students can download uploaded notes anytime to their phone
                  </p>
                </div>
                <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-[#2E7D32] text-[10px] font-bold">
                  Instant Sync
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Note Title *
                </label>
                <input
                  type="text"
                  required
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="e.g. Meta Ads Retargeting Funnel Notes"
                  className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2E7D32]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Subject / Module
                </label>
                <select
                  value={noteSubject}
                  onChange={(e) => setNoteSubject(e.target.value)}
                  className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 bg-slate-50 font-medium"
                >
                  <option value="Generative AI & Prompting">Generative AI &amp; Prompting</option>
                  <option value="Performance Marketing">Performance Marketing (Meta &amp; Google Ads)</option>
                  <option value="SEO & Content Marketing">SEO &amp; Content Marketing</option>
                  <option value="Social Media & Analytics">Social Media &amp; Analytics</option>
                </select>
              </div>

              {/* Attach PDF / Doc / Image / TXT File from Device */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Attach Note File (PDF, Doc, Image, or Text)
                </label>
                <label className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl border-2 border-dashed border-emerald-300 bg-emerald-50/50 cursor-pointer hover:bg-emerald-50 transition">
                  <div className="flex items-center gap-2 truncate">
                    <span className="text-base">📎</span>
                    <div className="truncate">
                      <div className="text-xs font-bold text-[#2E7D32] truncate">
                        {selectedFile ? selectedFile.name : 'Choose File from Device Storage'}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {selectedFile
                          ? `Size: ${selectedFile.size} • Ready to upload`
                          : 'Supports PDF, Word, Images, Slides & Text'}
                      </div>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-[#2E7D32] text-white text-[10px] font-bold shrink-0">
                    Browse
                  </span>
                  <input
                    type="file"
                    accept="*/*"
                    onChange={handleNoteFileChange}
                    className="hidden"
                  />
                </label>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Study Notes Summary / Key Points
                </label>
                <textarea
                  rows={3}
                  value={noteDescription}
                  onChange={(e) => setNoteDescription(e.target.value)}
                  placeholder="Write summary or full study notes text here..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2E7D32]"
                />
              </div>

              <button
                type="submit"
                disabled={uploadingNote}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-[#2E7D32] to-[#43A047] text-white text-xs font-bold shadow-md hover:opacity-95 transition flex items-center justify-center gap-1.5"
              >
                <span>{uploadingNote ? 'Uploading Notes...' : '⬆️ Upload & Publish Notes to Students'}</span>
              </button>
            </form>

            {/* Uploaded Notes List */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">
                  Published Batch Notes ({notesList.length})
                </span>
                <span className="text-[10px] font-semibold text-slate-500">
                  Available to all students
                </span>
              </div>

              {notesList.map((note) => (
                <div
                  key={note.noteId}
                  className="bg-white rounded-2xl p-3.5 border border-slate-200/90 shadow-sm space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-[#2E7D32] text-[10px] font-bold">
                      {note.subject}
                    </span>
                    <span className="text-[10px] text-slate-400 font-medium">
                      {note.uploadedDate} • {note.fileSize || '18 KB'}
                    </span>
                  </div>

                  <div>
                    <h4 className="text-xs font-bold text-slate-900 leading-snug">
                      {note.title}
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                      {note.description}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-slate-500 font-medium truncate">
                      📄 {note.fileName} ({note.downloadsCount || 0} downloads)
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteNote(note.noteId)}
                      className="px-2.5 py-1 rounded-lg bg-red-50 text-red-600 text-[10px] font-bold hover:bg-red-100 shrink-0"
                    >
                      🗑️ Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <>
            {/* 2. LIVE STUDIO / START LIVE ACTION CARD */}
            <div
              className={`rounded-2xl p-4 text-white shadow-lg space-y-3 transition-all ${
                isBroadcasting
                  ? 'bg-gradient-to-br from-red-700 via-red-600 to-rose-700 shadow-red-600/30'
                  : 'bg-gradient-to-br from-[#1b5e20] via-[#2E7D32] to-[#388e3c] shadow-green-700/20'
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wide flex items-center gap-1 ${
                    isBroadcasting ? 'bg-white text-red-700 animate-pulse' : 'bg-white/20 text-white'
                  }`}
                >
                  {isBroadcasting ? '● BROADCASTING LIVE' : '● STUDIO READY'}
                </span>
                <span className="text-[11px] text-emerald-100 font-medium">
                  {liveSession?.batch || 'Batch 2026-A1'}
                </span>
              </div>

              <div>
                <h3 className="text-[15px] font-bold leading-snug">
                  {liveSession?.title || 'AI Prompt Engineering & Meta Ads Scaling'}
                </h3>
                <p className="text-[11px] text-emerald-100 mt-1">
                  Slot: {liveSession?.timeSlot || 'Today, 12:00 PM – 01:30 PM'} •{' '}
                  {isBroadcasting ? '28 Students Connected' : '28 Enrolled'}
                </p>
              </div>

              {/* Action Buttons */}
              <div className="space-y-2 pt-1">
                {isBroadcasting && (
                  <button
                    type="button"
                    onClick={() => onStartLive && onStartLive(liveSession)}
                    className="w-full py-2.5 rounded-xl bg-white text-red-700 text-xs font-bold shadow-md hover:bg-neutral-100 transition flex items-center justify-center gap-1.5"
                  >
                    <span>📺 Enter Live Class Room →</span>
                  </button>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleToggleBroadcast}
                    className={`py-2.5 px-3 rounded-xl text-xs font-bold shadow-md hover:opacity-95 transition flex items-center justify-center gap-1.5 ${
                      isBroadcasting
                        ? 'bg-neutral-900 text-white'
                        : 'bg-gradient-to-r from-[#F15A24] to-[#FF7043] text-white'
                    }`}
                  >
                    <span>{isBroadcasting ? '⏹ End Broadcast' : '📹 Start Live Class'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openReschedule(liveSession)}
                    className="py-2.5 px-3 rounded-xl bg-white/15 border border-white/25 text-white text-xs font-semibold hover:bg-white/25 transition flex items-center justify-center gap-1"
                  >
                    <span>⏱ Change Timing</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Quick Metrics */}
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="bg-white p-2.5 rounded-2xl border border-slate-200 shadow-sm">
                <div className="text-[10px] text-slate-500 font-medium">Assigned Today</div>
                <div className="text-sm font-bold text-slate-900 mt-0.5">2 Classes</div>
              </div>
              <div className="bg-white p-2.5 rounded-2xl border border-slate-200 shadow-sm">
                <div className="text-[10px] text-slate-500 font-medium">Students Online</div>
                <div className="text-sm font-bold text-[#0066FF] mt-0.5">32 Active</div>
              </div>
              <div className="bg-white p-2.5 rounded-2xl border border-slate-200 shadow-sm">
                <div className="text-[10px] text-slate-500 font-medium">Avg Attendance</div>
                <div className="text-sm font-bold text-[#2E7D32] mt-0.5">96%</div>
              </div>
            </div>

            {/* 3. NEXT SCHEDULED SESSIONS WITH RESCHEDULE AUTHORITY */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[14px] font-bold text-slate-800">
                  Your Next Sessions ({upcomingSessions.length})
                </span>
                <span className="text-[10px] font-bold text-[#2E7D32]">
                  ✓ Authority to Reschedule
                </span>
              </div>

              <div className="space-y-2.5">
                {upcomingSessions.map((session) => (
                  <div
                    key={session.sessionId}
                    className="bg-white rounded-2xl p-3.5 border border-slate-200/90 shadow-sm space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          session.dayCategory === 'today'
                            ? 'bg-[#FFC107]/25 text-amber-900'
                            : 'bg-blue-50 text-[#0066FF]'
                        }`}
                      >
                        {session.countdownBadge || 'Scheduled'}
                      </span>
                      <span className="text-[11px] font-semibold text-[#0066FF]">
                        {session.timeSlot}
                      </span>
                    </div>

                    <div>
                      <div className="text-[13px] font-bold text-slate-900 leading-snug">
                        {session.title}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Batch: {session.batch || 'AI & Digital Marketing'} • Room: {session.roomCode}
                      </div>
                    </div>

                    {/* Trainer Action Strip */}
                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setLiveSession(session);
                          setIsBroadcasting(true);
                          if (onStartLive) onStartLive(session);
                        }}
                        className="text-xs font-semibold text-[#2E7D32] hover:underline flex items-center gap-1"
                      >
                        ▶ Go Live Early
                      </button>

                      <button
                        type="button"
                        onClick={() => openReschedule(session)}
                        className="px-3 py-1.5 rounded-xl border border-blue-200 bg-blue-50 text-[11px] font-bold text-[#0066FF] hover:bg-blue-100 transition flex items-center gap-1"
                      >
                        <span>🔄</span>
                        <span>Reschedule Time</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>

      {/* 4. Bottom Trainer Tabs (4 Tabs: Live Studio, Class Notes, Add Session, Profile) */}
      <div className="bg-white border-t border-slate-200 px-3 py-2.5 grid grid-cols-4 text-center text-[11px] font-semibold sticky bottom-0 z-20">
        <button
          type="button"
          onClick={() => setActiveTab('studio')}
          className={`flex flex-col items-center gap-0.5 ${
            activeTab === 'studio' ? 'text-[#2E7D32]' : 'text-slate-400'
          }`}
        >
          <span className="text-base">🎙️</span>
          <span>Live Studio</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('notes')}
          className={`flex flex-col items-center gap-0.5 ${
            activeTab === 'notes' ? 'text-[#2E7D32]' : 'text-slate-400'
          }`}
        >
          <span className="text-base">📚</span>
          <span>Class Notes</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('studio');
            setShowCreateModal(true);
          }}
          className="flex flex-col items-center gap-0.5 text-slate-400"
        >
          <span className="text-base">➕</span>
          <span>Add Session</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('profile')}
          className={`flex flex-col items-center gap-0.5 ${
            activeTab === 'profile' ? 'text-[#2E7D32]' : 'text-slate-400'
          }`}
        >
          <span className="text-base">👤</span>
          <span>Profile</span>
        </button>
      </div>

      {/* RESCHEDULE MODAL BOTTOM SHEET */}
      {rescheduleTarget && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-30 flex items-end justify-center">
          <div className="bg-white w-full max-w-sm rounded-t-3xl p-5 space-y-4 shadow-2xl animate-fade-in max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-1 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <span>⏱</span> Reschedule Class Timing
              </h3>
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="text-slate-400 hover:text-slate-700 text-sm font-bold p-1"
              >
                ✕
              </button>
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1">
              <div className="text-[11px] text-slate-500 font-medium">Session to Reschedule</div>
              <div className="text-xs font-bold text-slate-800">{rescheduleTarget.title}</div>
              <div className="text-[11px] text-slate-500">
                Current Time: <span className="font-semibold text-[#0066FF]">{rescheduleTarget.timeSlot}</span>
              </div>
            </div>

            {/* Quick Slot Options */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700">Select New Time Slot</label>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {[
                  'Today • 03:00 PM – 04:30 PM',
                  'Today • 05:00 PM – 06:30 PM',
                  'Tomorrow • 10:00 AM – 11:30 AM',
                  'Tomorrow • 03:30 PM – 05:00 PM',
                ].map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => {
                      setSelectedSlot(slot);
                      setCustomSlot('');
                    }}
                    className={`p-2.5 rounded-xl border text-left font-semibold text-[11px] transition ${
                      selectedSlot === slot && !customSlot
                        ? 'border-[#2E7D32] bg-emerald-50 text-[#2E7D32]'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    {slot}
                  </button>
                ))}
              </div>
            </div>

            {/* Custom Time Slot */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Or Type Custom Timing
              </label>
              <input
                type="text"
                value={customSlot}
                onChange={(e) => setCustomSlot(e.target.value)}
                placeholder="e.g. Today • 06:00 PM – 07:30 PM"
                className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2E7D32]"
              />
            </div>

            {/* Notice / Reason */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Student Notice / Reason
              </label>
              <input
                type="text"
                value={rescheduleReason}
                onChange={(e) => setRescheduleReason(e.target.value)}
                className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2E7D32]"
              />
            </div>

            <button
              type="button"
              onClick={handleConfirmReschedule}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-[#2E7D32] to-[#43A047] text-white text-xs font-bold shadow-md hover:opacity-95 transition"
            >
              Confirm &amp; Update Student Timetables
            </button>
          </div>
        </div>
      )}

      {/* CREATE NEW CLASS MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-30 flex items-end justify-center">
          <form
            onSubmit={handleCreateSession}
            className="bg-white w-full max-w-sm rounded-t-3xl p-5 space-y-3.5 shadow-2xl animate-fade-in"
          >
            <div className="flex items-center justify-between pb-1 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <span>➕</span> Schedule New Class Session
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="text-slate-400 hover:text-slate-700 text-sm font-bold p-1"
              >
                ✕
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Session Topic Title</label>
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. Meta Performance Max Ads & ROI"
                className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2E7D32]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Day</label>
                <select
                  value={newDay}
                  onChange={(e) => setNewDay(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-slate-50 font-medium"
                >
                  <option value="today">Today</option>
                  <option value="tomorrow">Tomorrow</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Time Slot</label>
                <input
                  type="text"
                  required
                  value={newTime}
                  onChange={(e) => setNewTime(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-slate-50 font-medium"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-[#2E7D32] to-[#43A047] text-white text-xs font-bold shadow-md hover:opacity-95 transition"
            >
              Publish to Student Timetable
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
