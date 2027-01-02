import React, { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import { getInitialApiBase, resolveWorkingApiBase } from '../apiConfig.js';
import { authFetch, fetchStreamToken, attachStreamTokenReconnect, getStoredToken } from '../utils/authFetch.js';
import { triggerTrainerAlert } from '../utils/trainerAlerts.js';
import {
  FiVideo,
  FiBookOpen,
  FiFileText,
  FiUploadCloud,
  FiTrash2,
  FiPlus,
  FiClock,
  FiCalendar,
  FiLogOut,
  FiX,
  FiCheckCircle,
  FiMenu,
  FiHome,
  FiChevronDown,
  FiCamera,
  FiEdit3,
  FiBell,
  FiUser,
} from './icons.jsx';

const DAY_OPTIONS = ['Today', 'Tomorrow', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(
  (d) => ({ value: d, label: d })
);

const DEFAULT_MODULE_LIST = [
  'Web Development',
  'SMM',
  'SEO',
  'Graphic Design',
  'Video Editing',
  'Performance Marketing',
  'AI Tools',
];

function getBatchDropdownOptions(instituteBatches = []) {
  return [
    { value: '', label: 'All Online Batches' },
    ...instituteBatches.map((b) => ({
      value: b.batchId,
      label: `${b.batchName} (${b.mode})`,
    })),
  ];
}

function getModuleDropdownOptions(instituteBatches = [], batchId = '', emptyLabel = 'Select Subject / Module') {
  const batchMods = (instituteBatches.find((b) => b.batchId === batchId)?.modules || []).map((m) => m.name);
  return [
    { value: '', label: emptyLabel },
    ...Array.from(new Set([...batchMods, ...DEFAULT_MODULE_LIST])).map((mod) => ({
      value: mod,
      label: mod,
    })),
  ];
}

function ModalDropdown({ value, onChange, options, placeholder = 'Select...' }) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    const handleEscape = (e) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('pointerdown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen]);

  const selected = options.find((opt) => opt.value === value);

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsOpen((prev) => !prev);
        }}
        className={`w-full px-3.5 py-2.5 rounded-2xl border text-xs font-bold flex items-center justify-between gap-2 text-left transition-all cursor-pointer ${
          isOpen
            ? 'bg-white border-[#005FE6] ring-2 ring-[#005FE6]/20 text-slate-900'
            : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100/80'
        }`}
      >
        <span className="truncate">{selected ? selected.label : placeholder}</span>
        <FiChevronDown
          size={14}
          className={`shrink-0 text-slate-400 transition-transform duration-150 ${
            isOpen ? 'rotate-180 text-[#005FE6]' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute left-0 right-0 mt-1.5 z-50 bg-white border border-slate-200 rounded-2xl shadow-xl py-1.5 max-h-52 overflow-y-auto"
        >
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={String(opt.value)}
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onChange(opt.value);
                  setIsOpen(false);
                }}
                className={`w-full px-3.5 py-2 text-left text-xs font-bold flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                  active ? 'bg-blue-50 text-[#005FE6]' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {active && <span className="w-2 h-2 rounded-full bg-[#005FE6] shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

const normalizeAssetUrl = (url, fallback) => {
  if (!url || typeof url !== 'string') return fallback;
  if (url.startsWith('/assets/')) return `.${url}`;
  return url;
};

const extractSyncedTrainerAvatar = (userObj) => {
  if (!userObj || typeof userObj !== 'object') return '';
  const candidates = [
    userObj.avatarUrl,
    userObj.profile_pic,
    userObj.profile_image,
    userObj.profilePic,
    userObj.profileImage,
    userObj.avatar,
    userObj.photo,
    userObj.image,
  ];
  for (const cand of candidates) {
    if (typeof cand === 'string' && cand.trim()) {
      const trimmed = cand.trim();
      if (trimmed.toLowerCase() === 'null' || trimmed.toLowerCase() === 'undefined') continue;
      return normalizeAssetUrl(trimmed, '');
    }
  }
  return '';
};

// Dynamic Institute Faculty fetched from backend /api/trainers (zero dummy faculty)
const FACULTY_TRAINERS = [];

const INITIAL_LIVE_SESSION = null;

const INITIAL_UPCOMING_SESSIONS = [];

const INITIAL_NOTES = [];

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

function TrainerAvatarContent({
  avatarUrl,
  altName,
  hasError = false,
  onError,
  iconSize = 20,
  iconClassName = '',
  bgClassName = 'bg-gradient-to-b from-slate-100 to-slate-200/80 text-slate-400',
}) {
  const [localError, setLocalError] = useState(false);

  useEffect(() => {
    setLocalError(false);
  }, [avatarUrl]);

  if (avatarUrl && !hasError && !localError) {
    return (
      <img
        src={avatarUrl}
        alt={altName}
        className="w-full h-full object-cover object-top"
        onError={() => {
          setLocalError(true);
          if (onError) onError();
        }}
      />
    );
  }
  return (
    <div className={`w-full h-full flex items-center justify-center ${bgClassName}`}>
      <FiUser size={iconSize} className={iconClassName} />
    </div>
  );
}

function HeroCutoutPicker({ bannerImage, onUpload, onSelectPreset, onReset }) {
  const [previewErr, setPreviewErr] = useState(false);

  useEffect(() => {
    setPreviewErr(false);
  }, [bannerImage]);

  const previewSrc = bannerImage ? normalizeAssetUrl(bannerImage, './assets/mentor_custom.png') : './assets/mentor_custom.png';
  const presetUrl = './assets/mentor_custom.png';
  const isPresetSelected = !bannerImage || previewSrc === presetUrl || bannerImage === '/assets/mentor_custom.png';
  return (
    <div className="space-y-1.5 pt-1 border-t border-slate-100">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-black text-slate-900">
          Blue Card Cutout Image <span className="font-semibold text-slate-400">(Hero Card Only)</span>
        </label>
        {bannerImage && !isPresetSelected && (
          <button
            type="button"
            onClick={onReset}
            className="text-[11px] font-bold text-rose-600 hover:text-rose-700 cursor-pointer"
          >
            Reset Default
          </button>
        )}
      </div>
      <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-slate-50 border border-slate-200/80">
        <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-[#003882] to-[#0A5CD6] flex items-end justify-center overflow-hidden shrink-0 shadow-xs">
          {!previewErr ? (
            <img
              src={previewSrc}
              alt="Blue Card Cutout Preview"
              className="w-full h-full object-contain object-bottom"
              onError={() => setPreviewErr(true)}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-white/75">
              <FiUser size={24} />
            </div>
          )}
        </div>
        <div className="flex-1 min-w-0 space-y-1.5">
          <p className="text-[10px] font-semibold text-slate-500 leading-snug">
            Transparent PNG upload karein — isse Trainer ki profile photo change nahi hogi.
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-[#005FE6] text-[11px] font-bold text-slate-700 cursor-pointer shadow-2xs transition-colors">
              <FiUploadCloud size={13} className="text-[#005FE6]" />
              <span>{bannerImage && !isPresetSelected ? 'Change Cutout PNG' : 'Upload Cutout PNG'}</span>
              <input type="file" accept="image/png,image/*" className="hidden" onChange={onUpload} />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function TrainerDashboard({
  user,
  onLogout,
  onStartLive,
  activeTab,
  onTabChange,
}) {
  const [liveSession, setLiveSession] = useState(() => {
    try {
      const raw = localStorage.getItem('rizeworld_trainer_sessions_cache');
      if (raw) {
        const parsed = JSON.parse(raw);
        return parsed?.liveSession || INITIAL_LIVE_SESSION;
      }
    } catch (e) {}
    return INITIAL_LIVE_SESSION;
  });
  const [upcomingSessions, setUpcomingSessions] = useState(() => {
    try {
      const raw = localStorage.getItem('rizeworld_trainer_sessions_cache');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed?.upcomingSessions)) return parsed.upcomingSessions;
      }
    } catch (e) {}
    return INITIAL_UPCOMING_SESSIONS;
  });
  const [isSessionsLoading, setIsSessionsLoading] = useState(true);
  const [heroBannerError, setHeroBannerError] = useState(false);

  useEffect(() => {
    setHeroBannerError(false);
  }, [liveSession?.bannerImage, upcomingSessions]);

  useEffect(() => {
    if (isSessionsLoading) return;
    try {
      localStorage.setItem(
        'rizeworld_trainer_sessions_cache',
        JSON.stringify({ liveSession, upcomingSessions })
      );
    } catch (e) {}
  }, [liveSession, upcomingSessions, isSessionsLoading]);

  const [internalNav, setInternalNav] = useState(() => {
    if (activeTab === 'schedule' || activeTab === 'notes' || activeTab === 'profile') return activeTab;
    return 'studio';
  });
  const activeNav =
    activeTab && ['studio', 'schedule', 'notes', 'profile'].includes(activeTab) ? activeTab : internalNav;

  const setActiveNav = (tab) => {
    setInternalNav(tab);
    if (onTabChange) onTabChange(tab);
  };

  const [toastMsg, setToastMsg] = useState('');
  const [raisedHands, setRaisedHands] = useState({});
  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [selectedFilterTab, setSelectedFilterTab] = useState('All');
  const [facultyTrainers, setFacultyTrainers] = useState(FACULTY_TRAINERS);
  const [instituteBatches, setInstituteBatches] = useState([]);
  const [selectedFacultyFilter, setSelectedFacultyFilter] = useState('all');
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [scheduleForm, setScheduleForm] = useState({
    title: '',
    trainerId: user?.instituteId || '',
    trainerName: user?.name || '',
    trainerAvatar: './assets/trainer_avatar.jpg',
    batchId: '',
    batch: 'Online Live Batch',
    moduleName: '',
    day: 'Today',
    startTime: '17:00',
    endTime: '18:30',
    durationDays: 30,
    customTimeText: 'Today • 05:00 PM – 06:30 PM',
    domain: 'Marketing',
    bannerImage: '',
  });
  const [rescheduleModalSession, setRescheduleModalSession] = useState(null);
  const [rescheduleForm, setRescheduleForm] = useState({
    title: '',
    trainerId: '',
    trainerName: '',
    trainerAvatar: '',
    batchId: '',
    batch: '',
    moduleName: '',
    day: 'Today',
    startTime: '10:00',
    endTime: '11:30',
    durationDays: 30,
    customTimeText: 'Today • 10:00 AM – 11:30 AM',
    bannerImage: '',
  });

  const [trainerProfile, setTrainerProfile] = useState(() => {
    const profileKey = `rizeworld_trainer_profile_${user?.instituteId || 'default'}`;
    let saved = null;
    try {
      const raw = localStorage.getItem(profileKey);
      if (raw) {
        saved = JSON.parse(raw);
      }
    } catch (e) {}
    const adminAvatar = extractSyncedTrainerAvatar(user);
    const legacyDefault = './assets/trainer_avatar.jpg';
    const savedAvatar =
      saved?.avatarUrl && saved.avatarUrl !== legacyDefault ? normalizeAssetUrl(saved.avatarUrl, '') : '';
    const resolvedAvatar = user?.source === 'auth-db' ? adminAvatar : adminAvatar || savedAvatar;

    return {
      name: user?.name || saved?.name || 'Prof. Neha Sharma',
      avatarUrl: resolvedAvatar,
      designation: user?.specialization || user?.courseName || saved?.designation || 'Senior Faculty • AI & Growth Marketing',
      instituteId: user?.instituteId || saved?.instituteId || 'RW-TRN-104',
      batch: user?.batch || saved?.batch || 'AI & Digital Marketing',
      rating: saved?.rating || '4.9 ★',
      hoursTaught: saved?.hoursTaught || '120+',
      satisfaction: saved?.satisfaction || 96,
      studentsCount: saved?.studentsCount || '1,450+',
      rank: saved?.rank || '#1',
      phone: user?.phone || saved?.phone || '+91 98765 01234',
      email: user?.email || saved?.email || 'neha.sharma@faculty.rizeworld.in',
      address: user?.address || saved?.address || '',
    };
  });

  const [avatarLoadError, setAvatarLoadError] = useState(false);

  useEffect(() => {
    setAvatarLoadError(false);
  }, [trainerProfile.avatarUrl]);

  useEffect(() => {
    setHeroBannerError(false);
  }, [liveSession?.bannerImage, upcomingSessions[0]?.bannerImage]);

  useEffect(() => {
    if (!user?.instituteId) return;
    const syncedAvatar = extractSyncedTrainerAvatar(user);
    setTrainerProfile((prev) => ({
      ...prev,
      name: user.name || prev.name,
      instituteId: user.instituteId,
      avatarUrl: user.source === 'auth-db' ? syncedAvatar : syncedAvatar || prev.avatarUrl,
      designation: user.specialization || user.courseName || prev.designation,
      batch: user.batch || prev.batch,
      phone: user.phone || prev.phone,
      email: user.email || prev.email,
      address: user.address || prev.address,
    }));
  }, [user]);

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    name: trainerProfile.name,
    designation: trainerProfile.designation,
    phone: trainerProfile.phone,
    avatarUrl: trainerProfile.avatarUrl,
  });

  const [notesList, setNotesList] = useState([]);
  const [noteTitle, setNoteTitle] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadingNote, setUploadingNote] = useState(false);
  const noteFileInputRef = useRef(null);

  const [apiBase, setApiBase] = useState(getInitialApiBase());
  const [startingSessionId, setStartingSessionId] = useState('');
  const startingSessionRef = useRef('');
  const [pendingJoinRequests, setPendingJoinRequests] = useState([]);
  const [questionBanner, setQuestionBanner] = useState(null);
  const [joinBanner, setJoinBanner] = useState(null);
  const questionBannerTimerRef = useRef(null);
  const joinBannerTimerRef = useRef(null);
  const seenJoinIdsRef = useRef(new Set());
  const seenQuestionIdsRef = useRef(new Set());
  const socketRef = useRef(null);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 4000);
  };

  const showQuestionBanner = (msg) => {
    if (!msg || !msg.text) return;
    if (msg.id && seenQuestionIdsRef.current.has(msg.id)) return;
    if (msg.id) seenQuestionIdsRef.current.add(msg.id);
    if (questionBannerTimerRef.current) clearTimeout(questionBannerTimerRef.current);
    const senderName = msg.sender || msg.studentName || 'Student';
    setQuestionBanner({
      id: msg.id || `q-${Date.now()}`,
      sender: senderName,
      studentId: msg.studentId,
      text: msg.text,
      timestamp: msg.timestamp || 'Just now',
    });
    triggerTrainerAlert('qa', senderName, msg.text);
    questionBannerTimerRef.current = setTimeout(() => {
      setQuestionBanner(null);
    }, 4000);
  };

  const syncJoinRequestsWithAlert = (requests) => {
    if (!Array.isArray(requests)) return;
    setPendingJoinRequests(requests);
    const currentKeys = new Set();
    let newestReq = null;
    requests.forEach((r) => {
      const key = String(r?.instituteId || r?.studentId || '').trim().toUpperCase();
      if (!key) return;
      currentKeys.add(key);
      if (!seenJoinIdsRef.current.has(key)) {
        seenJoinIdsRef.current.add(key);
        newestReq = r;
      }
    });
    Array.from(seenJoinIdsRef.current).forEach((k) => {
      if (!currentKeys.has(k)) seenJoinIdsRef.current.delete(k);
    });
    if (newestReq) {
      const sName = newestReq.name || newestReq.instituteId || 'Student';
      if (joinBannerTimerRef.current) clearTimeout(joinBannerTimerRef.current);
      setJoinBanner(newestReq);
      triggerTrainerAlert('join', sName, 'Wants to join the live class');
      joinBannerTimerRef.current = setTimeout(() => {
        setJoinBanner(null);
      }, 4500);
    }
  };

  useEffect(() => {
    resolveWorkingApiBase().then((host) => setApiBase(host));
  }, []);

  const liveSessionRef = useRef(liveSession);
  useEffect(() => {
    liveSessionRef.current = liveSession;
    if (liveSession?.sessionId && socketRef.current?.connected) {
      socketRef.current.emit('join_class', {
        roomId: liveSession.sessionId,
        user: {
          instituteId: user?.instituteId || 'TR-101',
          name: user?.name || 'Faculty Mentor',
          role: 'trainer',
        },
      });
    }
  }, [liveSession, user]);

  const sortSessionsNewestFirst = (list) =>
    Array.isArray(list)
      ? [...list].sort(
          (a, b) =>
            new Date(b?.updatedAt || b?.createdAt || 0).getTime() -
            new Date(a?.updatedAt || a?.createdAt || 0).getTime()
        )
      : [];

  useEffect(() => {
    if (!apiBase) return;
    let cancelled = false;
    let activeSocket = null;
    let interval = null;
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
          const rooms = new Set(['SES-LIVE-101']);
          if (liveSessionRef.current?.sessionId) rooms.add(liveSessionRef.current.sessionId);
          rooms.forEach((rid) => {
            socket.emit('join_class', {
              roomId: rid,
              user: {
                instituteId: user?.instituteId || 'TR-101',
                name: user?.name || 'Faculty Mentor',
                role: 'trainer',
              },
        });
      });
    });

    socket.on('join_requests_updated', (requests) => {
      if (Array.isArray(requests)) syncJoinRequestsWithAlert(requests);
    });

    socket.on('raised_hands_updated', (list) => {
      if (!Array.isArray(list)) return;
      const map = {};
      list.forEach((h) => {
        if (h && h.studentId) map[h.studentId] = { studentId: h.studentId, name: h.name || 'Student' };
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

    socket.on('sessions_updated', ({ liveSession: nextLive, upcomingSessions: nextUpcoming }) => {
      setLiveSession(nextLive || null);
      setIsBroadcasting(Boolean(nextLive));
      setUpcomingSessions(sortSessionsNewestFirst(nextUpcoming));
      setIsSessionsLoading(false);
    });

    const fetchLiveAlerts = async () => {
      const activeRoomId = liveSessionRef.current?.sessionId;
      if (!activeRoomId) return;
      try {
        const res = await authFetch(`${apiBase}/api/sessions/${activeRoomId}/join-requests`);
        if (res.ok) {
          const data = await res.json();
          if (data.success && Array.isArray(data.pendingRequests)) {
            syncJoinRequestsWithAlert(data.pendingRequests);
          }
        }
      } catch (err) {}
      try {
        const resH = await authFetch(`${apiBase}/api/sessions/${activeRoomId}/hand-raises`);
        if (resH.ok) {
          const dataH = await resH.json();
          if (dataH.success && Array.isArray(dataH.raisedHands)) {
            const map = {};
            dataH.raisedHands.forEach((h) => {
              if (h && h.studentId) map[h.studentId] = { studentId: h.studentId, name: h.name || 'Student' };
            });
            setRaisedHands(map);
          }
        }
      } catch (err) {}
    };

    fetchLiveAlerts();
    interval = setInterval(fetchLiveAlerts, 2500);
      } catch (_) {}
    })();

    return () => {
      cancelled = true;
      if (interval) clearInterval(interval);
      if (questionBannerTimerRef.current) clearTimeout(questionBannerTimerRef.current);
      if (joinBannerTimerRef.current) clearTimeout(joinBannerTimerRef.current);
      if (activeSocket) activeSocket.disconnect();
    };
  }, [apiBase, user]);

  useEffect(() => {
    if (!apiBase) return;
    async function fetchData() {
      try {
        const res = await authFetch(`${apiBase}/api/sessions`);
        const data = await res.json();
        if (res.ok && data.success) {
          setLiveSession(data.liveSession || null);
          setIsBroadcasting(Boolean(data.liveSession));
          setUpcomingSessions(sortSessionsNewestFirst(data.upcomingSessions));
        }
      } catch (err) {} finally {
        setIsSessionsLoading(false);
      }
      try {
        const resN = await authFetch(`${apiBase}/api/notes`);
        const dataN = await resN.json();
        if (resN.ok && dataN.success && Array.isArray(dataN.notes)) {
          setNotesList(dataN.notes);
        }
      } catch (err) {}
      try {
        const resT = await authFetch(`${apiBase}/api/trainers`);
        const dataT = await resT.json();
        if (resT.ok && dataT.success && Array.isArray(dataT.trainers)) {
          const mapped = dataT.trainers.map((t) => ({
            trainerId: t.instituteId,
            name: t.name,
            displayName: t.name,
            role: t.specialization || t.courseName || 'Faculty Mentor',
            shortRole: t.courseName || t.specialization || 'Faculty',
            avatar: extractSyncedTrainerAvatar(t),
            phone: t.phone || '',
            email: t.email || '',
          }));
          setFacultyTrainers(mapped);
          if (mapped.length > 0) {
            setScheduleForm((prev) => {
              const matched = mapped.find((m) => m.trainerId === prev.trainerId);
              if (matched) {
                if (prev.trainerAvatar === matched.avatar) return prev;
                return { ...prev, trainerAvatar: matched.avatar };
              }
              return {
                ...prev,
                trainerId: mapped[0].trainerId,
                trainerName: mapped[0].name,
                trainerAvatar: mapped[0].avatar,
              };
            });
          }
        }
      } catch (err) {}
      try {
        const resB = await authFetch(`${apiBase}/api/batches`);
        const dataB = await resB.json();
        if (resB.ok && dataB.success && Array.isArray(dataB.batches)) {
          setInstituteBatches(dataB.batches);
          const defaultB = dataB.batches.find((b) => b.isOnline) || dataB.batches[0];
          if (defaultB) {
            setScheduleForm((prev) =>
              prev.batchId
                ? prev
                : {
                    ...prev,
                    batchId: defaultB.batchId,
                    batch: defaultB.batchName,
                    moduleName: prev.moduleName || defaultB.currentModule || '',
                  }
            );
          }
        }
      } catch (err) {}
    }
    fetchData();
  }, [apiBase, activeNav]);

  const handleAdmitStudent = async (studentReq, approved = true) => {
    if (!studentReq) return;
    const studentId = studentReq.instituteId || studentReq.studentId || studentReq;
    const studentName = studentReq.name || studentId;
    const reqRoomId = studentReq.roomId || studentReq.sessionId || liveSession?.sessionId || 'SES-LIVE-101';
    setPendingJoinRequests((prev) => prev.filter((r) => (r.instituteId || r.studentId || r) !== studentId));
    if (socketRef.current) {
      socketRef.current.emit('trainer_respond_join', {
        roomId: reqRoomId,
        studentId,
        approved,
      });
    }
    if (apiBase) {
      try {
        await authFetch(`${apiBase}/api/sessions/${reqRoomId}/respond-join`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ studentId, approved }),
        });
      } catch (err) {}
    }
    showToast(approved ? `Admitted ${studentName} into the Live Class!` : `Declined ${studentName}`);
  };

  const getTrainerIdForSession = (ses) => ses.trainerId || '';

  const resolveSessionTrainerAvatar = (ses) => {
    if (!ses) return '';
    const sid = getTrainerIdForSession(ses);
    const matched = facultyTrainers.find(
      (t) =>
        (sid && t.trainerId === sid) ||
        (ses.trainerName && t.name?.toLowerCase() === ses.trainerName.toLowerCase())
    );
    if (matched) return matched.avatar;
    if (
      (sid && trainerProfile.instituteId && sid === trainerProfile.instituteId) ||
      (ses.trainerName &&
        trainerProfile.name &&
        ses.trainerName.toLowerCase() === trainerProfile.name.toLowerCase())
    ) {
      return trainerProfile.avatarUrl || '';
    }
    if (ses.trainerAvatar && ses.trainerAvatar !== './assets/trainer_avatar.jpg') {
      return normalizeAssetUrl(ses.trainerAvatar, '');
    }
    return '';
  };

  const filteredUpcomingSessions = upcomingSessions.filter((ses) => {
    if (selectedFilterTab === 'Today' && ses.dayCategory !== 'today') return false;
    if (selectedFilterTab === 'Tomorrow' && ses.dayCategory !== 'tomorrow' && !ses.repeatsTomorrow) return false;
    return true;
  });

  const allTimetableSessions = [...(liveSession ? [liveSession] : []), ...upcomingSessions].filter((ses) => {
    if (selectedFacultyFilter === 'all') return true;
    return getTrainerIdForSession(ses) === selectedFacultyFilter;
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
      avatarUrl: editForm.avatarUrl !== undefined ? editForm.avatarUrl : trainerProfile.avatarUrl,
    };
    setTrainerProfile(updated);
    try {
      localStorage.setItem(`rizeworld_trainer_profile_${updated.instituteId || 'default'}`, JSON.stringify(updated));
    } catch (err) {}
    setIsEditModalOpen(false);
    showToast('Trainer profile updated successfully!');
  };

  const handleCustomImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      setEditForm((prev) => ({ ...prev, avatarUrl: event.target.result }));
    };
    reader.readAsDataURL(file);
  };

  const handleBannerCutoutUpload = (e, onLoaded) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      showToast('Please select a PNG cutout image under 6 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      if (typeof event.target?.result === 'string') {
        onLoaded(event.target.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const openRescheduleModal = (ses) => {
    const parsed = parseSessionDayAndTimes(ses);
    const defaultSlot = buildFormattedTimeSlot(parsed.day, parsed.startTime, parsed.endTime).timeSlot;
    const defaultBatch = instituteBatches.find((b) => b.isOnline) || instituteBatches[0] || null;
    setRescheduleModalSession(ses);
    setRescheduleForm({
      ...parsed,
      title: ses?.title || '',
      trainerId: ses?.trainerId || '',
      trainerName: ses?.trainerName || '',
      trainerAvatar: ses?.trainerAvatar || '',
      batchId: ses?.batchId || defaultBatch?.batchId || '',
      batch: ses?.batch || defaultBatch?.batchName || 'Online Live Batch',
      moduleName: ses?.moduleName || (ses?.domain && ses.domain !== 'Marketing' ? ses.domain : '') || '',
      durationDays: Number(ses?.durationDays) || 30,
      customTimeText: ses?.timeSlot || defaultSlot,
      bannerImage: ses?.bannerImage || '',
    });
  };

  const resolveFinalTimeFields = (form) => {
    const fallback = buildFormattedTimeSlot(form.day, form.startTime, form.endTime);
    const typed = (form.customTimeText || '').trim();
    if (!typed) return fallback;
    const lower = typed.toLowerCase();
    const dayCategory = lower.includes('tomorrow')
      ? 'tomorrow'
      : lower.includes('today')
      ? 'today'
      : fallback.dayCategory;
    const countdownBadge = typed.split(/[–-]/)[0]?.trim() || typed;
    return { timeSlot: typed, countdownBadge, dayCategory };
  };

  const handleSaveRescheduledTime = async (e) => {
    e?.preventDefault();
    if (!rescheduleModalSession) return;
    const { timeSlot, countdownBadge, dayCategory } = resolveFinalTimeFields(rescheduleForm);
    const targetId = rescheduleModalSession.sessionId;
    const resolvedDays = Math.max(1, Math.min(365, Number(rescheduleForm.durationDays) || 30));
    const cleanTitle = (rescheduleForm.title || '').trim() || rescheduleModalSession.title || 'Live Class';

    let updatedFromServer = null;
    if (apiBase) {
      try {
        const res = await authFetch(`${apiBase}/api/sessions/${targetId}/reschedule`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: cleanTitle,
            trainerId: rescheduleForm.trainerId || undefined,
            trainerName: rescheduleForm.trainerName || undefined,
            trainerAvatar: rescheduleForm.trainerAvatar || undefined,
            batchId: rescheduleForm.batchId ?? '',
            batch: rescheduleForm.batch || undefined,
            moduleName: rescheduleForm.moduleName ?? '',
            domain: rescheduleForm.moduleName || rescheduleModalSession.domain || 'Marketing',
            timeSlot,
            dayCategory,
            countdownBadge,
            dailyStartTime: rescheduleForm.startTime,
            dailyEndTime: rescheduleForm.endTime,
            durationDays: resolvedDays,
            bannerImage: rescheduleForm.bannerImage ?? '',
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          showToast(data.message || 'Failed to update class');
          return;
        }
        updatedFromServer = data.session || null;
      } catch (err) {
        showToast('Backend unreachable. Could not update class.');
        return;
      }
    }

    if (liveSession && liveSession.sessionId === targetId) {
      setLiveSession((prev) =>
        prev
          ? {
              ...prev,
              ...(updatedFromServer || {
                title: cleanTitle,
                trainerId: rescheduleForm.trainerId || prev.trainerId,
                trainerName: rescheduleForm.trainerName || prev.trainerName,
                batchId: rescheduleForm.batchId ?? prev.batchId,
                batch: rescheduleForm.batch || prev.batch,
                moduleName: rescheduleForm.moduleName ?? prev.moduleName,
                timeSlot,
                dayCategory,
                durationDays: resolvedDays,
                bannerImage: rescheduleForm.bannerImage ?? '',
              }),
            }
          : prev
      );
    } else {
      setUpcomingSessions((prev) =>
        prev.map((s) =>
          s.sessionId === targetId
            ? {
                ...s,
                ...(updatedFromServer || {
                  title: cleanTitle,
                  trainerId: rescheduleForm.trainerId || s.trainerId,
                  trainerName: rescheduleForm.trainerName || s.trainerName,
                  batchId: rescheduleForm.batchId ?? s.batchId,
                  batch: rescheduleForm.batch || s.batch,
                  moduleName: rescheduleForm.moduleName ?? s.moduleName,
                  timeSlot,
                  countdownBadge,
                  dayCategory,
                  durationDays: resolvedDays,
                  bannerImage: rescheduleForm.bannerImage ?? '',
                }),
              }
            : s
        )
      );
    }

    setRescheduleModalSession(null);
    showToast('Class updated and synced to students!');
  };

  const handlePublishSchedule = async (e) => {
    e?.preventDefault();
    if (!scheduleForm.title.trim()) {
      showToast('Please enter a topic title for the scheduled class.');
      return;
    }
    const { timeSlot, countdownBadge, dayCategory } = resolveFinalTimeFields(scheduleForm);
    const resolvedDays = Math.max(1, Math.min(365, Number(scheduleForm.durationDays) || 30));
    const defaultBatch = instituteBatches.find((b) => b.isOnline) || instituteBatches[0] || null;
    const resolvedBatchId = scheduleForm.batchId || defaultBatch?.batchId || '';
    const resolvedBatchName =
      scheduleForm.batch || defaultBatch?.batchName || 'Online Live Batch';
    const resolvedModule = (scheduleForm.moduleName || '').trim();

    const newSession = {
      sessionId: `SES-SCH-${Date.now()}`,
      title: scheduleForm.title.trim(),
      trainerId: scheduleForm.trainerId || user?.instituteId || 'TR-101',
      trainerName: scheduleForm.trainerName || user?.name || 'Faculty Mentor',
      trainerAvatar: scheduleForm.trainerAvatar || '',
      batchId: resolvedBatchId,
      batch: resolvedBatchName,
      moduleName: resolvedModule,
      domain: resolvedModule || scheduleForm.domain || 'Marketing',
      dayCategory,
      timeSlot,
      countdownBadge,
      durationDays: resolvedDays,
      dailyStartTime: scheduleForm.startTime,
      dailyEndTime: scheduleForm.endTime,
      isRecurring: resolvedDays > 1,
      roomCode: `RW-${Math.floor(100 + Math.random() * 899)}`,
      avatar: scheduleForm.bannerImage ? './assets/featured_course_girl.jpg' : scheduleForm.trainerAvatar || './assets/featured_course_girl.jpg',
      bannerImage: scheduleForm.bannerImage || '',
    };
    let savedSession = newSession;
    if (apiBase) {
      try {
        const res = await authFetch(`${apiBase}/api/sessions/create`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newSession),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          showToast(data.message || 'Failed to publish schedule');
          return;
        }
        if (data.session) savedSession = data.session;
      } catch (err) {
        showToast('Backend unreachable. Please verify server on port 5001.');
        return;
      }
    }
    setUpcomingSessions((prev) => [
      savedSession,
      ...prev.filter((s) => s.sessionId !== savedSession.sessionId),
    ]);
    setIsScheduleModalOpen(false);
    const defaultTrn = facultyTrainers[0] || {
      trainerId: user?.instituteId || '',
      name: user?.name || 'Faculty Mentor',
      avatar: '',
    };
    setScheduleForm({
      title: '',
      trainerId: defaultTrn.trainerId,
      trainerName: defaultTrn.name,
      trainerAvatar: defaultTrn.avatar,
      batchId: defaultBatch?.batchId || '',
      batch: defaultBatch?.batchName || 'Online Live Batch',
      moduleName: defaultBatch?.currentModule || '',
      day: 'Today',
      startTime: '17:00',
      endTime: '18:30',
      durationDays: 30,
      customTimeText: 'Today • 05:00 PM – 06:30 PM',
      domain: 'Marketing',
      bannerImage: '',
    });
    setActiveNav('schedule');
    showToast(`Daily class scheduled for ${resolvedDays} ${resolvedDays === 1 ? 'day' : 'days'}!`);
  };

  const handleEndLiveSession = async (sessionId) => {
    const targetId = sessionId || liveSession?.sessionId;
    if (!targetId) return;
    let returnedSession = null;
    try {
      const res = await authFetch(`${apiBase}/api/sessions/${targetId}/toggle-live`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ startLive: false }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.session) {
        returnedSession = data.session;
      }
    } catch (err) {}
    setLiveSession(null);
    setIsBroadcasting(false);
    if (returnedSession && returnedSession.status === 'upcoming') {
      setUpcomingSessions((prev) => [
        returnedSession,
        ...prev.filter((s) => s.sessionId !== returnedSession.sessionId),
      ]);
    }
    showToast('Live broadcast paused — scheduled class remains active for re-entry.');
  };

  const handleStartClassSession = async (ses) => {
    const targetSession = ses || {
      sessionId: 'SES-LIVE-101',
      title: 'Live Studio Session',
      trainerId: trainerProfile.instituteId || 'RW-TRN-104',
      trainerName: trainerProfile.name || 'Prof. Neha Sharma',
      trainerAvatar: trainerProfile.avatarUrl || './assets/trainer_avatar.jpg',
      batch: 'AI & Digital Marketing',
      dayCategory: 'today',
      timeSlot: 'Today • Live Now',
    };
    if (startingSessionRef.current) return;
    startingSessionRef.current = targetSession.sessionId;
    setStartingSessionId(targetSession.sessionId);

    const payload = {
      startLive: true,
      title: targetSession.title,
      trainerId: targetSession.trainerId,
      trainerName: targetSession.trainerName,
      batchId: targetSession.batchId,
      batch: targetSession.batch,
      moduleName: targetSession.moduleName,
      domain: targetSession.domain,
      dayCategory: targetSession.dayCategory,
      timeSlot: targetSession.timeSlot,
      roomCode: targetSession.roomCode,
    };

    try {
      const activeBase = apiBase || (await resolveWorkingApiBase());
      if (activeBase) {
        for (let attempt = 0; attempt < 2; attempt++) {
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 15000);
          try {
            const res = await authFetch(`${activeBase}/api/sessions/${targetSession.sessionId}/toggle-live`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
              signal: controller.signal,
            });
            const data = await res.json();
            if (res.ok && data.success && data.session) {
              setLiveSession(data.session);
              setUpcomingSessions((prev) => prev.filter((item) => item.sessionId !== data.session.sessionId));
              if (onStartLive) onStartLive(data.session);
              return;
            }
          } catch (attemptErr) {
            if (attempt === 1) throw attemptErr;
          } finally {
            clearTimeout(timeout);
          }
        }
        showToast('Unable to mark class LIVE on server. Please try again.');
        return;
      }
    } catch (err) {
      showToast('Server slow or unreachable. Please tap Start Class again.');
      return;
    } finally {
      startingSessionRef.current = '';
      setStartingSessionId('');
    }
    if (onStartLive) onStartLive(targetSession);
  };

  const handleDeleteSession = async (sessionId) => {
    if (!apiBase) return;
    try {
      const res = await authFetch(`${apiBase}/api/sessions/${sessionId}`, { method: 'DELETE' });
      if (!res.ok) {
        showToast('Failed to remove scheduled class');
        return;
      }
      setLiveSession((prev) => (prev?.sessionId === sessionId ? null : prev));
      setUpcomingSessions((prev) => prev.filter((s) => s.sessionId !== sessionId));
      showToast('Scheduled class removed.');
    } catch (err) {
      showToast('Backend unreachable.');
    }
  };

  const handleNoteFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const sizeKb = Math.max(1, Math.round(file.size / 1024));
    const sizeLabel = sizeKb >= 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${sizeKb} KB`;
    const reader = new FileReader();
    reader.onload = () => {
      const prevAutoName = selectedFile?.name || '';
      setSelectedFile({
        name: file.name,
        type: file.type || 'application/octet-stream',
        sizeLabel,
        dataUrl: typeof reader.result === 'string' ? reader.result : '',
      });
      setNoteTitle((curr) => (!curr.trim() || curr.trim() === prevAutoName ? file.name : curr));
    };
    reader.readAsDataURL(file);
  };

  const handleUploadNote = async (e) => {
    e?.preventDefault();
    const resolvedTitle = noteTitle.trim() || selectedFile?.name || '';
    if (!resolvedTitle) {
      showToast('Please select a file or enter a note title.');
      return;
    }
    setUploadingNote(true);
    try {
      const res = await authFetch(`${apiBase}/api/notes/upload`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: resolvedTitle,
          subject: 'Study Material',
          trainerName: trainerProfile.name || user?.name || 'Faculty Mentor',
          trainerId: trainerProfile.instituteId || user?.instituteId || 'TR-101',
          fileName: selectedFile?.name || `${resolvedTitle.replace(/\s+/g, '_')}.txt`,
          fileType: selectedFile?.type || 'text/plain',
          fileSize: selectedFile?.sizeLabel || '18 KB',
          fileData: selectedFile?.dataUrl || '',
        }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.note) {
        setNotesList((prev) => [data.note, ...prev.filter((n) => n.noteId !== data.note.noteId)]);
        setNoteTitle('');
        setSelectedFile(null);
        if (noteFileInputRef.current) noteFileInputRef.current.value = '';
        showToast('Notes published to students!');
      } else {
        showToast(data.message || 'Failed to publish notes.');
      }
    } catch (err) {
      showToast('Backend unreachable. Could not upload note.');
    } finally {
      setUploadingNote(false);
    }
  };

  const handleDeleteNote = async (noteId) => {
    setNotesList((prev) => prev.filter((n) => n.noteId !== noteId));
    if (apiBase) {
      try {
        await authFetch(`${apiBase}/api/notes/${noteId}`, { method: 'DELETE' });
      } catch (e) {}
    }
    showToast('Note deleted.');
  };

  return (
    <div
      className="min-h-screen w-full overflow-x-hidden flex flex-col bg-[#F7F8FA] text-slate-900 select-none relative"
      style={{ fontFamily: "'Poppins', 'Plus Jakarta Sans', sans-serif" }}
    >
      {/* Top Bar (Exact Match to Reference Screenshots) */}
      <div className="w-full px-5 sm:px-8 pt-3 pb-2 flex items-center justify-between shrink-0 z-20">
        {activeNav === 'profile' ? (
          <div className="w-full flex items-center justify-between">
            <button
              type="button"
              onClick={() => setActiveNav('studio')}
              className="w-11 h-11 rounded-full bg-white shadow-sm border border-slate-200/60 flex items-center justify-center text-slate-800 active:scale-95 transition-transform cursor-pointer"
              title="Back to Home"
            >
              <FiMenu size={20} />
            </button>
            <h3 className="text-sm font-black text-slate-900 tracking-tight">Trainer Profile</h3>
            <div className="w-11" />
          </div>
        ) : (
          <div className="w-full flex items-center justify-between">
            {/* Left: Official Institute Logo */}
            <div className="flex items-center gap-2 cursor-pointer" onClick={() => setActiveNav('studio')}>
              <img
                src="./assets/rizeworld_logo.png"
                alt="RizeWorld Institute"
                className="h-10 w-auto object-contain"
                onError={(e) => {
                  e.currentTarget.src = './assets/rizeworld-logo.png';
                }}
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
                className="w-10 h-10 rounded-full overflow-hidden border-2 border-white bg-slate-100 shadow-xs ring-2 ring-slate-100 shrink-0 active:scale-95 transition-transform cursor-pointer flex items-center justify-center"
                title="Trainer Profile"
              >
                <TrainerAvatarContent
                  avatarUrl={trainerProfile.avatarUrl}
                  altName={trainerProfile.name}
                  hasError={avatarLoadError}
                  onError={() => setAvatarLoadError(true)}
                  iconSize={19}
                />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Floating 2.8s Student Ask-Trainer Alert Banner */}
      {questionBanner && (
        <div
          onClick={() => {
            setQuestionBanner(null);
            if (onStartLive) {
              onStartLive({
                ...(liveSession || {
                  sessionId: 'SES-LIVE-101',
                  title: 'Live Studio Session',
                  batch: 'AI & Digital Marketing',
                }),
                openQaTab: true,
                selectedStudentId: questionBanner.studentId,
              });
            }
          }}
          className="fixed top-3 left-1/2 -translate-x-1/2 z-[70] w-[calc(100%-24px)] max-w-md bg-slate-900/95 backdrop-blur-md text-white rounded-2xl px-4 py-3 shadow-2xl border border-amber-400/45 flex items-center gap-3 cursor-pointer"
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

      {/* Floating Student Join-Request Alert Banner (Shown across ALL Trainer Dashboard Screens) */}
      {joinBanner && (
        <div
          onClick={() => setJoinBanner(null)}
          className="fixed top-3 left-1/2 -translate-x-1/2 z-[71] w-[calc(100%-24px)] max-w-md bg-slate-900/95 backdrop-blur-md text-white rounded-2xl px-4 py-3 shadow-2xl border border-blue-400/50 flex items-center gap-3 cursor-pointer"
          style={{ marginTop: questionBanner ? '64px' : '0px' }}
        >
          <div className="w-9 h-9 rounded-full bg-blue-600 text-white font-black text-sm flex items-center justify-center shrink-0">
            {(joinBanner.name || 'S').slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold text-blue-300 truncate">{joinBanner.name || 'Student'}</span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-blue-400/15 text-blue-200 shrink-0">
                Join Request
              </span>
            </div>
            <p className="text-xs text-slate-100 truncate mt-0.5">Wants to join Live Class</p>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setJoinBanner(null);
              handleAdmitStudent(joinBanner, true);
            }}
            className="px-3 py-1.5 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] font-bold shrink-0 cursor-pointer"
          >
            Admit
          </button>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 w-full px-5 sm:px-8 pt-2 pb-28 space-y-6">
        {toastMsg && (
          <div className="bg-slate-900 text-white text-xs font-semibold px-4 py-2.5 rounded-2xl shadow-md">
            {toastMsg}
          </div>
        )}

        {/* Real-time Student Hand Raised Banner */}
        {Object.keys(raisedHands).length > 0 && (
          <div className="bg-gradient-to-r from-amber-500 via-amber-400 to-orange-400 text-slate-950 rounded-[24px] p-4 shadow-xl shadow-amber-500/20 border border-amber-300">
            <div className="flex items-center justify-between gap-3 flex-wrap sm:flex-nowrap">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-slate-950 text-amber-400 flex items-center justify-center text-xl shrink-0 shadow-sm">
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
                  onClick={() => onStartLive && onStartLive(liveSession)}
                  className="px-4 py-2 rounded-full bg-slate-950 text-white font-black text-xs shadow-md hover:bg-slate-800 active:scale-95 transition-all cursor-pointer"
                >
                  Enter Class →
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Real-time Incoming Student Join Requests Banner */}
        {pendingJoinRequests.length > 0 && (
          <div className="bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 text-white rounded-[24px] p-4 shadow-xl shadow-blue-500/25 border border-blue-400/30">
            <div className="flex items-center justify-between gap-3 flex-wrap sm:flex-nowrap">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center text-xl shrink-0">
                  🔔
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] font-black uppercase tracking-wider bg-white/20 px-2 py-0.5 rounded-full">
                    Live Student Join Request ({pendingJoinRequests.length})
                  </span>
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
                  className="px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 text-white font-bold text-xs cursor-pointer"
                >
                  Decline
                </button>
                <button
                  type="button"
                  onClick={() => handleAdmitStudent(pendingJoinRequests[0], true)}
                  className="px-4 py-2 rounded-full bg-white text-blue-600 font-black text-xs shadow-md hover:bg-blue-50 cursor-pointer"
                >
                  Admit
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleAdmitStudent(pendingJoinRequests[0], true);
                    if (onStartLive) onStartLive(liveSession);
                  }}
                  className="px-4 py-2 rounded-full bg-emerald-400 text-slate-950 font-black text-xs shadow-md hover:bg-emerald-300 cursor-pointer flex items-center gap-1"
                >
                  <span>Admit & Enter</span>
                  <span>→</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {activeNav === 'profile' ? (
          /* TRAINER PROFILE VIEW */
          <div className="max-w-3xl mx-auto space-y-4 pt-1">
            <div className="bg-white rounded-[32px] p-6 shadow-sm border border-slate-100">
              <div className="flex items-center justify-center">
                <div className="relative">
                  <div className="w-28 h-28 rounded-full border-4 border-white shadow-xl bg-slate-100 overflow-hidden ring-4 ring-slate-200/70 flex items-center justify-center">
                    <TrainerAvatarContent
                      avatarUrl={trainerProfile.avatarUrl}
                      altName={trainerProfile.name}
                      hasError={avatarLoadError}
                      onError={() => setAvatarLoadError(true)}
                      iconSize={46}
                      iconClassName="stroke-[1.75]"
                    />
                  </div>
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

              <div className="text-center mt-4 space-y-1">
                <h2 className="text-2xl font-black text-slate-900 tracking-tight leading-tight">
                  {trainerProfile.name}
                </h2>
                <p className="text-xs font-semibold text-slate-500">{trainerProfile.designation}</p>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-100 rounded-full border border-slate-200/60 text-[10px] font-bold text-slate-600 mt-1">
                  <span>ID: {trainerProfile.instituteId}</span>
                  <span>•</span>
                  <span className="text-emerald-700 flex items-center gap-1">
                    <FiCheckCircle size={10} className="text-emerald-600" />
                    Verified Faculty
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-[28px] p-5 border border-slate-100 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-black text-slate-900">Faculty Details</h4>
                <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-100 px-2.5 py-0.5 rounded-full">
                  Senior Faculty
                </span>
              </div>
              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-50">
                  <span className="font-semibold text-slate-400 shrink-0">Department / Course</span>
                  <span className="font-bold text-slate-800 text-right">{trainerProfile.designation}</span>
                </div>
                <div className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-50">
                  <span className="font-semibold text-slate-400 shrink-0">Assigned Batches</span>
                  <span className="font-bold text-slate-800 text-right">{trainerProfile.batch || 'AI & Digital Marketing'}</span>
                </div>
                <div className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-50">
                  <span className="font-semibold text-slate-400 shrink-0">Phone / WhatsApp</span>
                  <span className="font-bold text-slate-800 text-right">{trainerProfile.phone}</span>
                </div>
                <div className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-50">
                  <span className="font-semibold text-slate-400 shrink-0">Faculty Email</span>
                  <span className="font-bold text-slate-800 text-right truncate max-w-[220px]">{trainerProfile.email}</span>
                </div>
                {trainerProfile.address && (
                  <div className="flex items-center justify-between gap-2 py-1.5">
                    <span className="font-semibold text-slate-400 shrink-0">Address</span>
                    <span className="font-bold text-slate-800 text-right">{trainerProfile.address}</span>
                  </div>
                )}
              </div>
            </div>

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
          /* NOTES TAB (Exact Match to Reference Image 1) */
          <div className="space-y-4 pt-1">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-slate-900">Upload Study Material</h2>
              <span className="text-xs font-bold text-slate-500 bg-white px-3 py-1 rounded-full shadow-sm border border-slate-100">
                {notesList.length} Uploaded
              </span>
            </div>

            <form onSubmit={handleUploadNote} className="bg-white rounded-[28px] p-5 border border-slate-100 shadow-sm space-y-3">
              <input
                ref={noteFileInputRef}
                type="file"
                accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.png,.jpg,.jpeg,application/pdf,image/*,*/*"
                onChange={handleNoteFileSelect}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => noteFileInputRef.current?.click()}
                className="w-full py-4 px-4 rounded-2xl border-2 border-dashed border-blue-200 bg-blue-50/50 hover:bg-blue-50 text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-1.5"
              >
                <FiUploadCloud size={22} className="text-[#005FE6]" />
                <span className="text-xs font-extrabold text-slate-900">
                  {selectedFile ? selectedFile.name : 'Choose PDF / File from Device'}
                </span>
                <span className="text-[11px] font-medium text-slate-500">
                  {selectedFile
                    ? `${selectedFile.sizeLabel} • Click to change file`
                    : 'Click to open My Files (PDF, Docs, Slides, Images)'}
                </span>
              </button>
              <input
                type="text"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder={selectedFile?.name || 'Note Title (auto-filled from file name)'}
                className="w-full px-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
              />
              <button
                type="submit"
                disabled={uploadingNote}
                className="w-full py-3 rounded-2xl bg-[#0B172A] hover:bg-slate-900 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm active:scale-95 transition-transform cursor-pointer"
              >
                <FiUploadCloud size={16} />
                <span>{uploadingNote ? 'Publishing...' : 'Publish Notes to Students'}</span>
              </button>
            </form>

            <div className="space-y-3">
              {notesList.length === 0 ? (
                <div className="bg-white rounded-[26px] p-6 border border-slate-100 shadow-sm text-center">
                  <p className="text-sm font-bold text-slate-700">No notes uploaded yet</p>
                  <p className="text-xs text-slate-400 mt-1">Select a PDF or file above to publish to students.</p>
                </div>
              ) : (
                notesList.map((note) => (
                  <div
                    key={note.noteId}
                    className="bg-white rounded-[26px] p-4 border border-slate-100 shadow-sm flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                        <FiFileText size={18} />
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-sm font-bold text-slate-900 truncate">{note.title}</h4>
                        <p className="text-[11px] text-slate-400 truncate">
                          {note.fileName || note.title} • {note.fileSize || '18 KB'} • {note.uploadedDate || 'Today'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteNote(note.noteId)}
                      className="w-9 h-9 rounded-full bg-red-50 text-red-500 flex items-center justify-center hover:bg-red-100 shrink-0 cursor-pointer transition-colors"
                      title="Delete Note"
                    >
                      <FiTrash2 size={15} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : activeNav === 'schedule' ? (
          /* SCHEDULE TAB (Exact Match to Reference Images 2 & 3) */
          <div className="space-y-4 pt-1 pb-16">
            <div className="flex items-center justify-between px-1">
              <div>
                <span className="text-[11px] font-semibold text-slate-400">Master Institute Roster</span>
                <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight leading-tight">
                  Faculty Schedule & Timetable
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsScheduleModalOpen(true)}
                className="px-3.5 py-1.5 rounded-full bg-[#005FE6] hover:bg-[#0052c9] text-white text-xs font-black shadow-md flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all"
              >
                <FiPlus size={14} />
                <span>Schedule Class</span>
              </button>
            </div>

            {/* Real Faculty Summary Cards from Backend */}
            {facultyTrainers.length === 0 ? (
              <div className="bg-white rounded-[20px] p-4 border border-slate-100 text-center text-xs font-semibold text-slate-400">
                No faculty trainers found in database.
              </div>
            ) : (
            <div className={`grid ${facultyTrainers.length === 1 ? 'grid-cols-1' : facultyTrainers.length === 2 ? 'grid-cols-2' : 'grid-cols-3'} gap-2 sm:gap-2.5`}>
              {facultyTrainers.map((trn) => {
                const isSelected = selectedFacultyFilter === trn.trainerId;
                return (
                  <div
                    key={trn.trainerId}
                    onClick={() => setSelectedFacultyFilter(isSelected ? 'all' : trn.trainerId)}
                    className={`bg-white rounded-[20px] p-2.5 sm:p-3.5 border transition-all cursor-pointer flex flex-col justify-between text-center min-w-0 ${
                      isSelected
                        ? 'border-[#005FE6] ring-2 ring-blue-500/20 shadow-md bg-blue-50/20'
                        : 'border-slate-100 shadow-xs hover:border-slate-300'
                    }`}
                  >
                    <div className="w-10 h-10 rounded-full overflow-hidden mx-auto border-2 border-white bg-slate-100 shadow-xs flex items-center justify-center">
                      <TrainerAvatarContent avatarUrl={trn.avatar} altName={trn.name} iconSize={19} />
                    </div>
                    <div className="mt-2">
                      <div className="text-[11px] sm:text-xs font-black text-slate-900 truncate">{trn.name}</div>
                      <div className="text-[9px] sm:text-[10px] font-bold text-slate-400 truncate mt-0.5">
                        {trn.shortRole}
                      </div>
                    </div>
                    <div className="mt-2.5 pt-2 border-t border-slate-100 text-[10px] sm:text-[11px] font-extrabold text-[#005FE6]">
                      {allTimetableSessions.filter((s) => getTrainerIdForSession(s) === trn.trainerId).length} Classes
                    </div>
                  </div>
                );
              })}
            </div>
            )}

            {/* Faculty Quick Filter Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
              {[
                { id: 'all', label: `All Faculty (${facultyTrainers.length})` },
                ...facultyTrainers.map((trn) => ({
                  id: trn.trainerId,
                  label: trn.displayName || trn.name,
                })),
              ].map((fac) => (
                <button
                  key={fac.id}
                  type="button"
                  onClick={() => setSelectedFacultyFilter(fac.id)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer shrink-0 ${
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
                <span className="text-[11px] font-bold text-slate-400">{allTimetableSessions.length} Classes</span>
              </div>

              <div className="space-y-3">
                {allTimetableSessions.length === 0 ? (
                  <div className="bg-white rounded-[24px] p-6 text-center border border-slate-100 shadow-xs">
                    <p className="text-sm font-bold text-slate-700">No classes scheduled</p>
                    <p className="text-xs text-slate-400 mt-1">Click + Schedule to publish a class to Web, PC & Android.</p>
                  </div>
                ) : (
                allTimetableSessions.map((ses, idx) => (
                  <div
                    key={ses.sessionId || idx}
                    className={`bg-white rounded-[24px] p-4 border transition-all shadow-xs ${
                      ses.status === 'live' ? 'border-blue-400 ring-2 ring-blue-500/10' : 'border-slate-100'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <div
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            ses.status === 'live' ? 'bg-rose-500 animate-pulse' : 'bg-[#005FE6]'
                          }`}
                        />
                        <span className="text-xs font-black text-slate-900 truncate">{ses.timeSlot}</span>
                      </div>
                      <span
                        className={`text-[10px] font-black px-2.5 py-0.5 rounded-full ${
                          ses.status === 'live'
                            ? 'bg-rose-50 text-rose-600 border border-rose-200 animate-pulse'
                            : 'bg-blue-50 text-[#005FE6]'
                        }`}
                      >
                        {ses.status === 'live' ? '● LIVE NOW' : ses.countdownBadge || 'Scheduled'}
                      </span>
                    </div>

                    <div className="mt-3 flex items-start gap-3">
                      <div className="w-12 h-12 rounded-2xl overflow-hidden border border-slate-200 shrink-0 bg-slate-100 flex items-center justify-center">
                        <TrainerAvatarContent
                          avatarUrl={resolveSessionTrainerAvatar(ses)}
                          altName={ses.trainerName || 'Trainer'}
                          iconSize={22}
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
                        <h4 className="text-sm font-black text-slate-900 leading-snug mt-0.5">{ses.title}</h4>
                        <p className="text-[11px] font-medium text-slate-500 mt-0.5 truncate">
                          {ses.batch || 'AI & Digital Marketing'}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[10px] font-bold text-[#005FE6]">
                        {ses.status === 'live'
                          ? `${liveSession?.joinedCount || 0} Students • ${ses.scheduleBadge || 'Daily Schedule'}`
                          : ses.scheduleBadge || 'Timetable Confirmed'}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleDeleteSession(ses.sessionId)}
                          title="Delete scheduled class"
                          className="p-2 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 transition-all cursor-pointer border border-rose-200/70"
                        >
                          <FiTrash2 size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => openRescheduleModal(ses)}
                          className="px-3 py-2 rounded-full bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-[#005FE6] font-bold text-xs transition-all cursor-pointer flex items-center gap-1.5 border border-slate-200/70"
                          title="Set or Change Class Time"
                        >
                          <FiClock size={12} />
                          <span>Edit Time</span>
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(startingSessionId)}
                          onClick={() => handleStartClassSession(ses)}
                          className={`px-4 py-2 rounded-full font-black text-xs transition-all cursor-pointer flex items-center gap-1 disabled:opacity-70 ${
                            ses.status === 'live'
                              ? 'bg-[#005FE6] hover:bg-[#0052c9] text-white shadow-md shadow-blue-500/25'
                              : 'bg-[#0B172A] hover:bg-black text-white'
                          }`}
                        >
                          <span>
                            {startingSessionId === ses.sessionId
                              ? 'Starting...'
                              : ses.status === 'live'
                                ? 'Enter Room'
                                : 'Start / Host Class'}
                          </span>
                          <span>→</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))
                )}
              </div>
            </div>
          </div>
        ) : (
          /* HOME / STUDIO VIEW (Exact Match to Reference Images 4 & 5) */
          <div className="space-y-4 pt-1 pb-16">
            <div className="flex items-center justify-between px-1">
              <div>
                <span className="text-[11px] font-semibold text-slate-400">Hi, Welcome Back!</span>
                <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight leading-tight">
                  {trainerProfile.name}
                </h2>
              </div>
              <span className="text-[10px] font-bold text-[#2F80ED] bg-blue-50 border border-blue-200/60 px-2.5 py-1 rounded-full">
                Faculty Studio
              </span>
            </div>

            {/* Hero Blue Banner Card with Cutout Image (No Old Default Flash on Reload) */}
            {(() => {
              const nextScheduled = !liveSession && upcomingSessions.length > 0 ? upcomingSessions[0] : null;
              const heroSession = liveSession || nextScheduled;
              const heroBannerSrc =
                heroSession?.bannerImage && !heroBannerError
                  ? normalizeAssetUrl(heroSession.bannerImage, './assets/mentor_custom.png')
                  : './assets/mentor_custom.png';
              const heroTrainerName = heroSession?.trainerName || trainerProfile.name || 'Faculty Mentor';

              if (isSessionsLoading && !heroSession) {
                return (
                  <div className="relative rounded-[28px] bg-gradient-to-r from-[#003882] via-[#004DAF] to-[#0A5CD6] text-white shadow-xl shadow-blue-900/30 overflow-hidden min-h-[195px] sm:min-h-[245px] md:min-h-[270px] flex items-stretch justify-between gap-4 p-5 sm:p-8 animate-pulse">
                    <div className="flex-1 flex flex-col justify-center space-y-3">
                      <div className="w-32 h-5 rounded-full bg-white/20" />
                      <div className="w-48 sm:w-64 h-7 rounded-xl bg-white/25" />
                      <div className="w-40 sm:w-56 h-4 rounded-lg bg-white/15" />
                      <div className="flex gap-2 pt-2">
                        <div className="w-28 h-9 rounded-full bg-white/30" />
                        <div className="w-24 h-9 rounded-full bg-white/15" />
                      </div>
                    </div>
                  </div>
                );
              }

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
                            ? nextScheduled.scheduleBadge || 'Scheduled'
                            : 'No Live Class'}
                        </span>
                      </div>
                      {pendingJoinRequests.length > 0 && (
                        <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black shadow animate-pulse">
                          <span>🔔</span>
                          <span>{pendingJoinRequests.length} Waiting</span>
                        </div>
                      )}
                    </div>

                    <div>
                      <h3 className="text-sm sm:text-xl md:text-2xl font-black text-white leading-tight tracking-tight">
                        {liveSession
                          ? liveSession.title
                          : nextScheduled
                          ? nextScheduled.title
                          : 'No Live Class Scheduled'}
                      </h3>
                      <p className="text-[11px] sm:text-sm font-semibold text-blue-100/90 mt-1 leading-snug">
                        {liveSession
                          ? `${liveSession.batch || 'AI & Digital Marketing'} • ${liveSession.joinedCount || 0} Active`
                          : nextScheduled
                          ? `${nextScheduled.timeSlot || 'Scheduled'} • ${nextScheduled.trainerName || trainerProfile.name}`
                          : 'Tap + Schedule to create a real class'}
                      </p>
                    </div>

                    <div className="pt-1 sm:pt-2 flex items-center gap-2 flex-wrap">
                      {liveSession ? (
                        <>
                          <button
                            type="button"
                            disabled={Boolean(startingSessionId)}
                            onClick={() => handleStartClassSession(liveSession)}
                            className="px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-full bg-white text-slate-900 font-black text-[11px] sm:text-sm shadow-md hover:bg-slate-50 active:scale-95 transition-all cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-70"
                          >
                            <span>{startingSessionId === liveSession.sessionId ? 'Entering...' : 'Enter Live Class'}</span>
                            <span>→</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleEndLiveSession(liveSession.sessionId)}
                            className="px-3.5 py-2 rounded-full bg-rose-500/90 hover:bg-rose-600 text-white font-bold text-xs shadow-md active:scale-95 transition-all cursor-pointer"
                          >
                            End Live
                          </button>
                          <button
                            type="button"
                            onClick={() => openRescheduleModal(liveSession)}
                            className="px-3.5 py-2 rounded-full bg-white/15 hover:bg-white/25 text-white font-bold text-[11px] sm:text-xs border border-white/25 active:scale-95 transition-all cursor-pointer inline-flex items-center gap-1"
                          >
                            <FiEdit3 size={12} />
                            <span>Edit Card</span>
                          </button>
                        </>
                      ) : nextScheduled ? (
                        <>
                          <button
                            type="button"
                            disabled={Boolean(startingSessionId)}
                            onClick={() => handleStartClassSession(nextScheduled)}
                            className="px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-full bg-white text-slate-900 font-black text-[11px] sm:text-sm shadow-md hover:bg-slate-50 active:scale-95 transition-all cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-70"
                          >
                            <span>{startingSessionId === nextScheduled.sessionId ? 'Starting...' : 'Start Class'}</span>
                            <span>→</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openRescheduleModal(nextScheduled)}
                            className="px-3.5 py-2 rounded-full bg-white/15 hover:bg-white/25 text-white font-bold text-[11px] sm:text-xs border border-white/25 active:scale-95 transition-all cursor-pointer inline-flex items-center gap-1"
                          >
                            <FiEdit3 size={12} />
                            <span>Edit Card</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setIsScheduleModalOpen(true)}
                            className="px-3.5 py-2 rounded-full bg-white/15 hover:bg-white/25 text-white font-bold text-[11px] sm:text-xs border border-white/25 active:scale-95 transition-all cursor-pointer"
                          >
                            + Schedule
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setIsScheduleModalOpen(true)}
                          className="px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-full bg-white text-slate-900 font-black text-[11px] sm:text-sm shadow-md hover:bg-slate-50 active:scale-95 transition-all cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <span>+ Schedule Class</span>
                          <span>→</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="w-[38%] sm:w-[40%] md:w-[34%] max-w-[260px] flex items-end justify-end pr-1 sm:pr-4 pt-3 shrink-0 pointer-events-none select-none overflow-hidden">
                    <img
                      src={heroBannerSrc}
                      alt={heroTrainerName}
                      className="w-full max-h-[185px] sm:max-h-[235px] md:max-h-[260px] object-contain object-bottom pointer-events-none select-none drop-shadow-2xl"
                      onError={(e) => {
                        if (!heroBannerError) {
                          setHeroBannerError(true);
                        } else {
                          e.currentTarget.src = './assets/trainer_avatar.jpg';
                        }
                      }}
                    />
                  </div>
                </div>
              );
            })()}

            {/* Today & Tomorrow Classes Section */}
            <div className="space-y-3 pb-6">
              <div className="flex flex-wrap items-center justify-between gap-2.5 px-1">
                <div>
                  <h3 className="text-lg font-black text-slate-900 tracking-tight">
                    Today & Tomorrow Classes
                  </h3>
                  <p className="text-[11px] font-semibold text-slate-400">
                    Live lecture sessions for institute students
                  </p>
                </div>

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

              {filteredUpcomingSessions.length === 0 ? (
                <div className="bg-white rounded-[24px] p-6 text-center border border-slate-100 shadow-xs">
                  <p className="text-sm font-bold text-slate-700">No upcoming classes scheduled</p>
                  <p className="text-xs text-slate-400 mt-1">Click + Schedule to publish a class for Web, PC & Android students.</p>
                </div>
              ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredUpcomingSessions.map((ses) => {
                  const rawCardSrc = ses.bannerImage || ses.avatar;
                  const cardImg = normalizeAssetUrl(rawCardSrc, './assets/featured_course_girl.jpg');
                  const isCutoutPng =
                    Boolean(ses.bannerImage) ||
                    cardImg.toLowerCase().endsWith('.png') ||
                    cardImg.toLowerCase().startsWith('data:image/png');
                  return (
                    <div
                      key={ses.sessionId}
                      className="w-full max-w-[440px] bg-white rounded-[26px] p-3.5 border border-slate-100 shadow-sm flex items-stretch gap-3.5 relative overflow-hidden group hover:shadow-md transition-all min-h-[195px] sm:min-h-[210px]"
                    >
                      {/* Left Side: Cutout / Course Image */}
                      <div
                        className={`w-28 sm:w-32 rounded-2xl overflow-hidden flex items-center justify-center relative shrink-0 ${
                          isCutoutPng ? 'bg-gradient-to-br from-[#003882] to-[#0A5CD6]' : 'bg-slate-100'
                        }`}
                      >
                        <img
                          src={cardImg}
                          alt={ses.title}
                          className={`w-full h-full ${
                            isCutoutPng ? 'object-contain object-bottom pt-2' : 'object-cover object-[center_18%]'
                          } group-hover:scale-105 transition-transform duration-300`}
                          onError={(e) => {
                            e.currentTarget.src = './assets/trainer_avatar.jpg';
                          }}
                        />
                        <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-black/65 backdrop-blur-xs text-[10px] font-bold text-white">
                          {ses.roomCode || 'RW-CLASS'}
                        </div>
                      </div>

                      {/* Right Side: Trainer, Class Name, Time & Start CTA */}
                      <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-1.5 flex-wrap">
                            <span className="text-[11px] font-black text-slate-800 truncate min-w-0">
                              {ses.trainerName || 'Prof. Neha Sharma'}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-blue-600/90 text-[9px] font-black text-white shadow-2xs shrink-0">
                              {ses.countdownBadge || (ses.dayCategory === 'today' ? 'Today' : 'Tomorrow')}
                            </span>
                          </div>

                          <div className="space-y-1">
                            <h4 className="text-sm sm:text-base font-black text-slate-900 leading-snug line-clamp-2">
                              {ses.title}
                            </h4>
                            <div className="flex items-center gap-1 text-[11px] font-bold text-blue-700 min-w-0">
                              <FiClock size={11} className="shrink-0 text-blue-500" />
                              <span className="truncate">{ses.timeSlot}</span>
                            </div>
                            <div className="pt-0.5">
                              <button
                                type="button"
                                onClick={() => openRescheduleModal(ses)}
                                className="px-2.5 py-0.5 rounded-full bg-slate-100 hover:bg-blue-50 text-slate-600 hover:text-[#005FE6] text-[10px] font-bold cursor-pointer transition-colors"
                                title="Change Class Time"
                              >
                                Edit Time
                              </button>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={Boolean(startingSessionId)}
                          onClick={() => handleStartClassSession(ses)}
                          className="mt-3 w-full py-2.5 rounded-full bg-[#2F80ED] hover:bg-[#005FE6] text-white font-black text-xs shadow-md shadow-blue-500/20 active:scale-95 transition-all flex items-center justify-center gap-1 cursor-pointer disabled:opacity-70"
                        >
                          <span>{startingSessionId === ses.sessionId ? 'Starting...' : 'Start Class'}</span>
                          <span>→</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Floating Centered Pill Bottom Navigation Bar (Exact Match to Reference Screenshots) */}
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[94%] max-w-sm">
        <div className="bg-white/95 backdrop-blur-md px-3.5 py-2.5 rounded-full shadow-[0_16px_40px_rgba(0,0,0,0.12)] border border-slate-100 flex items-center justify-around">
          <button
            type="button"
            onClick={() => setActiveNav('studio')}
            className={`flex flex-col items-center gap-0.5 transition-all cursor-pointer ${
              activeNav === 'studio' ? 'text-[#005FE6]' : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            <FiHome size={20} className={activeNav === 'studio' ? 'stroke-[2.5]' : ''} />
            <span className="text-[10px] font-bold">Home</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveNav('schedule')}
            className={`flex flex-col items-center gap-0.5 transition-all cursor-pointer relative ${
              activeNav === 'schedule' ? 'text-[#005FE6]' : 'text-slate-400 hover:text-slate-600'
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
            className={`flex flex-col items-center gap-0.5 transition-all cursor-pointer ${
              activeNav === 'notes' ? 'text-[#005FE6]' : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            <FiBookOpen size={20} className={activeNav === 'notes' ? 'stroke-[2.5]' : ''} />
            <span className="text-[10px] font-bold">Notes</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveNav('profile')}
            className={`flex flex-col items-center gap-0.5 transition-all cursor-pointer ${
              activeNav === 'profile' ? 'text-[#005FE6]' : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            <div
              className={`w-6 h-6 rounded-full overflow-hidden border bg-slate-100 flex items-center justify-center ${
                activeNav === 'profile' ? 'border-[#005FE6] ring-2 ring-blue-300' : 'border-slate-300'
              }`}
            >
              <TrainerAvatarContent
                avatarUrl={trainerProfile.avatarUrl}
                altName="Profile"
                hasError={avatarLoadError}
                onError={() => setAvatarLoadError(true)}
                iconSize={13}
                bgClassName="bg-slate-100 text-slate-500"
              />
            </div>
            <span className="text-[10px] font-bold">Profile</span>
          </button>
        </div>
      </div>

      {/* Schedule New Class Session Modal */}
      {isScheduleModalOpen && (
        <div
          onClick={() => setIsScheduleModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full sm:max-w-md rounded-t-[32px] sm:rounded-[32px] p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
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
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-800 cursor-pointer"
              >
                <FiX size={18} />
              </button>
            </div>

            <form onSubmit={handlePublishSchedule} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-black text-slate-900">Assign Faculty Trainer</label>
                <div className={`grid ${facultyTrainers.length === 1 ? 'grid-cols-1' : facultyTrainers.length === 2 ? 'grid-cols-2' : 'grid-cols-3'} gap-2`}>
                  {facultyTrainers.map((trn) => {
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
                        <div className="w-8 h-8 rounded-full overflow-hidden border border-slate-200 bg-slate-100 shrink-0 flex items-center justify-center">
                          <TrainerAvatarContent avatarUrl={trn.avatar} altName={trn.name} iconSize={15} />
                        </div>
                        <div className="text-[10px] font-black text-slate-900 truncate mt-1.5 w-full">
                          {trn.name}
                        </div>
                        <div className="text-[8px] font-bold text-slate-400 truncate w-full">{trn.shortRole}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1.5">
                  <label className="text-xs font-black text-slate-900">Target Online Batch</label>
                  <ModalDropdown
                    value={scheduleForm.batchId}
                    onChange={(nextId) => {
                      const picked = instituteBatches.find((b) => b.batchId === nextId);
                      setScheduleForm((prev) => ({
                        ...prev,
                        batchId: nextId,
                        batch: picked ? picked.batchName : 'Online Live Batch',
                        moduleName: picked?.currentModule || prev.moduleName,
                      }));
                    }}
                    options={getBatchDropdownOptions(instituteBatches)}
                    placeholder="All Online Batches"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-black text-slate-900">Subject / Module</label>
                  <ModalDropdown
                    value={scheduleForm.moduleName}
                    onChange={(nextMod) =>
                      setScheduleForm((prev) => ({
                        ...prev,
                        moduleName: nextMod,
                        domain: nextMod || prev.domain,
                      }))
                    }
                    options={getModuleDropdownOptions(
                      instituteBatches,
                      scheduleForm.batchId,
                      'Select Subject / Module'
                    )}
                    placeholder="Select Subject / Module"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-black text-slate-900">Session Topic Title</label>
                <input
                  type="text"
                  value={scheduleForm.title}
                  onChange={(e) => setScheduleForm((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder={scheduleForm.moduleName ? `e.g. ${scheduleForm.moduleName} Live Class` : 'e.g. Web Development Class'}
                  className="w-full px-4 py-3 rounded-2xl bg-slate-50 border border-slate-200 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005FE6]"
                  autoFocus
                />
              </div>

              <div className="space-y-2.5">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <div className="space-y-1.5 col-span-2 sm:col-span-1">
                    <label className="text-xs font-black text-slate-900">Day</label>
                    <ModalDropdown
                      value={scheduleForm.day}
                      onChange={(nextDay) => {
                        setScheduleForm((prev) => ({
                          ...prev,
                          day: nextDay,
                          customTimeText: buildFormattedTimeSlot(nextDay, prev.startTime, prev.endTime).timeSlot,
                        }));
                      }}
                      options={DAY_OPTIONS}
                      placeholder="Today"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-black text-slate-900">Start Time</label>
                    <input
                      type="time"
                      value={scheduleForm.startTime}
                      onChange={(e) => {
                        const nextStart = e.target.value;
                        if (!nextStart) return;
                        setScheduleForm((prev) => {
                          const nextEnd = addMinutesTo24h(nextStart, diffMinutes24h(prev.startTime, prev.endTime));
                          return {
                            ...prev,
                            startTime: nextStart,
                            endTime: nextEnd,
                            customTimeText: buildFormattedTimeSlot(prev.day, nextStart, nextEnd).timeSlot,
                          };
                        });
                      }}
                      className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005FE6]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-black text-slate-900">End Time</label>
                    <input
                      type="time"
                      value={scheduleForm.endTime}
                      onChange={(e) => {
                        const nextEnd = e.target.value;
                        setScheduleForm((prev) => {
                          const resolvedEnd = nextEnd || prev.endTime;
                          return {
                            ...prev,
                            endTime: resolvedEnd,
                            customTimeText: buildFormattedTimeSlot(prev.day, prev.startTime, resolvedEnd).timeSlot,
                          };
                        });
                      }}
                      className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005FE6]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {QUICK_TIME_PRESETS.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() =>
                        setScheduleForm((prev) => {
                          const nextEnd = addMinutesTo24h(t, diffMinutes24h(prev.startTime, prev.endTime));
                          return {
                            ...prev,
                            startTime: t,
                            endTime: nextEnd,
                            customTimeText: buildFormattedTimeSlot(prev.day, t, nextEnd).timeSlot,
                          };
                        })
                      }
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-all ${
                        scheduleForm.startTime === t
                          ? 'bg-[#005FE6] text-white shadow-xs'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {to12h(t)}
                    </button>
                  ))}
                </div>

                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-black text-slate-900">
                      Repeat Daily For (Kitne Din Tak)
                    </label>
                    <span className="text-[10px] font-extrabold text-[#005FE6]">
                      Auto Daily Same Time
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {[1, 7, 15, 30, 60, 90].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setScheduleForm((prev) => ({ ...prev, durationDays: d }))}
                        className={`px-2.5 py-1.5 rounded-full text-[11px] font-extrabold cursor-pointer transition-all ${
                          Number(scheduleForm.durationDays) === d
                            ? 'bg-[#005FE6] text-white shadow-xs'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {d === 1 ? '1 Day' : `${d} Days`}
                      </button>
                    ))}
                    <div className="flex items-center gap-1 ml-auto">
                      <input
                        type="number"
                        min={1}
                        max={365}
                        value={scheduleForm.durationDays}
                        onChange={(e) =>
                          setScheduleForm((prev) => ({
                            ...prev,
                            durationDays: e.target.value,
                          }))
                        }
                        className="w-16 px-2.5 py-1 rounded-xl bg-slate-50 border border-slate-200 text-xs font-black text-slate-800 text-center focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005FE6]"
                      />
                      <span className="text-[10px] font-bold text-slate-500">days</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-500">
                    Custom Class Time (Apne hisaab se edit / type karein)
                  </label>
                  <div className="relative">
                    <FiClock size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#005FE6]" />
                    <input
                      type="text"
                      value={scheduleForm.customTimeText}
                      onChange={(e) => setScheduleForm((prev) => ({ ...prev, customTimeText: e.target.value }))}
                      placeholder="e.g. Today • 11:15 AM – 12:45 PM"
                      className="w-full pl-9 pr-9 py-2.5 rounded-2xl bg-blue-50/70 border border-blue-200 text-xs font-bold text-[#005FE6] placeholder:text-blue-300 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005FE6]"
                    />
                    <FiEdit3 size={13} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-blue-400 pointer-events-none" />
                  </div>
                </div>
              </div>

              <HeroCutoutPicker
                bannerImage={scheduleForm.bannerImage}
                onSelectPreset={(url) => setScheduleForm((prev) => ({ ...prev, bannerImage: url }))}
                onUpload={(e) =>
                  handleBannerCutoutUpload(e, (url) =>
                    setScheduleForm((prev) => ({ ...prev, bannerImage: url }))
                  )
                }
                onReset={() => setScheduleForm((prev) => ({ ...prev, bannerImage: '' }))}
              />

              <button
                type="submit"
                className="w-full mt-2 py-3.5 rounded-2xl bg-[#005FE6] hover:bg-[#0052c9] text-white font-black text-sm shadow-lg shadow-blue-500/25 flex items-center justify-center gap-2 cursor-pointer"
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
            className="bg-white w-full sm:max-w-md rounded-t-[32px] sm:rounded-[32px] p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#005FE6] flex items-center justify-center shrink-0">
                  <FiClock size={18} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-black text-slate-900 tracking-tight">Edit Class Details & Time</h3>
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
              <div className="space-y-1.5">
                <label className="text-xs font-black text-slate-900">Class Topic Title</label>
                <input
                  type="text"
                  value={rescheduleForm.title}
                  onChange={(e) => setRescheduleForm((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder="e.g. Web Development"
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005FE6]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-xs font-black text-slate-900">Batch</label>
                  <ModalDropdown
                    value={rescheduleForm.batchId}
                    onChange={(nextId) => {
                      const picked = instituteBatches.find((b) => b.batchId === nextId);
                      setRescheduleForm((prev) => ({
                        ...prev,
                        batchId: nextId,
                        batch: picked ? picked.batchName : 'Online Live Batch',
                      }));
                    }}
                    options={getBatchDropdownOptions(instituteBatches)}
                    placeholder="All Online Batches"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-black text-slate-900">Subject / Module</label>
                  <ModalDropdown
                    value={rescheduleForm.moduleName}
                    onChange={(nextMod) => setRescheduleForm((prev) => ({ ...prev, moduleName: nextMod }))}
                    options={getModuleDropdownOptions(
                      instituteBatches,
                      rescheduleForm.batchId,
                      'Auto from Title'
                    )}
                    placeholder="Auto from Title"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-black text-slate-900">Assigned Trainer</label>
                <ModalDropdown
                  value={rescheduleForm.trainerId}
                  onChange={(nextTrnId) => {
                    const trn = facultyTrainers.find((t) => t.trainerId === nextTrnId);
                    if (trn) {
                      setRescheduleForm((prev) => ({
                        ...prev,
                        trainerId: trn.trainerId,
                        trainerName: trn.name,
                        trainerAvatar: trn.avatar,
                      }));
                    }
                  }}
                  options={facultyTrainers.map((trn) => ({
                    value: trn.trainerId,
                    label: `${trn.name} (${trn.shortRole})`,
                  }))}
                  placeholder="Select Trainer"
                />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div className="space-y-1.5 col-span-2 sm:col-span-1">
                  <label className="text-xs font-black text-slate-900">Day</label>
                  <ModalDropdown
                    value={rescheduleForm.day}
                    onChange={(nextDay) => {
                      setRescheduleForm((prev) => ({
                        ...prev,
                        day: nextDay,
                        customTimeText: buildFormattedTimeSlot(nextDay, prev.startTime, prev.endTime).timeSlot,
                      }));
                    }}
                    options={DAY_OPTIONS}
                    placeholder="Today"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-black text-slate-900">Start Time</label>
                  <input
                    type="time"
                    value={rescheduleForm.startTime}
                    onChange={(e) => {
                      const nextStart = e.target.value;
                      if (!nextStart) return;
                      setRescheduleForm((prev) => {
                        const nextEnd = addMinutesTo24h(nextStart, diffMinutes24h(prev.startTime, prev.endTime));
                        return {
                          ...prev,
                          startTime: nextStart,
                          endTime: nextEnd,
                          customTimeText: buildFormattedTimeSlot(prev.day, nextStart, nextEnd).timeSlot,
                        };
                      });
                    }}
                    className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005FE6]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-black text-slate-900">End Time</label>
                  <input
                    type="time"
                    value={rescheduleForm.endTime}
                    onChange={(e) => {
                      const nextEnd = e.target.value;
                      setRescheduleForm((prev) => {
                        const resolvedEnd = nextEnd || prev.endTime;
                        return {
                          ...prev,
                          endTime: resolvedEnd,
                          customTimeText: buildFormattedTimeSlot(prev.day, prev.startTime, resolvedEnd).timeSlot,
                        };
                      });
                    }}
                    className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005FE6]"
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
                        setRescheduleForm((prev) => {
                          const nextEnd = addMinutesTo24h(t, diffMinutes24h(prev.startTime, prev.endTime));
                          return {
                            ...prev,
                            startTime: t,
                            endTime: nextEnd,
                            customTimeText: buildFormattedTimeSlot(prev.day, t, nextEnd).timeSlot,
                          };
                        })
                      }
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-all ${
                        rescheduleForm.startTime === t
                          ? 'bg-[#005FE6] text-white shadow-xs'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {to12h(t)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500">
                  Custom Class Time (Apne hisaab se edit / type karein)
                </label>
                <div className="relative">
                  <FiClock size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#005FE6]" />
                  <input
                    type="text"
                    value={rescheduleForm.customTimeText}
                    onChange={(e) => setRescheduleForm((prev) => ({ ...prev, customTimeText: e.target.value }))}
                    placeholder="e.g. Today • 11:00 AM – 12:30 PM"
                    className="w-full pl-9 pr-9 py-2.5 rounded-2xl bg-blue-50 border border-blue-200 text-xs font-bold text-[#005FE6] placeholder:text-blue-300 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005FE6]"
                  />
                  <FiEdit3 size={13} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-blue-400 pointer-events-none" />
                </div>
              </div>

              <HeroCutoutPicker
                bannerImage={rescheduleForm.bannerImage}
                onSelectPreset={(url) => setRescheduleForm((prev) => ({ ...prev, bannerImage: url }))}
                onUpload={(e) =>
                  handleBannerCutoutUpload(e, (url) =>
                    setRescheduleForm((prev) => ({ ...prev, bannerImage: url }))
                  )
                }
                onReset={() => setRescheduleForm((prev) => ({ ...prev, bannerImage: '' }))}
              />

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setRescheduleModalSession(null)}
                  className="flex-1 py-3 rounded-2xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer"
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

      {/* Edit Trainer Profile Modal */}
      {isEditModalOpen && (
        <div
          onClick={() => setIsEditModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full sm:max-w-md rounded-t-[32px] sm:rounded-[32px] p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-black text-slate-900">Edit Trainer Profile</h3>
                <p className="text-[11px] text-slate-500 font-medium">Update photo, name, designation & phone</p>
              </div>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <FiX size={18} />
              </button>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700">Profile Photo</label>
              <div className="flex items-center gap-3 pt-1">
                <div className="w-14 h-14 rounded-full border-2 border-slate-200 overflow-hidden shrink-0 bg-slate-100 text-slate-400 flex items-center justify-center shadow-xs">
                  <TrainerAvatarContent
                    avatarUrl={editForm.avatarUrl}
                    altName={editForm.name || 'Trainer'}
                    iconSize={22}
                  />
                </div>
                <label className="flex-1 flex items-center justify-center gap-2 text-xs font-bold text-slate-700 bg-slate-50 border border-slate-200/80 rounded-xl px-3.5 py-2.5 cursor-pointer hover:bg-slate-100 transition-colors">
                  <FiUploadCloud size={16} className="text-slate-500" />
                  <span>Upload Custom Photo from Device</span>
                  <input type="file" accept="image/*" className="hidden" onChange={handleCustomImageUpload} />
                </label>
                {editForm.avatarUrl && (
                  <button
                    type="button"
                    onClick={() => setEditForm((prev) => ({ ...prev, avatarUrl: '' }))}
                    className="px-3 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 text-xs font-bold hover:bg-rose-100 cursor-pointer shrink-0"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>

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

            <div className="flex items-center gap-3 pt-3">
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="flex-1 py-3 rounded-2xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveProfile}
                className="flex-1 py-3 rounded-2xl text-xs font-bold text-white bg-[#18181B] hover:bg-black shadow-md cursor-pointer"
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
