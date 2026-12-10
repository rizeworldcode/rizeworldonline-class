// Trainer notification sound + cross-app Android overlay / desktop notification helper
let sharedAlertCtx = null;

export function playTrainerAlertSound(kind = 'qa') {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedAlertCtx || sharedAlertCtx.state === 'closed') {
      sharedAlertCtx = new AudioCtx();
    }
    const ctx = sharedAlertCtx;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const notes = kind === 'join' ? [587.33, 880] : [783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.11;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.16, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.24);
    });
  } catch (e) {}
}

export function triggerTrainerAlert(kind = 'qa', studentName = 'Student', messageText = '') {
  const safeName = String(studentName || 'Student').trim() || 'Student';
  const safeText = String(messageText || '').trim();
  const isNativeSharing = Boolean(
    window.AndroidNative?.notifyTrainerScreenAlert &&
      window.AndroidNative?.isSystemScreenSharing?.()
  );

  if (isNativeSharing) {
    // ScreenCaptureService plays native notification sound (excluded from media capture) & draws top overlay
    window.AndroidNative.notifyTrainerScreenAlert(kind, safeName, safeText);
    return;
  }

  playTrainerAlertSound(kind);

  if (document.hidden && typeof window.Notification !== 'undefined' && window.Notification.permission === 'granted') {
    try {
      const title = kind === 'join' ? `${safeName} wants to join` : `${safeName} • Ask Trainer`;
      const body = safeText || (kind === 'join' ? 'Tap to admit student into Live Class' : 'Sent a new question');
      new window.Notification(title, { body });
    } catch (e) {}
  }
}

export function ensureBrowserNotificationPermission() {
  try {
    if (typeof window.Notification !== 'undefined' && window.Notification.permission === 'default') {
      window.Notification.requestPermission().catch(() => {});
    }
  } catch (e) {}
}
