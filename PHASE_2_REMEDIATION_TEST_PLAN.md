# RizeWorld Phase 2 — Remediation Test Plan & Group A Evidence Report

> **Status**: **Group A Implemented — Verification Partial (Strict Evidence Report)**  
> **Disposable Test Databases**: `MONGO_DB=rizeworld_test_groupA`, `AUTH_MONGO_DB=rizeworld_auth_test_groupA` (Production databases untouched)  
> **Actual Executed Commands**:
> - `node onlineClassApp/backend/tests/security.phase2.test.js` (`:5081`) → **10 / 10 test groups PASSED** (`exit 0`)
> - `node onlineClassApp/backend/tests/groupA.remediation.test.js` (`:5082`, `:5083`, `:5084`) → **7 / 7 test groups PASSED** (`exit 0`)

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
| **4** | Forged trainer role (`join_class` & whiteboard) | **PARTIAL PASS** | `groupA.remediation.test.js`: 1st `whiteboard_clear` emitted `permission_denied: FORBIDDEN_ROLE` (stayed connected); 6 rapid attempts disconnected with `auth_error: FORBIDDEN_ABUSE`. `join_class` role spoof & `whiteboard_slide`/`undo`/`draw`/`grid` not individually executed. |
| **5** | Forged student identity (`student_login`, `request_join`, `cancel_*`, `send_reaction`, `hand_raise`, `leave_class`) | **NOT TESTED** | Code enforces JWT `socket.data.user.instituteId`; explicit runtime spoof test not executed. |
| **6** | Invalid credentials login | **NOT TESTED** | Runtime `POST /api/auth/login` invalid-password test not executed. |
| **7** | Cross-session & `DASHBOARD` isolation | **PARTIAL PASS** | `security.phase2.test.js`: `TEST-TRN-1` blocked `403` on `SES-TEST-2`; `groupA.remediation.test.js`: `DASHBOARD` socket blocked from `join_class` (`FORBIDDEN_DASHBOARD_SCOPE`). Student Room A→Room B `/live-state` & `join_class` not executed. |
| **8** | Multi-worker removal & re-approval | **PASS** | `groupA.remediation.test.js`: Worker B (`:5083`) `remove-student` disconnected Worker A (`:5082`) socket & blocked `stream-token` (`403 REMOVED_FROM_CLASS`); re-approval on Worker B deleted `RoomRevocation` (`null`), synced `approvedStudentIds`, allowed `stream-token` (`200`), and student rejoined & published `video_frame` on Worker A. |
| **9** | Stream-token expiration | **NOT TESTED** | `5m` TTL wired in `phase2Auth.js`; expired stream token not runtime-tested. |
| **10** | Stream-token replay after logout & removal | **PASS** | `security.phase2.test.js` (`401` after `/api/auth/logout`) & `groupA.remediation.test.js` (`403 REMOVED_FROM_CLASS` after removal). |
| **11** | Legitimate Socket.IO reconnection | **NOT TESTED** | `attachStreamTokenReconnect` in client; outside Group A backend runtime. |
| **12** | Multi-worker atomic slot limit & stale renewal | **PASS** | `security.phase2.test.js`: `429` duplicate slot rejection, `renewStreamSlot` true/false stale check, and `releaseStreamSlot`. |
| **13** | Unauthorized native WS handshake | **PARTIAL PASS** | `security.phase2.test.js`: `/native-stream` HTTP `401` on missing & `socket_stream` token. Student-role `native_stream` token & `roomId` mismatch not executed. |
| **14** | Unauthorized REST media upload | **PARTIAL PASS** | `security.phase2.test.js`: Student `POST /screen-frame` `403`. `POST /audio-chunk` & unauthenticated `POST /screen-frame` not explicitly executed. |
| **15** | Unauthorized notes access | **PARTIAL PASS** | `security.phase2.test.js`: Missing JWT `401` on `/api/notes`, student `POST /notes/upload` `403`. `DELETE /api/notes/:id` & `/download` not executed. |
| **16** | Camera permission enforcement | **PARTIAL PASS** | `groupA.remediation.test.js`: Approved `TEST-STU-ONLINE` `video_frame` relayed. Unapproved student `video_frame` drop not executed. |
| **17** | Microphone permission enforcement | **PARTIAL PASS** | `groupA.remediation.test.js`: Muted `TEST-STU-ONLINE` `pcm_audio` dropped on `/`. Unapproved student & `/voice` namespace `pcm_audio`/`audio_chunk` not executed. |
| **18** | Camera continuity while mic muted | **PASS** | `groupA.remediation.test.js`: Muted `TEST-STU-ONLINE` `pcm_audio` dropped while `video_frame` relayed to trainer. |
| **19** | Legitimate trainer moderation & whiteboard controls | **PARTIAL PASS** | `groupA.remediation.test.js`: `TEST-TRN-1` `respond-join`, `mute-student`, `remove-student` REST `200`. Legitimate trainer Socket `whiteboard_*` & `end_class` not executed. |
| **20** | Room & institute event isolation | **NOT TESTED** | Targeted `io.to('user_...')` & `authenticated_users` in code; not runtime-tested. |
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
| **32** | Fail-closed existing sockets & recovery | **PASS (Tested Paths)** | `groupA.remediation.test.js` (`Case 32A–D`): Real unreachable-MongoDB outage worker (`:5084`) returned `503` on REST & `/native-stream`. Test-only `NODE_ENV=test` hooks (`simulate_mongo_down`, `break_indexes`, `simulate_changestream_error`) verified `503` on new requests, `AUTH_VERIFICATION_UNAVAILABLE` disconnect on existing sockets, and `200` recovery only after `ensureSecurityIndexes(true)` & `reconcileRoomRevocationsFromDb()`. *(Note: `simulate_mongo_down` and `simulate_changestream_error` are test-only hooks rather than a live Atlas TCP drop mid-query.)* |

---

## 3. Complete Socket.IO Handler Coverage Inventory (All 40 Handlers)

> **Distinction**: Code inspection confirms all 40 handlers in `onlineClassApp/backend/server.js` are wired with JWT identity, role/ownership, and fail-closed gates. Runtime test coverage is reported honestly below.

| Handler | NS | Protection Location & Order | Pre-Auth Side Effects | Runtime Evidence | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `join_class` | `/` | `DASHBOARD` block -> exact `streamSessionId` -> `isMongoConnected && isSecurityIndexesVerified() && revocationSyncHealthy` -> `!RoomRevocation` -> `verifyStudentOnlineAccess` -> `socket.join` / `getOrCreateLiveRoom` | **None** | `groupA.remediation.test.js` (`DASHBOARD` blocked, rejoin passed) | **PARTIAL PASS** |
| `student_login` | `/` | `role === 'student'` -> fail-closed gate -> `!RoomRevocation` -> `verifyStudentOnlineAccess` -> `socket.join` | **None** | Code inspection only | **NOT TESTED** |
| `request_join_class`, `request_join` | `/` | `role === 'student'` -> fail-closed gate -> `Session.exists` -> `!RoomRevocation` -> `verifyStudentOnlineAccess` -> `getOrCreateLiveRoom` | **None** | Code inspection only | **NOT TESTED** |
| `cancel_join_request`, `cancel_request` | `/` | `socket.data.user` JWT ID -> `liveRooms[roomId]` (no creation) -> filter own `instituteId` | **None** | Code inspection only | **NOT TESTED** |
| `trainer_respond_join`, `trainer_mute_student`, `trainer_unmute_student`, `trainer_remove_student`, `trainer_reply`, `switch_mode`, `screen_frame`, `screen_share_state`, `whiteboard_action`, `whiteboard_undo`, `whiteboard_draw`, `whiteboard_draw_line`, `whiteboard_cleared`, `whiteboard_grid`, `end_class` | `/` | `verifySocketSensitiveOp(socket, rId, { requireTrainer: true })` (checks fail-closed gate, `assertNotRevoked`, non-`DASHBOARD`, `assertStrictTrainerSessionOwner`) **before** any room/DB mutation or broadcast | **None** | Code inspection only (REST `respond-join`, `mute-student`, `remove-student` tested) | **NOT TESTED** |
| `whiteboard_slide` | `/` | `verifySocketSensitiveOp(..., { requireTrainer: true })` **before** `getOrCreateLiveRoom` / broadcast | **None** | `groupA.remediation.test.js` (`Case 32B/C` fail-closed disconnect) | **PARTIAL PASS** |
| `whiteboard_clear` | `/` | `verifySocketSensitiveOp(..., { requireTrainer: true })` **before** `getOrCreateLiveRoom` / broadcast | **None** | `groupA.remediation.test.js` (student `permission_denied` + `FORBIDDEN_ABUSE`) | **PARTIAL PASS** |
| `ask_question`, `send_message`, `webrtc_signal`, `send_reaction`, `student_hand_raise` | `/` | Non-`DASHBOARD` + `verifySocketSensitiveOp` (`requireTrainer` or `requireApprovedStudent`) **before** room/message mutation or broadcast | **None** | Code inspection only | **NOT TESTED** |
| `video_frame`, `media_state` | `/` | Fail-closed gate -> non-`DASHBOARD` -> `liveRooms[rId]` approval/removal check **before** `getOrCreateLiveRoom` / broadcast (camera permitted when mic-muted) | **None** | `groupA.remediation.test.js` (`Case 8/18/31B` approved & muted student `video_frame` passed) | **PARTIAL PASS** |
| `webrtc_ready` | `/` | `socket.roomId` joined & non-`DASHBOARD` -> broadcast `user.instituteId` | **None** | Code inspection only | **NOT TESTED** |
| `audio_chunk` | `/` | Fail-closed gate -> non-`DASHBOARD` -> `liveRooms[rId]` approved/unmuted/not-removed check **before** broadcast | **None** | Code inspection only | **NOT TESTED** |
| `pcm_audio` | `/` | Fail-closed gate -> non-`DASHBOARD` -> `liveRooms[rId]` approved/unmuted/not-removed check **before** broadcast | **None** | `groupA.remediation.test.js` (muted student `pcm_audio` dropped) | **PARTIAL PASS** |
| `leave_class` | `/` | `socket.roomId` + `socket.data.user` **before** updating `liveRooms[rId]` | **None** | Code inspection only | **NOT TESTED** |
| `disconnect` (x2) | `/` | Lifecycle cleanup (`ActiveStreamConnection` release + participant list) | N/A | `groupA.remediation.test.js` (disconnect observed) | **PARTIAL PASS** |
| `join_voice`, `pcm_audio`, `audio_chunk`, `disconnect` | `/voice` | `voiceNs.use` (`socket_stream` + `ActiveStreamConnection`) + per-event fail-closed gate -> non-`DASHBOARD` -> `liveRooms[rId]` approved/unmuted/not-removed check **before** broadcast | **None** | `security.phase2.test.js` (unauth `/voice` rejected; events not runtime-tested) | **PARTIAL PASS** |

---

## 4. Remaining Group A Gaps
1. **Runtime Handler Coverage**: 29 of 40 Socket.IO handlers have code-inspection verification only (`NOT TESTED` at runtime).
2. **Real Live Atlas Outage**: `Case 32B` and `Case 32D` used `NODE_ENV=test` hooks rather than dropping a live MongoDB Atlas TCP socket mid-query.
3. **Outside Group A**: Groups B, C (`versionCode 7` APK + client `/api/app/version` prompt), and D (Hostinger staging & 30–50 load) remain open; Group A remains **partially verified** (`GROUP A IMPLEMENTED — VERIFICATION PARTIAL`), and the system is **not** production-ready.
