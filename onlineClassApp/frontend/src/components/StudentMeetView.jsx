import React, { useState, useEffect, useRef } from 'react';
import {
  FiVideo,
  FiVideoOff,
  FiMic,
  FiMicOff,
  FiSmile,
  FiHand,
  FiMoreVertical,
  FiVolume2,
  FiVolumeX,
  FiMaximize2,
  FiMinimize2,
  FiMessageSquare,
  FiUsers,
  FiX,
  FiSend,
  FiMonitor,
  FiPenTool,
  FiCheck,
  MdLiveHelp,
  FiLock,
  FiPhoneOff,
} from './icons.jsx';

const QUICK_REACTIONS = ['👍', '👏', '❤️', '🎉', '💡', '🔥'];

const AVATAR_COLORS = ['#E91E63', '#F15A24', '#1A73E8', '#7C3AED', '#059669', '#D97706'];

const normalizeAvatarUrl = (url, fallback) => {
  if (!url || typeof url !== 'string') return fallback;
  if (url.startsWith('/assets/')) return `.${url}`;
  return url;
};

function AvatarCircle({ src, alt, initial, bgColor, sizeClass = 'w-12 h-12', textClass = 'text-base', ringClass = '' }) {
  const [imgFailed, setImgFailed] = useState(false);
  return (
    <div
      className={`${sizeClass} rounded-full text-white font-black ${textClass} flex items-center justify-center overflow-hidden relative shadow-md shrink-0 ${ringClass}`}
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

export default function StudentMeetView({
  user,
  roomId,
  classTitle,
  batchName,
  trainerName: propTrainerName,
  trainerAvatar: propTrainerAvatar,
  myAvatar: propMyAvatar,
  participantCount,
  participantsList,
  isMicOn,
  isCameraOn,
  isHandRaised,
  mainMode,
  setMainMode,
  screenPresenterName = '',
  sharedScreenFrame,
  remoteVideoFrame,
  remoteTrainerCameraOn,
  remoteTrainerMicOn,
  activeStudentCameras,
  pipVideoRef,
  bindPipVideoRef,
  cameraFacing,
  canvasRef,
  onRedrawHistory,
  messages,
  questionInput,
  setQuestionInput,
  onSendQuestion,
  onToggleMic,
  onToggleCamera,
  onToggleHandRaise,
  onLeave,
  mediaStatusMsg,
  setMediaStatusMsg,
  activeReactions = [],
  onSendReaction,
  incomingReplyToast,
  onDismissReplyToast,
  showGrid = false,
  whiteboardSlide = null,
}) {
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [isAudioFocus, setIsAudioFocus] = useState(false);
  const [showReactions, setShowReactions] = useState(false);
  const [floatingReaction, setFloatingReaction] = useState(null);
  const pipRefToUse = bindPipVideoRef || pipVideoRef;
  const videoMirrorClass = cameraFacing === 'user' ? '-scale-x-100' : '';
  const [showMoreSheet, setShowMoreSheet] = useState(false);
  const [activeSubSheet, setActiveSubSheet] = useState(null); // null | 'qa' | 'people'
  const [floatingPipPos, setFloatingPipPos] = useState(null);
  const [swapTwoStage, setSwapTwoStage] = useState(false);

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
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
        dragStateRef.current.moved = true;
      }
      const maxX = Math.max(8, container.clientWidth - pip.offsetWidth - 8);
      const maxY = Math.max(8, container.clientHeight - pip.offsetHeight - 8);
      setFloatingPipPos({
        x: Math.min(maxX, Math.max(8, dragStateRef.current.origX + dx)),
        y: Math.min(maxY, Math.max(8, dragStateRef.current.origY + dy)),
      });
    };

    const handleMouseMove = (e) => moveAt(e.clientX, e.clientY);
    const handleMouseUp = () => {
      if (dragStateRef.current.active) {
        if (!dragStateRef.current.moved) {
          setSwapTwoStage((s) => !s);
        }
        dragStateRef.current.active = false;
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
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
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      dragStateRef.current.moved = true;
    }
    const maxX = Math.max(8, container.clientWidth - pip.offsetWidth - 8);
    const maxY = Math.max(8, container.clientHeight - pip.offsetHeight - 8);
    setFloatingPipPos({
      x: Math.min(maxX, Math.max(8, dragStateRef.current.origX + dx)),
      y: Math.min(maxY, Math.max(8, dragStateRef.current.origY + dy)),
    });
  };

  const endPipTouch = () => {
    if (dragStateRef.current.active) {
      if (!dragStateRef.current.moved) {
        setSwapTwoStage((s) => !s);
      }
      dragStateRef.current.active = false;
    }
  };

  // Auto-sync student canvas size when whiteboard stage mounts or resizes
  useEffect(() => {
    if (mainMode !== 'whiteboard') return;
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
        if (onRedrawHistory) onRedrawHistory();
      }
    };
    syncCanvas();
    const t1 = setTimeout(syncCanvas, 60);
    const t2 = setTimeout(syncCanvas, 220);
    let observer = null;
    if (canvasRef?.current && window.ResizeObserver) {
      observer = new ResizeObserver(() => syncCanvas());
      observer.observe(canvasRef.current);
    }
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      if (observer) observer.disconnect();
    };
  }, [mainMode, isFullscreen, isAudioFocus, canvasRef, onRedrawHistory]);

  const myName = user?.name || 'Aarav Kumar';
  const myId = user?.instituteId || 'RW-STU-2026';
  const myAvatar = normalizeAvatarUrl(propMyAvatar || user?.avatarUrl || user?.avatar, './assets/avatar_boy.png');

  const trainerParticipant = (participantsList || []).find((p) => p.role === 'trainer');
  const trainerName = trainerParticipant?.name || propTrainerName || 'Prof. Neha Sharma';
  const trainerAvatar = normalizeAvatarUrl(
    trainerParticipant?.avatar || propTrainerAvatar,
    './assets/trainer_avatar.jpg'
  );
  const trainerInitial = trainerName.replace(/^Prof\.\s*/i, '').slice(0, 1).toUpperCase() || 'N';

  const enrolledClassmates = (participantsList || []).filter(
    (p) => p.role !== 'trainer' && p.online !== false && p.instituteId !== myId && p.name !== myName
  );
  const extraActiveStudents = (activeStudentCameras || []).filter(
    (c) =>
      c.id !== myId &&
      !enrolledClassmates.some((p) => p.instituteId === c.id || p.name === c.name)
  );
  const allClassmates = [...enrolledClassmates, ...extraActiveStudents];
  const tileClassmates = allClassmates.slice(0, 1);
  const extraCount = Math.max(0, allClassmates.length - 1);
  const badgeOthers = allClassmates.length;

  const isPresentingStage = Boolean(sharedScreenFrame) || mainMode === 'screen' || mainMode === 'whiteboard';

  // Grid tiles when not presenting
  const gridParticipants = [
    {
      id: 'trainer-host',
      name: trainerName,
      initial: trainerInitial,
      color: '#E91E63',
      avatar: trainerAvatar,
      isMic: remoteTrainerMicOn,
      isTrainer: true,
      frame: remoteTrainerCameraOn ? remoteVideoFrame : null,
    },
    {
      id: myId,
      name: 'You',
      initial: myName.slice(0, 1).toUpperCase(),
      color: '#1A73E8',
      avatar: myAvatar,
      isMic: isMicOn,
      isSelf: true,
    },
    ...allClassmates.map((st, idx) => {
      const cam = (activeStudentCameras || []).find(
        (c) => c.id === (st.instituteId || st.id) || c.name === st.name
      );
      return {
        id: st.instituteId || st.id || `stu-${idx}`,
        name: st.name?.split(' ')[0] || 'Student',
        initial: (st.name || 'S').slice(0, 1).toUpperCase(),
        color: AVATAR_COLORS[(idx + 1) % AVATAR_COLORS.length],
        avatar: normalizeAvatarUrl(st.avatar, './assets/avatar_boy.png'),
        isMic: typeof st.isMicOn === 'boolean' ? st.isMicOn : Boolean(cam?.isMicOn),
        frame: cam?.frame || null,
      };
    }),
  ];

  return (
    <div
      className="flex-1 flex flex-col justify-between h-full bg-[#1A1514] text-white overflow-hidden select-none relative"
      style={{ fontFamily: "'Poppins', 'Plus Jakarta Sans', sans-serif" }}
    >
      {/* 2.8s Floating Trainer Reply Alert Banner (Hides automatically, stays in Ask Trainer chat) */}
      {incomingReplyToast && activeSubSheet !== 'qa' && (
        <div
          onClick={() => {
            setActiveSubSheet('qa');
            if (onDismissReplyToast) onDismissReplyToast();
          }}
          className="fixed top-3 left-1/2 -translate-x-1/2 z-[70] w-[calc(100%-24px)] max-w-md bg-[#282423]/95 backdrop-blur-md text-white rounded-2xl px-3.5 py-2.5 shadow-2xl border border-[#A8C7FA]/45 flex items-center gap-3 cursor-pointer"
        >
          <AvatarCircle
            src={trainerAvatar}
            alt={trainerName}
            initial={trainerInitial}
            bgColor="#E91E63"
            sizeClass="w-9 h-9"
            textClass="text-sm"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold text-[#A8C7FA] truncate">
                {incomingReplyToast.sender || trainerName}
              </span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#A8C7FA]/15 text-[#A8C7FA] shrink-0">
                Reply
              </span>
            </div>
            <p className="text-xs text-slate-100 truncate mt-0.5">{incomingReplyToast.text}</p>
          </div>
          <span className="text-[11px] font-bold text-amber-300 shrink-0">View</span>
        </div>
      )}
      {/* TOP BAR (Exact Student Ref Images 1-4!) */}
      {!isFullscreen && (
        <div className="px-3.5 pt-3 pb-2 flex items-center justify-between gap-2 shrink-0 z-20">
          {/* Left: Overlapping Avatars + Professor Name +N Pill */}
          <button
            type="button"
            onClick={() => setActiveSubSheet('people')}
            className="px-3 py-1.5 rounded-full bg-[#282423] border border-white/10 flex items-center gap-2.5 cursor-pointer hover:bg-[#332D2C] transition max-w-[70%]"
          >
            <div className="flex -space-x-2 shrink-0">
              <AvatarCircle
                src={trainerAvatar}
                alt={trainerName}
                initial={trainerInitial}
                bgColor="#E91E63"
                sizeClass="w-6 h-6"
                textClass="text-[10px]"
                ringClass="ring-2 ring-[#282423]"
              />
              <AvatarCircle
                src={myAvatar}
                alt={myName}
                initial={myName.slice(0, 1)}
                bgColor="#1A73E8"
                sizeClass="w-6 h-6"
                textClass="text-[10px]"
                ringClass="ring-2 ring-[#282423]"
              />
              {allClassmates.length > 0 && (
                <span className="w-6 h-6 rounded-full bg-[#7C3AED] text-white text-[10px] font-black flex items-center justify-center ring-2 ring-[#282423]">
                  {(allClassmates[0].name || 'S').slice(0, 1).toUpperCase()}
                </span>
              )}
            </div>
            <span className="text-xs font-bold text-slate-100 truncate">
              {badgeOthers > 0 ? `${trainerName} +${badgeOthers}` : trainerName}
            </span>
          </button>

          {/* Right: Ask Trainer Q&A + Speaker Toggle + Live Status */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveSubSheet('qa')}
              className="w-10 h-10 rounded-full bg-[#282423] hover:bg-[#332D2C] text-white flex items-center justify-center relative cursor-pointer"
              title="Ask Trainer (Private Q&A)"
            >
              <MdLiveHelp size={18} className="text-[#A8C7FA]" />
              <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-amber-400" />
            </button>

            <button
              type="button"
              onClick={() => setSpeakerMuted((s) => !s)}
              className={`w-10 h-10 rounded-full flex items-center justify-center cursor-pointer transition ${
                speakerMuted ? 'bg-[#F2B8B5] text-[#601410]' : 'bg-[#282423] hover:bg-[#332D2C] text-white'
              }`}
              title={speakerMuted ? 'Unmute Speaker' : 'Speaker On'}
            >
              {speakerMuted ? <FiVolumeX size={17} /> : <FiVolume2 size={17} />}
            </button>
          </div>
        </div>
      )}

      {/* MEDIA / QUERY TOAST */}
      {(mediaStatusMsg || isHandRaised) && !isFullscreen && (
        <div className="mx-auto mb-1 px-3.5 py-1.5 rounded-full bg-[#282423] border border-amber-400/40 text-xs font-semibold text-amber-200 flex items-center gap-2 z-20">
          {isHandRaised ? (
            <>
              <FiHand size={13} className="text-amber-400" />
              <span>Query sent to Trainer</span>
            </>
          ) : (
            <>
              <FiCheck size={13} className="text-emerald-400" />
              <span>{mediaStatusMsg}</span>
              <button
                type="button"
                onClick={() => setMediaStatusMsg('')}
                className="text-slate-400 hover:text-white ml-1"
              >
                <FiX size={12} />
              </button>
            </>
          )}
        </div>
      )}

      {/* MAIN CONTENT STAGE */}
      <div className={`flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden relative ${isFullscreen ? 'p-0' : 'px-3 pb-2'}`}>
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

        {isAudioFocus ? (
          /* Audio Focus ("On the go") Clean Minimal View */
          <div className="flex-1 rounded-3xl bg-[#25201F] border border-white/10 flex flex-col items-center justify-center p-6 text-center space-y-4">
            <AvatarCircle
              src={trainerAvatar}
              alt={trainerName}
              initial={trainerInitial}
              bgColor="#E91E63"
              sizeClass="w-20 h-20"
              textClass="text-2xl"
              ringClass="shadow-xl"
            />
            <div>
              <div className="text-sm font-black text-white">{trainerName}</div>
              <div className="text-xs text-slate-400 mt-1">{classTitle || 'Live Class Active'} • Audio Focus</div>
            </div>
            <button
              type="button"
              onClick={() => setIsAudioFocus(false)}
              className="px-4 py-2 rounded-full bg-[#A8C7FA] text-[#062E6F] text-xs font-bold cursor-pointer"
            >
              Return to Video & Screen View
            </button>
          </div>
        ) : isPresentingStage ? (
          /* PRESENTATION VIEW (Exact Student Ref Images 1 & 4!) */
          <>
            {/* Top 62%: Live Screen Share OR Synced Whiteboard Stage */}
            <div className={`flex-1 min-h-0 rounded-2xl bg-black border relative overflow-hidden flex items-center justify-center ${isPinned ? 'border-[#A8C7FA]' : 'border-rose-900/40'}`}>
              {/* Pin button top-right */}
              <button
                type="button"
                onClick={() => setIsPinned((p) => !p)}
                className={`absolute top-2.5 right-2.5 z-20 w-9 h-9 rounded-full flex items-center justify-center shadow-md cursor-pointer transition ${
                  isPinned ? 'bg-[#A8C7FA] text-[#062E6F]' : 'bg-white/95 text-slate-900'
                }`}
                title="Pin Presentation"
              >
                <FiLock size={15} />
              </button>

              {mainMode !== 'whiteboard' && (mainMode === 'screen' || Boolean(sharedScreenFrame)) ? (
                sharedScreenFrame ? (
                  <img
                    src={sharedScreenFrame}
                    alt={`${screenPresenterName || trainerName} Presenting`}
                    className="w-full h-full object-contain pointer-events-none select-none"
                  />
                ) : (
                  <div className="text-center space-y-2 p-6 text-slate-400">
                    <FiMonitor size={36} className="mx-auto text-slate-500" />
                    <div className="text-xs font-bold text-slate-200">
                      Waiting for {trainerName} to share screen...
                    </div>
                  </div>
                )
              ) : (
                <div className="w-full h-full bg-white relative overflow-hidden">
                  {whiteboardSlide?.image ? (
                    <img
                      src={whiteboardSlide.image}
                      alt={whiteboardSlide.title || 'Slide'}
                      className="absolute inset-0 w-full h-full object-contain pointer-events-none select-none"
                    />
                  ) : (
                    <div
                      className="absolute inset-0 w-full h-full pointer-events-none"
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
                    className="absolute inset-0 w-full h-full pointer-events-none z-10"
                  />
                </div>
              )}

              {/* Bottom-left Presenter Pill (Exact Ref Images 1 & 4!) */}
              <div className="absolute bottom-2.5 left-2.5 z-20 px-3 py-1.5 rounded-full bg-black/75 backdrop-blur-md text-white text-xs font-semibold flex items-center gap-2 border border-white/10">
                <span className="w-4 h-4 rounded-full bg-[#F2B8B5] text-[#601410] flex items-center justify-center">
                  {remoteTrainerMicOn ? <FiMic size={10} /> : <FiMicOff size={10} />}
                </span>
                <span>{screenPresenterName || trainerName} is presenting</span>
              </div>

              {/* Bottom-right Fullscreen Toggle */}
              <button
                type="button"
                onClick={() => setIsFullscreen((f) => !f)}
                className="absolute bottom-2.5 right-2.5 z-20 w-9 h-9 rounded-full bg-black/75 border border-white/15 text-white flex items-center justify-center cursor-pointer hover:bg-black"
                title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
              >
                {isFullscreen ? <FiMinimize2 size={15} /> : <FiMaximize2 size={15} />}
              </button>
            </div>

            {/* Bottom Strip: Trainer + You (+ Real Classmates only if joined) */}
            {!isFullscreen && (
              <div className={`h-32 sm:h-36 grid ${tileClassmates.length > 0 ? 'grid-cols-3' : 'grid-cols-2'} gap-2 shrink-0`}>
                {/* Tile 1: Trainer (Always visible even during Whiteboard / Screen Share!) */}
                <div className="rounded-2xl bg-[#2A2322] border border-white/5 relative overflow-hidden flex items-center justify-center">
                  {remoteTrainerCameraOn && remoteVideoFrame ? (
                    <img
                      src={remoteVideoFrame}
                      alt={trainerName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <AvatarCircle
                      src={trainerAvatar}
                      alt={trainerName}
                      initial={trainerInitial}
                      bgColor="#E91E63"
                      sizeClass="w-12 h-12"
                      textClass="text-base"
                    />
                  )}
                  <div className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-full bg-black/65 text-[10px] font-semibold text-white flex items-center gap-1 max-w-[90%] truncate">
                    {remoteTrainerMicOn ? <FiMic size={10} className="text-emerald-400 shrink-0" /> : <FiMicOff size={10} className="shrink-0" />}
                    <span className="truncate">{trainerName}</span>
                  </div>
                </div>

                {/* Tile 2: You */}
                <div className="rounded-2xl bg-[#2A2322] border border-white/5 relative overflow-hidden flex items-center justify-center">
                  {isCameraOn ? (
                    <video
                      ref={pipRefToUse}
                      autoPlay
                      playsInline
                      muted
                      className={`w-full h-full object-cover object-top ${videoMirrorClass}`}
                    />
                  ) : (
                    <AvatarCircle
                      src={myAvatar}
                      alt={myName}
                      initial={myName.slice(0, 1).toUpperCase()}
                      bgColor="#1A73E8"
                      sizeClass="w-12 h-12"
                      textClass="text-base"
                    />
                  )}
                  <div className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-full bg-black/65 text-[10px] font-semibold text-white flex items-center gap-1">
                    {isMicOn ? <FiMic size={10} className="text-emerald-400" /> : <FiMicOff size={10} />}
                    <span>You</span>
                  </div>
                </div>

                {/* Tile 3: Real Classmates (only shown when other real students have joined) */}
                {tileClassmates.length > 0 && (() => {
                  const st = tileClassmates[0];
                  const displayName = st.name?.split(' ')[0] || 'Student';
                  const initial = displayName.slice(0, 1).toUpperCase();
                  return (
                    <div
                      onClick={() => setActiveSubSheet('people')}
                      className="rounded-2xl bg-[#2A2322] border border-white/5 relative overflow-hidden flex items-center justify-center cursor-pointer"
                    >
                      {extraCount > 0 && (
                        <span className="absolute top-1.5 right-1.5 px-2 py-0.5 rounded-full bg-black/70 text-[10px] font-bold text-slate-200 z-10">
                          {extraCount} others
                        </span>
                      )}
                      {st?.frame ? (
                        <img src={st.frame} alt={displayName} className="w-full h-full object-cover" />
                      ) : (
                        <AvatarCircle
                          src={st?.avatar ? normalizeAvatarUrl(st.avatar, './assets/avatar_boy.png') : './assets/avatar_boy.png'}
                          alt={displayName}
                          initial={initial}
                          bgColor="#7C3AED"
                          sizeClass="w-12 h-12"
                          textClass="text-base"
                        />
                      )}
                      <div className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-full bg-black/65 text-[10px] font-semibold text-white flex items-center gap-1 max-w-[90%] truncate">
                        {st?.isMicOn ? <FiMic size={10} className="text-emerald-400 shrink-0" /> : <FiMicOff size={10} className="shrink-0" />}
                        <span className="truncate">{displayName}</span>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}
          </>
        ) : gridParticipants.length <= 2 ? (
          /* 1-ON-1 VIEW (2 PARTICIPANTS): Trainer Full Screen + Movable Student Floating Card */
          (() => {
            const trainerTile = gridParticipants[0];
            const studentTile = gridParticipants[1] || gridParticipants[0];
            const mainTile = swapTwoStage ? studentTile : trainerTile;
            const floatingTile = swapTwoStage ? trainerTile : studentTile;
            return (
              <div
                ref={stageContainerRef}
                className="flex-1 min-h-0 rounded-3xl bg-[#2A2322] border border-white/10 relative overflow-hidden flex items-center justify-center"
              >
                {mainTile.frame ? (
                  <img src={mainTile.frame} alt={mainTile.name} className="w-full h-full object-contain bg-[#161719]" />
                ) : mainTile.isSelf && isCameraOn ? (
                  <video ref={pipRefToUse} autoPlay playsInline muted className={`w-full h-full object-contain bg-[#161719] ${videoMirrorClass}`} />
                ) : (
                  <AvatarCircle
                    src={mainTile.avatar}
                    alt={mainTile.name}
                    initial={mainTile.initial}
                    bgColor={mainTile.color}
                    sizeClass="w-28 h-28 sm:w-32 sm:h-32"
                    textClass="text-4xl"
                    ringClass="shadow-2xl border-2 border-white/20"
                  />
                )}

                <div className="absolute bottom-3 left-3 px-3 py-1 rounded-full bg-black/65 text-xs font-semibold text-white flex items-center gap-1.5 border border-white/10">
                  {mainTile.isMic ? <FiMic size={12} className="text-emerald-400" /> : <FiMicOff size={12} />}
                  <span>{mainTile.name}</span>
                </div>

                {/* Movable / Draggable Floating Card (Trainer by default) */}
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
                      : { right: '12px', bottom: '12px' }
                  }
                  className="absolute w-28 sm:w-36 h-36 sm:h-44 rounded-2xl bg-[#3C3533] border border-white/20 shadow-2xl overflow-hidden flex items-center justify-center z-30 touch-none cursor-grab active:cursor-grabbing select-none"
                  title="Drag to move • Tap to swap"
                >
                  <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/60 flex items-center justify-center z-10">
                    {floatingTile.isMic ? <FiMic size={11} className="text-emerald-400" /> : <FiMicOff size={11} className="text-white" />}
                  </div>
                  {floatingTile.frame ? (
                    <img src={floatingTile.frame} alt={floatingTile.name} className="w-full h-full object-cover object-top pointer-events-none" />
                  ) : floatingTile.isSelf && isCameraOn ? (
                    <video ref={pipRefToUse} autoPlay playsInline muted className={`w-full h-full object-cover object-top pointer-events-none ${videoMirrorClass}`} />
                  ) : (
                    <AvatarCircle
                      src={floatingTile.avatar}
                      alt={floatingTile.name}
                      initial={floatingTile.initial}
                      bgColor={floatingTile.color}
                      sizeClass="w-14 h-14"
                      textClass="text-lg"
                      ringClass="border-2 border-white/20"
                    />
                  )}
                  <div className="absolute bottom-1.5 left-1.5 right-1.5 px-2 py-0.5 rounded-full bg-black/70 text-[10px] font-semibold text-white flex items-center gap-1 truncate pointer-events-none">
                    <span className="truncate">{floatingTile.name}</span>
                  </div>
                </div>
              </div>
            );
          })()
        ) : (
          /* COMPACT GRID VIEW FOR 3+ PARTICIPANTS (Matches Reference Tile Size!) */
          <div className="flex-1 min-h-0 overflow-y-auto content-start grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 max-w-4xl w-full mx-auto">
            {gridParticipants.map((tile, idx) => (
              <div
                key={tile.id}
                className="rounded-2xl bg-[#2A2322] border border-white/5 h-40 sm:h-44 relative overflow-hidden flex items-center justify-center"
              >
                {idx === gridParticipants.length - 1 && participantCount > gridParticipants.length && (
                  <button
                    type="button"
                    onClick={() => setActiveSubSheet('people')}
                    className="absolute top-2 right-2 px-2.5 py-0.5 rounded-full bg-black/70 text-[10px] font-bold text-white z-10 cursor-pointer"
                  >
                    {participantCount - gridParticipants.length} others
                  </button>
                )}
                {tile.frame ? (
                  <img src={tile.frame} alt={tile.name} className="w-full h-full object-cover object-top" />
                ) : tile.isSelf && isCameraOn ? (
                  <video ref={pipRefToUse} autoPlay playsInline muted className={`w-full h-full object-cover object-top ${videoMirrorClass}`} />
                ) : (
                  <AvatarCircle
                    src={tile.avatar}
                    alt={tile.name}
                    initial={tile.initial}
                    bgColor={tile.color}
                    sizeClass="w-16 h-16"
                    textClass="text-2xl"
                    ringClass="shadow-lg"
                  />
                )}
                <div className="absolute bottom-2 left-2 px-2.5 py-0.5 rounded-full bg-black/55 border border-white/10 text-[11px] font-semibold text-white flex items-center gap-1 max-w-[85%]">
                  {tile.isMic ? <FiMic size={11} className="text-emerald-400 shrink-0" /> : <FiMicOff size={11} className="shrink-0" />}
                  <span className="truncate">{tile.name}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* REACTIONS POPUP */}
      {showReactions && (
        <div className="mx-auto mb-2 px-3 py-1.5 rounded-full bg-[#282423] border border-white/15 flex items-center gap-2 shadow-xl z-30">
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

      {/* BOTTOM FLOATING GOOGLE MEET DOCK */}
      {!isFullscreen && (
        <div className="pb-4 pt-1 px-2.5 flex justify-center shrink-0 z-20">
          <div className="w-full max-w-md bg-[#25201F] border border-white/10 rounded-full px-2.5 py-2 flex items-center justify-between gap-1.5 shadow-2xl">
            {/* 1. Camera */}
            <button
              type="button"
              onClick={onToggleCamera}
              className={`w-12 h-11 rounded-full flex items-center justify-center transition cursor-pointer ${
                isCameraOn
                  ? 'bg-[#3C3533] text-white'
                  : 'bg-[#4B3534] text-[#F2B8B5]'
              }`}
              title={isCameraOn ? 'Turn Camera Off' : 'Turn Camera On'}
            >
              {isCameraOn ? <FiVideo size={18} /> : <FiVideoOff size={18} />}
            </button>

            {/* 2. Mic */}
            <button
              type="button"
              onClick={onToggleMic}
              className={`w-12 h-11 rounded-full flex items-center justify-center transition cursor-pointer ${
                isMicOn
                  ? 'bg-[#3C3533] text-white'
                  : 'bg-[#F2B8B5] text-[#601410]'
              }`}
              title={isMicOn ? 'Mute Mic' : 'Unmute Mic'}
            >
              {isMicOn ? <FiMic size={18} /> : <FiMicOff size={18} />}
            </button>

            {/* 3. Reactions */}
            <button
              type="button"
              onClick={() => setShowReactions((r) => !r)}
              className={`w-11 h-11 rounded-full flex items-center justify-center transition cursor-pointer ${
                showReactions ? 'bg-[#A8C7FA] text-[#062E6F]' : 'bg-[#332D2C] text-white'
              }`}
              title="Reactions"
            >
              <FiSmile size={18} />
            </button>

            {/* 4. Raise Hand = Query to Trainer */}
            <button
              type="button"
              onClick={onToggleHandRaise}
              className={`w-11 h-11 rounded-full flex items-center justify-center transition cursor-pointer ${
                isHandRaised
                  ? 'bg-[#FDD663] text-slate-950 ring-2 ring-amber-300/40'
                  : 'bg-[#332D2C] text-white'
              }`}
              title="Raise Hand (Query for Trainer)"
            >
              <FiHand size={18} />
            </button>

            {/* 5. More Sheet (3 dots) */}
            <button
              type="button"
              onClick={() => setShowMoreSheet(true)}
              className="w-11 h-11 rounded-full bg-[#332D2C] hover:bg-[#443C3B] text-white flex items-center justify-center transition cursor-pointer"
              title="More Options"
            >
              <FiMoreVertical size={18} />
            </button>

            {/* 6. Leave Class Red Hangup Pill (Ref Image) */}
            <button
              type="button"
              onClick={() => {
                if (onLeave && window.confirm('Leave this live class?')) {
                  onLeave();
                }
              }}
              className="min-w-[56px] px-4 h-11 rounded-full bg-[#EA4335] hover:bg-[#D93025] text-white flex items-center justify-center shadow-lg transition cursor-pointer"
              title="Leave Class"
            >
              <FiPhoneOff size={18} />
            </button>
          </div>
        </div>
      )}

      {/* MORE BOTTOM SHEET (Exact Student Ref Images 3 & 5!) */}
      {showMoreSheet && (
        <div
          onClick={() => setShowMoreSheet(false)}
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs flex items-end justify-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#25201F] border-t border-white/10 rounded-t-3xl p-4 pb-6 space-y-3 shadow-2xl"
          >
            <div className="w-9 h-1 rounded-full bg-white/30 mx-auto mb-1" />

            {/* Row 1: 2 Large Rounded Action Tiles (Hand Raise + Fullscreen) */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onToggleHandRaise();
                  setShowMoreSheet(false);
                }}
                className={`h-16 rounded-full flex items-center justify-center gap-2 font-bold text-xs cursor-pointer transition ${
                  isHandRaised ? 'bg-[#FDD663] text-slate-950' : 'bg-[#352E2C] text-white hover:bg-[#423A38]'
                }`}
              >
                <FiHand size={20} />
                <span>{isHandRaised ? 'Query Active' : 'Raise Hand'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsFullscreen((f) => !f);
                  setShowMoreSheet(false);
                }}
                className="h-16 rounded-full bg-[#352E2C] hover:bg-[#423A38] text-white flex items-center justify-center gap-2 font-bold text-xs cursor-pointer"
              >
                <FiMaximize2 size={18} />
                <span>Fullscreen</span>
              </button>
            </div>

            {/* Row 2: Chat & Ask Trainer */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setShowMoreSheet(false);
                  setActiveSubSheet('qa');
                }}
                className="h-14 rounded-2xl bg-[#352E2C] hover:bg-[#423A38] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <FiMessageSquare size={16} />
                <span>Chat</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowMoreSheet(false);
                  setActiveSubSheet('qa');
                }}
                className="h-14 rounded-2xl bg-[#352E2C] hover:bg-[#423A38] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <MdLiveHelp size={17} className="text-[#A8C7FA]" />
                <span>Ask Trainer</span>
              </button>
            </div>

            {/* Row 3: Speaker & Classmates */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setSpeakerMuted((s) => !s)}
                className={`h-14 rounded-2xl flex items-center justify-center gap-2 text-xs font-bold cursor-pointer ${
                  speakerMuted ? 'bg-[#352E2C] text-white' : 'bg-[#F2B8B5] text-[#601410]'
                }`}
              >
                {speakerMuted ? <FiVolumeX size={17} /> : <FiVolume2 size={17} />}
                <span>Speaker</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowMoreSheet(false);
                  setActiveSubSheet('people');
                }}
                className="h-14 rounded-2xl bg-[#352E2C] hover:bg-[#423A38] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <FiUsers size={16} />
                <span>Classmates ({participantCount})</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SUB-SHEETS: ASK TRAINER PRIVATE Q&A OR CLASSMATES LIST */}
      {activeSubSheet && (
        <div
          onClick={() => setActiveSubSheet(null)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white text-slate-900 rounded-t-3xl sm:rounded-3xl max-h-[82vh] flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black text-slate-900">
                  {activeSubSheet === 'qa' ? 'Ask Trainer (Private Q&A)' : `In Class (${participantCount})`}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {activeSubSheet === 'qa'
                    ? `Private conversation with ${trainerName}`
                    : batchName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveSubSheet(null)}
                className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center cursor-pointer"
              >
                <FiX size={16} />
              </button>
            </div>

            {activeSubSheet === 'qa' ? (
              <>
                <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-slate-50">
                  {(messages || []).map((msg) => (
                    <div
                      key={msg.id}
                      className={`p-3 rounded-2xl text-xs max-w-[85%] ${
                        msg.fromRole === 'student'
                          ? 'ml-auto bg-[#1A73E8] text-white'
                          : 'bg-white border border-slate-200 text-slate-800'
                      }`}
                    >
                      <div className="text-[10px] font-bold opacity-75 mb-0.5">{msg.sender}</div>
                      <div>{msg.text}</div>
                    </div>
                  ))}
                </div>
                <form onSubmit={onSendQuestion} className="p-3 border-t border-slate-100 flex items-center gap-2 bg-white">
                  <input
                    type="text"
                    value={questionInput}
                    onChange={(e) => setQuestionInput(e.target.value)}
                    placeholder="Ask your question to Trainer..."
                    className="flex-1 bg-slate-100 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 outline-none"
                  />
                  <button
                    type="submit"
                    className="w-10 h-10 rounded-xl bg-[#1A73E8] text-white flex items-center justify-center cursor-pointer"
                  >
                    <FiSend size={15} />
                  </button>
                </form>
              </>
            ) : (
              <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-100 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <AvatarCircle
                      src={trainerAvatar}
                      alt={trainerName}
                      initial={trainerInitial}
                      bgColor="#E91E63"
                      sizeClass="w-9 h-9"
                      textClass="text-xs"
                    />
                    <div>
                      <div className="text-xs font-black text-slate-900">{trainerName}</div>
                      <div className="text-[10px] text-rose-700 font-semibold">Trainer • Host</div>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                    Live
                  </span>
                </div>

                {(participantsList || []).filter((p) => p.role !== 'trainer' && p.online !== false).map((st, idx) => (
                  <div
                    key={st.instituteId || idx}
                    className="p-2.5 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-between"
                  >
                    <div className="flex items-center gap-2.5">
                      <AvatarCircle
                        src={normalizeAvatarUrl(
                          st.instituteId === myId ? myAvatar : st.avatar,
                          './assets/avatar_boy.png'
                        )}
                        alt={st.name || 'Student'}
                        initial={(st.name || 'S').slice(0, 1).toUpperCase()}
                        bgColor="#1A73E8"
                        sizeClass="w-8 h-8"
                        textClass="text-xs"
                      />
                      <div>
                        <div className="text-xs font-bold text-slate-900">{st.name}</div>
                        <div className="text-[10px] text-slate-500">{st.instituteId}</div>
                      </div>
                    </div>
                    <FiMicOff size={14} className="text-slate-400" />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
