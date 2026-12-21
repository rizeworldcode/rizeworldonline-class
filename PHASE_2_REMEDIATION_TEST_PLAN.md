# RizeWorld Phase 2 — Remediation Test Plan & Group A Evidence Report

> **Status**: **Group A Implemented — Runtime Handler Verification Complete (Backend Scope)**  
> **Disposable Test Databases**: `MONGO_DB=rizeworld_test_groupA`, `AUTH_MONGO_DB=rizeworld_auth_test_groupA` (Production databases untouched)  
> **Actual Executed Commands**:
> - `node onlineClassApp/backend/tests/security.phase2.test.js` (`:5081`) → **10 / 10 test groups PASSED** (`exit 0`)
> - `node onlineClassApp/backend/tests/groupA.remediation.test.js` (`:5082`, `:5083`, `:5084`) → **10 / 10 test groups PASSED** (`exit 0`)

---

## 1. Environment Breakdown
1. **Local Single-Process (`:5081`)**: `node server.js` (`DISABLE_HTTPS=true`, `PORT_OVERRIDE=5081`) + disposable MongoDB Atlas DBs (`rizeworld_test_groupA`, `rizeworld_auth_test_groupA`).
2. **Multi-Worker Local (`:5082` & `:5083`)**: `2` Node.js processes with distinct `WORKER_ID` sharing `rizeworld_test_groupA` & `rizeworld_auth_test_groupA`.
3. **MongoDB & Sync Fault Simulation (`:5084` + `:5082`)**: Unreachable `MONGO_URI_OVERRIDE=mongodb://127.0.0.1:27999/rizeworld_test_groupA?serverSelectionTimeoutMS=300` on `:5084`, plus `NODE_ENV=test` `ENABLE_GROUPA_FAULT_HOOK=1` (`break_sync` / `recover_sync`) on `:5082`.
4. **Physical Android Device**: `NOT TESTED — OUTSIDE GROUP A`.
5. **Hostinger Shared Hosting Staging & 30–50 Load Benchmark**: `NOT TESTED — OUTSIDE GROUP A`.

---

## 2. Accurate 32-Case Test Matrix (Strict PASS / PARTIAL PASS / NOT TESTED)

| Case # | Case | Status | Observed Evidence & Limitations |
| :--- | :--- | :--- | :--- |
| **1** | Missing JWT | **PASS** | `security.phase2.test.js`: `401` on 7 protected GET routes |
| **2** | Invalid JWT | **PASS** | `security.phase2.test.js`: `401` on malformed JWT |
| **3** | Expired JWT | **PASS** | `security.phase2.test.js`: `401` on expired JWT |
| **4** | Forged trainer role (`join_class` & whiteboard) | **PASS** | `groupA.remediation.test.js`: Student rejected `FORBIDDEN_ROLE` on `whiteboard_slide`, `whiteboard_draw`, `whiteboard_undo`, `whiteboard_grid`, `trainer_mute_student`, `trainer_remove_student`; 6 rapid `whiteboard_clear` attempts disconnected with `FORBIDDEN_ABUSE`. |
| **5** | Forged student identity (`student_login`, `request_join`, `cancel_*`, `send_reaction`, `hand_raise`) | **PASS** | `groupA.remediation.test.js` (`B1`): `send_reaction` (`senderId`), `student_hand_raise` (`studentId`), `request_join` (`instituteId`), and `cancel_join_request` all forced to JWT `instituteId`; trainer role rejected `FORBIDDEN_ROLE` on `student_login`. |
| **6** | Invalid credentials login | **NOT TESTED** | Runtime `POST /api/auth/login` invalid-password test not executed. |
| **7** | Cross-session & `DASHBOARD` isolation | **PASS** | `security.phase2.test.js`: `TEST-TRN-1` blocked `403` on `SES-TEST-2`; `groupA.remediation.test.js` (`B2`/`B8`): `DASHBOARD` blocked from `join_class`, `whiteboard_clear`, and media relay; student blocked `FORBIDDEN_SESSION` on `join_class` & `request_join` to `SES-TEST-GROUPA-2`; non-owner trainer `TEST-TRN-2` blocked `403 FORBIDDEN_SESSION_OWNER`. |
| **8** | Multi-worker removal & re-approval | **PASS** | `groupA.remediation.test.js`: Worker B (`:5083`) `remove-student` disconnected Worker A (`:5082`) socket & blocked `stream-token` (`403 REMOVED_FROM_CLASS`); re-approval on Worker B deleted `RoomRevocation` (`null`), synced `approvedStudentIds`, allowed `stream-token` (`200`), and student rejoined & published `video_frame` on Worker A. |
| **9** | Stream-token expiration | **NOT TESTED** | `5m` TTL wired in `phase2Auth.js`; expired stream token not runtime-tested. |
| **10** | Stream-token replay after logout & removal | **PASS** | `security.phase2.test.js` (`401` after `/api/auth/logout`) & `groupA.remediation.test.js` (`403 REMOVED_FROM_CLASS` after removal). |
| **11** | Legitimate Socket.IO reconnection | **NOT TESTED** | `attachStreamTokenReconnect` in client; outside Group A backend runtime. |
| **12** | Multi-worker atomic slot limit & stale renewal | **PASS** | `security.phase2.test.js`: `429` duplicate slot rejection, `renewStreamSlot` true/false stale check, and `releaseStreamSlot`. |
| **13** | Unauthorized native WS handshake | **PARTIAL PASS** | `security.phase2.test.js`: `/native-stream` HTTP `401` on missing & `socket_stream` token. Student-role `native_stream` token & `roomId` mismatch not executed. |
| **14** | Unauthorized REST media upload | **PARTIAL PASS** | `security.phase2.test.js`: Student `POST /screen-frame` `403`. `POST /audio-chunk` & unauthenticated `POST /screen-frame` not explicitly executed. |
| **15** | Unauthorized notes access | **PARTIAL PASS** | `security.phase2.test.js`: Missing JWT `401` on `/api/notes`, student `POST /notes/upload` `403`. `DELETE /api/notes/:id` & `/download` not executed. |
| **16** | Camera permission enforcement | **PASS** | `groupA.remediation.test.js` (`B3`/`B7`): Approved `TEST-STU-ONLINE` `video_frame` relayed; unapproved `TEST-STU-UNAPPROVED` rejected `APPROVAL_REQUIRED` without relay; removed student disconnected and post-removal `video_frame` dropped. |
| **17** | Microphone permission enforcement | **PASS** | `groupA.remediation.test.js` (`B4`): Muted `TEST-STU-ONLINE` `pcm_audio` dropped on `/` and `/voice`; unmuted `/voice` `pcm_audio` & `audio_chunk` relayed; `/voice` disconnect released `ActiveStreamConnection`. |
| **18** | Camera continuity while mic muted | **PASS** | `groupA.remediation.test.js`: Muted `TEST-STU-ONLINE` `pcm_audio` dropped while `video_frame` relayed to trainer. |
| **19** | Legitimate trainer moderation & whiteboard controls | **PASS** | `groupA.remediation.test.js` (`B6`/`B9`–`B14`): `TEST-TRN-1` REST `200` (`respond-join`, `mute-student`, `remove-student`) + Socket `trainer_respond_join`, `trainer_mute_student`, `trainer_unmute_student`, `trainer_remove_student`, `trainer_reply`, `switch_mode`, `screen_share_state`, `screen_frame`, `whiteboard_action`, `whiteboard_slide`, `whiteboard_undo`, `whiteboard_draw`, `whiteboard_draw_line`, `whiteboard_clear`, `whiteboard_cleared`, `whiteboard_grid`, and `end_class` all succeeded. |
| **20** | Room & institute event isolation | **PARTIAL PASS** | `groupA.remediation.test.js` (`B9`/`B12`/`B14`): `join_approved` (to `student_login` only), `force_mute` (to muted student only), `trainer_reply` (to `TEST-STU-ONLINE` only), and `webrtc_signal` (JWT `fromId`) verified; `notes_updated` and 3rd-peer `webrtc_signal` negative isolation not runtime-tested. |
| **21** | Logout & token revocation | **PASS** | `security.phase2.test.js`: `POST /api/auth/logout` persisted `RevokedToken` & blocked `/api/sessions` (`401`). |
| **22** | Worker restart & revocation persistence | **NOT TESTED** | Persistence in MongoDB `RevokedToken`/`RoomRevocation`; worker restart replay not executed. |
| **23** | Legacy password migration dry-run | **NOT TESTED — OUTSIDE GROUP A** | Excluded from Group A execution. |
| **24** | Trainer login regression | **NOT TESTED** | Runtime `POST /api/auth/login` trainer test not executed. |
| **25** | Student login & offline-batch eligibility | **PARTIAL PASS** | `groupA.remediation.test.js`: Offline `TEST-STU-OFFLINE` rejected `403 ONLINE_BATCH_REQUIRED` and online `TEST-STU-ONLINE` allowed `200` on `/api/auth/stream-token`; `POST /api/auth/login` not executed. |
| **26** | Full classroom workflow regression | **NOT TESTED** | Full E2E classroom lifecycle not executed. |
| **27** | Android screen-sharing regression | **NOT TESTED — OUTSIDE GROUP A** | Excluded from Group A. |
| **28** | Android internal-audio regression | **NOT TESTED — OUTSIDE GROUP A** | Excluded from Group A. |
| **29** | Legacy APK update-required workflow | **NOT TESTED — OUTSIDE GROUP A** | Backend `GET /api/app/version` (`200`) passed; client/APK excluded from Group A. |
| **30** | Hostinger staging & 30–50 load benchmark | **NOT TESTED — OUTSIDE GROUP A** | Excluded from Group A. |
| **31** | Reconciliation race conditions | **PASS** | `groupA.remediation.test.js` (`Case 31A` & `31B`): Deterministic `arm_reconcile_barrier` paused `reconcileRoomRevocationsFromDb()` (`revocationSyncHealthy=false`, `503`) while Worker B triggered Change Stream `INSERT` (`31A`) and `DELETE` (`31B`); stale `find()` did not overwrite queued Change Stream events, both workers (`:5082`, `:5083`) converged, `RoomRevocation === null`, and student rejoined Worker A. |
| **32** | Fail-closed existing sockets & recovery | **PASS (Tested Paths)** | `groupA.remediation.test.js` (`Case 32A–E`): Real unreachable-MongoDB outage worker (`:5084`) returned `503` on REST & `/native-stream`. Test-only `NODE_ENV=test` hooks (`simulate_mongo_down`, `simulate_mongo_reconnect`, `break_indexes`, `simulate_changestream_error`) verified `503` on new requests, `AUTH_VERIFICATION_UNAVAILABLE` disconnect on existing sockets, that MongoDB reconnect alone does not restore health, and that `recover_sync` stays `false` until both `ensureSecurityIndexes(true)` and `reconcileRoomRevocationsFromDb()` succeed. *(Limitation: live Atlas TCP drop mid-query was not tested.)* |

---

## 3. Complete Socket.IO Handler Inventory & Coverage (All 40 Registrations)

### Reconciled Exact Counts (`onlineClassApp/backend/server.js`)
- **Total Socket.IO `.on()` registrations:** **40** (`36` on `/`, `4` on `/voice`)
- **Namespace-scoped event names:** **39** (`35` unique names on `/` because `disconnect` is registered twice; `4` unique names on `/voice`)
- **Unique event-name strings across both namespaces:** **36** (`pcm_audio`, `audio_chunk`, and `disconnect` appear in both `/` and `/voice`)
- **Alias pairs sharing an implementation (on `/`):** **4 pairs** (`8` registrations → `4` shared functions):
  1. `request_join_class` & `request_join` → `handleIncomingJoinRequest`
  2. `cancel_join_request` & `cancel_request` → `handleCancelRequest`
  3. `whiteboard_draw` & `whiteboard_draw_line` → `handleLegacyLine`
  4. `whiteboard_clear` & `whiteboard_cleared` → `handleClearBoardEvent`
- **Lifecycle registrations (`disconnect`):** **3** (`2` on `/`, `1` on `/voice`)
- **Verification Distinction:** Registration inventory is complete (`40` registrations); runtime evidence exists for all identified handlers and shared implementations (`0` remaining `PARTIAL PASS` or `NOT TESTED` Socket.IO handlers); code inspection is not treated as equivalent to runtime success-path verification.

| Handler | NS | Protection Location & Order | Pre-Auth Side Effects | Runtime Evidence | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `join_class` | `/` | `DASHBOARD` block -> exact `streamSessionId` -> `isMongoConnected && isSecurityIndexesVerified() && revocationSyncHealthy` -> `!RoomRevocation` -> `verifyStudentOnlineAccess` -> `socket.join` / `getOrCreateLiveRoom` | **None** | `groupA.remediation.test.js` (`DASHBOARD` blocked, `SES-TEST-GROUPA-2` `FORBIDDEN_SESSION`, rejoin passed) | **PASS** |
| `student_login` | `/` | `role === 'student'` -> fail-closed gate -> exact `streamSessionId` -> `Session.exists` -> `!RoomRevocation` -> `verifyStudentOnlineAccess` -> `socket.join` | **None** | `groupA.remediation.test.js` (`B1`/`B14`: trainer rejected `FORBIDDEN_ROLE`; online student received `join_approved` via waiting room, other student did not) | **PASS** |
| `request_join`, `request_join_class` | `/` | `role === 'student'` -> fail-closed gate -> exact `streamSessionId` -> `Session.exists` -> `!RoomRevocation` -> `verifyStudentOnlineAccess` -> `getOrCreateLiveRoom` | **None** | `groupA.remediation.test.js` (`B1`/`B2`/`B13a`: JWT identity enforced, cross-session `FORBIDDEN_SESSION`, alias verified) | **PASS** |
| `cancel_join_request`, `cancel_request` | `/` | `socket.data.user` + exact `streamSessionId` -> `liveRooms[roomId]` (no creation) -> filter own `instituteId` | **None** | `groupA.remediation.test.js` (`B1`/`B13a`: clears own request, ignores forged ID, alias verified) | **PASS** |
| `trainer_respond_join`, `trainer_unmute_student`, `trainer_reply`, `switch_mode`, `end_class` | `/` | `verifySocketSensitiveOp(socket, rId, { requireTrainer: true })` **before** any room/DB mutation or broadcast | **None** | `groupA.remediation.test.js` (`B9`/`B13b`: strict owner allowed, student rejected `FORBIDDEN_ROLE` without broadcast) | **PASS** |
| `trainer_mute_student`, `trainer_remove_student`, `whiteboard_undo`, `whiteboard_grid` | `/` | `verifySocketSensitiveOp(socket, rId, { requireTrainer: true })` **before** any room/DB mutation or broadcast | **None** | `groupA.remediation.test.js` (`B5`/`B14`: student rejected `FORBIDDEN_ROLE`; strict owner `force_mute`, targeted disconnect + `RoomRevocation` persist, `whiteboard_history` pop, and `whiteboard_grid` verified) | **PASS** |
| `screen_frame`, `screen_share_state` | `/` | `verifySocketSensitiveOp(socket, rId, { requireTrainer: true })` **before** any room mutation or broadcast | **None** | `groupA.remediation.test.js` (`B10`: owner relayed with JWT `presenterId`, student rejected `FORBIDDEN_ROLE`) | **PASS** |
| `whiteboard_action`, `whiteboard_slide`, `whiteboard_draw`, `whiteboard_draw_line`, `whiteboard_clear`, `whiteboard_cleared` | `/` | `verifySocketSensitiveOp(..., { requireTrainer: true })` **before** `getOrCreateLiveRoom` / broadcast | **None** | `groupA.remediation.test.js` (`B5`/`B6`/`B8`/`B12`/`Case 32`: owner allowed, student/DASHBOARD rejected, fail-closed disconnect, aliases verified) | **PASS** |
| `ask_question`, `send_message`, `send_reaction`, `student_hand_raise` | `/` | Non-`DASHBOARD` + `verifySocketSensitiveOp` **before** room/message mutation or broadcast | **None** | `groupA.remediation.test.js` (`B1`/`B11`: JWT identity enforced, trainer `ask_question` rejected, private student Q&A & trainer broadcast verified) | **PASS** |
| `webrtc_signal` | `/` | Non-`DASHBOARD` + `verifySocketSensitiveOp` (`requireApprovedStudent`) **before** targeted peer relay | **None** | `groupA.remediation.test.js` (`B12`: JWT `fromId` enforced, forged `fromId` ignored) | **PASS** |
| `webrtc_ready` | `/` | Fail-closed gate -> `socket.roomId` & exact `streamSessionId` & non-`DASHBOARD` -> broadcast `user.instituteId` | **None** | `groupA.remediation.test.js` (`B12`: relayed with JWT `peerId`) | **PASS** |
| `video_frame` | `/` | Fail-closed gate -> non-`DASHBOARD` -> exact `streamSessionId` -> `liveRooms[rId]` approval/removal check **before** `getOrCreateLiveRoom` / broadcast | **None** | `groupA.remediation.test.js` (`B3`/`B7`/`B8`/`Case 8/18/31B`: approved & muted relayed, unapproved/removed/DASHBOARD blocked) | **PASS** |
| `media_state` | `/` | Fail-closed gate -> non-`DASHBOARD` -> exact `streamSessionId` -> `liveRooms[rId]` approval/removal check **before** `getOrCreateLiveRoom` / broadcast | **None** | `groupA.remediation.test.js` (`B8`/`B10`: unmuted relayed, muted forced `isMicOn: false`, DASHBOARD blocked) | **PASS** |
| `audio_chunk`, `pcm_audio` | `/` | Fail-closed gate -> non-`DASHBOARD` -> exact `streamSessionId` -> `liveRooms[rId]` approved/unmuted/not-removed check **before** broadcast | **None** | `groupA.remediation.test.js` (`B10` & mic-mute check: unmuted relayed, muted dropped) | **PASS** |
| `leave_class` | `/` | `socket.roomId` & exact `streamSessionId` + `socket.data.user` **before** updating `liveRooms[rId]` | **None** | `groupA.remediation.test.js` (`B13b`: `user_left` emitted for JWT `instituteId`) | **PASS** |
| `disconnect` (x2) | `/` | Lifecycle cleanup (`ActiveStreamConnection` release + participant list) | N/A | `groupA.remediation.test.js` (disconnect observed) | **PASS** |
| `join_voice`, `pcm_audio`, `audio_chunk`, `disconnect` | `/voice` | `voiceNs.use` (`socket_stream` + `ActiveStreamConnection`) + per-event fail-closed gate -> non-`DASHBOARD` -> exact `streamSessionId` -> `liveRooms[rId]` approved/unmuted/not-removed check **before** broadcast | **None** | `security.phase2.test.js` + `groupA.remediation.test.js` (`B4`: unauth rejected, unmuted relayed, muted dropped, disconnect released slot) | **PASS** |

---

## 4. Remaining Group A & Out-of-Scope Gaps
1. **Handler Coverage:** All `40` Socket.IO registrations now have direct runtime success and denial evidence (`0` `PARTIAL PASS`, `0` `NOT TESTED` handlers). Case `20` remains `PARTIAL PASS` because `notes_updated` and negative 3rd-peer `webrtc_signal` isolation were not runtime-tested.
2. **Real Live Atlas Outage:** `Case 32B`, `32D`, and `32E` used `NODE_ENV=test` hooks rather than dropping a live MongoDB Atlas TCP socket mid-query.
3. **Outside Group A:** Groups B, C (`versionCode 7` APK + client `/api/app/version` prompt), and D (Hostinger staging & 30–50 load) remain open; the system is **not** production-ready.
