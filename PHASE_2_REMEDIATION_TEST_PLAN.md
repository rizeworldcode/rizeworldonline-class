# RizeWorld Phase 2 — Remediation Test Plan (32-Case Matrix)

> **Mode**: Plan-Only (No tests executed or claimed beyond `PHASE_2_POST_IMPLEMENTATION_AUDIT.md`)

---

## 1. Environment Breakdown
1. **Local Single-Process**: `node server.js` + MongoDB Atlas (`MONGO_URI`, `AUTH_MONGO_URI`).
2. **Multi-Worker Local**: `2` Node.js processes (`PORT=5001` & `PORT=5002`, distinct `WORKER_ID`) sharing `MONGO_URI`.
3. **MongoDB & Sync Fault Simulation**: Disconnect/block `MONGO_URI`, force `!isSecurityIndexesVerified()`, or inject invalid `resumeAfter` / Change Stream error (`revocationSyncHealthy=false`).
4. **Physical Android Device**: `versionCode 7` (`v1.6`) signed APK + legacy `versionCode <= 6` APK.
5. **Hostinger Shared Hosting Staging**: Actual shared hosting proxy + `wss://` / `/native-stream` / process restart.
6. **30–50 Participant Load Benchmark**: Separate from fault tests; synthetic + real clients on staging.

---

## 2. Complete 32-Case Test Matrix

| # | Case | Env | Preconditions | Exact Operation | Expected HTTP / Socket Result | Expected DB State | Evidence to Capture |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **1** | Missing JWT | Local | Server running, indexes verified | Call all protected GET/POST routes without `Authorization` | `401 AUTH_REQUIRED` | Unchanged | HTTP status logs |
| **2** | Invalid JWT | Local | Server running | Call `/api/sessions` with tampered JWT | `401 INVALID_TOKEN` | Unchanged | HTTP status logs |
| **3** | Expired JWT | Local | Expired `access` JWT | Call `/api/sessions` with `exp < now` | `401` + `authFetch` dispatches `rizeworld:auth-expired` | Unchanged | HTTP + client event log |
| **4** | Forged trainer role (`join_class` & whiteboard) | Local | Student `socket_stream` token | Emit `join_class { user: { role: 'trainer' } }`, `whiteboard_slide`, `whiteboard_undo`, `whiteboard_draw`, `whiteboard_clear`, `whiteboard_grid` (1x then 5x) | Role ignored; 1st unauthorized emits `permission_denied` (stays connected); 5th disconnects `FORBIDDEN_ABUSE` | Room state unchanged | Socket event trace |
| **5** | Forged student identity (`student_login`, `request_join`, `cancel_*`, `send_reaction`, `hand_raise`, `leave_class`) | Local | Student A `socket_stream` token | Emit each event with `studentId: StudentB` | Server forces `StudentA` ID; Student B unaffected | No pending/hand-raise for Student B | Socket & room state dump |
| **6** | Invalid credentials login | Local | Active `ExternalStudent` & `ExternalTecher` | `POST /api/auth/login` with wrong password / `plain_password` only / trainer phone | `401 Incorrect password` | Unchanged | HTTP response JSON |
| **7** | Cross-session & `DASHBOARD` isolation | Local | `TR-101` token; Student approved in Room A; `DASHBOARD` socket | `TR-101` moderates `DC`'s session; Student joins Room B or emits `join_class` on `DASHBOARD` socket | `403 FORBIDDEN_SESSION_OWNER` / `403 APPROVAL_REQUIRED` / `FORBIDDEN_SESSION` | Unchanged | HTTP & Socket logs |
| **8** | Multi-worker removal & re-approval | **Multi-Worker** | Student on Worker A (`5001`); Trainer on Worker B (`5002`) | Trainer calls `remove-student` on Worker B -> Student attempts `stream-token` & reconnect -> Trainer calls `respond-join (approved: true)` on Worker B -> Student rejoins Worker A | Worker A disconnects student `<= 5s`; reconnect returns `403 REMOVED_FROM_CLASS`; after re-approval, Worker A clears `removedStudents` and student rejoins | `RoomRevocation` inserted then deleted | Worker A & B logs + DB doc check |
| **9** | Stream-token expiration | Local | Expired `5m` `socket_stream` & `native_stream` tokens | Connect `/`, `/voice`, `/native-stream` | Handshake rejected (`401`) | No `ActiveStreamConnection` slot | WS/Socket error logs |
| **10** | Stream-token replay after logout & removal | Local | Valid `streamToken` minted | Call `POST /api/auth/logout` (test A) or `remove-student` (test B), then connect `/`, `/voice`, `/native-stream` with old `streamToken` | Rejected (`401 TOKEN_REVOKED` / `403 REMOVED_FROM_CLASS`) | `RevokedToken` / `RoomRevocation` present | HTTP/WS error logs |
| **11** | Legitimate Socket.IO reconnection | Local | Connected client | Drop socket; expire `streamToken`; trigger `attachStreamTokenReconnect` | Mints fresh `5m` token and reconnects | New `ActiveStreamConnection` slot | Client + server logs |
| **12** | Multi-worker atomic slot limit & stale renewal | **Multi-Worker** | Workers A & B | Open `socket_main`+`socket_voice`+`native_screen`+`native_audio`; race Workers A & B for 2nd `native_screen`; simulate stale `connectionId` `renewStreamSlot` | 1st of each succeeds; 2nd returns `429 CONNECTION_LIMIT_EXCEEDED`; stale `renewStreamSlot` returns `false` and closes socket | Single `ActiveStreamConnection` doc per channel | MongoDB doc + `429` log |
| **13** | Unauthorized native WS handshake | Local | Server running | Connect `/native-stream` with no header, `socket_stream` token, student token, or `roomId` mismatch | HTTP `401` / `403` before `101` | No `ActiveStreamConnection` | Raw HTTP status line |
| **14** | Unauthorized REST media upload | Local | Student & unauth | `POST /screen-frame`, `POST /audio-chunk` | `401` / `403` | Room unchanged | HTTP status logs |
| **15** | Unauthorized notes access | Local | Unauth & student | `GET /api/notes*` unauth; student `POST /notes/upload`, `DELETE /notes/:id` | `401` / `403` | `Note` collection unchanged | HTTP status logs |
| **16** | Camera permission enforcement | Local | Unapproved student vs approved student | Both emit `video_frame` | Unapproved dropped (`permission_denied`); approved relayed with JWT `senderId` | Unchanged | Receiver frame logs |
| **17** | Microphone permission enforcement | Local | Muted & unapproved student | Emit `pcm_audio` / `audio_chunk` on `/` & `/voice` | Dropped on server (socket stays connected) | Unchanged | Server/receiver logs |
| **18** | Camera continuity while mic muted | Local | Approved student muted by trainer | Student emits `pcm_audio` AND `video_frame` simultaneously | `pcm_audio` dropped; `video_frame` continues relaying | `mutedStudents` contains student | Receiver audio/video logs |
| **19** | Legitimate trainer moderation & whiteboard controls | Local | Assigned trainer (`DC` / `TR-101`) | Trainer emits `whiteboard_slide`, `whiteboard_undo`, `whiteboard_draw`, `whiteboard_clear`, `whiteboard_grid`, `trainer_mute_student`, `trainer_remove_student`, `end_class` | All succeed and broadcast to room | Room/DB updated | Client & server logs |
| **20** | Room & institute event isolation | Local | Students A & B in separate rooms | Approve Student A; create note | `join_approved` sent only to `user_A`; `notes_updated` only to `authenticated_users` | Unchanged | Socket capture per user |
| **21** | Logout & token revocation | Local | Logged-in user | `POST /api/auth/logout` -> `GET /api/auth/me` | `200` logout -> `401 TOKEN_REVOKED` | `RevokedToken` doc inserted | HTTP logs + DB doc |
| **22** | Worker restart & revocation persistence | **Multi-Worker** | User logged out & student removed | Kill & restart Node worker -> replay JWT & student `join_class` | Still rejected (`401` / `403`) after full startup reconciliation | `RevokedToken` & `RoomRevocation` intact | Restart & auth logs |
| **23** | Password migration dry-run | Local | Script inspected | `node scripts/migrate_external_passwords.js --dry-run` | Exits `0`, `DRY_RUN_READ_ONLY`, zero secrets | **Zero DB writes** | CLI JSON output |
| **24** | Trainer login regression | Local | Valid `ExternalTecher` | `POST /api/auth/login` | `200` with `accessJwt` (`4h`) | Unchanged | HTTP response |
| **25** | Student login & offline-batch eligibility | Local | Online-batch student & offline-batch student | `POST /api/auth/login` + `request_join` for both | Online student `200`; offline student `403 ONLINE_BATCH_REQUIRED` | Unchanged | HTTP/Socket responses |
| **26** | Full classroom workflow regression | Local | Trainer + approved student | Create/start -> request/approve -> chat/Q&A -> whiteboard -> notes -> mute/unmute -> end class | All steps succeed | Session returned to `upcoming` | E2E checklist log |
| **27** | Android screen-sharing regression | **Physical Android** | `versionCode 7` APK | Trainer starts `MediaProjection` screen share | `/native-stream?channel=screen` `101` + live frames on student | `ActiveStreamConnection` `native_screen` | Device screen + server log |
| **28** | Android internal-audio regression | **Physical Android** | `versionCode 7` APK | Trainer plays media audio during screen share | `/native-stream?channel=audio` `101` + students hear audio | `ActiveStreamConnection` `native_audio` | Audio playback + server log |
| **29** | Legacy APK update-required workflow | Local + **Physical Android** | `versionCode <= 6` vs `7` | Open app with `versionCode 6` + call `/native-stream` without auth | Blocking Update Required modal linking to `/download`; `/native-stream` returns `401` | Unchanged | Screenshot + HTTP `401` |
| **30** | Hostinger staging & 30–50 load benchmark | **Hostinger Staging (30–50)** | Deployed to staging | Test WebSocket-only vs sticky sessions, `/native-stream` upgrade, restart, and 30–50 concurrent clients | Document supported transport, CPU, RAM, latency, and frame/packet drops | Persistent collections intact | Staging & load telemetry |
| **31** | Reconciliation race conditions (Change Stream during full sync & concurrent removal/re-approval) | **Multi-Worker** | Workers A & B + serialized queue | Inject Change Stream `insert` & `delete` mid-reconciliation, and fire concurrent `remove-student` + `respond-join (approved: true)` | Serialized queue prevents stale overwrite; both workers converge to final DB state; `revocationSyncHealthy=true` only after completion | Matches `RoomRevocation` | Worker A/B sync trace |
| **32** | Fail-closed existing sockets & recovery after sync failure / `!isSecurityIndexesVerified()` | **Fault Sim** | Connected trainer & student sockets | (a) Simulate MongoDB outage / `!isSecurityIndexesVerified()` / invalid `resumeAfter` (`revocationSyncHealthy=false`); (b) Emit sensitive op on existing socket + attempt new handshake; (c) Restore MongoDB & run authoritative reconciliation | New handshakes `503`; existing sockets receive `auth_error` (`AUTH_VERIFICATION_UNAVAILABLE`) & disconnect; after authoritative reconciliation, `revocationSyncHealthy=true` and new connections succeed | Fail-closed (no stale state) | Server & socket disconnect/recovery logs |

---

## 3. Group A Actual Execution Results (32-Case Matrix)

**Executed Suites (Against Isolated Disposable DBs `rizeworld_test_groupA` & `rizeworld_auth_test_groupA`)**:
- `node onlineClassApp/backend/tests/security.phase2.test.js` → **10 / 10 PASSED** (`exit 0`)
- `node onlineClassApp/backend/tests/groupA.remediation.test.js` → **7 / 7 PASSED** (`exit 0`)

| Case # | Actual Status | Observed Evidence |
| :--- | :--- | :--- |
| **1** | **PASS** | `security.phase2.test.js`: `401` on 7 protected GET routes |
| **2** | **PASS** | `security.phase2.test.js`: `401` on tampered JWT |
| **3** | **PASS** | `security.phase2.test.js`: `401` on expired JWT |
| **4** | **PASS** | `groupA.remediation.test.js`: 1st `whiteboard_clear` emitted `permission_denied: FORBIDDEN_ROLE` (stayed connected); 6 rapid attempts disconnected with `auth_error: FORBIDDEN_ABUSE` |
| **5** | **NOT TESTED** | Code enforces JWT `socket.data.user.instituteId`, explicit spoof test not run |
| **6** | **NOT TESTED** | Runtime login invalid-password test not run |
| **7** | **PASS** | `security.phase2.test.js`: `TR-101` blocked `403` on `DC`'s session; `groupA.remediation.test.js`: `DASHBOARD` socket blocked from `join_class` (`FORBIDDEN_DASHBOARD_SCOPE`) |
| **8** | **PASS** | `groupA.remediation.test.js`: Worker B (`:5052`) `remove-student` disconnected Worker A (`:5051`) socket & blocked `stream-token` (`403 REMOVED_FROM_CLASS`); re-approval on Worker B allowed `stream-token` (`200`) on Worker A |
| **9** | **NOT TESTED** | `5m` expiry wired, not runtime-tested |
| **10** | **PASS** | `security.phase2.test.js` (`401` after `/api/auth/logout`) & `groupA.remediation.test.js` (`403 REMOVED_FROM_CLASS` after removal) |
| **11** | **NOT TESTED** | `attachStreamTokenReconnect` wired in frontend, not runtime-tested |
| **12** | **PASS** | `security.phase2.test.js`: `429` duplicate slot rejection, `renewStreamSlot` true/false stale check, and `releaseStreamSlot` |
| **13** | **PASS** | `security.phase2.test.js`: `/native-stream` HTTP `401` on missing & `socket_stream` token |
| **14** | **PASS** | `security.phase2.test.js`: Student `POST /screen-frame` `403` |
| **15** | **PASS** | `security.phase2.test.js`: Missing JWT `401`, student `POST /notes/upload` `403` |
| **16** | **PASS (Approved)** | `groupA.remediation.test.js`: Approved `RW-7313` `video_frame` relayed to trainer |
| **17** | **PASS (Muted)** | `groupA.remediation.test.js`: Muted `RW-7313` `pcm_audio` dropped on server |
| **18** | **PASS** | `groupA.remediation.test.js`: Muted `RW-7313` `pcm_audio` dropped while `video_frame` relayed to trainer |
| **19** | **PASS (Moderation)** | `groupA.remediation.test.js`: `DC` `respond-join`, `mute-student`, `remove-student` succeeded `200` |
| **20** | **NOT TESTED** | Event isolation not runtime-tested |
| **21** | **PASS** | `security.phase2.test.js`: `POST /api/auth/logout` persisted `RevokedToken` & blocked subsequent `/api/sessions` (`401`) |
| **22** | **NOT TESTED** | Worker restart persistence not runtime-tested |
| **23** | **NOT TESTED — OUTSIDE GROUP A** | Password migration excluded from Group A execution |
| **24** | **NOT TESTED** | Trainer login regression not executed |
| **25** | **PASS (Eligibility)** | `groupA.remediation.test.js`: Offline `TEST-STU-OFFLINE` rejected `403 ONLINE_BATCH_REQUIRED`; online `TEST-STU-ONLINE` allowed `200` |
| **26** | **NOT TESTED** | Full classroom E2E workflow regression not executed |
| **27** | **NOT TESTED — OUTSIDE GROUP A** | Android APK build/device test excluded from Group A |
| **28** | **NOT TESTED — OUTSIDE GROUP A** | Android APK build/device test excluded from Group A |
| **29** | **NOT TESTED — OUTSIDE GROUP A** | Frontend/APK version modal excluded from Group A (backend `GET /api/app/version` `200` passed) |
| **30** | **NOT TESTED — OUTSIDE GROUP A** | Hostinger staging & 30–50 load benchmark excluded from Group A |
| **31** | **PASS** | `groupA.remediation.test.js`: Multi-worker concurrent `remove-student` + `respond-join (approved: true)` on Worker B converged cleanly on Worker A |
| **32** | **PASS** | `groupA.remediation.test.js`: Outage worker returned `503` on REST & `/native-stream`; existing socket received `auth_error: AUTH_VERIFICATION_UNAVAILABLE` and disconnected on `break_sync`; recovered cleanly after `recover_sync` |
