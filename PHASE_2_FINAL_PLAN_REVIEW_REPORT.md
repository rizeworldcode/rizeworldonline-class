# Phase 2 — Final Security Plan Review Report
## RizeWorld Live Classrooms

> **Mode**: Strict Read-Only Repository Verification & Planning  
> **Scope**: Verification of `PHASE_2_SECURITY_IMPLEMENTATION_PLAN.md` against actual codebase, schemas, and Hostinger Shared Hosting constraints.

---

## 1. Executive Summary
A full read-only verification of the backend, frontend/web, and Android native codebases uncovered critical discrepancies in the earlier draft plan — most notably that `instituteTag` **does not exist** in any database schema (`instituteId` is the participant's RizeWorld ID), Hostinger Shared Hosting WebSocket/process behavior is **unverified**, and external/legacy password records require a non-destructive dry-run audit before any enforcement cutover. All seven mandatory corrections (`M1`–`M7`) have been incorporated into [PHASE_2_FINAL_SECURITY_IMPLEMENTATION_PLAN.md](file:///Users/vikasjangid/Downloads/rezworld/onlineClassApp/PHASE_2_FINAL_SECURITY_IMPLEMENTATION_PLAN.md).

---

## 2. Repository Inspection Scope & Files Inspected
- **Backend**: [server.js](file:///Users/vikasjangid/Downloads/rezworld/onlineClassApp/onlineClassApp/backend/server.js) (`L22–65`, `L80–187`, `L195–420`, `L835–920`, `L1038–1275`, `L1457–2838`, `L2878–3579`, `L3668–3839`), [User.js](file:///Users/vikasjangid/Downloads/rezworld/onlineClassApp/onlineClassApp/backend/models/User.js), [Session.js](file:///Users/vikasjangid/Downloads/rezworld/onlineClassApp/onlineClassApp/backend/models/Session.js), [Note.js](file:///Users/vikasjangid/Downloads/rezworld/onlineClassApp/onlineClassApp/backend/models/Note.js), [ExternalModels.js](file:///Users/vikasjangid/Downloads/rezworld/onlineClassApp/onlineClassApp/backend/models/ExternalModels.js), [package.json](file:///Users/vikasjangid/Downloads/rezworld/onlineClassApp/onlineClassApp/backend/package.json).
- **Frontend & Web**: `onlineClassApp/frontend/src/` & `web/src/` (`App.jsx`, `LoginScreen.jsx`, `TrainerDashboard.jsx`, `StudentDashboard.jsx`, `LiveClassRoom.jsx`, `apiConfig.js`).
- **Android**: [MainActivity.java](file:///Users/vikasjangid/Downloads/rezworld/onlineClassApp/onlineClassApp/android-app/app/src/main/java/com/rizeworld/liveclass/MainActivity.java), [ScreenCaptureService.java](file:///Users/vikasjangid/Downloads/rezworld/onlineClassApp/onlineClassApp/android-app/app/src/main/java/com/rizeworld/liveclass/ScreenCaptureService.java), [AndroidManifest.xml](file:///Users/vikasjangid/Downloads/rezworld/onlineClassApp/onlineClassApp/android-app/app/src/main/AndroidManifest.xml).

---

## 3. Seven Mandatory Correction Verification Results

> **Status Distinction**: All items below reflect **repository/database inspection findings and corrected design specifications**. **Zero** Phase 2 controls have been implemented or runtime-tested yet.

| # | Correction Area | Audit & Design Status | Key Repository Evidence & Proposed Control |
| :--- | :--- | :--- | :--- |
| **M1** | **Trainer & Institute Identity Relationships** | **INSPECTED IN REPO/DB — DESIGN CORRECTED (NOT RUNTIME-TESTED)** | Read-only DB reconciliation across `sessions` (4), `users` (3 trainers), and `techer ` (2 trainers) confirmed `DC` and `TR-101` map to `ExternalTecher.techer_ID` and `RW-TRN-104` maps to `User.instituteId` (0 unmapped). Proposed: **strict trainer ownership only** (`normId(session.trainerId) === normId(req.user.instituteId)`, deny by default; `coTeachingAllowed` removed) and flagged `'TR-101'`/`'RW-TRN-104'` default-ID ambiguity for manual review. |
| **M2** | **Individual Participant Revocation & Exact Session Matching** | **INSPECTED IN REPO — DESIGN CORRECTED (NOT RUNTIME-TESTED)** | Proposed: scoped revocation by `{ sessionId, participantId, role }` in `RoomRevocation` + `room.removedStudents` with **exact canonical `sessionId`** (removed `SES-LIVE-101` fallback); `activeNativeStreams` stores `userId` (`jwt.id`) and `participantId` (`normId(jwt.instituteId)`), with MongoDB Change Stream/heartbeat cross-worker disconnect for `/` , `/voice`, and `/native-stream`. |
| **M3** | **Persistent Token Revocation & Fail-Closed Auth** | **INSPECTED IN REPO — DESIGN CORRECTED (NOT RUNTIME-TESTED)** | Proposed: MongoDB (`MONGO_URI`) `RevokedToken` (TTL) + `RoomRevocation` with startup full reconciliation, Change Stream `resumeAfter` recovery (full reconciliation if token invalid/missing; remain fail-closed on error), `<= 5s` heartbeat fallback, **no negative caching**, and **fail-closed** (`503` / reject / disconnect already-connected sockets) whenever MongoDB verification is unavailable. |
| **M4** | **Stream Token, Scope & Atomic Concurrency** | **INSPECTED IN REPO — DESIGN CORRECTED (NOT RUNTIME-TESTED)** | Proposed: `4h` Access JWT (HTTP) separated from `5m` `socket_stream` (`/` & `/voice` only) and `native_stream` (`/native-stream` `screen`\|`audio` only), enforced across workers via `onlineClassApp/backend/models/ActiveStreamConnection.js` (`MONGO_URI`, controlled index creation + `collection.indexes()` verification — no `syncIndexes()` — fail closed until verified) with atomic `findOneAndUpdate` (`expiresAt <= now` takeover, `E11000` rejects live-slot races), conditional `(connectionId, workerId)` heartbeat/cleanup, and TTL crash recovery; `parentAccessJti` aids cascading revocation only. |
| **M5** | **Separate Camera & Mic Permissions** | **INSPECTED IN REPO — DESIGN CORRECTED (NOT RUNTIME-TESTED)** | Separated **Publish/Ingest** vs **Receive/Subscribe** vs **Control/Moderation** directions across camera, mic, and screen share (`server.js:3252, 3314, 3324`), ensuring mic mute drops audio without blocking approved student camera video. |
| **M6** | **Legacy Android APK Upgrade Workflow** | **INSPECTED IN REPO — DESIGN CORRECTED (NOT RUNTIME-TESTED)** | Verified `serveApkFile` (`/RizeWorldLiveClass.apk`, `no-store`) and `versionCode="6"` in `AndroidManifest.xml`; proposed client-first `versionCode="7"` rollout + `/api/app/version` update prompt with zero unauthenticated bypasses. |
| **M7** | **Safe Password Migration Verification** | **INSPECTED IN REPO — DESIGN CORRECTED (NOT RUNTIME-TESTED)** | Verified `plain_password` in `ExternalModels.js` (`L45, L95`), `verifyPasswordFlexible` (`server.js:199`), phone/ID fallback (`L1109–1114`), and `DEFAULT_ACCOUNTS` bypass (`L1194`); proposed dry-run → backup → approved hash/reset → hard removal. |

---

## 4. Hostinger Shared Hosting Compatibility Findings
- **Confirmed**: Express REST APIs, MongoDB Atlas (`MONGO_URI`, `AUTH_MONGO_URI`), and HTTPS HTTP-fallback endpoints work.
- **Confirmed Limitations**: Shared hosting recycles idle/over-limit Node processes; in-memory `liveRooms` and in-memory token revocation maps do **not** survive restarts.
- **UNVERIFIED (Staging Test Required)**: Persistent Socket.IO `wss://` stability, raw `/native-stream` HTTP `Upgrade` passthrough, multi-worker behavior, and 30–50 concurrent participant load capacity (due to lack of Hostinger proxy/Passenger config in the repository).

---

## 5. Unverified Assumptions, Script Check & Remaining Blockers
1. **`onlineClassApp/backend/scripts/migrate_external_passwords.js` Missing (Blocker)**: Repository check confirmed `onlineClassApp/backend/scripts/migrate_external_passwords.js` (the exact backend script path matching `onlineClassApp/backend/`) **does not exist**. Read-only `--dry-run` execution is approved, but creating the script is a Phase 2A implementation action requiring separate Phase 2A approval, and it must be inspected and proven read-only before `--dry-run` execution. External account plaintext/empty-password counts remain unknown.
2. **Trainer Identity Reconciliation (Read-Only DB Evidence)**:
   - `sessions` collection (`4` total): `SES-SCH-1796807453406` (`trainerId: "DC"` → `ExternalTecher.techer_ID: "DC"`), `SES-SCH-1797573557421` (`trainerId: "TR-101"` → `ExternalTecher.techer_ID: "TR-101"`), and `SES-SCH-1796447661849` / `SES-SCH-1796447955937` (`completed`, `trainerId: "RW-TRN-104"` → `User.instituteId: "RW-TRN-104"`). **0 unmapped sessions**.
   - **Ambiguity / Manual Review Risk**: `server.js:1933` defaults `POST /api/sessions/create` to `trainerId || 'TR-101'` and `Session.js:22` defaults to `'RW-TRN-104'`. Manual confirmation is required for `SES-SCH-1797573557421` (`TR-101`) to ensure it was genuinely assigned to `TR-101` (Vikas Jangid) and not defaulted, and to confirm whether completed `RW-TRN-104` sessions may remain read-only/archived once `DEFAULT_ACCOUNTS` is removed. Once `POST /api/sessions/create` forces `req.user.instituteId`, strict ownership can be enforced for `ExternalTecher` trainers (`DC`, `TR-101`) without locking out legitimate assigned trainers.
3. **Hostinger Shared Hosting Multi-Worker & WebSocket Transport Requirement**: Hostinger Shared Hosting sticky-session support, WebSocket-only (`wss://`) stability, single-worker pinning, `/native-stream` raw WS upgrade, and 30–50 participant load remain **UNVERIFIED**. Production Socket.IO requires **either verified sticky sessions or WebSocket-only transport** (neither is assumed supported on Hostinger), and cross-worker removal relies on `MONGO_URI` Change Streams / `<= 5s` heartbeat fallback rather than synchronous local-memory disconnect. All must be verified on Hostinger staging before production cutover.
4. **Confirmed Decisions Applied (No Longer Blockers)**:
   - Strict trainer ownership only (`coTeachingAllowed` removed).
   - Read-only password dry-run approved (pending script creation & safety verification).
   - `web/src/App.jsx` `handleSwitchRole` (`demo-token-*`) removal approved for Subphase 2C implementation.
   - **Phase 2A is NOT approved yet** — awaiting user review of the corrected plan and report.

---

## 6. Final Readiness Decision

**`CONDITIONALLY READY — BLOCKERS MUST BE RESOLVED`**

- **Rationale**: All 7 security design corrections and confirmed decisions (strict trainer ownership, demo-token removal in 2C, read-only dry-run approval) are finalized in `PHASE_2_FINAL_SECURITY_IMPLEMENTATION_PLAN.md`, **but** Phase 2A is not yet approved and implementation/cutover requires creating/verifying `onlineClassApp/backend/scripts/migrate_external_passwords.js` (`--dry-run`) under Phase 2A approval, reconciling legacy `TR-101`/`RW-TRN-104` session `trainerId` mappings, and staging-verifying Hostinger Shared Hosting WebSocket/raw-upgrade behavior.
