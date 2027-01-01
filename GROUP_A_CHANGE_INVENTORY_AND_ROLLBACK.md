# Group A — Source-Code Change Inventory, DB Isolation & Rollback Plan

> **Updated With Final Pre-Implementation Safety Corrections**  
> **Baseline Commit**: `7eb94975a15a7580d3b8d6d1cc451a08b201fa54`

---

## 1. Final Exact Modified-File List & Explicit Exclusions

### Modified Files (Group A Scope Only)
1. `onlineClassApp/backend/server.js`
   - Serialized `RoomRevocation` reconciliation (`enqueueRevocationSync`, `authoritativeRevocations`, `delete`/re-approval sync, Change Stream error/invalid-token recovery, `getOrCreateLiveRoom` revocation init).
   - Fail-closed `isMongoConnected && isSecurityIndexesVerified() && revocationSyncHealthy` across REST, Socket.IO handshakes, `/native-stream`, `/api/auth/stream-token`, and existing-socket `verifySocketSensitiveOp`.
   - Complete 40-handler Socket.IO `/` & `/voice` authorization, `DASHBOARD` restrictions, JWT-forced identity, and `recordSocketPermissionDenial` (`permission_denied` vs `FORBIDDEN_ABUSE` disconnect).
   - `PORT_OVERRIDE` fallback (`Number(process.env.PORT_OVERRIDE || process.env.PORT || 5001)`) for isolated localhost multi-worker tests without altering `.env`; HTTPS remains enabled by default (`DISABLE_HTTPS !== 'true'`).
2. `onlineClassApp/backend/tests/security.phase2.test.js` (isolated disposable test DBs)
3. `onlineClassApp/backend/tests/groupA.remediation.test.js` (isolated disposable test DBs, multi-worker, Cases 31 & 32)
4. `PHASE_2_REMEDIATION_TEST_PLAN.md` (32-case actual execution results)

### Explicitly Unchanged / Excluded
- **`onlineClassApp/backend/security/phase2Auth.js`**: **Confirmed UNCHANGED** — no helper modifications required; Group A uses its existing exported `isSecurityIndexesVerified()`, `assertNotRevoked()`, `isParticipantRemovedPersistent()`, `reserveStreamSlot()`, `renewStreamSlot()`, and `releaseStreamSlot()`.
- All Android files (`onlineClassApp/android-app/*`), Frontend/Web files (`onlineClassApp/frontend/*`, `web/*`), `.env`, `.env.local`, and `scripts/migrate_external_passwords.js`.
- All production MongoDB databases and historical `Session` / `ExternalStudent` / `ExternalTecher` records.

---

## 2. Database Isolation Confirmation
- Group A automated tests (`security.phase2.test.js`, `groupA.remediation.test.js`) must execute against **dedicated disposable test databases** for both `MONGO_URI` and `AUTH_MONGO_URI` (e.g., isolated test DB names `rizeworld_test_groupA` / `rizeworld_test_auth_groupA`), **never** against production `MONGO_URI` / `AUTH_MONGO_URI` or historical `Session` / user records.
- Tests use **test-only** users (`TEST-TRN-1`, `TEST-STU-ONLINE`, `TEST-STU-OFFLINE`), **test-only** sessions (`SES-TEST-*`), and **test-only** `RevokedToken` / `RoomRevocation` / `ActiveStreamConnection` records.
- Cleanup in `finally {}` deletes only test-owned records (`deleteMany({ sessionId: /^SES-TEST-/ })`, `deleteMany({ instituteId: /^TEST-/ })`, or `dropDatabase()` on the disposable test DB).

---

## 3. Baseline & Safe Rollback Procedure (Preserving Unrelated Changes)
1. **Capture Baseline**:
   - Baseline commit: `7eb94975a15a7580d3b8d6d1cc451a08b201fa54`
   - `git status --short` recorded (notes pre-existing Phase 2 working-tree modifications in `android-app/`, `frontend/`, `web/`, `backend/models/`, `backend/security/`).
   - Capture initial diff (`git diff > .backup_pre_groupA.patch`) and copy unmodified pre-Group-A `server.js` to a backup path before editing.
2. **Rollback**:
   - **Never** run `git checkout --` across dirty files that contain unrelated pre-existing changes.
   - Commit Group A changes as a **dedicated Group A commit** and roll back cleanly via targeted `git revert <groupA-commit-sha>` (or restore only the backed-up `server.js` from the pre-Group-A snapshot).

---

## 4. Startup (`PORT` & `HTTPS`) Inspection & Preservation
- `server.js:4455–4456`: `PORT` defaults to `5001`, `HTTPS_PORT` defaults to `5443`.
- `server.js:4814`: `if (process.env.DISABLE_HTTPS !== 'true' && fs.existsSync(certKeyPath) && fs.existsSync(certCrtPath))` keeps HTTPS **enabled by default** in production/normal runs.
- `DISABLE_HTTPS=true` and `PORT_OVERRIDE` are restricted strictly to isolated localhost multi-worker test spawns.

---

## 5. Group A Implementation & Testing Sequence
1. **Verify Baseline & Backups** (`git rev-parse HEAD`, `git status --short`, pre-Group-A file backup).
2. **Verify Group A `server.js` Implementation** (Socket.IO 40-handler auth, `DASHBOARD` isolation, `RoomRevocation` serialized sync, fail-closed `isMongoConnected && isSecurityIndexesVerified() && revocationSyncHealthy` gates).
3. **Execute Isolated Group A Test Suites** (against disposable test `MONGO_URI` & `AUTH_MONGO_URI`, including **Case 31** reconciliation race tests and **Case 32** MongoDB outage / `revocationSyncHealthy=false` / `!isSecurityIndexesVerified()` existing-socket fail-closed & recovery tests).
4. **Update `PHASE_2_REMEDIATION_TEST_PLAN.md`**: Mark Android, APK, Hostinger, and unrelated migration cases as `NOT TESTED — OUTSIDE GROUP A`, and report only actual observed evidence.
