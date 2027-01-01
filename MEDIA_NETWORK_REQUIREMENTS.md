# Media Network Requirements — Hostinger VPS & Hosting Verification

## 1. Hosting Verification Checklist
> **Rule**: Do not assume existing hosting supports persistent WebSockets or inbound UDP. Verify before provisioning.

| Component | Target Host | Verification Required |
| :--- | :--- | :--- |
| **Frontend & Compatible REST** | Existing hosting (`rizeworldclasses.in` / `backend.rizeworldclasses.in`) | Confirm provider type (shared/PaaS/VPS), TLS termination, and whether WebSocket upgrade (`wss://`) or long-lived Node processes are supported or restricted. |
| **Signaling + mediasoup SFU + coturn** | Dedicated Hostinger VPS | Verify OS (Ubuntu 22.04/24.04 LTS recommended), vCPU/RAM (minimum 4 vCPU / 8 GB RAM for 50-participant simulcast classes), public IPv4, and Hostinger hPanel firewall rules allowing inbound UDP. |

---

## 2. Firewall & Port Matrix (Hostinger VPS)

| Port / Range | Protocol | Service | Direction | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `22` | TCP | SSH | Inbound (restricted IP) | Server administration |
| `80` | TCP | Nginx / Certbot | Inbound | HTTP → HTTPS redirect & ACME challenges |
| `443` | TCP | Nginx (`wss://`) & coturn (`turns://` via ALPN/SNI or dedicated IP/port) | Inbound | HTTPS APIs, Socket.IO WSS signaling, TLS TURN fallback for strict corporate firewalls |
| `3478` | UDP + TCP | coturn | Inbound | Primary STUN / TURN |
| `5349` | TCP | coturn (`TURNS`) | Inbound | TURN over TLS (fallback when UDP 3478 is blocked) |
| `40000–49999` | UDP + TCP | mediasoup SFU | Inbound | WebRTC ICE/DTLS/SRTP media ports (`rtcMinPort`–`rtcMaxPort`) |
| `49152–65535` | UDP | coturn | Inbound/Outbound | TURN media relay ephemeral port range |

---

## 3. Bandwidth Sizing (Per 50-Participant Class)

Assuming **1 Trainer** (mic + 720p cam + 1080p screen) + **50 Students** (mic + simulcast cam with ~16 visible grid tiles per page):
- **Trainer Uplink**: ~3.0–4.0 Mbps (Opus 48 kbps + Cam simulcast ~1.8 Mbps + Screen ~1.5–2.0 Mbps).
- **Student Uplink** (cam on + mic): ~0.5 Mbps (Opus 32 kbps + Cam simulcast `r0+r1` ~470 kbps).
- **Student Downlink** (with viewport pagination + simulcast):
  - Trainer Cam (`720p` or `360p`) + Screen (`1080p`) + 15 Student Grid Tiles (`180p` @ 120 kbps each) + Audio: **~4.0–5.5 Mbps**.
  - Without simulcast/pagination (50 × 720p raw): ~60+ Mbps (would fail on mobile/home broadband).
- **SFU Egress Total** (1 class of 50): ~200–275 Mbps peak if all 50 cameras are on simultaneously; ~50–80 Mbps if only active speakers/page tiles are unpaused.
- **VPS Network Requirement**: Minimum **1 Gbps** port speed on Hostinger VPS.

---

## 4. Weak-Network & TURN-Only Optimizations
- Enable **Opus FEC** (`useinbandfec=1`) and **DTX** (`usedtx=1`) to survive 5–15% packet loss and save bandwidth on silence.
- Configure `mediasoup` `WebRtcTransport` with `initialAvailableOutgoingBitrate: 600000`, `minimumAvailableOutgoingBitrate: 150000`, and `enableUdp: true, enableTcp: true, preferUdp: true`.
- Support `iceTransportPolicy: 'relay'` testing and automatic fallback to `turns:<vps-domain>:5349?transport=tcp` (and `:443` if needed) when symmetric NAT or UDP-blocking firewalls are detected.
