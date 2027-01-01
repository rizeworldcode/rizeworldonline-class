# Phase 2 — Final Security Implementation Plan
## RizeWorld Live Classrooms

> **Status**: **Strict Planning Document (No Application Code, `.env`, DB, or Production Config Modified)**  
> **Target Hosting**: Hostinger Shared Hosting (Node.js Backend)  
> **Clients**: React Web (`web/`, `onlineClassApp/frontend/`) & Existing Android WebView/Native Application (`onlineClassApp/android-app/`)  
> **Target Class Size**: 30–50 participants per classroom (trainer + students, both able to enable cameras)  
> **Out of Scope**: `mediasoup`, `coturn`, UDP media, DNS changes, or deleting legacy media code.

---

## 1. Verified Architecture & Identity Relationships (M1)

Inspection of [User.js](file:///Users/vikasjangid/Downloads/rezworld/onlineClassApp/onlineClassApp/backend/models/User.js), [Session.js](file:///Users/vikasjangid/Downloads/rezworld/onlineClassApp/onlineClassApp/backend/models/Session.js), [ExternalModels.js](file:///Users/vikasjangid/Downloads/rezworld/onlineClassApp/onlineClassApp/backend/models/ExternalModels.js), and [server.js](file:///Users/vikasjangid/Downloads/rezworld/onlineClassApp/onlineClassApp/backend/server.js) (`L1038–1275`, `L195–420`) establishes the following verified identity model:

| Identifier | Source Schema / Field | Example / Format | Actual Meaning |
| :--- | :--- | :--- | :--- |
| **User ID** | MongoDB `_id` (`User._id`, `ExternalStudent._id`, `ExternalTecher._id`) | ObjectId / string | Primary database document key (`jwt.id`) |
| **Trainer ID** | `ExternalTecher.techer_ID` / `User.instituteId` / `Session.trainerId` | `RW-TRN-104` (uppercase) | Trainer's RizeWorld ID; `Session.trainerId` defaults to `'RW-TRN-104'` |
| **Student ID** | `ExternalStudent.student_ID` / `User.instituteId` | `RW-STU-2026` (uppercase) | Student's RizeWorld ID |
| **Institute ID (`instituteId`)** | `User.instituteId` & JWT `instituteId` | `RW-TRN-104` or `RW-STU-2026` | **Participant's own RizeWorld ID** (NOT a tenant/organization ID) |
| **Institute Tag (`instituteTag`)** | **DOES NOT EXIST** in any schema | N/A | Previously assumed in error; this is a single-institute deployment (`RizeWorld Institute of AI & Digital Marketing`) |
| **Batch ID (`batchId`)** | `ExternalBatch.batch_id` & `Session.batchId` | String | Links `ExternalBatch.students` (array of `student_id`/`_id`) and `ExternalBatch.trainer_name` |
| **Session ID (`sessionId`)** | `Session.sessionId` | `SES-LIVE-101`, `SES-SCH-<ts>` | Classroom session identifier (`roomCode` defaults to `'RW-LIVE-101'`) |

### Corrected Authorization Condition (Strict Trainer Ownership Only)
- **Canonical Trainer Identity Mapping**:
  - Authenticated Trainer's canonical ID: `canonicalTrainerId = normId(req.user.instituteId)` (derived strictly from verified JWT, sourced from `ExternalTecher.techer_ID` or `User.instituteId`).
  - On `POST /api/sessions/create`, the server **must** overwrite `session.trainerId = canonicalTrainerId` and `session.trainerName = req.user.name` (replacing the current `trainerId || 'TR-101'` client-trusted assignment in `server.js:1933`).
- **Strict Ownership Rule (No Co-Teaching / No Alternate-Trainer Paths)**:
  - **Trainer-level non-session endpoints** (`POST /api/sessions/create`, `POST /api/notes/upload`, `GET /api/students`, `GET /api/trainers`, `GET /api/batches`): `req.user.role === 'trainer'` (verified active in DB).
  - **Session-scoped moderation & control endpoints** (`PUT /reschedule`, `POST /toggle-live`, `DELETE /sessions/:id`, `POST /mode`, `GET /join-requests`, `POST /respond-join`, `POST /decision`, `POST /mute-student`, `POST /unmute-student`, `POST /remove-student`, `POST /screen-frame`, `POST /audio-chunk`, and trainer Socket.IO/`/native-stream` events):
    - `req.user.role === 'trainer'` **AND** `session` exists **AND** `Boolean(session.trainerId)` **AND** `normId(session.trainerId) === normId(req.user.instituteId)`.
    - **Deny by default**: If `session.trainerId` is missing, ambiguous, or does not match `normId(req.user.instituteId)`, access is **denied (`403`)**. No `coTeachingAllowed` or alternate-trainer fallback paths are permitted.
- **Unresolved Canonical Mapping & Read-Only Reconciliation Findings**:
  - Read-only inspection of MongoDB `sessions` (4 documents), `users` (3 trainer documents), and `techer ` (2 external trainer documents) shows:
    - **Distinct `Session.trainerId` values**: `DC` (1 upcoming session: `SES-SCH-1796807453406`), `TR-101` (1 upcoming session: `SES-SCH-1797573557421`), and `RW-TRN-104` (2 completed sessions: `SES-SCH-1796447661849`, `SES-SCH-1796447955937`).
    - **ID Mapping**: `DC` and `TR-101` map directly to `ExternalTecher.techer_ID` (`DC`, `TR-101`). `RW-TRN-104` maps only to `User.instituteId` (`DEFAULT_ACCOUNTS`), not `ExternalTecher.techer_ID`. **Zero** unmapped sessions exist.
    - **Ambiguity Flagged for Manual Review**: Because `server.js:1933` currently defaults `trainerId` to `'TR-101'` when omitted and `Session.js:22` defaults to `'RW-TRN-104'`, `SES-SCH-1797573557421` (`TR-101`) cannot be proven non-defaulted without manual confirmation, and `RW-TRN-104` sessions belong to a seeded `DEFAULT_ACCOUNTS` user.
    - **Strict Ownership Readiness**: Once `POST /api/sessions/create` overwrites `session.trainerId = normId(req.user.instituteId)` (removing `'TR-101'`/`'RW-TRN-104'` defaults), strict ownership can be enforced for `ExternalTecher` trainers (`DC`, `TR-101`) without locking out legitimate assigned trainers, provided the 2 `RW-TRN-104` completed sessions and `TR-101` session ownership are manually confirmed.
- **Student Session Access**: `req.user.role === 'student'` **AND** `verifyStudentOnlineAccess(req.user.instituteId)` (active Online batch) **AND** approved in `room.approvedStudents` **AND** not in `room.removedStudents`.

---

## 2. Individual Participant Revocation (M2)

- **Composite Revocation Identity**: `{ sessionId: normId(sessionId), participantId: normId(studentId), role: 'student' }` (in a single-institute deployment, `participantId` uniquely identifies the student; scoping by `(sessionId, participantId)` guarantees removing `RW-STU-2026` never affects `RW-STU-2027` or other sessions).
- **Enforcement Lifecycle on `removeStudentFromRoom(sessionId, studentId)`**:
  1. Persist removal record `{ sessionId, participantId, removedAt, removedBy }` in MongoDB (`RoomRevocation` collection) + in-memory `room.removedStudents[sKey] = true`.
  2. Delete `studentId` from `room.approvedStudents` and `room.pendingRequests`.
  3. **Explicit Active Native WebSocket Connection Registry (`activeNativeStreams`) & Multi-Worker Coordination**:
     - Define identities distinctly (never compare MongoDB `_id` with `instituteId`):
       - `userId`: Canonical database user ID (`String(jwt.id)`, MongoDB `_id`).
       - `participantId`: Normalized RizeWorld ID (`normId(jwt.instituteId)`).
     - **Exact Canonical Session Matching (No `SES-LIVE-101` Fallback)**:
       - Require an explicit, non-empty `sessionId` (`normId(sessionId)`) on all stream-token requests, `/native-stream` upgrades, and removal operations (reject missing `sessionId` with `400`).
       - Remove the hardcoded `'SES-LIVE-101'` fallback from native connection removal and stream-token authorization; match strictly on `(participantId === sKey && sessionId === exactSessionId)`.
     - **Per-Worker Registry & Cleanup**:
       - Each worker maintains `activeNativeStreams = new Map()` (`connectionId -> { socket, userId, participantId, sessionId, channel, connectedAt }`).
       - Register `close`, `end`, `error`, and idle-timeout listeners on every native socket to deterministically delete its `connectionId` from `activeNativeStreams` and remove its `ActiveStreamConnection` slot in MongoDB.
     - **Cross-Worker Removal & MongoDB Coordination Architecture (`MONGO_URI`)**:
       - **Database Placement**: `RevokedToken`, `RoomRevocation`, and `ActiveStreamConnection` are stored in the **primary classroom MongoDB (`MONGO_URI`)**, never in `AUTH_MONGO_URI` (which remains read-only for external `students`, `techer `, and `batches`).
       - Do **not** assume Hostinger Shared Hosting provides sticky sessions, shared memory, or cross-worker Socket.IO coordination.
       - **Change Streams + Safe Recovery + Heartbeat Fallback**:
         - On startup (without a `resumeAfter` token), each worker must perform a **complete `RoomRevocation` reconciliation** against `MONGO_URI` before accepting protected connections.
         - On MongoDB Atlas (replica set), each worker watches `RoomRevocation` via a Change Stream (`resumeAfter` token stored in memory for reconnect with exponential backoff).
         - If a `resumeAfter` token is invalid or no longer available, the worker must perform a **full `RoomRevocation` reconciliation** before resuming the Change Stream.
         - Never silently resume normal authorization after a Change Stream error; if reconciliation or MongoDB verification fails, **remain fail-closed**.
         - Preserve the `<= 5s` `RoomRevocation` poll/heartbeat fallback **plus** per-sensitive-event MongoDB verification.
         - When a removal is observed, each worker immediately closes/destroys matching local `activeNativeStreams` sockets and disconnects matching `/` and `/voice` Socket.IO sockets owned by that worker.
       - **Fail-Closed Rule**: If `MONGO_URI` is disconnected or coordination/revocation queries fail, **fail closed** (reject handshakes `503`, deny sensitive operations, and disconnect affected sockets).
       - **Deployment Limitation**: Without verified single-worker pinning or sticky sessions on Hostinger Shared Hosting, cross-worker disconnect has a bounded propagation window (Change Stream/heartbeat) rather than synchronous in-process termination. Must be tested on Hostinger staging.
  4. **Immediate Socket.IO Disconnection (Both `/` and `/voice`)**: Find all connected sockets in `/` and `/voice` where `normId(socket.data.user.instituteId) === sKey` and `socket.data.joinedRooms.has(rId)`, emit `removed_from_class` to that student's sockets, leave the room, and call `socket.disconnect(true)`.
  5. **HTTP & Reconnect Rejection**: All session-scoped HTTP routes (`live-state`, `whiteboard`, `screen-frame`, `hand-raise`, `join-status`), `POST /api/auth/stream-token`, `join_class`, `join_voice`, `/native-stream` handshakes, and any in-flight sensitive events reject `(sessionId, studentId)` with `403 { code: 'REMOVED_FROM_CLASS' }` while the removal record is active.
  6. **Re-Login & Trainer Re-Approval**: If the removed student logs out and logs back in (`POST /api/auth/login`), their global login succeeds (they are not banned from the institute), **but** they still cannot enter `sessionId` until they submit `request-join` and the trainer explicitly approves (`processJoinDecision(..., true)`), which clears `removedStudents[sKey]` and deletes the `RoomRevocation` record.

---

## 3. Persistent Token Revocation on Hostinger Shared Hosting (M3)

- **Why In-Memory Maps Fail**: On Hostinger Shared Hosting, Node.js processes may be recycled/restarted by Passenger/cPanel or spawn multiple workers, wiping in-memory `revokedJtis` / `usedStreamJtis` and allowing logged-out or removed tokens to work again.
- **Recommended Solution (No Redis Required)**:
  - Use **existing MongoDB** (`MONGO_URI`, already connected via Mongoose in `server.js`) with a lightweight `RevokedToken` collection + TTL index (`expiresAt: { type: Date, index: { expires: 0 } }`) and a `RoomRevocation` collection:
    - On `POST /api/auth/logout`: insert `{ jti: req.user.jti, instituteId: req.user.instituteId, expiresAt }` into `RevokedToken`.
    - On `User` password change / admin disable: bump `tokenVersion` on `User` / `ExternalTecher` / `ExternalStudent` (or record `revokedBefore` timestamp in `RevokedSubject` collection).
    - On `requireAuth` / `io.use`: query `RevokedToken.exists({ jti })` and `RoomRevocation.exists(...)` directly against MongoDB. **Do not use negative caching** (never cache `"not revoked"`), so a newly revoked token is rejected immediately without any stale-allow window; any optional positive-only cache (caching confirmed revocations) is updated immediately on logout/removal.
    - **Strict Fail-Closed Authentication & Authorization (When MongoDB Cannot Verify)**:
      - Whenever `MONGO_URI` (`isMongoConnected === false` or query error) or `AUTH_MONGO_URI` (`isAuthMongoConnected === false` or query error) cannot verify `RevokedToken`, `RoomRevocation`, `Session` ownership, or `ExternalStudent`/`ExternalTecher` status, **all** verification paths must **fail closed** (never fall back to permissive in-memory state):
        1. **Protected REST requests**: Return `503 { code: 'AUTH_VERIFICATION_UNAVAILABLE' }`.
        2. **Socket.IO `/` & `/voice` handshakes**: Reject connection in `io.use` / `voiceNs.use` with `AUTH_VERIFICATION_UNAVAILABLE`.
        3. **Raw WebSocket `/native-stream` handshakes**: Reject with `HTTP/1.1 503 Service Unavailable` before `101 Switching Protocols`.
        4. **Stream-token issuance (`POST /api/auth/stream-token`)**: Return `503 { code: 'AUTH_VERIFICATION_UNAVAILABLE' }`.
        5. **Already-connected sockets & post-connection sensitive events**: Re-verify revocation/removal/ownership state against MongoDB on sensitive events (`end_class`, `trainer_mute_student`, `trainer_unmute_student`, `trainer_remove_student`, `trainer_respond_join`, `switch_mode`, `screen_frame`, `webrtc_signal`, `pcm_audio`, `audio_chunk`). If revocation verification fails or DB is unavailable, deny the sensitive operation (`auth_error` / `AUTH_VERIFICATION_UNAVAILABLE`) and immediately disconnect the affected already-connected socket(s).

---

## 4. Stream Token & Reconnection Design (M4)

- **No Tokens in URL Query Parameters**: Neither Browser Socket.IO nor Android `/native-stream` may pass JWTs or stream tokens in URL query strings (prevents leakage in server/proxy/access logs).
- **Token Architecture**:

| Connection Type | Token Type | TTL | Transport | Permitted Scope & Max Concurrent Connections |
| :--- | :--- | :--- | :--- | :--- |
| **Browser Socket.IO (`/`, `/voice`)** | `socket_stream` JWT (`POST /api/auth/stream-token`) | `5 min` | `socket.handshake.auth.token` | Permitted **only** on Socket.IO `/` & `/voice` (rejected on `/native-stream`). Max **1** active socket on `/` + **1** active socket on `/voice` per `(participantId, sessionId)`. |
| **Native Android WS (`/native-stream`)** | `native_stream` JWT (`POST /api/auth/stream-token`) | `5 min` | `Authorization: Bearer <streamToken>` HTTP Upgrade header | Permitted **only** on `/native-stream` `channel=screen\|audio` (rejected on Socket.IO `/` & `/voice`). Max **1** active `screen` + **1** active `audio` connection per `(participantId, sessionId)`. |
| **HTTP Media Fallbacks (`/screen-frame`, `/audio-chunk`)** | Standard Access JWT | `4h` | `Authorization: Bearer <accessJwt>` header | Checked against `RevokedToken`, `role === 'trainer'`, and strict session ownership. |

- **Atomic Cross-Worker Connection Limits (`ActiveStreamConnection` on `MONGO_URI`) & Scope Policy**:
  - **Namespace / Channel Restriction**: `socket_stream` tokens are rejected on `/native-stream` (`403`); `native_stream` tokens are rejected on Socket.IO `/` and `/voice`.
  - **Model (`backend/models/ActiveStreamConnection.js`)**:
    - Fields: `connectionId` (String, required), `workerId` (String, required), `userId` (String, required — canonical MongoDB `_id`), `participantId` (String, required — normalized `instituteId`), `sessionId` (String, required — normalized `sessionId`), `channel` (`'socket_main' | 'socket_voice' | 'native_screen' | 'native_audio'`, required), `slot` (Number, default `0`, required), `lastHeartbeatAt` (Date, required), `expiresAt` (Date, required).
    - Indexes (safe explicit lifecycle — **never** use automatic `syncIndexes()` on production startup, as `syncIndexes()` can drop undeclared indexes):
      - Create required indexes through a controlled, explicit index-creation step (`createIndexes`, never dropping or replacing existing indexes automatically).
      - Verify required indexes on startup using MongoDB index inspection (`collection.indexes()`).
      - Keep `ActiveStreamConnection` enforcement disabled (and **fail closed** on protected stream handshakes) until required indexes are verified; fail closed if index verification fails.
      - Unique compound index: `{ participantId: 1, sessionId: 1, channel: 1, slot: 1 }, { unique: true }`
      - TTL index: `{ expiresAt: 1 }, { expireAfterSeconds: 0 }`
  - **Atomic Reservation Semantics**:
    - Handshake runs `findOneAndUpdate({ participantId, sessionId, channel, slot: 0, expiresAt: { $lte: now } }, { $set: { connectionId, workerId, userId, lastHeartbeatAt: now, expiresAt: new Date(now + 45000) } }, { upsert: true, new: true })`.
    - **Live slot (`expiresAt > now`)**: Filter does not match; `upsert` attempts insert, hits the unique index (`E11000`), and handshake rejects with `429 CONNECTION_LIMIT_EXCEEDED`.
    - **Expired slot (`expiresAt <= now`)**: Filter matches and atomically transfers slot ownership to the new `connectionId` and `workerId` in one document operation.
    - **Simultaneous attempts / `E11000` races**: MongoDB serializes the index write; one worker wins and the losing worker receives `E11000` and rejects `429` (no blind retries against live slots).
  - **Conditional Heartbeat Renewal & Stale-Worker Fencing**:
    - Every `15s`, worker runs `updateOne({ participantId, sessionId, channel, slot: 0, connectionId, workerId }, { $set: { lastHeartbeatAt: now, expiresAt: new Date(now + 45000) } })`.
    - If `matchedCount === 0` (another worker took over after expiry, or slot was deleted), the stale worker **must immediately close that local socket** and never renew the slot.
  - **Cleanup**:
    - Normal disconnect (`close`/`end`/`error`): conditional `deleteOne({ participantId, sessionId, channel, slot: 0, connectionId, workerId })` so a stale socket cannot delete a newer owner's slot.
    - Worker crash: TTL index (`expiresAt: 45s`) + atomic `$lte: now` takeover recover orphaned slots.
    - If `MONGO_URI` is unavailable during reservation or heartbeat, fail closed (`503` / disconnect).
  - **Honest Security Scope of `parentAccessJti`**: Binding `streamToken` to `parentAccessJti` enables cascading revocation on logout or participant removal, **but `parentAccessJti` binding alone does not prevent token theft or cross-device replay**. Protection against theft/replay relies on TLS (`https://`/`wss://`), keeping tokens out of URLs, 5-minute TTL, namespace/channel scoping, and per-participant concurrency limits.
  - **On Expiry during Reconnect**: Client catches `connect_error` (`TOKEN_EXPIRED`), calls `POST /api/auth/stream-token` with its `4h` Access JWT to get a fresh 5m `streamToken`, and reconnects seamlessly. If Access JWT is expired (`401`) or user was removed (`403`), client exits the room cleanly.

---

## 5. Separate Camera & Microphone Permissions (M5)

Verified in `LiveClassRoom.jsx` (`media_state`, `video_frame`, `audio_chunk`, `pcm_audio`) and `server.js` (`L2335–2455`, `L3250–3340`):
- **Independent Permission Flags per Approved Student**:
  - `canPublishAudio`: `true` by default on approval, **set to `false` when `mutedStudents[sKey]` is true** (trainer mute).
  - `canPublishVideo`: `true` by default on approval (allows students to enable cameras in 30–50 participant classes), **independently controllable** without being disabled by mic mute.
  - `canPublishScreen`: `false` for students (`trainer` only unless explicitly granted).
- **Direction-Separated Backend Enforcement Matrix** (Publishing/Ingestion vs. Receiving/Subscribing vs. Moderation):

| Direction & Capability | Trainer | Approved Student (Unmuted) | Approved Student (Mic Muted) | Unapproved / Removed Student |
| :--- | :--- | :--- | :--- | :--- |
| **Receive / Subscribe — Classroom State & Screen** (`GET /live-state`, `GET /whiteboard`, `GET /screen-frame`, server→client `screen_frame`, `video_frame`, `pcm_audio`, `audio_chunk`, `webrtc_signal` downlink) | Allow | Allow | Allow | **Reject (`403`) / Do not emit** |
| **Publish / Ingest — Microphone** (client→server `audio_chunk`, `pcm_audio`, `/voice:pcm_audio`, `/voice:audio_chunk`, `media_state.isMicOn=true`; trainer-only `POST /audio-chunk`) | Allow | Allow (Socket `/`, `/voice`) | **Drop on server + force `isMicOn: false`** | **Drop / Disconnect** |
| **Publish / Ingest — Camera** (client→server `video_frame`, `media_state.isCameraOn=true`) | Allow | Allow | **Allow** (mic mute does NOT block camera) | **Drop on server** |
| **Publish / Ingest — Screen Share** (client→server `screen_frame`, `screen_share_state`, `/native-stream`, `POST /screen-frame`) | Allow | **Reject (`403`) / Drop** | **Reject (`403`) / Drop** | **Reject (`403`) / Drop** |
| **Control / Moderation** (`POST mute-student`, `unmute-student`, `remove-student`, `respond-join`, `toggle-live`, `mode`; Socket `trainer_*`, `switch_mode`, `end_class`) | Allow (strict owner) | **Reject (`403`)** | **Reject (`403`)** | **Reject (`403`)** |

---

## 6. Legacy Android APK Upgrade Workflow (M6)

Verified in `server.js` (`L846–862`, `L878`), `MainActivity.java` (`L52–57`, `L336–395`), `ScreenCaptureService.java` (`L204–220`, `L1403–1461`), and `AndroidManifest.xml` (`L3–5`):
- **Current State**: `serveApkFile` serves `/RizeWorldLiveClass.apk` (`Cache-Control: no-store`) and `/download` hosts the download page; `AndroidManifest.xml` is at `versionCode="6"`, `versionName="1.5"`. Currently, `MainActivity` / `ScreenCaptureService` send **no** auth headers on `/native-stream` or `/screen-frame` / `/audio-chunk`.
- **Safe Migration Sequence (Zero Unauthenticated Bypasses)**:
  1. **Update Android Client**: Add `authToken` + `streamToken` parameters to `AndroidNativeBridge.startSystemScreenShareWithUser(...)`, forward via `Intent` extras to `ScreenCaptureService`, and send `Authorization: Bearer <streamToken>` on `WsChannel.connectAsync` + `Authorization: Bearer <accessJwt>` on `postJsonWithKeepAlive`. Bump `versionCode="7"`, `versionName="1.6"`.
  2. **Add Version Check Endpoint**: `GET /api/app/version` (public) returns `{ minAndroidVersionCode: 7, latestVersionCode: 7, downloadUrl: '/download' }`. Frontend/WebView checks on startup and displays a blocking **"Update Required"** modal linking to `/download` if running `< 7`.
  3. **Verify on Staging**: Test updated APK (`versionCode 7`) end-to-end against staging backend.
  4. **Publish APK**: Upload/deploy updated `RizeWorldLiveClass.apk` to `/download` first so users can update.
  5. **Cutover Backend Enforcement**: Deploy Phase 2 backend auth enforcement. Old APKs (`<= 6`) receive `401` on `/native-stream` / HTTP fallbacks and are directed to `/download` — no unauthenticated bypass is ever enabled.

---

## 7. Safe Password Migration Verification (M7)

Verified in `ExternalModels.js` (`L44–45`, `L80–82`, `L94–95`) and `server.js` (`L83–187`, `L201–209`, `L1038–1275`):
- **Current State**:
  - `ExternalStudent`: `student_password` (hashed or plaintext), `plain_password` (`L45`).
  - `ExternalTecher`: `password`, `plain_password` (`L95`), plus empty-password fallback accepting `phone` or `techer_ID` (`L1109–1114`).
  - `User` / `DEFAULT_ACCOUNTS`: `passwordHash` + hardcoded plaintext bypass (`L1194`: `'trainer123'`, `'trainer123g'`, `'rize12345'`, `user.plainPassword`).
- **4-Stage Migration Strategy**:
  1. **Read-Only Dry Run (`onlineClassApp/backend/scripts/migrate_external_passwords.js --dry-run`)**: Scans `ExternalStudent`, `ExternalTecher`, `ExternalTecherPlural`, and `User` without modifying any record. Outputs counts and **non-secret IDs only** (never passwords!) for: (a) already-bcrypt hashed, (b) non-bcrypt `student_password`/`password` or populated `plain_password`, (c) empty/missing passwords. *(Note: creating this script is a Phase 2A implementation action requiring separate Phase 2A approval, and it must be inspected and proven read-only before `--dry-run` execution.)*
  2. **Backup**: Execute `mongodump` on both `MONGO_URI` and `AUTH_MONGO_URI` and verify backup integrity before any write.
  3. **Approved Migration & Reset**:
     - For accounts with a non-empty legacy password: hash with `bcryptjs` (cost 10) into `student_password` / `password` and `$unset: { plain_password: "" }`.
     - For accounts with empty/missing passwords: mark `passwordResetRequired: true` and issue admin-distributed one-time reset tokens (never fall back to `phone` or `techer_ID`).
  4. **Hard Removal**: Remove `optionalPlain` / plaintext comparison in `verifyPasswordFlexible` (`L201–209`), remove `phone`/`techer_ID` fallback (`L1109–1114`), and remove `DEFAULT_ACCOUNTS` login bypass (`L1194`).

---

## 8. Hostinger Shared Hosting Compatibility Audit

| Capability | Status | Evidence / Basis |
| :--- | :--- | :--- |
| **HTTP REST APIs (Express + Mongoose)** | **CONFIRMED** | Current production architecture (`backend.rizeworldclasses.in` serves Express REST APIs). |
| **MongoDB Atlas Persistence (`MONGO_URI`, `AUTH_MONGO_URI`)** | **CONFIRMED** | `server.js` connects to MongoDB Atlas via `mongoose`. |
| **Socket.IO WebSocket (`wss://`) & Transport Decision** | **UNVERIFIED (Staging Test Required)** | No Hostinger `.htaccess`/Passenger config exists in repo. Multi-worker Socket.IO HTTP `polling` fails without sticky sessions, so production requires **either verified sticky sessions OR WebSocket-only transport (`transports: ['websocket']`)**. Do **not** assume Hostinger supports either; both transport stability and cross-worker behavior are mandatory staging tests. |
| **Raw WebSocket Upgrade (`/native-stream`)** | **UNVERIFIED (Staging Test Required)** | Reverse proxy on shared hosting may intercept or strip `Upgrade: websocket` on custom paths. |
| **Process Persistence & Multi-Instance** | **CONFIRMED LIMITATION** | Shared hosting recycles idle/over-limit Node processes and may run multiple workers; in-memory `liveRooms` and in-memory token revocation maps are **not durable** across restarts. |
| **HTTP Media Fallbacks (`/screen-frame`, `/audio-chunk`)** | **CONFIRMED (With Rate/Payload Risk)** | Standard HTTPS POST/GET works on shared hosting, but 30–50 concurrent clients polling `live-state` / `screen-frame` every 850ms (~35–60 req/sec) may hit shared-hosting CPU/entry-process limits. |
| **30–50 Participant Media Load** | **UNVERIFIED (Blocked on Load Test)** | Must **not** be claimed capable without executing a 30–50 participant staging benchmark on the actual Hostinger environment. |

---

## 9. Complete REST & Socket.IO Authorization Matrices

### 9.1 REST Routes (`server.js`)
- **Public**: `GET /api/health`, `GET /api/app/version`, `GET /RizeWorldLiveClass*.apk`, `GET /RizeWorldLiveClass*.exe`, `GET /download`, `GET /pc`, `POST /api/auth/login` (rate-limited).
- **Authenticated (`requireAuth`)**: `GET /api/auth/me`, `PUT /api/auth/avatar` (own `instituteId` only), `POST /api/auth/logout`, `POST /api/auth/stream-token`.
- **Trainer-Only (`requireAuth` + `requireRole('trainer')`)**: `GET /api/students`, `GET /api/trainers`, `GET /api/batches`, `POST /api/sessions/create`, `PUT /api/sessions/:sessionId/reschedule`, `POST /api/sessions/:sessionId/toggle-live`, `DELETE /api/sessions/:sessionId`, `POST /api/sessions/:sessionId/mode`, `GET /api/sessions/:sessionId/join-requests`, `POST /api/sessions/:sessionId/respond-join`, `POST /api/sessions/:sessionId/join-requests/:studentId/decision`, `POST /api/sessions/:sessionId/mute-student`, `POST /api/sessions/:sessionId/unmute-student`, `POST /api/sessions/:sessionId/remove-student`, `POST /api/sessions/:sessionId/screen-frame`, `POST /api/sessions/:sessionId/audio-chunk`, `POST /api/notes/upload`, `DELETE /api/notes/:noteId`.
- **Session-Scoped (`requireAuth` + Membership/Ownership)**:
  - `GET /api/sessions`, `GET /api/notes`, `GET /api/notes/:sessionId`, `GET /api/notes/:noteId/download` (trainer or online-batch student).
  - `POST /api/sessions/:sessionId/join`, `POST /api/sessions/:sessionId/request-join` (student: `verifyStudentOnlineAccess` + not removed).
  - `GET /api/sessions/:sessionId/join-status/:studentId`, `GET /api/sessions/:sessionId/request-status` (student: own `instituteId` only; trainer: any).
  - `GET /api/sessions/:sessionId/live-state`, `GET /api/sessions/:sessionId/whiteboard`, `GET /api/sessions/:sessionId/screen-frame`, `GET /api/sessions/:sessionId/hand-raises` (room trainer or approved & non-removed student).
  - `POST /api/sessions/:sessionId/hand-raise` (approved & non-removed student, own `instituteId` only).

### 9.2 Socket.IO (`/`, `/voice`) & Raw WS (`/native-stream`)
- **Handshake**: `/` & `/voice` require `socket_stream` token in `socket.handshake.auth.token`; `/native-stream` requires `native_stream` token in `Authorization: Bearer` header.
- **Trainer-Only Events**: `trainer_respond_join`, `trainer_mute_student`, `trainer_unmute_student`, `trainer_remove_student`, `trainer_reply`, `switch_mode`, `screen_frame`, `screen_share_state`, `whiteboard_*`, `end_class`.
- **Approved-Participant Events**: `join_class`, `request_join_class`, `request_join`, `cancel_join_request`, `cancel_request`, `ask_question`, `send_message`, `send_reaction`, `student_hand_raise`, `webrtc_signal`, `webrtc_ready`, `video_frame`, `media_state`, `audio_chunk`, `pcm_audio`, `leave_class`, `/voice:join_voice`, `/voice:pcm_audio`, `/voice:audio_chunk` (identity always forced from verified token; `audio_chunk`/`pcm_audio` dropped if `mutedStudents[sKey]`; `video_frame` allowed for approved students even when mic-muted).
- **Targeted Emissions**: Replace `io.emit('join_approved'|'join_rejected')` with `io.to(\`user_${normId(studentId)}\`)`; scope `sessions_updated`/`notes_updated` to authenticated sockets only.

---

## 10. Phase 2A–2E Implementation Order & Rollback

| Subphase | Exact Files | Purpose | Rollback |
| :--- | :--- | :--- | :--- |
| **2A** | `onlineClassApp/backend/models/RevokedToken.js` (new), `onlineClassApp/backend/models/RoomRevocation.js` (new), `onlineClassApp/backend/models/ActiveStreamConnection.js` (new), `onlineClassApp/backend/scripts/migrate_external_passwords.js` (new), `onlineClassApp/backend/server.js` | Persistent revocation & atomic stream-slot models (`MONGO_URI`, controlled index creation + `collection.indexes()` verification before enforcement, fail closed if unverified), JWT `iss`/`aud`/`jti`, `stream-token`, `logout`, CORS allowlist, rate limit, dry-run password audit script | `git revert` 2A; no schema breaking changes |
| **2B** | `backend/server.js` | REST & Socket.IO `/`, `/voice`, `/native-stream` auth enforcement, separate cam/mic/screen permissions, targeted emits | `git revert` 2B |
| **2C** | `frontend/src/utils/authFetch.js` (new), `web/src/utils/authFetch.js` (new), `App.jsx`, `LoginScreen.jsx`, `TrainerDashboard.jsx`, `StudentDashboard.jsx`, `LiveClassRoom.jsx` (both `frontend/` & `web/`) | Attach Bearer JWT to all REST calls, mint 5m `streamToken` for Socket.IO `auth.token`, remove `demo-token-*` switcher, add APK update-required prompt | Redeploy prior `web/dist` & `frontend/dist` |
| **2D** | `android-app/app/src/main/java/com/rizeworld/liveclass/MainActivity.java`, `ScreenCaptureService.java`, `AndroidManifest.xml` (`versionCode=7`), `build_release_apk.sh/.ps1` | Pass `accessJwt` + `streamToken` to `ScreenCaptureService`; send `Authorization` header on `/native-stream` & HTTP fallbacks; build APK v1.6 | Distribute prior signed APK |
| **2E** | `backend/tests/security.phase2.test.js` (new), `PHASE_2_SECURITY_CHANGELOG.md`, `PHASE_2_SECURITY_TEST_REPORT.md`, `PHASE_2_SECURITY_FINAL_REPORT.md` | Execute all 30 security, permission, persistence & regression tests | Document & block cutover if any test fails |

---

## 11. Required 30-Case Final Security Test Matrix
1. **Missing JWT** (`401` on all protected REST routes).
2. **Invalid JWT** (`401` on tampered/malformed token).
3. **Expired JWT** (`401` + client clean logout).
4. **Forged trainer role** (body/join payload `role: 'trainer'` ignored/rejected `403`).
5. **Forged student identity** (`senderId`/`fromId`/`studentId` spoof overwritten/rejected `403`).
6. **Cross-institute / non-enrolled access** (non-online-batch or unauthorized user rejected `403`).
7. **Cross-session access** (student approved in Room A polling/subscribing Room B rejected `403`).
8. **Removed participant reconnect** (immediate disconnect + `stream-token`/`join_class`/HTTP `403` until trainer re-approves).
9. **Stream-token expiration** (expired 5m `streamToken` rejected on Socket.IO & `/native-stream`).
10. **Stream-token replay after logout/removal** (`parentAccessJti` revoked -> `streamToken` rejected).
11. **Legitimate Socket.IO reconnection** (reuses valid `streamToken` within 5m or mints fresh token seamlessly).
12. **Multiple legitimate connections** (`/` + `/voice` in browser, `screen` + `audio` in Android both succeed).
13. **Unauthorized native WS handshake** (`/native-stream` without/with student token returns HTTP `401`/`403` before `101`).
14. **Unauthorized REST media upload** (`POST /screen-frame`, `POST /audio-chunk` by student/unauth -> `401`/`403`).
15. **Unauthorized notes access** (`GET/POST/DELETE /api/notes*` without auth or non-trainer upload/delete -> `401`/`403`).
16. **Camera permission enforcement** (unapproved/removed student `video_frame` dropped; approved student allowed).
17. **Microphone permission enforcement** (muted/unapproved student `audio_chunk`/`pcm_audio` dropped on `/` & `/voice`).
18. **Mic mute without camera interruption** (muted student still publishes `video_frame` & `media_state.isCameraOn=true`).
19. **Trainer-only moderation controls** (`mute-student`, `unmute-student`, `remove-student`, `end_class`, `respond-join` by student -> `403`).
20. **Room & institute event isolation** (`join_approved`/`join_rejected` delivered only to target user room).
21. **Logout & token revocation** (`POST /api/auth/logout` writes `RevokedToken`; subsequent requests return `401`).
22. **Backend restart & revocation persistence** (restart Node process -> logged-out JWT & removed student remain rejected via MongoDB).
23. **Legacy password migration dry-run** (`migrate_external_passwords.js --dry-run` outputs counts/IDs with zero plaintext passwords logged).
24. **Trainer login regression** (external & `User` trainer login succeeds `200`).
25. **Student login regression** (online-batch student succeeds `200`; offline-batch student blocked `403`).
26. **Existing classroom workflow regression** (create, start, join request/approve, chat, Q&A, whiteboard, notes, end class).
27. **Android screen-sharing regression** (`MediaProjection` via `/native-stream` with `Authorization` header works).
28. **Android internal-audio regression** (`AudioPlaybackCapture` `0x02`/`0x04` over authenticated `/native-stream` works).
29. **Legacy APK update-required workflow** (`versionCode < 7` receives update prompt / `401` on protected media, directed to `/download`).
30. **30–50 participant load-test readiness** (staging benchmark on Hostinger Shared Hosting measuring CPU, memory, WS stability, and HTTP polling overhead).

---

## 12. Confirmed Decisions & Remaining Approval Gates

### Confirmed Decisions (Locked)
1. **Strict Trainer Ownership Only**: `coTeachingAllowed` and alternate-trainer paths are removed. Session moderation requires `normId(session.trainerId) === normId(req.user.instituteId)` (deny by default if missing or ambiguous).
2. **Read-Only Password Dry-Run**: Approved as read-only only; exact intended path is `onlineClassApp/backend/scripts/migrate_external_passwords.js` (matching the `onlineClassApp/backend/` package root). It does **not** currently exist in the repository; creating it is a Phase 2A implementation action requiring separate Phase 2A approval, and it must be inspected and proven read-only before `--dry-run` execution.
3. **Demo-Token Switcher Removal**: Removing `handleSwitchRole` (`demo-token-*`) in `web/src/App.jsx` is approved as a Subphase 2C implementation requirement (not edited yet).

### Remaining Gates Before Phase 2A Implementation
1. **Explicit Approval for Phase 2A**: Phase 2A is **NOT approved yet**; awaits user review of this corrected plan and review report.
2. **Missing Dry-Run Script**: `onlineClassApp/backend/scripts/migrate_external_passwords.js` must be created under Phase 2A approval and inspected as demonstrably read-only in `--dry-run` mode before executing the external account audit.
3. **Existing Session `trainerId` Reconciliation**: Existing `Session` documents with placeholder `trainerId` (`'TR-101'`, `'RW-TRN-104'`, or empty) must be mapped to canonical `techer_ID` / `instituteId` values or they will be denied (`403`) under strict ownership.
4. **Hostinger Shared Hosting Staging Verification**: Persistent Socket.IO `wss://`, `/native-stream` raw WS upgrade, and 30–50 participant load remain unverified.
