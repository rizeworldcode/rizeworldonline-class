// Smart Backend Host Resolution for Live Production Server, Physical Android Phone, Emulator, and Desktop Web
const PROD_BACKEND_URL = 'https://backend.rizeworldclasses.in';
const CURRENT_MACHINE_IP = '192.168.31.19';
const LAN_HOST = `http://${CURRENT_MACHINE_IP}:5001`;
const LAN_HOST_ALT = 'http://192.168.31.17:5001';
const LAN_HOST_ALT2 = 'http://192.168.31.223:5001';
const EMULATOR_HOST = 'http://10.0.2.2:5001';
const LOCAL_HOST = 'http://localhost:5001';

const LAN_HOSTS = [
  LAN_HOST_ALT2,
  EMULATOR_HOST,
  LAN_HOST,
  LAN_HOST_ALT,
];

let resolvedBaseUrl = null;
let inFlightProbe = null;

function isAndroidWebViewEnv() {
  return (
    window.location.hostname === 'appassets.androidplatform.net' ||
    window.location.protocol === 'file:'
  );
}

async function probeHostHealth(host, timeoutMs = 1800) {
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
  if (isAndroidWebView) {
    return PROD_BACKEND_URL;
  }

  const saved = localStorage.getItem('rizeworld_api_host');
  if (
    saved &&
    !saved.includes('appassets.androidplatform.net') &&
    (saved === PROD_BACKEND_URL ||
      saved.includes('backend.rizeworldclasses.in') ||
      saved.includes('192.168.31.223') ||
      saved.includes(CURRENT_MACHINE_IP) ||
      saved.includes('localhost') ||
      saved.includes('10.0.2.2'))
  ) {
    return saved;
  }

  return PROD_BACKEND_URL;
}

export async function resolveWorkingApiBase() {
  if (resolvedBaseUrl) return resolvedBaseUrl;
  if (inFlightProbe) return inFlightProbe;

  inFlightProbe = (async () => {
    try {
      // Allow up to 15s for Android emulator/mobile cold DNS + TLS handshake
      const prod = await probeHostHealth(PROD_BACKEND_URL, 15000);
      resolvedBaseUrl = prod;
      localStorage.setItem('rizeworld_api_host', prod);
      return prod;
    } catch (e) {
      // Retry production once quickly in case of a transient cold-connect glitch
      try {
        const prodRetry = await probeHostHealth(PROD_BACKEND_URL, 5000);
        resolvedBaseUrl = prodRetry;
        localStorage.setItem('rizeworld_api_host', prodRetry);
        return prodRetry;
      } catch (retryErr) {
        // Fallback to local LAN / emulator hosts only if live server is genuinely unreachable
      }
    }

    const isAndroidWebView = isAndroidWebViewEnv();
    const fallbackCandidates = isAndroidWebView
      ? LAN_HOSTS
      : [LOCAL_HOST, ...LAN_HOSTS];

    try {
      const fastest = await Promise.any(fallbackCandidates.map((h) => probeHostHealth(h, 1500)));
      resolvedBaseUrl = fastest;
      if (!isAndroidWebView) {
        localStorage.setItem('rizeworld_api_host', fastest);
      }
      return fastest;
    } catch (e) {
      if (isAndroidWebView) {
        try {
          const local = await probeHostHealth(LOCAL_HOST, 1000);
          resolvedBaseUrl = local;
          return local;
        } catch (err) {
          // fall through
        }
      }
    }

    return PROD_BACKEND_URL;
  })();

  try {
    return await inFlightProbe;
  } finally {
    inFlightProbe = null;
  }
}
