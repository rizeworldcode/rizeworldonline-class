import React, { useState, useEffect, useRef, useCallback } from 'react';
import { io } from 'socket.io-client';
import { getInitialApiBase, resolveWorkingApiBase } from '../apiConfig.js';
import TrainerMeetStudio from './TrainerMeetStudio.jsx';
import StudentMeetView from './StudentMeetView.jsx';
import {
  FiPenTool,
  FiHighlighter,
  FiEraser,
  FiMinus,
  FiArrowUpRight,
  FiSquare,
  FiCircle,
  FiVideo,
  FiVideoOff,
  FiCamera,
  FiCameraOff,
  FiMic,
  FiMicOff,
  FiRefreshCw,
  FiShare2,
  FiFolder,
  FiTrash2,
  FiMaximize2,
  FiMinimize2,
  FiMessageSquare,
  FiSend,
  FiUsers,
  FiLock,
  FiCheck,
  FiX,
  FiCheckCircle,
  FiAlertCircle,
  FiMonitor,
  FiEdit3,
  FiUser,
  FiLogOut,
  FiRadio,
  FiArrowLeft,
  FiGrid,
  FiChevronDown,
  FiChevronUp,
  FiHand,
  FiPlus,
  FiGraduationCap,
} from './icons.jsx';

const INITIAL_SIMULATED_STUDENTS = [];

const EXTRA_TEST_STUDENTS = [];

const WHITEBOARD_COLORS = [
  { hex: '#2E7D32', name: 'Green' },
  { hex: '#F15A24', name: 'Orange' },
];

const WHITEBOARD_TOOLS = [
  { id: 'pen', Icon: FiPenTool, label: 'Pen' },
  { id: 'marker', Icon: FiHighlighter, label: 'Marker' },
  { id: 'eraser', Icon: FiEraser, label: 'Eraser' },
  { id: 'line', Icon: FiMinus, label: 'Line' },
  { id: 'arrow', Icon: FiArrowUpRight, label: 'Arrow' },
  { id: 'rect', Icon: FiSquare, label: 'Rect' },
  { id: 'circle', Icon: FiCircle, label: 'Circle' },
];

// Sleek Circular Draggable Floating Camera Bubble (Picture-in-Picture)
function FloatingCameraBubble({
  tileId,
  name,
  role,
  avatarSrc,
  initials,
  isVideoOn,
  videoElement,
  frameSrc,
  isMicOn,
  onToggleExpand,
  defaultPos,
  containerRef,
}) {
  const [pos, setPos] = useState(null);
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef({ x: 0, y: 0 });
  const startPosRef = useRef({ x: 0, y: 0 });
  const hasMovedRef = useRef(false);
  const bubbleRef = useRef(null);

  // Reset pos to default whenever container resizes (e.g. fullscreen toggle) so bubble is never lost off-screen
  useEffect(() => {
    const el = containerRef?.current;
    if (!el || !window.ResizeObserver) return;
    const observer = new ResizeObserver(() => {
      setPos(null);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [containerRef]);

  const handleTouchStart = (e) => {
    e.stopPropagation();
    const touch = e.touches[0];
    isDraggingRef.current = true;
    hasMovedRef.current = false;
    dragStartRef.current = { x: touch.clientX, y: touch.clientY };
    const rect = bubbleRef.current?.getBoundingClientRect();
    const parentRect = containerRef?.current?.getBoundingClientRect();
    if (rect && parentRect) {
      startPosRef.current = {
        x: rect.left - parentRect.left,
        y: rect.top - parentRect.top,
      };
    }
  };

  const handleTouchMove = (e) => {
    if (!isDraggingRef.current) return;
    e.stopPropagation();
    const touch = e.touches[0];
    const dx = touch.clientX - dragStartRef.current.x;
    const dy = touch.clientY - dragStartRef.current.y;
    if (Math.abs(dx) > 12 || Math.abs(dy) > 12) {
      hasMovedRef.current = true;
    }
    if (!hasMovedRef.current) return;

    const parentRect = containerRef?.current?.getBoundingClientRect();
    const parentW = parentRect ? parentRect.width : window.innerWidth;
    const parentH = parentRect ? parentRect.height : window.innerHeight;

    const newX = Math.max(8, Math.min(startPosRef.current.x + dx, parentW - 74));
    const newY = Math.max(8, Math.min(startPosRef.current.y + dy, parentH - 74));

    setPos({ x: newX, y: newY });
  };

  const handleTouchEnd = (e) => {
    e.stopPropagation();
    const wasDragging = isDraggingRef.current;
    isDraggingRef.current = false;
    if (wasDragging && !hasMovedRef.current) {
      onToggleExpand(tileId);
    }
  };

  const handleMouseDown = (e) => {
    e.stopPropagation();
    e.preventDefault();
    isDraggingRef.current = true;
    hasMovedRef.current = false;
    dragStartRef.current = { x: e.clientX, y: e.clientY };
    const rect = bubbleRef.current?.getBoundingClientRect();
    const parentRect = containerRef?.current?.getBoundingClientRect();
    if (rect && parentRect) {
      startPosRef.current = {
        x: rect.left - parentRect.left,
        y: rect.top - parentRect.top,
      };
    }

    const onMouseMove = (moveEvent) => {
      if (!isDraggingRef.current) return;
      const dx = moveEvent.clientX - dragStartRef.current.x;
      const dy = moveEvent.clientY - dragStartRef.current.y;
      if (Math.abs(dx) > 12 || Math.abs(dy) > 12) {
        hasMovedRef.current = true;
      }
      if (!hasMovedRef.current) return;

      const pRect = containerRef?.current?.getBoundingClientRect();
      const pW = pRect ? pRect.width : window.innerWidth;
      const pH = pRect ? pRect.height : window.innerHeight;

      const nX = Math.max(8, Math.min(startPosRef.current.x + dx, pW - 74));
      const nY = Math.max(8, Math.min(startPosRef.current.y + dy, pH - 74));

      setPos({ x: nX, y: nY });
    };

    const onMouseUp = () => {
      isDraggingRef.current = false;
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      if (!hasMovedRef.current) {
        onToggleExpand(tileId);
      }
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const handleClick = (e) => {
    e.stopPropagation();
    if (hasMovedRef.current) {
      return;
    }
    onToggleExpand(tileId);
  };

  const inlineStyle = pos
    ? { left: `${pos.x}px`, top: `${pos.y}px`, right: 'auto', bottom: 'auto' }
    : defaultPos || { right: '16px', bottom: '16px' };

  return (
    <div
      ref={bubbleRef}
      style={inlineStyle}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onMouseDown={handleMouseDown}
      onClick={handleClick}
      className="absolute z-30 touch-none cursor-grab active:cursor-grabbing select-none group transition-transform duration-75 active:scale-95 w-16 h-16"
      title={`${name} - Drag to move anywhere, Tap to expand`}
    >
      <div className="relative w-16 h-16 rounded-full p-0.5 bg-gradient-to-tr from-[#2F80ED] via-indigo-500 to-emerald-400 shadow-2xl ring-2 ring-white/90">
        <div className="w-full h-full rounded-full overflow-hidden bg-slate-900 border border-white/60 relative flex items-center justify-center">
          {isVideoOn && videoElement ? (
            videoElement
          ) : isVideoOn && frameSrc ? (
            <img src={frameSrc} alt={name} className="w-full h-full object-cover" />
          ) : avatarSrc ? (
            <img src={avatarSrc} alt={name} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full bg-[#0066FF] flex items-center justify-center text-white font-black text-xs">
              {initials || (name ? name.slice(0, 2).toUpperCase() : 'TR')}
            </div>
          )}

          {/* Expand indicator overlay on hover */}
          <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity rounded-full">
            <FiMaximize2 size={14} className="text-white drop-shadow" />
          </div>
        </div>

        {/* Tiny Role / Mic Status Badge at bottom edge */}
        <div
          className={`absolute -bottom-1 -right-1 px-1.5 py-0.5 rounded-full text-[8px] font-black text-white shadow-md flex items-center gap-0.5 border border-white ${role === 'trainer' ? 'bg-[#2F80ED]' : 'bg-emerald-600'
            }`}
        >
          <span>{role === 'trainer' ? 'Prof' : 'You'}</span>
          {isMicOn ? (
            <FiMic size={8} className="text-white" />
          ) : (
            <FiMicOff size={8} className="text-rose-200" />
          )}
        </div>
      </div>
    </div>
  );
}

function DraggableClassmatesPill({
  count,
  onExpand,
  containerRef,
  pos,
  setPos,
}) {
  const pillRef = useRef(null);
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef({ x: 0, y: 0 });
  const startPosRef = useRef({ x: 0, y: 0 });
  const hasMovedRef = useRef(false);

  useEffect(() => {
    const el = containerRef?.current;
    if (!el || !window.ResizeObserver) return;
    const observer = new ResizeObserver(() => {
      setPos((prev) => {
        if (!prev || !el) return prev;
        const rect = el.getBoundingClientRect();
        const pW = rect.width || window.innerWidth;
        const pH = rect.height || window.innerHeight;
        return {
          x: Math.max(8, Math.min(prev.x, pW - 160)),
          y: Math.max(8, Math.min(prev.y, pH - 48)),
        };
      });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [containerRef, setPos]);

  const handleTouchStart = (e) => {
    e.stopPropagation();
    const touch = e.touches[0];
    isDraggingRef.current = true;
    hasMovedRef.current = false;
    dragStartRef.current = { x: touch.clientX, y: touch.clientY };
    const rect = pillRef.current?.getBoundingClientRect();
    const parentRect = containerRef?.current?.getBoundingClientRect();
    if (rect && parentRect) {
      startPosRef.current = {
        x: rect.left - parentRect.left,
        y: rect.top - parentRect.top,
      };
    }
  };

  const handleTouchMove = (e) => {
    if (!isDraggingRef.current) return;
    e.stopPropagation();
    const touch = e.touches[0];
    const dx = touch.clientX - dragStartRef.current.x;
    const dy = touch.clientY - dragStartRef.current.y;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
      hasMovedRef.current = true;
    }
    if (!hasMovedRef.current) return;

    const parentRect = containerRef?.current?.getBoundingClientRect();
    const pW = parentRect ? parentRect.width : window.innerWidth;
    const pH = parentRect ? parentRect.height : window.innerHeight;
    const pillW = pillRef.current?.offsetWidth || 150;
    const pillH = pillRef.current?.offsetHeight || 38;

    const newX = Math.max(8, Math.min(startPosRef.current.x + dx, pW - pillW - 8));
    const newY = Math.max(8, Math.min(startPosRef.current.y + dy, pH - pillH - 8));

    setPos({ x: newX, y: newY });
  };

  const handleTouchEnd = (e) => {
    e.stopPropagation();
    const wasDragging = isDraggingRef.current;
    isDraggingRef.current = false;
    if (wasDragging && !hasMovedRef.current) {
      onExpand();
    }
  };

  const handleMouseDown = (e) => {
    e.stopPropagation();
    e.preventDefault();
    isDraggingRef.current = true;
    hasMovedRef.current = false;
    dragStartRef.current = { x: e.clientX, y: e.clientY };
    const rect = pillRef.current?.getBoundingClientRect();
    const parentRect = containerRef?.current?.getBoundingClientRect();
    if (rect && parentRect) {
      startPosRef.current = {
        x: rect.left - parentRect.left,
        y: rect.top - parentRect.top,
      };
    }

    const onMouseMove = (moveEvent) => {
      if (!isDraggingRef.current) return;
      const dx = moveEvent.clientX - dragStartRef.current.x;
      const dy = moveEvent.clientY - dragStartRef.current.y;
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
        hasMovedRef.current = true;
      }
      if (!hasMovedRef.current) return;

      const pRect = containerRef?.current?.getBoundingClientRect();
      const pW = pRect ? pRect.width : window.innerWidth;
      const pH = pRect ? pRect.height : window.innerHeight;
      const pillW = pillRef.current?.offsetWidth || 150;
      const pillH = pillRef.current?.offsetHeight || 38;

      const nX = Math.max(8, Math.min(startPosRef.current.x + dx, pW - pillW - 8));
      const nY = Math.max(8, Math.min(startPosRef.current.y + dy, pH - pillH - 8));

      setPos({ x: nX, y: nY });
    };

    const onMouseUp = () => {
      isDraggingRef.current = false;
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      if (!hasMovedRef.current) {
        onExpand();
      }
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const handleClick = (e) => {
    e.stopPropagation();
    if (hasMovedRef.current) return;
    onExpand();
  };

  const inlineStyle = pos
    ? { left: `${pos.x}px`, top: `${pos.y}px`, right: 'auto', bottom: 'auto', transform: 'none' }
    : { bottom: '10px', left: '50%', transform: 'translateX(-50%)' };

  return (
    <div
      ref={pillRef}
      style={inlineStyle}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onMouseDown={handleMouseDown}
      onClick={handleClick}
      className="absolute z-30 touch-none cursor-grab active:cursor-grabbing select-none flex items-center gap-2 bg-white/95 backdrop-blur-md text-slate-800 px-3.5 py-1.5 rounded-full shadow-xl border border-slate-200/90 hover:bg-slate-50 transition active:scale-95 group text-xs font-bold"
      title="Classmates - Drag anywhere, tap to view all cameras"
    >
      <FiUsers size={14} className="text-[#0066FF]" />
      <span>Classmates ({count})</span>
      <FiChevronUp size={13} className="text-slate-500 group-hover:text-slate-800 transition" />
    </div>
  );
}

export default function LiveClassRoom({ user, session, onLeave }) {
  const [activeTab, setActiveTab] = useState('stage'); // 'stage' | 'ask_trainer'
  const [mainMode, setMainMode] = useState('video'); // 'video' | 'screen' | 'whiteboard'
  const [participantCount, setParticipantCount] = useState(1);
  const [participantsList, setParticipantsList] = useState([
    {
      instituteId: user?.instituteId || (user?.role === 'trainer' ? 'RW-TRN-104' : 'RW-STU-2026'),
      name: user?.name || (user?.role === 'trainer' ? 'Prof. Neha Sharma' : 'Student'),
      role: user?.role || 'trainer',
      online: true,
    },
  ]);
  const [isParticipantsModalOpen, setIsParticipantsModalOpen] = useState(false);
  const [classAlerts, setClassAlerts] = useState([]);
  const [activeReactions, setActiveReactions] = useState([]);

  const addReactionToast = useCallback((reaction) => {
    if (!reaction || !reaction.emoji) return;
    const id = reaction.id || `react-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const item = {
      id,
      emoji: reaction.emoji,
      senderName: reaction.senderName || 'Participant',
      senderRole: reaction.senderRole || 'student',
    };
    setActiveReactions((prev) => {
      if (prev.some((r) => r.id === id)) return prev;
      return [...prev.slice(-3), item];
    });
    setTimeout(() => {
      setActiveReactions((prev) => prev.filter((r) => r.id !== id));
    }, 3200);
  }, []);

  const addClassAlert = (alert) => {
    const id = `${Date.now()}-${Math.random()}`;
    const newAlert = { id, ...alert };
    setClassAlerts((prev) => [...prev.slice(-2), newAlert]);
    setTimeout(() => {
      setClassAlerts((prev) => prev.filter((a) => a.id !== id));
    }, 4500);
  };

  // Audio / Video / Screen Share Live Hardware States
  const [isMicOn, setIsMicOn] = useState(false);
  const [isCameraOn, setIsCameraOn] = useState(false);
  const [cameraFacing, setCameraFacing] = useState('user'); // 'user' (front) | 'environment' (back)
  const [micVolume, setMicVolume] = useState(0); // 0 - 100 live mic level meter
  const [isSystemScreenSharing, setIsSystemScreenSharing] = useState(false);
  const [sharedScreenFrame, setSharedScreenFrame] = useState(null); // base64 image from MediaProjection or File
  const [uploadedFileName, setUploadedFileName] = useState(''); // name of file shared from storage
  const [remoteVideoFrame, setRemoteVideoFrame] = useState(null); // base64 image from remote camera
  const [remoteTrainerCameraOn, setRemoteTrainerCameraOn] = useState(false);
  const [remoteTrainerMicOn, setRemoteTrainerMicOn] = useState(false);
  const [mediaStatusMsg, setMediaStatusMsg] = useState('');

  // Map of active student & trainer camera streams: { [senderId]: { id, name, role, frame, isCameraOn, isMicOn } }
  const [remoteCameras, setRemoteCameras] = useState({});
  // Which mini camera tile is clicked to expand BIG into full main stage (null = normal stage)
  const [expandedTileId, setExpandedTileId] = useState(null);
  const [isHandRaised, setIsHandRaised] = useState(false);
  const [handRaiseBanner, setHandRaiseBanner] = useState(null); // { name: string, id: number }
  const [raisedHands, setRaisedHands] = useState({}); // { [studentId]: { studentId, name, raisedAt } }
  const handRaiseTimerRef = useRef(null);
  const [isStudentStripCollapsed, setIsStudentStripCollapsed] = useState(false);
  const [collapsedPillPos, setCollapsedPillPos] = useState(null);
  const [simulatedStudents, setSimulatedStudents] = useState(INITIAL_SIMULATED_STUDENTS);

  // Screen Share Pen Mark Overlay State (Trainer can toggle "Mark Allow" to draw on shared screen/files)
  const [screenMarkAllowed, setScreenMarkAllowed] = useState(false);
  const [screenMarkColor, setScreenMarkColor] = useState('#F15A24');
  const screenMarkCanvasRef = useRef(null);
  const isScreenMarkDrawingRef = useRef(false);
  const screenMarkLastPosRef = useRef({ x: 0, y: 0 });

  // Hardware Media Refs
  const localVideoRef = useRef(null);
  const pipVideoRef = useRef(null);
  const expandedVideoRef = useRef(null);
  const hiddenCamVideoRef = useRef(null);
  const stageContainerRef = useRef(null);
  const cameraStreamRef = useRef(null);
  const micStreamRef = useRef(null);
  const videoIntervalRef = useRef(null);
  const audioContextRef = useRef(null);
  const micAnimFrameRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const displayStreamRef = useRef(null);
  const screenVideoIntervalRef = useRef(null);
  const fileInputRef = useRef(null);

  // Ask Trainer Q&A State
  const [messages, setMessages] = useState([
    {
      id: 'demo-1',
      studentId: 'RW-STU-2026',
      sender: 'Aarav Kumar',
      fromRole: 'student',
      text: 'Sir, please repeat last point regarding Meta Advantage+ audience targeting.',
      timestamp: '12:18 PM',
    },
    {
      id: 'demo-2',
      studentId: 'RW-STU-2026',
      sender: 'Prof. Neha Sharma',
      fromRole: 'trainer',
      text: 'Sure Aarav! Advantage+ automatically tests combinations of creative and placement for lowest CPA.',
      timestamp: '12:20 PM',
    },
  ]);
  const [questionInput, setQuestionInput] = useState('');

  // Trainer Q&A management (Trainer views questions grouped by student)
  const [trainerQuestionsByStudent, setTrainerQuestionsByStudent] = useState({
    'RW-STU-2026': [
      {
        id: 'demo-1',
        studentId: 'RW-STU-2026',
        sender: 'Aarav Kumar',
        fromRole: 'student',
        text: 'Sir, please repeat last point regarding Meta Advantage+ audience targeting.',
        timestamp: '12:18 PM',
      },
      {
        id: 'demo-2',
        studentId: 'RW-STU-2026',
        sender: 'Prof. Neha Sharma',
        fromRole: 'trainer',
        text: 'Sure Aarav! Advantage+ automatically tests combinations of creative and placement for lowest CPA.',
        timestamp: '12:20 PM',
      },
    ],
  });
  const [selectedStudentId, setSelectedStudentId] = useState(session?.selectedStudentId || 'RW-STU-2026');
  const [trainerReplyInput, setTrainerReplyInput] = useState('');
  const [incomingQuestionToast, setIncomingQuestionToast] = useState(null);
  const [unreadQaCount, setUnreadQaCount] = useState(0);
  const [incomingReplyToast, setIncomingReplyToast] = useState(null);
  const questionToastTimerRef = useRef(null);
  const replyToastTimerRef = useRef(null);
  const seenQuestionIdsRef = useRef(new Set(['demo-1', 'demo-2']));
  const seenReplyIdsRef = useRef(new Set(['demo-1', 'demo-2']));

  const triggerQuestionToast = useCallback((msg) => {
    if (!msg || !msg.text) return;
    if (questionToastTimerRef.current) clearTimeout(questionToastTimerRef.current);
    setIncomingQuestionToast({
      id: msg.id || `q-${Date.now()}`,
      studentId: msg.studentId,
      sender: msg.sender || msg.studentName || 'Student',
      text: msg.text,
      timestamp: msg.timestamp || 'Just now',
    });
    questionToastTimerRef.current = setTimeout(() => {
      setIncomingQuestionToast(null);
    }, 2800);
  }, []);

  const triggerReplyToast = useCallback((msg) => {
    if (!msg || !msg.text) return;
    if (replyToastTimerRef.current) clearTimeout(replyToastTimerRef.current);
    setIncomingReplyToast({
      id: msg.id || `r-${Date.now()}`,
      sender: msg.sender || 'Prof. Neha Sharma',
      text: msg.text,
      timestamp: msg.timestamp || 'Just now',
    });
    replyToastTimerRef.current = setTimeout(() => {
      setIncomingReplyToast(null);
    }, 2800);
  }, []);

  // ========================================================
  // STUDENT JOIN REQUESTS QUEUE (Trainer Admission Control)
  // ========================================================
  const [pendingJoinRequests, setPendingJoinRequests] = useState([]);
  const [admissionToast, setAdmissionToast] = useState('');

  // ========================================================
  // RICH WHITEBOARD STATE (Pen, Marker, Eraser, Shapes, Color, Size, Grid, Clear)
  // ========================================================
  const canvasRef = useRef(null);
  const [wbTool, setWbTool] = useState('pen'); // 'pen' | 'marker' | 'eraser' | 'line' | 'arrow' | 'rect' | 'circle'
  const [penColor, setPenColor] = useState('#F15A24');
  const [penSize, setPenSize] = useState(3);
  const [eraserSize, setEraserSize] = useState(4);
  const [showGrid, setShowGrid] = useState(false);
  const [pipMinimized, setPipMinimized] = useState(false);
  const [isWhiteboardFullScreen, setIsWhiteboardFullScreen] = useState(false);
  const [isScreenShareFullScreen, setIsScreenShareFullScreen] = useState(false);
  const isAnyFullScreen = isWhiteboardFullScreen || (mainMode === 'screen' && isScreenShareFullScreen);
  const [showWbFloatingTools, setShowWbFloatingTools] = useState(false);

  const isDrawingRef = useRef(false);
  const startPosRef = useRef({ x: 0, y: 0 });
  const lastPosRef = useRef({ x: 0, y: 0 });
  const currentStrokeIdRef = useRef(null);
  const snapshotRef = useRef(null);
  const actionsHistoryRef = useRef([]);
  const redoStackRef = useRef([]);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const lastTapTimeRef = useRef(0);
  const trainerCanvasDimsRef = useRef({ w: 0, h: 0 });

  // Sequential audio playback queue (prevents stutter, lag, and voice overlapping)
  const audioQueueRef = useRef([]);
  const isPlayingAudioRef = useRef(false);

  const playNextAudioChunk = useCallback(() => {
    if (audioQueueRef.current.length === 0) {
      isPlayingAudioRef.current = false;
      return;
    }
    isPlayingAudioRef.current = true;
    if (audioQueueRef.current.length > 8) {
      audioQueueRef.current = audioQueueRef.current.slice(-4);
    }
    const chunk = audioQueueRef.current.shift();
    try {
      const snd = new Audio(chunk);
      snd.onended = () => playNextAudioChunk();
      snd.onerror = () => playNextAudioChunk();
      snd.play().catch(() => playNextAudioChunk());
    } catch (e) {
      playNextAudioChunk();
    }
  }, []);

  // Socket reference
  const socketRef = useRef(null);

  const isTrainer = user?.role === 'trainer';
  const roomId = session?.roomId || session?.sessionId || 'SES-LIVE-101';
  const batchName = session?.batch || 'AI & Digital Marketing';

  const [apiHost, setApiHost] = useState(getInitialApiBase());

  useEffect(() => {
    resolveWorkingApiBase().then((host) => setApiHost(host));
  }, []);

  useEffect(() => {
    if (!sharedScreenFrame || mainMode !== 'screen' || activeTab !== 'stage') {
      setIsScreenShareFullScreen(false);
    }
  }, [sharedScreenFrame, mainMode, activeTab]);

  // Compute uniform aspect-ratio locked auto-fit scale & centering offsets
  const getCanvasFitTransform = useCallback((canvasW, canvasH, refW, refH) => {
    const targetW = refW > 0 ? refW : canvasW;
    const targetH = refH > 0 ? refH : canvasH;
    const sX = targetW > 0 ? canvasW / targetW : 1.0;
    const sY = targetH > 0 ? canvasH / targetH : 1.0;
    const scale = Math.min(sX, sY);
    const offsetX = (canvasW - targetW * scale) / 2;
    const offsetY = (canvasH - targetH * scale) / 2;
    return { scale, offsetX, offsetY, targetW, targetH };
  }, []);

  // Render a single whiteboard action (freehand stroke, eraser, or geometric shape)
  const renderActionOnCtx = useCallback((ctx, action, scaleFactor = 1.0) => {
    if (!ctx || !action) return;
    ctx.save();

    const tool = action.tool || 'pen';
    const baseSize = action.size || 3;
    const effectiveScale = scaleFactor > 0 ? scaleFactor : 1.0;
    // Calibrate stroke thickness so text and lines remain sharp & readable when scaled down
    const calibratedWidth = Math.max(baseSize, 1.6 / effectiveScale);

    if (tool === 'eraser') {
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = Math.max(baseSize * 5, (baseSize * 5) / effectiveScale);
      ctx.globalAlpha = 1.0;
    } else if (tool === 'marker') {
      ctx.strokeStyle = action.color || '#F15A24';
      ctx.lineWidth = Math.max(baseSize * 3.5, 3.5 / effectiveScale);
      ctx.globalAlpha = 0.35;
    } else {
      ctx.strokeStyle = action.color || '#F15A24';
      ctx.lineWidth = calibratedWidth;
      ctx.globalAlpha = 1.0;
    }

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const { x0, y0, x1, y1 } = action;

    if (tool === 'pen' || tool === 'marker' || tool === 'eraser' || action.type === 'freehand') {
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    } else if (tool === 'line') {
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    } else if (tool === 'arrow') {
      const headLen = Math.max(10, calibratedWidth * 3.5);
      const angle = Math.atan2(y1 - y0, x1 - x0);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(
        x1 - headLen * Math.cos(angle - Math.PI / 6),
        y1 - headLen * Math.sin(angle - Math.PI / 6)
      );
      ctx.moveTo(x1, y1);
      ctx.lineTo(
        x1 - headLen * Math.cos(angle + Math.PI / 6),
        y1 - headLen * Math.sin(angle + Math.PI / 6)
      );
      ctx.stroke();
    } else if (tool === 'rect') {
      ctx.beginPath();
      ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
    } else if (tool === 'circle') {
      const rx = Math.abs(x1 - x0) / 2;
      const ry = Math.abs(y1 - y0) / 2;
      const cx = Math.min(x0, x1) + rx;
      const cy = Math.min(y0, y1) + ry;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, 2 * Math.PI);
      ctx.stroke();
    }

    ctx.restore();
  }, []);

  // Redraw entire canvas from history with auto-fit scaling across Tablet / Phone screens
  const redrawAllHistory = useCallback(
    (historyList) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (!historyList || historyList.length === 0) return;

      if (isTrainer) {
        // Trainer draws in 1:1 direct local pixels
        historyList.forEach((act) => renderActionOnCtx(ctx, act, 1.0));
        return;
      }

      // Student view: compute uniform scale and center offset to fit 100% inside screen
      let maxActX = 0;
      let maxActY = 0;
      let maxCw = trainerCanvasDimsRef.current.w || 0;
      let maxCh = trainerCanvasDimsRef.current.h || 0;

      historyList.forEach((act) => {
        if (act.cw && act.cw > maxCw) maxCw = act.cw;
        if (act.ch && act.ch > maxCh) maxCh = act.ch;
        if (act.x0 > maxActX) maxActX = act.x0;
        if (act.x1 > maxActX) maxActX = act.x1;
        if (act.y0 > maxActY) maxActY = act.y0;
        if (act.y1 > maxActY) maxActY = act.y1;
      });

      const refW = Math.max(maxCw, maxActX > 0 ? maxActX + 15 : 0);
      const refH = Math.max(maxCh, maxActY > 0 ? maxActY + 15 : 0);

      if (refW > 0) trainerCanvasDimsRef.current.w = refW;
      if (refH > 0) trainerCanvasDimsRef.current.h = refH;

      const { scale, offsetX, offsetY } = getCanvasFitTransform(
        canvas.width,
        canvas.height,
        refW || canvas.width,
        refH || canvas.height
      );

      ctx.save();
      ctx.translate(offsetX, offsetY);
      ctx.scale(scale, scale);
      historyList.forEach((act) => renderActionOnCtx(ctx, act, scale));
      ctx.restore();
    },
    [isTrainer, renderActionOnCtx, getCanvasFitTransform]
  );

  // Sync canvas internal pixel dimensions when Whiteboard mode opens or fullscreen toggles
  useEffect(() => {
    if (mainMode === 'whiteboard' && activeTab === 'stage') {
      const updateSize = () => {
        const canvas = canvasRef.current;
        if (canvas) {
          const rect = canvas.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            const w = Math.round(rect.width);
            const h = Math.round(rect.height);
            if (canvas.width !== w || canvas.height !== h) {
              canvas.width = w;
              canvas.height = h;
              redrawAllHistory(actionsHistoryRef.current);
            }
          }
        }
      };

      updateSize();
      const t1 = setTimeout(updateSize, 60);
      const t2 = setTimeout(updateSize, 180);

      let observer = null;
      if (canvasRef.current && window.ResizeObserver) {
        observer = new ResizeObserver(() => {
          updateSize();
        });
        observer.observe(canvasRef.current);
      }

      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
        if (observer) observer.disconnect();
      };
    }
  }, [mainMode, activeTab, isWhiteboardFullScreen, redrawAllHistory]);

  // Initialize Socket.io Connection
  useEffect(() => {
    const socket = io(apiHost, {
      transports: ['polling', 'websocket'],
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      socket.emit('join_class', {
        roomId,
        user: {
          instituteId: myInstituteId,
          name: myDisplayName,
          role: user?.role || (isTrainer ? 'trainer' : 'student'),
          avatar: myAvatarUrl,
        },
      });
    });

    socket.on('room_state', ({ participantCount: count, mode, participants, trainerCameraOn, trainerMicOn, latestTrainerVideoFrame, isScreenSharing, latestScreenFrame }) => {
      if (count) setParticipantCount(count);
      if (mode) setMainMode(mode === 'screen' && !isScreenSharing && !latestScreenFrame ? 'video' : mode);
      if (!isTrainer) {
        if (typeof trainerMicOn === 'boolean') setRemoteTrainerMicOn(trainerMicOn);
        if (typeof trainerCameraOn === 'boolean') setRemoteTrainerCameraOn(trainerCameraOn);
        if (latestTrainerVideoFrame) {
          setRemoteVideoFrame(latestTrainerVideoFrame);
          setRemoteTrainerCameraOn(true);
        }
        if (typeof isScreenSharing === 'boolean') setIsSystemScreenSharing(isScreenSharing);
        if (latestScreenFrame) {
          setSharedScreenFrame(latestScreenFrame);
          setIsSystemScreenSharing(true);
          setMainMode('screen');
        }
      }
      if (participants && Array.isArray(participants) && participants.length > 0) {
        setParticipantsList((prev) => {
          const map = new Map();
          prev.forEach((p) => map.set(p.instituteId || p.name, p));
          participants.forEach((p) => map.set(p.instituteId || p.name, { ...p, online: true }));
          return Array.from(map.values());
        });
      }
    });

    socket.on('user_joined', (data) => {
      if (!data) return;
      if (data.participantCount) setParticipantCount(data.participantCount);
      if (data.participants && Array.isArray(data.participants)) {
        setParticipantsList((prev) => {
          const map = new Map();
          prev.forEach((p) => map.set(p.instituteId || p.name, p));
          data.participants.forEach((p) => map.set(p.instituteId || p.name, { ...p, online: true }));
          return Array.from(map.values());
        });
      }
      const myId = user?.instituteId || (isTrainer ? 'RW-TRN-104' : 'RW-STU-2026');
      if (data.instituteId !== myId) {
        addClassAlert({
          type: 'join',
          name: data.name,
          role: data.role,
        });
      }
    });

    socket.on('user_left', (data) => {
      if (!data) return;
      if (data.participantCount) setParticipantCount(data.participantCount);
      if (data.name) {
        setParticipantsList((prev) =>
          prev.map((p) =>
            p.name === data.name || p.instituteId === data.instituteId
              ? { ...p, online: false }
              : p
          )
        );
      }
    });

    socket.on('mode_switched', ({ mode }) => {
      setMainMode(mode);
    });

    socket.on('new_message', (msg) => {
      setMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev, msg];
      });
      if (!isTrainer && msg?.fromRole === 'trainer' && !seenReplyIdsRef.current.has(msg.id)) {
        seenReplyIdsRef.current.add(msg.id);
        triggerReplyToast(msg);
      }
    });

    socket.on('my_questions', (list) => {
      if (list && list.length) {
        list.forEach((m) => m?.id && seenReplyIdsRef.current.add(m.id));
        setMessages(list);
      }
    });

    socket.on('trainer_received_question', (msg) => {
      if (!msg) return;
      setTrainerQuestionsByStudent((prev) => {
        const currentList = prev[msg.studentId] || [];
        if (currentList.some((m) => m.id === msg.id)) return prev;
        return { ...prev, [msg.studentId]: [...currentList, msg] };
      });
      setSelectedStudentId(msg.studentId || 'RW-STU-2026');
      if (isTrainer && msg.fromRole !== 'trainer' && !seenQuestionIdsRef.current.has(msg.id)) {
        seenQuestionIdsRef.current.add(msg.id);
        setUnreadQaCount((c) => c + 1);
        triggerQuestionToast(msg);
      }
    });

    // Update Trainer's thread immediately when Trainer sends a reply
    socket.on('trainer_reply_sent', (replyMsg) => {
      setTrainerQuestionsByStudent((prev) => {
        const currentList = prev[replyMsg.studentId] || [];
        if (currentList.some((m) => m.id === replyMsg.id)) return prev;
        return { ...prev, [replyMsg.studentId]: [...currentList, replyMsg] };
      });
    });

    socket.on('all_student_questions', (grouped) => {
      if (grouped && Object.keys(grouped).length) {
        Object.values(grouped).forEach((arr) => {
          if (Array.isArray(arr)) arr.forEach((m) => m?.id && seenQuestionIdsRef.current.add(m.id));
        });
        setTrainerQuestionsByStudent(grouped);
        if (!selectedStudentId) {
          setSelectedStudentId(Object.keys(grouped)[0]);
        }
      }
    });

    // Trainer receives real-time student join requests
    socket.on('join_requests_updated', (requests) => {
      if (Array.isArray(requests)) {
        setPendingJoinRequests(requests);
      }
    });

    // Receive live Cross-App Screen Share frame from Trainer
    socket.on('screen_frame', ({ frame }) => {
      if (frame) {
        setSharedScreenFrame(frame);
        setIsSystemScreenSharing(true);
        if (!isTrainer) {
          setMainMode('screen');
        }
      }
    });

    socket.on('screen_share_state', ({ active }) => {
      setIsSystemScreenSharing(!!active);
      if (active && !isTrainer) {
        setMainMode('screen');
      }
      if (!active) {
        setSharedScreenFrame(null);
        if (!isTrainer) {
          setMainMode((m) => (m === 'screen' ? 'video' : m));
        }
      }
    });

    // Receive live Camera Video Call frame (from Trainer OR any Student who turned on Camera!)
    socket.on('video_frame', ({ frame, senderId, senderRole, senderName }) => {
      if (!frame) return;
      const sId = senderId || (senderRole === 'trainer' ? 'RW-TRN-104' : 'RW-STU-2026');
      if (senderRole === 'trainer') {
        setRemoteVideoFrame(frame);
        setRemoteTrainerCameraOn(true);
      }
      setRemoteCameras((prev) => ({
        ...prev,
        [sId]: {
          id: sId,
          name: senderName || (senderRole === 'trainer' ? 'Prof. Neha' : 'Student'),
          role: senderRole || 'student',
          frame,
          isCameraOn: true,
          isMicOn: prev[sId]?.isMicOn ?? false,
        },
      }));
    });

    // Receive Camera / Mic toggle status (from Trainer OR any Student!)
    socket.on('media_state', ({ isMicOn: rMic, isCameraOn: rCam, senderId, senderRole, senderName }) => {
      const sId = senderId || (senderRole === 'trainer' ? 'RW-TRN-104' : 'RW-STU-2026');
      if (senderRole === 'trainer') {
        if (typeof rMic === 'boolean') setRemoteTrainerMicOn(rMic);
        if (typeof rCam === 'boolean') {
          setRemoteTrainerCameraOn(rCam);
          if (!rCam) setRemoteVideoFrame(null);
        }
      }
      setParticipantsList((prev) =>
        prev.map((p) => {
          const matches =
            (senderId && p.instituteId === senderId) ||
            (senderRole === 'trainer' && p.role === 'trainer') ||
            (senderName && p.name === senderName);
          if (!matches) return p;
          return {
            ...p,
            isMicOn: typeof rMic === 'boolean' ? rMic : p.isMicOn,
            isCameraOn: typeof rCam === 'boolean' ? rCam : p.isCameraOn,
          };
        })
      );
      setRemoteCameras((prev) => ({
        ...prev,
        [sId]: {
          ...(prev[sId] || {}),
          id: sId,
          name: senderName || prev[sId]?.name || (senderRole === 'trainer' ? 'Prof. Neha Sharma' : 'Student'),
          role: senderRole || prev[sId]?.role || 'student',
          frame: rCam === false ? null : prev[sId]?.frame || null,
          isCameraOn: typeof rCam === 'boolean' ? rCam : prev[sId]?.isCameraOn ?? false,
          isMicOn: typeof rMic === 'boolean' ? rMic : prev[sId]?.isMicOn ?? false,
        },
      }));
    });

    // Receive and play live Microphone / Internal Screen Audio Chunk sequentially without stutter or self-echo
    socket.on('audio_chunk', ({ audio, senderId }) => {
      const myId = user?.instituteId || (isTrainer ? 'RW-TRN-104' : 'RW-STU-2026');
      if (senderId && senderId === myId) return; // Prevent self-voice feedback
      if (isTrainer && (senderId === 'RW-MEDIA-AUDIO' || senderId === 'RW-SYSTEM-AUDIO')) return; // Trainer already hears media on phone
      if (audio) {
        audioQueueRef.current.push(audio);
        if (!isPlayingAudioRef.current) {
          playNextAudioChunk();
        }
      }
    });

    // Receive whiteboard grid toggle from trainer
    socket.on('whiteboard_grid', ({ showGrid: gState }) => {
      if (typeof gState === 'boolean') {
        setShowGrid(gState);
      }
    });

    // Receive raised hands list snapshot
    socket.on('raised_hands_updated', (list) => {
      if (!Array.isArray(list)) return;
      const map = {};
      list.forEach((h) => {
        if (h && h.studentId) {
          map[h.studentId] = { studentId: h.studentId, name: h.name || 'Student', raisedAt: h.raisedAt || Date.now() };
        }
      });
      setRaisedHands(map);
    });

    // Receive student hand raise update
    socket.on('student_hand_raise', ({ studentId, name, handRaised }) => {
      const sName = name || 'Student';
      setRaisedHands((prev) => {
        const copy = { ...prev };
        if (handRaised) {
          copy[studentId] = { studentId, name: sName, raisedAt: Date.now() };
        } else {
          delete copy[studentId];
        }
        return copy;
      });

      setRemoteCameras((prev) => {
        if (!prev[studentId]) {
          return {
            ...prev,
            [studentId]: {
              id: studentId,
              name: sName,
              role: 'student',
              isCameraOn: false,
              handRaised: !!handRaised,
            },
          };
        }
        return {
          ...prev,
          [studentId]: {
            ...prev[studentId],
            handRaised: !!handRaised,
          },
        };
      });

      if (isTrainer && handRaised) {
        if (handRaiseTimerRef.current) clearTimeout(handRaiseTimerRef.current);
        setHandRaiseBanner({ name: sName, id: Date.now() });
        handRaiseTimerRef.current = setTimeout(() => {
          setHandRaiseBanner(null);
        }, 8000);
      } else {
        if (handRaiseTimerRef.current) clearTimeout(handRaiseTimerRef.current);
        setHandRaiseBanner(null);
      }
    });

    // Receive whiteboard action (stroke or shape)
    socket.on('whiteboard_action', (action) => {
      actionsHistoryRef.current.push(action);
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');

      if (isTrainer) {
        renderActionOnCtx(ctx, action, 1.0);
        return;
      }

      // If sender canvas size changed/expanded, redraw full history to maintain uniform fit
      if (action.cw && action.ch) {
        const prevW = trainerCanvasDimsRef.current.w;
        const prevH = trainerCanvasDimsRef.current.h;
        if (action.cw > prevW || action.ch > prevH) {
          trainerCanvasDimsRef.current = {
            w: Math.max(prevW, action.cw),
            h: Math.max(prevH, action.ch),
          };
          redrawAllHistory(actionsHistoryRef.current);
          return;
        }
      }

      const refW = trainerCanvasDimsRef.current.w || action.cw || canvas.width;
      const refH = trainerCanvasDimsRef.current.h || action.ch || canvas.height;
      const { scale, offsetX, offsetY } = getCanvasFitTransform(
        canvas.width,
        canvas.height,
        refW,
        refH
      );

      ctx.save();
      ctx.translate(offsetX, offsetY);
      ctx.scale(scale, scale);
      renderActionOnCtx(ctx, action, scale);
      ctx.restore();
    });

    // Legacy draw line listener
    socket.on('whiteboard_draw_line', (line) => {
      const action = { tool: 'pen', ...line };
      actionsHistoryRef.current.push(action);
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');

      if (isTrainer) {
        renderActionOnCtx(ctx, action, 1.0);
      } else {
        const refW = trainerCanvasDimsRef.current.w || canvas.width;
        const refH = trainerCanvasDimsRef.current.h || canvas.height;
        const { scale, offsetX, offsetY } = getCanvasFitTransform(
          canvas.width,
          canvas.height,
          refW,
          refH
        );
        ctx.save();
        ctx.translate(offsetX, offsetY);
        ctx.scale(scale, scale);
        renderActionOnCtx(ctx, action, scale);
        ctx.restore();
      }
    });

    // Receive full history (on join or remote undo)
    socket.on('whiteboard_history', (history) => {
      if (!isTrainer || actionsHistoryRef.current.length === 0) {
        actionsHistoryRef.current = history || [];
        setCanUndo(actionsHistoryRef.current.length > 0);
        redrawAllHistory(actionsHistoryRef.current);
      }
    });

    socket.on('whiteboard_cleared', () => {
      actionsHistoryRef.current = [];
      redoStackRef.current = [];
      setCanUndo(false);
      setCanRedo(false);
      trainerCanvasDimsRef.current = { w: 0, h: 0 };
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    });

    socket.on('class_ended', () => {
      alert('The trainer has ended this live class.');
      onLeave();
    });

    socket.on('reaction_received', (reaction) => {
      addReactionToast(reaction);
    });

    return () => {
      try {
        socket.emit('leave_class', {
          roomId,
          user: {
            instituteId: user?.instituteId || (isTrainer ? 'RW-TRN-104' : 'RW-STU-2026'),
            name: user?.name || (isTrainer ? 'Prof. Neha Sharma' : 'Aarav Kumar'),
            role: user?.role || (isTrainer ? 'trainer' : 'student'),
          },
        });
      } catch (e) { }
      socket.disconnect();
    };
  }, [apiHost, roomId, user, isTrainer, renderActionOnCtx, redrawAllHistory, getCanvasFitTransform, playNextAudioChunk]);

  // Trainer fetches initial pending join requests & raised-hand queries, polling every 2s for guaranteed delivery
  useEffect(() => {
    if (!isTrainer) return;
    const fetchTrainerUpdates = async () => {
      try {
        const res = await fetch(`${apiHost}/api/sessions/${roomId}/join-requests`);
        if (res.ok) {
          const data = await res.json();
          if (data.success && Array.isArray(data.pendingRequests)) {
            setPendingJoinRequests(data.pendingRequests);
          }
        }
      } catch (e) { }

      try {
        const resH = await fetch(`${apiHost}/api/sessions/${roomId}/hand-raises`);
        if (resH.ok) {
          const dataH = await resH.json();
          if (dataH.success && Array.isArray(dataH.raisedHands)) {
            const map = {};
            dataH.raisedHands.forEach((h) => {
              if (h && h.studentId) {
                map[h.studentId] = { studentId: h.studentId, name: h.name || 'Student', raisedAt: h.raisedAt || Date.now() };
              }
            });
            setRaisedHands(map);
          }
        }
      } catch (e) { }
    };
    fetchTrainerUpdates();
    const pollTimer = setInterval(fetchTrainerUpdates, 2000);
    return () => clearInterval(pollTimer);
  }, [isTrainer, apiHost, roomId]);

  const handleLeaveClass = () => {
    if (socketRef.current) {
      try {
        socketRef.current.emit('leave_class', {
          roomId,
          user: {
            instituteId: user?.instituteId || (isTrainer ? 'RW-TRN-104' : 'RW-STU-2026'),
            name: user?.name || (isTrainer ? 'Prof. Neha Sharma' : 'Aarav Kumar'),
            role: user?.role || 'student',
          },
        });
      } catch (e) { }
    }
    onLeave();
  };

  // Pointer coordinates helper
  const getCanvasPoint = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const touch = e.touches?.[0] || e.changedTouches?.[0];
    const clientX = touch ? touch.clientX : e.clientX;
    const clientY = touch ? touch.clientY : e.clientY;
    const scaleX = rect.width > 0 ? canvas.width / rect.width : 1;
    const scaleY = rect.height > 0 ? canvas.height / rect.height : 1;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  };

  // Start Drawing (Freehand or Shape)
  const handleStartDraw = (e) => {
    // Quick double tap (within 400ms) toggles fullscreen on & off (Student/legacy view)
    if (!isTrainer) {
      const now = Date.now();
      if (now - lastTapTimeRef.current < 400) {
        lastTapTimeRef.current = 0;
        isDrawingRef.current = false;
        setIsWhiteboardFullScreen((prev) => !prev);
        return;
      }
      lastTapTimeRef.current = now;
    }

    if (redoStackRef.current.length > 0) {
      redoStackRef.current = [];
      setCanRedo(false);
    }

    const canvas = canvasRef.current;
    if (!canvas) return;

    // Ensure canvas pixel width/height matches CSS layout box
    const rect = canvas.getBoundingClientRect();
    const targetW = Math.round(rect.width);
    const targetH = Math.round(rect.height);
    if (targetW > 0 && targetH > 0 && (canvas.width !== targetW || canvas.height !== targetH)) {
      canvas.width = targetW;
      canvas.height = targetH;
      redrawAllHistory(actionsHistoryRef.current);
    }

    const pt = getCanvasPoint(e);
    isDrawingRef.current = true;
    startPosRef.current = pt;
    lastPosRef.current = pt;
    currentStrokeIdRef.current = `s-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    // Save pixel snapshot for live shape drag preview
    const ctx = canvas.getContext('2d');
    snapshotRef.current = ctx.getImageData(0, 0, canvas.width, canvas.height);

    const activeSize = wbTool === 'eraser' ? eraserSize : penSize;
    const isFreehand = wbTool === 'pen' || wbTool === 'marker' || wbTool === 'eraser';
    if (isFreehand) {
      const dotAction = {
        tool: wbTool,
        strokeId: currentStrokeIdRef.current,
        x0: pt.x,
        y0: pt.y,
        x1: pt.x + 0.1,
        y1: pt.y + 0.1,
        color: penColor,
        size: activeSize,
        cw: canvas.width,
        ch: canvas.height,
      };
      renderActionOnCtx(ctx, dotAction, 1.0);
      actionsHistoryRef.current.push(dotAction);
      setCanUndo(true);
      if (socketRef.current) {
        socketRef.current.emit('whiteboard_action', { roomId, action: dotAction });
      }
    }
  };

  // Move Drawing
  const handleDrawMove = (e) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const pt = getCanvasPoint(e);

    const isFreehand = wbTool === 'pen' || wbTool === 'marker' || wbTool === 'eraser';
    const activeSize = wbTool === 'eraser' ? eraserSize : penSize;

    if (isFreehand) {
      const action = {
        tool: wbTool,
        strokeId: currentStrokeIdRef.current,
        x0: lastPosRef.current.x,
        y0: lastPosRef.current.y,
        x1: pt.x,
        y1: pt.y,
        color: penColor,
        size: activeSize,
        cw: canvas.width,
        ch: canvas.height,
      };

      renderActionOnCtx(ctx, action, 1.0);
      actionsHistoryRef.current.push(action);
      setCanUndo(true);

      if (socketRef.current) {
        socketRef.current.emit('whiteboard_action', { roomId, action });
      }
      lastPosRef.current = pt;
    } else {
      // Shape preview: restore snapshot then draw preview shape
      if (snapshotRef.current) {
        ctx.putImageData(snapshotRef.current, 0, 0);
      }
      const previewAction = {
        tool: wbTool,
        strokeId: currentStrokeIdRef.current,
        x0: startPosRef.current.x,
        y0: startPosRef.current.y,
        x1: pt.x,
        y1: pt.y,
        color: penColor,
        size: penSize,
        cw: canvas.width,
        ch: canvas.height,
      };
      renderActionOnCtx(ctx, previewAction, 1.0);
      lastPosRef.current = pt;
    }
  };

  // End Drawing (Commit geometric shape if shape tool active)
  const handleEndDraw = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;

    const isShape =
      wbTool === 'line' || wbTool === 'arrow' || wbTool === 'rect' || wbTool === 'circle';

    if (isShape) {
      const canvas = canvasRef.current;
      if (canvas && snapshotRef.current) {
        const ctx = canvas.getContext('2d');
        ctx.putImageData(snapshotRef.current, 0, 0);

        const finalShapeAction = {
          tool: wbTool,
          strokeId: currentStrokeIdRef.current,
          x0: startPosRef.current.x,
          y0: startPosRef.current.y,
          x1: lastPosRef.current.x,
          y1: lastPosRef.current.y,
          color: penColor,
          size: penSize,
          cw: canvas.width,
          ch: canvas.height,
        };
        renderActionOnCtx(ctx, finalShapeAction, 1.0);
        actionsHistoryRef.current.push(finalShapeAction);
        setCanUndo(true);

        if (socketRef.current) {
          socketRef.current.emit('whiteboard_action', {
            roomId,
            action: finalShapeAction,
          });
        }
      }
    }
    currentStrokeIdRef.current = null;
  };

  // Undo last stroke/shape
  const handleUndoWhiteboard = () => {
    if (actionsHistoryRef.current.length === 0) return;
    const lastAction = actionsHistoryRef.current[actionsHistoryRef.current.length - 1];
    const targetStrokeId = lastAction?.strokeId;
    const poppedGroup = [];

    if (targetStrokeId) {
      while (
        actionsHistoryRef.current.length > 0 &&
        actionsHistoryRef.current[actionsHistoryRef.current.length - 1]?.strokeId === targetStrokeId
      ) {
        poppedGroup.unshift(actionsHistoryRef.current.pop());
      }
    } else {
      const single = actionsHistoryRef.current.pop();
      if (single) poppedGroup.push(single);
    }

    if (poppedGroup.length > 0) {
      redoStackRef.current.push(poppedGroup);
      setCanRedo(true);
    }
    setCanUndo(actionsHistoryRef.current.length > 0);
    redrawAllHistory(actionsHistoryRef.current);
    if (socketRef.current) {
      socketRef.current.emit('whiteboard_undo', {
        roomId,
        strokeId: targetStrokeId,
        count: poppedGroup.length,
      });
    }
  };

  // Redo last undone stroke/shape
  const handleRedoWhiteboard = () => {
    if (redoStackRef.current.length === 0) return;
    const restoredItem = redoStackRef.current.pop();
    setCanRedo(redoStackRef.current.length > 0);
    if (!restoredItem) return;
    const restoredList = Array.isArray(restoredItem) ? restoredItem : [restoredItem];
    restoredList.forEach((act) => {
      actionsHistoryRef.current.push(act);
      if (socketRef.current) {
        socketRef.current.emit('whiteboard_action', { roomId, action: act });
      }
    });
    setCanUndo(actionsHistoryRef.current.length > 0);
    redrawAllHistory(actionsHistoryRef.current);
  };

  // Clear entire whiteboard
  const handleClearWhiteboard = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    actionsHistoryRef.current = [];
    redoStackRef.current = [];
    setCanUndo(false);
    setCanRedo(false);
    trainerCanvasDimsRef.current = { w: 0, h: 0 };
    if (socketRef.current) {
      socketRef.current.emit('whiteboard_clear', { roomId });
    }
  };

  // Student Submits Question (Only reaches trainer)
  const handleSendQuestion = (e) => {
    e.preventDefault();
    if (!questionInput.trim() || !socketRef.current) return;
    socketRef.current.emit('ask_question', {
      roomId,
      text: questionInput.trim(),
    });
    setQuestionInput('');
  };

  // Trainer Replies to Specific Student
  const handleSendTrainerReply = (e) => {
    e.preventDefault();
    if (!trainerReplyInput.trim() || !socketRef.current || !selectedStudentId) return;
    socketRef.current.emit('trainer_reply', {
      roomId,
      studentId: selectedStudentId,
      text: trainerReplyInput.trim(),
    });
    setTrainerReplyInput('');
  };

  // Switch Main Area Mode
  const handleSwitchMode = (mode) => {
    // If user taps Whiteboard while already on whiteboard, toggle Fullscreen (Student/legacy view only)
    if (!isTrainer && mode === 'whiteboard' && mainMode === 'whiteboard') {
      setIsWhiteboardFullScreen((prev) => !prev);
      return;
    }
    // If user taps Screen Share while already on screen with active content, toggle Fullscreen
    if (!isTrainer && mode === 'screen' && mainMode === 'screen' && sharedScreenFrame) {
      setIsScreenShareFullScreen((prev) => !prev);
      return;
    }
    setIsScreenShareFullScreen(false);
    setIsWhiteboardFullScreen(false);
    setMainMode(mode);
    if (isTrainer && socketRef.current) {
      socketRef.current.emit('switch_mode', { roomId, mode });
    }
  };

  // =========================================================================
  // 1. REAL CAMERA VIDEO CALL (Hardware getUserMedia + Live Socket Frame Relay)
  // =========================================================================
  const attachStreamToVideos = useCallback((stream) => {
    if (localVideoRef.current && stream) {
      localVideoRef.current.srcObject = stream;
      localVideoRef.current.play().catch(() => { });
    }
    if (pipVideoRef.current && stream) {
      pipVideoRef.current.srcObject = stream;
      pipVideoRef.current.play().catch(() => { });
    }
    if (expandedVideoRef.current && stream) {
      expandedVideoRef.current.srcObject = stream;
      expandedVideoRef.current.play().catch(() => { });
    }
  }, []);

  // Callback ref so swapping between PiP and full-screen attaches the active MediaStream immediately
  const bindPipVideoRef = useCallback((node) => {
    pipVideoRef.current = node;
    if (node && cameraStreamRef.current && node.srcObject !== cameraStreamRef.current) {
      node.srcObject = cameraStreamRef.current;
      node.play().catch(() => { });
    }
  }, []);

  useEffect(() => {
    if (isCameraOn && cameraStreamRef.current) {
      attachStreamToVideos(cameraStreamRef.current);
    }
  }, [isCameraOn, mainMode, activeTab, pipMinimized, expandedTileId, attachStreamToVideos]);

  const myInstituteId = user?.instituteId || (isTrainer ? 'RW-TRN-104' : 'RW-STU-2026');
  const savedTrainerProfile = React.useMemo(() => {
    try {
      const raw = localStorage.getItem('rizeworld_trainer_profile');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }, []);

  const normalizeAvatarPath = (url, fallback) => {
    if (!url || typeof url !== 'string') return fallback;
    if (url.startsWith('/assets/')) return `.${url}`;
    return url;
  };

  const myDisplayName =
    (isTrainer && savedTrainerProfile?.name) ||
    user?.name ||
    (isTrainer ? 'Prof. Neha Sharma' : 'Aarav Kumar');

  const myAvatarUrl = React.useMemo(() => {
    if (isTrainer) {
      return normalizeAvatarPath(
        savedTrainerProfile?.avatarUrl || user?.avatarUrl || user?.avatar,
        './assets/trainer_avatar.jpg'
      );
    }
    try {
      const saved =
        localStorage.getItem(`rizeworld_student_avatar_${myInstituteId}`) ||
        localStorage.getItem('rizeworld_student_avatar_default');
      return normalizeAvatarPath(
        saved || user?.avatarUrl || user?.avatar,
        './assets/avatar_boy.png'
      );
    } catch {
      return './assets/avatar_boy.png';
    }
  }, [isTrainer, savedTrainerProfile, user, myInstituteId]);

  const resolvedTrainerName =
    (isTrainer ? myDisplayName : null) ||
    session?.trainerName ||
    'Prof. Neha Sharma';
  const resolvedTrainerAvatar = normalizeAvatarPath(
    (isTrainer ? myAvatarUrl : null) ||
      savedTrainerProfile?.avatarUrl ||
      session?.trainerAvatar,
    './assets/trainer_avatar.jpg'
  );

  const handleSendReaction = useCallback(
    (emoji) => {
      const id = `react-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const reaction = {
        id,
        emoji,
        senderName: myDisplayName,
        senderRole: user?.role || (isTrainer ? 'trainer' : 'student'),
        senderId: myInstituteId,
      };
      addReactionToast(reaction);
      if (socketRef.current) {
        socketRef.current.emit('send_reaction', { roomId, ...reaction });
      }
    },
    [addReactionToast, myDisplayName, user, isTrainer, myInstituteId, roomId]
  );

  // Active student cameras: merged list of real socket remote cameras + simulated students
  const activeStudentCameras = React.useMemo(() => {
    const realList = Object.values(remoteCameras).filter(
      (cam) => cam.role === 'student' && (cam.isCameraOn || cam.handRaised) && cam.id !== myInstituteId
    );
    const realIds = new Set(realList.map((c) => c.id));
    const simList = simulatedStudents.filter((s) => !realIds.has(s.id) && s.id !== myInstituteId);
    return [...realList, ...simList];
  }, [remoteCameras, simulatedStudents, myInstituteId]);

  // Periodic simulated speaking toggle to make classroom feel lively
  useEffect(() => {
    const timer = setInterval(() => {
      setSimulatedStudents((prev) => {
        if (!prev.length) return prev;
        const randomIdx = Math.floor(Math.random() * prev.length);
        return prev.map((s, idx) => ({
          ...s,
          isSpeaking: idx === randomIdx ? !s.isSpeaking : false,
          isMicOn: idx === randomIdx ? true : s.isMicOn,
        }));
      });
    }, 5500);
    return () => clearInterval(timer);
  }, []);

  // Add a test student to simulate dynamic scaling
  const handleAddTestStudent = useCallback(() => {
    setSimulatedStudents((prev) => {
      const nextIdx = prev.length;
      const extra = EXTRA_TEST_STUDENTS[nextIdx % EXTRA_TEST_STUDENTS.length];
      const newId = `RW-STU-${2031 + nextIdx}`;
      const newStudent = {
        id: newId,
        name: extra.name,
        role: 'student',
        avatar: extra.avatar,
        initials: extra.initials,
        isCameraOn: true,
        isMicOn: Math.random() > 0.5,
        isSpeaking: false,
        handRaised: Math.random() > 0.6,
      };
      addClassAlert({
        type: 'info',
        message: `${newStudent.name} joined the live class!`,
      });
      setParticipantCount((c) => c + 1);
      setParticipantsList((list) => [
        ...list,
        {
          instituteId: newId,
          name: newStudent.name,
          role: 'student',
          online: true,
          isCameraOn: true,
          isMicOn: newStudent.isMicOn,
          handRaised: newStudent.handRaised,
        },
      ]);
      return [...prev, newStudent];
    });
  }, []);

  const handleToggleHandRaise = () => {
    const nextState = !isHandRaised;
    setIsHandRaised(nextState);
    if (socketRef.current) {
      socketRef.current.emit('student_hand_raise', {
        roomId,
        studentId: myInstituteId,
        name: myDisplayName,
        handRaised: nextState,
      });
    }

    fetch(`${apiHost}/api/sessions/${roomId}/hand-raise`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: myInstituteId,
        name: myDisplayName,
        handRaised: nextState,
      }),
    }).catch(() => {});
  };

  const handleClearSingleHandRaise = async (studentId) => {
    const existing = raisedHands[studentId];
    setRaisedHands((prev) => {
      const next = { ...prev };
      delete next[studentId];
      return next;
    });
    if (socketRef.current) {
      socketRef.current.emit('student_hand_raise', {
        roomId,
        studentId,
        name: existing?.name || 'Student',
        handRaised: false,
      });
    }
    try {
      await fetch(`${apiHost}/api/sessions/${roomId}/hand-raise`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentId, name: existing?.name || 'Student', handRaised: false }),
      });
    } catch (e) {}
  };

  const handleAcknowledgeRaisedHands = async () => {
    const currentList = Object.values(raisedHands);
    setRaisedHands({});
    for (const h of currentList) {
      if (socketRef.current) {
        socketRef.current.emit('student_hand_raise', {
          roomId,
          studentId: h.studentId,
          name: h.name,
          handRaised: false,
        });
      }
      try {
        await fetch(`${apiHost}/api/sessions/${roomId}/hand-raise`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ studentId: h.studentId, name: h.name, handRaised: false }),
        });
      } catch (e) {}
    }
  };

  const stopCameraStream = useCallback(() => {
    if (videoIntervalRef.current) {
      clearInterval(videoIntervalRef.current);
      videoIntervalRef.current = null;
    }
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current = null;
    }
    if (hiddenCamVideoRef.current) {
      hiddenCamVideoRef.current.srcObject = null;
      hiddenCamVideoRef.current = null;
    }
    setIsCameraOn(false);
    setExpandedTileId((curr) => (curr === myInstituteId ? null : curr));
    if (socketRef.current) {
      socketRef.current.emit('media_state', {
        roomId,
        isMicOn,
        isCameraOn: false,
        senderId: myInstituteId,
        senderRole: user?.role || 'student',
        senderName: myDisplayName,
      });
    }
  }, [roomId, isMicOn, user, myInstituteId, myDisplayName]);

  const startCameraStream = useCallback(
    async (facing = cameraFacing) => {
      try {
        if (window.AndroidNative?.ensurePermissions) {
          window.AndroidNative.ensurePermissions();
        }
        if (cameraStreamRef.current) {
          cameraStreamRef.current.getTracks().forEach((t) => t.stop());
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: facing,
            width: { ideal: 960 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        cameraStreamRef.current = stream;
        setIsCameraOn(true);
        setMediaStatusMsg('Your Camera is ON (Tap expand on PiP to view full screen)');
        setTimeout(() => setMediaStatusMsg(''), 3000);

        const bgVid = document.createElement('video');
        bgVid.muted = true;
        bgVid.playsInline = true;
        bgVid.srcObject = stream;
        bgVid.play().catch(() => { });
        hiddenCamVideoRef.current = bgVid;

        setTimeout(() => attachStreamToVideos(stream), 80);

        if (socketRef.current) {
          socketRef.current.emit('media_state', {
            roomId,
            isMicOn,
            isCameraOn: true,
            senderId: myInstituteId,
            senderRole: user?.role || 'student',
            senderName: myDisplayName,
          });
        }

        // Preserve natural camera aspect ratio so faces/screens never stretch or clip
        const offCanvas = document.createElement('canvas');
        offCanvas.width = 480;
        offCanvas.height = 360;
        const offCtx = offCanvas.getContext('2d');

        if (videoIntervalRef.current) clearInterval(videoIntervalRef.current);
        videoIntervalRef.current = setInterval(() => {
          const vid =
            localVideoRef.current || pipVideoRef.current || expandedVideoRef.current || hiddenCamVideoRef.current;
          if (vid && vid.readyState >= 2 && socketRef.current) {
            const vw = vid.videoWidth || 480;
            const vh = vid.videoHeight || 360;
            const scale = 480 / Math.max(vw, vh);
            const tw = Math.max(160, Math.round(vw * scale));
            const th = Math.max(160, Math.round(vh * scale));
            if (offCanvas.width !== tw || offCanvas.height !== th) {
              offCanvas.width = tw;
              offCanvas.height = th;
            }
            offCtx.drawImage(vid, 0, 0, tw, th);
            const jpegData = offCanvas.toDataURL('image/jpeg', 0.68);
            socketRef.current.emit('video_frame', {
              roomId,
              frame: jpegData,
              senderId: myInstituteId,
              senderRole: user?.role || 'student',
              senderName: myDisplayName,
            });
          }
        }, 240);
      } catch (err) {
        setMediaStatusMsg('Allow Camera permission in Android Settings to stream video.');
        setTimeout(() => setMediaStatusMsg(''), 4000);
      }
    },
    [cameraFacing, attachStreamToVideos, roomId, isMicOn, user, myInstituteId, myDisplayName]
  );

  const handleToggleCamera = () => {
    if (isCameraOn) {
      stopCameraStream();
    } else {
      startCameraStream(cameraFacing);
    }
  };

  const handleFlipCamera = () => {
    const nextFacing = cameraFacing === 'user' ? 'environment' : 'user';
    setCameraFacing(nextFacing);
    if (isCameraOn) {
      startCameraStream(nextFacing);
    }
  };

  // =========================================================================
  // 2. REAL MICROPHONE AUDIO CALL (getUserMedia + Live Level Meter + Audio Relay)
  // =========================================================================
  const stopMicStream = useCallback(() => {
    if (micAnimFrameRef.current) {
      cancelAnimationFrame(micAnimFrameRef.current);
      micAnimFrameRef.current = null;
    }
    if (mediaRecorderRef.current) {
      try {
        if (mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      } catch (e) { }
      mediaRecorderRef.current = null;
    }
    if (audioContextRef.current) {
      try {
        audioContextRef.current.close();
      } catch (e) { }
      audioContextRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    setIsMicOn(false);
    setMicVolume(0);
    if (socketRef.current) {
      socketRef.current.emit('media_state', {
        roomId,
        isMicOn: false,
        isCameraOn,
        senderId: myInstituteId,
        senderRole: user?.role || (isTrainer ? 'trainer' : 'student'),
        senderName: myDisplayName,
      });
    }
  }, [roomId, isCameraOn, user, isTrainer, myInstituteId, myDisplayName]);

  const handleToggleMic = async () => {
    if (isMicOn) {
      stopMicStream();
      return;
    }

    try {
      if (window.AndroidNative?.ensurePermissions) {
        window.AndroidNative.ensurePermissions();
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });

      micStreamRef.current = stream;
      setIsMicOn(true);

      if (socketRef.current) {
        socketRef.current.emit('media_state', {
          roomId,
          isMicOn: true,
          isCameraOn,
          senderId: myInstituteId,
          senderRole: user?.role || (isTrainer ? 'trainer' : 'student'),
          senderName: myDisplayName,
        });
      }

      // Live Voice Volume Equalizer Meter via Web Audio API
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        const audioCtx = new AudioCtx();
        audioContextRef.current = audioCtx;
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        const dataArray = new Uint8Array(analyser.frequencyBinCount);

        const updateMeter = () => {
          if (!micStreamRef.current) return;
          analyser.getByteFrequencyData(dataArray);
          let sum = 0;
          for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
          const avg = sum / dataArray.length;
          setMicVolume(Math.min(100, Math.round(avg * 1.8)));
          micAnimFrameRef.current = requestAnimationFrame(updateMeter);
        };
        updateMeter();
      }

      // Stream live audio chunks over Socket.IO to all participants with zero gap
      if (typeof window.MediaRecorder !== 'undefined') {
        const getSupportedAudioMime = () => {
          const candidates = [
            'audio/webm;codecs=opus',
            'audio/webm',
            'audio/ogg;codecs=opus',
            'audio/mp4',
          ];
          for (const c of candidates) {
            if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(c)) return c;
          }
          return '';
        };
        const preferredMime = getSupportedAudioMime();
        const recOptions = preferredMime ? { mimeType: preferredMime } : {};

        const startSegmentRecorder = () => {
          if (!micStreamRef.current) return;
          try {
            const recorder = new MediaRecorder(micStreamRef.current, recOptions);
            mediaRecorderRef.current = recorder;
            const chunks = [];
            recorder.ondataavailable = (ev) => {
              if (ev.data && ev.data.size > 0) chunks.push(ev.data);
            };
            recorder.onstop = () => {
              // Immediately start next recorder segment for seamless continuity
              if (micStreamRef.current) {
                startSegmentRecorder();
              }
              if (chunks.length > 0 && socketRef.current) {
                const blob = new Blob(chunks, { type: recorder.mimeType || preferredMime || 'audio/webm' });
                const reader = new FileReader();
                reader.onloadend = () => {
                  if (reader.result && socketRef.current) {
                    socketRef.current.emit('audio_chunk', {
                      roomId,
                      audio: reader.result,
                      senderId: user?.instituteId || (isTrainer ? 'RW-TRN-104' : 'RW-STU-2026'),
                    });
                  }
                };
                reader.readAsDataURL(blob);
              }
            };
            recorder.start();
            setTimeout(() => {
              if (recorder.state === 'recording') {
                recorder.stop();
              }
            }, 900);
          } catch (e) {
            // fallback if mimeType unsupported
          }
        };
        startSegmentRecorder();
      }
    } catch (err) {
      setMediaStatusMsg('Allow Microphone permission in Android Settings to speak.');
      setTimeout(() => setMediaStatusMsg(''), 4000);
    }
  };

  // =========================================================================
  // 3. CROSS-APP SYSTEM SCREEN SHARE (Android MediaProjection + DisplayMedia + File Share)
  // =========================================================================
  useEffect(() => {
    // Receive real-time frames from Android Native MediaProjection (even when user switches to other apps/files!)
    window.onNativeScreenFrame = (base64Jpeg) => {
      setSharedScreenFrame(base64Jpeg);
      setIsSystemScreenSharing(true);
      if (socketRef.current) {
        socketRef.current.emit('screen_frame', {
          roomId,
          frame: base64Jpeg,
        });
      }
    };

    window.onNativeScreenShareState = (active) => {
      setIsSystemScreenSharing(!!active);
      if (!active) {
        setSharedScreenFrame(null);
      }
      if (socketRef.current) {
        socketRef.current.emit('screen_share_state', {
          roomId,
          active: !!active,
        });
      }
    };

    return () => {
      delete window.onNativeScreenFrame;
      delete window.onNativeScreenShareState;
    };
  }, [roomId]);

  // Poll /api/sessions/:roomId/screen-frame every 900ms so Students ALWAYS receive frames
  // uploaded directly by the Trainer's native Android Background Foreground Service!
  useEffect(() => {
    let failCount = 0;
    const timer = setInterval(async () => {
      const controller = new AbortController();
      const abortTimer = setTimeout(() => controller.abort(), 1800);
      try {
        const res = await fetch(`${apiHost}/api/sessions/${roomId}/screen-frame`, {
          signal: controller.signal,
        });
        const data = await res.json();
        failCount = 0;
        if (data && data.active && data.frame) {
          setSharedScreenFrame(data.frame);
          setIsSystemScreenSharing(true);
          if (!isTrainer) {
            setMainMode('screen');
          }
        } else if (data && data.active === false && isSystemScreenSharing && !isTrainer) {
          setIsSystemScreenSharing(false);
          setSharedScreenFrame(null);
          setMainMode((m) => (m === 'screen' ? 'video' : m));
        }
      } catch (e) {
        failCount += 1;
        if (failCount >= 3) {
          failCount = 0;
          resolveWorkingApiBase().then((host) => {
            if (host && host !== apiHost) setApiHost(host);
          });
        }
      } finally {
        clearTimeout(abortTimer);
      }
    }, 900);
    return () => clearInterval(timer);
  }, [apiHost, roomId, isSystemScreenSharing, isTrainer]);

  const handleToggleSystemScreenShare = async () => {
    if (isSystemScreenSharing) {
      // Stop native Android or browser screen share
      if (window.AndroidNative?.stopSystemScreenShare) {
        window.AndroidNative.stopSystemScreenShare();
      }
      if (screenVideoIntervalRef.current) {
        clearInterval(screenVideoIntervalRef.current);
        screenVideoIntervalRef.current = null;
      }
      if (displayStreamRef.current) {
        displayStreamRef.current.getTracks().forEach((t) => t.stop());
        displayStreamRef.current = null;
      }
      setIsSystemScreenSharing(false);
      setSharedScreenFrame(null);
      setUploadedFileName('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (socketRef.current) {
        socketRef.current.emit('screen_share_state', { roomId, active: false });
      }
      handleSwitchMode('video');
      return;
    }

    // 1. Inside Android APK: Use Native Android Foreground Service MediaProjection
    // Automatically minimizes app to background so Trainer can open ANY app or file on their phone!
    if (window.AndroidNative?.startSystemScreenShareWithConfig) {
      handleSwitchMode('screen');
      window.AndroidNative.startSystemScreenShareWithConfig(apiHost, roomId, true);
      setMediaStatusMsg(
        'Tap "Start Now" — App will minimize to background & stream whatever you open on your phone!'
      );
      setTimeout(() => setMediaStatusMsg(''), 5500);
      return;
    }
    if (window.AndroidNative?.startSystemScreenShare) {
      handleSwitchMode('screen');
      window.AndroidNative.startSystemScreenShare();
      return;
    }

    // 2. Desktop / Web Browser: Use navigator.mediaDevices.getDisplayMedia
    if (navigator.mediaDevices?.getDisplayMedia) {
      try {
        const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
        displayStreamRef.current = stream;
        handleSwitchMode('screen');
        setIsSystemScreenSharing(true);

        const vid = document.createElement('video');
        vid.srcObject = stream;
        vid.muted = true;
        vid.play();

        const offCanvas = document.createElement('canvas');
        offCanvas.width = 480;
        offCanvas.height = 640;
        const offCtx = offCanvas.getContext('2d');

        screenVideoIntervalRef.current = setInterval(() => {
          if (vid.readyState >= 2) {
            offCtx.drawImage(vid, 0, 0, offCanvas.width, offCanvas.height);
            const frame = offCanvas.toDataURL('image/jpeg', 0.6);
            setSharedScreenFrame(frame);
            if (socketRef.current) {
              socketRef.current.emit('screen_frame', { roomId, frame });
            }
          }
        }, 280);

        stream.getVideoTracks()[0].onended = () => {
          clearInterval(screenVideoIntervalRef.current);
          setIsSystemScreenSharing(false);
          setSharedScreenFrame(null);
        };
      } catch (e) {
        setMediaStatusMsg('Screen share cancelled.');
        setTimeout(() => setMediaStatusMsg(''), 3000);
      }
      return;
    }

    // 3. Fallback on mobile browser: open File / Image / Document picker
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  // Share any Image / Slide / Screenshot file from phone storage
  const handleShareFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        handleSwitchMode('screen');
        setUploadedFileName(file.name);
        setSharedScreenFrame(reader.result);
        setIsSystemScreenSharing(true);
        if (socketRef.current) {
          socketRef.current.emit('screen_frame', {
            roomId,
            frame: reader.result,
          });
        }
        setMediaStatusMsg(`Presenting file: ${file.name}`);
        setTimeout(() => setMediaStatusMsg(''), 3500);
      }
    };
    reader.readAsDataURL(file);
  };

  // Close / Remove uploaded file and return to stage standby
  const handleClearSharedFile = () => {
    setSharedScreenFrame(null);
    setIsSystemScreenSharing(false);
    setUploadedFileName('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    if (socketRef.current) {
      socketRef.current.emit('screen_share_state', { roomId, active: false });
    }
    setMediaStatusMsg('Document closed. Returned to stage.');
    setTimeout(() => setMediaStatusMsg(''), 2500);
  };

  // Cleanup camera, mic, and screen streams on unmount
  useEffect(() => {
    return () => {
      if (videoIntervalRef.current) clearInterval(videoIntervalRef.current);
      if (screenVideoIntervalRef.current) clearInterval(screenVideoIntervalRef.current);
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (window.AndroidNative?.stopSystemScreenShare) {
        window.AndroidNative.stopSystemScreenShare();
      }
    };
  }, []);

  // Trainer Accepts or Rejects a Student's Join Request
  const handleTrainerRespondJoin = async (studentReq, approved) => {
    // Remove from local pending list immediately
    setPendingJoinRequests((prev) =>
      prev.filter((r) => r.instituteId !== studentReq.instituteId)
    );

    if (approved) {
      setParticipantCount((c) => c + 1);
      setAdmissionToast(`Accepted ${studentReq.name} (${studentReq.instituteId}) into Live Class`);
    } else {
      setAdmissionToast(`Declined ${studentReq.name}'s join request`);
    }
    setTimeout(() => setAdmissionToast(''), 3500);

    // Emit over Socket.IO to admit the waiting student immediately
    if (socketRef.current) {
      socketRef.current.emit('trainer_respond_join', {
        roomId,
        studentId: studentReq.instituteId,
        approved,
      });
    }

    // Also update REST endpoint for polling fallback
    try {
      await fetch(`${apiHost}/api/sessions/${roomId}/respond-join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: studentReq.instituteId,
          approved,
        }),
      });
    } catch (e) {
      // socket already dispatched
    }
  };

  // Helper to simulate incoming student join request for single-emulator testing
  const handleSimulateStudentJoinRequest = () => {
    const demoStudents = [
      { instituteId: 'RW-STU-2026', name: 'Aarav Kumar', batch: 'AI & Digital Marketing' },
      { instituteId: 'RW-STU-2027', name: 'Priya Sharma', batch: 'AI & Digital Marketing' },
      { instituteId: 'RW-STU-2031', name: 'Rohan Mehta', batch: 'AI & Digital Marketing' },
    ];
    const nextStudent =
      demoStudents.find(
        (d) => !pendingJoinRequests.some((p) => p.instituteId === d.instituteId)
      ) || demoStudents[0];

    if (socketRef.current) {
      socketRef.current.emit('request_join_class', {
        roomId,
        student: nextStudent,
      });
    }
    setPendingJoinRequests((prev) => {
      if (prev.some((p) => p.instituteId === nextStudent.instituteId)) return prev;
      return [...prev, { ...nextStudent, requestedAt: 'Just now' }];
    });
  };

  // End Class Session (Trainer only)
  const handleEndClass = () => {
    if (window.confirm('Are you sure you want to end this live class for all students?')) {
      if (socketRef.current) {
        socketRef.current.emit('end_class', { roomId });
      }
      onLeave();
    }
  };

  if (isTrainer) {
    return (
      <TrainerMeetStudio
        user={{ ...user, name: myDisplayName, avatarUrl: myAvatarUrl }}
        roomId={roomId}
        classTitle={session?.title || 'AI Prompt Engineering & Meta Ads Scaling'}
        batchName={batchName}
        myAvatar={myAvatarUrl}
        apiHost={apiHost}
        participantCount={participantCount}
        participantsList={participantsList}
        pendingJoinRequests={pendingJoinRequests}
        admissionToast={admissionToast}
        setAdmissionToast={setAdmissionToast}
        mediaStatusMsg={mediaStatusMsg}
        setMediaStatusMsg={setMediaStatusMsg}
        raisedHands={raisedHands}
        isMicOn={isMicOn}
        isCameraOn={isCameraOn}
        isSystemScreenSharing={isSystemScreenSharing}
        sharedScreenFrame={sharedScreenFrame}
        uploadedFileName={uploadedFileName}
        activeStudentCameras={activeStudentCameras}
        localVideoRef={localVideoRef}
        pipVideoRef={pipVideoRef}
        bindPipVideoRef={bindPipVideoRef}
        cameraFacing={cameraFacing}
        fileInputRef={fileInputRef}
        canvasRef={canvasRef}
        wbTool={wbTool}
        setWbTool={setWbTool}
        penColor={penColor}
        setPenColor={setPenColor}
        penSize={penSize}
        setPenSize={setPenSize}
        eraserSize={eraserSize}
        setEraserSize={setEraserSize}
        showGrid={showGrid}
        setShowGrid={setShowGrid}
        trainerQuestionsByStudent={trainerQuestionsByStudent}
        selectedStudentId={selectedStudentId}
        setSelectedStudentId={setSelectedStudentId}
        trainerReplyInput={trainerReplyInput}
        setTrainerReplyInput={setTrainerReplyInput}
        onSendTrainerReply={handleSendTrainerReply}
        onToggleMic={handleToggleMic}
        onToggleCamera={handleToggleCamera}
        onFlipCamera={handleFlipCamera}
        onToggleScreenShare={handleToggleSystemScreenShare}
        onClearSharedFile={handleClearSharedFile}
        onRespondJoin={handleTrainerRespondJoin}
        onSwitchMode={handleSwitchMode}
        onEndClass={handleEndClass}
        onBack={handleLeaveClass}
        onStartDraw={handleStartDraw}
        onDrawMove={handleDrawMove}
        onEndDraw={handleEndDraw}
        onUndoWhiteboard={handleUndoWhiteboard}
        onRedoWhiteboard={handleRedoWhiteboard}
        onClearWhiteboard={handleClearWhiteboard}
        onClearSingleHandRaise={handleClearSingleHandRaise}
        canUndo={canUndo}
        canRedo={canRedo}
        mainMode={mainMode}
        activeReactions={activeReactions}
        onSendReaction={handleSendReaction}
        incomingQuestionToast={incomingQuestionToast}
        onDismissQuestionToast={() => setIncomingQuestionToast(null)}
        unreadQaCount={unreadQaCount}
        onClearUnreadQa={() => setUnreadQaCount(0)}
        initialOpenQa={Boolean(session?.openQaTab)}
      />
    );
  }

  return (
    <StudentMeetView
      user={{ ...user, name: myDisplayName, avatarUrl: myAvatarUrl }}
      roomId={roomId}
      classTitle={session?.title || 'AI Prompt Engineering & Meta Ads Scaling'}
      batchName={batchName}
      trainerName={resolvedTrainerName}
      trainerAvatar={resolvedTrainerAvatar}
      myAvatar={myAvatarUrl}
      participantCount={participantCount}
      participantsList={participantsList}
      isMicOn={isMicOn}
      isCameraOn={isCameraOn}
      isHandRaised={isHandRaised}
      mainMode={mainMode}
      setMainMode={setMainMode}
      sharedScreenFrame={sharedScreenFrame}
      remoteVideoFrame={remoteVideoFrame}
      remoteTrainerCameraOn={remoteTrainerCameraOn}
      remoteTrainerMicOn={remoteTrainerMicOn}
      activeStudentCameras={activeStudentCameras}
      pipVideoRef={pipVideoRef}
      bindPipVideoRef={bindPipVideoRef}
      cameraFacing={cameraFacing}
      canvasRef={canvasRef}
      onRedrawHistory={() => redrawAllHistory(actionsHistoryRef.current)}
      messages={messages}
      questionInput={questionInput}
      setQuestionInput={setQuestionInput}
      onSendQuestion={handleSendQuestion}
      onToggleMic={handleToggleMic}
      onToggleCamera={handleToggleCamera}
      onToggleHandRaise={handleToggleHandRaise}
      onLeave={handleLeaveClass}
      mediaStatusMsg={mediaStatusMsg}
      setMediaStatusMsg={setMediaStatusMsg}
      activeReactions={activeReactions}
      onSendReaction={handleSendReaction}
      incomingReplyToast={incomingReplyToast}
      onDismissReplyToast={() => setIncomingReplyToast(null)}
    />
  );

  return (
    <div
      className="flex-1 flex flex-col justify-between bg-[#F7F8FA] text-slate-900 h-full overflow-hidden select-none relative"
      style={{ fontFamily: "'Poppins', 'Plus Jakarta Sans', sans-serif" }}
    >
      {/* 1. TOP HEADER BAR: "LIVE" Red Badge, Title, Live Student Counter & Tabs */}
      {!isAnyFullScreen && (
        <div className="bg-white/95 backdrop-blur-md px-3.5 py-2.5 border-b border-slate-200/80 flex items-center justify-between shrink-0 z-30 shadow-xs gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex flex-col min-w-0">
              <span className="text-xs text-slate-800 font-black truncate max-w-[130px] sm:max-w-[220px]" title={session?.title || 'AI Prompt Engineering & Meta Ads Scaling'}>
                {session?.title || 'AI Prompt Engineering & Meta Ads Scaling'}
              </span>
              <span className="text-[10px] text-slate-500 font-bold truncate max-w-[130px]">
                {session?.batch || batchName || 'AI & Digital Marketing'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Screen Switcher (Stage vs Ask Trainer) */}
            <div className="flex p-0.5 rounded-xl bg-slate-100 border border-slate-200/60 text-[10px] font-bold">
              <button
                type="button"
                onClick={() => setActiveTab('stage')}
                className={`px-2.5 py-1 rounded-lg transition font-black cursor-pointer ${activeTab === 'stage' ? 'bg-[#2F80ED] text-white shadow-xs' : 'text-slate-500 hover:text-slate-800'
                  }`}
              >
                Main Area
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('ask_trainer')}
                className={`px-2.5 py-1 rounded-lg transition flex items-center gap-1 font-black cursor-pointer ${activeTab === 'ask_trainer' ? 'bg-[#2F80ED] text-white shadow-xs' : 'text-slate-500 hover:text-slate-800'
                  }`}
              >
                <span>Ask Trainer</span>
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Real-time Join / Leave / Hand Floating Toast Notifications */}
      {classAlerts.length > 0 && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-50 pointer-events-none flex flex-col items-center gap-1.5 w-full max-w-sm px-4">
          {classAlerts.map((alert) => {
            const isHand = alert.type === 'hand';
            if (isHand) {
              return (
                <div
                  key={alert.id}
                  className="w-12 h-12 rounded-full bg-amber-500 text-white shadow-xl shadow-amber-500/40 flex items-center justify-center text-2xl animate-bounce border-2 border-white"
                >
                  <span>✋</span>
                </div>
              );
            }
            const isJoin = alert.type === 'join';
            const isLeave = alert.type === 'leave';

            return (
              <div
                key={alert.id}
                className={`px-4 py-2 rounded-2xl shadow-xl border backdrop-blur-md text-xs font-black flex items-center gap-2.5 transition-all animate-bounce-in ${isJoin
                  ? 'bg-slate-900/95 text-white border-emerald-500/50 shadow-emerald-950/30'
                  : isLeave
                    ? 'bg-slate-900/95 text-white border-rose-500/50 shadow-rose-950/30'
                    : 'bg-slate-900/95 text-blue-200 border-blue-500/50 shadow-blue-950/30'
                  }`}
              >
                <div
                  className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${isJoin
                    ? 'bg-emerald-500/20 text-emerald-400'
                    : isLeave
                      ? 'bg-rose-500/20 text-rose-400'
                      : 'bg-blue-500/20 text-blue-400'
                    }`}
                >
                  <span className="text-xs">
                    {isJoin ? '👋' : isLeave ? '🚪' : 'ℹ️'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-xs truncate">
                  {alert.message ? (
                    <span className="font-extrabold">{alert.message}</span>
                  ) : (
                    <>
                      <span className="font-extrabold text-white">{alert.name}</span>
                      <span
                        className={
                          isJoin ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'
                        }
                      >
                        {isJoin ? 'joined the class' : 'left the class'}
                      </span>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Persistent Trainer Hand Raise Query Notification Bar (Shown ONLY on Trainer Side) */}
      {isTrainer && Object.keys(raisedHands).length > 0 && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-[60] flex flex-col items-center gap-2 w-[94%] max-w-md animate-bounce-in">
          <div className="px-4 py-2 rounded-full bg-slate-900/95 text-white border border-amber-400/60 shadow-xl flex items-center gap-2.5 backdrop-blur-md">
            <span className="w-6 h-6 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center text-sm shrink-0 animate-bounce">
              ✋
            </span>
            <span className="text-xs font-black tracking-tight text-white whitespace-nowrap">
              {Object.values(raisedHands).map((h) => h.name).join(', ')} (Query)
            </span>
            <button
              type="button"
              onClick={() => {
                const first = Object.values(raisedHands)[0];
                if (first?.studentId) setSelectedStudentId(first.studentId);
                setActiveTab('ask_trainer');
              }}
              className="px-2.5 py-1 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black hover:bg-amber-300 transition active:scale-95 cursor-pointer"
            >
              Reply
            </button>
            <button
              type="button"
              onClick={handleAcknowledgeRaisedHands}
              className="px-2 py-1 rounded-full bg-slate-700 text-white text-[10px] font-bold hover:bg-slate-600 transition active:scale-95 cursor-pointer"
            >
              OK
            </button>
          </div>
        </div>
      )}

      {/* 2. BODY CONTENT AREA */}
      <div className="flex-1 flex flex-col overflow-hidden relative">
        {/* ===================================================================== */}
        {/* TRAINER LIVE ADMISSION POPUP: Incoming Student Join Requests          */}
        {/* ===================================================================== */}
        {isTrainer && pendingJoinRequests.length > 0 && (
          <div className="mx-3 mt-2.5 p-3.5 rounded-2xl bg-white border border-blue-200/80 shadow-lg z-30 space-y-2 text-slate-900 animate-fade-in">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#2F80ED] animate-ping" />
                <span className="text-xs font-black text-slate-900">
                  Student Join Request ({pendingJoinRequests.length})
                </span>
              </div>
              <span className="text-[10px] font-semibold text-slate-400">Waiting to enter class</span>
            </div>

            <div className="space-y-2 max-h-36 overflow-y-auto">
              {pendingJoinRequests.map((req) => (
                <div
                  key={req.instituteId}
                  className="bg-slate-50 border border-slate-200/70 rounded-xl p-2.5 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-[#2F80ED] text-white flex items-center justify-center font-bold text-xs shrink-0">
                      {req.name
                        .split(' ')
                        .map((n) => n[0])
                        .join('')
                        .slice(0, 2)}
                    </div>
                    <div>
                      <div className="text-xs font-black text-slate-900 leading-tight">
                        {req.name}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        ID: <span className="text-slate-800 font-bold">{req.instituteId}</span> •{' '}
                        {req.batch}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleTrainerRespondJoin(req, false)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-200 hover:bg-rose-100 text-slate-700 hover:text-rose-700 text-[11px] font-bold transition flex items-center gap-1 cursor-pointer"
                    >
                      <FiX size={12} />
                      <span>Decline</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTrainerRespondJoin(req, true)}
                      className="px-3 py-1.5 rounded-lg bg-[#2F80ED] hover:bg-blue-600 text-white text-[11px] font-bold shadow-xs transition flex items-center gap-1 cursor-pointer"
                    >
                      <FiCheck size={12} />
                      <span>Accept</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Trainer Admission Confirmation Toast */}
        {isTrainer && admissionToast && (
          <div className="mx-3 mt-2 px-3.5 py-2 rounded-xl bg-[#2E7D32] text-white text-xs font-semibold flex items-center justify-between shadow-lg z-30">
            <div className="flex items-center gap-2">
              <FiCheckCircle size={14} className="shrink-0" />
              <span>{admissionToast}</span>
            </div>
            <button
              type="button"
              onClick={() => setAdmissionToast('')}
              className="text-[10px] underline font-bold ml-2 shrink-0"
            >
              OK
            </button>
          </div>
        )}

        {/* Media / Hardware Status Toast */}
        {mediaStatusMsg && (
          <div className="mx-3 mt-2 px-3.5 py-2 rounded-xl bg-[#0066FF] text-white text-xs font-semibold flex items-center justify-between shadow-lg z-30">
            <div className="flex items-center gap-2">
              <FiAlertCircle size={14} className="shrink-0" />
              <span>{mediaStatusMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setMediaStatusMsg('')}
              className="text-[10px] underline font-bold ml-2 shrink-0"
            >
              OK
            </button>
          </div>
        )}

        {/* Hidden file input for sharing files/images/slides */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleShareFileSelect}
          className="hidden"
        />

        {activeTab === 'stage' ? (
          /* ======================================================== */
          /* MAIN AREA: Trainer video / Shared screen / Whiteboard */
          /* ======================================================== */
          <div className={`flex-1 min-h-0 flex flex-col justify-between relative ${isAnyFullScreen ? `p-0 fixed inset-0 z-50 ${isWhiteboardFullScreen ? 'bg-white' : 'bg-black'} flex flex-col` : 'p-3'}`}>
            <div
              ref={stageContainerRef}
              className={`flex-1 min-h-0 overflow-hidden relative flex flex-col ${isAnyFullScreen ? `${isWhiteboardFullScreen ? 'bg-white' : 'bg-black'} rounded-none border-0 w-full h-full` : 'bg-white rounded-[26px] border border-slate-200/90 shadow-sm'}`}
            >


              {/* ===================================================================== */}
              {/* EXPANDED BIG CAMERA OVERLAY (When ANY Mini Screen is Clicked!)        */}
              {/* ===================================================================== */}
              {expandedTileId && (
                <div className="absolute inset-0 z-40 bg-neutral-950 flex flex-col justify-between overflow-hidden animate-fade-in">
                  {(() => {
                    const isLocalTile =
                      (expandedTileId === 'RW-TRN-104' && isTrainer) ||
                      expandedTileId === myInstituteId;
                    const remoteTile = remoteCameras[expandedTileId];
                    const simTile = simulatedStudents.find((s) => s.id === expandedTileId);
                    const tileName =
                      expandedTileId === 'RW-TRN-104'
                        ? 'Prof. Neha Sharma (Trainer)'
                        : isLocalTile
                          ? `${myDisplayName} (You • Student)`
                          : simTile
                            ? `${simTile.name} (Student)`
                            : `${remoteTile?.name || 'Student'} (${expandedTileId})`;
                    const tileRole =
                      expandedTileId === 'RW-TRN-104' ? 'TRAINER CAMERA' : 'STUDENT CAMERA';

                    return (
                      <>
                        {/* Top Bar inside Big Expanded Camera View */}
                        <div className="p-3 pr-4 flex items-center justify-between bg-gradient-to-b from-black/80 to-transparent z-10">
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold text-white flex items-center gap-1 ${expandedTileId === 'RW-TRN-104' ? 'bg-[#2E7D32]' : 'bg-[#0066FF]'
                                }`}
                            >
                              <FiRadio size={10} className="animate-pulse" />
                              <span>{tileRole} (FULL VIEW)</span>
                            </span>
                            <span className="text-xs font-bold text-white truncate">
                              {tileName}
                            </span>
                          </div>

                          {/* Close / Minimize Button */}
                          <button
                            type="button"
                            onClick={() => setExpandedTileId(null)}
                            className="w-8 h-8 rounded-full bg-white/20 text-white hover:bg-white/30 flex items-center justify-center transition cursor-pointer"
                            title="Close full view"
                          >
                            <FiX size={16} />
                          </button>
                        </div>

                        {/* Big Video Stream or Live Frame */}
                        <div className="flex-1 flex items-center justify-center relative overflow-hidden">
                          {isLocalTile && isCameraOn ? (
                            <video
                              ref={expandedVideoRef}
                              autoPlay
                              playsInline
                              muted
                              className="w-full h-full object-cover"
                            />
                          ) : remoteTile?.frame ||
                            (expandedTileId === 'RW-TRN-104' && remoteVideoFrame) ? (
                            <img
                              src={remoteTile?.frame || remoteVideoFrame}
                              alt={tileName}
                              className="w-full h-full object-cover"
                            />
                          ) : simTile?.avatar ? (
                            <img
                              src={simTile.avatar}
                              alt={tileName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="flex flex-col items-center justify-center space-y-3 p-6 text-center">
                              {expandedTileId === 'RW-TRN-104' ? (
                                <img
                                  src="/assets/trainer_avatar.jpg"
                                  alt="Prof. Neha"
                                  className="w-32 h-32 rounded-full object-cover shadow-2xl border-4 border-emerald-400"
                                />
                              ) : (
                                <div
                                  className={`w-28 h-28 rounded-full flex items-center justify-center text-4xl font-extrabold text-white shadow-2xl border-4 ${expandedTileId === 'RW-TRN-104'
                                    ? 'bg-[#2E7D32] border-emerald-400/40'
                                    : 'bg-[#0066FF] border-blue-400/40'
                                    }`}
                                >
                                  {tileName
                                    .split(' ')
                                    .map((n) => n[0])
                                    .join('')
                                    .slice(0, 2)}
                                </div>
                              )}
                              <div className="text-base font-bold text-white">{tileName}</div>
                              {isLocalTile && !isCameraOn && (
                                <button
                                  type="button"
                                  onClick={handleToggleCamera}
                                  className="px-4 py-2 rounded-xl bg-[#0066FF] text-white text-xs font-bold shadow-lg flex items-center gap-1.5"
                                >
                                  <FiCamera size={14} />
                                  <span>Turn On My Camera</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Bottom Controls inside Big Expanded View */}
                        <div className="p-3 bg-gradient-to-t from-black/90 to-transparent flex items-center justify-between z-10">
                          <button
                            type="button"
                            onClick={() => setExpandedTileId(null)}
                            className="px-4 py-2 rounded-xl bg-white text-slate-900 text-xs font-extrabold shadow-lg hover:bg-slate-100 transition flex items-center gap-1.5"
                          >
                            <FiMinimize2 size={13} />
                            <span>Minimize to Mini Screen</span>
                          </button>

                          {isLocalTile && isCameraOn && (
                            <button
                              type="button"
                              onClick={handleFlipCamera}
                              className="px-3 py-2 rounded-xl bg-white/20 text-white text-xs font-bold backdrop-blur-sm flex items-center gap-1.5"
                            >
                              <FiRefreshCw size={13} />
                              <span>Flip Camera</span>
                            </button>
                          )}
                        </div>
                      </>
                    );
                  })()}
                </div>
              )}

              {/* Mode 1: Shared Screen (Live Cross-App Mobile Screen Stream OR File/Slide Deck) */}
              {mainMode === 'screen' && (
                <div className={`flex-1 flex flex-col justify-between overflow-hidden relative ${isScreenShareFullScreen ? 'p-0 bg-black h-full w-full' : 'p-4 bg-[#F8FAFD]'}`}>
                  {/* Trainer Cross-App Screen Share & Floating Pen Control Bar */}
                  {isTrainer && !isScreenShareFullScreen && (
                    <div className="mb-2 space-y-2 z-20 pr-28">
                      <div className="flex flex-wrap items-center gap-2">
                        {uploadedFileName ? (
                          <button
                            type="button"
                            onClick={handleClearSharedFile}
                            className="px-3.5 py-2 rounded-xl bg-rose-50 text-rose-600 border border-rose-200 text-xs font-black shadow-xs hover:bg-rose-100 transition flex items-center gap-1.5 cursor-pointer"
                          >
                            <FiArrowLeft size={13} />
                            <span>Back / Remove File</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={handleToggleSystemScreenShare}
                            className={`px-3.5 py-2 rounded-xl text-xs font-black shadow-xs transition flex items-center gap-1.5 cursor-pointer ${isSystemScreenSharing
                              ? 'bg-rose-500 text-white hover:bg-rose-600'
                              : 'bg-[#2F80ED] text-white hover:bg-blue-600'
                              }`}
                          >
                            {isSystemScreenSharing ? (
                              <>
                                <FiSquare size={13} />
                                <span>Stop Share</span>
                              </>
                            ) : (
                              <>
                                <FiShare2 size={13} />
                                <span>Share Screen</span>
                              </>
                            )}
                          </button>
                        )}

                        {/* Pen Option -> Toggle "Mark Allow" ON/OFF on Screen Share */}
                        <button
                          type="button"
                          onClick={() => {
                            const next = !screenMarkAllowed;
                            setScreenMarkAllowed(next);
                            if (next && screenMarkCanvasRef.current) {
                              const c = screenMarkCanvasRef.current;
                              const r = c.getBoundingClientRect();
                              if (c.width !== Math.round(r.width) || c.height !== Math.round(r.height)) {
                                c.width = Math.round(r.width);
                                c.height = Math.round(r.height);
                              }
                            }
                          }}
                          className={`px-3 py-2 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 cursor-pointer ${screenMarkAllowed
                            ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                        >
                          <FiPenTool size={13} />
                          <span>{screenMarkAllowed ? 'Pen: ON' : 'Pen Tool'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50 transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                        >
                          <FiFolder size={13} />
                          <span>Upload File</span>
                        </button>
                      </div>

                      {/* When Trainer selects "Pen (Mark Allow)", show Color Markers & Clear Markings bar */}
                      {screenMarkAllowed && (
                        <div className="flex items-center justify-between gap-2 bg-white border border-slate-200/90 px-3 py-1.5 rounded-xl shadow-xs">
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-bold text-slate-500">Color:</span>
                            {['#F15A24', '#2E7D32'].map((c) => (
                              <button
                                key={c}
                                type="button"
                                onClick={() => setScreenMarkColor(c)}
                                style={{ backgroundColor: c }}
                                className={`w-4 h-4 rounded-full transition cursor-pointer ${screenMarkColor === c ? 'ring-2 ring-slate-900 scale-110' : ''
                                  }`}
                              />
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const c = screenMarkCanvasRef.current;
                              if (c) {
                                c.getContext('2d').clearRect(0, 0, c.width, c.height);
                              }
                            }}
                            className="px-2 py-0.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-600 text-[10px] font-bold flex items-center gap-1 hover:bg-rose-100 cursor-pointer"
                          >
                            <FiTrash2 size={11} />
                            <span>Clear Marks</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Live Shared Mobile Screen Stream View (when Trainer shares phone screen or file) */}
                  {sharedScreenFrame ? (
                    <div
                      onClick={() => setIsScreenShareFullScreen((prev) => !prev)}
                      className={`flex-1 overflow-hidden flex items-center justify-center relative cursor-pointer select-none transition-all duration-200 ${isScreenShareFullScreen
                        ? 'w-full h-full my-0 rounded-none border-0 bg-black'
                        : 'my-1 rounded-2xl bg-slate-900 border border-slate-200 shadow-inner'
                        }`}
                    >
                      {/* Top Action Bar directly over the shared document */}
                      {!isScreenShareFullScreen && (
                        <div className="absolute top-2.5 left-2.5 right-2.5 z-20 flex items-center justify-between pointer-events-auto">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleClearSharedFile();
                            }}
                            className="px-3 py-1.5 rounded-full bg-white/95 backdrop-blur-md text-slate-900 border border-slate-200 text-xs font-black shadow-md flex items-center gap-1.5 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 transition cursor-pointer"
                          >
                            <FiArrowLeft size={13} />
                            <span>Back to Screen</span>
                          </button>

                          {uploadedFileName && (
                            <span className="px-3 py-1 rounded-full bg-black/60 text-white text-[11px] font-semibold backdrop-blur-xs truncate max-w-[150px]">
                              {uploadedFileName}
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleClearSharedFile();
                            }}
                            className="w-7 h-7 rounded-full bg-rose-500 text-white shadow-md flex items-center justify-center hover:bg-rose-600 transition cursor-pointer"
                            title="Close file"
                          >
                            <FiX size={14} />
                          </button>
                        </div>
                      )}

                      <img
                        src={sharedScreenFrame}
                        alt="Live Shared Mobile Screen"
                        className="max-w-full max-h-full object-contain pointer-events-none select-none"
                      />
                      {!isScreenShareFullScreen && (
                        <div className="absolute bottom-2 left-2.5 px-3 py-1 rounded-full bg-black/70 text-emerald-400 text-[10px] font-bold backdrop-blur-xs flex items-center gap-1.5 pointer-events-none">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                          <span>{uploadedFileName ? 'Live Document Active' : 'Live Screen Active'}</span>
                        </div>
                      )}
                    </div>
                  ) : (
                    /* Clean Minimalist Stage: No duplicate buttons, no fake text */
                    <div className="my-auto p-6 text-center flex flex-col items-center justify-center space-y-2.5">
                      <div className="w-16 h-16 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center text-[#2F80ED] shadow-xs">
                        <FiMonitor size={32} />
                      </div>
                      <p className="text-xs text-slate-400 font-semibold max-w-xs">
                        {isTrainer ? (
                          <>
                            Tap <span className="font-bold text-[#2F80ED]">Share Screen</span> above or select a file to present
                          </>
                        ) : (
                          <>
                            Live Screen Share • Waiting for trainer to present content
                          </>
                        )}
                      </p>
                    </div>
                  )}

                  {/* Transparent Pen Annotation Canvas over Screen Share Stage when "Mark Allow" is ON */}
                  <canvas
                    ref={screenMarkCanvasRef}
                    onMouseDown={(e) => {
                      if (!isTrainer || !screenMarkAllowed) return;
                      const c = screenMarkCanvasRef.current;
                      if (!c) return;
                      const r = c.getBoundingClientRect();
                      if (c.width !== Math.round(r.width) || c.height !== Math.round(r.height)) {
                        c.width = Math.round(r.width);
                        c.height = Math.round(r.height);
                      }
                      isScreenMarkDrawingRef.current = true;
                      screenMarkLastPosRef.current = {
                        x: e.clientX - r.left,
                        y: e.clientY - r.top,
                      };
                    }}
                    onMouseMove={(e) => {
                      if (!isScreenMarkDrawingRef.current || !isTrainer || !screenMarkAllowed) return;
                      const c = screenMarkCanvasRef.current;
                      if (!c) return;
                      const r = c.getBoundingClientRect();
                      const x = e.clientX - r.left;
                      const y = e.clientY - r.top;
                      const ctx = c.getContext('2d');
                      ctx.beginPath();
                      ctx.moveTo(screenMarkLastPosRef.current.x, screenMarkLastPosRef.current.y);
                      ctx.lineTo(x, y);
                      ctx.strokeStyle = screenMarkColor;
                      ctx.lineWidth = 4;
                      ctx.lineCap = 'round';
                      ctx.stroke();
                      screenMarkLastPosRef.current = { x, y };
                    }}
                    onMouseUp={() => {
                      isScreenMarkDrawingRef.current = false;
                    }}
                    onTouchStart={(e) => {
                      if (!isTrainer || !screenMarkAllowed) return;
                      const c = screenMarkCanvasRef.current;
                      if (!c) return;
                      const r = c.getBoundingClientRect();
                      if (c.width !== Math.round(r.width) || c.height !== Math.round(r.height)) {
                        c.width = Math.round(r.width);
                        c.height = Math.round(r.height);
                      }
                      const t = e.touches[0];
                      isScreenMarkDrawingRef.current = true;
                      screenMarkLastPosRef.current = {
                        x: t.clientX - r.left,
                        y: t.clientY - r.top,
                      };
                    }}
                    onTouchMove={(e) => {
                      if (!isScreenMarkDrawingRef.current || !isTrainer || !screenMarkAllowed) return;
                      const c = screenMarkCanvasRef.current;
                      if (!c) return;
                      const r = c.getBoundingClientRect();
                      const t = e.touches[0];
                      const x = t.clientX - r.left;
                      const y = t.clientY - r.top;
                      const ctx = c.getContext('2d');
                      ctx.beginPath();
                      ctx.moveTo(screenMarkLastPosRef.current.x, screenMarkLastPosRef.current.y);
                      ctx.lineTo(x, y);
                      ctx.strokeStyle = screenMarkColor;
                      ctx.lineWidth = 4;
                      ctx.lineCap = 'round';
                      ctx.stroke();
                      screenMarkLastPosRef.current = { x, y };
                    }}
                    onTouchEnd={() => {
                      isScreenMarkDrawingRef.current = false;
                    }}
                    className={`absolute inset-0 w-full h-full z-10 ${screenMarkAllowed ? 'pointer-events-auto cursor-crosshair touch-none' : 'pointer-events-none'
                      }`}
                  />
                </div>
              )}

              {/* Mode 2: Full-Featured Interactive Whiteboard Canvas */}
              {mainMode === 'whiteboard' && (
                <div className="flex-1 min-h-0 bg-white relative flex flex-col overflow-hidden">
                  {/* MULTI-ROW WHITEBOARD STUDIO TOOLBAR (Normal Mode) */}
                  {!isWhiteboardFullScreen && (
                    <div className="bg-slate-100 border-b border-slate-200 px-2.5 py-2 space-y-2 z-10 text-slate-800 shadow-sm">
                      {/* Row 1: All 7 Tools & Shapes visible at once (Pen, Marker, Eraser, Line, Arrow, Rect, Circle) */}
                      <div className="grid grid-cols-7 gap-1">
                        {WHITEBOARD_TOOLS.map((t) => {
                          const active = wbTool === t.id;
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => setWbTool(t.id)}
                              className={`py-1.5 px-1 rounded-lg text-[10px] font-bold border transition flex flex-col items-center justify-center leading-tight gap-0.5 ${active
                                ? 'bg-[#0066FF] text-white border-[#0066FF] shadow-sm'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                                }`}
                            >
                              <t.Icon size={14} />
                              <span className="mt-0.5">{t.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Row 2: All 8 Color Markers + Thickness (S / M / L) */}
                      <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/80">
                        <div className="flex items-center gap-1.5">
                          {WHITEBOARD_COLORS.map((c) => (
                            <button
                              key={c.hex}
                              type="button"
                              title={c.name}
                              onClick={() => {
                                setPenColor(c.hex);
                                if (wbTool === 'eraser') setWbTool('pen');
                              }}
                              style={{ backgroundColor: c.hex }}
                              className={`w-5 h-5 rounded-full shrink-0 transition ${penColor === c.hex && wbTool !== 'eraser'
                                ? 'ring-2 ring-offset-1 ring-slate-900 scale-110'
                                : 'border border-white shadow-sm'
                                }`}
                            />
                          ))}
                        </div>

                        {/* Min/Max Pen Size Smooth Slider */}
                        <div className="flex items-center gap-1.5 shrink-0 bg-slate-50 border border-slate-200/80 px-2 py-0.5 rounded-lg">
                          <button
                            type="button"
                            onClick={() => setPenSize((prev) => Math.max(1, prev - 1))}
                            className="w-5 h-5 rounded flex items-center justify-center text-slate-700 hover:bg-slate-200 active:scale-95 text-xs font-black cursor-pointer select-none"
                            title="Min / Decrease Size"
                          >
                            −
                          </button>
                          <input
                            type="range"
                            min="1"
                            max="20"
                            value={penSize}
                            onChange={(e) => setPenSize(Number(e.target.value))}
                            className="w-20 sm:w-28 h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-[#2F80ED]"
                            title={`Size: ${penSize}px`}
                          />
                          <button
                            type="button"
                            onClick={() => setPenSize((prev) => Math.min(20, prev + 1))}
                            className="w-5 h-5 rounded flex items-center justify-center text-slate-700 hover:bg-slate-200 active:scale-95 text-xs font-black cursor-pointer select-none"
                            title="Max / Increase Size"
                          >
                            +
                          </button>
                          <span className="text-[10px] font-black text-slate-700 w-7 text-center select-none">
                            {penSize}px
                          </span>
                        </div>
                      </div>

                      {/* Row 3: Undo, Fullscreen & Separate Prominent Clear All Whiteboard Feature */}
                      <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/80">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={handleUndoWhiteboard}
                            className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 text-[10px] font-bold hover:bg-slate-50 flex items-center gap-1 cursor-pointer"
                          >
                            <FiRefreshCw size={10} />
                            <span>Undo</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setIsWhiteboardFullScreen(true);
                              setShowWbFloatingTools(true);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 text-[10px] font-bold hover:bg-slate-50 flex items-center gap-1 cursor-pointer"
                            title="Fullscreen Whiteboard Studio"
                          >
                            <FiMaximize2 size={10} />
                            <span>Full</span>
                          </button>
                        </div>

                        {/* Separate Prominent Clear All Whiteboard Button */}
                        <button
                          type="button"
                          onClick={handleClearWhiteboard}
                          className="px-3 py-1 rounded-lg bg-red-600 text-white text-[10px] font-bold shadow-sm hover:bg-red-700 transition flex items-center gap-1 cursor-pointer"
                        >
                          <FiTrash2 size={11} />
                          <span>Clear</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* FULLSCREEN WHITEBOARD FLOATING CONTROLS: Only sleek Tool button & quick exit */}
                  {isWhiteboardFullScreen && (
                    <div
                      className="absolute top-6 right-3 z-30 flex flex-col items-end gap-1.5 pointer-events-auto"
                      onTouchStart={(e) => e.stopPropagation()}
                      onTouchMove={(e) => e.stopPropagation()}
                      onTouchEnd={(e) => e.stopPropagation()}
                      onMouseDown={(e) => e.stopPropagation()}
                      onMouseMove={(e) => e.stopPropagation()}
                      onMouseUp={(e) => e.stopPropagation()}
                      onPointerDown={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center gap-1.5 bg-slate-900/90 backdrop-blur-md p-1.5 rounded-2xl shadow-xl border border-white/20">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setShowWbFloatingTools((v) => !v);
                          }}
                          className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 shadow-sm active:scale-95 transition cursor-pointer ${showWbFloatingTools
                            ? 'bg-[#2F80ED] text-white shadow-xs'
                            : 'bg-white/15 text-white hover:bg-white/25'
                            }`}
                          title="Toggle Tools"
                        >
                          <FiEdit3 size={13} />
                          <span>Tools</span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setIsWhiteboardFullScreen(false);
                          }}
                          className="w-8 h-8 rounded-xl bg-white/10 hover:bg-rose-600 text-white flex items-center justify-center transition active:scale-95 cursor-pointer"
                          title="Exit Fullscreen (or double-tap canvas)"
                        >
                          <FiMinimize2 size={13} />
                        </button>
                      </div>

                      {showWbFloatingTools && (
                        <div className="bg-white/95 backdrop-blur-md p-2.5 rounded-2xl shadow-2xl border border-slate-200/90 flex flex-col gap-2 w-[320px] max-w-[calc(100vw-24px)] animate-fade-in">
                          {/* Row 1: 7 Tools & Shapes */}
                          <div className="grid grid-cols-7 gap-1">
                            {WHITEBOARD_TOOLS.map((t) => {
                              const isActive = wbTool === t.id;
                              return (
                                <button
                                  key={t.id}
                                  type="button"
                                  onClick={() => setWbTool(t.id)}
                                  className={`py-1 px-1 rounded-lg flex flex-col items-center justify-center text-[9px] font-bold transition cursor-pointer ${isActive
                                    ? 'bg-[#2F80ED] text-white shadow-xs'
                                    : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                                    }`}
                                >
                                  <t.Icon size={12} />
                                  <span className="mt-0.5">{t.label}</span>
                                </button>
                              );
                            })}
                          </div>

                          {/* Row 2: 8 Colors + Stroke Thickness */}
                          <div className="flex items-center justify-between gap-1 pt-1.5 border-t border-slate-100">
                            <div className="flex items-center gap-1.5">
                              {WHITEBOARD_COLORS.map((c) => (
                                <button
                                  key={c.hex}
                                  type="button"
                                  onClick={() => {
                                    setPenColor(c.hex);
                                    if (wbTool === 'eraser') setWbTool('pen');
                                  }}
                                  style={{ backgroundColor: c.hex }}
                                  className={`w-5 h-5 rounded-full shrink-0 transition ${penColor === c.hex && wbTool !== 'eraser'
                                    ? 'ring-2 ring-offset-1 ring-slate-900 scale-110'
                                    : 'border border-white shadow-xs'
                                    }`}
                                />
                              ))}
                            </div>
                            {/* Min/Max Pen Size Smooth Slider */}
                            <div className="flex items-center gap-1 shrink-0 bg-slate-50 border border-slate-200/80 px-1.5 py-0.5 rounded-lg">
                              <button
                                type="button"
                                onClick={() => setPenSize((prev) => Math.max(1, prev - 1))}
                                className="w-4 h-4 rounded flex items-center justify-center text-slate-700 hover:bg-slate-200 active:scale-95 text-[10px] font-black cursor-pointer select-none"
                                title="Min / Decrease Size"
                              >
                                −
                              </button>
                              <input
                                type="range"
                                min="1"
                                max="20"
                                value={penSize}
                                onChange={(e) => setPenSize(Number(e.target.value))}
                                className="w-16 h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-[#2F80ED]"
                                title={`Size: ${penSize}px`}
                              />
                              <button
                                type="button"
                                onClick={() => setPenSize((prev) => Math.min(20, prev + 1))}
                                className="w-4 h-4 rounded flex items-center justify-center text-slate-700 hover:bg-slate-200 active:scale-95 text-[10px] font-black cursor-pointer select-none"
                                title="Max / Increase Size"
                              >
                                +
                              </button>
                              <span className="text-[9px] font-black text-slate-700 w-6 text-center select-none">
                                {penSize}px
                              </span>
                            </div>
                          </div>

                          {/* Row 3: Undo + Clear (Clean Whiteboard Controls) */}
                          <div className="flex items-center justify-between gap-1.5 pt-1.5 border-t border-slate-100">
                            <button
                              type="button"
                              onClick={handleUndoWhiteboard}
                              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold flex items-center gap-1 cursor-pointer border border-slate-200"
                            >
                              <FiRefreshCw size={10} />
                              <span>Undo</span>
                            </button>
                            {/* Clear All Whiteboard Button (Fully visible, completely inside) */}
                            <button
                              type="button"
                              onClick={handleClearWhiteboard}
                              className="px-3 py-1 rounded-lg bg-red-600 text-white text-[10px] font-bold hover:bg-red-700 flex items-center gap-1 cursor-pointer shadow-xs shrink-0"
                            >
                              <FiTrash2 size={10} />
                              <span>Clear</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}


                  {/* HTML5 Whiteboard Canvas with Optional Dotted Grid */}
                  <canvas
                    ref={canvasRef}
                    onMouseDown={handleStartDraw}
                    onMouseMove={handleDrawMove}
                    onMouseUp={handleEndDraw}
                    onMouseLeave={handleEndDraw}
                    onTouchStart={handleStartDraw}
                    onTouchMove={handleDrawMove}
                    onTouchEnd={handleEndDraw}
                    style={{
                      backgroundColor: '#ffffff',
                    }}
                    className="flex-1 min-h-0 w-full h-full bg-white cursor-crosshair touch-none"
                  />
                </div>
              )}

              {/* Mode 3: Dynamic Multi-Participant Video Grid (Gallery Mode) */}
              {mainMode === 'video' && (
                <div className="flex-1 bg-[#F8FAFD] flex flex-col p-2.5 sm:p-3 overflow-hidden relative">
                  {/* Grid Controls Header */}
                  <div className="shrink-0 mb-2.5 flex items-center justify-between px-1">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                      <h4 className="text-xs font-black text-slate-900">Classroom Video Discussion</h4>
                      <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-[#0066FF] border border-blue-200/60 text-[10px] font-bold">
                        {1 + (isTrainer ? 0 : 1) + activeStudentCameras.length} Live in Discussion
                      </span>
                    </div>
                    {isTrainer && isCameraOn && (
                      <button
                        type="button"
                        onClick={handleFlipCamera}
                        className="px-2.5 py-1 rounded-xl bg-white border border-slate-200 text-slate-700 text-[11px] font-bold flex items-center gap-1 shadow-2xs hover:bg-slate-50 transition cursor-pointer"
                      >
                        <FiRefreshCw size={11} />
                        <span>Flip Cam</span>
                      </button>
                    )}
                  </div>

                  {/* Video Grid Responsive Tiles (Properly proportioned for Mobile and Tablet!) */}
                  <div className="flex-1 min-h-0 overflow-hidden p-1 flex flex-col justify-center items-center">
                    {(() => {
                      const totalCount = 1 + (isTrainer ? 0 : 1) + activeStudentCameras.length;

                      // Dynamic Grid container classes for Tablet / Mobile:
                      const containerGridClass =
                        totalCount === 1
                          ? 'flex items-center justify-center w-full h-full max-h-full'
                          : totalCount === 2
                            ? 'grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 max-w-5xl w-full h-full max-h-full items-center justify-center'
                            : totalCount <= 4
                              ? 'grid grid-cols-2 gap-2.5 sm:gap-4 max-w-5xl w-full h-full max-h-full content-center'
                              : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 sm:gap-3 w-full h-full max-h-full content-center';

                      // Responsive card dimensions (Fits 100% within stage in Portrait & Landscape on Phones & Tablets):
                      const getCardClass = (isHost = false, isLastOdd = false) => {
                        if (totalCount === 1) {
                          return 'w-auto h-full max-h-full max-w-full aspect-video rounded-2xl sm:rounded-3xl relative overflow-hidden bg-slate-900 border-2 border-blue-500/60 shadow-xl flex items-center justify-center cursor-pointer group select-none mx-auto';
                        }
                        if (totalCount === 2) {
                          return `w-full h-auto max-h-full aspect-video rounded-2xl sm:rounded-3xl relative overflow-hidden bg-slate-900 border ${isHost ? 'border-blue-500/60 shadow-md' : 'border-emerald-500/60 shadow-md'
                            } flex items-center justify-center cursor-pointer group select-none mx-auto`;
                        }
                        return `w-full h-auto max-h-full aspect-video rounded-xl sm:rounded-2xl relative overflow-hidden bg-slate-900 border shadow-xs flex items-center justify-center cursor-pointer select-none group mx-auto ${isLastOdd ? 'col-span-2 max-w-[50%]' : ''
                          }`;
                      };

                      return (
                        <div className={containerGridClass}>
                          {/* 1. Faculty Trainer Tile (Host) */}
                          <div
                            onClick={() => setExpandedTileId('RW-TRN-104')}
                            className={getCardClass(true)}
                            title="Prof. Neha Sharma (Faculty Host) - Tap to expand"
                          >
                            {isTrainer && isCameraOn ? (
                              <video ref={localVideoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
                            ) : remoteVideoFrame ? (
                              <img src={remoteVideoFrame} alt="Trainer Stream" className="w-full h-full object-cover" />
                            ) : (
                              <div className="w-full h-full flex flex-col items-center justify-center p-2 bg-gradient-to-br from-slate-800 to-slate-900">
                                <img
                                  src="/assets/trainer_avatar.jpg"
                                  alt="Prof. Neha"
                                  className="w-14 h-14 sm:w-20 sm:h-20 md:w-28 md:h-28 rounded-full object-cover border-2 sm:border-3 md:border-4 border-blue-400 shadow-md"
                                  onError={(e) => {
                                    e.target.style.display = 'none';
                                  }}
                                />
                              </div>
                            )}
                            <div className="absolute top-2 left-2 sm:top-3 sm:left-3 px-2 sm:px-3 py-0.5 sm:py-1 rounded-md sm:rounded-lg bg-[#0066FF] text-white text-[9px] sm:text-xs md:text-sm font-bold flex items-center gap-1 sm:gap-1.5 shadow-md z-10">
                              <FiGraduationCap size={12} />
                              <span>Faculty Host</span>
                            </div>
                            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent pt-4 sm:pt-6 md:pt-8 pb-2 sm:pb-3 px-2.5 sm:px-4 flex items-center justify-between text-white z-10">
                              <span className="text-[11px] sm:text-xs md:text-sm font-bold truncate">Prof. Neha (Trainer)</span>
                              <span className={isTrainer ? (isMicOn ? 'text-emerald-400' : 'text-rose-400') : (remoteTrainerMicOn ? 'text-emerald-400' : 'text-rose-400')}>
                                {(isTrainer ? isMicOn : remoteTrainerMicOn) ? <FiMic size={13} /> : <FiMicOff size={13} />}
                              </span>
                            </div>
                          </div>

                          {/* 2. Current Student (You) Tile if logged in as student */}
                          {!isTrainer && (
                            <div
                              onClick={() => setExpandedTileId(myInstituteId)}
                              className={getCardClass(false)}
                              title="Your Video - Tap to expand"
                            >
                              {isCameraOn ? (
                                <video ref={localVideoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
                              ) : (
                                <div className="w-full h-full flex flex-col items-center justify-center p-2 bg-gradient-to-br from-slate-800 to-slate-900 text-white">
                                  <div className="w-14 h-14 sm:w-20 sm:h-20 md:w-28 md:h-28 rounded-full bg-emerald-700 font-black text-sm sm:text-xl md:text-2xl flex items-center justify-center shadow-md">
                                    {myDisplayName ? myDisplayName.slice(0, 2).toUpperCase() : 'ME'}
                                  </div>
                                </div>
                              )}
                              <div className="absolute top-2 left-2 sm:top-3 sm:left-3 px-2 sm:px-3 py-0.5 sm:py-1 rounded-md sm:rounded-lg bg-emerald-600 text-white text-[9px] sm:text-xs md:text-sm font-bold shadow-md z-10">
                                You
                              </div>
                              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent pt-4 sm:pt-6 md:pt-8 pb-2 sm:pb-3 px-2.5 sm:px-4 flex items-center justify-between text-white z-10">
                                <span className="text-[11px] sm:text-xs md:text-sm font-bold truncate">{myDisplayName} (You)</span>
                                <span className={isMicOn ? 'text-emerald-400' : 'text-rose-400'}>
                                  {isMicOn ? <FiMic size={13} /> : <FiMicOff size={13} />}
                                </span>
                              </div>
                            </div>
                          )}

                          {/* 3. All other Active Classmates */}
                          {activeStudentCameras.map((st, idx) => {
                            const isLastOdd = idx === activeStudentCameras.length - 1 && totalCount % 2 === 1;

                            return (
                              <div
                                key={st.id}
                                onClick={() => setExpandedTileId(st.id)}
                                className={`${getCardClass(false, isLastOdd)} ${st.isSpeaking
                                  ? 'ring-2 ring-emerald-500 border-emerald-500 shadow-md shadow-emerald-500/20'
                                  : 'border-slate-800 hover:border-slate-700'
                                  }`}
                                title={`${st.name} - Tap to expand`}
                              >
                                {st.frame ? (
                                  <img src={st.frame} alt={st.name} className="w-full h-full object-cover" />
                                ) : st.avatar ? (
                                  <img src={st.avatar} alt={st.name} className="w-full h-full object-cover" />
                                ) : (
                                  <div className="w-full h-full flex flex-col items-center justify-center bg-slate-800 text-white">
                                    <div className="w-14 h-14 sm:w-20 sm:h-20 md:w-28 md:h-28 rounded-full bg-blue-600 flex items-center justify-center font-bold text-sm sm:text-xl md:text-2xl mb-1 shadow-md">
                                      {st.initials || st.name.slice(0, 2).toUpperCase()}
                                    </div>
                                  </div>
                                )}

                                {/* Speaking audio wave badge */}
                                {st.isSpeaking && (
                                  <div className="absolute top-2 left-2 sm:top-3 sm:left-3 px-2 py-0.5 sm:py-1 rounded-md sm:rounded-lg bg-emerald-500/90 text-white text-[8px] sm:text-[10px] font-black flex items-center gap-1 shadow-md z-10">
                                    <span className="w-1 h-2 bg-white rounded-full animate-pulse" />
                                    <span className="w-1 h-3 bg-white rounded-full animate-pulse" />
                                    <span className="w-1 h-1.5 bg-white rounded-full animate-pulse" />
                                    <span>Speaking</span>
                                  </div>
                                )}

                                {/* Hand Raised Icon badge */}
                                {st.handRaised && (
                                  <div className="absolute top-2 right-2 sm:top-3 sm:right-3 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-amber-500 text-white flex items-center justify-center shadow-lg z-10 animate-bounce">
                                    <FiHand size={14} />
                                  </div>
                                )}

                                {/* Bottom Name & Mic status overlay */}
                                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent pt-4 sm:pt-6 md:pt-8 pb-2 sm:pb-3 px-2.5 sm:px-4 flex items-center justify-between text-white z-10">
                                  <span className="text-[11px] sm:text-xs md:text-sm font-bold truncate max-w-[80%]">{st.name}</span>
                                  <span className={st.isMicOn ? 'text-emerald-400' : 'text-slate-400'}>
                                    {st.isMicOn ? <FiMic size={13} /> : <FiMicOff size={13} />}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </div>
                </div>
              )}

              {/* ===================================================================== */}
              {/* SLEEK DRAGGABLE CAMERA BUBBLES & HORIZONTAL CLASSMATES STRIP          */}
              {/* ===================================================================== */}
              {!isAnyFullScreen && mainMode !== 'video' && (
                <>
                  {/* 1. Trainer Floating Draggable Camera Bubble */}
                  <FloatingCameraBubble
                    tileId="RW-TRN-104"
                    name="Prof. Neha"
                    role="trainer"
                    avatarSrc="/assets/trainer_avatar.jpg"
                    initials="PN"
                    isVideoOn={isTrainer ? isCameraOn : Boolean(remoteVideoFrame || remoteCameras['RW-TRN-104']?.frame)}
                    videoElement={
                      isTrainer && isCameraOn ? (
                        <video
                          ref={pipVideoRef}
                          autoPlay
                          playsInline
                          muted
                          className="w-full h-full object-cover"
                        />
                      ) : null
                    }
                    frameSrc={remoteCameras['RW-TRN-104']?.frame || remoteVideoFrame}
                    isMicOn={isTrainer ? isMicOn : remoteTrainerMicOn}
                    onToggleExpand={(id) => setExpandedTileId((curr) => (curr === id ? null : id))}
                    defaultPos={{ right: '16px', bottom: '16px' }}
                    containerRef={stageContainerRef}
                  />

                  {/* 2. Local Student Floating Draggable Camera Bubble (When Camera is ON) */}
                  {!isTrainer && isCameraOn && (
                    <FloatingCameraBubble
                      tileId={myInstituteId}
                      name="You"
                      role="student"
                      initials={myDisplayName ? myDisplayName.slice(0, 2).toUpperCase() : 'ST'}
                      isVideoOn={isCameraOn}
                      videoElement={
                        <video
                          ref={localVideoRef}
                          autoPlay
                          playsInline
                          muted
                          className="w-full h-full object-cover"
                        />
                      }
                      isMicOn={isMicOn}
                      onToggleExpand={(id) => setExpandedTileId((curr) => (curr === id ? null : id))}
                      defaultPos={{ right: '16px', bottom: '84px' }}
                      containerRef={stageContainerRef}
                    />
                  )}

                  {/* 3. Classmates Camera Strip (Horizontal bottom carousel) when in Whiteboard or Screen Share */}
                  {(mainMode === 'whiteboard' || mainMode === 'screen') && (
                    <>
                      {isStudentStripCollapsed ? (
                        <DraggableClassmatesPill
                          count={activeStudentCameras.length}
                          onExpand={() => setIsStudentStripCollapsed(false)}
                          containerRef={stageContainerRef}
                          pos={collapsedPillPos}
                          setPos={setCollapsedPillPos}
                        />
                      ) : (
                        <div className="absolute bottom-2 left-2 right-2 sm:left-4 sm:right-4 z-20 bg-white/95 backdrop-blur-md border border-slate-200/90 shadow-xl rounded-2xl p-2.5 flex flex-col gap-2 transition-all">
                          {/* Strip Header (Light & Clean Theme) */}
                          <div className="flex items-center justify-between px-1">
                            <div className="flex items-center gap-2">
                              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                              <span className="text-xs font-black text-slate-800 tracking-tight">
                                Classmates ({activeStudentCameras.length})
                              </span>
                              {activeStudentCameras.some((s) => s.handRaised) && (
                                <span className="w-5 h-5 rounded-full bg-amber-500 text-white flex items-center justify-center shadow-2xs animate-bounce" title="✋">
                                  <FiHand size={11} />
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setIsParticipantsModalOpen(true)}
                                className="px-2.5 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition flex items-center gap-1 cursor-pointer"
                              >
                                <FiUsers size={12} className="text-[#0066FF]" />
                                <span>All ({participantCount})</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setIsStudentStripCollapsed(true)}
                                className="w-7 h-7 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition cursor-pointer"
                                title="Hide Classmates Strip to draw cleanly"
                              >
                                <FiChevronDown size={14} />
                              </button>
                            </div>
                          </div>

                          {/* Horizontal Scrollable Classmate Tiles */}
                          <div className="flex items-center gap-2.5 overflow-x-auto pb-1 pt-0.5 scrollbar-thin scrollbar-thumb-slate-200">
                            {activeStudentCameras.length === 0 ? (
                              <div className="w-full py-2.5 px-3 text-center text-slate-400 text-[11px] font-semibold flex items-center justify-center gap-1.5 select-none">
                                <FiUsers size={13} className="text-slate-400" />
                                <span>No student cameras active yet. When students turn camera ON, they appear here.</span>
                              </div>
                            ) : (
                              activeStudentCameras.map((st) => (
                                <div
                                  key={st.id}
                                  onClick={() => setExpandedTileId(st.id)}
                                  className={`shrink-0 w-20 h-26 rounded-2xl relative overflow-hidden bg-slate-100 border transition-all cursor-pointer select-none group shadow-xs active:scale-95 ${st.isSpeaking
                                    ? 'border-2 border-emerald-500 ring-2 ring-emerald-400/40 shadow-emerald-500/20 shadow-md'
                                    : 'border-slate-200/90 hover:border-slate-300'
                                    }`}
                                  title={`${st.name} - Tap to expand full screen`}
                                >
                                  {st.frame ? (
                                    <img src={st.frame} alt={st.name} className="w-full h-full object-cover" />
                                  ) : st.avatar ? (
                                    <img src={st.avatar} alt={st.name} className="w-full h-full object-cover" />
                                  ) : (
                                    <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-blue-600 to-indigo-700 text-white font-black text-sm">
                                      {st.initials || st.name.slice(0, 2).toUpperCase()}
                                    </div>
                                  )}

                                  {/* Official Hand Raised Icon */}
                                  {st.handRaised && (
                                    <div className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-amber-500 text-white flex items-center justify-center shadow-md animate-bounce">
                                      <FiHand size={11} />
                                    </div>
                                  )}

                                  {/* Speaking waveform pulse */}
                                  {st.isSpeaking && (
                                    <div className="absolute top-1.5 left-1.5 px-1 py-0.5 rounded-md bg-emerald-500 text-white text-[8px] font-black flex items-center gap-0.5 shadow-xs">
                                      <span className="w-1 h-2 bg-white rounded-full animate-pulse" />
                                      <span className="w-1 h-3 bg-white rounded-full animate-pulse" />
                                      <span className="w-1 h-1.5 bg-white rounded-full animate-pulse" />
                                    </div>
                                  )}

                                  {/* Bottom Name & Mic Pill with clean glass gradient */}
                                  <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-slate-950/90 via-slate-950/60 to-transparent p-1.5 pt-3.5 flex items-center justify-between text-[10px]">
                                    <span className="font-bold text-white truncate max-w-[50px] leading-tight drop-shadow-xs">
                                      {st.name.split(' ')[0]}
                                    </span>
                                    <span
                                      className={`w-4 h-4 rounded-full flex items-center justify-center ${st.isMicOn ? 'bg-emerald-500 text-white shadow-xs' : 'bg-black/60 text-rose-300'
                                        }`}
                                    >
                                      {st.isMicOn ? <FiMic size={8} /> : <FiMicOff size={8} />}
                                    </span>
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </>
              )}
            </div>

            {/* Quick Mode Switcher for Trainer Only (Students only view the active mode chosen by Trainer) */}
            {isTrainer && !isAnyFullScreen && (
              <div className="shrink-0 mt-2.5 p-1 bg-white rounded-2xl border border-slate-200/80 shadow-xs grid grid-cols-3 gap-1.5 text-xs font-black z-20">
                <button
                  type="button"
                  onClick={() => handleSwitchMode('screen')}
                  className={`py-2 rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer ${mainMode === 'screen'
                    ? 'bg-[#2F80ED] text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-50'
                    }`}
                >
                  <FiMonitor size={13} />
                  <span>Screen Share</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchMode('whiteboard')}
                  className={`py-2 rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer ${mainMode === 'whiteboard'
                    ? 'bg-[#2F80ED] text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-50'
                    }`}
                >
                  <FiEdit3 size={13} />
                  <span>Whiteboard</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchMode('video')}
                  className={`py-2 rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer ${mainMode === 'video'
                    ? 'bg-[#2F80ED] text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-50'
                    }`}
                >
                  <FiVideo size={13} />
                  <span>Trainer Video</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          /* ======================================================== */
          /* "ASK TRAINER" PANEL (Student Messages: Trainer Only)      */
          /* ======================================================== */
          <div className="flex-1 flex flex-col justify-between bg-[#F7F8FA] p-3.5 space-y-3">
            <div className="bg-white border border-slate-200/80 text-slate-900 rounded-2xl px-4 py-3 flex items-center justify-between shadow-xs">
              <div className="flex items-center gap-2">
                <span className="font-black text-sm">Ask Trainer</span>
                <span className="text-[10px] text-slate-500 font-semibold">(Private Q&amp;A)</span>
              </div>
              <span className="text-[10px] bg-blue-50 text-[#2F80ED] border border-blue-200/60 px-2.5 py-0.5 rounded-full font-bold">
                {isTrainer ? 'Trainer Inbox' : 'Direct to Trainer'}
              </span>
            </div>

            <div className="px-3.5 py-2 rounded-xl bg-blue-50 border border-blue-200/60 text-[11px] text-slate-700 flex items-center gap-2 font-medium">
              <FiLock size={12} className="shrink-0 text-[#2F80ED]" />
              <span>
                {isTrainer
                  ? 'Private Student Threads: Only you and the inquiring student see these messages.'
                  : 'Private: Your questions reach only the Trainer. Other students cannot see your messages.'}
              </span>
            </div>

            {isTrainer ? (
              <div className="flex-1 flex flex-col justify-between space-y-2 overflow-hidden">
                <div className="flex gap-1.5 overflow-x-auto pb-1 text-[11px] font-semibold">
                  {Object.keys(trainerQuestionsByStudent).map((sId) => {
                    const studentMsgs = trainerQuestionsByStudent[sId];
                    const studentName = studentMsgs[0]?.studentName || sId;
                    const isSelected = selectedStudentId === sId;
                    return (
                      <button
                        key={sId}
                        type="button"
                        onClick={() => setSelectedStudentId(sId)}
                        className={`px-3 py-1.5 rounded-xl border shrink-0 transition flex items-center gap-1.5 cursor-pointer ${isSelected
                          ? 'bg-[#2F80ED] text-white border-[#2F80ED] shadow-xs'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                      >
                        <FiUser size={12} />
                        <span>{studentName}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 max-h-[300px]">
                  {(trainerQuestionsByStudent[selectedStudentId] || []).map((msg) => {
                    const isMe = msg.fromRole === 'trainer';
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed shadow-xs ${isMe
                            ? 'bg-[#2F80ED] text-white rounded-br-none'
                            : 'bg-white border border-slate-200/80 text-slate-900 rounded-bl-none'
                            }`}
                        >
                          <div className={`text-[10px] font-bold mb-0.5 ${isMe ? 'text-blue-100' : 'text-slate-500'}`}>
                            {isMe ? 'You (Trainer)' : msg.studentName || 'Student'}
                          </div>
                          <div>{msg.text}</div>
                        </div>
                        <span className="text-[9px] text-slate-400 mt-0.5 px-1 font-mono">
                          {msg.timestamp}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <form onSubmit={handleSendTrainerReply} className="flex gap-2 pt-1">
                  <input
                    type="text"
                    value={trainerReplyInput}
                    onChange={(e) => setTrainerReplyInput(e.target.value)}
                    placeholder="Reply privately to this student..."
                    className="flex-1 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-900 text-xs placeholder:text-slate-400 focus:outline-none focus:border-[#2F80ED]"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2.5 rounded-xl bg-[#2F80ED] text-white text-xs font-black shadow-xs hover:bg-blue-600 transition flex items-center gap-1.5 cursor-pointer"
                  >
                    <FiSend size={12} />
                    <span>Reply</span>
                  </button>
                </form>
              </div>
            ) : (
              <div className="flex-1 flex flex-col justify-between space-y-2 overflow-hidden">
                <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 max-h-[300px]">
                  {messages.map((msg) => {
                    const isStudent = msg.fromRole === 'student';
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isStudent ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed shadow-xs ${isStudent
                            ? 'bg-[#2F80ED] text-white rounded-br-none'
                            : 'bg-white border border-slate-200/80 text-slate-900 rounded-bl-none'
                            }`}
                        >
                          <div className={`text-[10px] font-bold mb-0.5 ${isStudent ? 'text-blue-100' : 'text-slate-500'}`}>
                            {isStudent ? 'You' : `${session?.trainerName || 'Trainer'} (Reply)`}
                          </div>
                          <div>{msg.text}</div>
                        </div>
                        <span className="text-[9px] text-slate-400 mt-0.5 px-1 font-mono">
                          {msg.timestamp}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <form onSubmit={handleSendQuestion} className="flex gap-2 pt-1">
                  <input
                    type="text"
                    value={questionInput}
                    onChange={(e) => setQuestionInput(e.target.value)}
                    placeholder="Type question..."
                    className="flex-1 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-900 text-xs placeholder:text-slate-400 focus:outline-none focus:border-[#2F80ED]"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2.5 rounded-xl bg-[#2F80ED] text-white text-xs font-black shadow-xs hover:bg-blue-600 transition flex items-center gap-1.5 cursor-pointer"
                  >
                    <FiSend size={12} />
                    <span>Send</span>
                  </button>
                </form>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3. BOTTOM CONTROL TOOLBAR (Real Hardware Mic, Camera, Flip, Screen Share) */}
      {!isAnyFullScreen && (
        <div className="bg-white/95 backdrop-blur-md border-t border-slate-200/80 px-4 py-3 flex items-center justify-between sticky bottom-0 z-30 shadow-sm">
          <div className="flex items-center gap-3">
            {/* Real Microphone Circular Button */}
            <button
              type="button"
              onClick={handleToggleMic}
              className={`w-12 h-12 rounded-full flex items-center justify-center transition-all shadow-sm active:scale-90 cursor-pointer ${isMicOn
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-100 border border-slate-200 text-slate-600 hover:bg-slate-200'
                }`}
              title={isMicOn ? 'Turn Mic Off' : 'Turn Mic On'}
            >
              {isMicOn ? <FiMic size={18} /> : <FiMicOff size={18} />}
            </button>

            {/* Real Camera Video Circular Button */}
            <button
              type="button"
              onClick={handleToggleCamera}
              className={`w-12 h-12 rounded-full flex items-center justify-center transition-all shadow-sm active:scale-90 cursor-pointer ${isCameraOn
                ? 'bg-emerald-600 text-white ring-4 ring-emerald-500/20 shadow-emerald-600/30'
                : 'bg-slate-100 border border-slate-200 text-slate-600 hover:bg-slate-200'
                }`}
              title={isCameraOn ? 'Turn Camera Off' : 'Turn Camera On'}
            >
              {isCameraOn ? <FiVideo size={18} /> : <FiCameraOff size={18} />}
            </button>

            {/* Flip Front/Back Camera when Camera is ON */}
            {isCameraOn && (
              <button
                type="button"
                onClick={handleFlipCamera}
                className="w-11 h-11 rounded-full bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center active:scale-90 transition-transform shadow-sm cursor-pointer hover:bg-slate-200"
                title="Flip Front/Rear Camera"
              >
                <FiRefreshCw size={16} />
              </button>
            )}

            {/* Hand Raise Button for Students */}
            {!isTrainer && (
              <button
                type="button"
                onClick={handleToggleHandRaise}
                className={`w-12 h-12 rounded-full flex items-center justify-center transition-all shadow-sm active:scale-90 cursor-pointer ${isHandRaised
                  ? 'bg-amber-500 text-slate-950 ring-4 ring-amber-400/30'
                  : 'bg-slate-100 border border-slate-200 text-slate-600 hover:bg-slate-200'
                  }`}
                title={isHandRaised ? 'Lower Hand' : 'Raise Hand (✋)'}
              >
                <FiHand size={18} />
              </button>
            )}
          </div>

          {isTrainer ? (
            <button
              type="button"
              onClick={handleEndClass}
              className="px-5 py-2.5 rounded-full bg-rose-500 hover:bg-rose-600 text-white text-xs font-black shadow-md shadow-rose-500/25 transition active:scale-95 flex items-center gap-1.5 cursor-pointer"
            >
              <FiSquare size={13} className="fill-current" />
              <span>End Class</span>
            </button>
          ) : (
            <div className="px-3.5 py-2 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Live Class</span>
            </div>
          )}
        </div>
      )}

      {/* Class Participants Modal */}
      {isParticipantsModalOpen && (
        <div
          onClick={() => setIsParticipantsModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full sm:max-w-md rounded-t-[32px] sm:rounded-[32px] max-h-[80vh] flex flex-col shadow-2xl overflow-hidden animate-slide-up"
          >
            {/* Header */}
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shadow-xs">
                  <FiUsers size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900">Class Participants</h3>
                  <p className="text-[11px] font-semibold text-slate-500">
                    {participantCount} Students currently taking this class
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsParticipantsModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <FiX size={16} />
              </button>
            </div>

            {/* List */}
            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                Faculty Host
              </div>
              <div className="p-2.5 rounded-2xl bg-blue-50/70 border border-blue-200/60 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <img src="/assets/trainer_avatar.jpg" alt="Prof. Neha Sharma" className="w-9 h-9 rounded-full object-cover" />
                  <div>
                    <h4 className="text-xs font-black text-slate-900">Prof. Neha Sharma</h4>
                    <span className="text-[10px] font-bold text-blue-700">Senior Faculty • Host</span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] ${isTrainer ? (isCameraOn ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-400') : (remoteTrainerCameraOn ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-400')
                    }`}>
                    {(isTrainer ? isCameraOn : remoteTrainerCameraOn) ? <FiVideo size={12} /> : <FiCameraOff size={12} />}
                  </span>
                  <span className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] ${isTrainer ? (isMicOn ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-400') : (remoteTrainerMicOn ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-400')
                    }`}>
                    {(isTrainer ? isMicOn : remoteTrainerMicOn) ? <FiMic size={12} /> : <FiMicOff size={12} />}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-bold">Trainer</span>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-between">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  Attending Students ({participantCount})
                </span>
                <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
                  All Active
                </span>
              </div>
              <div className="space-y-1.5 max-h-80 overflow-y-auto">
                {participantsList.filter((st) => st.role !== 'trainer').map((st, i) => {
                  const activeCam = activeStudentCameras.find(
                    (c) => c.id === st.instituteId || c.name === st.name
                  );
                  const isCam = activeCam?.isCameraOn || false;
                  const isMic = activeCam?.isMicOn || false;
                  const hasHand = activeCam?.handRaised || false;

                  return (
                    <div key={st.instituteId || i} className="p-2.5 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-800 font-black text-xs flex items-center justify-center">
                          {st.name?.slice(0, 1) || 'S'}
                        </div>
                        <div>
                          <h4 className="text-xs font-bold text-slate-900">{st.name}</h4>
                          <span className="text-[10px] font-semibold text-slate-500">
                            {st.instituteId || `RW-STU-202${i}`}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {hasHand && (
                          <span className="w-6 h-6 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center animate-bounce shadow-xs" title="Hand Raised">
                            <FiHand size={12} />
                          </span>
                        )}
                        <span className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] ${isCam ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200/60 text-slate-400'
                          }`} title={isCam ? 'Camera ON' : 'Camera OFF'}>
                          {isCam ? <FiVideo size={11} /> : <FiCameraOff size={11} />}
                        </span>
                        <span className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] ${isMic ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200/60 text-slate-400'
                          }`} title={isMic ? 'Microphone ON' : 'Microphone Muted'}>
                          {isMic ? <FiMic size={11} /> : <FiMicOff size={11} />}
                        </span>
                        <span className={`w-2 h-2 rounded-full ml-1 ${st.online !== false ? 'bg-emerald-500 animate-pulse' : 'bg-slate-300'}`} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
