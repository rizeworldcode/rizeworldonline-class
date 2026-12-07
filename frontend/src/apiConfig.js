// Smart Backend Host Resolution for Physical Android Phone (LAN IP), Android Emulator (10.0.2.2), and Desktop Web
const LAN_HOST = 'http://192.168.31.23:5001';
const LAN_HOST_ALT = 'http://192.168.31.20:5001';
const EMULATOR_HOST = 'http://10.0.2.2:5001';
const LOCAL_HOST = 'http://localhost:5001';

let resolvedBaseUrl = null;

export function getInitialApiBase() {
  if (resolvedBaseUrl) return resolvedBaseUrl;

  if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
    if (window.location.port === '5001') {
      return window.location.origin;
    }
    return `http://${window.location.hostname}:5001`;
  }

  return LAN_HOST;
}

export async function resolveWorkingApiBase() {
  if (resolvedBaseUrl) return resolvedBaseUrl;

  const candidates = [LAN_HOST, EMULATOR_HOST, LAN_HOST_ALT, LOCAL_HOST];

  for (const host of candidates) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 1500);
      const res = await fetch(`${host}/api/health`, { signal: controller.signal });
      clearTimeout(timeout);
      if (res.ok) {
        resolvedBaseUrl = host;
        localStorage.setItem('rizeworld_api_host', host);
        return host;
      }
    } catch (e) {
      // try next candidate
    }
  }

  return getInitialApiBase();
}
