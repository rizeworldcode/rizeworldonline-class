# Media Security Audit — RizeWorld Live Classrooms

## 1. Scope
Read-only security audit of `onlineClassApp/backend/server.js`, `onlineClassApp/backend/models/*`, `onlineClassApp/frontend/*`, `web/*`, and `onlineClassApp/android-app/*`.

---

## 2. Findings & Risk Matrix

| ID | Severity | Finding | Location | Remediation |
| :--- | :--- | :--- | :--- | :--- |
| **SEC-01** | **Critical** | Unauthenticated classroom-control & media REST APIs (`toggle-live`, `create`, `delete`, `mute-student`, `unmute-student`, `remove-student`, `respond-join`, `screen-frame`, `audio-chunk`, `notes/upload`) | `backend/server.js` L1612–2808 | Enforce `requireAuth` (JWT) on all routes and `requireRole('trainer')` on trainer-only mutations. |
| **SEC-02** | **Critical** | Unauthenticated Socket.IO (`/`, `/voice`) and `/native-stream` WS connections; `join_class` trusts client-supplied `role` & `instituteId` | `backend/server.js` L2847–3832 | Add `io.use` / `voiceNs.use` JWT handshake verification; derive `socket.user` from verified JWT, never client payload; validate short-lived WS token on `/native-stream`. |
| **SEC-03** | **Critical** | Hardcoded `JWT_SECRET` fallback, hardcoded `DEFAULT_ACCOUNTS` plaintext passwords, `plain_password` in `ExternalModels.js`, phone/ID fallback in external trainer login | `backend/server.js` L79–187, L1109–1188; `ExternalModels.js` L45, L95 | Fail fast in production if `JWT_SECRET` is unset; remove legacy plaintext/phone fallback logins after documented approval; migrate `plain_password` usage to bcrypt hashes. |
| **SEC-04** | **High** | Unauthenticated PII exposure on `GET /api/students`, `GET /api/trainers`, `GET /api/batches` | `backend/server.js` L1383–1484 | Require authenticated trainer/admin JWT and strip sensitive fields (`passwordHash`, `plain_password`, fee/address PII where unneeded). |
| **SEC-05** | **High** | Global Socket.IO broadcasts (`io.emit('join_approved'|'join_rejected'|'sessions_updated'|'notes_updated')`) leak cross-room events | `backend/server.js` L2306–2310 | Emit `join_approved`/`join_rejected` only to `${roomId}_peer_${studentId}` or target socket; scope session/note updates to authorized rooms. |
| **SEC-06** | **Medium** | Permissive CORS (`corsOptions` allows any origin; fallback `Access-Control-Allow-Origin: *`) | `backend/server.js` L22–74 | Restrict `ALLOWED_ORIGINS` strictly via env config (`https://rizeworldclasses.in`, `https://appassets.androidplatform.net`, dev origins only in `NODE_ENV=development`). |
| **SEC-07** | **Medium** | Missing rate limiting & unbounded in-memory `liveRooms` growth | `backend/server.js` L444, L1016 | Add `express-rate-limit` on `/api/auth/login` and upload routes; cap `whiteboardActions`/`messagesByStudent` and add idle room TTL cleanup. |
| **SEC-08** | **Medium** | Potential stored XSS via unvalidated MIME type on `GET /api/notes/:noteId/download` | `backend/server.js` L2809–2838 | Allowlist safe MIME types (`application/pdf`, `image/png`, `image/jpeg`, `text/plain`), force `Content-Disposition: attachment` + `X-Content-Type-Options: nosniff`. |
| **SEC-09** | **Medium** | Android `usesCleartextTraffic="true"` and `WebView.setWebContentsDebuggingEnabled(true)` enabled unconditionally | `AndroidManifest.xml` L34; `MainActivity.java` L97 | Disable `WebContentsDebuggingEnabled` in release builds (`!BuildConfig.DEBUG`) and restrict cleartext traffic to local/LAN dev via `network_security_config.xml`. |

---

## 3. TURN Credential Security Design
- **Never** embed static TURN usernames/passwords in frontend or Android builds.
- Backend exposes `GET /api/rtc/ice-servers` (JWT-protected):
  - Generates ephemeral credentials using coturn's `use-auth-secret` HMAC-SHA1 scheme:
    - `username = "${expiryUnixTimestamp}:${instituteId}"` (TTL: 3600s)
    - `credential = base64(hmac_sha1(TURN_SECRET, username))`
  - `TURN_SECRET` is stored solely in VPS `.env` and `turnserver.conf`.
