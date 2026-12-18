// Smart Backend Host Resolution for Production Web (Hostinger), Desktop Web, and Local Dev
const PROD_BACKEND_URL = 'https://backend.rizeworldclasses.in';
const CURRENT_MACHINE_IP = '192.168.31.223';
const LAN_HOST = `http://${CURRENT_MACHINE_IP}:5001`;
const LAN_HOST_ALT = 'http://192.168.31.19:5001';
const LOCAL_HOST = 'http://localhost:5001';

let resolvedBaseUrl = null;
let inFlightProbe = null;

function isLocalHostname(hostname = '') {
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname.startsWith('192.168.') ||
    hostname.startsWith('10.0.')
  );
}

export function isBackendEnabled() {
  try {
    if (localStorage.getItem('rizeworld_enable_backend') === 'false') return false;
  } catch (e) {}
  return true;
}

export function getInitialApiBase() {
  if (!isBackendEnabled()) return null;
  if (resolvedBaseUrl) return resolvedBaseUrl;

  const currentHost = window.location.hostname || 'localhost';
  if (!isLocalHostname(currentHost)) {
    return PROD_BACKEND_URL;
  }

  const saved = localStorage.getItem('rizeworld_api_host');
  if (
    saved &&
    (saved === PROD_BACKEND_URL ||
      saved.includes(CURRENT_MACHINE_IP) ||
      saved.includes('localhost') ||
      saved.includes('127.0.0.1'))
  ) {
    return saved;
  }

  return PROD_BACKEND_URL;
}

export async function resolveWorkingApiBase() {
  if (!isBackendEnabled()) return null;
  if (resolvedBaseUrl) return resolvedBaseUrl;
  if (inFlightProbe) return inFlightProbe;

  inFlightProbe = (async () => {
    const currentHost = window.location.hostname || 'localhost';
    const isLocal = isLocalHostname(currentHost);
    const isHttps = window.location.protocol === 'https:';
    const sameOrigin = window.location.port === '5001' || window.location.port === '5443' ? window.location.origin : null;

    const localCandidates = isHttps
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

    const candidates = isLocal ? [PROD_BACKEND_URL, ...localCandidates] : [PROD_BACKEND_URL];

    for (const host of candidates) {
      try {
        const controller = new AbortController();
        const timeoutMs = host === PROD_BACKEND_URL ? 5000 : 1800;
        const timeout = setTimeout(() => controller.abort(), timeoutMs);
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
  })();

  try {
    return await inFlightProbe;
  } finally {
    inFlightProbe = null;
  }
}
