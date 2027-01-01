# Media Rollback Plan

## 1. Non-Negotiable Safety Rule
The existing legacy media pipeline (`RTCPeerConnection` audio star + Socket.IO `/voice` PCM + Canvas JPEG `video_frame` / `screen_frame` + `/native-stream` WS) **must remain intact** behind feature flags until SFU + TURN + Native Android WebRTC pass all verification gates.

---

## 2. Instant Feature-Flag Rollback (Zero Code Redeploy)

### Level 1: Per-Session Rollback
- Set `useSfu: false` on a specific session via admin/config flag or API.
- Affected room immediately falls back to `legacy` signaling and media paths on reconnect.

### Level 2: Global Environment Rollback
1. On the backend `.env` (Hostinger VPS / existing host), set:
   ```env
   MEDIA_ENGINE_MODE=legacy
   ```
2. Restart the Node.js process (`pm2 restart rizeworld-backend` or `systemctl restart rizeworld-backend`).
3. New and reconnecting clients receive `mediaEngineMode: 'legacy'` in `join_class` / `/api/sessions/:sessionId/live-state` and immediately use the existing Socket.IO + WebRTC-star + `/native-stream` pipeline.

**Expected Recovery Time**: `< 15 seconds` (no database migrations or schema changes are required to roll back).

---

## 3. Infrastructure & Client Rollback

| Layer | Rollback Action | Data Impact |
| :--- | :--- | :--- |
| **Backend / SFU** | Set `MEDIA_ENGINE_MODE=legacy`; optionally stop `mediasoup` worker & `coturn` systemd units | None — MongoDB `User`, `Session`, `Note`, `External*` schemas unchanged |
| **Web / PC Portal** | Clients automatically honor server `mediaEngineMode: 'legacy'`; if a client bundle regression occurs, redeploy previous `web/dist` & `frontend/dist` artifact from git tag | None |
| **Android APK** | Legacy `ScreenCaptureService.java` (`/native-stream`) remains compiled behind feature flag; if native WebRTC regression occurs, flip `MEDIA_ENGINE_MODE=legacy` or distribute previous signed `RizeWorldLiveClass-release.apk` | None |
| **Auth / Security Hardening** | Keep JWT verification enabled; if a legacy client breaks due to missing token, enable temporary `ALLOW_LEGACY_UNAUTH_MEDIA=false` -> `true` ONLY as an emergency short-term bridge with logging | Logged audit trail |
