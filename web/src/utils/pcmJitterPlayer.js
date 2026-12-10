// Dedicated AudioWorklet jitter-buffer PCM player with adaptive clock-drift smoothing
const WORKLET_CODE = `
class RzPcmPlayerProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.streams = new Map();
    this.port.onmessage = (ev) => {
      const msg = ev.data;
      if (!msg || !msg.buffer) return;
      const int16 = new Int16Array(msg.buffer);
      if (!int16.length) return;
      const key = msg.key || 'DEFAULT';
      const sr = Number(msg.sr) || 24000;
      const isMedia = !!msg.isMedia;

      let s = this.streams.get(key);
      if (!s) {
        s = {
          ring: new Float32Array(48000),
          capacity: 48000,
          writePos: 0,
          readPos: 0,
          buffered: 0,
          sr,
          isMedia,
          playing: false,
          fadeGain: 0,
          lastRxTime: currentTime,
        };
        this.streams.set(key, s);
      }

      s.sr = sr;
      s.isMedia = isMedia;
      s.lastRxTime = currentTime;

      const maxCap = Math.min(s.capacity - 256, Math.round(sr * 0.72));
      if (s.buffered + int16.length > maxCap) {
        const target = Math.round(sr * (isMedia ? 0.18 : 0.08));
        const dropCount = Math.min(Math.floor(s.buffered), Math.floor(s.buffered + int16.length - target));
        if (dropCount > 0) {
          s.readPos = (s.readPos + dropCount) % s.capacity;
          s.buffered -= dropCount;
        }
      }

      for (let i = 0; i < int16.length; i += 1) {
        s.ring[s.writePos] = int16[i] / 32768;
        s.writePos += 1;
        if (s.writePos >= s.capacity) s.writePos = 0;
      }
      s.buffered += int16.length;
    };
  }

  process(_inputs, outputs) {
    const out = outputs[0] && outputs[0][0];
    if (!out) return true;
    out.fill(0);

    let activeMix = 0;
    this.streams.forEach((s, key) => {
      if (!s.playing) {
        const preSamples = Math.round(s.sr * (s.isMedia ? 0.14 : 0.06));
        const flushTail = s.buffered >= Math.round(s.sr * 0.04) && (currentTime - s.lastRxTime > 0.16);
        if (s.buffered >= preSamples || flushTail) {
          s.playing = true;
          s.fadeGain = 0;
        }
      }

      if (s.playing) {
        const highWatermark = Math.round(s.sr * (s.isMedia ? 0.30 : 0.16));
        let step = s.sr / sampleRate;
        if (s.buffered > highWatermark) {
          step *= Math.min(1.035, 1.0 + (s.buffered - highWatermark) / (s.sr * 2.5));
        }

        activeMix += 1;
        for (let i = 0; i < out.length; i += 1) {
          if (s.buffered < 2) {
            s.playing = false;
            s.fadeGain = 0;
            break;
          }
          if (s.buffered < 96) {
            s.fadeGain = Math.max(0, s.fadeGain - 0.015);
          } else if (s.fadeGain < 1) {
            s.fadeGain = Math.min(1, s.fadeGain + 0.008);
          }

          const idx0 = Math.floor(s.readPos);
          const frac = s.readPos - idx0;
          const idx1 = idx0 + 1 >= s.capacity ? 0 : idx0 + 1;
          const val = s.ring[idx0] * (1 - frac) + s.ring[idx1] * frac;
          out[i] += val * s.fadeGain;

          s.readPos += step;
          if (s.readPos >= s.capacity) s.readPos -= s.capacity;
          s.buffered -= step;
        }
      } else if (s.buffered < 2 && currentTime - s.lastRxTime > 12) {
        this.streams.delete(key);
      }
    });

    if (activeMix > 1) {
      for (let i = 0; i < out.length; i += 1) {
        if (out[i] > 1) out[i] = 1;
        else if (out[i] < -1) out[i] = -1;
      }
    }
    return true;
  }
}
registerProcessor('rz-pcm-player', RzPcmPlayerProcessor);
`;

export function createPcmJitterPlayer(ctx, onFallbackFlush) {
  let state = 'idle'; // 'idle' | 'loading' | 'ready' | 'failed'
  let workletNode = null;
  let workletUrl = null;
  let pendingQueue = [];
  let disposed = false;

  const initWorklet = async () => {
    if (state !== 'idle' || disposed) return;
    if (!ctx?.audioWorklet || !window.Blob || !window.URL) {
      state = 'failed';
      return;
    }
    state = 'loading';
    try {
      const blob = new Blob([WORKLET_CODE], { type: 'application/javascript' });
      workletUrl = URL.createObjectURL(blob);
      await ctx.audioWorklet.addModule(workletUrl);
      if (disposed || ctx.state === 'closed') {
        state = 'failed';
        return;
      }
      workletNode = new AudioWorkletNode(ctx, 'rz-pcm-player', {
        numberOfInputs: 0,
        numberOfOutputs: 1,
        outputChannelCount: [1],
      });
      workletNode.connect(ctx.destination);
      state = 'ready';
      while (pendingQueue.length > 0) {
        const item = pendingQueue.shift();
        workletNode.port.postMessage(
          { key: item.key, buffer: item.int16.buffer, sr: item.sr, isMedia: item.isMedia },
          [item.int16.buffer]
        );
      }
    } catch (e) {
      state = 'failed';
      const queued = pendingQueue;
      pendingQueue = [];
      if (typeof onFallbackFlush === 'function') {
        queued.forEach((item) => onFallbackFlush(item.int16, item.sr, item.key, item.isMedia));
      }
    }
  };

  return {
    push(int16, sr, key, isMedia) {
      if (disposed || !int16?.length) return false;
      if (state === 'failed') return false;

      // Copy into an isolated Transferable Int16Array so WebSocket backing buffers stay safe
      const copy = new Int16Array(int16);
      if (state === 'ready' && workletNode) {
        workletNode.port.postMessage({ key, buffer: copy.buffer, sr, isMedia }, [copy.buffer]);
        return true;
      }

      if (state === 'idle') {
        initWorklet();
      }
      if (state === 'loading') {
        if (pendingQueue.length >= 8) pendingQueue.shift();
        pendingQueue.push({ int16: copy, sr, key, isMedia });
        return true;
      }
      return false;
    },
    dispose() {
      disposed = true;
      pendingQueue = [];
      if (workletNode) {
        try {
          workletNode.port.onmessage = null;
          workletNode.disconnect();
        } catch (e) {}
        workletNode = null;
      }
      if (workletUrl) {
        try {
          URL.revokeObjectURL(workletUrl);
        } catch (e) {}
        workletUrl = null;
      }
    },
  };
}
