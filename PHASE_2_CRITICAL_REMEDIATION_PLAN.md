# RizeWorld Phase 2 — Critical Security Remediation Plan (Final)

> **Mode**: Plan-Only (No source files, DB records, `.env`, secrets, or APKs modified)  
> **Trigger**: Post-Implementation Audit (`PHASE_2_POST_IMPLEMENTATION_AUDIT.md`) verdict `NOT READY FOR STAGING`  
> **Final Verdict**: **`READY FOR GROUP A APPROVAL`**

---

## Scope 1 — Socket.IO Authorization & `DASHBOARD` / Event Rejection Model (P0)

**Target File**: `onlineClassApp/backend/server.js`

### 1.1 Exact Authorization Model for `DASHBOARD` Sockets & `request_join`
- **Why `DASHBOARD` Exists**: `TrainerDashboard.jsx` and `StudentDashboard.jsx` maintain a single Socket.IO `/` connection for `sessions_updated`, `notes_updated`, `join_approved`, and `join_requests_updated` before entering `LiveClassRoom.jsx`. Keeping a strictly scoped `DASHBOARD` `socket_stream` avoids opening N sockets per upcoming session on the student dashboard.
- **Strict `DASHBOARD` Scope Rules**:
  - **Permitted Roles**: `'trainer'` (active in `ExternalTecher`) and `'student'` (must pass `verifyStudentOnlineAccess(instituteId)` at `POST /api/auth/stream-token` issuance AND on `student_login` / `request_join`).
  - **Verified Identity**: Derived solely from `socket.data.user` (`instituteId`, `role`, `name`, `id`). Payload identity/role fields are ignored.
  - **Hard Restrictions on `DASHBOARD` Sockets**:
    - **Denied**: `join_class` for live `SES-*` rooms, all media publishing (`video_frame`, `pcm_audio`, `audio_chunk`, `screen_frame`), and all moderation (`trainer_*`, `whiteboard_*`, `switch_mode`, `end_class`).
    - **Allowed**: Receiving `authenticated_users` / `user_${instituteId}` updates, plus `student_login`, `request_join*`, `cancel_join_request*` for a **valid existing `Session.sessionId`** (checked against `Session` in `MONGO_URI`, `verifyStudentOnlineAccess`, and `!isParticipantRemovedPersistent`).

### 1.2 Event Rejection Policy (Preserving Legitimate UX)
| Violation Category | Examples | Server Action |
| :--- | :--- | :--- |
| **Ordinary Permission Denial** | Muted student sends `pcm_audio`; unapproved student sends `video_frame` or `send_reaction`; student emits `whiteboard_*` once | Drop event and emit non-fatal `permission_denied` (`403`) — **do NOT disconnect** legitimate user. |
| **Forged Identity Field** | Client sends mismatched `studentId`/`senderId`/`user` in `student_login`, `request_join`, `send_reaction`, `student_hand_raise`, `leave_class` | Ignore payload identity and force `socket.data.user.instituteId` (or emit `permission_denied` if target mismatch); increment per-socket abuse counter. |
| **Invalid / Expired / Revoked Auth** | `TOKEN_REVOKED`, `REMOVED_FROM_CLASS`, `AUTH_VERIFICATION_UNAVAILABLE` | Deny operation (`auth_error`) and **immediately disconnect** socket. |
| **Repeated Malicious Operations** | `>= 5` unauthorized trainer-only or forged-identity attempts within `10s` on the same socket | Emit `auth_error` (`FORBIDDEN_ABUSE`) and **disconnect** socket. |

### 1.3 Complete Socket.IO Event Inventory (All 40 Handlers Across `/` & `/voice`)

Every sensitive handler below must fail closed (`503` / `auth_error` + disconnect) whenever `!isMongoConnected || !isSecurityIndexesVerified() || !revocationSyncHealthy`.

| Handler (Line) | NS | Role / Ownership | Room / Approval / Revocation Checks | Current Status & Remediation |
| :--- | :--- | :--- | :--- | :--- |
| `join_class` (`L3449`) | `/` | Auth JWT (`trainer` owner or `student`) | Exact `streamSessionId !== 'DASHBOARD'`; student: `verifyStudentOnlineAccess` + `!RoomRevocation` + `revocationSyncHealthy` + `isSecurityIndexesVerified()` | Add `!isSecurityIndexesVerified()` & `revocationSyncHealthy` gate |
| `student_login` (`L3562`) | `/` | `student` only | Ignore payload `studentId`/`name`; `Session` exists + `verifyStudentOnlineAccess` + `!RoomRevocation` + fail-closed gate | **Remediate**: enforce JWT identity & DB checks |
| `request_join_class`, `request_join` (`L3616–3617`) | `/` | `student` only | Ignore payload `studentId`/`name`; `Session` exists + `verifyStudentOnlineAccess` + `!RoomRevocation` + fail-closed gate | **Remediate**: enforce JWT identity & DB checks |
| `cancel_join_request`, `cancel_request` (`L3629–3630`) | `/` | `student` only | Force `studentId = socket.data.user.instituteId` | **Remediate**: force JWT identity |
| `trainer_respond_join` (`L3633`) | `/` | **Strict Trainer Owner** | `verifySocketSensitiveOp(socket, rId, { requireTrainer: true })` (checks `isMongoConnected && isSecurityIndexesVerified() && revocationSyncHealthy`) | Gate with `isSecurityIndexesVerified()` & `revocationSyncHealthy` |
| `trainer_mute_student` (`L3640`) | `/` | **Strict Trainer Owner** | Same as `trainer_respond_join` | Same |
| `trainer_unmute_student` (`L3646`) | `/` | **Strict Trainer Owner** | Same as `trainer_respond_join` | Same |
| `trainer_remove_student` (`L3652`) | `/` | **Strict Trainer Owner** | Same as `trainer_respond_join` | Same |
| `ask_question` (`L3660`) | `/` | Approved `student` | Force `studentId` from JWT; require `room.approvedStudents[sKey]` + `verifySocketSensitiveOp` | Add `verifySocketSensitiveOp` + approval check |
| `trainer_reply` (`L3697`) | `/` | **Strict Trainer Owner** | `verifySocketSensitiveOp(socket, rId, { requireTrainer: true })` | Add `verifySocketSensitiveOp` |
| `send_message` (`L3728`) | `/` | Trainer owner or Approved `student` | Force `sender`/`role`/`studentId` from JWT; require `verifySocketSensitiveOp` + approval | Add `verifySocketSensitiveOp` + approval check |
| `switch_mode` (`L3763`) | `/` | **Strict Trainer Owner** | `verifySocketSensitiveOp(socket, rId, { requireTrainer: true })` | Gate with `isSecurityIndexesVerified()` & `revocationSyncHealthy` |
| `screen_frame` (`L3773`) | `/` | **Strict Trainer Owner** | `verifySocketSensitiveOp(socket, rId, { requireTrainer: true })` | Same |
| `screen_share_state` (`L3808`) | `/` | **Strict Trainer Owner** | `verifySocketSensitiveOp(socket, rId, { requireTrainer: true })` | Same |
| `video_frame` (`L3839`) | `/` | Trainer owner or Approved `student` | `revocationSyncHealthy && isSecurityIndexesVerified()`; student: `approvedStudents` & `!removedStudents` (allowed when mic-muted) | Add fail-closed gate & `permission_denied` |
| `media_state` (`L3860`) | `/` | Trainer owner or Approved `student` | Same as `video_frame`; mic-muted student forced `isMicOn: false` | Add fail-closed gate |
| `webrtc_signal` (`L3885`) | `/` | Trainer owner or Approved `student` | Force `fromId` from JWT; require `verifySocketSensitiveOp` + room membership/approval | Add `verifySocketSensitiveOp` |
| `webrtc_ready` (`L3900`) | `/` | Trainer owner or Approved `student` | Force `peerId` from JWT; require room membership | Add room membership check |
| `audio_chunk` (`L3911`), `pcm_audio` (`L3923`) | `/` | Trainer owner or Approved `student` (unmuted) | `revocationSyncHealthy && isSecurityIndexesVerified()`; drop if unapproved, removed, or `mutedStudents[sKey]` | Add fail-closed gate |
| `whiteboard_action` (`L3936`) | `/` | **Strict Trainer Owner** | `verifySocketSensitiveOp(socket, rId, { requireTrainer: true })` | Gate with `isSecurityIndexesVerified()` & `revocationSyncHealthy` |
| `whiteboard_slide` (`L3951`), `whiteboard_undo` (`L3963`), `whiteboard_draw` (`L3989`), `whiteboard_draw_line` (`L3990`), `whiteboard_clear` (`L4000`), `whiteboard_cleared` (`L4001`), `whiteboard_grid` (`L4004`) | `/` | **Strict Trainer Owner** | Require `streamSessionId !== 'DASHBOARD'`; `await verifySocketSensitiveOp(socket, rId, { requireTrainer: true })` | **Remediate**: add `verifySocketSensitiveOp` |
| `send_reaction` (`L4012`) | `/` | Trainer owner or Approved `student` | Force `senderId/Role/Name` from JWT; require `approvedStudents` + `!removedStudents` + fail-closed gate | **Remediate**: force JWT identity & approval check |
| `student_hand_raise` (`L4027`) | `/` | Approved `student` (or Trainer) | Force `sId/sName` from JWT; `await verifySocketSensitiveOp(socket, rId)` + `approvedStudents` | **Remediate**: force JWT identity & `verifySocketSensitiveOp` |
| `end_class` (`L4037`) | `/` | **Strict Trainer Owner** | `verifySocketSensitiveOp(socket, rId, { requireTrainer: true })` | Gate with `isSecurityIndexesVerified()` & `revocationSyncHealthy` |
| `leave_class` (`L4067`) | `/` | Trainer or `student` | Ignore payload `user`; use `socket.data.user` & `socket.roomId` | **Remediate**: force JWT identity |
| `disconnect` (`L3437`, `L4094`) | `/` | Lifecycle | Release `ActiveStreamConnection` slot & update room participants | Already implemented |
| `/voice:join_voice` | `/voice` | Trainer owner or Approved `student` | Force `instituteId` from JWT; exact `streamSessionId` match; `!RoomRevocation` + fail-closed gate | Add `isSecurityIndexesVerified()` & `revocationSyncHealthy` |
| `/voice:pcm_audio`, `/voice:audio_chunk` | `/voice` | Trainer owner or Approved `student` (unmuted) | `revocationSyncHealthy && isSecurityIndexesVerified()`; drop if unapproved, removed, or `mutedStudents[sKey]` | Add fail-closed gate |
| `/voice:disconnect` | `/voice` | Lifecycle | Release `ActiveStreamConnection` `socket_voice` slot | Already implemented |

---

## Scope 2 — Concurrency-Safe `RoomRevocation` Multi-Worker Sync (P0)

**Target Files**: `onlineClassApp/backend/server.js`, `onlineClassApp/backend/security/phase2Auth.js`.

### Fail-Closed Concurrency-Safe Design
1. **Serialized Single-Flight Reconciliation Queue**:
   - All `RoomRevocation` state updates (startup, Change Stream `insert`/`update`/`replace`/`delete`, and `5s` heartbeat) run through a **single-flight serialized async queue** (`enqueueRevocationSync(reason)`), preventing concurrent `find()` and Change Stream callbacks from interleaving or letting stale snapshots overwrite newer state.
   - Maintain an authoritative in-memory snapshot `authoritativeRevocations = Map<sessionId, Set<participantId>>` updated only inside the serialized queue.
2. **Re-Approval (`delete`) & Newly Created Rooms**:
   - Inside serialized reconciliation, query `RoomRevocation.find({}).lean()`, rebuild `authoritativeRevocations`, and sync **every** room in `liveRooms`: add active DB revocations (deleting `approvedStudents` + calling `disconnectParticipantEverywhere`) **and** clear any `pId` from `room.removedStudents` that is no longer in `authoritativeRevocations`.
   - `getOrCreateLiveRoom(roomId)` initializes `room.removedStudents` directly from `authoritativeRevocations.get(normId(roomId))` so newly created rooms on any worker immediately enforce pre-existing revocations.
3. **Invalid Resume Tokens & Worker Restarts**:
   - Worker startup (no `resumeAfter`) or Change Stream `error`/`invalidate`: set `revocationSyncHealthy = false`, clear `roomRevocationResumeToken`, enqueue full reconciliation, and set `revocationSyncHealthy = true` **only** after reconciliation succeeds without error.
4. **All Security Gates (`isSecurityIndexesVerified()` + `isMongoConnected` + `revocationSyncHealthy`)**:
   - **REST (`requireAuth`, `POST /api/auth/stream-token`, `assertStrictTrainerSessionOwner`, `assertSessionReadAccess`)**: Fail closed (`503 AUTH_VERIFICATION_UNAVAILABLE`) whenever `!isMongoConnected || !isSecurityIndexesVerified() || !revocationSyncHealthy`.
   - **New Handshakes (`io.use`, `voiceNs.use`, `/native-stream` upgrade)**: Reject with `503 AUTH_VERIFICATION_UNAVAILABLE` whenever `!isMongoConnected || !isSecurityIndexesVerified() || !revocationSyncHealthy`.
   - **Existing Connected Sockets (`verifySocketSensitiveOp` & media/moderation handlers)**: Check `isMongoConnected && isSecurityIndexesVerified() && revocationSyncHealthy`; if `false`, emit `auth_error` (`AUTH_VERIFICATION_UNAVAILABLE`) and **immediately disconnect** the affected socket(s).

---

## Scope 3 — Android APK Build & Version Gate Integration (P1)
- **Files**: `onlineClassApp/android-app/app/build.gradle` (`versionCode 7`, `versionName "1.6"`), `MainActivity.java` (add `@JavascriptInterface getAppVersionCode()`), `onlineClassApp/frontend/src/App.jsx`, `web/src/App.jsx`.
- **Plan**: Wire `GET /api/app/version` check in `App.jsx` inside Android WebView (`getAppVersionCode() < minAndroidVersionCode` -> blocking Update Required modal to `/download`), rebuild & sign `versionCode 7` APK (`release.keystore`), verify with `apksigner` & `aapt2`, and test on physical Android device (do not publish/distribute yet).

---

## Scope 4 — Historical Trainer Ownership (`RW-TRN-104`) (P1)
- **Recommended**: Archive/treat the 2 `completed` `RW-TRN-104` sessions (`SES-SCH-1796447661849`, `SES-SCH-1796447955937`) as **read-only historical records** (preserving strict ownership). Only migrate `trainerId` if an admin independently verifies the true `ExternalTecher.techer_ID` owner and authorizes a backed-up migration.

---

## Blockers, Implementation Order & Approval Gates
- **P0 Blockers**: (1) 11 unguarded Socket.IO handlers + `DASHBOARD` scoping; (2) concurrency-safe `RoomRevocation` multi-worker sync + `revocationSyncHealthy` fail-closed enforcement on existing sockets.
- **P1 Blockers**: (1) `versionCode 7` APK build & physical-device test; (2) client `/api/app/version` gate; (3) `RW-TRN-104` historical session decision; (4) Hostinger staging & 30–50 load test.
- **Approval Gates**:
  - **Gate 1 (Group A — P0)**: Socket.IO authorization + `RoomRevocation` concurrency-safe sync + fail-closed existing-socket enforcement.
  - **Gate 2 (Group B — P1)**: `RW-TRN-104` archival/migration decision.
  - **Gate 3 (Group C — P1)**: `/api/app/version` client prompt + `versionCode 7` signed APK build.
  - **Gate 4 & 5 (Group D)**: Full 32-case test execution (local → multi-worker → fault simulation → physical Android → Hostinger staging → load benchmark) before production cutover.

**Final Verdict**: **`READY FOR GROUP A APPROVAL`**
