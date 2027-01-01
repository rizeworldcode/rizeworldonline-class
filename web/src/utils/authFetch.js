export function getStoredToken() {
  try {
    return localStorage.getItem('rizeworld_token') || '';
  } catch {
    return '';
  }
}

export async function authFetch(url, options = {}) {
  const token = getStoredToken();
  const headers = new Headers(options.headers || {});
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const res = await fetch(url, { ...options, headers });
  if (res.status === 401 && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('rizeworld:auth-expired'));
  }
  return res;
}

export async function fetchStreamToken(apiHost, sessionId, purpose = 'socket_stream') {
  const res = await authFetch(`${apiHost}/api/auth/stream-token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId, purpose }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success || !data.streamToken) {
    const err = new Error(data.message || 'Could not obtain stream token');
    err.code = data.code || (res.status === 403 ? 'FORBIDDEN' : 'STREAM_TOKEN_ERROR');
    err.status = res.status;
    throw err;
  }
  return data.streamToken;
}

export function attachStreamTokenReconnect(socket, apiHost, sessionId) {
  let refreshing = false;
  socket.on('connect_error', async (err) => {
    const code = err?.data?.code || err?.message || '';
    if (
      !refreshing &&
      (code.includes('expired') || code === 'AUTH_REQUIRED' || code === 'INVALID_STREAM_TOKEN')
    ) {
      refreshing = true;
      try {
        const fresh = await fetchStreamToken(apiHost, sessionId, 'socket_stream');
        socket.auth = { token: fresh };
      } catch (_) {}
      refreshing = false;
    }
  });
  return socket;
}
