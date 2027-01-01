# Phase 2 — Revised Security Implementation Plan
## RizeWorld Live Classrooms

> **Status**: **STEP B — REVISED PLAN (Planning-Only; Awaiting Explicit Approval Before Any Code or Config Edits)**  
> **Target Environment**: Hostinger Shared Hosting (Node.js Backend) + Existing React Web/Frontend + Existing Android WebView/Native App.  
> **Out of Scope**: `mediasoup`, `coturn`, UDP media, DNS changes, production deployment, or deleting legacy media code.

---

## 1. Verified Repository Inventory (Step A Revalidation)

### 1.1 Verified Express Routes (`onlineClassApp/backend/server.js`)
- **Public / Unauthenticated**: `GET /api/health` (L838), `GET /RizeWorldLiveClass*.apk` (L858–861), `GET /RizeWorldLiveClass*.exe` (L874–875), `GET /download` (L878), `GET /pc` (L1009), `POST /api/auth/login` (L1038).
- **Currently JWT-Protected**: `GET /api/auth/me` (L1277), `PUT /api/auth/avatar` (L1348).
- **Currently Unauthenticated Sensitive Routes**:
  - Roster/Institute: `GET /api/students` (L1457), `GET /api/trainers` (L1477), `GET /api/batches` (L1517).
  - Sessions: `GET /api/sessions` (L1559), `PUT /api/sessions/:sessionId/reschedule` (L1615), `POST /api/sessions/:sessionId/toggle-live` (L1778), `POST /api/sessions/create` (L1898), `DELETE /api/sessions/:sessionId` (L1989).
  - Room State & Control: `POST /api/sessions/:sessionId/mode` (L2012), `GET /api/sessions/:sessionId/live-state` (L2047), `GET /api/sessions/:sessionId/whiteboard` (L2075), `POST /api/sessions/:sessionId/join` (L2087), `GET /api/sessions/:sessionId/join-status/:studentId` (L2144), `GET /api/sessions/:sessionId/request-status` (L2160), `POST /api/sessions/:sessionId/request-join` (L2207), `GET /api/sessions/:sessionId/join-requests` (L2257), `POST /api/sessions/:sessionId/respond-join` (L2302), `POST /api/sessions/:sessionId/join-requests/:studentId/decision` (L2314), `POST /api/sessions/:sessionId/mute-student` (L2429), `POST /api/sessions/:sessionId/unmute-student` (L2436), `POST /api/sessions/:sessionId/remove-student` (L2443), `POST /api/sessions/:sessionId/hand-raise` (L2503), `GET /api/sessions/:sessionId/hand-raises` (L2511).
  - HTTP Media Fallbacks: `POST /api/sessions/:sessionId/screen-frame` (L2634), `GET /api/sessions/:sessionId/screen-frame` (L2651), `POST /api/sessions/:sessionId/audio-chunk` (L2671).
  - Notes: `GET /api/notes` (L2731), `GET /api/notes/:sessionId` (L2732), `POST /api/notes/upload` (L2735), `DELETE /api/notes/:noteId` (L2817), `GET /api/notes/:noteId/download` (L2830).

### 1.2 Verified Socket.IO Events & Raw WebSocket (`server.js`)
- **Namespace `/`**: `join_class` (L2878), `student_login` (L2982), `request_join_class` (L3036), `request_join` (L3037), `cancel_join_request` (L3049), `cancel_request` (L3050), `trainer_respond_join` (L3053), `trainer_mute_student` (L3059), `trainer_unmute_student` (L3064), `trainer_remove_student` (L3069), `ask_question` (L3076), `trainer_reply` (L3113), `send_message` (L3144), `switch_mode` (L3179), `screen_frame` (L3188), `screen_share_state` (L3222), `video_frame` (L3252), `media_state` (L3269), `webrtc_signal` (L3290), `webrtc_ready` (L3304), `audio_chunk` (L3314), `pcm_audio` (L3324), `whiteboard_action` (L3337), `whiteboard_slide` (L3351), `whiteboard_undo` (L3363), `whiteboard_draw` (L3389), `whiteboard_draw_line` (L3390), `whiteboard_clear` (L3400), `whiteboard_cleared` (L3401), `whiteboard_grid` (L3404), `send_reaction` (L3412), `student_hand_raise` (L3427), `end_class` (L3438), `leave_class` (L3467), `disconnect` (L3494).
- **Namespace `/voice`**: `join_voice` (L3526), `disconnect` (L3547), `pcm_audio` (L3554), `audio_chunk` (L3579).
- **Raw WebSocket**: `GET /native-stream` (`attachNativeStreamUpgrade`, L3668–3832).

### 1.3 Verified Origins (CORS)
- `server.js` (L22–30): `https://rizeworldclasses.in`, `https://www.rizeworldclasses.in`, `https://backend.rizeworldclasses.in`, `https://appassets.androidplatform.net`, `http://localhost:5174`, `http://localhost:5173`, `http://192.168.31.223:5174`.
- `MainActivity.java` (L187): `loadDataWithBaseURL("https://appassets.androidplatform.net/", ...)` -> browser `Origin` inside Android WebView is `https://appassets.androidplatform.net`.

---

## 2. Mandatory Fixes

### M1. JWT Hardening, Expiry, Logout & Revocation
- **Finding & Severity**: Hardcoded `JWT_SECRET` fallback (`server.js:80`); missing `iss`/`aud`/`jti`; no logout or revocation mechanism. (**Critical**)
- **Affected Files**: `onlineClassApp/backend/server.js`, `onlineClassApp/frontend/src/App.jsx`, `web/src/App.jsx`.
- **Proposed Behavior**:
  - Require `process.env.JWT_SECRET` (>= 32 chars) in `NODE_ENV=production` (fail fast on boot). In local dev only, generate an ephemeral CSPRNG secret if unset.
  - Access JWT claims: `{ sub, id, instituteId, role, instituteTag, batchIds, jti, ver }`, signed with `issuer: 'rizeworld-liveclass'`, `audience: 'rizeworld-clients'`, `expiresIn: '4h'`.
  - Add `POST /api/auth/logout` (`requireAuth`) and `POST /api/auth/stream-token` (`requireAuth`).
  - Maintain a `revokedJtis` TTL store + `removedFromRoom` revocation map (`(sessionId, instituteId)`).
  - **Removal & Reconnect**: When `removeStudentFromRoom` / `trainer_remove_student` runs, immediately revoke active `streamToken` `jti`s for `(sessionId, studentId)`, disconnect their `/`, `/voice`, and `/native-stream` sockets, and block re-issue of `streamToken` for that `sessionId` until trainer re-approves.

### M2. Elimination of Long-Term Plaintext Password Comparison & Safe Migration
- **Finding & Severity**: `DEFAULT_ACCOUNTS` plaintext passwords (`server.js:83–187, 1194`), `plain_password` in `ExternalModels.js` (`L45, L95`), and trainer phone/ID passwordless fallback (`server.js:1109–1114`). (**Critical**)
- **Affected Files**: `onlineClassApp/backend/server.js`, `onlineClassApp/backend/models/ExternalModels.js`, new one-time migration CLI `onlineClassApp/backend/scripts/migrate_external_passwords.js`.
- **Safe Migration Plan (Zero Long-Term Plaintext Comparison)**:
  1. **Account Identification (Read-Only Dry Run)**: Run `migrate_external_passwords.js --dry-run` against `AUTH_MONGO_URI` to list all `ExternalStudent` / `ExternalTecher` documents that lack a valid bcrypt `$2a$`/`$2b$` hash or rely on `plain_password` / empty password.
  2. **Approved Migration / Reset**: With explicit DB authorization and a verified MongoDB backup, hash existing valid passwords into `password` / `student_password` using `bcryptjs` (cost 10) and unset `plain_password`; for accounts with empty passwords, generate one-time reset tokens / admin-assigned temporary passwords (never phone/ID fallback).
  3. **Verification**: Verify all active trainer & student accounts authenticate via `bcrypt.compare`.
  4. **Hard Removal**: Remove `DEFAULT_ACCOUNTS` login bypass (`L1194`), remove `phone`/`techer_ID` fallback (`L1109–1114`), and remove `plain_password` comparison from `verifyPasswordFlexible` (`L201–209`).

### M3. Separate Authentication Mechanisms (HTTP vs Browser WS vs Native Android WS)

| Channel | Mechanism | Token Scope & TTL | Transport |
| :--- | :--- | :--- | :--- |
| **HTTP REST & Media Fallbacks** (`/api/sessions/*`, `/api/notes/*`, `/screen-frame`, `/audio-chunk`) | Access JWT | `purpose: 'access'`, TTL `4h`, bound to `instituteId`, `role`, `instituteTag` | `Authorization: Bearer <accessJwt>` header |
| **Browser Socket.IO** (`/` & `/voice`) | Narrowly scoped **Stream Token** (minted via `POST /api/auth/stream-token`) | `purpose: 'socket_stream'`, TTL `5m`, bound to `{ instituteId, role, sessionId, jti }` | `socket.handshake.auth.token` (never in URL query string) |
| **Native Android WebSocket** (`/native-stream`) | Narrowly scoped **Native Stream Token** (minted via `POST /api/auth/stream-token`) | `purpose: 'native_stream'`, TTL `5m`, bound to `{ instituteId, role: 'trainer', sessionId, jti }` | `Authorization: Bearer <streamToken>` HTTP Upgrade header in `WsChannel.connectAsync` |

- **Replay & Expiry Handling**:
  - `streamToken` includes a unique `jti`; single-use or short-TTL (5 min) with `usedStreamJtis` replay guard on `/native-stream` upgrades.
  - On Socket.IO reconnect, client calls `POST /api/auth/stream-token` with its `accessJwt` to obtain a fresh `streamToken`. If `accessJwt` is expired (`401`) or student was removed (`403`), client exits the room cleanly and prompts re-login.

### M4. Explicit Institute-Level & Session-Level Authorization Matrix

Every protected endpoint and socket event verifies:
1. **Valid JWT** (`requireAuth`),
2. **Institute Isolation**: `req.user.instituteTag` matches session/resource `instituteTag` (default `'RIZEWORLD'`, preserving all existing IDs),
3. **Session & Role Membership**:

| Resource / Action | Required Role | Session / Ownership Rule |
| :--- | :--- | :--- |
| `GET /api/students`, `GET /api/trainers`, `GET /api/batches` | `trainer` \| `admin` | Scoped to `req.user.instituteTag`; strips `passwordHash`, `plain_password` |
| `POST /api/sessions/create`, `PUT /api/sessions/:sessionId/reschedule`, `POST /api/sessions/:sessionId/toggle-live`, `DELETE /api/sessions/:sessionId` | `trainer` \| `admin` | Trainer must belong to session's institute (and own `trainerId` or `admin`) |
| `POST /api/sessions/:sessionId/mode`, `respond-join`, `join-requests/:studentId/decision`, `mute-student`, `unmute-student`, `remove-student`, `GET join-requests` | `trainer` \| `admin` | Must be active trainer of `sessionId` |
| `GET /api/sessions`, `GET /api/notes`, `GET /api/notes/:sessionId`, `GET /api/notes/:noteId/download` | `trainer` \| `student` | Scoped to institute; student restricted to enrolled online batches |
| `POST /api/notes/upload`, `DELETE /api/notes/:noteId` | `trainer` \| `admin` | Uploader `trainerId === req.user.instituteId` (or `admin`) |
| `POST /api/sessions/:sessionId/join`, `request-join` | `student` \| `trainer` | `instituteId` from JWT only; verifies `verifyStudentOnlineAccess` & not in `removedStudents` |
| `GET join-status/:studentId`, `request-status` | `student` \| `trainer` | Student may query only `studentId === req.user.instituteId` |
| `GET live-state`, `whiteboard`, `screen-frame`, `hand-raises` | `trainer` \| approved `student` | Must be room trainer or in `room.approvedStudents` (and not `removedStudents`) |
| `POST /api/sessions/:sessionId/hand-raise` | approved `student` | Must be in `approvedStudents`, not `removedStudents`; `studentId` forced to JWT `instituteId` |
| `POST /api/sessions/:sessionId/screen-frame`, `audio-chunk` | `trainer` | Must be active room trainer (verified via JWT, never `senderId` body) |
| **Socket `/`**: `trainer_respond_join`, `trainer_mute_student`, `trainer_unmute_student`, `trainer_remove_student`, `trainer_reply`, `switch_mode`, `screen_frame`, `screen_share_state`, `whiteboard_*`, `end_class` | `trainer` | `socket.data.user.role === 'trainer'` AND `socket.data.joinedRooms.has(rId)` |
| **Socket `/`**: `video_frame`, `media_state`, `audio_chunk`, `pcm_audio`, `webrtc_signal`, `webrtc_ready`, `ask_question`, `send_message`, `send_reaction`, `student_hand_raise`, `leave_class` | `trainer` \| approved `student` | Must be in `joinedRooms`; `senderId`/`fromId` forced from JWT; student `audio_chunk`/`pcm_audio` dropped if in `mutedStudents`; student `video_frame`/`media_state` allowed only when approved & not removed |
| **Socket `/voice`**: `join_voice`, `pcm_audio`, `audio_chunk` | `trainer` \| approved `student` | Verified `socket_stream` token; `senderId` forced from JWT; dropped if `mutedStudents` |
| **Global Broadcast Fix** | — | Replace `io.emit('join_approved'|'join_rejected')` (`L2292, L2296`) with `io.to(\`user_${normId(studentId)}\`)`; scope `sessions_updated`/`notes_updated` to authenticated institute room `inst_${instituteTag}` |

### M5. Verified Production CORS Allowlist & HTTP Hardening
- **Production Origins (`NODE_ENV=production`)**: Strictly `['https://rizeworldclasses.in', 'https://www.rizeworldclasses.in', 'https://backend.rizeworldclasses.in', 'https://appassets.androidplatform.net']` (+ optional `CORS_ORIGINS` env). Reject unknown browser `Origin` headers (no `*` fallback). Allow requests without an `Origin` header (native Android `HttpURLConnection`, server health checks).
- **Development Origins (`NODE_ENV !== 'production'`)**: Add `http://localhost:5173`, `http://localhost:5174`, `http://localhost:5001`, `https://localhost:5443`.
- **Rate Limiting & Note Download Safety**: Sliding-window rate limit on `/api/auth/login`, `/api/auth/stream-token`, and upload routes; MIME allowlist + `X-Content-Type-Options: nosniff` on `/api/notes/:noteId/download`.

---

## 3. Coordinated Backend / Frontend / Android Rollout (Zero Unauthenticated Bypasses)

Because legacy Android APKs and unauthenticated web clients do not send `Authorization` headers or `streamToken`s:
1. **Build & Distribute Client Updates First**:
   - Update `onlineClassApp/frontend/` & `web/` (`authFetch` + `streamToken` Socket.IO handshake + remove `web/src/App.jsx` `demo-token-*` switcher).
   - Update `MainActivity.java` & `ScreenCaptureService.java` to receive `streamToken` via `AndroidNativeBridge.startSystemScreenShareWithUser(..., authToken, streamToken)` and send `Authorization: Bearer <token>` on `/native-stream` + HTTP fallbacks.
   - Build and distribute new `RizeWorldLiveClass-release.apk` (`versionCode` bump) and `web/dist`.
2. **Staging Verification**: Deploy backend + frontend + APK to staging, execute full 18-case security & workflow suite.
3. **Database Backup & Password Migration**: Take MongoDB snapshot (`mongodump` on `MONGO_URI` & `AUTH_MONGO_URI`), run `migrate_external_passwords.js` only after explicit approval, verify logins.
4. **Production Cutover**: Deploy backend with `requireAuth` + `streamToken` enforcement; old unauthenticated APKs receive `401` and prompt user to download the updated APK from `/download` (no unauthenticated bypass).

---

## 4. File-by-File Dependency Order & Subphase Acceptance Criteria

| Subphase | Order & Exact Files | Acceptance Criteria |
| :--- | :--- | :--- |
| **2A** | `onlineClassApp/backend/models/ExternalModels.js`, `onlineClassApp/backend/scripts/migrate_external_passwords.js`, `onlineClassApp/backend/server.js` (JWT, `requireAuth`, `stream-token`, `logout`, CORS, rate limit, login hardening) | Missing/invalid/expired JWT returns `401`; `POST /api/auth/stream-token` issues 5m scoped token; CORS rejects unknown origins; legacy password dry-run completes cleanly. |
| **2B** | `onlineClassApp/backend/server.js` (REST route auth matrix, Socket.IO `/` & `/voice` `use()` middleware, `/native-stream` upgrade auth, room/institute isolation, targeted `io.to`) | All 18 security test cases pass against local backend; cross-institute/cross-room access returns `403`; removed students are disconnected immediately. |
| **2C** | `onlineClassApp/frontend/src/utils/authFetch.js`, `web/src/utils/authFetch.js`, `App.jsx`, `LoginScreen.jsx`, `TrainerDashboard.jsx`, `StudentDashboard.jsx`, `LiveClassRoom.jsx` (both `frontend/` & `web/`) | `web` & `frontend` builds succeed; all `fetch` calls send Bearer JWT; Socket.IO sends `streamToken` in `auth.token`; legitimate trainer & student E2E flows pass. |
| **2D** | `onlineClassApp/android-app/app/src/main/java/com/rizeworld/liveclass/MainActivity.java`, `ScreenCaptureService.java`, `AndroidManifest.xml`, `build_release_apk.sh` / `.ps1` | Release APK builds cleanly; `/native-stream` sends `Authorization: Bearer <streamToken>`; unauthenticated `/native-stream` rejected with `401`; Android screen & internal audio work end-to-end. |
| **2E** | `onlineClassApp/backend/tests/security.phase2.test.js`, `PHASE_2_SECURITY_CHANGELOG.md`, `PHASE_2_SECURITY_TEST_REPORT.md`, `PHASE_2_SECURITY_FINAL_REPORT.md` | All automated tests executed and passing with recorded evidence. |

---

## 5. Comprehensive Security Test Matrix (Required in Subphase 2E)
1. Missing JWT (`401`).
2. Invalid / tampered JWT (`401`).
3. Expired JWT (`401`).
4. Forged trainer role in `join_class` / REST body (ignored/rejected `403`).
5. Forged `instituteId` in `join_class` / `hand-raise` / `webrtc_signal` (overwritten or `403`).
6. Cross-institute access (user from Institute A accessing Institute B session/notes/roster -> `403`).
7. Cross-classroom access (student approved in Room A polling/subscribing to Room B -> `403`).
8. Student camera & microphone permissions (approved student allowed; muted student audio dropped; unapproved student blocked).
9. Trainer-only controls (`end_class`, `trainer_mute_student`, `trainer_unmute_student`, `trainer_remove_student`, `switch_mode`, `trainer_respond_join` by student -> rejected).
10. Removed participant reconnect attempts (disconnected immediately; `stream-token` & `join_class` rejected `403`).
11. Token replay & expired stream tokens (replayed `jti` or expired 5m `streamToken` on `/native-stream` / Socket.IO -> `401`).
12. Raw WebSocket `/native-stream` handshake authentication (missing/student token -> HTTP `401`/`403` before `101`).
13. Unauthorized media frame upload (`POST /screen-frame`, `POST /audio-chunk` without trainer JWT -> `401`/`403`).
14. Unauthorized notes & roster access (`/api/notes*`, `/api/students`, `/api/trainers`, `/api/batches`).
15. Cross-room event leakage (`join_approved`/`join_rejected` not visible to other rooms/users).
16. Socket.IO reconnect with valid vs expired JWT / revoked session.
17. Legacy password migration verification (`migrate_external_passwords.js` dry-run & hash verification; hardcoded/phone fallback rejected).
18. Existing legitimate trainer & student workflows (login, create/start class, join request/approve, audio/video/screen share, mute/unmute, remove, notes upload/download, end class).

---

## 6. Backup, Staging & Rollback Procedures
- **Backup**: Run `mongodump` on both `MONGO_URI` and `AUTH_MONGO_URI` prior to any external password migration.
- **Staging**: Test full stack (Backend + Web + Android APK) on staging environment before production cutover.
- **Rollback**:
  - Backend/Frontend: `git revert` Phase 2 commits and redeploy previous release tag; restore `mongodump` if DB migration occurred.
  - Android: Distribute prior signed APK if client regression occurs (never re-enable unauthenticated production bypasses).
