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
  MdLiveHelp,
  FiLock,
  FiPhoneOff,
} from './icons.jsx';

const QUICK_REACTIONS = ['👍', '👏', '❤️', '🎉', '💡', '🔥'];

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
  participantsCount,
  participantsList,
  trainerName: propTrainerName,
  trainerAvatar: propTrainerAvatar,
  isMicOn,
  isCameraOn,
  bindPipVideoRef,
  isHandRaised,
  viewMode,
  setViewMode,
  screenFrame,
  remoteVideoFrame,
  remoteTrainerCameraOn,
  remoteTrainerMicOn,
  canvasRef,
  chatMessages,
  newChatText,
  setNewChatText,
  onSendChat,
  onToggleMic,
  onToggleCamera,
  onToggleHandRaise,
  onLeave,
  activeReactions = [],
  onSendReaction,
  incomingReplyToast,
  onDismissReplyToast,
}) {
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [isAudioFocus, setIsAudioFocus] = useState(false);
  const [showReactions, setShowReactions] = useState(false);
  const [floatingReaction, setFloatingReaction] = useState(null);
  const [showMoreSheet, setShowMoreSheet] = useState(false);
  const [activeSubSheet, setActiveSubSheet] = useState(null); // null | 'qa' | 'people'
  const [floatingPipPos, setFloatingPipPos] = useState(null);
  const [swapTwoStage, setSwapTwoStage] = useState(false);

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

  const myName = user?.name || 'Aarav Kumar';
  const myId = user?.instituteId || 'RW-STU-2026';
  let savedStudentAv = user?.avatarUrl || user?.avatar;
  if (!savedStudentAv) {
    try {
      savedStudentAv = localStorage.getItem(`rizeworld_student_avatar_${myId}`);
    } catch {}
  }
  const myAvatar = normalizeAvatarUrl(savedStudentAv, './assets/avatar_boy.png');
  const trainerParticipant = (participantsList || []).find((p) => p.role === 'trainer');
  const trainerName = trainerParticipant?.name || propTrainerName || 'Prof. Neha Sharma';
  const trainerAvatar = normalizeAvatarUrl(
    trainerParticipant?.avatar || propTrainerAvatar,
    './assets/trainer_avatar.jpg'
  );
  const trainerInitial = trainerName.replace(/^Prof\.\s*/i, '').slice(0, 1).toUpperCase() || 'N';
  const enrolledClassmates = (participantsList || []).filter(
    (p) => p.role !== 'trainer' && p.instituteId !== myId && p.name !== myName
  );
  const badgeOthers = Math.max(1, (participantsCount || 14) - 1);
  const isPresentingStage = (viewMode === 'screen' && Boolean(screenFrame)) || viewMode === 'whiteboard';

  const gridParticipants = [
    {
      id: 'host',
      name: trainerName,
      initial: trainerInitial,
      color: '#E91E63',
      avatar: trainerAvatar,
      frame: remoteTrainerCameraOn ? remoteVideoFrame : null,
      isMic: remoteTrainerMicOn,
      isTrainer: true,
    },
    { id: 'you', name: 'You', initial: myName.slice(0, 1).toUpperCase(), color: '#1A73E8', avatar: myAvatar, isMic: isMicOn, isSelf: true },
    ...enrolledClassmates.map((st, idx) => ({
      id: st.instituteId || `stu-${idx}`,
      name: st.name?.split(' ')[0] || 'Student',
      initial: (st.name || 'S').slice(0, 1).toUpperCase(),
      color: ['#7C3AED', '#EA580C', '#059669', '#D97706'][idx % 4],
      avatar: normalizeAvatarUrl(st.avatar, './assets/avatar_boy.png'),
      isMic: false,
    })),
  ];

  return (
    <div className="h-screen max-h-screen w-full flex flex-col justify-between bg-[#1A1514] text-white overflow-hidden select-none relative">
      {/* Top Bar */}
      {!isFullscreen && (
        <div className="px-3 sm:px-4 pt-3 pb-2 flex items-center justify-between gap-2 shrink-0 z-20">
          <button
            type="button"
            onClick={() => setActiveSubSheet('people')}
            className="px-2.5 sm:px-3 py-1.5 rounded-full bg-[#282423] border border-white/10 flex items-center gap-2 sm:gap-2.5 cursor-pointer hover:bg-[#332D2C] transition max-w-[65%] sm:max-w-[70%] min-w-0"
          >
            <div className="flex -space-x-2 shrink-0">
              <AvatarCircle src={trainerAvatar} alt={trainerName} initial={trainerInitial} bgColor="#E91E63" sizeClass="w-6 h-6" textClass="text-[10px]" ringClass="ring-2 ring-[#282423]" />
              <AvatarCircle src={myAvatar} alt={myName} initial={myName.slice(0, 1)} bgColor="#1A73E8" sizeClass="w-6 h-6" textClass="text-[10px]" ringClass="ring-2 ring-[#282423]" />
              <span className="w-6 h-6 rounded-full bg-[#7C3AED] text-white text-[10px] font-black flex items-center justify-center ring-2 ring-[#282423]">
                K
              </span>
            </div>
            <span className="text-xs font-bold text-slate-100 truncate">{trainerName} +{badgeOthers}</span>
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveSubSheet('qa')}
              className="w-10 h-10 rounded-full bg-[#282423] hover:bg-[#332D2C] text-white flex items-center justify-center relative cursor-pointer"
              title="Ask Trainer"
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
            >
              {speakerMuted ? <FiVolumeX size={17} /> : <FiVolume2 size={17} />}
            </button>
          </div>
        </div>
      )}

      {isHandRaised && !isFullscreen && (
        <div className="mx-auto mb-1 px-3.5 py-1.5 rounded-full bg-[#282423] border border-amber-400/40 text-xs font-semibold text-amber-200 flex items-center gap-2 z-20">
          <FiHand size={13} className="text-amber-400" />
          <span>Query sent to Trainer</span>
        </div>
      )}

      {/* Main Content Stage */}
      <div
        ref={stageContainerRef}
        className={`flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden relative ${isFullscreen ? 'p-0' : 'px-3 sm:px-4 pb-2'}`}
      >
        {incomingReplyToast && activeSubSheet !== 'qa' && (
          <div
            onClick={() => {
              setActiveSubSheet('qa');
              if (onDismissReplyToast) onDismissReplyToast();
            }}
            className="fixed top-4 left-1/2 -translate-x-1/2 z-[70] w-[calc(100%-24px)] max-w-md bg-[#282423]/95 backdrop-blur-md text-white rounded-2xl px-4 py-3 shadow-2xl border border-[#A8C7FA]/45 flex items-center gap-3 cursor-pointer"
          >
            <AvatarCircle src={trainerAvatar} alt={trainerName} initial={trainerInitial} bgColor="#E91E63" sizeClass="w-9 h-9" textClass="text-sm" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <span className="text-xs font-extrabold text-[#A8C7FA] truncate">{incomingReplyToast.sender || trainerName}</span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#A8C7FA]/15 text-[#A8C7FA] shrink-0">
                  Reply
                </span>
              </div>
              <p className="text-xs text-slate-100 truncate mt-0.5">{incomingReplyToast.text}</p>
            </div>
            <span className="text-[11px] font-bold text-amber-300 shrink-0">View</span>
          </div>
        )}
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
          <div className="flex-1 rounded-3xl bg-[#25201F] border border-white/10 flex flex-col items-center justify-center p-6 text-center space-y-4">
            <AvatarCircle src={trainerAvatar} alt={trainerName} initial={trainerInitial} bgColor="#E91E63" sizeClass="w-20 h-20" textClass="text-2xl" ringClass="shadow-xl" />
            <div>
              <div className="text-sm font-black text-white">{trainerName}</div>
              <div className="text-xs text-slate-400 mt-1">{classTitle} • Listening Mode</div>
            </div>
            <button
              type="button"
              onClick={() => setIsAudioFocus(false)}
              className="px-4 py-2 rounded-full bg-[#A8C7FA] text-[#062E6F] text-xs font-bold cursor-pointer"
            >
              Return to Screen View
            </button>
          </div>
        ) : isPresentingStage ? (
          <>
            <div className={`flex-1 min-h-0 rounded-2xl bg-black border relative overflow-hidden flex items-center justify-center ${isPinned ? 'border-[#A8C7FA]' : 'border-rose-900/40'}`}>
              <button
                type="button"
                onClick={() => setIsPinned((p) => !p)}
                className={`absolute top-2.5 right-2.5 z-20 w-9 h-9 rounded-full flex items-center justify-center shadow-md cursor-pointer ${
                  isPinned ? 'bg-[#A8C7FA] text-[#062E6F]' : 'bg-white/95 text-slate-900'
                }`}
              >
                <FiLock size={15} />
              </button>

              {viewMode === 'screen' ? (
                screenFrame ? (
                  <img
                    src={screenFrame.startsWith('data:') ? screenFrame : `data:image/jpeg;base64,${screenFrame}`}
                    alt="Rizeworld Presenting"
                    className="w-full h-full object-contain pointer-events-none select-none"
                  />
                ) : (
                  <div className="text-center space-y-2 p-6 text-slate-400">
                    <FiMonitor size={36} className="mx-auto text-slate-500" />
                    <div className="text-xs font-bold text-slate-200">Waiting for Trainer to share screen...</div>
                  </div>
                )
              ) : (
                <div className="w-full h-full bg-white relative">
                  <canvas ref={canvasRef} width={1400} height={1000} className="w-full h-full pointer-events-none" />
                </div>
              )}

              <div className="absolute bottom-2.5 left-2.5 z-20 px-3 py-1.5 rounded-full bg-black/75 backdrop-blur-md text-white text-xs font-semibold flex items-center gap-2 border border-white/10">
                <span className="w-4 h-4 rounded-full bg-[#F2B8B5] text-[#601410] flex items-center justify-center">
                  <FiMicOff size={10} />
                </span>
                <span>{trainerName} is presenting</span>
              </div>

              <button
                type="button"
                onClick={() => setIsFullscreen((f) => !f)}
                className="absolute bottom-2.5 right-2.5 z-20 w-9 h-9 rounded-full bg-black/75 border border-white/15 text-white flex items-center justify-center cursor-pointer"
              >
                {isFullscreen ? <FiMinimize2 size={15} /> : <FiMaximize2 size={15} />}
              </button>
            </div>

            {!isFullscreen && (
              <div className="h-32 grid grid-cols-3 gap-2 shrink-0 max-w-3xl w-full mx-auto">
                {[
                  { name: trainerName, initial: trainerInitial, color: '#E91E63', avatar: trainerAvatar, mic: remoteTrainerMicOn, frame: remoteTrainerCameraOn ? remoteVideoFrame : null },
                  { name: 'You', initial: myName.slice(0, 1).toUpperCase(), color: '#1A73E8', avatar: myAvatar, mic: isMicOn },
                  { name: 'Kaveendra', initial: 'K', color: '#7C3AED', avatar: './assets/avatar_boy.png', mic: false, badge: Math.max(0, (participantsCount || 14) - 3) },
                ].map((tile) => (
                  <div key={tile.name} className="rounded-2xl bg-[#2A2322] border border-white/5 relative overflow-hidden flex items-center justify-center">
                    {tile.badge > 0 && (
                      <span className="absolute top-1.5 right-1.5 px-2 py-0.5 rounded-full bg-black/70 text-[10px] font-bold text-slate-200">
                        {tile.badge} others
                      </span>
                    )}
                    {tile.frame ? (
                      <img src={tile.frame} alt={tile.name} className="w-full h-full object-cover" />
                    ) : (
                      <AvatarCircle src={tile.avatar} alt={tile.name} initial={tile.initial} bgColor={tile.color} sizeClass="w-12 h-12" textClass="text-base" />
                    )}
                    <div className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-full bg-black/65 text-[10px] font-semibold text-white flex items-center gap-1 max-w-[90%] truncate">
                      {tile.mic ? <FiMic size={10} className="text-emerald-400 shrink-0" /> : <FiMicOff size={10} className="shrink-0" />}
                      <span className="truncate">{tile.name}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        ) : gridParticipants.length <= 2 ? (
          (() => {
            const trainerTile = gridParticipants[0];
            const studentTile = gridParticipants[1] || gridParticipants[0];
            const mainTile = swapTwoStage ? studentTile : trainerTile;
            const mainIsSelf = Boolean(mainTile.isSelf);
            return (
              <div className="flex-1 min-h-0 rounded-3xl bg-[#2A2322] border border-white/10 relative overflow-hidden flex items-center justify-center max-w-5xl w-full mx-auto">
                {mainIsSelf && isCameraOn ? (
                  <video
                    ref={bindPipVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover object-top -scale-x-100"
                  />
                ) : mainTile.frame ? (
                  <img src={mainTile.frame} alt={mainTile.name} className="w-full h-full object-contain bg-[#161719]" />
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
              </div>
            );
          })()
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto content-start grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 max-w-4xl w-full mx-auto">
            {gridParticipants
              .filter((tile) => !tile.isSelf)
              .map((tile) => (
                <div key={tile.id} className="rounded-2xl bg-[#2A2322] border border-white/5 h-40 sm:h-44 relative overflow-hidden flex items-center justify-center">
                  {tile.frame ? (
                    <img src={tile.frame} alt={tile.name} className="w-full h-full object-cover" />
                  ) : (
                    <AvatarCircle src={tile.avatar} alt={tile.name} initial={tile.initial} bgColor={tile.color} sizeClass="w-16 h-16" textClass="text-2xl" ringClass="shadow-lg" />
                  )}
                  <div className="absolute bottom-2 left-2 px-2.5 py-0.5 rounded-full bg-black/55 border border-white/10 text-[11px] font-semibold text-white flex items-center gap-1 max-w-[85%]">
                    {tile.isMic ? <FiMic size={11} className="text-emerald-400 shrink-0" /> : <FiMicOff size={11} className="shrink-0" />}
                    <span className="truncate">{tile.name}</span>
                  </div>
                </div>
              ))}
          </div>
        )}

        {/* Movable Camera PiP Tile (Draggable on Desktop Mouse & Mobile Touch) */}
        {!isAudioFocus && (!isPresentingStage || isCameraOn) && (() => {
          const trainerTile = gridParticipants[0];
          const studentTile = gridParticipants.find((p) => p.isSelf) || gridParticipants[1] || trainerTile;
          const isTwoStage = !isPresentingStage && gridParticipants.length <= 2;
          const floatingTile = isTwoStage ? (swapTwoStage ? trainerTile : studentTile) : studentTile;
          const floatingIsSelf = Boolean(floatingTile.isSelf);
          return (
            <div
              ref={floatingPipRef}
              onPointerDown={(e) => {
                e.stopPropagation();
                beginPipDrag(e.clientX, e.clientY, isTwoStage);
              }}
              style={
                floatingPipPos
                  ? { left: `${floatingPipPos.x}px`, top: `${floatingPipPos.y}px` }
                  : { right: '18px', bottom: isPresentingStage && !isFullscreen ? '144px' : '16px' }
              }
              className="absolute w-24 h-32 sm:w-40 sm:h-48 rounded-2xl bg-[#3C3533] border border-white/25 shadow-2xl overflow-hidden flex items-center justify-center z-30 cursor-grab active:cursor-grabbing select-none touch-none"
              title="Drag to move camera"
            >
              {isTwoStage && (
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSwapTwoStage((s) => !s);
                  }}
                  className="absolute top-2 left-2 w-7 h-7 rounded-full bg-black/65 hover:bg-black/90 text-white flex items-center justify-center z-20 cursor-pointer border border-white/15"
                  title="Swap Camera View"
                >
                  {swapTwoStage ? <FiMinimize2 size={12} /> : <FiMaximize2 size={12} />}
                </button>
              )}
              <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/60 flex items-center justify-center z-10 pointer-events-none">
                {floatingTile.isMic ? <FiMic size={11} className="text-emerald-400" /> : <FiMicOff size={11} className="text-white" />}
              </div>
              {floatingIsSelf && isCameraOn ? (
                <video
                  ref={bindPipVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover object-top -scale-x-100 pointer-events-none"
                />
              ) : floatingTile.frame ? (
                <img src={floatingTile.frame} alt={floatingTile.name} className="w-full h-full object-cover object-top pointer-events-none" />
              ) : (
                <AvatarCircle
                  src={floatingTile.avatar}
                  alt={floatingTile.name}
                  initial={floatingTile.initial}
                  bgColor={floatingTile.color}
                  sizeClass="w-14 h-14 sm:w-16 sm:h-16"
                  textClass="text-lg"
                  ringClass="border-2 border-white/20 pointer-events-none"
                />
              )}
              <div className="absolute bottom-1.5 left-1.5 right-1.5 px-2 py-0.5 rounded-full bg-black/70 text-[10px] font-semibold text-white truncate pointer-events-none">
                {floatingTile.name}
              </div>
            </div>
          );
        })()}
      </div>

      {showReactions && (
        <div className="mx-auto mb-2 max-w-[calc(100%-24px)] px-3 py-1.5 rounded-full bg-[#282423] border border-white/15 flex items-center justify-center flex-wrap gap-1.5 sm:gap-2 shadow-xl z-30">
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

      {/* Bottom Dock */}
      {!isFullscreen && (
        <div className="w-full pb-3 sm:pb-4 pt-1 px-2 sm:px-2.5 flex justify-center shrink-0 z-20">
          <div className="w-full max-w-md bg-[#25201F] border border-white/10 rounded-full px-1.5 sm:px-2.5 py-1.5 sm:py-2 flex items-center justify-between gap-1 sm:gap-1.5 shadow-2xl">
            <button
              type="button"
              onClick={onToggleCamera}
              className={`w-10 h-10 sm:w-12 sm:h-11 shrink-0 rounded-full flex items-center justify-center transition cursor-pointer ${
                isCameraOn ? 'bg-[#3C3533] text-white' : 'bg-[#4B3534] text-[#F2B8B5]'
              }`}
            >
              {isCameraOn ? <FiVideo size={18} /> : <FiVideoOff size={18} />}
            </button>

            <button
              type="button"
              onClick={onToggleMic}
              className={`w-10 h-10 sm:w-12 sm:h-11 shrink-0 rounded-full flex items-center justify-center transition cursor-pointer ${
                isMicOn ? 'bg-[#3C3533] text-white' : 'bg-[#F2B8B5] text-[#601410]'
              }`}
            >
              {isMicOn ? <FiMic size={18} /> : <FiMicOff size={18} />}
            </button>

            <button
              type="button"
              onClick={() => setShowReactions((r) => !r)}
              className={`w-9 h-10 sm:w-11 sm:h-11 shrink-0 rounded-full flex items-center justify-center transition cursor-pointer ${
                showReactions ? 'bg-[#A8C7FA] text-[#062E6F]' : 'bg-[#332D2C] text-white'
              }`}
            >
              <FiSmile size={18} />
            </button>

            <button
              type="button"
              onClick={onToggleHandRaise}
              className={`w-9 h-10 sm:w-11 sm:h-11 shrink-0 rounded-full flex items-center justify-center transition cursor-pointer ${
                isHandRaised ? 'bg-[#FDD663] text-slate-950' : 'bg-[#332D2C] text-white'
              }`}
              title="Raise Hand (Query for Trainer)"
            >
              <FiHand size={18} />
            </button>

            <button
              type="button"
              onClick={() => setShowMoreSheet(true)}
              className="w-9 h-10 sm:w-11 sm:h-11 shrink-0 rounded-full bg-[#332D2C] hover:bg-[#443C3B] text-white flex items-center justify-center transition cursor-pointer"
            >
              <FiMoreVertical size={18} />
            </button>

            <button
              type="button"
              onClick={() => {
                if (onLeave && window.confirm('Leave this live class?')) {
                  onLeave();
                }
              }}
              className="px-3.5 sm:px-4 h-10 sm:h-11 shrink-0 rounded-full bg-[#EA4335] hover:bg-[#D93025] text-white flex items-center justify-center shadow-lg transition cursor-pointer"
              title="Leave Class"
            >
              <FiPhoneOff size={18} />
            </button>
          </div>
        </div>
      )}

      {showMoreSheet && (
        <div onClick={() => setShowMoreSheet(false)} className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs flex items-end justify-center">
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md bg-[#25201F] border-t border-white/10 rounded-t-3xl p-4 pb-6 space-y-3 shadow-2xl">
            <div className="w-9 h-1 rounded-full bg-white/30 mx-auto mb-1" />
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onToggleHandRaise();
                  setShowMoreSheet(false);
                }}
                className={`h-16 rounded-full flex items-center justify-center gap-2 font-bold text-xs cursor-pointer ${
                  isHandRaised ? 'bg-[#FDD663] text-slate-950' : 'bg-[#352E2C] text-white'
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
                className="h-16 rounded-full bg-[#352E2C] text-white flex items-center justify-center gap-2 font-bold text-xs cursor-pointer"
              >
                <FiMaximize2 size={18} />
                <span>Fullscreen</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setShowMoreSheet(false);
                  setActiveSubSheet('qa');
                }}
                className="h-14 rounded-2xl bg-[#352E2C] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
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
                className="h-14 rounded-2xl bg-[#352E2C] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <MdLiveHelp size={17} className="text-[#A8C7FA]" />
                <span>Ask Trainer</span>
              </button>
            </div>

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
                className="h-14 rounded-2xl bg-[#352E2C] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <FiUsers size={16} />
                <span>Classmates ({participantsCount})</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {activeSubSheet && (
        <div onClick={() => setActiveSubSheet(null)} className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center">
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md bg-white text-slate-900 rounded-t-3xl sm:rounded-3xl max-h-[82vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black text-slate-900">
                  {activeSubSheet === 'qa' ? 'Discussion & Q&A' : `In Class (${participantsCount})`}
                </h3>
                <p className="text-[11px] text-slate-500">{batchName}</p>
              </div>
              <button type="button" onClick={() => setActiveSubSheet(null)} className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center cursor-pointer">
                <FiX size={16} />
              </button>
            </div>

            {activeSubSheet === 'qa' ? (
              <>
                <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-slate-50">
                  {(chatMessages || []).map((msg) => (
                    <div key={msg.id} className={`p-3 rounded-2xl text-xs max-w-[85%] ${msg.isTrainer ? 'bg-white border border-slate-200 text-slate-800' : 'ml-auto bg-[#1A73E8] text-white'}`}>
                      <div className="text-[10px] font-bold opacity-75 mb-0.5">{msg.sender}</div>
                      <div>{msg.text}</div>
                    </div>
                  ))}
                </div>
                <form onSubmit={onSendChat} className="p-3 border-t border-slate-100 flex items-center gap-2 bg-white">
                  <input
                    type="text"
                    value={newChatText}
                    onChange={(e) => setNewChatText(e.target.value)}
                    placeholder="Ask a question..."
                    className="flex-1 bg-slate-100 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 outline-none"
                  />
                  <button type="submit" className="w-10 h-10 rounded-xl bg-[#1A73E8] text-white flex items-center justify-center cursor-pointer">
                    <FiSend size={15} />
                  </button>
                </form>
              </>
            ) : (
              <div className="flex-1 overflow-y-auto p-4 space-y-2">
                {gridParticipants.map((p) => (
                  <div key={p.id} className="p-2.5 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <AvatarCircle src={p.avatar} alt={p.name} initial={p.initial} bgColor={p.color} sizeClass="w-8 h-8" textClass="text-xs" />
                      <span className="text-xs font-bold text-slate-900">{p.name}</span>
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
