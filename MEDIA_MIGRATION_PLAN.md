# Media Migration Plan — Feature-Flagged Phased Rollout

## 1. Guiding Principles
- **Zero-downtime backward compatibility**: Never delete the legacy media pipeline (`RTCPeerConnection` star + Socket.IO PCM/JPEG + `/native-stream`) until the SFU pipeline passes all automated, TURN-only, and 50-participant load tests.
- **Feature flags**: Control rollout via `MEDIA_ENGINE_MODE=legacy|hybrid|sfu` and per-session `useSfu` flag.
- **Client convergence**: Unify shared media logic between `onlineClassApp/frontend/` and `web/` so fixes apply to both Web/PC and Android WebView shells.

---

## 2. Migration Phases

### Phase 0: Read-Only Audit (Completed)
- Audited `onlineClassApp/backend/server.js`, `models/*`, `onlineClassApp/frontend/*`, `web/*`, `onlineClassApp/android-app/*`, and `pc-app/RizeWorldDesktopApp.cs`.

### Phase 1: Documentation & Architecture Contracts (Current)
- Produce the 8 engineering, security, network, testing, rollback, and readiness documents.
- Confirm Hostinger VPS specs, OS, public IP/DNS, and existing hosting capabilities.

### Phase 2: Security Hardening & Signaling Foundations
- **Affected files**: `onlineClassApp/backend/server.js`, `onlineClassApp/frontend/src/apiConfig.js`, `web/src/apiConfig.js`.
- **Changes**:
  - Add JWT verification on Socket.IO (`io.use`, `voiceNs.use`) and classroom-control/media HTTP routes.
  - Replace global `io.emit('join_approved'|'join_rejected')` with targeted socket/room emissions.
  - Implement `/api/rtc/ice-servers` issuing ephemeral HMAC-SHA1 coturn credentials.
  - Add `MEDIA_ENGINE_MODE` & `getRoomMediaConfig` signaling handshake.
- **Acceptance criteria**: Unauthenticated socket/HTTP control requests return `401`/`403`; legacy mode continues passing all existing flows.

### Phase 3: Hostinger VPS — coturn + mediasoup SFU Deployment
- **Affected files**: New `sfu/` service or `backend/sfu/` worker manager, `coturn/turnserver.conf`, Nginx TLS config, `.env` schema.
- **Changes**:
  - Provision Hostinger VPS with Ubuntu LTS, Node.js LTS, build tools (`gcc`, `g++`, `make`, `python3`), `coturn`, and Let's Encrypt TLS.
  - Configure `mediasoup` workers (`1` per vCPU), `Router` per active `sessionId`, `WebRtcTransport` (UDP `40000-49999` + TCP fallback), `AudioLevelObserver`, and `producer`/`consumer` deduplication maps.
- **Acceptance criteria**: SFU worker starts cleanly; `turnutils_uclient` and Trickle ICE verify UDP/TCP/TLS relay on Hostinger VPS.

### Phase 4: Web & Browser SFU Client (`mediasoup-client`)
- **Affected files**: `onlineClassApp/frontend/package.json`, `web/package.json`, shared `SfuMediaClient.js`, `LiveClassRoom.jsx` (both `frontend/` and `web/`).
- **Changes**:
  - Integrate `mediasoup-client` `Device`, `sendTransport`, and `recvTransport`.
  - Publish trainer mic, simulcast camera, and `getDisplayMedia` screen + tab audio.
  - Publish student mic (when unmuted) and simulcast camera (when enabled), with viewport-based `pauseConsumer`/`resumeConsumer` and layer switching.
  - Implement ICE restart and reconnect producer deduplication.
- **Acceptance criteria**: Browser ↔ Browser (2–10 peers + TURN-only) passes with zero duplicate audio and <300ms glass-to-glass audio latency.

### Phase 5: Native Android WebRTC Integration (`org.webrtc` + Gradle)
- **Affected files**: `onlineClassApp/android-app/build.gradle`, `app/build.gradle`, `app/src/main/AndroidManifest.xml`, `MainActivity.java`, `ScreenCaptureService.java`, new `WebRtcEngine.java` / `SfuSignalingBridge.java`.
- **Changes**:
  - Standardize `android-app` on Gradle (`./gradlew assembleRelease`) and add `org.webrtc` Android SDK.
  - Replace `/native-stream` JPEG/ADPCM when `useSfu=true` with native `PeerConnectionFactory` publishing:
    - Mic (`AudioRecord` / `JavaAudioDeviceModule`)
    - Camera (`Camera2Enumerator`)
    - Screen (`ScreenCapturerAndroid` via `MediaProjection`)
    - Internal audio (`AudioPlaybackCaptureConfiguration` where Android API >= 29 permits)
  - Retain `FullScreenDrawingView` floating annotation overlay and legacy fallback.
- **Acceptance criteria**: Android ↔ Browser and Android ↔ Android pass audio/video/screen share over Wi-Fi, 4G/5G, and TURN-only networks.

### Phase 6: Load Benchmarking, Soak Testing & Cutover
- **Changes**: Execute 50-participant SFU load test, packet-loss/jitter tests, network-switch tests, and update `MEDIA_PERFORMANCE_REPORT.md` & `PRODUCTION_READINESS_REPORT.md`.
- **Cutover**: Enable `MEDIA_ENGINE_MODE=sfu` for pilot classes first, monitor metrics, then roll out globally after explicit approval.
