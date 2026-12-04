import React, { useState, useEffect, useRef } from 'react';
import {
  FiArrowLeft,
  FiUserPlus,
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

export default function TrainerMeetStudio({
  user,
  roomId,
  classTitle,
  batchName,
  apiHost,
  participantsCount,
  participantsList = [],
  pendingJoinRequests,
  admissionToast,
  setAdmissionToast,
  raisedHands,
  isMicOn,
  isCameraOn,
  bindPipVideoRef,
  isScreenSharing,
  screenFrame,
  canvasRef,
  activeTool,
  setActiveTool,
  selectedColor,
  setSelectedColor,
  penWeight,
  setPenWeight,
  eraserWeight = 24,
  setEraserWeight,
  showGrid,
  setShowGrid,
  chatMessages,
  newChatText,
  setNewChatText,
  onSendChat,
  onToggleMic,
  onToggleCamera,
  onToggleScreenShare,
  onRespondJoin,
  onSwitchMode,
  onEndClass,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onUndo,
  onRedo,
  canUndo = false,
  canRedo = false,
  onClearBoard,
  onResolveRaisedHand,
  activeReactions = [],
  onSendReaction,
  incomingQuestionToast,
  onDismissQuestionToast,
  unreadQaCount = 0,
  onClearUnreadQa,
  initialOpenQa = false,
}) {
  const [studioMode, setStudioMode] = useState('meet'); // 'meet' | 'studio'
  const [drawerOpen, setDrawerOpen] = useState(Boolean(initialOpenQa));
  const [drawerTab, setDrawerTab] = useState(initialOpenQa ? 'qa' : 'people'); // 'people' | 'info' | 'tools' | 'qa'
  const [peopleSearch, setPeopleSearch] = useState('');
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [showReactions, setShowReactions] = useState(false);
  const [floatingReaction, setFloatingReaction] = useState(null);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showColorPopover, setShowColorPopover] = useState(false);
  const [showEraserPopover, setShowEraserPopover] = useState(false);
  const [showStudioSettings, setShowStudioSettings] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [uploadedSlide, setUploadedSlide] = useState(null);
  const slideImageInputRef = useRef(null);
  const [floatingPipPos, setFloatingPipPos] = useState(null);
  const [swapTwoStage, setSwapTwoStage] = useState(false);
  const [videoFitContain, setVideoFitContain] = useState(true);

  const stageContainerRef = useRef(null);
  const floatingPipRef = useRef(null);
  const dragStateRef = useRef({ active: false, moved: false, allowTapSwap: true, startX: 0, startY: 0, origX: 0, origY: 0 });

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
        if (!dragStateRef.current.moved && dragStateRef.current.allowTapSwap) {
          setSwapTwoStage((s) => !s);
        }
        dragStateRef.current.active = false;
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, []);

  const beginPipDrag = (clientX, clientY, allowTapSwap = true) => {
    const container = stageContainerRef.current;
    const pip = floatingPipRef.current;
    if (!container || !pip) return;
    const cRect = container.getBoundingClientRect();
    const pRect = pip.getBoundingClientRect();
    dragStateRef.current = {
      active: true,
      moved: false,
      allowTapSwap,
      startX: clientX,
      startY: clientY,
      origX: pRect.left - cRect.left,
      origY: pRect.top - cRect.top,
    };
  };

  useEffect(() => {
    const t = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(t);
  }, []);

  const formatDuration = (secs) => {
    const m = String(Math.floor(secs / 60)).padStart(2, '0');
    const s = String(secs % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  const inviteLinkText = `${apiHost?.replace(/^https?:\/\//, '') || '192.168.31.223:5001'}/join/${roomId}`;

  const handleCopyInvite = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(`Join RizeWorld Live Class (${roomId}): http://${inviteLinkText}`).catch(() => { });
    }
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2200);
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
          setStudioMode('meet');
          openPeopleDrawer('qa');
          if (onDismissQuestionToast) onDismissQuestionToast();
        }}
        className="fixed top-4 left-1/2 -translate-x-1/2 z-[70] w-[calc(100%-24px)] max-w-md bg-[#202124]/95 backdrop-blur-md text-white rounded-2xl px-4 py-3 shadow-2xl border border-amber-400/45 flex items-center gap-3 cursor-pointer"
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
    if (onSwitchMode) onSwitchMode(screenFrame ? 'screen' : 'video');
  };

  const handleSelectStudioTool = (tool) => {
    if (tool === 'pen' || tool === 'marker') {
      setShowEraserPopover(false);
      if (activeTool === tool) {
        setShowColorPopover((prev) => !prev);
      } else {
        setActiveTool(tool);
        setShowColorPopover(true);
      }
    } else if (tool === 'eraser') {
      setShowColorPopover(false);
      if (activeTool === 'eraser') {
        setShowEraserPopover((prev) => !prev);
      } else {
        setActiveTool('eraser');
        setShowEraserPopover(true);
      }
    } else {
      setActiveTool(tool);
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
    } catch (e) { }
  };

  const handleAddSlideImage = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUploadedSlide({ title: file.name, image: reader.result });
        setStudioMode('studio');
        if (onSwitchMode) onSwitchMode('whiteboard');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const raisedHandsList = Array.isArray(raisedHands) ? raisedHands : [];
  const inCallStudents = (participantsList || []).filter((p) => p.role !== 'trainer' && p.online !== false);
  const firstStudent = inCallStudents[0] || null;
  const filteredPendingRequests = (pendingJoinRequests || []).filter((r) => {
    const name = r.name || '';
    const id = r.instituteId || r.studentId || '';
    return !peopleSearch.trim() ||
      name.toLowerCase().includes(peopleSearch.toLowerCase()) ||
      id.toLowerCase().includes(peopleSearch.toLowerCase());
  });

  if (studioMode === 'studio') {
    const weightPt = Number(penWeight || 6).toFixed(1);
    return (
      <div className="h-screen max-h-screen w-full flex flex-col bg-[#F2F3F7] text-slate-900 overflow-hidden select-none relative">
        {renderQuestionToastBanner()}
        <input
          ref={slideImageInputRef}
          type="file"
          accept="image/*"
          onChange={handleAddSlideImage}
          className="hidden"
        />

        {/* Top Studio Toolbar */}
        <div className="bg-white border-b border-slate-200 px-2 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 shrink-0 z-30 relative">
          <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
            <div className="px-2 sm:px-2.5 py-1 rounded-full bg-[#EEF4FF] text-[#1A73E8] text-[11px] sm:text-xs font-bold flex items-center gap-1 sm:gap-1.5">
              <FiVideo size={12} />
              <span>{formatDuration(elapsedSeconds)}</span>
            </div>
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              className={`p-1 sm:p-1.5 rounded-lg transition ${canUndo ? 'text-slate-700 hover:bg-slate-100 active:scale-95 cursor-pointer' : 'text-slate-300 cursor-default'
                }`}
              title="Undo"
            >
              <FiCornerUpLeft size={16} />
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              className={`p-1 sm:p-1.5 rounded-lg transition ${canRedo ? 'text-slate-700 hover:bg-slate-100 active:scale-95 cursor-pointer' : 'text-slate-300 cursor-default'
                }`}
              title="Redo"
            >
              <FiCornerUpRight size={16} />
            </button>
          </div>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleSelectStudioTool('pen')}
              className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex flex-col items-center justify-center transition cursor-pointer ${activeTool === 'pen' ? 'bg-slate-100 ring-1 ring-slate-300 text-slate-900' : 'text-slate-600 hover:bg-slate-100'
                }`}
              title="Pen"
            >
              <FiPenTool size={15} />
              <span className="w-4 h-0.5 rounded-full mt-0.5" style={{ backgroundColor: selectedColor }} />
            </button>

            <button
              type="button"
              onClick={() => handleSelectStudioTool('marker')}
              className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex flex-col items-center justify-center transition cursor-pointer ${activeTool === 'marker' ? 'bg-slate-100 ring-1 ring-slate-300 text-slate-900' : 'text-slate-600 hover:bg-slate-100'
                }`}
              title="Highlighter"
            >
              <FiHighlighter size={15} />
              <span className="w-4 h-0.5 rounded-full mt-0.5 bg-amber-400" />
            </button>

            <div className="w-px h-5 bg-slate-200 mx-0.5" />

            <button
              type="button"
              onClick={() => handleSelectStudioTool('eraser')}
              className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex flex-col items-center justify-center transition cursor-pointer ${activeTool === 'eraser' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              title="Eraser Size (Click for Min/Max)"
            >
              <FiEraser size={15} />
              <span
                className={`rounded-full mt-0.5 ${activeTool === 'eraser' ? 'bg-white' : 'bg-slate-400'}`}
                style={{ width: `${Math.max(4, Math.min(14, Math.round(eraserWeight / 5)))}px`, height: '2px' }}
              />
            </button>
          </div>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onClearBoard && onClearBoard()}
              className="px-2 sm:px-2.5 py-0.5 rounded-full border border-rose-200 bg-rose-50 text-rose-600 text-[11px] font-bold hover:bg-rose-100 transition cursor-pointer"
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

          {showEraserPopover && (
            <div className="absolute top-full mt-2 left-1/2 -translate-x-1/2 w-[calc(100%-24px)] max-w-[264px] bg-white rounded-2xl shadow-2xl border border-slate-200 p-3.5 z-50">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-bold text-slate-700">Eraser Size</span>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-black text-[#1A73E8]">{eraserWeight}px</span>
                  <button type="button" onClick={() => setShowEraserPopover(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                    <FiX size={13} />
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-center h-9 mb-2 rounded-xl bg-slate-50 border border-slate-100">
                <span
                  className="rounded-full bg-slate-800/80 border border-slate-400 transition-all"
                  style={{
                    width: `${Math.max(6, Math.min(34, Math.round(eraserWeight / 2.2)))}px`,
                    height: `${Math.max(6, Math.min(34, Math.round(eraserWeight / 2.2)))}px`,
                  }}
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEraserWeight && setEraserWeight(6)}
                  className="px-2 py-0.5 rounded-md text-[10px] font-bold border bg-slate-100 text-slate-600 border-slate-200 cursor-pointer shrink-0"
                >
                  Min
                </button>
                <input
                  type="range"
                  min="6"
                  max="80"
                  step="2"
                  value={eraserWeight}
                  onChange={(e) => setEraserWeight && setEraserWeight(Number(e.target.value))}
                  className="flex-1 min-w-0 w-full accent-[#1A73E8] cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => setEraserWeight && setEraserWeight(80)}
                  className="px-2 py-0.5 rounded-md text-[10px] font-bold border bg-slate-100 text-slate-600 border-slate-200 cursor-pointer shrink-0"
                >
                  Max
                </button>
              </div>
            </div>
          )}

          {showColorPopover && (
            <div className="absolute top-full mt-2 left-1/2 -translate-x-1/2 w-[calc(100%-24px)] max-w-[240px] bg-white rounded-2xl shadow-2xl border border-slate-200 p-3.5 z-50">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-semibold text-slate-500">Color</span>
                <button
                  type="button"
                  onClick={() => setShowColorPopover(false)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <FiX size={13} />
                </button>
              </div>
              <div className="grid grid-cols-5 gap-2 mb-3">
                {STUDIO_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setSelectedColor(hex)}
                    className={`w-7 h-7 rounded-md border transition cursor-pointer ${selectedColor === hex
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
                  value={penWeight}
                  onChange={(e) => setPenWeight(Number(e.target.value))}
                  className="w-full accent-[#1A73E8] cursor-pointer"
                />
              </div>
            </div>
          )}
        </div>

        {/* Center Slide Canvas Stage */}
        <div
          ref={stageContainerRef}
          onClick={() => {
            setShowColorPopover(false);
            setShowEraserPopover(false);
          }}
          onMouseDownCapture={() => {
            setShowColorPopover(false);
            setShowEraserPopover(false);
          }}
          className="flex-1 min-h-0 p-3 sm:p-4 flex items-center justify-center relative overflow-hidden"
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
            {uploadedSlide?.image ? (
              <img
                src={uploadedSlide.image}
                alt={uploadedSlide.title}
                className="absolute inset-0 w-full h-full object-contain pointer-events-none select-none"
              />
            ) : (
              <div
                className="w-full h-full relative"
                style={{
                  backgroundImage: showGrid ? 'radial-gradient(#CBD5E1 1px, transparent 1px)' : 'none',
                  backgroundSize: '20px 20px',
                }}
              />
            )}

            <canvas
              ref={canvasRef}
              width={1400}
              height={1000}
              onMouseDown={onPointerDown}
              onMouseMove={onPointerMove}
              onMouseUp={onPointerUp}
              onMouseLeave={onPointerUp}
              onTouchStart={onPointerDown}
              onTouchMove={onPointerMove}
              onTouchEnd={onPointerUp}
              className="absolute inset-0 w-full h-full touch-none cursor-crosshair z-10"
            />
          </div>

          {isCameraOn && (
            <div
              ref={floatingPipRef}
              onPointerDown={(e) => {
                e.stopPropagation();
                beginPipDrag(e.clientX, e.clientY, false);
              }}
              style={
                floatingPipPos
                  ? { left: `${floatingPipPos.x}px`, top: `${floatingPipPos.y}px` }
                  : { right: '20px', bottom: '20px' }
              }
              className="absolute w-24 h-32 sm:w-32 sm:h-40 rounded-2xl bg-[#202124] border-2 border-white/80 shadow-2xl overflow-hidden flex items-center justify-center z-30 cursor-grab active:cursor-grabbing select-none touch-none"
              title="Drag to move your camera"
            >
              <video
                ref={bindPipVideoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover object-top -scale-x-100 pointer-events-none"
              />
              <div className="absolute bottom-1.5 left-1.5 right-1.5 px-2 py-0.5 rounded-full bg-black/70 text-[10px] font-semibold text-white truncate pointer-events-none">
                {user?.name || 'Prof. Neha Sharma'}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen max-h-screen w-full flex bg-[#131314] text-white overflow-hidden select-none relative">
      {renderQuestionToastBanner()}
      <input
        ref={slideImageInputRef}
        type="file"
        accept="image/*"
        onChange={handleAddSlideImage}
        className="hidden"
      />

      <div className="flex-1 flex flex-col justify-between min-w-0 relative overflow-hidden">
        {/* Top Bar */}
        <div className="px-3 sm:px-6 pt-3 pb-2 flex items-center justify-between gap-2 shrink-0 z-20">
          <div className="flex items-center gap-2 flex-wrap min-w-0 flex-1">
            <button
              type="button"
              onClick={onEndClass}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#28292C] hover:bg-[#3C4043] text-white flex items-center justify-center transition cursor-pointer shrink-0"
              title="Leave / End Class"
            >
              <FiArrowLeft size={18} />
            </button>

            <div className="px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-full bg-[#202124] border border-white/10 text-[11px] sm:text-xs font-medium text-slate-200 flex items-center gap-2 min-w-0 max-w-[200px] sm:max-w-none">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
              <span className="truncate">{participantsCount <= 1 ? "You're the only one here" : `${roomId} • ${participantsCount} in class`}</span>
            </div>

            {pendingJoinRequests.length > 0 && (
              <button
                type="button"
                onClick={() => openPeopleDrawer('people')}
                className="px-3 py-1.5 rounded-full bg-[#81C995] hover:bg-[#6DD58C] text-[#0D3B1E] font-bold text-xs flex items-center gap-1.5 shadow-md transition cursor-pointer animate-pulse"
              >
                <FiUserPlus size={15} />
                <span>{pendingJoinRequests.length}</span>
              </button>
            )}

            {raisedHandsList.map((rh) => (
              <button
                key={rh.studentId}
                type="button"
                onClick={() => openPeopleDrawer('people')}
                className="px-3 py-1.5 rounded-full bg-[#3C4043] border border-amber-400/50 text-amber-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <FiHand size={13} className="text-amber-400" />
                <span>{rh.name} (Query)</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setSpeakerMuted((s) => !s)}
            className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center transition cursor-pointer shrink-0 ${speakerMuted ? 'bg-[#F2B8B5] text-[#601410]' : 'bg-[#28292C] hover:bg-[#3C4043] text-white'
              }`}
          >
            {speakerMuted ? <FiVolumeX size={18} /> : <FiVolume2 size={18} />}
          </button>
        </div>

        {(admissionToast || copiedLink) && (
          <div className="mx-auto px-4 py-2 rounded-full bg-[#28292C] border border-white/15 text-xs font-semibold text-emerald-300 shadow-xl z-30 flex items-center gap-2">
            <FiCheck size={14} />
            <span>{copiedLink ? 'Class invite link copied!' : admissionToast}</span>
            {admissionToast && (
              <button type="button" onClick={() => setAdmissionToast('')} className="text-slate-400 hover:text-white ml-1">
                <FiX size={13} />
              </button>
            )}
          </div>
        )}

        {/* Center Dark Stage */}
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

          {screenFrame ? (
            <div className="w-full h-full max-w-4xl flex flex-col items-center justify-center py-2">
              <div className="w-full flex items-center justify-between mb-2">
                <span className="px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-bold">
                  Live Screen Stream
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={enterAnnotationStudio}
                    className="px-3 py-1.5 rounded-full bg-[#A8C7FA] text-[#062E6F] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <FiPenTool size={12} />
                    <span>Annotation Studio</span>
                  </button>
                  {onToggleScreenShare && (
                    <button
                      type="button"
                      onClick={onToggleScreenShare}
                      className="px-3 py-1.5 rounded-full bg-[#EA4335] text-white text-xs font-bold cursor-pointer"
                    >
                      Stop presenting
                    </button>
                  )}
                </div>
              </div>
              <div className="flex-1 w-full rounded-2xl overflow-hidden bg-black border border-white/10 flex items-center justify-center">
                <img
                  src={screenFrame.startsWith('data:') ? screenFrame : `data:image/jpeg;base64,${screenFrame}`}
                  alt="Shared Screen"
                  className="max-w-full max-h-full object-contain"
                />
              </div>
            </div>
          ) : swapTwoStage ? (
            <div className="w-full flex-1 min-h-0 max-w-5xl mx-auto rounded-3xl bg-[#161719] border border-white/10 flex flex-col items-center justify-center relative overflow-hidden">
              {isCameraOn ? (
                <video
                  ref={bindPipVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full h-full ${videoFitContain ? 'object-contain' : 'object-cover object-top'} -scale-x-100`}
                />
              ) : (
                <div className="w-32 h-32 rounded-full bg-[#E91E63] text-white font-black text-4xl flex items-center justify-center overflow-hidden border-2 border-white/20 shadow-2xl">
                  <img
                    src={user?.avatarUrl || './assets/trainer_avatar.jpg'}
                    alt={user?.name || 'Prof. Neha Sharma'}
                    onError={(e) => { e.currentTarget.style.display = 'none'; }}
                    className="w-full h-full object-cover object-top"
                  />
                </div>
              )}

              <div className="absolute top-3 right-3 flex items-center gap-2 z-20">
                {isCameraOn && (
                  <button
                    type="button"
                    onClick={() => setVideoFitContain((v) => !v)}
                    className="px-2.5 py-1.5 rounded-full bg-black/65 hover:bg-black/85 border border-white/15 text-[11px] font-semibold text-white cursor-pointer"
                  >
                    {videoFitContain ? 'Full Fit' : 'Fill'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSwapTwoStage(false)}
                  className="px-3 py-1.5 rounded-full bg-black/70 hover:bg-black/90 border border-white/15 text-[11px] font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <FiMinimize2 size={12} />
                  <span>{inCallStudents.length >= 2 ? 'Students Grid' : 'Minimize'}</span>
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
          ) : inCallStudents.length >= 2 ? (
            <div className="flex-1 min-h-0 w-full max-w-4xl mx-auto overflow-y-auto content-start grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 pt-1">
              {inCallStudents.map((st, idx) => (
                <div
                  key={st.instituteId || `stu-${idx}`}
                  className="rounded-2xl bg-[#2A2322] border border-white/5 h-40 sm:h-44 relative overflow-hidden flex items-center justify-center"
                >
                  <div className="w-16 h-16 rounded-full bg-[#1A73E8] text-white font-black text-2xl flex items-center justify-center overflow-hidden shadow-lg">
                    <img
                      src={st.avatar?.startsWith('/assets/') ? `.${st.avatar}` : (st.avatar || './assets/avatar_boy.png')}
                      alt={st.name || 'Student'}
                      onError={(e) => { e.currentTarget.style.display = 'none'; }}
                      className="w-full h-full object-cover object-top"
                    />
                  </div>
                  <div className="absolute bottom-2 left-2 px-2.5 py-0.5 rounded-full bg-black/55 border border-white/10 text-[11px] font-semibold text-white flex items-center gap-1 max-w-[85%]">
                    {st.isMicOn ? <FiMic size={11} className="text-emerald-400 shrink-0" /> : <FiMicOff size={11} className="shrink-0" />}
                    <span className="truncate">{st.name || 'Student'}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : firstStudent ? (
            <div className="w-full flex-1 min-h-0 max-w-5xl mx-auto rounded-3xl bg-[#161719] border border-white/10 flex flex-col items-center justify-center relative overflow-hidden">
              <div className="w-28 h-28 rounded-full bg-[#1A73E8] text-white font-black text-4xl flex items-center justify-center overflow-hidden border-2 border-white/20 shadow-2xl">
                <img
                  src={firstStudent.avatar?.startsWith('/assets/') ? `.${firstStudent.avatar}` : (firstStudent.avatar || './assets/avatar_boy.png')}
                  alt={firstStudent.name || 'Student'}
                  onError={(e) => { e.currentTarget.style.display = 'none'; }}
                  className="w-full h-full object-cover object-top"
                />
              </div>
              <div className="absolute bottom-3 left-3 px-3 py-1 rounded-full bg-black/65 border border-white/10 text-xs font-semibold text-white flex items-center gap-1.5">
                {firstStudent.isMicOn ? (
                  <FiMic size={13} className="text-emerald-400" />
                ) : (
                  <FiMicOff size={13} className="text-slate-300" />
                )}
                <span>{firstStudent.name}</span>
              </div>
            </div>
          ) : (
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

          {/* Movable Self-view PiP Tile */}
          {(() => {
            const showingSwappedStudent = Boolean(swapTwoStage && firstStudent && !screenFrame);
            if (swapTwoStage && !firstStudent && !screenFrame) return null;
            return (
              <div
                ref={floatingPipRef}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  beginPipDrag(e.clientX, e.clientY, true);
                }}
                style={
                  floatingPipPos
                    ? { left: `${floatingPipPos.x}px`, top: `${floatingPipPos.y}px` }
                    : { right: '20px', bottom: '12px' }
                }
                className="absolute w-24 h-32 sm:w-32 sm:h-44 rounded-2xl bg-[#3C4043] border border-white/20 shadow-2xl overflow-hidden flex flex-col items-center justify-center z-30 cursor-grab active:cursor-grabbing select-none touch-none"
                title="Drag to move • Tap to expand/swap"
              >
                {!screenFrame && (
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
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
                {showingSwappedStudent && inCallStudents.length >= 2 && (
                  <span className="absolute top-2 left-10 px-1.5 py-0.5 rounded-full bg-blue-600 text-[9px] font-bold text-white z-20 pointer-events-none">
                    +{inCallStudents.length - 1}
                  </span>
                )}
                <div className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/55 flex items-center justify-center z-10 pointer-events-none">
                  {(showingSwappedStudent ? firstStudent.isMicOn : isMicOn) ? (
                    <FiMic size={13} className="text-emerald-400" />
                  ) : (
                    <FiMicOff size={13} className="text-white" />
                  )}
                </div>
                {showingSwappedStudent ? (
                  <div className="w-14 h-14 rounded-full bg-[#1A73E8] text-white font-black text-base flex items-center justify-center shadow-md overflow-hidden border-2 border-white/20 pointer-events-none">
                    <img
                      src={firstStudent.avatar?.startsWith('/assets/') ? `.${firstStudent.avatar}` : (firstStudent.avatar || './assets/avatar_boy.png')}
                      alt={firstStudent.name}
                      onError={(e) => { e.currentTarget.style.display = 'none'; }}
                      className="w-full h-full object-cover object-top"
                    />
                  </div>
                ) : isCameraOn ? (
                  <video
                    ref={bindPipVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover object-top -scale-x-100 pointer-events-none"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-full bg-[#E91E63] text-white font-black text-base flex items-center justify-center shadow-md overflow-hidden border-2 border-white/20 pointer-events-none">
                    <img
                      src={user?.avatarUrl || './assets/trainer_avatar.jpg'}
                      alt={user?.name || 'Prof. Neha Sharma'}
                      onError={(e) => { e.currentTarget.style.display = 'none'; }}
                      className="w-full h-full object-cover object-top"
                    />
                  </div>
                )}
                <div className="absolute bottom-1.5 left-1.5 right-1.5 px-2 py-0.5 rounded-full bg-black/70 text-[10px] font-semibold text-white truncate pointer-events-none">
                  {showingSwappedStudent ? firstStudent.name : (user?.name || 'Prof. Neha Sharma')}
                </div>
              </div>
            );
          })()}
        </div>

        {showReactions && (
          <div className="mx-auto mb-2 max-w-[calc(100%-24px)] px-3 py-1.5 rounded-full bg-[#28292C] border border-white/15 flex items-center justify-center flex-wrap gap-1.5 sm:gap-2 shadow-xl z-30">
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

        {showMoreMenu && (
          <div className="mx-auto mb-2 w-[calc(100%-24px)] max-w-xs sm:w-72 rounded-2xl bg-[#28292C] border border-white/15 p-2 shadow-2xl z-30 space-y-1">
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
                <span>Discussion & Q&A</span>
              </span>
              {unreadQaCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 text-[10px]">
                  {unreadQaCount} new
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

        {/* Bottom Google Meet Dock (Responsive for 320px mobile to desktop) */}
        <div className="w-full pb-3 sm:pb-4 pt-1 flex justify-center px-2 shrink-0 z-20">
          <div className="max-w-full bg-[#202124] border border-white/10 rounded-full px-1.5 sm:px-3 py-1.5 sm:py-2 flex items-center justify-center gap-1 sm:gap-2.5 shadow-2xl">
            <button
              type="button"
              onClick={onToggleCamera}
              className={`w-10 h-10 sm:w-14 sm:h-11 shrink-0 rounded-full flex items-center justify-center transition cursor-pointer ${isCameraOn ? 'bg-[#3C4043] text-white' : 'bg-[#F2B8B5] text-[#601410]'
                }`}
              title="Camera"
            >
              {isCameraOn ? <FiVideo size={18} /> : <FiVideoOff size={18} />}
            </button>

            <button
              type="button"
              onClick={onToggleMic}
              className={`w-10 h-10 sm:w-14 sm:h-11 shrink-0 rounded-full flex items-center justify-center transition cursor-pointer ${isMicOn ? 'bg-[#3C4043] text-white' : 'bg-[#F2B8B5] text-[#601410]'
                }`}
              title="Mic"
            >
              {isMicOn ? <FiMic size={18} /> : <FiMicOff size={18} />}
            </button>

            <button
              type="button"
              onClick={() => setShowReactions((r) => !r)}
              className={`w-9 h-10 sm:w-12 sm:h-11 shrink-0 rounded-full flex items-center justify-center transition cursor-pointer ${showReactions ? 'bg-[#A8C7FA] text-[#062E6F]' : 'bg-[#3C4043] text-white'
                }`}
              title="Reactions"
            >
              <FiSmile size={18} />
            </button>

            <button
              type="button"
              onClick={onToggleScreenShare}
              className={`w-10 h-10 sm:w-14 sm:h-11 shrink-0 rounded-full flex items-center justify-center transition cursor-pointer ${isScreenSharing ? 'bg-[#A8C7FA] text-[#062E6F]' : 'bg-[#3C4043] text-white'
                }`}
              title="Present Screen"
            >
              <MdPresentToAll size={19} />
            </button>

            <button
              type="button"
              onClick={() => openPeopleDrawer('people')}
              className={`w-9 h-10 sm:w-12 sm:h-11 shrink-0 rounded-full flex items-center justify-center relative transition cursor-pointer ${raisedHandsList.length > 0 ? 'bg-[#FDD663] text-slate-950' : 'bg-[#3C4043] text-white'
                }`}
              title="Student Queries"
            >
              <FiHand size={17} />
              {raisedHandsList.length > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center">
                  {raisedHandsList.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowMoreMenu((m) => !m)}
              className={`w-9 h-10 sm:w-11 sm:h-11 shrink-0 rounded-full flex items-center justify-center relative transition cursor-pointer ${showMoreMenu ? 'bg-[#A8C7FA] text-[#062E6F]' : 'bg-[#3C4043] text-white'
                }`}
              title="More"
            >
              <FiMoreVertical size={18} />
              {unreadQaCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-400 text-slate-950 text-[9px] font-black flex items-center justify-center">
                  {unreadQaCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onEndClass}
              className="w-12 h-10 sm:w-16 sm:h-11 shrink-0 rounded-full bg-[#EA4335] hover:bg-[#D93025] text-white flex items-center justify-center shadow-lg transition cursor-pointer"
              title="End Class"
            >
              <FiPhoneOff size={18} />
            </button>
          </div>
        </div>
      </div>

      {/* Right White Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 sm:static sm:inset-auto z-40 sm:p-2 sm:pl-0 flex justify-end bg-black/50 sm:bg-transparent">
          <div className="w-full max-w-sm sm:w-[340px] h-full bg-white text-slate-900 sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden">
            <div className="px-4 py-3.5 flex items-center gap-3 border-b border-slate-100">
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="w-8 h-8 rounded-full hover:bg-slate-100 text-slate-700 flex items-center justify-center cursor-pointer"
              >
                <FiX size={18} />
              </button>
              <h3 className="text-base font-bold text-slate-900 truncate">{roomId}</h3>
            </div>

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
                    className={`flex-1 py-2.5 text-xs font-bold relative transition cursor-pointer ${active ? 'text-[#1A73E8]' : 'text-slate-500 hover:text-slate-800'
                      }`}
                  >
                    <span>{tab.label}</span>
                    {tab.id === 'people' && pendingJoinRequests.length > 0 && (
                      <span className="ml-1 px-1.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px]">
                        {pendingJoinRequests.length}
                      </span>
                    )}
                    {active && <span className="absolute bottom-0 left-4 right-4 h-0.5 bg-[#1A73E8] rounded-full" />}
                  </button>
                );
              })}
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {drawerTab === 'people' && (
                <div className="space-y-4">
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
                      onClick={handleCopyInvite}
                      className="w-9 h-9 rounded-full bg-[#F1F3F4] hover:bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <FiUserPlus size={16} />
                    </button>
                  </div>

                  {filteredPendingRequests.length > 0 && (
                    <div className="space-y-2.5">
                      <div className="text-xs font-bold text-slate-600">Waiting to join</div>
                      {filteredPendingRequests.map((req) => (
                        <div key={req.instituteId || req.studentId} className="flex items-center justify-between gap-2 py-1">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="relative shrink-0">
                              <div className="w-9 h-9 rounded-full bg-[#1A73E8] text-white font-bold text-xs flex items-center justify-center">
                                {(req.name || 'S').slice(0, 1)}
                              </div>
                              <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#1E8E3E] border-2 border-white" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 truncate">{req.name}</div>
                              <div className="text-[10px] text-slate-500 truncate">{req.instituteId || req.studentId}</div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => onRespondJoin(req, true)}
                              className="w-8 h-8 rounded-full hover:bg-blue-50 text-[#1A73E8] flex items-center justify-center cursor-pointer"
                              title="Admit"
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

                  {raisedHandsList.length > 0 && (
                    <div className="space-y-2 pt-1">
                      <div className="text-xs font-bold text-amber-700">Student Queries ({raisedHandsList.length})</div>
                      {raisedHandsList.map((rh) => (
                        <div key={rh.studentId} className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <FiHand size={14} className="text-amber-600 shrink-0" />
                            <span className="text-xs font-bold text-slate-900 truncate">{rh.name} has a query</span>
                          </div>
                          {onResolveRaisedHand && (
                            <button
                              type="button"
                              onClick={() => onResolveRaisedHand(rh)}
                              className="px-2 py-1 rounded-lg bg-white border border-amber-300 text-[10px] font-bold text-amber-800 cursor-pointer"
                            >
                              Resolve
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="space-y-2.5 pt-1">
                    <div className="text-xs font-bold text-slate-600">In call</div>
                    <div className="flex items-center justify-between gap-2 py-1">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="relative shrink-0">
                          <div className="w-9 h-9 rounded-full bg-[#E91E63] text-white font-bold text-xs flex items-center justify-center overflow-hidden">
                            <img
                              src={user?.avatarUrl || './assets/trainer_avatar.jpg'}
                              alt={user?.name || 'Prof. Neha Sharma'}
                              onError={(e) => { e.currentTarget.style.display = 'none'; }}
                              className="w-full h-full object-cover object-top"
                            />
                          </div>
                          <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#1E8E3E] border-2 border-white" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 truncate">{user?.name || 'Prof. Neha Sharma'} (You)</div>
                          <div className="text-[11px] text-slate-500">Meeting host</div>
                        </div>
                      </div>
                      {isMicOn ? <FiMic size={15} className="text-emerald-600" /> : <FiMicOff size={15} className="text-slate-400" />}
                    </div>
                  </div>
                </div>
              )}

              {drawerTab === 'qa' && (
                <div className="flex flex-col h-full space-y-3">
                  <button
                    type="button"
                    onClick={() => setDrawerTab('people')}
                    className="text-xs font-bold text-[#1A73E8] flex items-center gap-1 cursor-pointer"
                  >
                    <FiArrowLeft size={13} />
                    <span>Back to People</span>
                  </button>

                  <div className="flex-1 overflow-y-auto space-y-2 max-h-80">
                    {(chatMessages || []).map((msg) => (
                      <div
                        key={msg.id}
                        className={`p-2.5 rounded-xl text-xs ${msg.isTrainer ? 'bg-[#1A73E8] text-white ml-4' : 'bg-slate-100 text-slate-800 mr-4'
                          }`}
                      >
                        <div className="text-[10px] font-bold opacity-75 mb-0.5">{msg.sender}</div>
                        <div>{msg.text}</div>
                      </div>
                    ))}
                  </div>

                  <form onSubmit={onSendChat} className="flex items-center gap-2 pt-2 border-t border-slate-100">
                    <input
                      type="text"
                      value={newChatText}
                      onChange={(e) => setNewChatText(e.target.value)}
                      placeholder="Send message to class..."
                      className="flex-1 bg-slate-100 rounded-xl px-3 py-2 text-xs text-slate-900 outline-none"
                    />
                    <button type="submit" className="w-9 h-9 rounded-xl bg-[#1A73E8] text-white flex items-center justify-center cursor-pointer">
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
