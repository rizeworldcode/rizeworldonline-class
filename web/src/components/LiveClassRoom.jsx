import React, { useState, useEffect, useRef, useCallback } from 'react';
import { io } from 'socket.io-client';
import { getInitialApiBase, resolveWorkingApiBase } from '../apiConfig.js';
import TrainerMeetStudio from './TrainerMeetStudio.jsx';
import StudentMeetView from './StudentMeetView.jsx';
import {
  FiMic,
  FiMicOff,
  FiVideo,
  FiVideoOff,
  FiMonitor,
  FiDownload,
  FiSend,
  FiMessageSquare,
  FiUsers,
  FiLogOut,
  FiCheck,
  FiX,
  FiRotateCcw,
  FiTrash2,
  FiFileText,
  FiHand,
} from './icons.jsx';

const COLOR_PALETTE = [
  { name: 'Black', hex: '#1E1E24' },
  { name: 'Orange', hex: '#FF5722' },
  { name: 'Blue', hex: '#0066FF' },
  { name: 'Green', hex: '#2E7D32' },
  { name: 'Red', hex: '#E53935' },
  { name: 'Purple', hex: '#8E24AA' },
  { name: 'Amber', hex: '#FFA000' },
  { name: 'Teal', hex: '#00897B' },
];

export default function LiveClassRoom({ user, session, onLeave }) {
  const isTrainer = user?.role === 'trainer';
  const roomId = session?.roomId || session?.sessionId || 'SES-LIVE-101';
  const classTitle = session?.title || 'AI Prompt Engineering & Meta Ads Scaling';
  const batchName = session?.batch || 'AI & Digital Marketing • Batch 2026-A1';

  const [apiHost, setApiHost] = useState(getInitialApiBase());

  // View Mode: 'video' | 'whiteboard' | 'screen'
  const [viewMode, setViewMode] = useState('video');
  const [screenFrame, setScreenFrame] = useState(null);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [remoteVideoFrame, setRemoteVideoFrame] = useState(null);
  const [remoteTrainerCameraOn, setRemoteTrainerCameraOn] = useState(false);
  const [remoteTrainerMicOn, setRemoteTrainerMicOn] = useState(false);

  // Drawing Tools: 'pen' | 'marker' | 'eraser' | 'line' | 'arrow' | 'rect' | 'circle'
  const [activeTool, setActiveTool] = useState('pen');
  const [selectedColor, setSelectedColor] = useState('#FF5722'); // Orange default as in reference image!
  const [strokeSize, setStrokeSize] = useState('S'); // 'S' (2px), 'M' (4px), 'L' (8px)
  const [penWeight, setPenWeight] = useState(6);
  const [eraserWeight, setEraserWeight] = useState(24);
  const [showGrid, setShowGrid] = useState(true);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  // Local Media
  const [isMicOn, setIsMicOn] = useState(false);
  const [isCameraOn, setIsCameraOn] = useState(false);
  const pipVideoRef = useRef(null);
  const cameraStreamRef = useRef(null);
  const videoIntervalRef = useRef(null);
  const hiddenCamVideoRef = useRef(null);

  const bindPipVideoRef = useCallback((node) => {
    pipVideoRef.current = node;
    if (node && cameraStreamRef.current && node.srcObject !== cameraStreamRef.current) {
      node.srcObject = cameraStreamRef.current;
      node.play().catch(() => {});
    }
  }, []);

  // Ask Trainer / Chat Drawer
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState('chat'); // 'chat' | 'classmates' | 'notes'

  // Trainer Join Requests Admission Queue & Student Hand Raise Queries
  const [pendingJoinRequests, setPendingJoinRequests] = useState([]);
  const [admissionToast, setAdmissionToast] = useState('');
  const [isHandRaised, setIsHandRaised] = useState(false);
  const [raisedHands, setRaisedHands] = useState([]);

  // Participants & Messages
  const [participantsCount, setParticipantsCount] = useState(28);
  const [participantsList, setParticipantsList] = useState([]);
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
  const [chatMessages, setChatMessages] = useState([
    {
      id: 1,
      sender: 'Prof. Neha Sharma',
      text: 'Welcome to live session! Today we are practicing AI prompts and live ROAS scaling.',
      time: '12:00 PM',
      isTrainer: true,
    },
  ]);
  const [newChatText, setNewChatText] = useState('');
  const [notes, setNotes] = useState([]);
  const [incomingQuestionToast, setIncomingQuestionToast] = useState(null);
  const [unreadQaCount, setUnreadQaCount] = useState(0);
  const [incomingReplyToast, setIncomingReplyToast] = useState(null);
  const questionToastTimerRef = useRef(null);
  const replyToastTimerRef = useRef(null);
  const seenQuestionIdsRef = useRef(new Set());
  const seenReplyIdsRef = useRef(new Set());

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

  // Canvas Refs & History
  const canvasRef = useRef(null);
  const canvasContainerRef = useRef(null);
  const isDrawingRef = useRef(false);
  const startPointRef = useRef({ x: 0, y: 0 });
  const snapshotRef = useRef(null);
  const historyRef = useRef([]);
  const redoHistoryRef = useRef([]);

  // Socket & Audio Queuing
  const socketRef = useRef(null);
  const audioQueueRef = useRef([]);
  const isPlayingAudioRef = useRef(false);

  const getLineWidth = () => {
    if (isTrainer) {
      if (activeTool === 'marker') return penWeight * 3;
      if (activeTool === 'eraser') return eraserWeight;
      return penWeight;
    }
    if (activeTool === 'marker') {
      if (strokeSize === 'S') return 12;
      if (strokeSize === 'M') return 18;
      return 26;
    }
    if (activeTool === 'eraser') {
      if (strokeSize === 'S') return 20;
      if (strokeSize === 'M') return 32;
      return 46;
    }
    if (strokeSize === 'S') return 3;
    if (strokeSize === 'M') return 6;
    return 10;
  };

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

  useEffect(() => {
    resolveWorkingApiBase().then((host) => {
      setApiHost(host);
      if (!host) return;
      initSocket(host);
      fetchNotes(host);
    });

    return () => {
      if (socketRef.current) {
        socketRef.current.emit('leave_class', { roomId, user });
        socketRef.current.disconnect();
      }
    };
  }, []);

  // Poll incoming student join requests for Trainer + fallback screen frames
  useEffect(() => {
    if (!apiHost) return;
    const fetchRequests = async () => {
      if (!isTrainer) return;
      try {
        const res = await fetch(`${apiHost}/api/sessions/${roomId}/join-requests`);
        if (res.ok) {
          const data = await res.json();
          if (data.success && Array.isArray(data.pendingRequests)) {
            setPendingJoinRequests(data.pendingRequests);
          }
        }
      } catch (e) {}
    };

    const fetchHandRaises = async () => {
      if (!isTrainer) return;
      try {
        const res = await fetch(`${apiHost}/api/sessions/${roomId}/hand-raises`);
        if (res.ok) {
          const data = await res.json();
          if (data.success && Array.isArray(data.raisedHands)) {
            setRaisedHands(data.raisedHands);
          }
        }
      } catch (e) {}
    };

    const fetchScreenFrame = async () => {
      try {
        const res = await fetch(`${apiHost}/api/sessions/${roomId}/screen-frame`);
        if (res.ok) {
          const data = await res.json();
          if (data.success && data.active && data.frame) {
            setScreenFrame(data.frame);
            setIsScreenSharing(true);
            setViewMode('screen');
          } else if (data.success && !data.active && isScreenSharing) {
            setIsScreenSharing(false);
          }
        }
      } catch (e) {}
    };

    fetchRequests();
    fetchHandRaises();
    const reqTimer = isTrainer ? setInterval(() => { fetchRequests(); fetchHandRaises(); }, 2000) : null;
    const screenTimer = setInterval(fetchScreenFrame, 900);
    return () => {
      if (reqTimer) clearInterval(reqTimer);
      clearInterval(screenTimer);
    };
  }, [apiHost, roomId, isTrainer, isScreenSharing]);

  const handleToggleHandRaise = async () => {
    const nextState = !isHandRaised;
    setIsHandRaised(nextState);
    const sId = user?.instituteId || 'RW-STU-2026';
    const sName = user?.name || 'Aarav Kumar';

    if (socketRef.current) {
      socketRef.current.emit('student_hand_raise', {
        roomId,
        studentId: sId,
        name: sName,
        handRaised: nextState,
      });
    }

    if (apiHost) {
      try {
        await fetch(`${apiHost}/api/sessions/${roomId}/hand-raise`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ studentId: sId, name: sName, handRaised: nextState }),
        });
      } catch (e) {}
    }
  };

  const handleDismissHandRaise = async (studentId = null) => {
    const targets = studentId ? raisedHands.filter((h) => h.studentId === studentId) : raisedHands;
    setRaisedHands((prev) => (studentId ? prev.filter((h) => h.studentId !== studentId) : []));
    for (const h of targets) {
      if (socketRef.current) {
        socketRef.current.emit('student_hand_raise', {
          roomId,
          studentId: h.studentId,
          name: h.name,
          handRaised: false,
        });
      }
      if (apiHost) {
        try {
          await fetch(`${apiHost}/api/sessions/${roomId}/hand-raise`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ studentId: h.studentId, name: h.name, handRaised: false }),
          });
        } catch (e) {}
      }
    }
  };

  const handleEndClass = () => {
    if (isTrainer && socketRef.current) {
      socketRef.current.emit('end_class', { roomId });
    }
    onLeave();
  };

  const handleTrainerRespondJoin = async (studentReq, approved) => {
    const studentId = studentReq.instituteId || studentReq.studentId || studentReq;
    const reqRoomId = studentReq.roomId || studentReq.sessionId || roomId;
    setPendingJoinRequests((prev) =>
      prev.filter((r) => (r.instituteId || r.studentId || r) !== studentId)
    );
    setAdmissionToast(
      approved
        ? `Accepted ${studentReq.name || studentId} into Live Class`
        : `Declined ${studentReq.name || studentId}'s join request`
    );
    setTimeout(() => setAdmissionToast(''), 3500);

    if (socketRef.current) {
      socketRef.current.emit('trainer_respond_join', {
        roomId: reqRoomId,
        studentId,
        approved,
      });
    }

    if (apiHost) {
      try {
        await fetch(`${apiHost}/api/sessions/${reqRoomId}/respond-join`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ studentId, approved }),
        });
      } catch (e) {}
    }
  };

  const initSocket = (host) => {
    const socket = io(host, {
      transports: ['polling', 'websocket'],
      timeout: 10000,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      const normalizeUrl = (u, fb) => (!u || typeof u !== 'string' ? fb : u.startsWith('/assets/') ? `.${u}` : u);
      let myAvatar = isTrainer ? './assets/trainer_avatar.jpg' : './assets/avatar_boy.png';
      try {
        if (isTrainer) {
          const p = JSON.parse(localStorage.getItem('rizeworld_trainer_profile') || '{}');
          if (p.avatarUrl) myAvatar = normalizeUrl(p.avatarUrl, myAvatar);
        } else {
          const s = localStorage.getItem(`rizeworld_student_avatar_${user?.instituteId || 'RW-STU-2026'}`);
          if (s) myAvatar = normalizeUrl(s, myAvatar);
        }
      } catch {}
      socket.emit('join_class', {
        roomId,
        user: { ...user, avatar: user?.avatar || myAvatar },
      });
    });

    socket.on('join_requests_updated', (requests) => {
      if (isTrainer && Array.isArray(requests)) {
        setPendingJoinRequests(requests);
      }
    });

    socket.on('raised_hands_updated', (list) => {
      if (isTrainer && Array.isArray(list)) {
        setRaisedHands(list);
      }
    });

    socket.on('student_hand_raise', ({ studentId, name, handRaised }) => {
      if (!isTrainer) return;
      setRaisedHands((prev) => {
        if (handRaised) {
          if (prev.some((h) => h.studentId === studentId)) return prev;
          return [...prev, { studentId, name: name || 'Student', raisedAt: Date.now() }];
        }
        return prev.filter((h) => h.studentId !== studentId);
      });
    });

    socket.on('class_ended', () => {
      onLeave();
    });

    socket.on('room_state', ({ participantCount, mode, participants, trainerCameraOn, trainerMicOn, latestTrainerVideoFrame, isScreenSharing: rScreenSharing, latestScreenFrame }) => {
      if (participantCount) setParticipantsCount(participantCount);
      if (Array.isArray(participants)) setParticipantsList(participants);
      if (mode) setViewMode(mode === 'screen' && !rScreenSharing && !latestScreenFrame ? 'video' : mode);
      if (!isTrainer) {
        if (typeof trainerMicOn === 'boolean') setRemoteTrainerMicOn(trainerMicOn);
        if (typeof trainerCameraOn === 'boolean') setRemoteTrainerCameraOn(trainerCameraOn);
        if (latestTrainerVideoFrame) {
          setRemoteVideoFrame(latestTrainerVideoFrame);
          setRemoteTrainerCameraOn(true);
        }
        if (typeof rScreenSharing === 'boolean') setIsScreenSharing(rScreenSharing);
        if (latestScreenFrame) {
          setScreenFrame(latestScreenFrame);
          setIsScreenSharing(true);
          setViewMode('screen');
        }
      }
    });

    socket.on('video_frame', ({ frame, senderRole }) => {
      if (!frame) return;
      if (senderRole === 'trainer') {
        setRemoteVideoFrame(frame);
        setRemoteTrainerCameraOn(true);
      }
    });

    socket.on('user_joined', (data) => {
      if (!data) return;
      if (data.participantCount) setParticipantsCount(data.participantCount);
      if (Array.isArray(data.participants)) {
        setParticipantsList((prev) => {
          const map = new Map();
          prev.forEach((p) => map.set(p.instituteId || p.name, p));
          data.participants.forEach((p) => map.set(p.instituteId || p.name, { ...p, online: true }));
          return Array.from(map.values());
        });
      }
    });

    socket.on('user_left', (data) => {
      if (!data) return;
      if (data.participantCount) setParticipantsCount(data.participantCount);
      if (data.name || data.instituteId) {
        setParticipantsList((prev) =>
          prev.map((p) =>
            p.name === data.name || p.instituteId === data.instituteId
              ? { ...p, online: false }
              : p
          )
        );
      }
    });

    socket.on('media_state', ({ isMicOn: rMic, isCameraOn: rCam, senderId, senderRole, senderName }) => {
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
    });

    socket.on('screen_frame', ({ frame, active }) => {
      if (frame) {
        setScreenFrame(frame);
        setIsScreenSharing(true);
        setViewMode('screen');
      }
      if (typeof active === 'boolean') {
        setIsScreenSharing(active);
      }
    });

    socket.on('screen_share_state', ({ active }) => {
      setIsScreenSharing(active);
      if (!active) {
        setScreenFrame(null);
        setViewMode('video');
      }
    });

    socket.on('mode_switched', ({ mode }) => {
      if (mode) setViewMode(mode);
    });

    socket.on('switch_mode', ({ mode }) => {
      if (mode) setViewMode(mode);
    });

    socket.on('audio_chunk', ({ audio, senderId }) => {
      const myId = user?.instituteId || (isTrainer ? 'RW-TRN-104' : 'RW-STU-2026');
      if (senderId && senderId === myId) return;
      if (isTrainer && (senderId === 'RW-MEDIA-AUDIO' || senderId === 'RW-SYSTEM-AUDIO')) return;

      if (audio) {
        audioQueueRef.current.push(audio);
        if (!isPlayingAudioRef.current) {
          playNextAudioChunk();
        }
      }
    });

    socket.on('whiteboard_draw_line', ({ x0, y0, x1, y1, color, size }) => {
      drawRawLine(x0, y0, x1, y1, color, size, false);
    });

    socket.on('whiteboard_cleared', () => {
      clearCanvasLocally();
    });

    socket.on('new_message', (msg) => {
      if (!msg) return;
      setChatMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev, { ...msg, isTrainer: msg.isTrainer ?? msg.fromRole === 'trainer' }];
      });
      if (!isTrainer && (msg.isTrainer || msg.fromRole === 'trainer') && !seenReplyIdsRef.current.has(msg.id)) {
        seenReplyIdsRef.current.add(msg.id);
        triggerReplyToast(msg);
      }
    });

    socket.on('trainer_received_question', (msg) => {
      if (!msg || msg.fromRole === 'trainer') return;
      setChatMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev, { ...msg, isTrainer: false }];
      });
      if (isTrainer && !seenQuestionIdsRef.current.has(msg.id)) {
        seenQuestionIdsRef.current.add(msg.id);
        setUnreadQaCount((c) => c + 1);
        triggerQuestionToast(msg);
      }
    });

    socket.on('trainer_reply_sent', (replyMsg) => {
      if (!replyMsg) return;
      setChatMessages((prev) => {
        if (prev.some((m) => m.id === replyMsg.id)) return prev;
        return [...prev, { ...replyMsg, isTrainer: true }];
      });
    });

    socket.on('all_student_questions', (grouped) => {
      if (grouped && typeof grouped === 'object') {
        Object.values(grouped).forEach((arr) => {
          if (Array.isArray(arr)) arr.forEach((m) => m?.id && seenQuestionIdsRef.current.add(m.id));
        });
      }
    });

    socket.on('reaction_received', (reaction) => {
      addReactionToast(reaction);
    });
  };

  const fetchNotes = async (host = apiHost) => {
    try {
      const res = await fetch(`${host}/api/notes`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.notes)) setNotes(data.notes);
      }
    } catch (e) {}
  };

  const handleSendReaction = useCallback(
    (emoji) => {
      const id = `react-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const reaction = {
        id,
        emoji,
        senderName: user?.name || (isTrainer ? 'Prof. Neha Sharma' : 'Aarav Kumar'),
        senderRole: user?.role || (isTrainer ? 'trainer' : 'student'),
        senderId: user?.instituteId || (isTrainer ? 'RW-TRN-104' : 'RW-STU-2026'),
      };
      addReactionToast(reaction);
      if (socketRef.current) {
        socketRef.current.emit('send_reaction', { roomId, ...reaction });
      }
    },
    [addReactionToast, user, isTrainer, roomId]
  );

  const handleToggleMic = useCallback(() => {
    setIsMicOn((prev) => {
      const next = !prev;
      if (socketRef.current) {
        socketRef.current.emit('media_state', {
          roomId,
          isMicOn: next,
          isCameraOn,
          senderId: user?.instituteId || (isTrainer ? 'RW-TRN-104' : 'RW-STU-2026'),
          senderRole: user?.role || (isTrainer ? 'trainer' : 'student'),
          senderName: user?.name || (isTrainer ? 'Prof. Neha Sharma' : 'Aarav Kumar'),
        });
      }
      return next;
    });
  }, [roomId, isCameraOn, user, isTrainer]);

  const stopWebCameraStream = useCallback(() => {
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
    if (socketRef.current) {
      socketRef.current.emit('media_state', {
        roomId,
        isMicOn,
        isCameraOn: false,
        senderId: user?.instituteId || (isTrainer ? 'RW-TRN-104' : 'RW-STU-2026'),
        senderRole: user?.role || (isTrainer ? 'trainer' : 'student'),
        senderName: user?.name || (isTrainer ? 'Prof. Neha Sharma' : 'Aarav Kumar'),
      });
    }
  }, [roomId, isMicOn, user, isTrainer]);

  const handleToggleCamera = useCallback(async () => {
    if (isCameraOn) {
      stopWebCameraStream();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 720 } },
        audio: false,
      });
      cameraStreamRef.current = stream;
      setIsCameraOn(true);
      const bgVid = document.createElement('video');
      bgVid.muted = true;
      bgVid.playsInline = true;
      bgVid.srcObject = stream;
      bgVid.play().catch(() => {});
      hiddenCamVideoRef.current = bgVid;
      if (pipVideoRef.current) {
        pipVideoRef.current.srcObject = stream;
        pipVideoRef.current.play().catch(() => {});
      }
      if (socketRef.current) {
        socketRef.current.emit('media_state', {
          roomId,
          isMicOn,
          isCameraOn: true,
          senderId: user?.instituteId || (isTrainer ? 'RW-TRN-104' : 'RW-STU-2026'),
          senderRole: user?.role || (isTrainer ? 'trainer' : 'student'),
          senderName: user?.name || (isTrainer ? 'Prof. Neha Sharma' : 'Aarav Kumar'),
        });
      }
      const offCanvas = document.createElement('canvas');
      const offCtx = offCanvas.getContext('2d');
      if (videoIntervalRef.current) clearInterval(videoIntervalRef.current);
      videoIntervalRef.current = setInterval(() => {
        const vid = pipVideoRef.current || hiddenCamVideoRef.current;
        if (vid && vid.readyState >= 2 && socketRef.current) {
          const vw = vid.videoWidth || 640;
          const vh = vid.videoHeight || 480;
          const scale = 480 / Math.max(vw, vh);
          const tw = Math.max(160, Math.round(vw * scale));
          const th = Math.max(160, Math.round(vh * scale));
          if (offCanvas.width !== tw || offCanvas.height !== th) {
            offCanvas.width = tw;
            offCanvas.height = th;
          }
          offCtx.drawImage(vid, 0, 0, tw, th);
          socketRef.current.emit('video_frame', {
            roomId,
            frame: offCanvas.toDataURL('image/jpeg', 0.68),
            senderId: user?.instituteId || (isTrainer ? 'RW-TRN-104' : 'RW-STU-2026'),
            senderRole: user?.role || (isTrainer ? 'trainer' : 'student'),
            senderName: user?.name || (isTrainer ? 'Prof. Neha Sharma' : 'Aarav Kumar'),
          });
        }
      }, 240);
    } catch (e) {
      setIsCameraOn(false);
    }
  }, [isCameraOn, stopWebCameraStream, roomId, isMicOn, user, isTrainer]);

  const handleSwitchMode = (mode) => {
    setViewMode(mode);
    if (socketRef.current) {
      socketRef.current.emit('switch_mode', { roomId, mode });
    }
  };

  // Canvas Drawing
  const saveSnapshot = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    snapshotRef.current = ctx.getImageData(0, 0, canvas.width, canvas.height);
  };

  const restoreSnapshot = () => {
    const canvas = canvasRef.current;
    if (!canvas || !snapshotRef.current) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.putImageData(snapshotRef.current, 0, 0);
  };

  const saveHistory = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    historyRef.current.push(imgData);
    if (historyRef.current.length > 20) {
      historyRef.current.shift();
    }
    redoHistoryRef.current = [];
    setCanUndo(historyRef.current.length > 0);
    setCanRedo(false);
  };

  const handleUndo = () => {
    const canvas = canvasRef.current;
    if (!canvas || historyRef.current.length === 0) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const undoneState = historyRef.current.pop();
    if (undoneState) {
      redoHistoryRef.current.push(undoneState);
      setCanRedo(true);
    }
    if (historyRef.current.length > 0) {
      const prevState = historyRef.current[historyRef.current.length - 1];
      ctx.putImageData(prevState, 0, 0);
    } else {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setCanUndo(historyRef.current.length > 0);
  };

  const handleRedo = () => {
    const canvas = canvasRef.current;
    if (!canvas || redoHistoryRef.current.length === 0) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const restored = redoHistoryRef.current.pop();
    if (!restored) return;
    historyRef.current.push(restored);
    ctx.putImageData(restored, 0, 0);
    setCanUndo(historyRef.current.length > 0);
    setCanRedo(redoHistoryRef.current.length > 0);
  };

  const drawRawLine = (x0, y0, x1, y1, color, size, emit = true) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.closePath();

    if (emit && socketRef.current) {
      socketRef.current.emit('whiteboard_draw_line', {
        roomId,
        x0,
        y0,
        x1,
        y1,
        color,
        size,
      });
    }
  };

  const drawArrow = (fromX, fromY, toX, toY, color, size) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const headLength = 16;
    const dx = toX - fromX;
    const dy = toY - fromY;
    const angle = Math.atan2(dy, dx);

    ctx.beginPath();
    ctx.moveTo(fromX, fromY);
    ctx.lineTo(toX, toY);
    ctx.lineTo(toX - headLength * Math.cos(angle - Math.PI / 6), toY - headLength * Math.sin(angle - Math.PI / 6));
    ctx.moveTo(toX, toY);
    ctx.lineTo(toX - headLength * Math.cos(angle + Math.PI / 6), toY - headLength * Math.sin(angle + Math.PI / 6));
    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.closePath();
  };

  const getCanvasCoords = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e) => {
    const coords = getCanvasCoords(e);
    isDrawingRef.current = true;
    startPointRef.current = coords;
    saveSnapshot();

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    if (activeTool === 'marker') {
      ctx.globalAlpha = 0.4;
    } else {
      ctx.globalAlpha = 1.0;
    }

    if (activeTool === 'pen' || activeTool === 'marker' || activeTool === 'eraser') {
      const color = activeTool === 'eraser' ? '#FFFFFF' : selectedColor;
      drawRawLine(coords.x, coords.y, coords.x + 0.1, coords.y + 0.1, color, getLineWidth(), true);
    }
  };

  const handlePointerMove = (e) => {
    if (!isDrawingRef.current) return;
    const coords = getCanvasCoords(e);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    if (activeTool === 'pen' || activeTool === 'marker' || activeTool === 'eraser') {
      const color = activeTool === 'eraser' ? '#FFFFFF' : selectedColor;
      drawRawLine(startPointRef.current.x, startPointRef.current.y, coords.x, coords.y, color, getLineWidth(), true);
      startPointRef.current = coords;
    } else {
      // Shape Preview
      restoreSnapshot();
      ctx.strokeStyle = selectedColor;
      ctx.lineWidth = getLineWidth();
      ctx.lineCap = 'round';

      if (activeTool === 'line') {
        ctx.beginPath();
        ctx.moveTo(startPointRef.current.x, startPointRef.current.y);
        ctx.lineTo(coords.x, coords.y);
        ctx.stroke();
        ctx.closePath();
      } else if (activeTool === 'arrow') {
        drawArrow(startPointRef.current.x, startPointRef.current.y, coords.x, coords.y, selectedColor, getLineWidth());
      } else if (activeTool === 'rect') {
        ctx.beginPath();
        ctx.strokeRect(
          startPointRef.current.x,
          startPointRef.current.y,
          coords.x - startPointRef.current.x,
          coords.y - startPointRef.current.y
        );
        ctx.closePath();
      } else if (activeTool === 'circle') {
        const radiusX = Math.abs(coords.x - startPointRef.current.x) / 2;
        const radiusY = Math.abs(coords.y - startPointRef.current.y) / 2;
        const centerX = Math.min(startPointRef.current.x, coords.x) + radiusX;
        const centerY = Math.min(startPointRef.current.y, coords.y) + radiusY;
        ctx.beginPath();
        ctx.ellipse(centerX, centerY, radiusX, radiusY, 0, 0, 2 * Math.PI);
        ctx.stroke();
        ctx.closePath();
      }
    }
  };

  const handlePointerUp = () => {
    if (isDrawingRef.current) {
      isDrawingRef.current = false;
      saveHistory();
    }
  };

  const clearCanvasLocally = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    historyRef.current = [];
    redoHistoryRef.current = [];
    setCanUndo(false);
    setCanRedo(false);
  };

  const handleClearBoard = () => {
    clearCanvasLocally();
    if (socketRef.current) {
      socketRef.current.emit('whiteboard_cleared', { roomId });
    }
  };

  const handleSendChat = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!newChatText.trim()) return;

    const msg = {
      id: Date.now(),
      sender: user?.name || (isTrainer ? 'Prof. Neha' : 'Aarav Kumar'),
      text: newChatText.trim(),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      isTrainer,
    };

    setChatMessages((prev) => [...prev, msg]);
    if (socketRef.current) {
      socketRef.current.emit('send_message', { roomId, msg });
    }
    setNewChatText('');
  };

  const webScreenStreamRef = useRef(null);
  const webScreenTimerRef = useRef(null);

  const handleToggleWebScreenShare = async () => {
    if (isScreenSharing) {
      if (webScreenTimerRef.current) clearInterval(webScreenTimerRef.current);
      if (webScreenStreamRef.current) {
        webScreenStreamRef.current.getTracks().forEach((t) => t.stop());
        webScreenStreamRef.current = null;
      }
      setIsScreenSharing(false);
      setScreenFrame(null);
      if (socketRef.current) {
        socketRef.current.emit('screen_share_state', { roomId, active: false });
      }
      if (apiHost) {
        fetch(`${apiHost}/api/sessions/${roomId}/screen-frame`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ active: false }),
        }).catch(() => {});
      }
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) return;
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      webScreenStreamRef.current = stream;
      handleSwitchMode('screen');
      setIsScreenSharing(true);
      const vid = document.createElement('video');
      vid.srcObject = stream;
      vid.muted = true;
      vid.play();
      const c = document.createElement('canvas');
      c.width = 960;
      c.height = 540;
      const ctx = c.getContext('2d');
      webScreenTimerRef.current = setInterval(() => {
        if (vid.readyState >= 2) {
          ctx.drawImage(vid, 0, 0, c.width, c.height);
          const frame = c.toDataURL('image/jpeg', 0.65);
          setScreenFrame(frame);
          if (socketRef.current) {
            socketRef.current.emit('screen_frame', { roomId, frame });
          }
          if (apiHost) {
            fetch(`${apiHost}/api/sessions/${roomId}/screen-frame`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ active: true, frame }),
            }).catch(() => {});
          }
        }
      }, 450);
      stream.getVideoTracks()[0].onended = () => {
        clearInterval(webScreenTimerRef.current);
        setIsScreenSharing(false);
        setScreenFrame(null);
        if (apiHost) {
          fetch(`${apiHost}/api/sessions/${roomId}/screen-frame`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ active: false }),
          }).catch(() => {});
        }
      };
    } catch (e) {}
  };

  const handleResolveSingleHandRaise = async (rh) => {
    setRaisedHands((prev) => prev.filter((item) => item.studentId !== rh.studentId));
    if (socketRef.current) {
      socketRef.current.emit('student_hand_raise', {
        roomId,
        studentId: rh.studentId,
        name: rh.name,
        handRaised: false,
      });
    }
    if (apiHost) {
      try {
        await fetch(`${apiHost}/api/sessions/${roomId}/hand-raise`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ studentId: rh.studentId, name: rh.name, handRaised: false }),
        });
      } catch (e) {}
    }
  };

  if (isTrainer) {
    return (
      <TrainerMeetStudio
        user={user}
        roomId={roomId}
        classTitle={classTitle}
        batchName={batchName}
        apiHost={apiHost}
        participantsCount={participantsCount}
        participantsList={participantsList}
        pendingJoinRequests={pendingJoinRequests}
        admissionToast={admissionToast}
        setAdmissionToast={setAdmissionToast}
        raisedHands={raisedHands}
        isMicOn={isMicOn}
        isCameraOn={isCameraOn}
        bindPipVideoRef={bindPipVideoRef}
        isScreenSharing={isScreenSharing}
        screenFrame={screenFrame}
        canvasRef={canvasRef}
        activeTool={activeTool}
        setActiveTool={setActiveTool}
        selectedColor={selectedColor}
        setSelectedColor={setSelectedColor}
        penWeight={penWeight}
        setPenWeight={setPenWeight}
        eraserWeight={eraserWeight}
        setEraserWeight={setEraserWeight}
        showGrid={showGrid}
        setShowGrid={setShowGrid}
        chatMessages={chatMessages}
        newChatText={newChatText}
        setNewChatText={setNewChatText}
        onSendChat={handleSendChat}
        onToggleMic={handleToggleMic}
        onToggleCamera={handleToggleCamera}
        onToggleScreenShare={handleToggleWebScreenShare}
        onRespondJoin={handleTrainerRespondJoin}
        onSwitchMode={handleSwitchMode}
        onEndClass={handleEndClass}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onUndo={handleUndo}
        onRedo={handleRedo}
        canUndo={canUndo}
        canRedo={canRedo}
        onClearBoard={handleClearBoard}
        onResolveRaisedHand={handleResolveSingleHandRaise}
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
      user={user}
      roomId={roomId}
      classTitle={classTitle}
      batchName={batchName}
      participantsCount={participantsCount}
      participantsList={participantsList}
      trainerName={session?.trainerName || 'Prof. Neha Sharma'}
      trainerAvatar={session?.trainerAvatar || './assets/trainer_avatar.jpg'}
      isMicOn={isMicOn}
      isCameraOn={isCameraOn}
      bindPipVideoRef={bindPipVideoRef}
      isHandRaised={isHandRaised}
      viewMode={viewMode}
      setViewMode={setViewMode}
      screenFrame={screenFrame}
      remoteVideoFrame={remoteVideoFrame}
      remoteTrainerCameraOn={remoteTrainerCameraOn}
      remoteTrainerMicOn={remoteTrainerMicOn}
      canvasRef={canvasRef}
      chatMessages={chatMessages}
      newChatText={newChatText}
      setNewChatText={setNewChatText}
      onSendChat={handleSendChat}
      onToggleMic={handleToggleMic}
      onToggleCamera={handleToggleCamera}
      onToggleHandRaise={handleToggleHandRaise}
      onLeave={onLeave}
      activeReactions={activeReactions}
      onSendReaction={handleSendReaction}
      incomingReplyToast={incomingReplyToast}
      onDismissReplyToast={() => setIncomingReplyToast(null)}
    />
  );

  return (
    <div className="h-screen max-h-screen w-full overflow-hidden bg-[#F8FAFC] text-slate-900 flex flex-col font-sans select-none">
      {/* ========================================================================= */}
      {/* 1. TOP HEADER BAR (Reference Image Top) */}
      {/* ========================================================================= */}
      <header className="min-h-14 flex-shrink-0 bg-white border-b border-slate-200/80 px-3 sm:px-6 py-1.5 flex items-center justify-between gap-2 sm:gap-3 shadow-xs z-30">
        {/* Left: LIVE pill + Topic title + Participants Badge */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          {/* LIVE Red Pill */}
          <div className="px-2.5 sm:px-3 py-1 bg-[#FF3B30] text-white rounded-full text-[10px] sm:text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm shrink-0">
            <span className="w-1.5 sm:w-2 h-1.5 sm:h-2 rounded-full bg-white animate-pulse" />
            <span>LIVE</span>
          </div>

          {/* Topic Title & Batch */}
          <div className="truncate min-w-0 max-w-[110px] sm:max-w-xs md:max-w-md">
            <h1 className="text-xs sm:text-sm font-black text-slate-900 truncate leading-tight">
              {classTitle}
            </h1>
            <p className="hidden sm:block text-[10px] text-slate-500 font-semibold truncate">
              {batchName}
            </p>
          </div>

          {/* Active Student Count Badge */}
          <div className="px-2 sm:px-2.5 py-1 bg-[#E8FAF0] border border-emerald-200/80 text-emerald-800 rounded-full text-[11px] sm:text-xs font-bold flex items-center gap-1 shrink-0">
            <FiUsers className="w-3 sm:w-3.5 h-3 sm:h-3.5 text-emerald-600" />
            <span>{participantsCount}</span>
          </div>
        </div>

        {/* Right: Main Area button + Ask Trainer button */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('whiteboard')}
            className={`px-2.5 sm:px-3.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold transition-all shadow-sm whitespace-nowrap ${
              viewMode === 'whiteboard'
                ? 'bg-[#1877F2] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Main Area
          </button>

          <button
            type="button"
            onClick={() => setIsDrawerOpen(!isDrawerOpen)}
            className="px-2.5 sm:px-3.5 py-1.5 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl text-[11px] sm:text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm whitespace-nowrap"
          >
            <span>Ask Trainer</span>
            <span className="w-2 h-2 rounded-full bg-amber-400" />
          </button>
        </div>
      </header>

      {/* ========================================================================= */}
      {/* 2. WHITEBOARD TOOL PALETTE (Full Responsive Layout - No Scroll) */}
      {/* ========================================================================= */}
      {viewMode === 'whiteboard' && (
        <div className="flex-shrink-0 w-full max-w-5xl mx-auto px-4 pt-2.5 pb-1 z-20">
          {/* DESKTOP STREAMLINED SINGLE-ROW TOOLBAR (lg and up) */}
          <div className="hidden lg:flex items-center justify-between gap-3 bg-white border border-slate-200/90 rounded-2xl px-4 py-2 shadow-xs">
            {/* 7 Tools */}
            <div className="flex items-center gap-1">
              {[
                { id: 'pen', label: 'Pen', icon: 'M12 19l7-7 3 3-7 7-3-3z M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z' },
                { id: 'marker', label: 'Marker', icon: 'M14 2l4 4L7 17H3v-4L14 2z' },
                { id: 'eraser', label: 'Eraser', icon: 'M20 20H7L3 16C2 15 2 13 3 12L13 2L22 11L16 17' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTool(t.id)}
                  className={`px-3 py-1.5 rounded-xl font-bold text-xs transition-all flex items-center gap-1.5 ${
                    activeTool === t.id
                      ? 'bg-[#0066FF] text-white shadow-xs'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <path d={t.icon} />
                  </svg>
                  <span>{t.label}</span>
                </button>
              ))}

              <div className="h-4 w-px bg-slate-200 mx-1" />

              {[
                { id: 'line', label: 'Line', symbol: '—' },
                { id: 'arrow', label: 'Arrow', symbol: '↗' },
                { id: 'rect', label: 'Rect', symbol: '□' },
                { id: 'circle', label: 'Circle', symbol: '○' },
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setActiveTool(s.id)}
                  className={`px-2.5 py-1.5 rounded-xl font-bold text-xs transition-all flex items-center gap-1 ${
                    activeTool === s.id
                      ? 'bg-[#0066FF] text-white shadow-xs'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="font-black leading-none">{s.symbol}</span>
                  <span>{s.label}</span>
                </button>
              ))}
            </div>

            {/* Colors Palette & Sizes */}
            <div className="flex items-center gap-3 border-x border-slate-100 px-3">
              <div className="flex items-center gap-1.5">
                {COLOR_PALETTE.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => {
                      setSelectedColor(c.hex);
                      if (activeTool === 'eraser') setActiveTool('pen');
                    }}
                    className={`w-6 h-6 rounded-full transition-all ${
                      selectedColor === c.hex
                        ? 'ring-2 ring-slate-900 ring-offset-2 scale-110 shadow-xs'
                        : 'hover:scale-110'
                    }`}
                    style={{ backgroundColor: c.hex }}
                    title={c.name}
                  />
                ))}
              </div>

              {/* Sizes */}
              <div className="flex items-center gap-0.5 bg-slate-100 p-0.5 rounded-lg">
                {['S', 'M', 'L'].map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setStrokeSize(sz)}
                    className={`w-6 h-6 rounded text-[11px] font-bold transition-all ${
                      strokeSize === sz ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>

            {/* Actions: Grid, Undo, Clear */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowGrid(!showGrid)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                  showGrid ? 'bg-blue-50 text-blue-600 border border-blue-200' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                # Grid
              </button>

              <button
                type="button"
                onClick={handleUndo}
                className="px-2.5 py-1 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-lg text-xs font-bold transition-all flex items-center gap-1"
              >
                <span>↺ Undo</span>
              </button>

              <button
                type="button"
                onClick={handleClearBoard}
                className="px-3.5 py-1 bg-[#FF3B30] hover:bg-red-600 text-white rounded-lg text-xs font-bold transition-all flex items-center gap-1 shadow-xs"
              >
                <FiTrash2 className="w-3 h-3" />
                <span>Clear</span>
              </button>
            </div>
          </div>

          {/* MOBILE / TABLET COMPACT CARD (< lg screens) */}
          <div className="lg:hidden bg-white border border-slate-200/90 rounded-2xl p-2.5 shadow-xs space-y-2">
            {/* Row 1: Tools */}
            <div className="grid grid-cols-7 gap-1">
              {[
                { id: 'pen', label: 'Pen', sym: 'Pen' },
                { id: 'marker', label: 'Marker', sym: 'Marker' },
                { id: 'eraser', label: 'Eraser', sym: 'Eraser' },
                { id: 'line', label: 'Line', sym: '—' },
                { id: 'arrow', label: 'Arrow', sym: '↗' },
                { id: 'rect', label: 'Rect', sym: '□' },
                { id: 'circle', label: 'Circle', sym: '○' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTool(t.id)}
                  className={`py-1.5 px-0.5 rounded-xl text-center font-bold text-[9px] sm:text-[10px] truncate transition-all ${
                    activeTool === t.id
                      ? 'bg-[#0066FF] text-white shadow-xs'
                      : 'bg-slate-50 text-slate-700'
                  }`}
                >
                  {t.sym}
                </button>
              ))}
            </div>

            {/* Row 2: Colors + Sizes + Actions */}
            <div className="flex items-center justify-between gap-1 pt-1 border-t border-slate-100">
              <div className="flex items-center gap-1.5 overflow-x-auto">
                {COLOR_PALETTE.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => {
                      setSelectedColor(c.hex);
                      if (activeTool === 'eraser') setActiveTool('pen');
                    }}
                    className={`w-5 h-5 rounded-full flex-shrink-0 transition-all ${
                      selectedColor === c.hex ? 'ring-2 ring-slate-900 ring-offset-1 scale-110' : ''
                    }`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>

              <div className="flex items-center gap-1 flex-shrink-0">
                <button
                  type="button"
                  onClick={handleUndo}
                  className="px-2 py-0.5 bg-slate-100 text-slate-700 text-[10px] font-bold rounded"
                >
                  ↺
                </button>
                <button
                  type="button"
                  onClick={handleClearBoard}
                  className="px-2 py-0.5 bg-[#FF3B30] text-white text-[10px] font-bold rounded"
                >
                  Clear
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. MAIN CANVAS / VIEWPORT STAGE (Flex-1 and strictly bounds within screen) */}
      {/* ========================================================================= */}
      <main className="flex-1 min-h-0 w-full max-w-5xl mx-auto px-4 py-1.5 flex flex-col relative overflow-hidden">
        {/* Floating Trainer Live Admission Popup */}
        {isTrainer && pendingJoinRequests.length > 0 && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-40 w-[92%] max-w-md bg-white/95 backdrop-blur-md border border-blue-200 rounded-2xl p-3.5 shadow-2xl space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-blue-600 animate-ping" />
                <span className="text-xs font-black text-slate-900">
                  Student Join Request ({pendingJoinRequests.length})
                </span>
              </div>
              <span className="text-[10px] font-semibold text-slate-400">Waiting for approval</span>
            </div>
            <div className="space-y-1.5 max-h-28 overflow-y-auto">
              {pendingJoinRequests.map((req) => {
                const sId = req.instituteId || req.studentId;
                return (
                  <div
                    key={sId}
                    className="bg-slate-50 border border-slate-200/70 rounded-xl p-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-black text-slate-900 truncate">{req.name || 'Student'}</div>
                      <div className="text-[10px] text-slate-500 font-mono truncate">{sId}</div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleTrainerRespondJoin(req, false)}
                        className="px-2.5 py-1 rounded-lg bg-slate-200 hover:bg-rose-100 text-slate-700 hover:text-rose-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <FiX className="w-3 h-3" />
                        <span>Decline</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTrainerRespondJoin(req, true)}
                        className="px-3 py-1 rounded-lg bg-[#2F80ED] hover:bg-blue-600 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <FiCheck className="w-3 h-3" />
                        <span>Accept</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Floating Trainer Student Query (Raised Hand) Pill (Shown ONLY on Trainer Side) */}
        {isTrainer && raisedHands.length > 0 && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-full bg-slate-900/95 text-white border border-amber-400/60 shadow-2xl flex items-center gap-2.5 backdrop-blur-md">
            <span className="w-6 h-6 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center text-sm shrink-0 animate-bounce">
              ✋
            </span>
            <span className="text-xs font-black tracking-tight text-white whitespace-nowrap">
              {raisedHands.map((h) => h.name).join(', ')} (Query)
            </span>
            <button
              type="button"
              onClick={() => {
                setDrawerTab('chat');
                setIsDrawerOpen(true);
              }}
              className="px-2.5 py-1 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black hover:bg-amber-300 cursor-pointer"
            >
              Reply
            </button>
            <button
              type="button"
              onClick={() => handleDismissHandRaise()}
              className="px-2 py-1 rounded-full bg-slate-700 text-white text-[10px] font-bold hover:bg-slate-600 cursor-pointer"
            >
              OK
            </button>
          </div>
        )}

        {/* Trainer Admission Confirmation Toast */}
        {isTrainer && admissionToast && (
          <div className="absolute top-3 right-6 z-40 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold shadow-lg flex items-center gap-2">
            <FiCheck className="w-4 h-4" />
            <span>{admissionToast}</span>
          </div>
        )}

        <div
          ref={canvasContainerRef}
          className="flex-1 min-h-0 w-full bg-white border border-slate-200/90 rounded-[28px] sm:rounded-[32px] shadow-sm relative overflow-hidden flex items-center justify-center"
        >
          {viewMode === 'whiteboard' ? (
            <div className="w-full h-full relative flex items-center justify-center">
              {/* Dotted Grid Background */}
              {showGrid && (
                <div
                  className="absolute inset-0 pointer-events-none opacity-25"
                  style={{
                    backgroundImage: 'radial-gradient(#94a3b8 1.5px, transparent 1.5px)',
                    backgroundSize: '22px 22px',
                  }}
                />
              )}

              {/* HTML5 Interactive Drawing Canvas */}
              <canvas
                ref={canvasRef}
                width={1600}
                height={1000}
                onMouseDown={handlePointerDown}
                onMouseMove={handlePointerMove}
                onMouseUp={handlePointerUp}
                onMouseLeave={handlePointerUp}
                onTouchStart={handlePointerDown}
                onTouchMove={handlePointerMove}
                onTouchEnd={handlePointerUp}
                className="w-full h-full cursor-crosshair touch-none"
              />

              {/* Bottom-Left Tool Badge */}
              <div className="absolute bottom-4 left-4 z-10 px-3 py-1.5 bg-slate-900/90 text-white rounded-xl text-[11px] font-bold backdrop-blur-md flex items-center gap-1.5 shadow-md">
                <span>Active: {activeTool.toUpperCase()} • {strokeSize === 'S' ? '3px' : strokeSize === 'M' ? '6px' : '10px'}</span>
              </div>

              {/* Bottom-Right Floating PiP Instructor Video Bubble */}
              <div className="absolute bottom-4 right-4 z-10 flex flex-col items-center">
                <div className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-full p-1 ring-4 ring-pink-200 bg-white shadow-xl overflow-hidden">
                  <img
                    src="./assets/trainer_avatar.jpg"
                    alt="Prof. Neha Sharma"
                    className="w-full h-full rounded-full object-cover"
                  />
                  {/* PiP Badge */}
                  <div className="absolute bottom-0 right-1/2 translate-x-1/2 px-2 py-0.5 bg-blue-600 text-white font-black text-[9px] rounded-full shadow-md whitespace-nowrap flex items-center gap-1">
                    <span>Prof</span>
                    <FiMic className="w-2.5 h-2.5" />
                  </div>
                </div>
              </div>
            </div>
          ) : viewMode === 'screen' ? (
            /* Screen Share Mode */
            <div className="w-full h-full bg-slate-950 flex items-center justify-center p-4 relative">
              {screenFrame ? (
                <img
                  src={screenFrame.startsWith('data:') ? screenFrame : `data:image/jpeg;base64,${screenFrame}`}
                  alt="Live Screen Stream"
                  className="max-h-full max-w-full object-contain rounded-xl shadow-2xl"
                />
              ) : (
                <div className="text-center space-y-3 p-6 text-slate-400">
                  <FiMonitor className="w-12 h-12 text-slate-600 mx-auto" />
                  <div className="text-sm font-bold text-slate-200">Waiting for Live Screen Broadcast...</div>
                  <p className="text-xs text-slate-500 max-w-xs">
                    Trainer's mobile device or desktop broadcast will stream here in real time.
                  </p>
                </div>
              )}
            </div>
          ) : (
            /* Trainer Full Camera Mode */
            <div className="w-full h-full bg-slate-900 flex items-center justify-center p-4 relative">
              <div className="relative w-full max-w-md h-72 rounded-3xl overflow-hidden shadow-2xl">
                <img
                  src="./assets/trainer_avatar.jpg"
                  alt="Prof. Neha Full Video"
                  className="w-full h-full object-cover"
                />
                <div className="absolute bottom-4 left-4 px-3 py-1 bg-black/60 backdrop-blur-md rounded-full text-white text-xs font-bold">
                  Prof. Neha Sharma (Live Host)
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* ========================================================================= */}
      {/* 4. MODE SWITCHER BAR (Screen Share | Whiteboard | Trainer Video) - Trainer Only */}
      {/* ========================================================================= */}
      {isTrainer && (
        <div className="flex-shrink-0 w-full max-w-5xl mx-auto px-4 py-1 z-20">
          <div className="bg-white border border-slate-200/90 rounded-2xl p-1 flex items-center justify-between shadow-xs max-w-md mx-auto">
            {/* Screen Share */}
            <button
              type="button"
              onClick={() => handleSwitchMode('screen')}
              className={`flex-1 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                viewMode === 'screen'
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <FiMonitor className="w-3.5 h-3.5" />
              <span>Screen Share</span>
            </button>

            {/* Whiteboard */}
            <button
              type="button"
              onClick={() => handleSwitchMode('whiteboard')}
              className={`flex-1 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                viewMode === 'whiteboard'
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M12 19l7-7 3 3-7 7-3-3z" />
                <path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z" />
              </svg>
              <span>Whiteboard</span>
            </button>

            {/* Trainer Video */}
            <button
              type="button"
              onClick={() => handleSwitchMode('video')}
              className={`flex-1 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                viewMode === 'video'
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <FiVideo className="w-3.5 h-3.5" />
              <span>Trainer Video</span>
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5. BOTTOM CONTROL DOCK (Mute Mic, Video Toggle, End/Leave Class) */}
      {/* ========================================================================= */}
      <footer className="flex-shrink-0 w-full max-w-5xl mx-auto px-3 sm:px-4 pb-3 pt-1 flex items-center justify-between gap-2 sm:gap-3 flex-wrap z-20">
        {/* Left: Circular Mic and Camera Toggle Buttons */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          {/* Mic */}
          <button
            type="button"
            onClick={() => setIsMicOn(!isMicOn)}
            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full border border-slate-200/90 flex items-center justify-center transition-all shadow-sm ${
              isMicOn
                ? 'bg-white text-emerald-600 border-emerald-300 ring-2 ring-emerald-100'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
            title={isMicOn ? 'Mute Microphone' : 'Unmute Microphone'}
          >
            {isMicOn ? <FiMic className="w-4 h-4" /> : <FiMicOff className="w-4 h-4 text-slate-500" />}
          </button>

          {/* Camera */}
          <button
            type="button"
            onClick={() => setIsCameraOn(!isCameraOn)}
            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full border border-slate-200/90 flex items-center justify-center transition-all shadow-sm ${
              isCameraOn
                ? 'bg-white text-emerald-600 border-emerald-300 ring-2 ring-emerald-100'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
            title={isCameraOn ? 'Turn Camera Off' : 'Turn Camera On'}
          >
            {isCameraOn ? <FiVideo className="w-4 h-4" /> : <FiVideoOff className="w-4 h-4 text-slate-500" />}
          </button>

          {/* Student Hand Raise = Has Query for Trainer */}
          {!isTrainer && (
            <button
              type="button"
              onClick={handleToggleHandRaise}
              className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full border flex items-center justify-center transition-all shadow-sm cursor-pointer ${
                isHandRaised
                  ? 'bg-amber-400 border-amber-500 text-slate-950 ring-4 ring-amber-400/30'
                  : 'bg-slate-100 border-slate-200/90 text-slate-700 hover:bg-slate-200'
              }`}
              title={isHandRaised ? 'Lower Hand' : 'Raise Hand (Query for Trainer)'}
            >
              <FiHand className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Right: Only Trainer has End Class button (No Leave Class option on Student side) */}
        {isTrainer ? (
          <button
            type="button"
            onClick={handleEndClass}
            className="px-6 py-2.5 bg-[#FF3B30] hover:bg-red-600 text-white rounded-full font-black text-xs sm:text-sm flex items-center gap-2 shadow-lg shadow-red-500/25 transition-all transform active:scale-95 cursor-pointer"
          >
            <span className="w-3 h-3 bg-white rounded-xs inline-block" />
            <span>End Class</span>
          </button>
        ) : (
          <div className="px-4 py-2 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Live Class</span>
          </div>
        )}
      </footer>

      {/* ========================================================================= */}
      {/* 6. ASK TRAINER / CHAT & RESOURCES SLIDE DRAWER */}
      {/* ========================================================================= */}
      {isDrawerOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex justify-end">
          <div className="w-full max-w-sm bg-white h-full shadow-2xl flex flex-col justify-between border-l border-slate-200 animate-in slide-in-from-right duration-200">
            {/* Drawer Header */}
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black text-slate-900">Live Classroom Hub</h3>
                <p className="text-[10px] text-slate-500 font-semibold">{participantsCount} Students in Session</p>
              </div>
              <button
                type="button"
                onClick={() => setIsDrawerOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-800 rounded-xl"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>

            {/* Drawer Tabs */}
            <div className="flex border-b border-slate-100 p-2 gap-1 bg-slate-50">
              <button
                type="button"
                onClick={() => setDrawerTab('chat')}
                className={`flex-1 py-1.5 text-xs font-bold rounded-xl transition-all ${
                  drawerTab === 'chat' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                }`}
              >
                Discussion
              </button>
              <button
                type="button"
                onClick={() => setDrawerTab('classmates')}
                className={`flex-1 py-1.5 text-xs font-bold rounded-xl transition-all ${
                  drawerTab === 'classmates' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                }`}
              >
                Classmates
              </button>
              <button
                type="button"
                onClick={() => setDrawerTab('notes')}
                className={`flex-1 py-1.5 text-xs font-bold rounded-xl transition-all ${
                  drawerTab === 'notes' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                }`}
              >
                Notes
              </button>
            </div>

            {/* Tab Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {drawerTab === 'chat' && (
                <div className="space-y-3">
                  {chatMessages.map((m) => (
                    <div
                      key={m.id}
                      className={`p-3 rounded-2xl text-xs space-y-1 ${
                        m.isTrainer
                          ? 'bg-blue-50 border border-blue-100 text-blue-900'
                          : 'bg-slate-50 border border-slate-200/70 text-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[10px] font-bold">
                        <span className={m.isTrainer ? 'text-blue-700' : 'text-slate-600'}>
                          {m.sender} {m.isTrainer && '• Faculty'}
                        </span>
                        <span className="text-slate-400">{m.time}</span>
                      </div>
                      <p className="leading-relaxed">{m.text}</p>
                    </div>
                  ))}
                </div>
              )}

              {drawerTab === 'classmates' && (
                <div className="space-y-2">
                  <div className="p-3 bg-blue-50 rounded-2xl flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <img src="./assets/trainer_avatar.jpg" alt="Prof" className="w-8 h-8 rounded-full object-cover" />
                      <div>
                        <div className="text-xs font-bold text-slate-900">Prof. Neha Sharma</div>
                        <div className="text-[10px] text-blue-600 font-semibold">Faculty Host</div>
                      </div>
                    </div>
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  </div>

                  {['Aarav Kumar (You)', 'Priya Sharma', 'Rohan Mehta', 'Sneha Gupta'].map((name) => (
                    <div key={name} className="p-3 bg-slate-50 rounded-2xl flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center">
                          {name[0]}
                        </div>
                        <span className="text-xs font-semibold text-slate-800">{name}</span>
                      </div>
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    </div>
                  ))}
                </div>
              )}

              {drawerTab === 'notes' && (
                <div className="space-y-3">
                  {notes.length === 0 ? (
                    <div className="text-center py-12 text-xs text-slate-400">
                      No study materials attached to this live session yet.
                    </div>
                  ) : (
                    notes.map((n) => (
                      <div key={n._id || n.id} className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                        <div className="truncate">
                          <div className="text-xs font-bold text-slate-900 truncate">{n.title}</div>
                          <div className="text-[10px] text-slate-400">By {n.author || 'Trainer'}</div>
                        </div>
                        {n.fileUrl && (
                          <a href={n.fileUrl} target="_blank" rel="noreferrer" className="p-1.5 bg-blue-600 text-white rounded-lg">
                            <FiDownload className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Chat Send Form */}
            {drawerTab === 'chat' && (
              <form onSubmit={handleSendChat} className="p-3 bg-white border-t border-slate-100 flex items-center gap-2">
                <input
                  type="text"
                  value={newChatText}
                  onChange={(e) => setNewChatText(e.target.value)}
                  placeholder="Ask a question..."
                  className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                />
                <button
                  type="submit"
                  className="p-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl transition-all"
                >
                  <FiSend className="w-4 h-4" />
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
