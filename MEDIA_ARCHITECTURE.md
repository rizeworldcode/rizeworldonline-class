# Media Architecture — RizeWorld Live Classrooms

## 1. Executive Summary
This document defines the target production media architecture for RizeWorld Live Classrooms to support **30–50 concurrent participants per class** with **bi-directional audio/video** (trainer cam/mic/screen + student cam/mic), **cross-platform interoperability** (Browser ↔ Browser, Android ↔ Android, Browser ↔ Android), **weak-network resilience**, and **TURN-only NAT traversal**.

---

## 2. Current vs. Target Architecture

| Layer | Current State (Phase 0 Audit) | Target State (Production) |
| :--- | :--- | :--- |
| **Topology** | Star topology (`N` WebRTC audio PCs from Trainer) + Socket.IO fan-out | **mediasoup SFU** (single upstream per track, selective downstream forwarding) |
| **Audio** | Browser WebRTC Opus (no TURN) + Socket.IO `/voice` PCM fallback (`pcmJitterPlayer.js`) + Android `/native-stream` 24 kHz IMA-ADPCM | **WebRTC Opus** (DTX/FEC enabled, `48 kHz` / `24 kHz`) via mediasoup + native Android `org.webrtc` `AudioDeviceModule` |
| **Video (Camera)** | Canvas-to-JPEG (`480px` max, `~3.85 FPS`, quality `0.58`) over Socket.IO `video_frame` | **WebRTC VP8/H.264** with **3-layer Simulcast** (`180p` grid, `360p` mid, `720p` stage) |
| **Screen Share** | Browser `getDisplayMedia` -> Canvas JPEG; Android `MediaProjection` + `ImageReader` (`640/360px` JPEG) -> `/native-stream` WS + HTTP fallback | **WebRTC VP8/H.264** (`contentHint: 'detail'`) + Android `ScreenCapturerAndroid` (`MediaProjection`) native `VideoTrack` |
| **Internal Audio (Android)** | `AudioPlaybackCaptureConfiguration` -> raw WS `0x02`/`0x04` -> `RW-MEDIA-AUDIO` Socket.IO PCM | Custom Android `AudioPlaybackCapture` source mixed/published as dedicated WebRTC Opus `Producer` (where Android permits) |
| **NAT Traversal** | Hardcoded Google STUN (`stun.l.google.com:19302`) — no TURN | **coturn** on Hostinger VPS with **ephemeral HMAC-SHA1 TURN REST credentials** (`udp/3478`, `tcp/3478`, `tls/443|5349`) |
| **Signaling & Auth** | Unauthenticated Socket.IO `/` & `/voice`, global `io.emit` leaks | **JWT-authenticated Socket.IO** signaling + per-room authorization + `MEDIA_ENGINE_MODE` feature flag |

---

## 3. Target System Topology

```mermaid
flowchart LR
    subgraph Clients
        TB["Trainer Browser\n(mediasoup-client)"]
        TA["Trainer Android\n(org.webrtc + MediaProjection)"]
        SB["Student Browser x N\n(mediasoup-client)"]
        SA["Student Android x N\n(org.webrtc)"]
    end

    subgraph Existing["Existing Hosting (rizeworldclasses.in)"]
        FE["React Web Portal & REST APIs"]
        DB[("MongoDB\n(Sessions, Notes, Users, Auth)")]
    end

    subgraph VPS["Hostinger VPS (Dedicated Media & Signaling)"]
        NG["Nginx TLS Terminator (:443)"]
        SIG["Node.js Signaling\n(Socket.IO + JWT Auth)"]
        SFU["mediasoup SFU Workers\n(UDP/TCP 40000-49999)"]
        TURN["coturn STUN/TURN\n(UDP/TCP 3478, TLS 5349, Relay 49152-65535)"]
    end

    TB & TA & SB & SA <-->|WSS Signaling| NG --> SIG
    SIG <-->|Auth / Room State| DB
    TB & TA & SB & SA <-->|SRTP / ICE / DTLS| SFU
    TB & TA & SB & SA <-.->|TURN Relay when NAT-blocked| TURN
    TURN <--> SFU
    Clients <-->|HTTPS REST / Static| FE
```

---

## 4. Scaling Strategy for 30–50 Student Cameras

Because students can also enable cameras visible to the class, sending 50 × `720p` streams to every student would exhaust mobile and home downlinks (~100+ Mbps). The SFU enforces **Simulcast + Viewport-Aware Layer Selection**:

1. **Producer Simulcast Encodings**:
   - **Trainer Camera**: 3 layers — `r0` (`180p` @ 150 kbps), `r1` (`360p` @ 450 kbps), `r2` (`720p` @ 1.2 Mbps).
   - **Trainer Screen Share**: Single high-detail or 2-layer temporal SVC (`L1T2` / `L1T3`, up to `1080p` @ 1.5–2.5 Mbps, `degradationPreference: 'maintain-resolution'`).
   - **Student Camera**: 2 layers — `r0` (`180p` @ 120 kbps for grid), `r1` (`360p` @ 350 kbps for active speaker / spotlight).
2. **Consumer Layer & Pause Management**:
   - Off-screen / paginated student video tiles call `consumer.pause()` on the server (`pauseConsumer`) so zero media bytes are sent for hidden tiles.
   - Visible student grid tiles subscribe to spatial layer `0` (`180p`).
   - Spotlighted / active-speaker / trainer tiles subscribe to spatial layer `2` (`720p` for trainer, `360p` for student).
   - `mediasoup` `AudioLevelObserver` drives active-speaker detection without polling.
3. **Single-Producer & Single-Playback Invariants**:
   - Each `(roomId, userId, source)` tuple (`mic`, `cam`, `screen`, `screenAudio`) maps to **at most one active Producer**. Reconnecting closes or replaces the prior producer before opening a new one.
   - When `MEDIA_ENGINE_MODE=sfu` is active for a room, legacy Socket.IO `pcm_audio`, `video_frame`, and `screen_frame` relays are **disabled** for that room to guarantee zero duplicate audio playback.

---

## 5. Preservation of Existing Identifiers & Business Logic
- All existing identifiers remain unchanged:
  - `sessionId` (`SES-LIVE-101`, `SES-SCH-*`), `roomCode` (`RW-LIVE-*`)
  - `instituteId` (`RW-STU-*`, `RW-TRN-*`, external `student_ID`, `techer_ID`)
- Existing MongoDB collections (`User`, `Session`, `Note`, `ExternalStudent`, `ExternalTecher`, `ExternalBatch`), join-approval workflow, mute/unmute, remove-from-class, notes, and Q&A logic remain intact.
