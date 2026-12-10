import React, { useState, useEffect, useRef } from 'react';
import {
  FiArrowLeft,
  FiUserPlus,
  FiUsers,
  FiVolume2,
  FiVolumeX,
  FiCopy,
  FiShare2,
  FiVideo,
  FiVideoOff,
  FiMic,
  FiMicOff,
  FiSmile,
  FiHand,
  FiMoreVertical,
  FiPhoneOff,
  FiX,
  FiSearch,
  FiCheck,
  FiPenTool,
  FiHighlighter,
  FiEraser,
  FiSettings,
  FiSave,
  FiCornerUpLeft,
  FiCornerUpRight,
  FiMonitor,
  FiMessageSquare,
  FiUpload,
  FiPlus,
  FiRefreshCw,
  FiSend,
  FiTrash2,
  FiGrid,
  FiMaximize2,
  FiMinimize2,
  MdPresentToAll,
} from './icons.jsx';

const STUDIO_COLORS = [
  '#000000', '#0B0B6B', '#7F0000', '#006E14', '#F15A24',
  '#7A7A7A', '#002BFF', '#F40000', '#4DE94C', '#FFA000',
  '#B8B8B8', '#3399FF', '#C45C5C', '#77C91A', '#FFD500',
  '#FFFFFF', '#99C8FA', '#FCE1E4', '#BDF7C0', '#FCD39D',
  '#007F7B', '#7A8100', '#383F52', '#2E005C', '#6A005F',
];

const QUICK_REACTIONS = ['👍', '👏', '❤️', '🎉', '💡', '🔥'];

const normalizeAvatarUrl = (url, fallback) => {
  if (!url || typeof url !== 'string') return fallback;
  if (/avatar_boy\.png$/i.test(url.trim())) return fallback;
  if (url.startsWith('/assets/')) return `.${url}`;
  return url;
};

function AvatarCircle({ src, alt, initial, bgColor, sizeClass = 'w-12 h-12', textClass = 'text-base', extraClass = '' }) {
  const [imgFailed, setImgFailed] = useState(false);
  return (
    <div
      className={`${sizeClass} rounded-full text-white font-black ${textClass} flex items-center justify-center overflow-hidden relative shadow-md shrink-0 ${extraClass}`}
      style={{ backgroundColor: bgColor }}
    >
      {src && !imgFailed ? (
        <img
          src={src}
          alt={alt || initial}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover object-top"
        />
      ) : (
        <span>{initial}</span>
      )}
    </div>
  );
}

export default function TrainerMeetStudio({
  user,
  myAvatar,
  roomId,
  classTitle,
  batchName,
  apiHost,
  participantCount,
  participantsList,
  pendingJoinRequests,
  admissionToast,
  setAdmissionToast,
  mediaStatusMsg,
  setMediaStatusMsg,
  raisedHands,
  isMicOn,
  isCameraOn,
  isSystemScreenSharing,
  isLocalScreenSharing = false,
  screenPresenterName = '',
  sharedScreenFrame,
  bindScreenImgRef,
  uploadedFileName,
  activeStudentCameras,
  localVideoRef,
  pipVideoRef,
  bindPipVideoRef,
  cameraFacing,
  fileInputRef,
  onShareFileClick,
  canvasRef,
  wbTool,
  setWbTool,
  penColor,
  setPenColor,
  penSize,
  setPenSize,
  eraserSize = 4,
  setEraserSize,
  showGrid,
  setShowGrid,
  trainerQuestionsByStudent,
  selectedStudentId,
  setSelectedStudentId,
  trainerReplyInput,
  setTrainerReplyInput,
  onSendTrainerReply,
  onToggleMic,
  onToggleCamera,
  onFlipCamera,
  onToggleScreenShare,
  onClearSharedFile,
  onRespondJoin,
  onMuteStudent,
  onUnmuteStudent,
  onRemoveStudent,
  mutedStudentIds = [],
  onSwitchMode,
  onEndClass,
  onBack,
  onStartDraw,
  onDrawMove,
  onEndDraw,
  onUndoWhiteboard,
  onRedoWhiteboard,
  onClearWhiteboard,
  onClearSingleHandRaise,
  canUndo = false,
  canRedo,
  mainMode,
  activeReactions = [],
  onSendReaction,
  incomingQuestionToast,
  onDismissQuestionToast,
  incomingJoinToast,
  onDismissJoinToast,
  onAdmitJoinToast,
  unreadQaCount = 0,
  onClearUnreadQa,
  initialOpenQa = false,
  whiteboardSlide = null,
  onUploadSlide,
}) {
  // 'meet' = Dark Google Meet View (Ref Images 1-3) | 'studio' = Light Slide/Annotation Studio (Ref Images 4-6)
  const [studioMode, setStudioMode] = useState(() => (mainMode === 'whiteboard' ? 'studio' : 'meet'));
  const [drawerOpen, setDrawerOpen] = useState(Boolean(initialOpenQa));
  const [drawerTab, setDrawerTab] = useState(initialOpenQa ? 'qa' : 'people'); // 'people' | 'info' | 'tools' | 'qa'
  const [peopleSearch, setPeopleSearch] = useState('');
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [showReactions, setShowReactions] = useState(false);
  const [floatingReaction, setFloatingReaction] = useState(null);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [activeStudentMenuId, setActiveStudentMenuId] = useState(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Annotation Studio (Ref Images 4-6) state
  const [showColorPopover, setShowColorPopover] = useState(false);
  const [showEraserPopover, setShowEraserPopover] = useState(false);
  const [showStudioSettings, setShowStudioSettings] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [uploadedSlide, setUploadedSlide] = useState(null);
  const slideImageInputRef = useRef(null);
  const [floatingPipPos, setFloatingPipPos] = useState(null);
  const [swapTwoStage, setSwapTwoStage] = useState(true);

  useEffect(() => {
    if (mainMode === 'whiteboard') {
      setStudioMode('studio');
    } else if (mainMode === 'video' || mainMode === 'screen') {
      setStudioMode('meet');
    }
  }, [mainMode]);
  const [videoFitContain, setVideoFitContain] = useState(true);
  const pipRefToUse = bindPipVideoRef || pipVideoRef;
  const videoMirrorClass = cameraFacing === 'user' ? '-scale-x-100' : '';

  const stageContainerRef = useRef(null);
  const floatingPipRef = useRef(null);
  const dragStateRef = useRef({ active: false, moved: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  useEffect(() => {
    const moveAt = (clientX, clientY) => {
      if (!dragStateRef.current.active) return;
      const container = stageContainerRef.current;
      const pip = floatingPipRef.current;
      if (!container || !pip) return;
      const dx = clientX - dragStateRef.current.startX;
      const dy = clientY - dragStateRef.current.startY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) dragStateRef.current.moved = true;
      const maxX = Math.max(8, container.clientWidth - pip.offsetWidth - 8);
      const maxY = Math.max(8, container.clientHeight - pip.offsetHeight - 8);
      setFloatingPipPos({
        x: Math.min(maxX, Math.max(8, dragStateRef.current.origX + dx)),
        y: Math.min(maxY, Math.max(8, dragStateRef.current.origY + dy)),
      });
    };
    const onMove = (e) => moveAt(e.clientX, e.clientY);
    const onUp = () => {
      if (dragStateRef.current.active) {
        if (!dragStateRef.current.moved) setSwapTwoStage((s) => !s);
        dragStateRef.current.active = false;
      }
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  const beginPipDrag = (clientX, clientY) => {
    const container = stageContainerRef.current;
    const pip = floatingPipRef.current;
    if (!container || !pip) return;
    const cRect = container.getBoundingClientRect();
    const pRect = pip.getBoundingClientRect();
    dragStateRef.current = {
      active: true,
      moved: false,
      startX: clientX,
      startY: clientY,
      origX: pRect.left - cRect.left,
      origY: pRect.top - cRect.top,
    };
  };

  const movePipTouch = (e) => {
    if (!dragStateRef.current.active || !e.touches?.[0]) return;
    e.stopPropagation();
    const t = e.touches[0];
    const container = stageContainerRef.current;
    const pip = floatingPipRef.current;
    if (!container || !pip) return;
    const dx = t.clientX - dragStateRef.current.startX;
    const dy = t.clientY - dragStateRef.current.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) dragStateRef.current.moved = true;
    const maxX = Math.max(8, container.clientWidth - pip.offsetWidth - 8);
    const maxY = Math.max(8, container.clientHeight - pip.offsetHeight - 8);
    setFloatingPipPos({
      x: Math.min(maxX, Math.max(8, dragStateRef.current.origX + dx)),
      y: Math.min(maxY, Math.max(8, dragStateRef.current.origY + dy)),
    });
  };

  const endPipTouch = () => {
    if (dragStateRef.current.active) {
      if (!dragStateRef.current.moved) setSwapTwoStage((s) => !s);
      dragStateRef.current.active = false;
    }
  };

  useEffect(() => {
    const t = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (studioMode !== 'studio') return;
    const syncCanvas = () => {
      const canvas = canvasRef?.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const w = Math.round(rect.width);
        const h = Math.round(rect.height);
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
      }
    };
    const t1 = setTimeout(syncCanvas, 50);
    const t2 = setTimeout(syncCanvas, 200);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [studioMode, uploadedSlide, canvasRef]);

  const formatDuration = (secs) => {
    const m = String(Math.floor(secs / 60)).padStart(2, '0');
    const s = String(secs % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  const cleanInviteHost = (apiHost || 'https://backend.rizeworldclasses.in').replace(/\/+$/, '');
  const inviteFullUrl = `${cleanInviteHost}/join/${roomId}`;
  const inviteLinkText = `${cleanInviteHost.replace(/^https?:\/\//, '')}/join/${roomId}`;

  const handleCopyInvite = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(`Join RizeWorld Live Class (${roomId}): ${inviteFullUrl}`).catch(() => {});
    }
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2200);
  };

  const handleShareInvite = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: classTitle || 'RizeWorld Live Class',
          text: `Join live class (${roomId}): ${inviteFullUrl}`,
        });
        return;
      } catch (e) {
        // fallback to clipboard
      }
    }
    handleCopyInvite();
  };

  const openPeopleDrawer = (tab = 'people') => {
    setDrawerTab(tab);
    setDrawerOpen(true);
    setShowMoreMenu(false);
    if (tab === 'qa' && onClearUnreadQa) {
      onClearUnreadQa();
    }
  };

  const renderQuestionToastBanner = () => {
    if (!incomingQuestionToast) return null;
    return (
      <div
        onClick={() => {
          if (incomingQuestionToast.studentId && setSelectedStudentId) {
            setSelectedStudentId(incomingQuestionToast.studentId);
          }
          setStudioMode('meet');
          openPeopleDrawer('qa');
          if (onDismissQuestionToast) onDismissQuestionToast();
        }}
        className="fixed top-3 left-1/2 -translate-x-1/2 z-[70] w-[calc(100%-24px)] max-w-md bg-[#202124]/95 backdrop-blur-md text-white rounded-2xl px-3.5 py-2.5 shadow-2xl border border-amber-400/45 flex items-center gap-3 cursor-pointer"
      >
        <div className="w-9 h-9 rounded-full bg-[#1A73E8] text-white font-black text-sm flex items-center justify-center shrink-0">
          {(incomingQuestionToast.sender || 'S').slice(0, 1).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-extrabold text-amber-300 truncate">{incomingQuestionToast.sender}</span>
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-400/15 text-amber-200 shrink-0">
              Ask Trainer
            </span>
          </div>
          <p className="text-xs text-slate-100 truncate mt-0.5">{incomingQuestionToast.text}</p>
        </div>
        <span className="text-[11px] font-bold text-[#A8C7FA] shrink-0">Chat</span>
      </div>
    );
  };

  const renderJoinToastBanner = () => {
    if (!incomingJoinToast) return null;
    return (
      <div
        onClick={() => {
          setStudioMode('meet');
          openPeopleDrawer('people');
          if (onDismissJoinToast) onDismissJoinToast();
        }}
        className="fixed top-3 left-1/2 -translate-x-1/2 z-[71] w-[calc(100%-24px)] max-w-md bg-[#202124]/95 backdrop-blur-md text-white rounded-2xl px-3.5 py-2.5 shadow-2xl border border-blue-400/50 flex items-center gap-3 cursor-pointer"
        style={{ marginTop: incomingQuestionToast ? '64px' : '0px' }}
      >
        <div className="w-9 h-9 rounded-full bg-blue-600 text-white font-black text-sm flex items-center justify-center shrink-0">
          {(incomingJoinToast.name || 'S').slice(0, 1).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-extrabold text-blue-300 truncate">{incomingJoinToast.name}</span>
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-blue-400/15 text-blue-200 shrink-0">
              Join Request
            </span>
          </div>
          <p className="text-xs text-slate-200 truncate mt-0.5">Wants to join your live class</p>
        </div>
        {onAdmitJoinToast && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onAdmitJoinToast(incomingJoinToast);
            }}
            className="px-3 py-1.5 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] font-bold shrink-0 cursor-pointer"
          >
            Admit
          </button>
        )}
      </div>
    );
  };

  const enterAnnotationStudio = () => {
    setShowMoreMenu(false);
    setDrawerOpen(false);
    setStudioMode('studio');
    if (onSwitchMode) onSwitchMode('whiteboard');
  };

  const exitAnnotationStudio = () => {
    setShowColorPopover(false);
    setShowEraserPopover(false);
    setShowStudioSettings(false);
    setStudioMode('meet');
    if (onSwitchMode) onSwitchMode(sharedScreenFrame ? 'screen' : 'video');
  };

  const handleSelectStudioTool = (tool) => {
    if (tool === 'pen' || tool === 'marker') {
      setShowEraserPopover(false);
      if (wbTool === tool) {
        setShowColorPopover((prev) => !prev);
      } else {
        setWbTool(tool);
        setShowColorPopover(true);
      }
    } else if (tool === 'eraser') {
      setShowColorPopover(false);
      if (wbTool === 'eraser') {
        setShowEraserPopover((prev) => !prev);
      } else {
        setWbTool('eraser');
        setShowEraserPopover(true);
      }
    } else {
      setWbTool(tool);
      setShowColorPopover(false);
      setShowEraserPopover(false);
    }
  };

  const handleSaveAnnotatedSlide = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const link = document.createElement('a');
      link.download = `${roomId}-board.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } catch (e) {
      // ignore download error in sandboxed webview
    }
  };

  const handleAddSlideImage = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const slideObj = { title: file.name, image: reader.result };
        setUploadedSlide(slideObj);
        if (onUploadSlide) onUploadSlide(slideObj);
        setStudioMode('studio');
        if (onSwitchMode) onSwitchMode('whiteboard');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const raisedHandsList = Object.values(raisedHands || {});
  const inCallStudents = (participantsList || []).filter((p) => p.role !== 'trainer' && p.online !== false);
  const extraCameraStudents = (activeStudentCameras || []).filter(
    (c) => !inCallStudents.some((s) => s.instituteId === c.id || s.name === c.name)
  );
  const allStudentsInCall = [...inCallStudents, ...extraCameraStudents];
  const findStudentCam = (st) =>
    (activeStudentCameras || []).find(
      (c) => c.id === (st?.instituteId || st?.id) || c.name === st?.name
    );
  const isStudentMicOn = (st) => Boolean(st?.isMicOn || findStudentCam(st)?.isMicOn);
  const getStudentFrame = (st) => st?.frame || findStudentCam(st)?.frame || null;
  const filteredInCallStudents = inCallStudents.filter((s) =>
    !peopleSearch.trim() ||
    s.name?.toLowerCase().includes(peopleSearch.toLowerCase()) ||
    s.instituteId?.toLowerCase().includes(peopleSearch.toLowerCase())
  );
  const filteredPendingRequests = (pendingJoinRequests || []).filter((r) =>
    !peopleSearch.trim() ||
    r.name?.toLowerCase().includes(peopleSearch.toLowerCase()) ||
    r.instituteId?.toLowerCase().includes(peopleSearch.toLowerCase())
  );
  const unreadStudentIds = Object.keys(trainerQuestionsByStudent || {});
  const totalQueriesBadge = raisedHandsList.length;

  // =========================================================================
  // MODE B: PRESENTATION & ANNOTATION STUDIO (Matches Ref Images 4, 5, 6)
  // =========================================================================
  if (studioMode === 'studio') {
    const weightPt = Number(penSize || 6).toFixed(1);
    return (
      <div
        className="flex-1 flex flex-col h-full bg-[#F2F3F7] text-slate-900 overflow-hidden select-none relative"
        style={{ fontFamily: "'Poppins', 'Plus Jakarta Sans', sans-serif" }}
      >
        {renderQuestionToastBanner()}
        {renderJoinToastBanner()}
        <input
          ref={slideImageInputRef}
          type="file"
          accept="image/*"
          onChange={handleAddSlideImage}
          className="hidden"
        />

        {/* Top Studio Toolbar (Ref Images 4, 5, 6) */}
        <div className="bg-white border-b border-slate-200 px-2 sm:px-5 py-2 flex items-center justify-between gap-1 shrink-0 z-30">
          {/* Left: Timer Pill + Undo/Redo */}
          <div className="flex items-center gap-0.5 sm:gap-2.5 shrink-0">
            <div className="px-2 sm:px-2.5 py-1 rounded-full bg-[#EEF4FF] text-[#1A73E8] text-[11px] sm:text-xs font-bold flex items-center gap-1 sm:gap-1.5">
              <FiVideo size={12} />
              <span>{formatDuration(elapsedSeconds)}</span>
            </div>
            <button
              type="button"
              onClick={onUndoWhiteboard}
              disabled={!canUndo}
              className={`p-1 sm:p-1.5 rounded-lg transition ${
                canUndo ? 'text-slate-700 hover:bg-slate-100 active:scale-95 cursor-pointer' : 'text-slate-300 cursor-default'
              }`}
              title="Undo"
            >
              <FiCornerUpLeft size={16} />
            </button>
            <button
              type="button"
              onClick={onRedoWhiteboard}
              disabled={!canRedo}
              className={`p-1 sm:p-1.5 rounded-lg transition ${
                canRedo ? 'text-slate-600 hover:bg-slate-100 cursor-pointer' : 'text-slate-300 cursor-default'
              }`}
              title="Redo"
            >
              <FiCornerUpRight size={16} />
            </button>
          </div>

          {/* Center: Pen / Highlighter / Eraser */}
          <div className="flex items-center gap-0.5 sm:gap-2 relative shrink-0">
            <button
              type="button"
              onClick={() => handleSelectStudioTool('pen')}
              className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex flex-col items-center justify-center transition cursor-pointer ${
                wbTool === 'pen' ? 'bg-slate-100 ring-1 ring-slate-300 text-slate-900' : 'text-slate-600 hover:bg-slate-100'
              }`}
              title="Pen"
            >
              <FiPenTool size={15} />
              <span className="w-3.5 h-0.5 rounded-full mt-0.5" style={{ backgroundColor: penColor }} />
            </button>

            <button
              type="button"
              onClick={() => handleSelectStudioTool('marker')}
              className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex flex-col items-center justify-center transition cursor-pointer ${
                wbTool === 'marker' ? 'bg-slate-100 ring-1 ring-slate-300 text-slate-900' : 'text-slate-600 hover:bg-slate-100'
              }`}
              title="Highlighter"
            >
              <FiHighlighter size={15} />
              <span className="w-3.5 h-0.5 rounded-full mt-0.5 bg-amber-400" />
            </button>

            <div className="w-px h-5 bg-slate-200 mx-0.5" />

            <button
              type="button"
              onClick={() => handleSelectStudioTool('eraser')}
              className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex flex-col items-center justify-center transition cursor-pointer ${
                wbTool === 'eraser' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
              title="Eraser Size (Tap for Min/Max)"
            >
              <FiEraser size={15} />
              <span
                className={`rounded-full mt-0.5 ${wbTool === 'eraser' ? 'bg-white' : 'bg-slate-400'}`}
                style={{
                  width: `${Math.max(4, Math.min(14, eraserSize + 2))}px`,
                  height: '2px',
                }}
              />
            </button>

            {/* Eraser Size Min/Max Popover */}
            {showEraserPopover && (
              <div className="absolute top-12 left-1/2 -translate-x-1/2 w-64 bg-white rounded-2xl shadow-2xl border border-slate-200 p-3.5 z-50">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-bold text-slate-700">Eraser Size</span>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-black text-[#1A73E8]">{eraserSize * 5}px</span>
                    <button
                      type="button"
                      onClick={() => setShowEraserPopover(false)}
                      className="text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <FiX size={13} />
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-center h-9 mb-2 rounded-xl bg-slate-50 border border-slate-100">
                  <span
                    className="rounded-full bg-slate-800/80 border border-slate-400 transition-all"
                    style={{
                      width: `${Math.max(8, Math.min(32, eraserSize * 2))}px`,
                      height: `${Math.max(8, Math.min(32, eraserSize * 2))}px`,
                    }}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEraserSize && setEraserSize(1)}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold border cursor-pointer ${
                      eraserSize <= 2
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-100 text-slate-600 border-slate-200'
                    }`}
                  >
                    Min
                  </button>
                  <input
                    type="range"
                    min="1"
                    max="15"
                    step="1"
                    value={eraserSize}
                    onChange={(e) => setEraserSize && setEraserSize(Number(e.target.value))}
                    className="flex-1 min-w-0 w-full accent-[#1A73E8] cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => setEraserSize && setEraserSize(15)}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold border cursor-pointer ${
                      eraserSize >= 14
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-100 text-slate-600 border-slate-200'
                    }`}
                  >
                    Max
                  </button>
                </div>
              </div>
            )}

            {/* Color & Weight Popover (Ref Images 4 & 5) */}
            {showColorPopover && (
              <div className="absolute top-12 left-1/2 -translate-x-1/2 w-56 bg-white rounded-2xl shadow-2xl border border-slate-200 p-3.5 z-50">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-semibold text-slate-500">Color</span>
                  <button
                    type="button"
                    onClick={() => setShowColorPopover(false)}
                    className="text-slate-400 hover:text-slate-700"
                  >
                    <FiX size={13} />
                  </button>
                </div>
                <div className="grid grid-cols-5 gap-2 mb-3">
                  {STUDIO_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setPenColor(hex)}
                      className={`w-7 h-7 rounded-md border transition cursor-pointer ${
                        penColor === hex
                          ? 'ring-2 ring-[#1A73E8] ring-offset-1 scale-105 border-slate-400'
                          : 'border-slate-200 hover:scale-105'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
                <div className="pt-2 border-t border-slate-100">
                  <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1.5">
                    <span>Weight</span>
                    <span className="font-bold text-slate-800">{weightPt}pt</span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="12"
                    step="1"
                    value={penSize}
                    onChange={(e) => setPenSize(Number(e.target.value))}
                    className="w-full accent-[#1A73E8] cursor-pointer"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Right: Clear / Done */}
          <div className="flex items-center gap-1 sm:gap-2 relative shrink-0">
            <button
              type="button"
              onClick={() => {
                setUploadedSlide(null);
                if (onUploadSlide) onUploadSlide(null);
                if (onClearWhiteboard) onClearWhiteboard();
              }}
              className="px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full border border-rose-200 bg-rose-50 text-rose-600 text-[10px] sm:text-[11px] font-bold hover:bg-rose-100 active:scale-95 transition cursor-pointer"
              title="Clear Board"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={exitAnnotationStudio}
              className="px-2.5 sm:px-3.5 py-1 rounded-full border border-[#1A73E8] text-[#1A73E8] text-[11px] sm:text-xs font-bold hover:bg-blue-50 transition cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>

        {/* Center Slide / Whiteboard Stage */}
        <div
          onClick={() => {
            setShowColorPopover(false);
            setShowEraserPopover(false);
          }}
          onMouseDownCapture={() => {
            setShowColorPopover(false);
            setShowEraserPopover(false);
          }}
          onTouchStartCapture={() => {
            setShowColorPopover(false);
            setShowEraserPopover(false);
          }}
          className="flex-1 min-h-0 p-3 sm:p-5 flex items-center justify-center relative overflow-hidden"
        >
          {activeReactions.length > 0 && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-40 pointer-events-none flex flex-col items-center gap-1.5">
              {activeReactions.map((r) => (
                <div
                  key={r.id}
                  className="px-3.5 py-1.5 rounded-full bg-[#202124]/95 border border-white/15 shadow-2xl backdrop-blur-md flex items-center gap-2 animate-bounce"
                >
                  <span className="text-xl leading-none">{r.emoji}</span>
                  <span className="text-xs font-bold text-white whitespace-nowrap">{r.senderName}</span>
                  {r.senderRole === 'trainer' && (
                    <span className="px-1.5 py-0.5 rounded-full bg-[#E91E63]/25 text-[#F48FB1] text-[9px] font-extrabold uppercase">
                      Trainer
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
          <div className="w-full h-full max-w-5xl rounded-2xl bg-white shadow-md border border-slate-200 overflow-hidden relative flex items-center justify-center">
            {(whiteboardSlide || uploadedSlide)?.image ? (
              <img
                src={(whiteboardSlide || uploadedSlide).image}
                alt={(whiteboardSlide || uploadedSlide).title}
                className="absolute inset-0 w-full h-full object-contain pointer-events-none select-none"
              />
            ) : (
              <div
                className="w-full h-full relative"
                style={{
                  backgroundImage: showGrid
                    ? 'radial-gradient(#CBD5E1 1px, transparent 1px)'
                    : 'none',
                  backgroundSize: '20px 20px',
                }}
              />
            )}

            <canvas
              ref={canvasRef}
              onMouseDown={onStartDraw}
              onMouseMove={onDrawMove}
              onMouseUp={onEndDraw}
              onMouseLeave={onEndDraw}
              onTouchStart={onStartDraw}
              onTouchMove={onDrawMove}
              onTouchEnd={onEndDraw}
              className="absolute inset-0 w-full h-full touch-none cursor-crosshair z-10"
            />
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // MODE A: DARK GOOGLE MEET LIVE CALL VIEW (Matches Ref Images 1, 2, 3)
  // =========================================================================
  const firstStudent = allStudentsInCall[0] || null;
  const activeRaisedCount = raisedHandsList.length;

  return (
    <div
      className="flex-1 flex h-full bg-[#131314] text-white overflow-hidden select-none relative"
      style={{ fontFamily: "'Poppins', 'Plus Jakarta Sans', sans-serif" }}
    >
      {renderQuestionToastBanner()}
      {renderJoinToastBanner()}
      <input
        ref={slideImageInputRef}
        type="file"
        accept="image/*"
        onChange={handleAddSlideImage}
        className="hidden"
      />

      {/* LEFT / MAIN DARK STAGE COLUMN */}
      <div className="flex-1 flex flex-col justify-between min-w-0 relative overflow-hidden">
        {/* TOP BAR (Ref Image 1 & 2) */}
        <div className="px-3 sm:px-5 pt-3 pb-2 flex items-center justify-between gap-2 shrink-0 z-20">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={onBack || onEndClass}
              className="w-10 h-10 rounded-full bg-[#28292C] hover:bg-[#3C4043] text-white flex items-center justify-center transition cursor-pointer"
              title="Back"
            >
              <FiArrowLeft size={18} />
            </button>

            <button
              type="button"
              onClick={() => openPeopleDrawer('people')}
              className="px-3 py-1.5 rounded-full bg-[#202124] hover:bg-[#3C4043] border border-white/10 text-xs font-semibold text-slate-100 flex items-center gap-2 cursor-pointer transition max-w-[230px] sm:max-w-xs"
              title="Tap to see who is connected"
            >
              {allStudentsInCall.length > 0 ? (
                <div className="flex -space-x-2 shrink-0">
                  {allStudentsInCall.slice(0, 3).map((st, idx) => (
                    <AvatarCircle
                      key={st.instituteId || st.id || idx}
                      src={normalizeAvatarUrl(st.avatar, '')}
                      alt={st.name || 'Student'}
                      initial={(st.name || 'S').slice(0, 1).toUpperCase()}
                      bgColor="#1A73E8"
                      sizeClass="w-6 h-6"
                      textClass="text-[10px]"
                      extraClass="ring-2 ring-[#202124]"
                    />
                  ))}
                </div>
              ) : (
                <AvatarCircle
                  src={normalizeAvatarUrl(myAvatar || user?.avatarUrl || user?.avatar, './assets/trainer_avatar.jpg')}
                  alt={user?.name || 'Trainer'}
                  initial={(user?.name || 'T').slice(0, 1).toUpperCase()}
                  bgColor="#E91E63"
                  sizeClass="w-6 h-6"
                  textClass="text-[10px]"
                  extraClass="ring-2 ring-[#202124] shrink-0"
                />
              )}
              <span className="truncate">
                {allStudentsInCall.length === 0
                  ? 'Waiting for students'
                  : allStudentsInCall.length === 1
                  ? `${allStudentsInCall[0].name} • 1 in call`
                  : `${allStudentsInCall[0].name} +${allStudentsInCall.length - 1} more`}
              </span>
              <FiUsers size={13} className="text-slate-400 shrink-0" />
            </button>

            {/* Mint Green Waiting-to-Join Icon Badge (Exact match to Ref Image 1 & 2!) */}
            {pendingJoinRequests.length > 0 && (
              <button
                type="button"
                onClick={() => openPeopleDrawer('people')}
                className="px-3 py-1.5 rounded-full bg-[#81C995] hover:bg-[#6DD58C] text-[#0D3B1E] font-bold text-xs flex items-center gap-1.5 shadow-md transition cursor-pointer animate-pulse"
                title="Students waiting to join"
              >
                <FiUserPlus size={15} />
                <span>{pendingJoinRequests.length}</span>
              </button>
            )}

            {/* Raised Hand / Query Alert Badge (Trainer-only!) */}
            {raisedHandsList.map((rh) => (
              <button
                key={rh.studentId}
                type="button"
                onClick={() => openPeopleDrawer('people')}
                className="px-3 py-1.5 rounded-full bg-[#3C4043] border border-amber-400/50 text-amber-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                title="Student has a query"
              >
                <FiHand size={13} className="text-amber-400" />
                <span>{rh.name} (Query)</span>
              </button>
            ))}
          </div>

          {/* Right: Speaker Mute Toggle */}
          <button
            type="button"
            onClick={() => setSpeakerMuted((s) => !s)}
            className={`w-10 h-10 rounded-full flex items-center justify-center transition cursor-pointer ${
              speakerMuted ? 'bg-[#F2B8B5] text-[#601410]' : 'bg-[#28292C] hover:bg-[#3C4043] text-white'
            }`}
            title={speakerMuted ? 'Unmute Speaker' : 'Speaker On'}
          >
            {speakerMuted ? <FiVolumeX size={18} /> : <FiVolume2 size={18} />}
          </button>
        </div>

        {/* TOAST ALERTS */}
        {(admissionToast || mediaStatusMsg || copiedLink) && (
          <div className="mx-auto px-4 py-2 rounded-full bg-[#28292C] border border-white/15 text-xs font-semibold text-emerald-300 shadow-xl z-30 flex items-center gap-2">
            <FiCheck size={14} />
            <span>{copiedLink ? 'Class invite link copied!' : admissionToast || mediaStatusMsg}</span>
            {(admissionToast || mediaStatusMsg) && (
              <button
                type="button"
                onClick={() => {
                  setAdmissionToast('');
                  setMediaStatusMsg('');
                }}
                className="text-slate-400 hover:text-white ml-1"
              >
                <FiX size={13} />
              </button>
            )}
          </div>
        )}

        {/* CENTER CALL STAGE */}
        <div
          ref={stageContainerRef}
          className="flex-1 min-h-0 flex flex-col items-center justify-center px-3 sm:px-6 pb-2 relative overflow-hidden"
        >
          {activeReactions.length > 0 && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-40 pointer-events-none flex flex-col items-center gap-1.5">
              {activeReactions.map((r) => (
                <div
                  key={r.id}
                  className="px-3.5 py-1.5 rounded-full bg-[#202124]/95 border border-white/15 shadow-2xl backdrop-blur-md flex items-center gap-2 animate-bounce"
                >
                  <span className="text-2xl leading-none">{r.emoji}</span>
                  <span className="text-xs font-bold text-white whitespace-nowrap">{r.senderName}</span>
                  {r.senderRole === 'trainer' && (
                    <span className="px-1.5 py-0.5 rounded-full bg-[#E91E63]/25 text-[#F48FB1] text-[9px] font-extrabold uppercase">
                      Trainer
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* 1. SCREEN SHARE ACTIVE (Trainer OR Student presenting!) */}
          {(sharedScreenFrame || isSystemScreenSharing || mainMode === 'screen') ? (
            <div className="w-full h-full max-w-4xl flex flex-col items-center justify-center relative py-2">
              <div className="w-full flex items-center justify-between gap-2 mb-2 px-1 flex-wrap">
                <div className="px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-bold flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span>
                    {uploadedFileName
                      ? `Presenting: ${uploadedFileName}`
                      : isLocalScreenSharing
                      ? "You're presenting your screen"
                      : `${screenPresenterName || 'Participant'} is presenting`}
                  </span>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {onShareFileClick && (
                    <button
                      type="button"
                      onClick={onShareFileClick}
                      className="px-3 py-1.5 rounded-full bg-[#3C4043] hover:bg-[#4E5256] text-white text-xs font-bold cursor-pointer"
                    >
                      Share Image / Slide
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={uploadedFileName ? onClearSharedFile : onToggleScreenShare}
                    className="px-3 py-1.5 rounded-full bg-[#EA4335] text-white text-xs font-bold cursor-pointer"
                  >
                    Stop presenting
                  </button>
                </div>
              </div>
              <div className="flex-1 w-full rounded-2xl overflow-hidden bg-black border border-white/10 flex items-center justify-center">
                {sharedScreenFrame ? (
                  <img
                    ref={bindScreenImgRef}
                    src={sharedScreenFrame}
                    alt="Shared Screen"
                    className="max-w-full max-h-full object-contain"
                  />
                ) : (
                  <div className="text-center p-6 space-y-2 text-slate-300">
                    <MdPresentToAll size={38} className="mx-auto text-[#A8C7FA] animate-pulse" />
                    <div className="text-sm font-bold text-white">Starting live screen broadcast...</div>
                    <div className="text-xs text-slate-400">
                      Confirm "Start now" on the prompt or tap "Share Image / Slide" above.
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : swapTwoStage ? (
            /* TRAINER SPOTLIGHT FULL-SCREEN VIEW (Trainer Big + Student Small in Movable PiP) */
            <div className="w-full flex-1 min-h-0 rounded-3xl bg-[#161719] border border-white/10 flex flex-col items-center justify-center relative overflow-hidden">
              {isCameraOn ? (
                <video
                  ref={pipRefToUse}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full h-full ${videoFitContain ? 'object-contain' : 'object-cover object-top'} ${videoMirrorClass}`}
                />
              ) : (
                <AvatarCircle
                  src={normalizeAvatarUrl(myAvatar || user?.avatarUrl || user?.avatar, './assets/trainer_avatar.jpg')}
                  alt={user?.name || 'Prof. Neha Sharma'}
                  initial={(user?.name || 'Prof. Neha Sharma').replace(/^Prof\.\s*/i, '').slice(0, 1).toUpperCase() || 'N'}
                  bgColor="#E91E63"
                  sizeClass="w-32 h-32 sm:w-36 sm:h-36"
                  textClass="text-4xl"
                  extraClass="border-2 border-white/20 shadow-2xl"
                />
              )}

              {/* Top-Right Studio Controls: Fit/Fill Camera + Minimize back to Students */}
              <div className="absolute top-3 right-3 flex items-center gap-2 z-20">
                {isCameraOn && (
                  <>
                    {onFlipCamera && (
                      <button
                        type="button"
                        onClick={onFlipCamera}
                        className="px-2.5 py-1.5 rounded-full bg-black/65 hover:bg-black/85 border border-white/15 text-[11px] font-semibold text-white flex items-center gap-1 cursor-pointer"
                        title="Switch Front/Back Camera"
                      >
                        <FiRefreshCw size={12} />
                        <span>Flip</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setVideoFitContain((v) => !v)}
                      className="px-2.5 py-1.5 rounded-full bg-black/65 hover:bg-black/85 border border-white/15 text-[11px] font-semibold text-white cursor-pointer"
                      title={videoFitContain ? 'Fill frame' : 'Show full uncropped camera'}
                    >
                      {videoFitContain ? 'Full Fit' : 'Fill'}
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setSwapTwoStage(false)}
                  className="px-3 py-1.5 rounded-full bg-black/70 hover:bg-black/90 border border-white/15 text-[11px] font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                  title="Show Students Big"
                >
                  <FiMinimize2 size={12} />
                  <span>{allStudentsInCall.length >= 2 ? 'Students Grid' : 'Minimize'}</span>
                </button>
              </div>

              <div className="absolute bottom-3 left-3 px-3 py-1 rounded-full bg-black/65 border border-white/10 text-xs font-semibold text-white flex items-center gap-1.5 z-10">
                {isMicOn ? (
                  <FiMic size={13} className="text-emerald-400" />
                ) : (
                  <FiMicOff size={13} className="text-slate-300" />
                )}
                <span>{`${user?.name || 'Prof. Neha Sharma'} (You)`}</span>
              </div>
            </div>
          ) : allStudentsInCall.length >= 2 ? (
            /* MULTI-STUDENT COMPACT GRID VIEW (Matches Reference Box Size & Adds Students Dynamically) */
            <div className="flex-1 min-h-0 w-full max-w-4xl mx-auto overflow-y-auto content-start grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 pt-1">
              {allStudentsInCall.map((st, idx) => {
                const stFrame = getStudentFrame(st);
                const stMic = isStudentMicOn(st);
                const stId = st.instituteId || st.id || `stu-${idx}`;
                return (
                  <div
                    key={stId}
                    className="rounded-2xl bg-[#2A2322] border border-white/5 h-40 sm:h-44 relative overflow-hidden flex items-center justify-center"
                  >
                    {stFrame ? (
                      <img src={stFrame} alt={st.name} className="w-full h-full object-cover object-top" />
                    ) : (
                      <AvatarCircle
                        src={normalizeAvatarUrl(st.avatar, '')}
                        alt={st.name || 'Student'}
                        initial={st.name?.slice(0, 1).toUpperCase() || 'S'}
                        bgColor="#1A73E8"
                        sizeClass="w-16 h-16"
                        textClass="text-2xl"
                        ringClass="shadow-lg"
                      />
                    )}
                    <div className="absolute bottom-2 left-2 px-2.5 py-0.5 rounded-full bg-black/55 border border-white/10 text-[11px] font-semibold text-white flex items-center gap-1 max-w-[85%]">
                      {stMic ? <FiMic size={11} className="text-emerald-400 shrink-0" /> : <FiMicOff size={11} className="shrink-0" />}
                      <span className="truncate">{st.name || 'Student'}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : firstStudent ? (
            /* 1-ON-1 FULL SCREEN STUDENT STAGE (2 Participants: Student Full Screen + Movable Trainer Card) */
            (() => {
              const stFrame = getStudentFrame(firstStudent);
              const stMic = isStudentMicOn(firstStudent);
              return (
                <div className="w-full flex-1 min-h-0 rounded-3xl bg-[#161719] border border-white/10 flex flex-col items-center justify-center relative overflow-hidden">
                  {stFrame ? (
                    <>
                      <img
                        src={stFrame}
                        alt={firstStudent.name}
                        className={`w-full h-full ${videoFitContain ? 'object-contain' : 'object-cover object-top'}`}
                      />
                      <button
                        type="button"
                        onClick={() => setVideoFitContain((v) => !v)}
                        className="absolute top-3 right-3 px-2.5 py-1.5 rounded-full bg-black/65 border border-white/15 text-[11px] font-semibold text-white cursor-pointer z-20"
                      >
                        {videoFitContain ? 'Full Fit' : 'Fill'}
                      </button>
                    </>
                  ) : (
                    <AvatarCircle
                      src={normalizeAvatarUrl(firstStudent?.avatar, '')}
                      alt={firstStudent?.name || 'Student'}
                      initial={firstStudent?.name?.slice(0, 1).toUpperCase() || 'A'}
                      bgColor="#1A73E8"
                      sizeClass="w-28 h-28 sm:w-32 sm:h-32"
                      textClass="text-4xl"
                      extraClass="border-2 border-white/20 shadow-2xl"
                    />
                  )}

                  <div className="absolute bottom-3 left-3 px-3 py-1 rounded-full bg-black/65 border border-white/10 text-xs font-semibold text-white flex items-center gap-1.5">
                    {stMic ? (
                      <FiMic size={13} className="text-emerald-400" />
                    ) : (
                      <FiMicOff size={13} className="text-slate-300" />
                    )}
                    <span>{firstStudent.name}</span>
                  </div>
                </div>
              );
            })()
          ) : (
            /* 3. EMPTY / WAITING ROOM VIEW */
            pendingJoinRequests.length > 0 && (
              <div className="w-full max-w-md text-center">
                <button
                  type="button"
                  onClick={() => openPeopleDrawer('people')}
                  className="inline-flex items-center gap-2.5 text-[#D2B4FC] hover:text-white text-sm font-semibold transition cursor-pointer"
                >
                  <FiUserPlus size={18} />
                  <span>People are waiting to join the call ({pendingJoinRequests.length})</span>
                </button>
              </div>
            )
          )}

          {/* MOVABLE / DRAGGABLE FLOATING PIP TILE (Shows Trainer by default, or Student when Trainer is Full Screen) */}
          {(() => {
            const showingSwappedStudent = Boolean(swapTwoStage && firstStudent && !sharedScreenFrame);
            if (swapTwoStage && !firstStudent && !sharedScreenFrame) return null;
            const stFrame = firstStudent ? getStudentFrame(firstStudent) : null;
            const stMic = firstStudent ? isStudentMicOn(firstStudent) : false;
            return (
              <div
                ref={floatingPipRef}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  beginPipDrag(e.clientX, e.clientY);
                }}
                onTouchStart={(e) => {
                  if (e.touches?.[0]) {
                    e.stopPropagation();
                    beginPipDrag(e.touches[0].clientX, e.touches[0].clientY);
                  }
                }}
                onTouchMove={movePipTouch}
                onTouchEnd={endPipTouch}
                style={
                  floatingPipPos
                    ? { left: `${floatingPipPos.x}px`, top: `${floatingPipPos.y}px` }
                    : { right: '14px', bottom: '12px' }
                }
                className="absolute w-28 sm:w-36 h-36 sm:h-44 rounded-2xl bg-[#3C4043] border border-white/20 shadow-2xl overflow-hidden flex flex-col items-center justify-center z-30 touch-none cursor-grab active:cursor-grabbing select-none"
                title="Drag to move • Tap to expand/swap"
              >
                {/* Top-Left Explicit Expand / Minimize Toggle Button */}
                {!sharedScreenFrame && (
                  <button
                    type="button"
                    onMouseDown={(e) => e.stopPropagation()}
                    onTouchStart={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSwapTwoStage((s) => !s);
                    }}
                    className="absolute top-2 left-2 w-7 h-7 rounded-full bg-black/65 hover:bg-black/90 text-white flex items-center justify-center z-20 cursor-pointer border border-white/15"
                    title={swapTwoStage ? 'Back to Student View' : 'Make Your View Big'}
                  >
                    {swapTwoStage ? <FiMinimize2 size={12} /> : <FiMaximize2 size={12} />}
                  </button>
                )}

                {showingSwappedStudent && allStudentsInCall.length >= 2 && (
                  <span className="absolute top-2 left-10 px-1.5 py-0.5 rounded-full bg-blue-600 text-[9px] font-bold text-white z-20 pointer-events-none">
                    +{allStudentsInCall.length - 1}
                  </span>
                )}

                <div className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/55 flex items-center justify-center z-10 pointer-events-none">
                  {(showingSwappedStudent ? stMic : isMicOn) ? (
                    <FiMic size={13} className="text-emerald-400" />
                  ) : (
                    <FiMicOff size={13} className="text-white" />
                  )}
                </div>

                {showingSwappedStudent ? (
                  stFrame ? (
                    <img src={stFrame} alt={firstStudent.name} className="w-full h-full object-cover object-top pointer-events-none" />
                  ) : (
                    <AvatarCircle
                      src={normalizeAvatarUrl(firstStudent?.avatar, '')}
                      alt={firstStudent?.name || 'Student'}
                      initial={firstStudent?.name?.slice(0, 1).toUpperCase() || 'A'}
                      bgColor="#1A73E8"
                      sizeClass="w-14 h-14"
                      textClass="text-lg"
                      extraClass="border-2 border-white/20"
                    />
                  )
                ) : isCameraOn ? (
                  <>
                    <video
                      ref={pipRefToUse}
                      autoPlay
                      playsInline
                      muted
                      className={`w-full h-full object-cover object-top pointer-events-none ${videoMirrorClass}`}
                    />
                    {onFlipCamera && (
                      <button
                        type="button"
                        onMouseDown={(e) => e.stopPropagation()}
                        onTouchStart={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          onFlipCamera();
                        }}
                        className="absolute bottom-7 right-2 w-7 h-7 rounded-full bg-black/60 text-white flex items-center justify-center cursor-pointer z-20"
                        title="Flip Camera"
                      >
                        <FiRefreshCw size={12} />
                      </button>
                    )}
                  </>
                ) : (
                  <AvatarCircle
                    src={normalizeAvatarUrl(myAvatar || user?.avatarUrl || user?.avatar, './assets/trainer_avatar.jpg')}
                    alt={user?.name || 'Prof. Neha Sharma'}
                    initial={(user?.name || 'Prof. Neha Sharma').replace(/^Prof\.\s*/i, '').slice(0, 1).toUpperCase() || 'N'}
                    bgColor="#E91E63"
                    sizeClass="w-14 h-14"
                    textClass="text-lg"
                    extraClass="border-2 border-white/20"
                  />
                )}
                <div className="absolute bottom-1.5 left-1.5 right-1.5 px-2 py-0.5 rounded-full bg-black/70 text-[10px] font-semibold text-white truncate pointer-events-none">
                  {showingSwappedStudent ? firstStudent.name : (user?.name || 'Prof. Neha Sharma')}
                </div>
              </div>
            );
          })()}
        </div>

        {/* REACTIONS QUICK POPUP */}
        {showReactions && (
          <div className="mx-auto mb-2 px-3 py-1.5 rounded-full bg-[#28292C] border border-white/15 flex items-center gap-2 shadow-xl z-30">
            {QUICK_REACTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => {
                  if (onSendReaction) {
                    onSendReaction(emoji);
                  } else {
                    setFloatingReaction(emoji);
                    setTimeout(() => setFloatingReaction(null), 2000);
                  }
                  setShowReactions(false);
                }}
                className="text-xl hover:scale-125 transition cursor-pointer px-1"
              >
                {emoji}
              </button>
            ))}
          </div>
        )}

        {/* MORE TOOLS POPUP MENU */}
        {showMoreMenu && (
          <div className="mx-auto mb-2 w-72 rounded-2xl bg-[#28292C] border border-white/15 p-2 shadow-2xl z-30 space-y-1">
            <button
              type="button"
              onClick={enterAnnotationStudio}
              className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 text-left text-xs font-semibold flex items-center gap-3 cursor-pointer"
            >
              <FiPenTool size={15} className="text-[#A8C7FA]" />
              <span>Whiteboard & Slide Studio</span>
            </button>
            <button
              type="button"
              onClick={() => openPeopleDrawer('qa')}
              className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 text-left text-xs font-semibold flex items-center justify-between cursor-pointer"
            >
              <span className="flex items-center gap-3">
                <FiMessageSquare size={15} className="text-amber-300" />
                <span>Ask Trainer (Private Q&A)</span>
              </span>
              {unreadStudentIds.length > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 text-[10px]">
                  {unreadQaCount > 0 ? `${unreadQaCount} new` : unreadStudentIds.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => openPeopleDrawer('people')}
              className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 text-left text-xs font-semibold flex items-center gap-3 cursor-pointer"
            >
              <FiUserPlus size={15} className="text-slate-300" />
              <span>People & Join Requests</span>
            </button>
          </div>
        )}

        {/* BOTTOM FLOATING GOOGLE MEET CONTROL DOCK (Exact Ref Images 1-3!) */}
        <div className="pb-4 pt-1 flex justify-center px-2 shrink-0 z-20">
          <div className="bg-[#202124] border border-white/10 rounded-full px-3 py-2 flex items-center gap-2 sm:gap-2.5 shadow-2xl">
            {/* 1. Camera */}
            <button
              type="button"
              onClick={onToggleCamera}
              className={`w-12 h-10 sm:w-14 sm:h-11 rounded-full flex items-center justify-center transition cursor-pointer ${
                isCameraOn
                  ? 'bg-[#3C4043] text-white hover:bg-[#4E5256]'
                  : 'bg-[#F2B8B5] text-[#601410] hover:bg-[#EEA4A0]'
              }`}
              title={isCameraOn ? 'Turn Camera Off' : 'Turn Camera On'}
            >
              {isCameraOn ? <FiVideo size={18} /> : <FiVideoOff size={18} />}
            </button>

            {/* 2. Mic */}
            <button
              type="button"
              onClick={onToggleMic}
              className={`w-12 h-10 sm:w-14 sm:h-11 rounded-full flex items-center justify-center transition cursor-pointer ${
                isMicOn
                  ? 'bg-[#3C4043] text-white hover:bg-[#4E5256]'
                  : 'bg-[#F2B8B5] text-[#601410] hover:bg-[#EEA4A0]'
              }`}
              title={isMicOn ? 'Mute Mic' : 'Unmute Mic'}
            >
              {isMicOn ? <FiMic size={18} /> : <FiMicOff size={18} />}
            </button>

            {/* 3. Reactions / Quick Praise */}
            <button
              type="button"
              onClick={() => setShowReactions((r) => !r)}
              className={`w-11 h-10 sm:w-12 sm:h-11 rounded-full flex items-center justify-center transition cursor-pointer ${
                showReactions ? 'bg-[#A8C7FA] text-[#062E6F]' : 'bg-[#3C4043] text-white hover:bg-[#4E5256]'
              }`}
              title="Reactions"
            >
              <FiSmile size={18} />
            </button>

            {/* 4. Present / Share Screen */}
            <button
              type="button"
              onClick={onToggleScreenShare}
              className={`w-12 h-10 sm:w-14 sm:h-11 rounded-full flex items-center justify-center transition cursor-pointer ${
                isSystemScreenSharing
                  ? 'bg-[#A8C7FA] text-[#062E6F]'
                  : 'bg-[#3C4043] text-white hover:bg-[#4E5256]'
              }`}
              title={isSystemScreenSharing ? 'Stop Presenting Screen' : 'Present / Share Screen'}
            >
              <MdPresentToAll size={19} />
            </button>

            {/* 5. Student Queries / Raised Hands */}
            <button
              type="button"
              onClick={() => openPeopleDrawer('people')}
              className={`w-11 h-10 sm:w-12 sm:h-11 rounded-full flex items-center justify-center relative transition cursor-pointer ${
                totalQueriesBadge > 0
                  ? 'bg-[#FDD663] text-slate-950'
                  : 'bg-[#3C4043] text-white hover:bg-[#4E5256]'
              }`}
              title="Student Queries & Raised Hands"
            >
              <FiHand size={17} />
              {totalQueriesBadge > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center">
                  {totalQueriesBadge}
                </span>
              )}
            </button>

            {/* 6. More Options (Whiteboard Studio, Upload Slides, Q&A) */}
            <button
              type="button"
              onClick={() => setShowMoreMenu((m) => !m)}
              className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center relative transition cursor-pointer ${
                showMoreMenu ? 'bg-[#A8C7FA] text-[#062E6F]' : 'bg-[#3C4043] text-white hover:bg-[#4E5256]'
              }`}
              title="More Tools (Whiteboard Studio, Slides, Q&A)"
            >
              <FiMoreVertical size={18} />
              {unreadQaCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-400 text-slate-950 text-[9px] font-black flex items-center justify-center">
                  {unreadQaCount}
                </span>
              )}
            </button>

            {/* 7. Red End Call Button */}
            <button
              type="button"
              onClick={onEndClass}
              className="w-14 h-10 sm:w-16 sm:h-11 rounded-full bg-[#EA4335] hover:bg-[#D93025] text-white flex items-center justify-center shadow-lg transition cursor-pointer"
              title="End Class"
            >
              <FiPhoneOff size={18} />
            </button>
          </div>
        </div>
      </div>

      {/* RIGHT WHITE DRAWER PANEL: PEOPLE | INFORMATION | TOOLS (Exact Ref Images 2 & 3!) */}
      {drawerOpen && (
        <div className="fixed inset-0 sm:static sm:inset-auto z-40 sm:p-2 sm:pl-0 flex justify-end bg-black/50 sm:bg-transparent">
          <div className="w-full max-w-sm sm:w-[340px] h-full bg-white text-slate-900 sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden">
            {/* Drawer Header */}
            <div className="px-4 py-3.5 flex items-center gap-3 border-b border-slate-100">
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="w-8 h-8 rounded-full hover:bg-slate-100 text-slate-700 flex items-center justify-center cursor-pointer"
              >
                <FiX size={18} />
              </button>
              <h3 className="text-base font-bold text-slate-900 truncate">
                Connected ({allStudentsInCall.length + 1})
              </h3>
            </div>

            {/* People Tab */}
            <div className="flex border-b border-slate-200 px-2">
              {[
                { id: 'people', label: 'People' },
              ].map((tab) => {
                const active = drawerTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setDrawerTab(tab.id)}
                    className={`flex-1 py-2.5 text-xs font-bold relative transition cursor-pointer ${
                      active ? 'text-[#1A73E8]' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {tab.id === 'people' && pendingJoinRequests.length > 0 && (
                      <span className="ml-1 px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-700 text-[10px]">
                        {pendingJoinRequests.length}
                      </span>
                    )}
                    {active && (
                      <span className="absolute bottom-0 left-4 right-4 h-0.5 bg-[#1A73E8] rounded-full" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto p-4">
              {drawerTab === 'people' && (
                <div className="space-y-4">
                  {/* Search + Add People Button */}
                  <div className="flex items-center gap-2">
                    <div className="flex-1 bg-[#F1F3F4] rounded-full px-3.5 py-2 flex items-center gap-2">
                      <FiSearch size={15} className="text-slate-500 shrink-0" />
                      <input
                        type="text"
                        value={peopleSearch}
                        onChange={(e) => setPeopleSearch(e.target.value)}
                        placeholder="Search for someone in this call"
                        className="bg-transparent text-xs text-slate-800 outline-none w-full placeholder:text-slate-500"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleShareInvite}
                      className="w-9 h-9 rounded-full bg-[#F1F3F4] hover:bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 cursor-pointer"
                      title="Share Invite"
                    >
                      <FiUserPlus size={16} />
                    </button>
                  </div>

                  {/* WAITING TO JOIN SECTION (Exact Ref Image 2!) */}
                  {filteredPendingRequests.length > 0 && (
                    <div className="space-y-2.5">
                      <div className="text-xs font-bold text-slate-600">Waiting to join</div>
                      {filteredPendingRequests.map((req) => (
                        <div
                          key={req.instituteId}
                          className="flex items-center justify-between gap-2 py-1"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="relative shrink-0">
                              <AvatarCircle
                                src={normalizeAvatarUrl(req.avatar, '')}
                                alt={req.name || 'Student'}
                                initial={req.name?.slice(0, 1).toUpperCase() || 'S'}
                                bgColor="#1A73E8"
                                sizeClass="w-9 h-9"
                                textClass="text-xs"
                              />
                              <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#1E8E3E] border-2 border-white" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 truncate">
                                {req.name}
                              </div>
                              <div className="text-[10px] text-slate-500 truncate">
                                {req.instituteId}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => onRespondJoin(req, true)}
                              className="w-8 h-8 rounded-full hover:bg-blue-50 text-[#1A73E8] flex items-center justify-center cursor-pointer"
                              title="Admit Student"
                            >
                              <FiUserPlus size={16} />
                            </button>
                            <button
                              type="button"
                              onClick={() => onRespondJoin(req, false)}
                              className="w-8 h-8 rounded-full hover:bg-rose-50 text-slate-500 hover:text-rose-600 flex items-center justify-center cursor-pointer"
                              title="Decline"
                            >
                              <FiX size={16} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* STUDENT QUERIES (HAND RAISED) */}
                  {raisedHandsList.length > 0 && (
                    <div className="space-y-2 pt-1">
                      <div className="text-xs font-bold text-amber-700">Student Queries ({raisedHandsList.length})</div>
                      {raisedHandsList.map((rh) => (
                        <div
                          key={rh.studentId}
                          className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <FiHand size={14} className="text-amber-600 shrink-0" />
                            <span className="text-xs font-bold text-slate-900 truncate">
                              {rh.name} has a query
                            </span>
                          </div>
                          {onClearSingleHandRaise && (
                            <button
                              type="button"
                              onClick={() => onClearSingleHandRaise(rh.studentId)}
                              className="px-2 py-1 rounded-lg bg-white border border-amber-300 text-[10px] font-bold text-amber-800 cursor-pointer"
                            >
                              Resolve
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* IN CALL SECTION (Exact Ref Images 2 & 3!) */}
                  <div className="space-y-2.5 pt-1">
                    <div className="text-xs font-bold text-slate-600">In call</div>

                    {/* Trainer Host Row */}
                    <div className="flex items-center justify-between gap-2 py-1">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="relative shrink-0">
                          <AvatarCircle
                            src={normalizeAvatarUrl(myAvatar || user?.avatarUrl || user?.avatar, './assets/trainer_avatar.jpg')}
                            alt={user?.name || 'Prof. Neha Sharma'}
                            initial={(user?.name || 'Prof. Neha Sharma').replace(/^Prof\.\s*/i, '').slice(0, 1).toUpperCase() || 'N'}
                            bgColor="#E91E63"
                            sizeClass="w-9 h-9"
                            textClass="text-xs"
                          />
                          <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#1E8E3E] border-2 border-white" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 truncate">
                            {user?.name || 'Prof. Neha Sharma'} (You)
                          </div>
                          <div className="text-[11px] text-slate-500">Meeting host</div>
                        </div>
                      </div>
                      {isMicOn ? (
                        <FiMic size={15} className="text-emerald-600 shrink-0" />
                      ) : (
                        <FiMicOff size={15} className="text-slate-400 shrink-0" />
                      )}
                    </div>

                    {/* Admitted Students */}
                    {filteredInCallStudents.map((st, idx) => {
                      const stKey = st.instituteId || st.id || `stu-${idx}`;
                      const isMenuOpen = activeStudentMenuId === stKey;
                      const isMutedByTrainer = mutedStudentIds.includes(String(st.instituteId || st.id || '').trim().toUpperCase());
                      return (
                        <div
                          key={stKey}
                          className="flex items-center justify-between gap-2 py-1 relative"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="relative shrink-0">
                              <AvatarCircle
                                src={normalizeAvatarUrl(st.avatar, '')}
                                alt={st.name || 'Student'}
                                initial={st.name?.slice(0, 1).toUpperCase() || 'S'}
                                bgColor="#1E293B"
                                sizeClass="w-9 h-9"
                                textClass="text-xs"
                              />
                              <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#1E8E3E] border-2 border-white" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 truncate">
                                {st.name}
                              </div>
                              <div className="text-[10px] text-slate-500 truncate">
                                {st.instituteId}{isMutedByTrainer ? ' • Muted' : ''}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0 text-slate-500 relative">
                            {isStudentMicOn(st) && !isMutedByTrainer ? (
                              <FiMic size={15} className="text-emerald-600" />
                            ) : (
                              <FiMicOff size={15} className={isMutedByTrainer ? 'text-rose-500' : ''} />
                            )}
                            <button
                              type="button"
                              onClick={() => setActiveStudentMenuId(isMenuOpen ? null : stKey)}
                              className="w-7 h-7 rounded-full hover:bg-slate-100 text-slate-600 flex items-center justify-center cursor-pointer"
                              title="Student options"
                            >
                              <FiMoreVertical size={15} />
                            </button>

                            {isMenuOpen && (
                              <div className="absolute right-0 top-8 z-50 w-44 bg-white rounded-2xl shadow-xl border border-slate-200 p-1.5 space-y-1">
                                {isMutedByTrainer ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveStudentMenuId(null);
                                      if (onUnmuteStudent) onUnmuteStudent(st);
                                    }}
                                    className="w-full px-3 py-2 rounded-xl hover:bg-emerald-50 text-left text-xs font-bold text-emerald-700 flex items-center gap-2 cursor-pointer"
                                  >
                                    <FiMic size={13} className="text-emerald-600" />
                                    <span>Unmute Student</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveStudentMenuId(null);
                                      if (onMuteStudent) onMuteStudent(st);
                                    }}
                                    className="w-full px-3 py-2 rounded-xl hover:bg-slate-100 text-left text-xs font-bold text-slate-800 flex items-center gap-2 cursor-pointer"
                                  >
                                    <FiMicOff size={13} className="text-slate-600" />
                                    <span>Mute Student</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveStudentMenuId(null);
                                    if (onRemoveStudent) onRemoveStudent(st);
                                  }}
                                  className="w-full px-3 py-2 rounded-xl hover:bg-rose-50 text-left text-xs font-bold text-rose-600 flex items-center gap-2 cursor-pointer"
                                >
                                  <FiPhoneOff size={13} className="text-rose-600" />
                                  <span>Remove from Class</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    {filteredInCallStudents.length === 0 && (
                      <div className="text-[11px] text-slate-400 pt-1">
                        Admitted students will appear here ({participantCount} enrolled).
                      </div>
                    )}
                  </div>
                </div>
              )}

              {drawerTab === 'qa' && (
                <div className="flex flex-col h-full space-y-3">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setDrawerTab('people')}
                      className="text-xs font-bold text-[#1A73E8] flex items-center gap-1 cursor-pointer"
                    >
                      <FiArrowLeft size={13} />
                      <span>Back to People</span>
                    </button>
                    <span className="text-[11px] font-bold text-slate-500">Private Q&A</span>
                  </div>

                  <div className="flex gap-1.5 overflow-x-auto pb-1">
                    {unreadStudentIds.map((stId) => {
                      const thread = trainerQuestionsByStudent[stId] || [];
                      const stName = thread[0]?.sender || stId;
                      return (
                        <button
                          key={stId}
                          type="button"
                          onClick={() => setSelectedStudentId(stId)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 cursor-pointer ${
                            selectedStudentId === stId
                              ? 'bg-[#1A73E8] text-white'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {stName}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex-1 overflow-y-auto space-y-2 max-h-64">
                    {(trainerQuestionsByStudent[selectedStudentId] || []).map((msg) => (
                      <div
                        key={msg.id}
                        className={`p-2.5 rounded-xl text-xs ${
                          msg.fromRole === 'trainer'
                            ? 'bg-[#1A73E8] text-white ml-4'
                            : 'bg-slate-100 text-slate-800 mr-4'
                        }`}
                      >
                        <div className="text-[10px] font-bold opacity-75 mb-0.5">{msg.sender}</div>
                        <div>{msg.text}</div>
                      </div>
                    ))}
                  </div>

                  <form onSubmit={onSendTrainerReply} className="flex items-center gap-2 pt-2 border-t border-slate-100">
                    <input
                      type="text"
                      value={trainerReplyInput}
                      onChange={(e) => setTrainerReplyInput(e.target.value)}
                      placeholder="Reply privately..."
                      className="flex-1 bg-slate-100 rounded-xl px-3 py-2 text-xs text-slate-900 outline-none"
                    />
                    <button
                      type="submit"
                      className="w-9 h-9 rounded-xl bg-[#1A73E8] text-white flex items-center justify-center cursor-pointer"
                    >
                      <FiSend size={14} />
                    </button>
                  </form>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
