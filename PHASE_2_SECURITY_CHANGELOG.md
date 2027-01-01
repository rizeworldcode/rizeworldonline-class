# Phase 2 — Security Changelog
## RizeWorld Live Classrooms

---

## Summary of Changes Implemented

### 1. Backend Security Core & Models (`onlineClassApp/backend/`)
- **[models/RevokedToken.js](file:///Users/vikasjangid/Downloads/rezworld/onlineClassApp/onlineClassApp/backend/models/RevokedToken.js)** *(new)*: MongoDB-persisted JWT revocation records (`jti`, `instituteId`, `reason`, TTL `expiresAt`).
- **[models/RoomRevocation.js](file:///Users/vikasjangid/Downloads/rezworld/onlineClassApp/onlineClassApp/backend/models/RoomRevocation.js)** *(new)*: MongoDB-persisted per-session participant removal (`{ sessionId, participantId }` unique index).
- **[models/ActiveStreamConnection.js](file:///Users/vikasjangid/Downloads/rezworld/onlineClassApp/onlineClassApp/backend/models/ActiveStreamConnection.js)** *(new)*: Atomic cross-worker connection slot reservation (`{ participantId, sessionId, channel, slot }` unique index + `expiresAt` TTL).
- **[security/phase2Auth.js](file:///Users/vikasjangid/Downloads/rezworld/onlineClassApp/onlineClassApp/backend/security/phase2Auth.js)** *(new)*: Strict JWT signing/verification (`iss`, `aud`, `jti`, `purpose`), fail-closed `assertNotRevoked` & `isParticipantRemovedPersistent` (no negative caching), explicit `createIndexes()` + `collection.indexes()` verification (no `syncIndexes()`), atomic `reserveStreamSlot`/`renewStreamSlot`/`releaseStreamSlot`, and sliding-window rate limiters.
- **[scripts/migrate_external_passwords.js](file:///Users/vikasjangid/Downloads/rezworld/onlineClassApp/onlineClassApp/backend/scripts/migrate_external_passwords.js)** *(new)*: Read-only-by-default (`--dry-run`) password audit/migration CLI.
- **[server.js](file:///Users/vikasjangid/Downloads/rezworld/onlineClassApp/onlineClassApp/backend/server.js)**:
  - Removed hardcoded `JWT_SECRET` fallback, `DEFAULT_ACCOUNTS` login bypass, `plain_password` comparison, and trainer phone/ID passwordless fallback.
  - Enforced strict production CORS allowlist, login/stream-token/upload rate limiters, and MIME allowlist + `X-Content-Type-Options: nosniff` on `/api/notes/:noteId/download`.
  - Added `POST /api/auth/logout`, `POST /api/auth/stream-token`, and `GET /api/app/version`.
  - Protected all roster, session, room-control, HTTP media fallback, and notes REST routes with `requireAuth`, `requireRole`, `assertStrictTrainerSessionOwner`, and `assertSessionReadAccess`.
  - Forced `session.trainerId = normId(req.user.instituteId)` on `POST /api/sessions/create`.
  - Added `io.use` and `voiceNs.use` `socket_stream` authentication, `ActiveStreamConnection` slot reservation + `15s` conditional heartbeat, `activeNativeStreams` registry (`userId` + `participantId`) on `/native-stream`, `RoomRevocation` Change Stream + `<= 5s` reconciliation, separate cam/mic/screen enforcement, and targeted `io.to` emissions.

### 2. Frontend & Web (`onlineClassApp/frontend/` & `web/`)
- **[frontend/src/utils/authFetch.js](file:///Users/vikasjangid/Downloads/rezworld/onlineClassApp/onlineClassApp/frontend/src/utils/authFetch.js)** & **[web/src/utils/authFetch.js](file:///Users/vikasjangid/Downloads/rezworld/onlineClassApp/web/src/utils/authFetch.js)** *(new)*: Bearer JWT `fetch` wrapper, `401` expiry event dispatch, `fetchStreamToken`, and `attachStreamTokenReconnect`.
- **[frontend/src/App.jsx](file:///Users/vikasjangid/Downloads/rezworld/onlineClassApp/onlineClassApp/frontend/src/App.jsx)** & **[web/src/App.jsx](file:///Users/vikasjangid/Downloads/rezworld/onlineClassApp/web/src/App.jsx)**: Added `/api/auth/logout` revocation call and `rizeworld:auth-expired` listener; removed `handleSwitchRole` (`demo-token-*`) from `web/src/App.jsx`.
- **Dashboards & LiveClassRoom** (`TrainerDashboard.jsx`, `StudentDashboard.jsx`, `LiveClassRoom.jsx` in both `frontend/` and `web/`): Updated all API calls to `authFetch`, authenticated Socket.IO `/` & `/voice` with `5m` `socket_stream` tokens, and passed `accessToken` + `native_stream` token to `AndroidNative.startSystemScreenShareWithUser`.

### 3. Android (`onlineClassApp/android-app/`)
- **[MainActivity.java](file:///Users/vikasjangid/Downloads/rezworld/onlineClassApp/onlineClassApp/android-app/app/src/main/java/com/rizeworld/liveclass/MainActivity.java)**: Added `accessToken` and `streamToken` overload on `AndroidNativeBridge.startSystemScreenShareWithUser` and forwarded extras to `ScreenCaptureService`.
- **[ScreenCaptureService.java](file:///Users/vikasjangid/Downloads/rezworld/onlineClassApp/onlineClassApp/android-app/app/src/main/java/com/rizeworld/liveclass/ScreenCaptureService.java)**: Sent `Authorization: Bearer <streamToken>` on `/native-stream` upgrade and `Authorization: Bearer <accessToken>` on HTTP fallback POSTs (`/screen-frame`, `/audio-chunk`).
- **[AndroidManifest.xml](file:///Users/vikasjangid/Downloads/rezworld/onlineClassApp/onlineClassApp/android-app/app/src/main/AndroidManifest.xml)**: Bumped `versionCode="7"`, `versionName="1.6"`.
