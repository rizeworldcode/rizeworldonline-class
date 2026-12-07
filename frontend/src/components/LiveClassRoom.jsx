import React, { useState, useEffect, useRef, useCallback } from 'react';
import { io } from 'socket.io-client';
import { getInitialApiBase, resolveWorkingApiBase } from '../apiConfig.js';

const WHITEBOARD_COLORS = [
  { hex: '#111827', name: 'Black' },
  { hex: '#F15A24', name: 'Orange' },
  { hex: '#0066FF', name: 'Blue' },
  { hex: '#2E7D32', name: 'Green' },
  { hex: '#DC2626', name: 'Red' },
  { hex: '#9333EA', name: 'Purple' },
  { hex: '#D97706', name: 'Amber' },
  { hex: '#0D9488', name: 'Teal' },
];

const WHITEBOARD_TOOLS = [
  { id: 'pen', icon: '✏️', label: 'Pen' },
  { id: 'marker', icon: '🖍️', label: 'Marker' },
  { id: 'eraser', icon: '🧽', label: 'Eraser' },
  { id: 'line', icon: '📏', label: 'Line' },
  { id: 'arrow', icon: '↗️', label: 'Arrow' },
  { id: 'rect', icon: '▭', label: 'Rect' },
  { id: 'circle', icon: '◯', label: 'Circle' },
];

export default function LiveClassRoom({ user, session, onLeave }) {
  const [activeTab, setActiveTab] = useState('stage'); // 'stage' | 'ask_trainer'
  const [mainMode, setMainMode] = useState('screen'); // 'screen' | 'whiteboard' | 'video'
  const [participantCount, setParticipantCount] = useState(28);

  // Audio / Video / Screen Share Live Hardware States
  const [isMicOn, setIsMicOn] = useState(false);
  const [isCameraOn, setIsCameraOn] = useState(false);
  const [cameraFacing, setCameraFacing] = useState('user'); // 'user' (front) | 'environment' (back)
  const [micVolume, setMicVolume] = useState(0); // 0 - 100 live mic level meter
  const [isSystemScreenSharing, setIsSystemScreenSharing] = useState(false);
  const [sharedScreenFrame, setSharedScreenFrame] = useState(null); // base64 image from MediaProjection or File
  const [remoteVideoFrame, setRemoteVideoFrame] = useState(null); // base64 image from remote camera
  const [remoteTrainerCameraOn, setRemoteTrainerCameraOn] = useState(false);
  const [remoteTrainerMicOn, setRemoteTrainerMicOn] = useState(true);
  const [mediaStatusMsg, setMediaStatusMsg] = useState('');

  // Map of active student & trainer camera streams: { [senderId]: { id, name, role, frame, isCameraOn, isMicOn } }
  const [remoteCameras, setRemoteCameras] = useState({});
  // Which mini camera tile is clicked to expand BIG into full main stage (null = normal stage)
  const [expandedTileId, setExpandedTileId] = useState(null);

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
  const [selectedStudentId, setSelectedStudentId] = useState('RW-STU-2026');
  const [trainerReplyInput, setTrainerReplyInput] = useState('');

  // ========================================================
  // STUDENT JOIN REQUESTS QUEUE (Trainer Admission Control)
  // ========================================================
  const [pendingJoinRequests, setPendingJoinRequests] = useState([
    {
      instituteId: 'RW-STU-2026',
      name: 'Aarav Kumar',
      batch: 'AI & Digital Marketing',
      requestedAt: 'Just now',
    },
  ]);
  const [admissionToast, setAdmissionToast] = useState('');

  // ========================================================
  // RICH WHITEBOARD STATE (Pen, Marker, Eraser, Shapes, Color, Size, Grid, Clear)
  // ========================================================
  const canvasRef = useRef(null);
  const [wbTool, setWbTool] = useState('pen'); // 'pen' | 'marker' | 'eraser' | 'line' | 'arrow' | 'rect' | 'circle'
  const [penColor, setPenColor] = useState('#F15A24');
  const [penSize, setPenSize] = useState(3);
  const [showGrid, setShowGrid] = useState(true);
  const [pipMinimized, setPipMinimized] = useState(false);

  const isDrawingRef = useRef(false);
  const startPosRef = useRef({ x: 0, y: 0 });
  const lastPosRef = useRef({ x: 0, y: 0 });
  const snapshotRef = useRef(null);
  const actionsHistoryRef = useRef([]);

  // Socket reference
  const socketRef = useRef(null);

  const isTrainer = user?.role === 'trainer';
  const roomId = session?.roomId || session?.sessionId || 'SES-LIVE-101';
  const batchName = session?.batch || 'AI & Digital Marketing';

  const [apiHost, setApiHost] = useState(getInitialApiBase());

  useEffect(() => {
    resolveWorkingApiBase().then((host) => setApiHost(host));
  }, []);

  // Render a single whiteboard action (freehand stroke, eraser, or geometric shape)
  const renderActionOnCtx = useCallback((ctx, action) => {
    if (!ctx || !action) return;
    ctx.save();

    const tool = action.tool || 'pen';
    if (tool === 'eraser') {
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = (action.size || 4) * 5;
      ctx.globalAlpha = 1.0;
    } else if (tool === 'marker') {
      ctx.strokeStyle = action.color || '#F15A24';
      ctx.lineWidth = (action.size || 4) * 3.5;
      ctx.globalAlpha = 0.35;
    } else {
      ctx.strokeStyle = action.color || '#F15A24';
      ctx.lineWidth = action.size || 3;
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
      const headLen = Math.max(12, (action.size || 3) * 3.5);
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

  // Redraw entire canvas from history
  const redrawAllHistory = useCallback(
    (historyList) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      (historyList || []).forEach((act) => renderActionOnCtx(ctx, act));
    },
    [renderActionOnCtx]
  );

  // Sync canvas internal pixel dimensions when Whiteboard mode opens
  useEffect(() => {
    if (mainMode === 'whiteboard' && activeTab === 'stage') {
      const canvas = canvasRef.current;
      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          canvas.width = rect.width;
          canvas.height = rect.height;
          redrawAllHistory(actionsHistoryRef.current);
        }
      }
    }
  }, [mainMode, activeTab, redrawAllHistory]);

  // Initialize Socket.io Connection
  useEffect(() => {
    const socket = io(apiHost, {
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      socket.emit('join_class', {
        roomId,
        user: {
          instituteId: user?.instituteId || (isTrainer ? 'RW-TRN-104' : 'RW-STU-2026'),
          name: user?.name || (isTrainer ? 'Prof. Neha Sharma' : 'Aarav Kumar'),
          role: user?.role || 'student',
        },
      });
    });

    socket.on('room_state', ({ participantCount: count, mode }) => {
      if (count) setParticipantCount(count);
      if (mode) setMainMode(mode);
    });

    socket.on('mode_switched', ({ mode }) => {
      setMainMode(mode);
    });

    socket.on('new_message', (msg) => {
      setMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev, msg];
      });
    });

    socket.on('my_questions', (list) => {
      if (list && list.length) setMessages(list);
    });

    socket.on('trainer_received_question', (msg) => {
      setTrainerQuestionsByStudent((prev) => {
        const currentList = prev[msg.studentId] || [];
        if (currentList.some((m) => m.id === msg.id)) return prev;
        return { ...prev, [msg.studentId]: [...currentList, msg] };
      });
      setSelectedStudentId((curr) => curr || msg.studentId);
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
      }
    });

    socket.on('screen_share_state', ({ active }) => {
      setIsSystemScreenSharing(!!active);
      if (!active) {
        setSharedScreenFrame(null);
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
      setRemoteCameras((prev) => {
        if (rCam === false) {
          const copy = { ...prev };
          delete copy[sId];
          return copy;
        }
        return {
          ...prev,
          [sId]: {
            ...(prev[sId] || {}),
            id: sId,
            name: senderName || prev[sId]?.name || 'Student',
            role: senderRole || prev[sId]?.role || 'student',
            isCameraOn: typeof rCam === 'boolean' ? rCam : prev[sId]?.isCameraOn,
            isMicOn: typeof rMic === 'boolean' ? rMic : prev[sId]?.isMicOn,
          },
        };
      });
    });

    // Receive and play live Microphone Audio Chunk
    socket.on('audio_chunk', ({ audio }) => {
      if (audio) {
        try {
          const snd = new Audio(audio);
          snd.play().catch(() => {});
        } catch (e) {
          // ignore audio playback error
        }
      }
    });

    // Receive whiteboard action (stroke or shape)
    socket.on('whiteboard_action', (action) => {
      actionsHistoryRef.current.push(action);
      const canvas = canvasRef.current;
      if (canvas) {
        renderActionOnCtx(canvas.getContext('2d'), action);
      }
    });

    // Legacy draw line listener
    socket.on('whiteboard_draw_line', (line) => {
      const action = { tool: 'pen', ...line };
      actionsHistoryRef.current.push(action);
      const canvas = canvasRef.current;
      if (canvas) {
        renderActionOnCtx(canvas.getContext('2d'), action);
      }
    });

    // Receive full history (on join or undo)
    socket.on('whiteboard_history', (history) => {
      actionsHistoryRef.current = history || [];
      redrawAllHistory(actionsHistoryRef.current);
    });

    socket.on('whiteboard_cleared', () => {
      actionsHistoryRef.current = [];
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

    return () => {
      socket.disconnect();
    };
  }, [apiHost, roomId, user, isTrainer, renderActionOnCtx, redrawAllHistory]);

  // Pointer coordinates helper
  const getCanvasPoint = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const touch = e.touches?.[0] || e.changedTouches?.[0];
    const clientX = touch ? touch.clientX : e.clientX;
    const clientY = touch ? touch.clientY : e.clientY;
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  };

  // Start Drawing (Freehand or Shape)
  const handleStartDraw = (e) => {
    if (!isTrainer) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Ensure canvas pixel width/height matches CSS layout box
    const rect = canvas.getBoundingClientRect();
    if (canvas.width !== Math.round(rect.width) || canvas.height !== Math.round(rect.height)) {
      canvas.width = Math.round(rect.width);
      canvas.height = Math.round(rect.height);
      redrawAllHistory(actionsHistoryRef.current);
    }

    const pt = getCanvasPoint(e);
    isDrawingRef.current = true;
    startPosRef.current = pt;
    lastPosRef.current = pt;

    // Save pixel snapshot for live shape drag preview
    const ctx = canvas.getContext('2d');
    snapshotRef.current = ctx.getImageData(0, 0, canvas.width, canvas.height);
  };

  // Move Drawing
  const handleDrawMove = (e) => {
    if (!isDrawingRef.current || !isTrainer) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const pt = getCanvasPoint(e);

    const isFreehand = wbTool === 'pen' || wbTool === 'marker' || wbTool === 'eraser';

    if (isFreehand) {
      const action = {
        tool: wbTool,
        x0: lastPosRef.current.x,
        y0: lastPosRef.current.y,
        x1: pt.x,
        y1: pt.y,
        color: penColor,
        size: penSize,
      };

      renderActionOnCtx(ctx, action);
      actionsHistoryRef.current.push(action);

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
        x0: startPosRef.current.x,
        y0: startPosRef.current.y,
        x1: pt.x,
        y1: pt.y,
        color: penColor,
        size: penSize,
      };
      renderActionOnCtx(ctx, previewAction);
      lastPosRef.current = pt;
    }
  };

  // End Drawing (Commit geometric shape if shape tool active)
  const handleEndDraw = () => {
    if (!isDrawingRef.current || !isTrainer) return;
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
          x0: startPosRef.current.x,
          y0: startPosRef.current.y,
          x1: lastPosRef.current.x,
          y1: lastPosRef.current.y,
          color: penColor,
          size: penSize,
        };
        renderActionOnCtx(ctx, finalShapeAction);
        actionsHistoryRef.current.push(finalShapeAction);

        if (socketRef.current) {
          socketRef.current.emit('whiteboard_action', {
            roomId,
            action: finalShapeAction,
          });
        }
      }
    }
  };

  // Undo last stroke/shape
  const handleUndoWhiteboard = () => {
    if (actionsHistoryRef.current.length === 0) return;
    actionsHistoryRef.current.pop();
    redrawAllHistory(actionsHistoryRef.current);
    if (socketRef.current) {
      socketRef.current.emit('whiteboard_undo', { roomId });
    }
  };

  // Clear entire whiteboard
  const handleClearWhiteboard = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    actionsHistoryRef.current = [];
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

  // Switch Main Area Mode (Trainer only)
  const handleSwitchMode = (mode) => {
    setMainMode(mode);
    if (socketRef.current) {
      socketRef.current.emit('switch_mode', { roomId, mode });
    }
  };

  // =========================================================================
  // 1. REAL CAMERA VIDEO CALL (Hardware getUserMedia + Live Socket Frame Relay)
  // =========================================================================
  const attachStreamToVideos = useCallback((stream) => {
    if (localVideoRef.current && stream) {
      localVideoRef.current.srcObject = stream;
      localVideoRef.current.play().catch(() => {});
    }
    if (pipVideoRef.current && stream) {
      pipVideoRef.current.srcObject = stream;
      pipVideoRef.current.play().catch(() => {});
    }
    if (expandedVideoRef.current && stream) {
      expandedVideoRef.current.srcObject = stream;
      expandedVideoRef.current.play().catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (isCameraOn && cameraStreamRef.current) {
      attachStreamToVideos(cameraStreamRef.current);
    }
  }, [isCameraOn, mainMode, activeTab, pipMinimized, expandedTileId, attachStreamToVideos]);

  const myInstituteId = user?.instituteId || (isTrainer ? 'RW-TRN-104' : 'RW-STU-2026');
  const myDisplayName = user?.name || (isTrainer ? 'Prof. Neha Sharma' : 'Aarav Kumar');

  const stopCameraStream = useCallback(() => {
    if (videoIntervalRef.current) {
      clearInterval(videoIntervalRef.current);
      videoIntervalRef.current = null;
    }
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current = null;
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
            width: { ideal: 360 },
            height: { ideal: 480 },
          },
          audio: false,
        });

        cameraStreamRef.current = stream;
        setIsCameraOn(true);
        setMediaStatusMsg('📹 Your Camera is ON (Tap your mini screen to make it BIG)');
        setTimeout(() => setMediaStatusMsg(''), 3000);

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

        // Capture live video frames onto offscreen canvas and relay over Socket.IO (~4 FPS)
        const offCanvas = document.createElement('canvas');
        offCanvas.width = 240;
        offCanvas.height = 320;
        const offCtx = offCanvas.getContext('2d');

        if (videoIntervalRef.current) clearInterval(videoIntervalRef.current);
        videoIntervalRef.current = setInterval(() => {
          const vid =
            localVideoRef.current || pipVideoRef.current || expandedVideoRef.current;
          if (vid && vid.readyState >= 2 && socketRef.current) {
            offCtx.drawImage(vid, 0, 0, offCanvas.width, offCanvas.height);
            const jpegData = offCanvas.toDataURL('image/jpeg', 0.5);
            socketRef.current.emit('video_frame', {
              roomId,
              frame: jpegData,
              senderId: myInstituteId,
              senderRole: user?.role || 'student',
              senderName: myDisplayName,
            });
          }
        }, 260);
      } catch (err) {
        setMediaStatusMsg('⚠️ Allow Camera permission in Android Settings to stream video.');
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
      } catch (e) {}
      mediaRecorderRef.current = null;
    }
    if (audioContextRef.current) {
      try {
        audioContextRef.current.close();
      } catch (e) {}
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
        senderRole: user?.role || 'student',
      });
    }
  }, [roomId, isCameraOn, user]);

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
      setMediaStatusMsg('🎙️ Live Microphone Active — Speaking...');
      setTimeout(() => setMediaStatusMsg(''), 2500);

      if (socketRef.current) {
        socketRef.current.emit('media_state', {
          roomId,
          isMicOn: true,
          isCameraOn,
          senderRole: user?.role || 'student',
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

      // Stream live 1-second audio chunks over Socket.IO to all participants
      if (typeof window.MediaRecorder !== 'undefined') {
        const startSegmentRecorder = () => {
          if (!micStreamRef.current) return;
          try {
            const recorder = new MediaRecorder(micStreamRef.current);
            mediaRecorderRef.current = recorder;
            const chunks = [];
            recorder.ondataavailable = (ev) => {
              if (ev.data && ev.data.size > 0) chunks.push(ev.data);
            };
            recorder.onstop = () => {
              if (chunks.length > 0 && socketRef.current && micStreamRef.current) {
                const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
                const reader = new FileReader();
                reader.onloadend = () => {
                  if (reader.result && socketRef.current) {
                    socketRef.current.emit('audio_chunk', {
                      roomId,
                      audio: reader.result,
                      senderId: user?.instituteId || 'trainer',
                    });
                  }
                };
                reader.readAsDataURL(blob);
              }
              if (micStreamRef.current) {
                setTimeout(startSegmentRecorder, 50);
              }
            };
            recorder.start();
            setTimeout(() => {
              if (recorder.state === 'recording') {
                recorder.stop();
              }
            }, 950);
          } catch (e) {
            // fallback if mimeType unsupported
          }
        };
        startSegmentRecorder();
      }
    } catch (err) {
      setMediaStatusMsg('⚠️ Allow Microphone permission in Android Settings to speak.');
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
    const timer = setInterval(async () => {
      try {
        const res = await fetch(`${apiHost}/api/sessions/${roomId}/screen-frame`);
        const data = await res.json();
        if (data && data.active && data.frame) {
          setSharedScreenFrame(data.frame);
          setIsSystemScreenSharing(true);
        } else if (data && data.active === false && isSystemScreenSharing && !isTrainer) {
          setIsSystemScreenSharing(false);
          setSharedScreenFrame(null);
        }
      } catch (e) {
        // ignore network poll error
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
      if (socketRef.current) {
        socketRef.current.emit('screen_share_state', { roomId, active: false });
      }
      return;
    }

    // 1. Inside Android APK: Use Native Android Foreground Service MediaProjection
    // Automatically minimizes app to background so Trainer can open ANY app or file on their phone!
    if (window.AndroidNative?.startSystemScreenShareWithConfig) {
      handleSwitchMode('screen');
      window.AndroidNative.startSystemScreenShareWithConfig(apiHost, roomId, true);
      setMediaStatusMsg(
        '📱 Tap "Start Now" — App will minimize to background & stream whatever you open on your phone!'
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
        setSharedScreenFrame(reader.result);
        setIsSystemScreenSharing(true);
        if (socketRef.current) {
          socketRef.current.emit('screen_frame', {
            roomId,
            frame: reader.result,
          });
        }
        setMediaStatusMsg(`📂 Presenting file: ${file.name}`);
        setTimeout(() => setMediaStatusMsg(''), 3500);
      }
    };
    reader.readAsDataURL(file);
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
      setAdmissionToast(`✓ Accepted ${studentReq.name} (${studentReq.instituteId}) into Live Class`);
    } else {
      setAdmissionToast(`✕ Declined ${studentReq.name}'s join request`);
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

  return (
    <div
      className="flex-1 flex flex-col justify-between bg-neutral-950 text-white h-full overflow-hidden select-none relative"
      style={{ fontFamily: "'Poppins', 'Plus Jakarta Sans', sans-serif" }}
    >
      {/* 1. TOP HEADER BAR: "LIVE | Batch name" (Red Badge) & Quality Status */}
      <div className="bg-neutral-900/90 px-4 pt-3.5 pb-2.5 border-b border-neutral-800 flex items-center justify-between shrink-0 z-30 backdrop-blur-md">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-600 text-white text-[11px] font-bold shadow-md">
            <span className="w-2 h-2 rounded-full bg-white animate-pulse"></span>
            <span>LIVE | {batchName}</span>
          </div>
          <span className="text-[11px] text-neutral-400 font-medium">
            {participantCount} Students
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[10px] font-semibold flex items-center gap-1">
            <span>●</span> Adaptive HD
          </span>

          {/* Mobile Screen Switcher (Stage vs Ask Trainer) */}
          <div className="flex p-0.5 rounded-lg bg-neutral-800 border border-neutral-700 text-[10px] font-bold">
            <button
              type="button"
              onClick={() => setActiveTab('stage')}
              className={`px-2 py-1 rounded-md transition ${
                activeTab === 'stage' ? 'bg-[#0066FF] text-white' : 'text-neutral-400'
              }`}
            >
              Main Area
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ask_trainer')}
              className={`px-2 py-1 rounded-md transition flex items-center gap-1 ${
                activeTab === 'ask_trainer' ? 'bg-[#008080] text-white' : 'text-neutral-400'
              }`}
            >
              <span>Ask Trainer</span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#FFC107]"></span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. BODY CONTENT AREA */}
      <div className="flex-1 flex flex-col overflow-hidden relative">
        {/* ===================================================================== */}
        {/* TRAINER LIVE ADMISSION POPUP: Incoming Student Join Requests          */}
        {/* ===================================================================== */}
        {isTrainer && pendingJoinRequests.length > 0 && (
          <div className="mx-3 mt-2.5 p-3 rounded-2xl bg-neutral-900/95 border-2 border-[#FFC107] shadow-2xl z-30 space-y-2 animate-fade-in">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#FFC107] animate-ping"></span>
                <span className="text-xs font-extrabold text-[#FFC107] uppercase tracking-wider">
                  Student Join Request ({pendingJoinRequests.length})
                </span>
              </div>
              <span className="text-[10px] text-neutral-400">Waiting to enter class</span>
            </div>

            <div className="space-y-2 max-h-36 overflow-y-auto">
              {pendingJoinRequests.map((req) => (
                <div
                  key={req.instituteId}
                  className="bg-neutral-800/90 border border-neutral-700 rounded-xl p-2.5 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-[#0066FF] text-white flex items-center justify-center font-bold text-xs shrink-0">
                      {req.name
                        .split(' ')
                        .map((n) => n[0])
                        .join('')
                        .slice(0, 2)}
                    </div>
                    <div>
                      <div className="text-xs font-bold text-white leading-tight">
                        {req.name}
                      </div>
                      <div className="text-[10px] text-neutral-400">
                        ID: <span className="text-neutral-200 font-semibold">{req.instituteId}</span> •{' '}
                        {req.batch}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleTrainerRespondJoin(req, false)}
                      className="px-2.5 py-1.5 rounded-lg bg-neutral-700 hover:bg-red-600/80 text-neutral-200 hover:text-white text-[11px] font-bold transition"
                    >
                      Decline
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTrainerRespondJoin(req, true)}
                      className="px-3 py-1.5 rounded-lg bg-[#2E7D32] hover:bg-emerald-600 text-white text-[11px] font-bold shadow-md transition flex items-center gap-1"
                    >
                      <span>✓ Accept</span>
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
            <span>{admissionToast}</span>
            <button
              type="button"
              onClick={() => setAdmissionToast('')}
              className="text-[10px] underline font-bold ml-2"
            >
              OK
            </button>
          </div>
        )}

        {/* Media / Hardware Status Toast */}
        {mediaStatusMsg && (
          <div className="mx-3 mt-2 px-3.5 py-2 rounded-xl bg-[#0066FF] text-white text-xs font-semibold flex items-center justify-between shadow-lg z-30">
            <span>{mediaStatusMsg}</span>
            <button
              type="button"
              onClick={() => setMediaStatusMsg('')}
              className="text-[10px] underline font-bold ml-2"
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
          <div className="flex-1 flex flex-col justify-between p-2.5 relative">
            <div className="flex-1 rounded-2xl bg-neutral-900 border border-neutral-800 overflow-hidden relative flex flex-col shadow-2xl">
              {/* ===================================================================== */}
              {/* FLOATING MINI CAMERA STRIP (Trainer + Students who turned Camera ON)  */}
              {/* Tap ANY particular mini screen to make it BIG (Full Stage View)!      */}
              {/* ===================================================================== */}
              <div
                className={`absolute right-2.5 z-30 flex flex-col gap-2 max-h-[78%] overflow-y-auto pr-0.5 ${
                  mainMode === 'whiteboard' ? 'bottom-3' : 'top-3'
                }`}
              >
                {/* 1. Trainer Mini Screen */}
                <div
                  onClick={() =>
                    setExpandedTileId((curr) =>
                      curr === 'RW-TRN-104' ? null : 'RW-TRN-104'
                    )
                  }
                  className={`w-24 h-28 rounded-xl bg-neutral-950/90 border-2 shadow-xl overflow-hidden cursor-pointer transition-all relative flex flex-col justify-between p-1.5 shrink-0 ${
                    expandedTileId === 'RW-TRN-104'
                      ? 'border-[#FFC107] ring-2 ring-[#FFC107]/40'
                      : 'border-neutral-700 hover:border-[#0066FF]'
                  }`}
                >
                  <div className="flex items-center justify-between text-[8px] font-bold text-white px-0.5 z-10 bg-black/50 rounded">
                    <span>Trainer</span>
                    <span className={isMicOn || remoteTrainerMicOn ? 'text-emerald-400' : 'text-red-400'}>
                      {isMicOn || remoteTrainerMicOn ? '🎙️' : '🔇'}
                    </span>
                  </div>

                  {isTrainer && isCameraOn ? (
                    <video
                      ref={pipVideoRef}
                      autoPlay
                      playsInline
                      muted
                      className="absolute inset-0 w-full h-full object-cover z-0"
                    />
                  ) : remoteVideoFrame || remoteCameras['RW-TRN-104']?.frame ? (
                    <img
                      src={remoteCameras['RW-TRN-104']?.frame || remoteVideoFrame}
                      alt="Trainer Live Video"
                      className="absolute inset-0 w-full h-full object-cover z-0"
                    />
                  ) : (
                    <div className="flex-1 flex flex-col items-center justify-center">
                      <div className="w-8 h-8 rounded-full bg-[#2E7D32] flex items-center justify-center font-bold text-[11px] text-white shadow">
                        NS
                      </div>
                      <span className="text-[8px] text-neutral-300 font-medium mt-0.5">
                        Prof. Neha
                      </span>
                    </div>
                  )}

                  <div className="text-[7px] font-bold text-center text-white bg-black/75 rounded py-0.5 z-10">
                    {expandedTileId === 'RW-TRN-104' ? '↙ Tap to Shrink' : '⤢ Tap to Big'}
                  </div>
                </div>

                {/* 2. Local Student Mini Camera Screen (When logged in as Student and Camera is ON) */}
                {!isTrainer && isCameraOn && (
                  <div
                    onClick={() =>
                      setExpandedTileId((curr) =>
                        curr === myInstituteId ? null : myInstituteId
                      )
                    }
                    className={`w-24 h-28 rounded-xl bg-neutral-950/90 border-2 shadow-xl overflow-hidden cursor-pointer transition-all relative flex flex-col justify-between p-1.5 shrink-0 ${
                      expandedTileId === myInstituteId
                        ? 'border-[#FFC107] ring-2 ring-[#FFC107]/40'
                        : 'border-[#0066FF]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[8px] font-bold text-white px-1 z-10 bg-[#0066FF]/85 rounded">
                      <span className="truncate">You (Student)</span>
                      <span>{isMicOn ? '🎙️' : '📹'}</span>
                    </div>
                    <video
                      ref={localVideoRef}
                      autoPlay
                      playsInline
                      muted
                      className="absolute inset-0 w-full h-full object-cover z-0"
                    />
                    <div className="text-[7px] font-bold text-center text-white bg-black/75 rounded py-0.5 z-10">
                      {expandedTileId === myInstituteId ? '↙ Tap to Shrink' : '⤢ Tap to Big'}
                    </div>
                  </div>
                )}

                {/* 3. All Connected Student Mini Camera Screens (Only shown when Student turns Camera ON!) */}
                {Object.values(remoteCameras)
                  .filter((cam) => cam.role === 'student' && cam.isCameraOn && cam.id !== myInstituteId)
                  .map((studentCam) => {
                    const isExpanded = expandedTileId === studentCam.id;
                    return (
                      <div
                        key={studentCam.id}
                        onClick={() =>
                          setExpandedTileId((curr) =>
                            curr === studentCam.id ? null : studentCam.id
                          )
                        }
                        className={`w-24 h-28 rounded-xl bg-neutral-950/90 border-2 shadow-xl overflow-hidden cursor-pointer transition-all relative flex flex-col justify-between p-1.5 shrink-0 ${
                          isExpanded
                            ? 'border-[#FFC107] ring-2 ring-[#FFC107]/40'
                            : 'border-[#0066FF] hover:border-amber-400'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[8px] font-bold text-white px-1 z-10 bg-[#0066FF]/85 rounded">
                          <span className="truncate">{studentCam.name.split(' ')[0]}</span>
                          <span>{studentCam.isMicOn ? '🎙️' : '📹'}</span>
                        </div>

                        {studentCam.frame ? (
                          <img
                            src={studentCam.frame}
                            alt={studentCam.name}
                            className="absolute inset-0 w-full h-full object-cover z-0"
                          />
                        ) : (
                          <div className="flex-1 flex flex-col items-center justify-center bg-gradient-to-b from-blue-950 to-slate-900">
                            <div className="w-8 h-8 rounded-full bg-[#0066FF] flex items-center justify-center font-bold text-[11px] text-white shadow">
                              {studentCam.name
                                .split(' ')
                                .map((n) => n[0])
                                .join('')
                                .slice(0, 2)}
                            </div>
                            <span className="text-[8px] text-blue-200 font-semibold mt-0.5 truncate px-1">
                              {studentCam.name}
                            </span>
                          </div>
                        )}

                        <div className="text-[7px] font-bold text-center text-white bg-black/75 rounded py-0.5 z-10">
                          {isExpanded ? '↙ Tap to Shrink' : '⤢ Tap to Big'}
                        </div>
                      </div>
                    );
                  })}
              </div>

              {/* ===================================================================== */}
              {/* EXPANDED BIG CAMERA OVERLAY (When ANY Mini Screen is Clicked!)        */}
              {/* ===================================================================== */}
              {expandedTileId && (
                <div className="absolute inset-0 z-20 bg-neutral-950 flex flex-col justify-between overflow-hidden animate-fade-in">
                  {(() => {
                    const isLocalTile =
                      (expandedTileId === 'RW-TRN-104' && isTrainer) ||
                      expandedTileId === myInstituteId;
                    const remoteTile = remoteCameras[expandedTileId];
                    const tileName =
                      expandedTileId === 'RW-TRN-104'
                        ? 'Prof. Neha Sharma (Trainer)'
                        : isLocalTile
                        ? `${myDisplayName} (You • Student)`
                        : `${remoteTile?.name || 'Student'} (${expandedTileId})`;
                    const tileRole =
                      expandedTileId === 'RW-TRN-104' ? 'TRAINER CAMERA' : 'STUDENT CAMERA';

                    return (
                      <>
                        {/* Top Bar inside Big Expanded Camera View */}
                        <div className="p-3 pr-28 flex items-center justify-between bg-gradient-to-b from-black/80 to-transparent z-10">
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold text-white ${
                                expandedTileId === 'RW-TRN-104' ? 'bg-[#2E7D32]' : 'bg-[#0066FF]'
                              }`}
                            >
                              ● {tileRole} (FULL VIEW)
                            </span>
                            <span className="text-xs font-bold text-white truncate">
                              {tileName}
                            </span>
                          </div>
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
                          ) : (
                            <div className="flex flex-col items-center justify-center space-y-3 p-6 text-center">
                              <div
                                className={`w-24 h-24 rounded-full flex items-center justify-center text-3xl font-extrabold text-white shadow-2xl border-4 ${
                                  expandedTileId === 'RW-TRN-104'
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
                              <div className="text-base font-bold text-white">{tileName}</div>
                              {isLocalTile && !isCameraOn && (
                                <button
                                  type="button"
                                  onClick={handleToggleCamera}
                                  className="px-4 py-2 rounded-xl bg-[#0066FF] text-white text-xs font-bold shadow-lg"
                                >
                                  📷 Turn On My Camera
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
                            <span>↙ Minimize to Mini Screen</span>
                          </button>

                          {isLocalTile && isCameraOn && (
                            <button
                              type="button"
                              onClick={handleFlipCamera}
                              className="px-3 py-2 rounded-xl bg-white/20 text-white text-xs font-bold backdrop-blur-sm"
                            >
                              🔄 Flip Camera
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
                <div className="flex-1 p-3.5 bg-gradient-to-br from-neutral-950 via-slate-900 to-neutral-950 flex flex-col justify-between overflow-hidden">
                  <div className="flex items-center justify-between gap-2 pr-24">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-md text-white text-[10px] font-bold ${
                          isSystemScreenSharing ? 'bg-red-600 animate-pulse' : 'bg-[#0066FF]'
                        }`}
                      >
                        {isSystemScreenSharing ? '● LIVE MOBILE SCREEN' : 'SCREEN SHARE'}
                      </span>
                      <span className="text-[11px] text-neutral-300 font-mono truncate">
                        {isSystemScreenSharing
                          ? 'Streaming Full Device Screen (All Apps)'
                          : 'Meta_Campaign_Scaling_Live.deck'}
                      </span>
                    </div>
                  </div>

                  {/* Trainer Cross-App Screen Share & Floating Pen Control Bar */}
                  {isTrainer && (
                    <div className="my-2 space-y-1.5 z-20 pr-24">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleToggleSystemScreenShare}
                          className={`px-3 py-2 rounded-xl text-xs font-bold shadow-md transition flex items-center gap-1.5 ${
                            isSystemScreenSharing
                              ? 'bg-red-600 text-white hover:bg-red-700'
                              : 'bg-gradient-to-r from-[#F15A24] to-[#FF7043] text-white hover:opacity-95'
                          }`}
                        >
                          <span>
                            {isSystemScreenSharing
                              ? '⏹ Stop Background Share'
                              : '📱 Share Phone Screen (+ Floating Pen)'}
                          </span>
                        </button>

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
                          className={`px-3 py-2 rounded-xl text-xs font-bold border shadow-sm transition flex items-center gap-1.5 ${
                            screenMarkAllowed
                              ? 'bg-[#2E7D32] border-emerald-400 text-white'
                              : 'bg-neutral-800 border-neutral-700 text-amber-300 hover:bg-neutral-700'
                          }`}
                        >
                          <span>{screenMarkAllowed ? '✍️ Pen Mark: ALLOWED' : '✏️ Pen (Mark Allow)'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="px-2.5 py-2 rounded-xl bg-neutral-800 border border-neutral-700 text-neutral-200 text-xs font-bold hover:bg-neutral-700 transition"
                        >
                          📂 File
                        </button>
                      </div>

                      {/* When Trainer selects "Pen (Mark Allow)", show Color Markers & Clear Markings bar */}
                      {screenMarkAllowed && (
                        <div className="flex items-center justify-between gap-2 bg-neutral-900/95 border border-emerald-500/40 px-2.5 py-1.5 rounded-xl">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-bold text-emerald-400">Pen Color:</span>
                            {['#F15A24', '#DC2626', '#0066FF', '#22C55E', '#FACC15'].map((c) => (
                              <button
                                key={c}
                                type="button"
                                onClick={() => setScreenMarkColor(c)}
                                style={{ backgroundColor: c }}
                                className={`w-4 h-4 rounded-full transition ${
                                  screenMarkColor === c ? 'ring-2 ring-white scale-110' : ''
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
                            className="px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold"
                          >
                            🗑️ Clear Marks
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Live Shared Mobile Screen Stream View (when Trainer shares phone screen or file) */}
                  {sharedScreenFrame ? (
                    <div className="flex-1 my-1 rounded-xl bg-black border border-neutral-800 overflow-hidden flex items-center justify-center relative">
                      <img
                        src={sharedScreenFrame}
                        alt="Live Shared Mobile Screen"
                        className="max-w-full max-h-full object-contain"
                      />
                      <div className="absolute bottom-2 left-2.5 px-2.5 py-1 rounded-lg bg-black/75 text-emerald-400 text-[10px] font-bold backdrop-blur-sm">
                        ● Live Screen Stream Active (Switch to any app or file on your phone)
                      </div>
                    </div>
                  ) : (
                    /* Default Slide Presentation View before System Screen Share is started */
                    <div className="my-auto space-y-3 p-4 rounded-xl bg-neutral-900/90 border border-neutral-800">
                      <div className="text-xs text-[#FFC107] font-bold uppercase tracking-wider">
                        Module 4.2 • Meta Advantage+ Budget Optimization
                      </div>
                      <div className="text-base font-extrabold text-white leading-snug">
                        Scaling Daily ROAS with AI Dynamic Creative Testing
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[11px] pt-1">
                        <div className="bg-neutral-800 p-2 rounded-lg">
                          <span className="text-neutral-400">Targeting Strategy:</span>
                          <div className="font-semibold text-emerald-400 mt-0.5">
                            Broad Audience + Pixel Signal
                          </div>
                        </div>
                        <div className="bg-neutral-800 p-2 rounded-lg">
                          <span className="text-neutral-400">Avg Cost per Acquisition:</span>
                          <div className="font-semibold text-[#0066FF] mt-0.5">
                            Reduced by 34.2%
                          </div>
                        </div>
                      </div>
                      {isTrainer && (
                        <div className="pt-2 border-t border-neutral-800 text-[11px] text-amber-300">
                          💡 Tip: Tap <b>"📱 Share Full Phone Screen"</b> above to broadcast your entire phone screen when you switch to other apps, PDFs, or files!
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-between text-[11px] text-neutral-400 pt-1">
                    <span>
                      {isSystemScreenSharing
                        ? 'Floating RizePen active over all apps'
                        : 'Trainer is sharing screen with audio'}
                    </span>
                    <span className="text-emerald-400 font-semibold">● Real-time Stream Active</span>
                  </div>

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
                    className={`absolute inset-0 w-full h-full z-10 ${
                      screenMarkAllowed ? 'pointer-events-auto cursor-crosshair touch-none' : 'pointer-events-none'
                    }`}
                  />
                </div>
              )}

              {/* Mode 2: Full-Featured Interactive Whiteboard Canvas */}
              {mainMode === 'whiteboard' && (
                <div className="flex-1 bg-white relative flex flex-col overflow-hidden">
                  {/* MULTI-ROW WHITEBOARD STUDIO TOOLBAR FOR TRAINER */}
                  {isTrainer && (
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
                              className={`py-1 px-1 rounded-lg text-[10px] font-bold border transition flex flex-col items-center justify-center leading-tight ${
                                active
                                  ? 'bg-[#0066FF] text-white border-[#0066FF] shadow-sm'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                              }`}
                            >
                              <span className="text-xs">{t.icon}</span>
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
                              className={`w-5 h-5 rounded-full shrink-0 transition ${
                                penColor === c.hex && wbTool !== 'eraser'
                                  ? 'ring-2 ring-offset-1 ring-slate-900 scale-110'
                                  : 'border border-white shadow-sm'
                              }`}
                            />
                          ))}
                        </div>

                        {/* Thickness selector (Thin, Medium, Thick) */}
                        <div className="flex items-center gap-1 shrink-0">
                          {[
                            { size: 2, label: 'S' },
                            { size: 4, label: 'M' },
                            { size: 7, label: 'L' },
                          ].map((s) => (
                            <button
                              key={s.size}
                              type="button"
                              onClick={() => setPenSize(s.size)}
                              className={`w-6 h-6 rounded-md text-[10px] font-bold border transition ${
                                penSize === s.size
                                  ? 'bg-slate-800 text-white border-slate-800'
                                  : 'bg-white text-slate-600 border-slate-200'
                              }`}
                            >
                              {s.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Row 3: Grid Toggle, Undo, & Separate Prominent Clear All Whiteboard Feature */}
                      <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/80">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setShowGrid(!showGrid)}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition ${
                              showGrid
                                ? 'bg-blue-50 text-[#0066FF] border-blue-200'
                                : 'bg-white text-slate-600 border-slate-200'
                            }`}
                          >
                            # Grid
                          </button>

                          <button
                            type="button"
                            onClick={handleUndoWhiteboard}
                            className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 text-[10px] font-bold hover:bg-slate-50"
                          >
                            ↩ Undo Stroke
                          </button>
                        </div>

                        {/* Separate Prominent Clear All Whiteboard Button */}
                        <button
                          type="button"
                          onClick={handleClearWhiteboard}
                          className="px-3 py-1 rounded-lg bg-red-600 text-white text-[10px] font-bold shadow-sm hover:bg-red-700 transition flex items-center gap-1"
                        >
                          <span>🗑️ Clear All Board</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Active Tool Indicator Badge at Bottom-Left of Canvas */}
                  <div className="absolute bottom-2.5 left-2.5 z-10 pointer-events-none">
                    <span className="px-2.5 py-1 rounded-lg bg-slate-900/80 text-white text-[10px] font-semibold backdrop-blur-sm shadow">
                      {isTrainer
                        ? `Active: ${wbTool.toUpperCase()} ${wbTool === 'eraser' ? '(Erase Mode)' : `• ${penSize}px`}`
                        : '✍️ Live Trainer Whiteboard Sync'}
                    </span>
                  </div>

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
                    style={
                      showGrid
                        ? {
                            backgroundImage:
                              'radial-gradient(#cbd5e1 1.25px, transparent 1.25px)',
                            backgroundSize: '18px 18px',
                          }
                        : undefined
                    }
                    className="flex-1 w-full h-full bg-white cursor-crosshair touch-none"
                  />
                </div>
              )}

              {/* Mode 3: Trainer Full Video Stage (Real Hardware Camera Video Call) */}
              {mainMode === 'video' && (
                <div className="flex-1 bg-neutral-950 flex flex-col items-center justify-center relative overflow-hidden">
                  {isCameraOn ? (
                    <>
                      <video
                        ref={localVideoRef}
                        autoPlay
                        playsInline
                        muted
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between bg-black/70 backdrop-blur-md px-3.5 py-2 rounded-xl">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping"></span>
                          <span className="text-xs font-bold text-white">
                            {user?.name || 'Prof. Neha Sharma'} (Live Camera)
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={handleFlipCamera}
                          className="px-2.5 py-1 rounded-lg bg-white/20 text-white text-[11px] font-bold"
                        >
                          🔄 Flip Cam
                        </button>
                      </div>
                    </>
                  ) : remoteVideoFrame ? (
                    <>
                      <img
                        src={remoteVideoFrame}
                        alt="Live Video Stream"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute bottom-3 left-3 bg-black/70 backdrop-blur-md px-3 py-1.5 rounded-xl text-xs font-bold text-emerald-400">
                        ● Live Video Call Active
                      </div>
                    </>
                  ) : (
                    <div className="p-6 flex flex-col items-center justify-center space-y-3 text-center">
                      <div className="w-24 h-24 rounded-full bg-[#2E7D32] flex items-center justify-center text-3xl font-extrabold text-white shadow-2xl border-4 border-emerald-500/40">
                        NS
                      </div>
                      <div className="space-y-1">
                        <h4 className="text-base font-bold text-white">Prof. Neha Sharma</h4>
                        <p className="text-xs text-neutral-400">
                          Senior Faculty • AI &amp; Performance Marketing
                        </p>
                        <div className="pt-2">
                          <button
                            type="button"
                            onClick={handleToggleCamera}
                            className="px-4 py-2 rounded-xl bg-[#2E7D32] text-white text-xs font-bold shadow-lg hover:bg-emerald-600 transition"
                          >
                            📷 Turn On Live Camera Video
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Quick Mode Switcher for Trainer */}
            {isTrainer && (
              <div className="mt-2 grid grid-cols-3 gap-2 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => handleSwitchMode('screen')}
                  className={`py-2 rounded-xl transition ${
                    mainMode === 'screen'
                      ? 'bg-[#0066FF] text-white shadow-md'
                      : 'bg-neutral-900 border border-neutral-800 text-neutral-300'
                  }`}
                >
                  🖥️ Screen Share
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchMode('whiteboard')}
                  className={`py-2 rounded-xl transition ${
                    mainMode === 'whiteboard'
                      ? 'bg-[#F15A24] text-white shadow-md'
                      : 'bg-neutral-900 border border-neutral-800 text-neutral-300'
                  }`}
                >
                  📝 Whiteboard
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchMode('video')}
                  className={`py-2 rounded-xl transition ${
                    mainMode === 'video'
                      ? 'bg-[#2E7D32] text-white shadow-md'
                      : 'bg-neutral-900 border border-neutral-800 text-neutral-300'
                  }`}
                >
                  📹 Trainer Video
                </button>
              </div>
            )}
          </div>
        ) : (
          /* ======================================================== */
          /* "ASK TRAINER" PANEL (Student Messages: Trainer Only)      */
          /* ======================================================== */
          <div className="flex-1 flex flex-col justify-between bg-neutral-900/95 p-3.5 space-y-3">
            <div className="bg-[#008080] text-white rounded-xl px-4 py-2.5 flex items-center justify-between shadow-md">
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-sm">Ask Trainer</span>
                <span className="text-[10px] opacity-80">(Private Q&amp;A)</span>
              </div>
              <span className="text-[10px] bg-black/20 px-2 py-0.5 rounded-full font-medium">
                {isTrainer ? 'Trainer Inbox' : 'Direct to Trainer'}
              </span>
            </div>

            <div className="px-3 py-1.5 rounded-lg bg-neutral-800/80 border border-neutral-700/80 text-[10px] text-neutral-300 flex items-center gap-1.5">
              <span>🔒</span>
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
                        className={`px-3 py-1.5 rounded-xl border shrink-0 transition ${
                          isSelected
                            ? 'bg-[#008080] text-white border-teal-500 shadow'
                            : 'bg-neutral-800 border-neutral-700 text-neutral-300'
                        }`}
                      >
                        <span>👤 {studentName}</span>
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
                          className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed shadow-sm ${
                            isMe
                              ? 'bg-teal-700 text-white rounded-br-none'
                              : 'bg-slate-200 text-slate-900 rounded-bl-none'
                          }`}
                        >
                          <div className="text-[10px] font-bold opacity-75 mb-0.5">
                            {isMe ? 'You (Trainer)' : msg.studentName || 'Student'}
                          </div>
                          <div>{msg.text}</div>
                        </div>
                        <span className="text-[9px] text-neutral-500 mt-0.5 px-1 font-mono">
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
                    className="flex-1 px-3.5 py-2.5 rounded-xl bg-neutral-800 border border-neutral-700 text-white text-xs placeholder:text-neutral-500 focus:outline-none focus:border-[#008080]"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2.5 rounded-xl bg-[#008080] text-white text-xs font-bold shadow-md hover:opacity-90"
                  >
                    Reply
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
                          className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed shadow-sm ${
                            isStudent
                              ? 'bg-slate-200 text-slate-900 rounded-br-none'
                              : 'bg-teal-700 text-white rounded-bl-none'
                          }`}
                        >
                          <div className="text-[10px] font-bold opacity-75 mb-0.5">
                            {isStudent ? 'You' : `${session?.trainerName || 'Trainer'} (Reply)`}
                          </div>
                          <div>{msg.text}</div>
                        </div>
                        <span className="text-[9px] text-neutral-500 mt-0.5 px-1 font-mono">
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
                    className="flex-1 px-3.5 py-2.5 rounded-xl bg-neutral-800 border border-neutral-700 text-white text-xs placeholder:text-neutral-500 focus:outline-none focus:border-[#008080]"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2.5 rounded-xl bg-[#008080] text-white text-xs font-bold shadow-md hover:opacity-90 transition"
                  >
                    Send
                  </button>
                </form>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3. BOTTOM CONTROL TOOLBAR (Real Hardware Mic, Camera, Flip, Screen Share) */}
      <div className="bg-neutral-900/95 border-t border-neutral-800 px-3 py-2.5 flex items-center justify-between sticky bottom-0 z-30">
        <div className="flex items-center gap-1.5">
          {/* Real Microphone Button with Live Voice Level Meter */}
          <button
            type="button"
            onClick={handleToggleMic}
            className={`px-3 py-2 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 ${
              isMicOn
                ? 'bg-emerald-600 border-emerald-500 text-white shadow-md shadow-emerald-600/25'
                : 'bg-neutral-800 border-neutral-700 text-neutral-300 hover:bg-neutral-700'
            }`}
          >
            <span>{isMicOn ? '🎙️ Mic On' : '🔇 Mic'}</span>
            {isMicOn && (
              <span className="w-8 h-2 bg-black/30 rounded-full overflow-hidden flex items-center">
                <span
                  style={{ width: `${Math.max(18, micVolume)}%` }}
                  className="h-full bg-lime-300 rounded-full transition-all duration-75"
                />
              </span>
            )}
          </button>

          {/* Real Camera Video Button */}
          <button
            type="button"
            onClick={handleToggleCamera}
            className={`px-3 py-2 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 ${
              isCameraOn
                ? 'bg-emerald-600 border-emerald-500 text-white shadow-md shadow-emerald-600/25'
                : 'bg-neutral-800 border-neutral-700 text-neutral-300 hover:bg-neutral-700'
            }`}
          >
            <span>{isCameraOn ? '📹 Cam On' : '📷 Camera'}</span>
          </button>

          {/* Flip Front/Back Camera when Camera is ON */}
          {isCameraOn && (
            <button
              type="button"
              onClick={handleFlipCamera}
              className="px-2.5 py-2 rounded-xl text-xs font-bold bg-neutral-800 border border-neutral-700 text-white"
              title="Flip Front/Rear Camera"
            >
              🔄
            </button>
          )}

          {/* Trainer test helper buttons: simulate Student Join Request or Student Live Camera Tile */}
          {isTrainer && (
            <>
              <button
                type="button"
                onClick={() => {
                  setRemoteCameras((prev) => {
                    if (prev['RW-STU-2026']?.isCameraOn) {
                      const copy = { ...prev };
                      delete copy['RW-STU-2026'];
                      if (expandedTileId === 'RW-STU-2026') setExpandedTileId(null);
                      return copy;
                    }
                    return {
                      ...prev,
                      'RW-STU-2026': {
                        id: 'RW-STU-2026',
                        name: 'Aarav Kumar',
                        role: 'student',
                        isCameraOn: true,
                        isMicOn: true,
                        frame: null,
                      },
                    };
                  });
                }}
                className="px-2 py-2 rounded-xl text-[10px] font-bold bg-neutral-800 border border-blue-500/40 text-blue-400 hover:bg-neutral-700 transition"
              >
                + Student Cam
              </button>
              <button
                type="button"
                onClick={handleSimulateStudentJoinRequest}
                className="px-2 py-2 rounded-xl text-[10px] font-bold bg-neutral-800 border border-amber-500/40 text-[#FFC107] hover:bg-neutral-700 transition"
              >
                + Join Req
              </button>
            </>
          )}
        </div>

        {isTrainer ? (
          <button
            type="button"
            onClick={handleEndClass}
            className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-md shadow-red-700/30 transition flex items-center gap-1.5"
          >
            <span>⏹ End Class</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onLeave}
            className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-md shadow-red-700/30 transition flex items-center gap-1.5"
          >
            <span>Leave</span>
          </button>
        )}
      </div>
    </div>
  );
}
