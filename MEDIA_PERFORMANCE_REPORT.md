# Media Performance Report

> **Status**: **Baseline Audit Recorded — SFU Load & Impairment Benchmarks Pending Execution**
> Per engineering rules, no load-test numbers are claimed without actual execution.

---

## 1. Baseline Architecture Metrics (Observed in Phase 0 Audit)

| Metric / Parameter | Current Legacy Implementation | Observed Constraint / Bottleneck |
| :--- | :--- | :--- |
| **Trainer Audio Topology** | WebRTC Star (`N` `RTCPeerConnection`s from Trainer) | Uplink & CPU scale linearly (`O(N)`) with student count; degrades beyond ~8–15 students |
| **Camera Video** | Canvas JPEG (`480px` max, `260ms` interval = `~3.85 FPS`, quality `0.58`) | TCP head-of-line blocking over Socket.IO; no adaptive bitrate or simulcast |
| **Browser Screen Share** | `frontend`: `800px` @ `360ms` (`~2.78 FPS`, `0.58` JPEG); `web`: `720px` @ `85ms` (`~11.8 FPS`, `0.50` JPEG) | High bandwidth per frame; lacks temporal/spatial WebRTC video encoding |
| **Android Screen Share** | `MediaProjection` + `ImageReader` (`640/360px` JPEG @ quality `35`, `80–160ms` throttle) over `/native-stream` | Separate TCP stream from audio; no hardware H.264/VP8 WebRTC video |
| **Android Internal Audio** | `AudioPlaybackCapture` 24 kHz mono, 3840B (80ms) chunks, 4:1 IMA-ADPCM | Separate jitter buffer (`140ms` prebuffer) from WebRTC audio |
| **NAT Traversal** | Google STUN only (`stun.l.google.com:19302`) | Fails behind symmetric NAT / strict firewalls (no TURN relay) |

---

## 2. Target Performance Criteria (To Be Benchmarked in Phase 6)

| Target | Acceptance Threshold | Status |
| :--- | :--- | :--- |
| **Class Capacity** | **50 students** receiving trainer mic + cam + screen (plus student cams via simulcast) | Not yet executed |
| **Audio Latency (Glass-to-Glass)** | `< 250 ms` on normal broadband; `< 400 ms` over TURN relay | Not yet executed |
| **Packet Loss Resilience** | Intelligible Opus audio at `10%` packet loss; graceful video layer step-down | Not yet executed |
| **Reconnect Recovery Time** | `< 5 seconds` after Wi-Fi ↔ 4G/5G switch; `0` duplicate producers | Not yet executed |
| **SFU Worker CPU & Memory** | `< 75%` single-worker CPU and zero OOM/event-loop stalls at 50 participants | Not yet executed |

---

## 3. Executed Benchmark Runs
*(To be populated with actual timestamps, hardware specs, command outputs, and telemetry once Phase 3–6 are implemented and executed.)*
