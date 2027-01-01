# RizeWorld Live Classrooms — Complete Single-File Audit & Current Work Report

> **Generated:** 2026-12-31  
> **Git HEAD:** `78084be6df4eacd0abd3b9e899838542fd0fa208` (`main`)  
> **Overall Production Status:** **NOT PRODUCTION READY**  
> **Group A (P0 Backend Security) Status:** **VERIFIED (Local & Multi-Worker Scope on Isolated Disposable DBs)**  
> **Current Active Task:** **Gate 2 — Group B (P1 Historical `RW-TRN-104` Read-Only Archival) — Finalized Plan Awaiting Implementation Approval**

---

## 1. Executive Summary

This single document contains the **complete end-to-end technical, media, and security audit** of the RizeWorld Live Classrooms application alongside the exact status of **completed work (Group A)** and **current work in progress (Groups B, C, D & Phase 3)**.

1. **Completed & Verified (Group A — P0 Backend Security):** Committed at `78084be6df4eacd0abd3b9e899838542fd0fa208`. All **40** Socket.IO registrations (`/` and `/voice`), multi-worker `RoomRevocation` synchronization, and fail-closed recovery-state ordering are implemented and runtime-verified on isolated disposable databases (`rizeworld_test_groupA` & `rizeworld_auth_test_groupA`) with `10/10` passing in `security.phase2.test.js` and `10/10` passing in `groupA.remediation.test.js`.
2. **Current Work In Progress (Group B — P1 Historical `RW-TRN-104` Archival):** Your decision to treat `SES-SCH-1796447661849` and `SES-SCH-1796447955937` as **read-only historical records** (without altering `trainerId` or deleting records) is fully planned, including the exact endpoint/event authorization matrix, `GB-1`–`GB-9` test matrix, 2-file scope, and targeted Git rollback. Implementation has **not** started yet and awaits your explicit approval.
3. **Remaining Pending Gates:** **Group C** (`versionCode 7` signed Android APK + client `/api/app/version` update prompt), **Group D** (physical Android E2E, Hostinger Shared Hosting staging, approved password migration execution, 30–50 load benchmark), and **Phase 3** (Dedicated Hostinger VPS + `mediasoup` SFU + `coturn` TURN + native Android WebRTC).

---

## 2. Phase 0 & Phase 1 — Media & Infrastructure Audit

### 2.1 Current Architecture vs. Target Production Architecture

| Layer | Current State (Audited) | Target State (Phase 3 Production) |
| :--- | :--- | :--- |
| **Topology** | Star topology (`N` WebRTC audio PCs from Trainer) + Socket.IO fan-out | **mediasoup SFU** (single upstream per track, selective downstream forwarding) |
| **Audio** | Browser WebRTC Opus (Google STUN only, no TURN) + Socket.IO `/voice` PCM fallback (`pcmJitterPlayer.js`) + Android `/native-stream` 24 kHz IMA-ADPCM | **WebRTC Opus** (`useinbandfec=1`, `usedtx=1`, `48 kHz`/`24 kHz`) via mediasoup + native Android `org.webrtc` `AudioDeviceModule` |
| **Video (Camera)** | Canvas-to-JPEG (`480px` max, `~3.85 FPS`, quality `0.58`) over Socket.IO `video_frame` | **WebRTC VP8/H.264** with **3-layer Simulcast** (`180p` @ 150 kbps, `360p` @ 450 kbps, `720p` @ 1.2 Mbps) |
| **Screen Share** | Browser `getDisplayMedia` → Canvas JPEG; Android `MediaProjection` + `ImageReader` (`640/360px` JPEG) → `/native-stream` WS + HTTP fallback (`POST /screen-frame`) | **WebRTC VP8/H.264** (`contentHint: 'detail'`, up to `1080p` @ 1.5–2.5 Mbps) + Android `ScreenCapturerAndroid` (`MediaProjection`) native `VideoTrack` |
| **Internal Audio (Android)** | `AudioPlaybackCaptureConfiguration` → raw WS `0x02`/`0x04` → `RW-MEDIA-AUDIO` Socket.IO PCM | Custom Android `AudioPlaybackCapture` source published as dedicated WebRTC Opus `Producer` (where Android permits) |
| **NAT Traversal** | Hardcoded Google STUN (`stun.l.google.com:19302`) — **no TURN server** | **coturn** on Hostinger VPS with **ephemeral HMAC-SHA1 TURN REST credentials** (`GET /api/rtc/ice-servers`, TTL `3600s`) |
| **Hosting** | Backend on **Hostinger Shared Hosting** (no verified inbound UDP / persistent SFU workers) | Existing hosting for static React/compatible REST; **Dedicated Hostinger VPS** (`>= 4 vCPU / 8 GB RAM`, `1 Gbps` port) for Signaling + SFU + TURN |

### 2.2 Hostinger VPS Firewall & Bandwidth Requirements (For Phase 3)
- **Ports Required on Dedicated VPS:** `22/TCP` (SSH), `80/TCP` (ACME/HTTP→HTTPS), `443/TCP` (Nginx WSS + TLS TURN fallback), `3478/UDP+TCP` (coturn STUN/TURN), `5349/TCP` (coturn TURNS), `40000–49999/UDP+TCP` (mediasoup SFU ICE/DTLS/SRTP), `49152–65535/UDP` (coturn relay).
- **Per-Class Bandwidth (1 Trainer + 50 Students):** Trainer uplink ~`3.0–4.0 Mbps`; student uplink ~`0.5 Mbps`; student downlink (with simulcast + viewport pagination ~16 visible tiles) ~`4.0–5.5 Mbps`; SFU total egress ~`50–80 Mbps` paginated (`~200–275 Mbps` peak if all 50 cameras unpaused).

### 2.3 Production Readiness Gates (`G1`–`G7`)
- **G1 (`mediasoup` SFU):** **BLOCKED** (Phase 3)
- **G2 (`coturn` TURN):** **BLOCKED** (Phase 3)
- **G3 (Native Android `org.webrtc`):** **BLOCKED** (`android-app` still uses WebView + `/native-stream` JPEG/ADPCM)
- **G4 (Auth & Room Security):** **PARTIAL** (Backend Group A P0 complete; Group B archival, Group C APK/client gate, and password DB migration pending)
- **G5 (Duplicate Audio / Producer Guards):** **PARTIAL** (Legacy fallback suppression has `1.2s–4.5s` overlap window; SFU single-producer guard belongs to Phase 3)
- **G6 (Hosting & Network Verification):** **PENDING** (Hostinger Shared Hosting WS/`/native-stream`/restart tests & VPS provisioning pending)
- **G7 (50-Student Load & TURN-Only QA):** **PENDING**

---

## 3. Phase 2 Security Audit — Findings, Passwords & Historical Ownership

### 3.1 Security Findings (`SEC-01` – `SEC-09`) & Current Status

| ID | Severity | Finding | Current Status |
| :--- | :--- | :--- | :--- |
| **SEC-01** | **Critical** | Unauthenticated classroom-control & media REST APIs | **FIXED (Backend):** `requireAuth`, `requireRole('trainer')`, `assertStrictTrainerSessionOwner`, `assertSessionReadAccess` enforced in `server.js`. |
| **SEC-02** | **Critical** | Unauthenticated Socket.IO (`/`, `/voice`) & `/native-stream`; client-trusted `role`/`instituteId` | **FIXED (Backend Group A):** `io.use`, `voiceNs.use`, `/native-stream` header auth, and all **40** Socket.IO registrations enforce JWT-derived identity, strict trainer ownership, `DASHBOARD` isolation, and fail-closed gates. |
| **SEC-03** | **Critical** | Hardcoded `JWT_SECRET` fallback, `DEFAULT_ACCOUNTS` plaintext passwords, `plain_password` in `ExternalModels.js`, phone/ID trainer login fallback | **PARTIAL:** Plaintext comparison & phone/ID fallbacks removed from `/api/auth/login` (`verifyPasswordFlexible` rejects non-bcrypt); `plain_password` fields still exist in MongoDB (see §3.2). |
| **SEC-04** | **High** | Unauthenticated PII exposure on `/api/students`, `/api/trainers`, `/api/batches` | **FIXED (Backend):** Trainer JWT required and sensitive fields stripped. |
| **SEC-05** | **High** | Global `io.emit` cross-room event leaks | **FIXED (Backend):** Targeted room/socket emissions (`user_<id>`, `${rId}_trainers`, `authenticated_users`, `${rId}_peer_${target}`). |
| **SEC-06** | **Medium** | Permissive CORS (`Access-Control-Allow-Origin: *`) | **FIXED (Backend):** Explicit `ALLOWED_ORIGINS` allowlist. |
| **SEC-07** | **Medium** | Missing rate limits & unbounded `liveRooms` growth | **FIXED (Backend):** `loginRateLimiter`, `streamTokenRateLimiter`, `uploadRateLimiter` added. |
| **SEC-08** | **Medium** | Stored XSS risk via unvalidated MIME on `/api/notes/:noteId/download` | **FIXED (Backend):** Safe MIME allowlist + `Content-Disposition: attachment` + `X-Content-Type-Options: nosniff`. |
| **SEC-09** | **Medium** | Android `usesCleartextTraffic="true"` / WebView debugging; APK not rebuilt for `versionCode 7` | **IN PROGRESS (Group C):** Java source edits exist in working tree (`MainActivity.java`, `ScreenCaptureService.java`, `AndroidManifest.xml`), but signed `versionCode 7` APK is not built yet and frontend does not call `/api/app/version`. |

### 3.2 Password Security Audit (Read-Only Dry-Run Verified)
- `onlineClassApp/backend/scripts/migrate_external_passwords.js --dry-run` (strictly read-only unless both `--execute` and `--confirm-backup` are passed) confirmed:
  - `users`: `12` of `12` are `bcrypt_clean`.
  - `externalStudents`: `10` of `14` still carry legacy `plain_password` fields in MongoDB Atlas alongside valid bcrypt hashes (`0` plaintext-only, `0` empty).
  - `externalTechers`: `2` of `2` still carry legacy `plain_password` fields alongside valid bcrypt hashes.
- **Pending:** Actual database cleanup of `plain_password` requires verified MongoDB backup + separate explicit approval.

### 3.3 Historical Trainer Ownership Audit
- `SES-SCH-1796807453406` (`upcoming`, `trainerId: "DC"`): Maps to `ExternalTecher.techer_ID: "DC"` → **accessible**.
- `SES-SCH-1797573557421` (`upcoming`, `trainerId: "TR-101"`): Maps to `ExternalTecher.techer_ID: "TR-101"` → **accessible**.
- `SES-SCH-1796447661849` & `SES-SCH-1796447955937` (`completed`, `trainerId: "RW-TRN-104"`): Map only to `User.instituteId: "RW-TRN-104"`, **not** in `ExternalTecher`. Under strict ownership, `RW-TRN-104` cannot log in → **addressed by Group B (read-only archival)**.

---

## 4. Completed & Verified Work — Group A (P0 Backend Security Remediation)

- **Closed & Approved at Commit:** `78084be6df4eacd0abd3b9e899838542fd0fa208`
- **Modified Files (4 approved files only):**
  1. [onlineClassApp/backend/server.js](file:///Users/vikasjangid/Downloads/rezworld/onlineClassApp/onlineClassApp/backend/server.js)
  2. [onlineClassApp/backend/tests/security.phase2.test.js](file:///Users/vikasjangid/Downloads/rezworld/onlineClassApp/onlineClassApp/backend/tests/security.phase2.test.js)
  3. [onlineClassApp/backend/tests/groupA.remediation.test.js](file:///Users/vikasjangid/Downloads/rezworld/onlineClassApp/onlineClassApp/backend/tests/groupA.remediation.test.js)
  4. [PHASE_2_REMEDIATION_TEST_PLAN.md](file:///Users/vikasjangid/Downloads/rezworld/onlineClassApp/PHASE_2_REMEDIATION_TEST_PLAN.md)
- **Excluded File Preserved:** `onlineClassApp/backend/security/phase2Auth.js` remained **unchanged** from baseline `7eb94975a15a7580d3b8d6d1cc451a08b201fa54`.

### 4.1 Recovery-State Ordering (`revocationSyncHealthy`)
- Startup boots fail-closed (`isMongoConnected = false`, `securityIndexesVerified = false`, `revocationSyncHealthy = false`).
- `mongoose.connection` listeners (`disconnected`, `error`, `reconnected`) immediately force `revocationSyncHealthy = false` and `ensureSecurityIndexes(false)`.
- `reconcileRoomRevocationsFromDb()` runs inside serialized `revocationSyncQueue` and re-checks `isMongoConnected && isSecurityIndexesVerified()` **both before and after** `await RoomRevocation.find({}).lean()` before setting `revocationSyncHealthy = true`.
- Verified in `Case 32E`: MongoDB reconnect alone stays fail-closed (`503` on REST & `/native-stream`, `AUTH_VERIFICATION_UNAVAILABLE` disconnect on existing sockets) until both `ensureSecurityIndexes(true)` and `reconcileRoomRevocationsFromDb()` succeed.

### 4.2 Reconciled Socket.IO Handler Inventory & Coverage (All 40 Registrations)
- **Total `.on()` registrations:** **40** (`36` on `/`, `4` on `/voice`)
- **Namespace-scoped event names:** **39** (`35` on `/` + `4` on `/voice`)
- **Unique event-name strings:** **36** (`pcm_audio`, `audio_chunk`, `disconnect` appear in both namespaces)
- **Alias pairs on `/` (4 pairs):** (`request_join_class`/`request_join`), (`cancel_join_request`/`cancel_request`), (`whiteboard_draw`/`whiteboard_draw_line`), (`whiteboard_clear`/`whiteboard_cleared`)
- **Lifecycle (`disconnect`):** **3** (`2` on `/`, `1` on `/voice`)
- **Runtime Coverage:** All **40** registrations have direct runtime denial and legitimate success-path assertions (`0` `PARTIAL PASS`, `0` `NOT TESTED` Socket.IO handlers), with **zero** pre-authorization side effects.

### 4.3 32-Case Test Matrix Summary & Executed Commands

- **Executed Command (on `78084be`, isolated DBs `MONGO_DB=rizeworld_test_groupA`, `AUTH_MONGO_DB=rizeworld_auth_test_groupA`):**
  ```bash
  node /Users/vikasjangid/Downloads/rezworld/onlineClassApp/onlineClassApp/backend/tests/security.phase2.test.js && node /Users/vikasjangid/Downloads/rezworld/onlineClassApp/onlineClassApp/backend/tests/groupA.remediation.test.js
  ```
  - **Exit Code:** `0` (`Duration: 1m4s`)
  - `security.phase2.test.js` (`:5081`): **10 / 10 PASSED**
  - `groupA.remediation.test.js` (`:5082`, `:5083`, `:5084`): **10 / 10 PASSED** (`Case 31A`, `Case 8 & 31B`, `Case 32A–E`, `Recovery Ordering`, `Focused B1–B14`, `FORBIDDEN_ABUSE`, plus startup, offline batch, `DASHBOARD`, and mic-mute/camera-continuity checks)
- **32-Case Statuses:**
  - **`PASS`:** Cases `1, 2, 3, 4, 5, 7, 8, 10, 12, 16, 17, 18, 19, 21, 31`
  - **`PASS (Tested Paths)`:** Case `32` *(retained limitation: live MongoDB Atlas TCP disconnection mid-query was simulated via `NODE_ENV=test` hooks + unreachable `:5084` outage worker, not a live Atlas TCP drop)*
  - **`PARTIAL PASS`:** Cases `13, 14, 15, 20, 25` *(Case 20 lacks `notes_updated` and negative 3rd-peer `webrtc_signal` isolation runtime tests)*
  - **`NOT TESTED` (Group A scope):** Cases `6, 9, 11, 22, 24, 26`
  - **`NOT TESTED — OUTSIDE GROUP A`:** Cases `23, 27, 28, 29, 30`

---

## 5. Current Work In Progress — Group B, Group C & Group D

### 5.1 Gate 2 — Group B (P1): Historical `RW-TRN-104` Read-Only Archival *(Active — Plan Ready, Awaiting Approval)*
- **Target Records:** `SES-SCH-1796447661849` and `SES-SCH-1796447955937` (`status: 'completed'`, `trainerId: 'RW-TRN-104'`).
- **Database Impact:** **Zero** DB edits (no `trainerId` migration, no record deletion).
- **Planned 2-File Scope:**
  1. [onlineClassApp/backend/server.js](file:///Users/vikasjangid/Downloads/rezworld/onlineClassApp/onlineClassApp/backend/server.js):
     - Shared predicate `isArchivedReadOnlySession(sessionId, sessionDoc)` checking `ARCHIVED_READ_ONLY_SESSION_IDS`.
     - Guard ordering: `assertStrictTrainerSessionOwner` checks strict ownership first (`403 FORBIDDEN_SESSION_OWNER` for non-owners), then rejects archived sessions with `403 ARCHIVED_SESSION_READ_ONLY` (except `{ allowArchivedReadOnly: true }` on read-only `GET /api/sessions/:sessionId/join-requests` for owner `RW-TRN-104`).
     - Student/live/media/WS/`/voice` entrypoints (`POST /stream-token`, `/join`, `/request-join`, `/hand-raise`, `/native-stream`, Socket.IO `/` & `/voice` handshakes and all media/moderation/whiteboard/WebRTC events) reject archived sessions before `getOrCreateLiveRoom`, `reserveStreamSlot`, or any broadcast.
     - Read-only `GET` routes (`/api/sessions`, `/live-state`, `/whiteboard`, `/screen-frame`, `/hand-raises`, `/join-status/:id`, `/request-status`, `/api/notes/:id`, owner `/join-requests`) remain `200`.
  2. `onlineClassApp/backend/tests/groupB.archival.test.js` *(new)*:
     - Disposable DB isolation guard (`rizeworld_test_groupA`, `rizeworld_auth_test_groupA`).
     - Cases `GB-1`–`GB-9`: non-owner trainer `403 FORBIDDEN_SESSION_OWNER`, owner `403 ARCHIVED_SESSION_READ_ONLY`, student `403`, read-only `GET` `200`, `/native-stream` `403`, Socket.IO `/` & `/voice` `signStreamToken` handshake `connect_error: ARCHIVED_SESSION_READ_ONLY`, existing-socket rejection via `SES-TEST-ARCHIVED-DYNAMIC`, DB immutability check, and Group A regression re-run.
- **Rollback:** Dedicated commit on top of `78084be`, reversible via `git revert <groupB-commit>`.

### 5.2 Gate 3 — Group C (P1): Android `versionCode 7` Build & Version Gate *(Pending)*
- **Pre-existing Uncommitted Working-Tree Edits (11 modified files + `authFetch.js`):**
  - `onlineClassApp/android-app/app/src/main/{AndroidManifest.xml, java/.../MainActivity.java, java/.../ScreenCaptureService.java}`
  - `onlineClassApp/frontend/src/{App.jsx, components/LiveClassRoom.jsx, components/StudentDashboard.jsx, components/TrainerDashboard.jsx, utils/authFetch.js}`
  - `web/src/{App.jsx, components/LiveClassRoom.jsx, components/StudentDashboard.jsx, components/TrainerDashboard.jsx, utils/authFetch.js}`
- **Remaining Group C Tasks:** Wire `GET /api/app/version` update-required prompt in `App.jsx`, build & sign `versionCode 7` (`1.6`) release APK (`release.keystore`), verify with `apksigner`/`aapt2`.

### 5.3 Gates 4 & 5 — Group D & Phase 3 *(Pending)*
- **Group D:** Physical Android screen-share & internal-audio E2E testing, Hostinger Shared Hosting staging (WS transport, `/native-stream` upgrade, restart persistence), approved password migration execution (with backup), and 30–50 participant load benchmark.
- **Phase 3:** Dedicated Hostinger VPS + `mediasoup` SFU + `coturn` TURN + native Android WebRTC (`org.webrtc`).

---

## 6. Git Working Tree & Safety Confirmation

- **`git rev-parse HEAD`:** `78084be6df4eacd0abd3b9e899838542fd0fa208`
- **Pre-existing Uncommitted Changes Preserved:** `11 files changed, 409 insertions(+), 251 deletions(-)` across `onlineClassApp/android-app/`, `onlineClassApp/frontend/`, and `web/`, plus untracked Phase 0/1/2 docs, `models/`, `scripts/`, `security/`, and `authFetch.js`.
- **Confirmed:** Zero production database writes, zero `.env`/secret edits, zero APK publication, and zero Hostinger/production deployments have been performed.
