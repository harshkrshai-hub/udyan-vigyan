window.UdyanAPI = (() => {
  const TOKEN_KEY = 'udyan_vigyan_token';
  const USER_KEY = 'udyan_vigyan_user';

  function getToken() {
    return localStorage.getItem(TOKEN_KEY) || '';
  }

  function setSession(token, user) {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }

  function getStoredUser() {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  async function request(url, options = {}) {
    const headers = { ...(options.headers || {}) };
    const token = getToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    if (!(options.body instanceof FormData) && options.body && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    const response = await fetch(url, { ...options, headers });
    let data = {};
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      data = await response.json();
    } else {
      const text = await response.text();
      data = { message: text };
    }

    if (!response.ok) {
      const err = new Error(data.error || data.message || `Request failed (${response.status})`);
      err.status = response.status;
      throw err;
    }

    return data;
  }

  return {
    getToken,
    setSession,
    clearSession,
    getStoredUser,
    get: (url) => request(url, { method: 'GET' }),
    post: (url, body) =>
      request(url, {
        method: 'POST',
        body: body instanceof FormData ? body : JSON.stringify(body || {}),
      }),
    patch: (url, body) =>
      request(url, {
        method: 'PATCH',
        body: JSON.stringify(body || {}),
      }),
    del: (url) => request(url, { method: 'DELETE' }),
  };
})();
