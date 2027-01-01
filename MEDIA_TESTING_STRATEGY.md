# Media Testing Strategy — Automated & Cross-Platform QA

## 1. Testing Principles
- Never claim a feature works without executing a test and recording actual evidence.
- Never claim load-test numbers without executing the benchmark against the real SFU.
- Every phase has deterministic acceptance criteria before advancing.

---

## 2. Test Layers & Scenarios

### Layer 1: Signaling, Auth & TURN Security (Automated Node.js Integration)
- Verify unauthenticated Socket.IO `/` and `/voice` connections are rejected (`401`).
- Verify students cannot emit `trainer_mute_student`, `trainer_remove_student`, `end_class`, or `trainer_respond_join`.
- Verify `GET /api/rtc/ice-servers` returns short-lived HMAC-SHA1 TURN credentials (`ttl <= 3600s`) and never exposes `TURN_SECRET`.
- Verify `join_approved` / `join_rejected` are delivered only to the targeted student, not broadcast globally.

### Layer 2: SFU Lifecycle & Duplicate-Prevention Tests (Automated Jest/Node)
- **No duplicate producers on reconnect**: Simulate rapid disconnect/reconnect of trainer and student; assert `room.producers` count per `(userId, source)` remains `<= 1`.
- **No duplicate audio**: Verify legacy Socket.IO `pcm_audio` relay is suppressed when `useSfu=true`.
- **Mute & Remove enforcement**: Assert `muteStudentInRoom` pauses the student's SFU audio `Producer` + `Consumer`s and `removeStudentFromRoom` closes all transports/producers for that student.

### Layer 3: Cross-Platform Interoperability (Browser & Real Android Device)
Test matrix across all 4 directions:
1. **Browser → Browser** (Chrome/Edge desktop + mobile Chrome)
2. **Android → Android** (`RizeWorldLiveClass` APK on physical Android + emulator)
3. **Android → Browser** (Trainer on Android sharing mic, cam, `MediaProjection` screen + internal audio; Student on Browser)
4. **Browser → Android** (Trainer on Browser sharing mic, cam, `getDisplayMedia` screen + tab audio; Student on Android)

### Layer 4: Network Impairment & TURN-Only Tests
- **TURN-Only (`iceTransportPolicy: 'relay'`)**: Force relay-only in Chrome & Android; verify audio, camera, and screen share establish via `coturn` UDP/TCP/TLS `:5349`.
- **Packet Loss & Jitter**: Inject `5%` and `10%` packet loss + `80ms` jitter (`tc netem` / Chrome DevTools / Network Link Conditioner); verify Opus FEC recovers audio and simulcast steps down cleanly without freezing.
- **Network Switch**: Toggle Wi-Fi ↔ 4G/5G mid-class on Android & laptop; verify ICE restart + Socket.IO rejoin recovers media in `< 5s` with zero duplicate producers or audio echo.

### Layer 5: 50-Participant SFU Load Benchmark (Executed on Hostinger VPS)
- Spawn 1 real/synthetic Trainer publisher (Opus + 3-layer cam + screen) + **50 headless/synthetic Student consumers** (with configurable student camera publishing).
- Record: VPS CPU %, RAM MB, SFU event-loop lag, egress Mbps, audio/video packet loss %, and glass-to-glass latency.
- Store raw output in `MEDIA_PERFORMANCE_REPORT.md`.
