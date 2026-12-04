import React, { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import { getInitialApiBase, resolveWorkingApiBase } from '../apiConfig.js';
import {
  FiVideo,
  FiRadio,
  FiBookOpen,
  FiFileText,
  FiPaperclip,
  FiUploadCloud,
  FiTrash2,
  FiPlus,
  FiClock,
  FiRefreshCw,
  FiCalendar,
  FiUser,
  FiLogOut,
  FiX,
  FiCheck,
  FiSquare,
  FiCheckCircle,
  FiPlay,
  FiMenu,
  FiHome,
  FiMoreHorizontal,
  FiChevronDown,
  FiArrowUpRight,
  FiCamera,
  FiEdit3,
  FiZap,
  FiAward,
  FiStar,
  FiSparkles,
  FiBell,
  FiMessageSquare,
} from './icons.jsx';

const FACULTY_TRAINERS = [
  {
    trainerId: 'RW-TRN-104',
    name: 'Prof. Neha Sharma',
    displayName: 'Prof. Neha',
    role: 'Senior Faculty • AI & Growth Marketing',
    shortRole: 'AI & Meta Ads',
    avatar: '/assets/trainer_avatar.jpg',
    todayCount: 2,
    nextTime: '12:00 PM (Live) & 05:00 PM',
    tagColor: 'text-[#2F80ED] bg-blue-50',
    dotColor: 'bg-[#2F80ED]',
  },
  {
    trainerId: 'RW-TRN-105',
    name: 'Rajesh Verma',
    displayName: 'Rajesh Verma',
    role: 'Lead Faculty • Performance & Search Ads',
    shortRole: 'Google PPC Ads',
    avatar: '/assets/featured_course_girl.jpg',
    todayCount: 1,
    nextTime: 'Today • 02:30 PM',
    tagColor: 'text-emerald-600 bg-emerald-50',
    dotColor: 'bg-emerald-500',
  },
  {
    trainerId: 'RW-TRN-108',
    name: 'Vikram Mehta',
    displayName: 'Vikram Mehta',
    role: 'Senior Faculty • SEO & Organic Growth',
    shortRole: 'SEO & Analytics',
    avatar: '/assets/avatar_boy.png',
    todayCount: 0,
    nextTime: 'Tomorrow • 11:00 AM',
    tagColor: 'text-amber-600 bg-amber-50',
    dotColor: 'bg-amber-500',
  },
];

const INITIAL_LIVE_SESSION = {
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
  startedAgo: 'Streaming now',
  joinedCount: 28,
  roomCode: 'RW-AI-101',
  avatar: '/assets/clear_mentor_banner.jpg',
};

const INITIAL_UPCOMING_SESSIONS = [
  {
    sessionId: 'SES-UP-101',
    title: 'Meta Performance Max Ads',
    trainerName: 'Prof. Neha Sharma',
    trainerId: 'RW-TRN-104',
    trainerAvatar: '/assets/trainer_avatar.jpg',
    batch: 'AI & Digital Marketing • Batch 2026-A1',
    domain: 'Marketing',
    dayCategory: 'today',
    timeSlot: 'Today • 05:00 PM – 06:30 PM',
    countdownBadge: 'Today • 05:00 PM',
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
    dayCategory: 'today',
    timeSlot: 'Today • 02:30 PM – 04:00 PM',
    countdownBadge: 'Starts in 2h',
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
    dayCategory: 'tomorrow',
    timeSlot: 'Tomorrow • 11:00 AM – 12:30 PM',
    countdownBadge: 'Tomorrow • 11:00 AM',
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
    dayCategory: 'tomorrow',
    timeSlot: 'Tomorrow • 04:00 PM – 05:30 PM',
    countdownBadge: 'Tomorrow • 04:00 PM',
    roomCode: 'RW-SEO-104',
    avatar: '/assets/avatar_boy.png',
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
      'On-page SEO checklist, Core Web Vitals optimization, schema markup, and AI search engine ranking factors.',
    subject: 'SEO & Content Marketing',
    trainerName: 'Vikram Mehta',
    fileName: 'RizeWorld_SEO_Audit_Checklist.txt',
    fileSize: '15 KB',
    uploadedDate: '2 days ago',
    downloadsCount: 19,
  },
];

const TRAINER_AVATAR_OPTIONS = [
  { id: 'tr-1', url: '/assets/trainer_avatar.jpg', label: 'Prof. Neha Sharma' },
  { id: 'tr-2', url: '/assets/art_digital_marketing_3d.png', label: '3D Growth Specialist' },
  { id: 'tr-3', url: '/assets/student_girl_hero.png', label: 'Faculty Scholar' },
  { id: 'tr-4', url: '/assets/featured_course_girl.jpg', label: 'Senior Mentor' },
];

const QUICK_TIME_PRESETS = ['09:00', '10:00', '11:00', '12:00', '14:30', '16:00', '17:00', '18:30'];

const to24h = (timeStr, fallback = '10:00') => {
  if (!timeStr) return fallback;
  const m = String(timeStr).trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!m) return fallback;
  let h = parseInt(m[1], 10);
  const min = m[2];
  const meridiem = m[3]?.toUpperCase();
  if (meridiem === 'PM' && h < 12) h += 12;
  if (meridiem === 'AM' && h === 12) h = 0;
  return `${String(h).padStart(2, '0')}:${min}`;
};

const to12h = (hhmm) => {
  if (!hhmm || !hhmm.includes(':')) return '10:00 AM';
  const [rawH, rawM] = hhmm.split(':');
  let h = parseInt(rawH, 10);
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${String(h).padStart(2, '0')}:${rawM} ${ampm}`;
};

const addMinutesTo24h = (hhmm, addMins = 90) => {
  const [rawH, rawM] = (hhmm || '10:00').split(':').map((n) => parseInt(n, 10));
  const total = ((rawH * 60 + rawM + addMins) % 1440 + 1440) % 1440;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

const diffMinutes24h = (startHHMM, endHHMM) => {
  const [sh, sm] = (startHHMM || '10:00').split(':').map((n) => parseInt(n, 10));
  const [eh, em] = (endHHMM || '11:30').split(':').map((n) => parseInt(n, 10));
  const diff = eh * 60 + em - (sh * 60 + sm);
  return diff > 15 && diff <= 360 ? diff : 90;
};

const parseSessionDayAndTimes = (ses) => {
  const raw = ses?.timeSlot || '';
  const parts = raw.split('•');
  const day = parts[0]?.trim() || (ses?.dayCategory === 'tomorrow' ? 'Tomorrow' : 'Today');
  const timeRange = (parts[1] || raw).trim();
  const rangeParts = timeRange.split(/[–-]/);
  const startTime = to24h(rangeParts[0]?.trim(), '10:00');
  const endTime = rangeParts[1] ? to24h(rangeParts[1].trim(), addMinutesTo24h(startTime, 90)) : addMinutesTo24h(startTime, 90);
  return { day, startTime, endTime };
};

const buildFormattedTimeSlot = (day, startTime, endTime) => {
  const cleanDay = day || 'Today';
  const startLabel = to12h(startTime);
  const endLabel = to12h(endTime);
  return {
    timeSlot: `${cleanDay} • ${startLabel} – ${endLabel}`,
    countdownBadge: `${cleanDay} • ${startLabel}`,
    dayCategory: cleanDay.toLowerCase() === 'tomorrow' ? 'tomorrow' : 'today',
  };
};

export default function TrainerDashboard({ user, onLogout, onStartLive }) {
  const [liveSession, setLiveSession] = useState(INITIAL_LIVE_SESSION);
  const [upcomingSessions, setUpcomingSessions] = useState(() => {
    try {
      const saved = localStorage.getItem('rizeworld_trainer_upcoming_sessions');
      if (saved) return JSON.parse(saved);
    } catch (e) { }
    return INITIAL_UPCOMING_SESSIONS;
  });
  const [activeNav, setActiveNav] = useState('studio'); // 'studio' | 'notes' | 'schedule' | 'profile'
  const [toastMsg, setToastMsg] = useState('');
  const [raisedHands, setRaisedHands] = useState({});
  const [isBroadcasting, setIsBroadcasting] = useState(true);
  const [selectedFilterTab, setSelectedFilterTab] = useState('All');
  const [selectedFacultyFilter, setSelectedFacultyFilter] = useState('all'); // 'all' | 'RW-TRN-104' | 'RW-TRN-105' | 'RW-TRN-108'
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [scheduleForm, setScheduleForm] = useState({
    title: '',
    trainerId: 'RW-TRN-104',
    trainerName: 'Prof. Neha Sharma',
    trainerAvatar: '/assets/trainer_avatar.jpg',
    day: 'Today',
    startTime: '17:00',
    endTime: '18:30',
    domain: 'Marketing',
  });
  const [rescheduleModalSession, setRescheduleModalSession] = useState(null);
  const [rescheduleForm, setRescheduleForm] = useState({
    day: 'Today',
    startTime: '10:00',
    endTime: '11:30',
  });

  const getTrainerIdForSession = (ses) => {
    if (ses.trainerId) return ses.trainerId;
    if (ses.trainerName?.includes('Rajesh')) return 'RW-TRN-105';
    if (ses.trainerName?.includes('Vikram')) return 'RW-TRN-108';
    return 'RW-TRN-104';
  };

  const filteredUpcomingSessions = upcomingSessions.filter((ses) => {
    if (selectedFilterTab === 'Today' && ses.dayCategory !== 'today') return false;
    if (selectedFilterTab === 'Tomorrow' && ses.dayCategory !== 'tomorrow') return false;
    return true;
  });

  const allTimetableSessions = [
    ...(liveSession ? [liveSession] : []),
    ...upcomingSessions,
  ].filter((ses) => {
    if (selectedFacultyFilter === 'all') return true;
    return getTrainerIdForSession(ses) === selectedFacultyFilter;
  });

  // Trainer Profile State (Persisted in localStorage)
  const [trainerProfile, setTrainerProfile] = useState(() => {
    try {
      const saved = localStorage.getItem('rizeworld_trainer_profile');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.avatarUrl?.startsWith('data:image')) {
          parsed.avatarUrl = '/assets/trainer_avatar.jpg';
        }
        return parsed;
      }
    } catch (e) { }
    return {
      name: user?.name || 'Prof. Neha Sharma',
      avatarUrl: '/assets/trainer_avatar.jpg',
      designation: 'Senior Faculty • AI & Growth Marketing',
      instituteId: user?.instituteId || 'RW-TRN-104',
      rating: '4.9 ★',
      hoursTaught: '120+',
      satisfaction: 96,
      studentsCount: '1,450+',
      rank: '#1',
      phone: '+91 98765 01234',
      email: 'neha.sharma@faculty.rizeworld.in',
    };
  });

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    name: trainerProfile.name,
    designation: trainerProfile.designation,
    phone: trainerProfile.phone,
    avatarUrl: trainerProfile.avatarUrl,
  });

  const handleOpenEditModal = () => {
    setEditForm({
      name: trainerProfile.name,
      designation: trainerProfile.designation,
      phone: trainerProfile.phone,
      avatarUrl: trainerProfile.avatarUrl,
    });
    setIsEditModalOpen(true);
  };

  const handleSaveProfile = (e) => {
    e?.preventDefault();
    const updated = {
      ...trainerProfile,
      name: editForm.name.trim() || trainerProfile.name,
      designation: editForm.designation.trim() || trainerProfile.designation,
      phone: editForm.phone.trim() || trainerProfile.phone,
      avatarUrl: editForm.avatarUrl || trainerProfile.avatarUrl,
    };
    setTrainerProfile(updated);
    try {
      localStorage.setItem('rizeworld_trainer_profile', JSON.stringify(updated));
    } catch (err) { }
    setIsEditModalOpen(false);
    showToast('Trainer profile updated successfully!');
  };

  const openRescheduleModal = (ses) => {
    const parsed = parseSessionDayAndTimes(ses);
    setRescheduleModalSession(ses);
    setRescheduleForm(parsed);
  };

  const handleSaveRescheduledTime = async (e) => {
    e?.preventDefault();
    if (!rescheduleModalSession) return;
    const { timeSlot, countdownBadge, dayCategory } = buildFormattedTimeSlot(
      rescheduleForm.day,
      rescheduleForm.startTime,
      rescheduleForm.endTime
    );
    const targetId = rescheduleModalSession.sessionId;

    if (liveSession && liveSession.sessionId === targetId) {
      setLiveSession((prev) => (prev ? { ...prev, timeSlot, dayCategory } : prev));
    } else {
      const updatedList = upcomingSessions.map((s) =>
        s.sessionId === targetId ? { ...s, timeSlot, countdownBadge, dayCategory } : s
      );
      setUpcomingSessions(updatedList);
      try {
        localStorage.setItem('rizeworld_trainer_upcoming_sessions', JSON.stringify(updatedList));
      } catch (err) {}
    }

    try {
      await fetch(`${apiBase}/api/sessions/${targetId}/reschedule`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ timeSlot, dayCategory, countdownBadge }),
      });
    } catch (err) {}

    setRescheduleModalSession(null);
    showToast(`Class time updated to ${timeSlot}`);
  };

  const handlePublishSchedule = (e) => {
    e?.preventDefault();
    if (!scheduleForm.title.trim()) {
      showToast('Please enter session topic title!');
      return;
    }

    const { timeSlot, countdownBadge, dayCategory } = buildFormattedTimeSlot(
      scheduleForm.day,
      scheduleForm.startTime,
      scheduleForm.endTime
    );

    const newSession = {
      sessionId: `SES-SCH-${Date.now()}`,
      title: scheduleForm.title.trim(),
      trainerId: scheduleForm.trainerId || 'RW-TRN-104',
      trainerName: scheduleForm.trainerName || 'Prof. Neha Sharma',
      trainerAvatar: scheduleForm.trainerAvatar || '/assets/trainer_avatar.jpg',
      batch: 'AI & Digital Marketing • Batch 2026-A1',
      domain: scheduleForm.domain || 'Marketing',
      dayCategory,
      timeSlot,
      countdownBadge,
      roomCode: `RW-LIVE-${Math.floor(100 + Math.random() * 900)}`,
      avatar: scheduleForm.trainerAvatar || '/assets/featured_course_girl.jpg',
    };

    const updated = [newSession, ...upcomingSessions];
    setUpcomingSessions(updated);
    try {
      localStorage.setItem('rizeworld_trainer_upcoming_sessions', JSON.stringify(updated));
    } catch (err) { }
    try {
      fetch(`${apiBase}/api/sessions/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newSession),
      });
    } catch (e) { }

    setIsScheduleModalOpen(false);
    setScheduleForm({
      title: '',
      trainerId: 'RW-TRN-104',
      trainerName: 'Prof. Neha Sharma',
      trainerAvatar: '/assets/trainer_avatar.jpg',
      day: 'Today',
      startTime: '17:00',
      endTime: '18:30',
      domain: 'Marketing',
    });
    setActiveNav('schedule');
    showToast(`Class scheduled for ${timeSlot}`);
  };

  const handleCustomImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        setEditForm((prev) => ({ ...prev, avatarUrl: event.target.result }));
      };
      reader.readAsDataURL(file);
    }
  };

  // Notes state
  const [notesList, setNotesList] = useState(INITIAL_NOTES);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteSubject, setNoteSubject] = useState('AI & Digital Marketing');
  const [noteDescription, setNoteDescription] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadingNote, setUploadingNote] = useState(false);

  const [apiBase, setApiBase] = useState(getInitialApiBase());
  const [pendingJoinRequests, setPendingJoinRequests] = useState([]);
  const [questionBanner, setQuestionBanner] = useState(null);
  const questionBannerTimerRef = useRef(null);
  const socketRef = useRef(null);

  const showQuestionBanner = (msg) => {
    if (!msg || !msg.text) return;
    if (questionBannerTimerRef.current) clearTimeout(questionBannerTimerRef.current);
    setQuestionBanner({
      id: msg.id || `q-${Date.now()}`,
      sender: msg.sender || msg.studentName || 'Student',
      studentId: msg.studentId,
      text: msg.text,
      timestamp: msg.timestamp || 'Just now',
    });
    questionBannerTimerRef.current = setTimeout(() => {
      setQuestionBanner(null);
    }, 2800);
  };

  useEffect(() => {
    resolveWorkingApiBase().then((host) => setApiBase(host));
  }, []);

  // Real-time Socket.IO and REST Polling for Incoming Student Join Requests
  useEffect(() => {
    if (!apiBase) return;

    const socket = io(apiBase, {
      transports: ['polling', 'websocket'],
      reconnectionAttempts: 5,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      socket.emit('join_class', {
        roomId: 'SES-LIVE-101',
        user: {
          instituteId: user?.instituteId || 'RW-TRN-104',
          name: user?.name || 'Prof. Neha Sharma',
          role: 'trainer',
        },
      });
    });

    socket.on('join_requests_updated', (requests) => {
      if (Array.isArray(requests)) {
        setPendingJoinRequests(requests);
      }
    });

    socket.on('raised_hands_updated', (list) => {
      if (!Array.isArray(list)) return;
      const map = {};
      list.forEach((h) => {
        if (h && h.studentId) {
          map[h.studentId] = { studentId: h.studentId, name: h.name || 'Student' };
        }
      });
      setRaisedHands(map);
    });

    socket.on('student_hand_raise', ({ studentId, name, handRaised }) => {
      const sName = name || 'Student';
      setRaisedHands((prev) => {
        const copy = { ...prev };
        if (handRaised) {
          copy[studentId] = { studentId, name: sName };
          showToast(`✋ ${sName} has a query in Live Class!`);
        } else {
          delete copy[studentId];
        }
        return copy;
      });
    });

    socket.on('trainer_received_question', (msg) => {
      if (msg && msg.fromRole !== 'trainer') {
        showQuestionBanner(msg);
      }
    });

    // Also poll every 2.5 seconds for guaranteed delivery across networks
    const fetchRequests = async () => {
      try {
        const res = await fetch(`${apiBase}/api/sessions/SES-LIVE-101/join-requests`);
        if (res.ok) {
          const data = await res.json();
          if (data.success && Array.isArray(data.pendingRequests)) {
            setPendingJoinRequests(data.pendingRequests);
          }
        }
      } catch (err) {}
      try {
        const resH = await fetch(`${apiBase}/api/sessions/SES-LIVE-101/hand-raises`);
        if (resH.ok) {
          const dataH = await resH.json();
          if (dataH.success && Array.isArray(dataH.raisedHands)) {
            const map = {};
            dataH.raisedHands.forEach((h) => {
              if (h && h.studentId) {
                map[h.studentId] = { studentId: h.studentId, name: h.name || 'Student' };
              }
            });
            setRaisedHands(map);
          }
        }
      } catch (err) {}
    };

    fetchRequests();
    const interval = setInterval(fetchRequests, 2500);

    return () => {
      clearInterval(interval);
      if (questionBannerTimerRef.current) clearTimeout(questionBannerTimerRef.current);
      socket.disconnect();
    };
  }, [apiBase, user]);

  const handleAdmitStudent = async (studentReq, approved = true) => {
    const studentId = studentReq.instituteId || studentReq;
    const studentName = studentReq.name || studentId;
    const reqRoomId = studentReq.roomId || studentReq.sessionId || 'SES-LIVE-101';
    setPendingJoinRequests((prev) => prev.filter((r) => (r.instituteId || r) !== studentId));
    showToast(approved ? `Admitted ${studentName} into Live Class!` : `Declined request.`);

    if (socketRef.current) {
      socketRef.current.emit('trainer_respond_join', {
        roomId: reqRoomId,
        studentId,
        approved,
      });
    }

    try {
      await fetch(`${apiBase}/api/sessions/${reqRoomId}/respond-join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentId, approved }),
      });
    } catch (e) {}
  };

  useEffect(() => {
    async function fetchSessions() {
      try {
        const res = await fetch(`${apiBase}/api/sessions`);
        const data = await res.json();
        if (res.ok && data.success) {
          if (data.liveSession) {
            setLiveSession(data.liveSession);
          }
          if (data.upcomingSessions && Array.isArray(data.upcomingSessions) && data.upcomingSessions.length > 0) {
            setUpcomingSessions(data.upcomingSessions);
          }
        }
      } catch (err) { }
    }
    fetchSessions();
  }, [apiBase]);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 4000);
  };

  const handleToggleBroadcast = async () => {
    const nextState = !isBroadcasting;
    setIsBroadcasting(nextState);

    const targetId = liveSession?.sessionId || 'SES-LIVE-101';
    try {
      await fetch(`${apiBase}/api/sessions/${targetId}/toggle-live`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ startLive: nextState }),
      });
    } catch (e) { }

    if (nextState) {
      showToast('You are now LIVE! Students can join your room.');
      if (onStartLive) {
        onStartLive(liveSession || {
          sessionId: 'SES-LIVE-101',
          title: 'AI Prompt Engineering & Meta Ads Scaling',
          batch: 'AI & Digital Marketing • Batch 2026-A1',
        });
      }
    } else {
      showToast('Broadcast ended.');
    }
  };

  const handleUploadNote = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!noteTitle.trim()) {
      showToast('Please enter a note title.');
      return;
    }

    setUploadingNote(true);
    const newNote = {
      noteId: `NOTE-${Date.now().toString().slice(-4)}`,
      title: noteTitle.trim(),
      subject: noteSubject,
      description: noteDescription.trim() || 'Uploaded by Faculty.',
      trainerName: user?.name || 'Prof. Neha Sharma',
      fileName: selectedFile?.name || `${noteTitle.trim()}_Notes.txt`,
      fileSize: selectedFile?.size || '16 KB',
      uploadedDate: 'Just now',
      downloadsCount: 0,
    };

    setNotesList((prev) => [newNote, ...prev]);
    setUploadingNote(false);
    setNoteTitle('');
    setNoteDescription('');
    setSelectedFile(null);
    showToast('Notes published for students!');
  };

  const handleDeleteNote = (noteId) => {
    setNotesList((prev) => prev.filter((n) => n.noteId !== noteId));
    showToast('Note deleted.');
  };

  const getInitials = (name = 'Neha Sharma') => {
    const parts = name.trim().split(' ');
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return name.slice(0, 2).toUpperCase();
  };

  return (
    <div
      className="flex-1 flex flex-col bg-[#F7F8FA] h-full overflow-hidden select-none relative"
      style={{ fontFamily: "'Poppins', 'Plus Jakarta Sans', sans-serif" }}
    >
      {/* Top Bar (Exact Match to User Reference Image) */}
      <div className="px-5 pt-3 pb-2 flex items-center justify-between shrink-0 z-20">
        {activeNav === 'profile' ? (
          <div className="w-full flex items-center justify-between">
            <button
              type="button"
              onClick={() => setActiveNav('studio')}
              className="w-11 h-11 rounded-full bg-white shadow-sm border border-slate-200/60 flex items-center justify-center text-slate-800 active:scale-95 transition-transform cursor-pointer"
              title="Back to Studio"
            >
              <FiMenu size={20} />
            </button>
            <h3 className="text-sm font-black text-slate-900 tracking-tight">Trainer Profile</h3>
            <div className="w-11" />
          </div>
        ) : (
          <div className="w-full flex items-center justify-between">
            {/* Left: Official Institute Logo */}
            <div className="flex items-center gap-2">
              <img
                src="/assets/rizeworld_logo.png"
                alt="RizeWorld Institute"
                className="h-10 w-auto object-contain"
              />
            </div>

            {/* Right: Circular Bell Notification + Profile Avatar */}
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => showToast('All notifications are up to date! 🔔')}
                className="w-10 h-10 rounded-full bg-white shadow-xs border border-slate-200/70 flex items-center justify-center text-slate-700 relative active:scale-95 transition-transform cursor-pointer"
                title="Notifications"
              >
                <FiBell size={17} />
                {pendingJoinRequests.length > 0 ? (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center animate-bounce shadow">
                    {pendingJoinRequests.length}
                  </span>
                ) : (
                  <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveNav('profile')}
                className="w-10 h-10 rounded-full overflow-hidden border-2 border-white shadow-xs ring-2 ring-slate-100 shrink-0 active:scale-95 transition-transform cursor-pointer"
                title="Trainer Profile"
              >
                <img
                  src={trainerProfile.avatarUrl || '/assets/trainer_avatar.jpg'}
                  alt={trainerProfile.name}
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    e.target.src = '/assets/trainer_avatar.jpg';
                  }}
                />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Floating 2.8s Student Ask-Trainer Alert Banner (Shown across ALL Trainer Dashboard Screens) */}
      {questionBanner && (
        <div
          onClick={() => {
            setQuestionBanner(null);
            if (onStartLive) {
              onStartLive({
                ...(liveSession || {
                  sessionId: 'SES-LIVE-101',
                  title: 'AI Prompt Engineering & Meta Ads Scaling',
                  batch: 'AI & Digital Marketing • Batch 2026-A1',
                }),
                openQaTab: true,
                selectedStudentId: questionBanner.studentId,
              });
            }
          }}
          className="fixed top-3 left-1/2 -translate-x-1/2 z-[70] w-[calc(100%-24px)] max-w-md bg-slate-900/95 backdrop-blur-md text-white rounded-2xl px-3.5 py-2.5 shadow-2xl border border-amber-400/40 flex items-center gap-3 cursor-pointer"
        >
          <div className="w-9 h-9 rounded-full bg-[#1A73E8] text-white font-black text-sm flex items-center justify-center shrink-0">
            {(questionBanner.sender || 'S').slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold text-amber-300 truncate">{questionBanner.sender}</span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-400/15 text-amber-200 shrink-0">
                Ask Trainer
              </span>
            </div>
            <p className="text-xs text-slate-100 truncate mt-0.5">{questionBanner.text}</p>
          </div>
          <span className="text-[11px] font-bold text-[#A8C7FA] shrink-0">Open</span>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto px-5 pt-2 pb-28 space-y-6">
        {toastMsg && (
          <div className="bg-slate-900 text-white text-xs font-semibold px-4 py-2.5 rounded-2xl shadow-md">
            {toastMsg}
          </div>
        )}

        {/* Real-time Student Hand Raised Banner */}
        {Object.keys(raisedHands).length > 0 && (
          <div className="bg-gradient-to-r from-amber-500 via-amber-400 to-orange-400 text-slate-950 rounded-[24px] p-4 shadow-xl shadow-amber-500/20 border border-amber-300 animate-bounce-in">
            <div className="flex items-center justify-between gap-3 flex-wrap sm:flex-nowrap">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-slate-950 text-amber-400 flex items-center justify-center text-xl shrink-0 shadow-sm animate-bounce">
                  ✋
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-black uppercase tracking-wider bg-slate-950/15 px-2 py-0.5 rounded-full inline-block">
                    Student Question / Doubt
                  </div>
                  <div className="text-sm font-black truncate mt-1 text-slate-950">
                    {Object.values(raisedHands).map((h) => h.name).join(', ')} Raised Hand!
                  </div>
                  <div className="text-[11px] text-slate-900/80 font-bold truncate">
                    Student is waiting for you in Live Class
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setRaisedHands({})}
                  className="px-3.5 py-2 rounded-full bg-slate-950/20 hover:bg-slate-950/30 text-slate-950 font-black text-xs active:scale-95 transition-all cursor-pointer"
                >
                  Dismiss
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (onStartLive) onStartLive(liveSession);
                  }}
                  className="px-4 py-2 rounded-full bg-slate-950 text-white font-black text-xs shadow-md hover:bg-slate-800 active:scale-95 transition-all cursor-pointer"
                >
                  Enter Class →
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Real-time Incoming Student Join Requests Admission Banner */}
        {pendingJoinRequests.length > 0 && (
          <div className="bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 text-white rounded-[24px] p-4 shadow-xl shadow-blue-500/25 border border-blue-400/30">
            <div className="flex items-center justify-between gap-3 flex-wrap sm:flex-nowrap">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center text-xl shrink-0">
                  🔔
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-black uppercase tracking-wider bg-white/20 px-2 py-0.5 rounded-full">
                      Live Student Join Request ({pendingJoinRequests.length})
                    </span>
                  </div>
                  <div className="text-sm font-black truncate mt-1">
                    {pendingJoinRequests[0].name}{' '}
                    <span className="text-xs font-semibold text-blue-200">
                      ({pendingJoinRequests[0].instituteId})
                    </span>
                  </div>
                  <div className="text-[11px] text-blue-100/90 truncate">
                    {pendingJoinRequests[0].batch || 'AI & Digital Marketing'} • Requesting to enter live class
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleAdmitStudent(pendingJoinRequests[0], false)}
                  className="px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 text-white font-bold text-xs active:scale-95 transition-all cursor-pointer"
                >
                  Decline
                </button>
                <button
                  type="button"
                  onClick={() => handleAdmitStudent(pendingJoinRequests[0], true)}
                  className="px-4 py-2 rounded-full bg-white text-blue-600 font-black text-xs shadow-md hover:bg-blue-50 active:scale-95 transition-all cursor-pointer"
                >
                  Admit
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleAdmitStudent(pendingJoinRequests[0], true);
                    if (onStartLive) onStartLive(liveSession);
                  }}
                  className="px-4 py-2 rounded-full bg-emerald-400 text-slate-950 font-black text-xs shadow-md hover:bg-emerald-300 active:scale-95 transition-all cursor-pointer flex items-center gap-1"
                >
                  <span>Admit & Enter</span>
                  <span>→</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {activeNav === 'profile' ? (
          /* Redesigned Trainer Profile Screen Matching Reference Screenshot */
          <div className="space-y-4 pt-1">
            {/* 1. Main Profile Card (Stats Header, Large Central Avatar, Name, Designation & Badges) */}
            <div className="bg-white rounded-[32px] p-6 shadow-sm border border-slate-100">
              {/* Center Large Circular Avatar with Soft Ring & Camera Button */}
              <div className="flex items-center justify-center">
                <div className="relative">
                  <div className="w-28 h-28 rounded-full border-4 border-white shadow-xl bg-pink-50 overflow-hidden ring-4 ring-pink-100/70">
                    <img
                      src={trainerProfile.avatarUrl || '/assets/trainer_avatar.jpg'}
                      alt={trainerProfile.name}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        e.target.src = '/assets/trainer_avatar.jpg';
                      }}
                    />
                  </div>
                  {/* Camera edit button to change photo */}
                  <button
                    type="button"
                    onClick={handleOpenEditModal}
                    className="absolute bottom-0 right-0 w-8 h-8 bg-[#18181B] text-white rounded-full flex items-center justify-center border-2 border-white shadow-xs hover:scale-110 active:scale-95 transition-all cursor-pointer"
                    title="Change Trainer Photo"
                  >
                    <FiCamera size={13} className="stroke-[2.5]" />
                  </button>
                </div>
              </div>

              {/* Trainer Name & Designation */}
              <div className="text-center mt-4 space-y-1">
                <h2 className="text-2xl font-black text-slate-900 tracking-tight leading-tight">
                  {trainerProfile.name}
                </h2>
                <p className="text-xs font-semibold text-slate-500">
                  {trainerProfile.designation}
                </p>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-100 rounded-full border border-slate-200/60 text-[10px] font-bold text-slate-600 mt-1">
                  <span>ID: {trainerProfile.instituteId}</span>
                  <span>•</span>
                  <span className="text-emerald-700 flex items-center gap-1">
                    <FiCheckCircle size={10} className="text-emerald-600" />
                    Verified Faculty
                  </span>
                </div>
              </div>

              {/* 4. Bento Grid (Exact Hierarchy and Layout from Reference Image) */}
              <div className="grid grid-cols-2 gap-3 mt-6 pt-5 border-t border-slate-100">
                {/* Left Tall Card */}
                <div className="bg-slate-50/80 rounded-[26px] p-4 border border-slate-200/50 flex flex-col justify-between">
                  <div>
                    <div className="text-2xl font-black text-slate-900 leading-none">
                      {trainerProfile.rank || '#1'}
                    </div>
                    <div className="text-[11px] font-bold text-slate-400 mt-1">
                      # In rating
                    </div>

                    <div className="text-xl font-black text-slate-900 mt-4 leading-none">
                      98%
                    </div>
                    <div className="text-[11px] font-bold text-slate-400 mt-1">
                      Completed
                    </div>
                  </div>

                  {/* Celebratory Achievement Podium Icon */}
                  <div className="mt-4 pt-3 flex items-center justify-center">
                    <div className="w-14 h-14 rounded-2xl bg-amber-100/70 border border-amber-200 flex items-center justify-center shadow-xs">
                      <FiAward size={28} className="text-amber-600" />
                    </div>
                  </div>
                </div>

                {/* Right Stacked Cards */}
                <div className="flex flex-col gap-3">
                  {/* Right Top Card */}
                  <div className="bg-slate-50/80 rounded-[26px] p-4 border border-slate-200/50">
                    <div className="text-2xl font-black text-slate-900 leading-none">
                      {trainerProfile.studentsCount}
                    </div>
                    <div className="text-[11px] font-bold text-slate-400 mt-1 leading-snug">
                      Avg students per batch
                    </div>
                  </div>

                  {/* Right Bottom Coral/Orange CTA Card (Matching "Start workout" in Reference Image) */}
                  <button
                    type="button"
                    onClick={() => setActiveNav('studio')}
                    className="flex-1 bg-gradient-to-br from-[#FF5E3A] to-[#FF3B30] text-white rounded-[26px] p-4 shadow-lg shadow-orange-500/25 active:scale-95 transition-all text-left flex flex-col justify-between cursor-pointer"
                  >
                    <div>
                      <div className="text-base font-black text-white leading-tight">
                        Start live class
                      </div>
                      <div className="text-[10px] font-semibold text-white/80 mt-0.5">
                        Broadcast studio
                      </div>
                    </div>
                    <div className="flex items-center gap-1 text-xs font-bold text-white mt-3 bg-white/20 backdrop-blur-xs w-fit px-2.5 py-0.5 rounded-full">
                      <span>Go Live</span>
                      <span>→</span>
                    </div>
                  </button>
                </div>
              </div>
            </div>

            {/* Faculty Details Card */}
            <div className="bg-white rounded-[28px] p-5 border border-slate-100 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-black text-slate-900">Faculty Details</h4>
                <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-100 px-2.5 py-0.5 rounded-full">
                  Senior Faculty
                </span>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between py-1.5 border-b border-slate-50">
                  <span className="font-semibold text-slate-400">Department</span>
                  <span className="font-bold text-slate-800">AI & Digital Marketing</span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-50">
                  <span className="font-semibold text-slate-400">Assigned Batches</span>
                  <span className="font-bold text-slate-800">Batch 2026-A1 • Live</span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-50">
                  <span className="font-semibold text-slate-400">Phone / WhatsApp</span>
                  <span className="font-bold text-slate-800">{trainerProfile.phone}</span>
                </div>
                <div className="flex items-center justify-between py-1.5">
                  <span className="font-semibold text-slate-400">Faculty Email</span>
                  <span className="font-bold text-slate-800">{trainerProfile.email}</span>
                </div>
              </div>
            </div>

            {/* Action Buttons: Edit Profile Details + Sign Out */}
            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={handleOpenEditModal}
                className="w-full py-3.5 rounded-[22px] font-bold text-xs text-slate-800 bg-white border border-slate-200/80 shadow-xs hover:bg-slate-50 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <FiEdit3 size={15} />
                <span>Change Profile Photo / Details</span>
              </button>

              <button
                type="button"
                onClick={onLogout}
                className="w-full py-3.5 rounded-[22px] font-bold text-xs text-white bg-[#18181B] shadow-md hover:bg-black active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <FiLogOut size={15} />
                <span>Sign Out of Trainer Account</span>
              </button>
            </div>
          </div>
        ) : activeNav === 'notes' ? (
          /* Notes Management Tab */
          <div className="space-y-4 pt-1">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-slate-900">Upload Study Material</h2>
              <span className="text-xs font-bold text-slate-500 bg-white px-3 py-1 rounded-full shadow-sm border border-slate-100">
                {notesList.length} Uploaded
              </span>
            </div>

            {/* Upload Box */}
            <form onSubmit={handleUploadNote} className="bg-white rounded-[28px] p-5 border border-slate-100 shadow-sm space-y-3">
              <input
                type="text"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="Note Title (e.g. Master Guide to Ads Scaling)"
                className="w-full px-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
              />
              <textarea
                value={noteDescription}
                onChange={(e) => setNoteDescription(e.target.value)}
                placeholder="Brief summary or description for students..."
                rows={2}
                className="w-full px-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/10 resize-none"
              />
              <button
                type="submit"
                disabled={uploadingNote}
                className="w-full py-3 rounded-2xl bg-slate-900 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm active:scale-95 transition-transform"
              >
                <FiUploadCloud size={16} />
                <span>Publish Notes to Students</span>
              </button>
            </form>

            <div className="space-y-3">
              {notesList.map((note) => (
                <div
                  key={note.noteId}
                  className="bg-white rounded-[26px] p-4 border border-slate-100 shadow-sm flex items-center justify-between"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                      <FiFileText size={18} />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-slate-900">{note.title}</h4>
                      <p className="text-[11px] text-slate-400">{note.fileSize} • {note.uploadedDate}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => handleDeleteNote(note.noteId)}
                    className="w-9 h-9 rounded-full bg-red-50 text-red-500 flex items-center justify-center hover:bg-red-100"
                  >
                    <FiTrash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : activeNav === 'schedule' ? (
          /* Dedicated Institute Faculty Schedule & Master Timetable */
          <div className="space-y-4 pt-1 pb-16">
            {/* Header with Title and Add Class Button */}
            <div className="flex items-center justify-between px-1">
              <div>
                <span className="text-[11px] font-semibold text-slate-400">Master Institute Roster</span>
                <h2 className="text-base font-black text-slate-900 tracking-tight leading-tight">
                  Faculty Schedule & Timetable
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsScheduleModalOpen(true)}
                className="px-3.5 py-1.5 rounded-full bg-[#005FE6] text-white text-xs font-black shadow-md flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all"
              >
                <FiPlus size={14} />
                <span>Schedule Class</span>
              </button>
            </div>

            {/* 3 Faculty Summary Cards */}
            <div className="grid grid-cols-3 gap-2">
              {FACULTY_TRAINERS.map((trn) => {
                const isSelected = selectedFacultyFilter === trn.trainerId;
                return (
                  <div
                    key={trn.trainerId}
                    onClick={() => setSelectedFacultyFilter(isSelected ? 'all' : trn.trainerId)}
                    className={`bg-white rounded-[20px] p-3 border transition-all cursor-pointer flex flex-col justify-between text-center ${
                      isSelected
                        ? 'border-[#005FE6] ring-2 ring-blue-500/20 shadow-md bg-blue-50/20'
                        : 'border-slate-100 shadow-xs hover:border-slate-300'
                    }`}
                  >
                    <div className="w-10 h-10 rounded-full overflow-hidden mx-auto border-2 border-white shadow-xs">
                      <img src={trn.avatar} alt={trn.name} className="w-full h-full object-cover" />
                    </div>
                    <div className="mt-2">
                      <div className="text-[11px] font-black text-slate-900 truncate">
                        {trn.name}
                      </div>
                      <div className="text-[9px] font-bold text-slate-400 truncate mt-0.5">
                        {trn.shortRole}
                      </div>
                    </div>
                    <div className="mt-2 pt-1.5 border-t border-slate-100 text-[10px] font-extrabold text-[#005FE6]">
                      {trn.todayCount > 0 ? `${trn.todayCount} Today` : 'Tomorrow'}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Faculty Quick Filter Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
              {[
                { id: 'all', label: 'All Faculty (3)' },
                { id: 'RW-TRN-104', label: 'Prof. Neha' },
                { id: 'RW-TRN-105', label: 'Rajesh Verma' },
                { id: 'RW-TRN-108', label: 'Vikram Mehta' },
              ].map((fac) => (
                <button
                  key={fac.id}
                  type="button"
                  onClick={() => setSelectedFacultyFilter(fac.id)}
                  className={`px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer shrink-0 ${
                    selectedFacultyFilter === fac.id
                      ? 'bg-[#005FE6] text-white shadow-xs font-black'
                      : 'bg-white text-slate-600 border border-slate-200/70 hover:text-slate-900'
                  }`}
                >
                  {fac.label}
                </button>
              ))}
            </div>

            {/* Chronological Timetable Feed */}
            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                  Class Timeline & Timings
                </h4>
                <span className="text-[11px] font-bold text-slate-400">
                  {allTimetableSessions.length} Classes
                </span>
              </div>

              <div className="space-y-3">
                {allTimetableSessions.map((ses, idx) => (
                  <div
                    key={ses.sessionId || idx}
                    className={`bg-white rounded-[24px] p-4 border transition-all shadow-xs ${
                      ses.status === 'live' ? 'border-blue-400 ring-2 ring-blue-500/10' : 'border-slate-100'
                    }`}
                  >
                    {/* Top row: Timing & Status */}
                    <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                      <div className="flex items-center gap-2">
                        <div className={`w-2 h-2 rounded-full ${ses.status === 'live' ? 'bg-rose-500 animate-pulse' : 'bg-[#005FE6]'}`} />
                        <span className="text-xs font-black text-slate-900">
                          {ses.timeSlot}
                        </span>
                      </div>
                      <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-full ${
                        ses.status === 'live'
                          ? 'bg-rose-50 text-rose-600 border border-rose-200 animate-pulse'
                          : 'bg-blue-50 text-[#005FE6]'
                      }`}>
                        {ses.status === 'live' ? '● LIVE NOW' : ses.countdownBadge || 'Scheduled'}
                      </span>
                    </div>

                    {/* Middle row: Trainer Info & Class Topic */}
                    <div className="mt-3 flex items-start gap-3">
                      <div className="w-12 h-12 rounded-2xl overflow-hidden border border-slate-200 shrink-0 bg-slate-100">
                        <img
                          src={
                            ses.trainerAvatar ||
                            (ses.trainerName?.includes('Rajesh')
                              ? '/assets/featured_course_girl.jpg'
                              : ses.trainerName?.includes('Vikram')
                              ? '/assets/art_digital_marketing_3d.png'
                              : '/assets/trainer_avatar.jpg')
                          }
                          alt={ses.trainerName}
                          className="w-full h-full object-cover"
                        />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-black text-slate-900">
                            {ses.trainerName || 'Faculty Mentor'}
                          </span>
                          <span className="text-[10px] font-semibold text-slate-400">
                            • Room: {ses.roomCode}
                          </span>
                        </div>
                        <h4 className="text-sm font-black text-slate-900 leading-snug mt-0.5">
                          {ses.title}
                        </h4>
                        <p className="text-[11px] font-medium text-slate-500 mt-0.5 truncate">
                          {ses.batch || 'AI & Digital Marketing'}
                        </p>
                      </div>
                    </div>

                    {/* Bottom Row: Action button */}
                    <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[10px] font-bold text-slate-400">
                        {ses.status === 'live' ? `${liveSession?.joinedCount || 28} Students In Room` : 'Timetable Confirmed'}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openRescheduleModal(ses)}
                          className="px-3 py-2 rounded-full bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-[#005FE6] font-bold text-xs active:scale-95 transition-all cursor-pointer flex items-center gap-1 border border-slate-200/70"
                        >
                          <FiClock size={12} />
                          <span>Edit Time</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (onStartLive) onStartLive(ses);
                          }}
                          className={`px-4 py-2 rounded-full font-black text-xs transition-all cursor-pointer flex items-center gap-1 ${
                            ses.status === 'live'
                              ? 'bg-[#005FE6] text-white shadow-md shadow-blue-500/25'
                              : 'bg-slate-900 hover:bg-black text-white'
                          }`}
                        >
                          <span>{ses.status === 'live' ? 'Enter Room' : 'Start / Host Class'}</span>
                          <span>→</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          /* Live Studio View (Exact Match to User Reference Screenshot) */
          <div className="space-y-4 pt-1 pb-16">
            {/* Trainer Greeting & Faculty Badge */}
            <div className="flex items-center justify-between px-1">
              <div>
                <span className="text-[11px] font-semibold text-slate-400">Hi, Welcome Back!</span>
                <h2 className="text-base font-black text-slate-900 tracking-tight leading-tight">
                  {trainerProfile.name}
                </h2>
              </div>
              <span className="text-[10px] font-bold text-[#2F80ED] bg-blue-50 border border-blue-200/60 px-2.5 py-1 rounded-full">
                Faculty Studio
              </span>
            </div>

            {/* 1. Hero Blue Banner Card with Crystal Clear Single Mentor (100% Full Head & Body Visible on All Screens) */}
            <div className="relative rounded-[28px] p-5 sm:p-7 md:p-8 bg-gradient-to-r from-[#003882] via-[#004DAF] to-[#0A5CD6] text-white shadow-xl shadow-blue-900/30 overflow-hidden min-h-[210px] sm:min-h-[250px] md:min-h-[275px] flex flex-col justify-between">
              {/* Custom Mentor Photo on Right Side - 100% Transparent PNG with Studio Drop Shadow */}
              <div className="absolute right-0 top-0 bottom-0 h-full w-full sm:w-[65%] md:w-[55%] flex items-end justify-end pointer-events-none select-none overflow-hidden">
                <img
                  src="/assets/mentor_custom.png"
                  alt="Faculty Mentor"
                  className="h-full w-auto max-w-none object-contain object-right-bottom pointer-events-none select-none drop-shadow-2xl"
                  onError={(e) => {
                    e.target.src = '/assets/trainer_avatar.jpg';
                  }}
                />
              </div>
              {/* Left-only Gradient Overlay for text contrast */}
              <div className="absolute inset-y-0 left-0 w-3/4 sm:w-3/5 md:w-1/2 bg-gradient-to-r from-[#003882] via-[#003882]/85 to-transparent pointer-events-none z-5" />

              {/* Left Side Content: Clean, concise & uncluttered */}
              <div className="relative z-10 max-w-[62%] sm:max-w-[55%] md:max-w-[50%] space-y-2.5 sm:space-y-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-[10px] font-black uppercase tracking-wider text-white backdrop-blur-xs">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-pulse" />
                    <span>{isBroadcasting ? 'Live Now' : 'Studio Ready'}</span>
                  </div>
                  {pendingJoinRequests.length > 0 && (
                    <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black shadow animate-pulse">
                      <span>🔔</span>
                      <span>{pendingJoinRequests.length} Waiting</span>
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="text-base sm:text-xl md:text-2xl font-black text-white leading-tight tracking-tight line-clamp-2">
                    {liveSession?.title || 'AI Prompt Engineering & Meta Ads Scaling'}
                  </h3>
                  <p className="text-xs sm:text-sm font-semibold text-blue-100/90 mt-1 truncate">
                    {liveSession?.batch || 'AI & Digital Marketing • Batch 2026-A1'} • {liveSession?.joinedCount || 28} Active
                  </p>
                </div>

                {/* Primary Action Button: White pill */}
                <div className="pt-1.5 sm:pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (onStartLive) onStartLive(liveSession);
                    }}
                    className="px-4 sm:px-5 py-2 sm:py-2.5 rounded-full bg-white text-slate-900 font-black text-xs sm:text-sm shadow-md hover:bg-slate-50 active:scale-95 transition-all cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <span>Enter Live Class</span>
                    <span>→</span>
                  </button>
                </div>
              </div>
            </div>

            {/* 2. Today & Tomorrow Scheduled Classes Section */}
            <div className="space-y-3 pb-6">
              <div className="flex items-center justify-between px-1">
                <div>
                  <h3 className="text-lg font-black text-slate-900 tracking-tight">
                    Today & Tomorrow Classes
                  </h3>
                  <p className="text-[11px] font-semibold text-slate-400">
                    Live lecture sessions for institute students
                  </p>
                </div>

                {/* Day Filter Pills (All, Today, Tomorrow) */}
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-full">
                  {['All', 'Today', 'Tomorrow'].map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setSelectedFilterTab(tab)}
                      className={`px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
                        selectedFilterTab === tab
                          ? 'bg-[#005FE6] text-white shadow-xs font-black'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
              </div>

              {/* Bento Grid: Today & Tomorrow Classes */}
              <div className="grid grid-cols-2 gap-3">
                {filteredUpcomingSessions.map((ses) => (
                  <div
                    key={ses.sessionId}
                    className="bg-white rounded-[26px] p-3.5 border border-slate-100 shadow-sm flex flex-col justify-between relative overflow-hidden group hover:shadow-md transition-all"
                  >
                    {/* Trainer Badge on top of Card (Full Width - Clean & Uncut) */}
                    <div className="flex items-center gap-1.5 min-w-0">
                      <div className="w-5 h-5 rounded-full overflow-hidden border border-slate-200 shrink-0">
                        <img
                          src={
                            ses.trainerAvatar ||
                            (ses.trainerName?.includes('Rajesh')
                              ? '/assets/featured_course_girl.jpg'
                              : ses.trainerName?.includes('Vikram')
                              ? '/assets/avatar_boy.png'
                              : '/assets/trainer_avatar.jpg')
                          }
                          alt={ses.trainerName || 'Trainer'}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <span className="text-[11px] font-black text-slate-800 truncate">
                        {ses.trainerName || (ses.title?.includes('SEO') ? 'Vikram Mehta' : ses.title?.includes('Google') ? 'Rajesh Verma' : 'Prof. Neha Sharma')}
                      </span>
                    </div>

                    {/* Mentor Photo - Proper Height & Face Alignment with Badges */}
                    <div className="my-2.5 w-full h-32 sm:h-40 rounded-2xl overflow-hidden bg-slate-100 flex items-center justify-center relative">
                      <img
                        src={ses.avatar || '/assets/featured_course_girl.jpg'}
                        alt={ses.title}
                        className={`w-full h-full ${
                          ses.avatar?.endsWith('.png') ? 'object-contain object-bottom p-2' : 'object-cover object-[center_18%]'
                        } group-hover:scale-105 transition-transform duration-300`}
                        onError={(e) => {
                          e.target.src = '/assets/trainer_avatar.jpg';
                        }}
                      />
                      {/* Top Right Status Badge */}
                      <div className="absolute top-1.5 right-1.5 px-2 py-0.5 rounded-full bg-blue-600/90 backdrop-blur-xs text-[9px] font-black text-white shadow-xs">
                        {ses.countdownBadge || (ses.dayCategory === 'today' ? 'Today' : 'Tomorrow')}
                      </div>
                      {/* Bottom Left Room Code */}
                      <div className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-md bg-black/60 backdrop-blur-xs text-[9px] font-bold text-white">
                        {ses.roomCode || 'RW-CLASS'}
                      </div>
                    </div>

                    {/* Name & Time */}
                    <div className="space-y-1">
                      <h4 className="text-xs font-black text-slate-900 leading-snug line-clamp-2">
                        {ses.title}
                      </h4>
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1 text-[10px] font-bold text-blue-700 min-w-0">
                          <FiClock size={11} className="shrink-0 text-blue-500" />
                          <span className="truncate">{ses.timeSlot}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => openRescheduleModal(ses)}
                          className="px-2 py-0.5 rounded-full bg-slate-100 hover:bg-blue-50 text-slate-600 hover:text-[#005FE6] text-[9px] font-bold shrink-0 cursor-pointer"
                        >
                          Edit Time
                        </button>
                      </div>
                    </div>

                    {/* Vibrant Blue Rounded Pill Action Button */}
                    <button
                      type="button"
                      onClick={() => {
                        if (onStartLive) onStartLive(ses);
                      }}
                      className="mt-3 w-full py-2 rounded-full bg-[#2F80ED] text-white font-black text-xs shadow-md shadow-blue-500/20 active:scale-95 transition-all flex items-center justify-center gap-1 cursor-pointer hover:bg-[#005FE6]"
                    >
                      <span>Start Class</span>
                      <span>→</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Floating Bottom Navigation Island with Schedule Button */}
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[94%] max-w-sm">
        <div className="bg-white/95 backdrop-blur-md px-3.5 py-2.5 rounded-full shadow-[0_16px_40px_rgba(0,0,0,0.12)] border border-slate-100 flex items-center justify-around">
          <button
            type="button"
            onClick={() => setActiveNav('studio')}
            className={`flex flex-col items-center gap-0.5 transition-all cursor-pointer ${activeNav === 'studio' ? 'text-[#005FE6]' : 'text-slate-400 hover:text-slate-600'
              }`}
          >
            <FiHome size={20} className={activeNav === 'studio' ? 'stroke-[2.5]' : ''} />
            <span className="text-[10px] font-bold">Home</span>
          </button>

          {/* Schedule Master Timetable Button in Navbar */}
          <button
            type="button"
            onClick={() => setActiveNav('schedule')}
            className={`flex flex-col items-center gap-0.5 transition-all cursor-pointer relative ${activeNav === 'schedule' ? 'text-[#005FE6]' : 'text-slate-400 hover:text-slate-600'
              }`}
          >
            <div className="relative">
              <FiCalendar size={20} className={activeNav === 'schedule' ? 'stroke-[2.5]' : ''} />
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-[#005FE6] rounded-full ring-2 ring-white" />
            </div>
            <span className="text-[10px] font-bold">Schedule</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveNav('notes')}
            className={`flex flex-col items-center gap-0.5 transition-all cursor-pointer ${activeNav === 'notes' ? 'text-[#005FE6]' : 'text-slate-400 hover:text-slate-600'
              }`}
          >
            <FiBookOpen size={20} className={activeNav === 'notes' ? 'stroke-[2.5]' : ''} />
            <span className="text-[10px] font-bold">Notes</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveNav('profile')}
            className={`flex flex-col items-center gap-0.5 transition-all cursor-pointer ${activeNav === 'profile' ? 'text-[#005FE6]' : 'text-slate-400 hover:text-slate-600'
              }`}
          >
            <div className={`w-6 h-6 rounded-full overflow-hidden border ${activeNav === 'profile' ? 'border-[#005FE6] ring-2 ring-blue-300' : 'border-slate-300'
              }`}>
              <img
                src={trainerProfile.avatarUrl || '/assets/trainer_avatar.jpg'}
                alt="Profile"
                className="w-full h-full object-cover"
              />
            </div>
            <span className="text-[10px] font-bold">Profile</span>
          </button>
        </div>
      </div>

      {/* Schedule New Class Session Modal Dialog (Matching Reference Screenshot) */}
      {isScheduleModalOpen && (
        <div
          onClick={() => setIsScheduleModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full sm:max-w-md rounded-t-[32px] sm:rounded-[32px] p-6 space-y-4 shadow-2xl"
          >
            {/* Header: "+ Schedule New Class Session" and "✕" */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-[#005FE6] flex items-center justify-center shadow-xs">
                  <FiPlus size={18} className="stroke-[3]" />
                </div>
                <h3 className="text-base font-black text-slate-900 tracking-tight">
                  Schedule New Class Session
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsScheduleModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-800 active:scale-95 transition-transform cursor-pointer"
              >
                <FiX size={18} />
              </button>
            </div>

            <form onSubmit={handlePublishSchedule} className="space-y-4">
              {/* Faculty Trainer Selector */}
              <div className="space-y-1.5">
                <label className="text-xs font-black text-slate-900">
                  Assign Faculty Trainer
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {FACULTY_TRAINERS.map((trn) => {
                    const isSelected = scheduleForm.trainerId === trn.trainerId;
                    return (
                      <button
                        key={trn.trainerId}
                        type="button"
                        onClick={() =>
                          setScheduleForm((prev) => ({
                            ...prev,
                            trainerId: trn.trainerId,
                            trainerName: trn.name,
                            trainerAvatar: trn.avatar,
                          }))
                        }
                        className={`p-2.5 rounded-2xl border text-center transition-all cursor-pointer flex flex-col items-center justify-between ${
                          isSelected
                            ? 'border-[#005FE6] bg-blue-50/50 ring-2 ring-blue-500/20 shadow-xs'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="w-8 h-8 rounded-full overflow-hidden border border-slate-200 shrink-0">
                          <img src={trn.avatar} alt={trn.name} className="w-full h-full object-cover" />
                        </div>
                        <div className="text-[10px] font-black text-slate-900 truncate mt-1.5 w-full">
                          {trn.name.split(' ')[0]} {trn.name.split(' ')[1] || ''}
                        </div>
                        <div className="text-[8px] font-bold text-slate-400 truncate w-full">
                          {trn.shortRole}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Session Topic Title */}
              <div className="space-y-1.5">
                <label className="text-xs font-black text-slate-900">
                  Session Topic Title
                </label>
                <input
                  type="text"
                  value={scheduleForm.title}
                  onChange={(e) => setScheduleForm((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder="e.g. Meta Performance Max Ads & ROI"
                  className="w-full px-4 py-3 rounded-2xl bg-slate-50 border border-slate-200 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005FE6]"
                  autoFocus
                />
              </div>

              {/* Row: Day, Start Time & End Time */}
              <div className="space-y-2.5">
                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <label className="text-xs font-black text-slate-900">Day</label>
                    <div className="relative">
                      <select
                        value={scheduleForm.day}
                        onChange={(e) => setScheduleForm((prev) => ({ ...prev, day: e.target.value }))}
                        className="w-full appearance-none px-3 py-2.5 pr-7 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005FE6] cursor-pointer"
                      >
                        <option value="Today">Today</option>
                        <option value="Tomorrow">Tomorrow</option>
                        <option value="Monday">Monday</option>
                        <option value="Tuesday">Tuesday</option>
                        <option value="Wednesday">Wednesday</option>
                        <option value="Thursday">Thursday</option>
                        <option value="Friday">Friday</option>
                        <option value="Saturday">Saturday</option>
                        <option value="Sunday">Sunday</option>
                      </select>
                      <div className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                        <FiChevronDown size={14} />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-black text-slate-900">Start</label>
                    <input
                      type="time"
                      value={scheduleForm.startTime}
                      onChange={(e) => {
                        const nextStart = e.target.value;
                        if (!nextStart) return;
                        setScheduleForm((prev) => ({
                          ...prev,
                          startTime: nextStart,
                          endTime: addMinutesTo24h(nextStart, diffMinutes24h(prev.startTime, prev.endTime)),
                        }));
                      }}
                      className="w-full px-2.5 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005FE6]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-black text-slate-900">End</label>
                    <input
                      type="time"
                      value={scheduleForm.endTime}
                      onChange={(e) => setScheduleForm((prev) => ({ ...prev, endTime: e.target.value || prev.endTime }))}
                      className="w-full px-2.5 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005FE6]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {QUICK_TIME_PRESETS.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() =>
                        setScheduleForm((prev) => ({
                          ...prev,
                          startTime: t,
                          endTime: addMinutesTo24h(t, diffMinutes24h(prev.startTime, prev.endTime)),
                        }))
                      }
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer ${
                        scheduleForm.startTime === t ? 'bg-[#005FE6] text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {to12h(t)}
                    </button>
                  ))}
                </div>

                <div className="px-3 py-2 rounded-2xl bg-blue-50 text-xs font-bold text-[#005FE6] flex items-center gap-2">
                  <FiClock size={13} />
                  <span>{buildFormattedTimeSlot(scheduleForm.day, scheduleForm.startTime, scheduleForm.endTime).timeSlot}</span>
                </div>
              </div>

              {/* Action Button: Publish to Student Timetable (App Royal Blue Theme, NOT GREEN) */}
              <button
                type="submit"
                className="w-full mt-2 py-3.5 rounded-2xl bg-[#005FE6] hover:bg-[#0052c9] text-white font-black text-sm shadow-lg shadow-blue-500/25 active:scale-98 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Publish to Student Timetable</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Change / Reschedule Existing Class Time Modal */}
      {rescheduleModalSession && (
        <div
          onClick={() => setRescheduleModalSession(null)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full sm:max-w-md rounded-t-[32px] sm:rounded-[32px] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-[#005FE6] flex items-center justify-center shrink-0">
                  <FiClock size={17} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-black text-slate-900 tracking-tight">Change Class Time</h3>
                  <p className="text-[11px] font-semibold text-slate-500 truncate">
                    {rescheduleModalSession.title} • {rescheduleModalSession.trainerName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRescheduleModalSession(null)}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-800 cursor-pointer shrink-0"
              >
                <FiX size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveRescheduledTime} className="space-y-4">
              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <label className="text-xs font-black text-slate-900">Day</label>
                  <div className="relative">
                    <select
                      value={rescheduleForm.day}
                      onChange={(e) => setRescheduleForm((prev) => ({ ...prev, day: e.target.value }))}
                      className="w-full appearance-none px-3 py-2.5 pr-7 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005FE6] cursor-pointer"
                    >
                      <option value="Today">Today</option>
                      <option value="Tomorrow">Tomorrow</option>
                      <option value="Monday">Monday</option>
                      <option value="Tuesday">Tuesday</option>
                      <option value="Wednesday">Wednesday</option>
                      <option value="Thursday">Thursday</option>
                      <option value="Friday">Friday</option>
                      <option value="Saturday">Saturday</option>
                      <option value="Sunday">Sunday</option>
                    </select>
                    <div className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                      <FiChevronDown size={14} />
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-black text-slate-900">Start</label>
                  <input
                    type="time"
                    value={rescheduleForm.startTime}
                    onChange={(e) => {
                      const nextStart = e.target.value;
                      if (!nextStart) return;
                      setRescheduleForm((prev) => ({
                        ...prev,
                        startTime: nextStart,
                        endTime: addMinutesTo24h(nextStart, diffMinutes24h(prev.startTime, prev.endTime)),
                      }));
                    }}
                    className="w-full px-2.5 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005FE6]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-black text-slate-900">End</label>
                  <input
                    type="time"
                    value={rescheduleForm.endTime}
                    onChange={(e) => setRescheduleForm((prev) => ({ ...prev, endTime: e.target.value || prev.endTime }))}
                    className="w-full px-2.5 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005FE6]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-500">Quick Select Time</label>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_TIME_PRESETS.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() =>
                        setRescheduleForm((prev) => ({
                          ...prev,
                          startTime: t,
                          endTime: addMinutesTo24h(t, diffMinutes24h(prev.startTime, prev.endTime)),
                        }))
                      }
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer ${
                        rescheduleForm.startTime === t ? 'bg-[#005FE6] text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {to12h(t)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="px-3.5 py-2.5 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-between text-xs font-bold text-[#005FE6]">
                <span>New Timing:</span>
                <span>{buildFormattedTimeSlot(rescheduleForm.day, rescheduleForm.startTime, rescheduleForm.endTime).timeSlot}</span>
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setRescheduleModalSession(null)}
                  className="flex-1 py-3 rounded-2xl text-xs font-bold text-slate-600 bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-3 rounded-2xl text-xs font-black text-white bg-[#005FE6] hover:bg-[#0052c9] shadow-lg shadow-blue-500/25 cursor-pointer"
                >
                  Save New Time
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Interactive Edit Trainer Profile Modal Dialog */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-[32px] sm:rounded-[32px] p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-black text-slate-900">Edit Trainer Profile</h3>
                <p className="text-[11px] text-slate-500 font-medium">Update photo, name, designation & phone</p>
              </div>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 hover:text-slate-800 active:scale-95 transition-transform cursor-pointer"
              >
                <FiX size={18} />
              </button>
            </div>

            {/* Avatar Selector */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700">Choose Profile Avatar</label>
              <div className="flex items-center gap-3 overflow-x-auto pb-1 pt-1 no-scrollbar">
                {TRAINER_AVATAR_OPTIONS.map((av) => (
                  <button
                    key={av.id}
                    type="button"
                    onClick={() => setEditForm((prev) => ({ ...prev, avatarUrl: av.url }))}
                    className={`w-14 h-14 rounded-full border-2 overflow-hidden shrink-0 transition-all cursor-pointer ${editForm.avatarUrl === av.url
                      ? 'border-pink-500 scale-105 shadow-md ring-2 ring-pink-300'
                      : 'border-slate-200 opacity-70 hover:opacity-100'
                      }`}
                  >
                    <img src={av.url} alt={av.label} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>

              {/* Custom Image Upload */}
              <label className="flex items-center justify-center gap-2 text-xs font-bold text-slate-700 bg-slate-50 border border-slate-200/80 rounded-xl px-3.5 py-2.5 cursor-pointer hover:bg-slate-100 transition-colors">
                <FiUploadCloud size={16} className="text-slate-500" />
                <span>Upload Custom Photo from Device</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleCustomImageUpload}
                />
              </label>
            </div>

            {/* Trainer Name */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">Trainer Name</label>
              <input
                type="text"
                value={editForm.name}
                onChange={(e) => setEditForm((prev) => ({ ...prev, name: e.target.value }))}
                className="w-full px-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-sm font-bold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-pink-500"
                placeholder="Enter trainer name"
              />
            </div>

            {/* Designation / Bio */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">Designation & Subject</label>
              <input
                type="text"
                value={editForm.designation}
                onChange={(e) => setEditForm((prev) => ({ ...prev, designation: e.target.value }))}
                className="w-full px-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-sm font-semibold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-pink-500"
                placeholder="e.g. Senior Faculty • AI & Growth Marketing"
              />
            </div>

            {/* Phone Number */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">Phone / WhatsApp</label>
              <input
                type="text"
                value={editForm.phone}
                onChange={(e) => setEditForm((prev) => ({ ...prev, phone: e.target.value }))}
                className="w-full px-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-sm font-semibold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-pink-500"
                placeholder="+91 98765 01234"
              />
            </div>

            {/* Buttons */}
            <div className="flex items-center gap-3 pt-3">
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="flex-1 py-3 rounded-2xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveProfile}
                className="flex-1 py-3 rounded-2xl text-xs font-bold text-white bg-[#18181B] hover:bg-black shadow-md transition-colors cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
