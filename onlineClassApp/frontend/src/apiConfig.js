// Smart Backend Host Resolution for Physical Android Phone (LAN IP), Android Emulator (10.0.2.2), and Desktop Web
const CURRENT_MACHINE_IP = '192.168.31.223';
const LAN_HOST = `http://${CURRENT_MACHINE_IP}:5001`;
const LAN_HOST_ALT = 'http://192.168.31.227:5001';
const LAN_HOST_ALT2 = 'http://192.168.31.224:5001';
const EMULATOR_HOST = 'http://10.0.2.2:5001';
const LOCAL_HOST = 'http://localhost:5001';

const LAN_HOSTS = [
  LAN_HOST,
  EMULATOR_HOST,
  LAN_HOST_ALT,
  LAN_HOST_ALT2,
];

let resolvedBaseUrl = null;

function isAndroidWebViewEnv() {
  return (
    window.location.hostname === 'appassets.androidplatform.net' ||
    window.location.protocol === 'file:'
  );
}

async function probeHostHealth(host, timeoutMs = 1500) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${host}/api/health`, { signal: controller.signal });
    if (res.ok) return host;
  } finally {
    clearTimeout(timeout);
  }
  throw new Error(`Unreachable: ${host}`);
}

export function getInitialApiBase() {
  if (resolvedBaseUrl) return resolvedBaseUrl;

  const isAndroidWebView = isAndroidWebViewEnv();
  const saved = localStorage.getItem('rizeworld_api_host');
  // In Android WebView, ignore stale localhost:5001 (hung adb-reverse) or appassets URL
  if (
    saved &&
    !saved.includes('appassets.androidplatform.net') &&
    (!isAndroidWebView || !saved.includes('localhost')) &&
    (saved.includes(CURRENT_MACHINE_IP) || saved.includes('localhost') || saved.includes('10.0.2.2'))
  ) {
    return saved;
  }

  if (!isAndroidWebView && (window.location.protocol === 'http:' || window.location.protocol === 'https:')) {
    if (window.location.port === '5001') {
      return window.location.origin;
    }
    return `http://${window.location.hostname}:5001`;
  }

  return LAN_HOST;
}

export async function resolveWorkingApiBase() {
  const isAndroidWebView = isAndroidWebViewEnv();
  const primaryCandidates = isAndroidWebView
    ? LAN_HOSTS
    : [LOCAL_HOST, ...LAN_HOSTS];

  try {
    const fastest = await Promise.any(primaryCandidates.map((h) => probeHostHealth(h, 1500)));
    resolvedBaseUrl = fastest;
    localStorage.setItem('rizeworld_api_host', fastest);
    return fastest;
  } catch (e) {
    // Fallback to LOCAL_HOST last on Android only if LAN & 10.0.2.2 both failed
    if (isAndroidWebView) {
      try {
        const local = await probeHostHealth(LOCAL_HOST, 1000);
        resolvedBaseUrl = local;
        localStorage.setItem('rizeworld_api_host', local);
        return local;
      } catch (err) {
        // fall through
      }
    }
  }

  return getInitialApiBase();
}
