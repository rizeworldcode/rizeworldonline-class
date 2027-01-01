# Phase 2 — Security Plan Review Report
## RizeWorld Live Classrooms

> **Type**: Planning-Only Review Report (No source code, `.env`, DB, or deployed services modified)

---

## 1. Original Issues & Corrections Made

| # | Original Plan Issue | Correction Made in `PHASE_2_SECURITY_IMPLEMENTATION_PLAN.md` |
| :--- | :--- | :--- |
| **1** | Allowed indefinite fallback to `plain_password` comparison with only a deprecation warning. | Replaced with a **4-step safe migration** (`migrate_external_passwords.js --dry-run` → MongoDB backup → approved bcrypt hash migration / forced reset → verification → **hard removal** of `plain_password`, `DEFAULT_ACCOUNTS`, and phone/ID fallbacks). |
| **2** | Did not define explicit institute-level and session-level authorization across every sensitive route and event. | Added **Section 2 (M4)** with an explicit role + institute (`instituteTag`) + session (`approvedStudents` / `removedStudents` / `trainerId`) authorization matrix for all routes and events. |
| **3** | Proposed sending long-lived access JWT directly on Socket.IO and `/native-stream` without separating stream tokens. | Separated into **3 distinct mechanisms (M3)**: 4h Access JWT in `Authorization` header for HTTP; 5m `socket_stream` token in `socket.handshake.auth.token` for Browser Socket.IO; 5m `native_stream` token with `jti` replay protection in `Authorization` upgrade header for `/native-stream`. |
| **4** | Lacked token expiry, logout, revocation, removal disconnect, and reconnect lifecycle rules. | Added **M1 & M3** lifecycle: `POST /api/auth/logout`, `revokedJtis`, immediate socket disconnect + `streamToken` revocation on `removeStudentFromRoom`, and fresh `streamToken` minting on reconnect. |
| **5** | Mentioned Android APK dependency briefly without a coordinated rollout plan. | Added **Section 3**: client-first rollout (Frontend + Web + Android APK built and distributed → staging → DB backup/migration → backend enforcement cutover, with zero unauthenticated bypasses). |
| **6** | Security test list lacked cross-institute, cross-room, student cam/mic, removed reconnect, stream-token replay, and password-migration cases. | Expanded **Section 5** to 18 explicit automated & E2E test cases covering every required scenario. |
| **7** | CORS origins were listed without documenting verification against Android WebView and `apiConfig.js`. | Verified `server.js` (L22–30) and `MainActivity.java` (`loadDataWithBaseURL("https://appassets.androidplatform.net/", ...)` at L187) in **Section 1.3 & M5**; restricted prod CORS strictly and allowed originless native Android HTTP clients. |
| **8** | Route/event summary omitted several sensitive routes (`reschedule`, `hand-raise`, `join-status`, `request-status`, `whiteboard`, `notes/download`) and Socket.IO events (`student_login`, `cancel_join_request`, `send_message`, `send_reaction`, `whiteboard_*`, `leave_class`). | Audited `server.js` line-by-line and added the **complete verified inventory** in **Section 1.1–1.2** and **M4**. |
| **9** | Missing staging, backup, and production cutover requirements. | Added **Section 3 & Section 6** (staging verification, `mongodump` backup before migration, cutover order, and rollback procedures). |
| **10** | Missing file-by-file dependency order and per-subphase acceptance criteria. | Added **Section 4** mapping exact file order and measurable acceptance criteria for Subphases `2A` → `2E`. |

---

## 2. Exact Affected Files (Planned for Step C)
- **Backend**: `onlineClassApp/backend/server.js`, `onlineClassApp/backend/models/ExternalModels.js`, new `onlineClassApp/backend/scripts/migrate_external_passwords.js`, new `onlineClassApp/backend/tests/security.phase2.test.js`.
- **Frontend & Web**: `onlineClassApp/frontend/src/utils/authFetch.js` (new), `web/src/utils/authFetch.js` (new), plus `App.jsx`, `LoginScreen.jsx`, `TrainerDashboard.jsx`, `StudentDashboard.jsx`, `LiveClassRoom.jsx` in both `onlineClassApp/frontend/src/` and `web/src/`.
- **Android**: `onlineClassApp/android-app/app/src/main/java/com/rizeworld/liveclass/MainActivity.java`, `ScreenCaptureService.java`, `AndroidManifest.xml`, `build_release_apk.sh`, `build_release_apk.ps1`.
- **Reports (Step C)**: `PHASE_2_SECURITY_CHANGELOG.md`, `PHASE_2_SECURITY_TEST_REPORT.md`, `PHASE_2_SECURITY_FINAL_REPORT.md`.

---

## 3. Remaining Risks
1. **External MongoDB Accounts**: Accounts in `AUTH_MONGO_URI` with empty `password` and empty `plain_password` (currently relying on phone/ID fallback) will be unable to log in once fallbacks are removed until reset/migrated.
2. **Legacy APK Cutover**: Any user running an older APK without `streamToken` support will receive `401` on `/native-stream` and HTTP media fallbacks after backend enforcement cutover and must update their APK.
3. **Shared Hosting Memory**: `revokedJtis` and `usedStreamJtis` in-memory TTL maps reset on Node process restart on Hostinger Shared Hosting (acceptable for 5-minute `streamToken`s; for 4h access JWTs, a DB-backed `tokenVersion` on `User` or `revokedTokens` collection is recommended if restarts are frequent).

---

## 4. Tests Required
All 18 test cases defined in `PHASE_2_SECURITY_IMPLEMENTATION_PLAN.md` Section 5 (covering auth failures, cross-institute/cross-room isolation, student cam/mic & trainer-only controls, removed-student reconnect, stream-token replay/expiry, `/native-stream` WS handshake, password migration, and full legitimate trainer/student workflows).

---

## 5. Approval Blockers
Before starting **Subphase 2A** implementation, please confirm:
1. **Approval of the revised** [PHASE_2_SECURITY_IMPLEMENTATION_PLAN.md](file:///Users/vikasjangid/Downloads/rezworld/onlineClassApp/PHASE_2_SECURITY_IMPLEMENTATION_PLAN.md).
2. **External DB Password Migration Authorization**: Confirm whether we should run `migrate_external_passwords.js --dry-run` (read-only) first to identify affected external accounts, and whether you authorize taking a backup and migrating `plain_password` → `bcrypt` later.
3. **Demo Role Switcher (`web/src/App.jsx` `handleSwitchRole`)**: Confirm removal/gating behind dev-only real login since fake `'demo-token-*'` strings will no longer be accepted.
