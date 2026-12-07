// Smart Backend Host Resolution for Desktop Web, Laptop, and Mobile Browsers
const CURRENT_MACHINE_IP = '192.168.31.223';
const LAN_HOST = `http://${CURRENT_MACHINE_IP}:5001`;
const LAN_HOST_ALT = 'http://192.168.31.19:5001';
const LOCAL_HOST = 'http://localhost:5001';

let resolvedBaseUrl = null;

export function isBackendEnabled() {
  try {
    if (localStorage.getItem('rizeworld_enable_backend') === 'false') return false;
  } catch (e) {}
  return true;
}

export function getInitialApiBase() {
  if (!isBackendEnabled()) return null;
  if (resolvedBaseUrl) return resolvedBaseUrl;

  if (window.location.protocol === 'https:') {
    if (window.location.port === '5443' || !window.location.port) {
      return window.location.origin;
    }
    const host = window.location.hostname || 'localhost';
    return `https://${host}:5443`;
  }

  if (window.location.protocol === 'http:') {
    if (window.location.port === '5001') {
      return window.location.origin;
    }
    const host = window.location.hostname || 'localhost';
    return `http://${host}:5001`;
  }

  const saved = localStorage.getItem('rizeworld_api_host');
  if (saved && (saved.includes(CURRENT_MACHINE_IP) || saved.includes('localhost') || saved.includes('127.0.0.1'))) {
    return saved;
  }

  return LOCAL_HOST;
}

export async function resolveWorkingApiBase() {
  if (!isBackendEnabled()) return null;
  const currentHost = window.location.hostname || 'localhost';
  const isHttps = window.location.protocol === 'https:';
  const sameOrigin = window.location.port === '5001' || window.location.port === '5443' ? window.location.origin : null;
  const candidates = isHttps
    ? [
        ...(sameOrigin ? [sameOrigin] : []),
        `https://${currentHost}:5443`,
        `https://${CURRENT_MACHINE_IP}:5443`,
        'https://localhost:5443',
      ]
    : [
        ...(sameOrigin ? [sameOrigin] : []),
        `http://${currentHost}:5001`,
        LOCAL_HOST,
        'http://127.0.0.1:5001',
        LAN_HOST,
        LAN_HOST_ALT,
        'http://10.0.2.2:5001',
      ];

  for (const host of candidates) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 1200);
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
