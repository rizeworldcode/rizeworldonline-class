// Smart Backend Host Resolution for Desktop Web, Laptop, and Mobile Browsers
const CURRENT_MACHINE_IP = '192.168.31.224';
const LAN_HOST = `http://${CURRENT_MACHINE_IP}:5001`;
const LOCAL_HOST = 'http://localhost:5001';

let resolvedBaseUrl = null;

export function isBackendEnabled() {
  try {
    if (localStorage.getItem('rizeworld_enable_backend') === 'true') return true;
  } catch (e) {}
  return import.meta.env?.VITE_ENABLE_BACKEND === 'true';
}

export function getInitialApiBase() {
  if (!isBackendEnabled()) return null;
  if (resolvedBaseUrl) return resolvedBaseUrl;

  const saved = localStorage.getItem('rizeworld_api_host');
  if (saved && (saved.includes(CURRENT_MACHINE_IP) || saved.includes('localhost') || saved.includes('127.0.0.1'))) {
    return saved;
  }

  if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
    if (window.location.port === '5001') {
      return window.location.origin;
    }
    const host = window.location.hostname || 'localhost';
    return `http://${host}:5001`;
  }

  return LOCAL_HOST;
}

export async function resolveWorkingApiBase() {
  if (!isBackendEnabled()) return null;
  const currentHost = window.location.hostname || 'localhost';
  const candidates = [
    `http://${currentHost}:5001`,
    LOCAL_HOST,
    LAN_HOST,
    'http://127.0.0.1:5001',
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
