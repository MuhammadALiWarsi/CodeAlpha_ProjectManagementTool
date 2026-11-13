const TOKEN_KEY = 'tandem.token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token) => localStorage.setItem(TOKEN_KEY, token);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

export class ApiError extends Error {
  constructor(message, status, fields) {
    super(message);
    this.status = status;
    this.fields = fields ?? {};
  }
}

// While the API restarts in development, Vite's proxy answers 502. Waiting briefly
// means a request made during that moment succeeds instead of showing an error.
const RESTART_RETRIES = import.meta.env.DEV ? 10 : 0;
const RESTART_RETRY_MS = 500;

async function fetchWithRestartRetry(url, options) {
  for (let attempt = 0; ; attempt += 1) {
    const response = await fetch(url, options);
    if (response.status !== 502 || attempt >= RESTART_RETRIES) return response;
    await new Promise((resolve) => setTimeout(resolve, RESTART_RETRY_MS));
  }
}

export async function api(path, { method = 'GET', body } = {}) {
  const token = getToken();
  const hasBody = body !== undefined;

  let response;
  try {
    response = await fetchWithRestartRetry(`/api${path}`, {
      method,
      headers: {
        ...(hasBody && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: hasBody ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('Could not reach the server. Check your connection.', 0);
  }

  if (response.status === 204) return null;
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    if (response.status === 401 && token) window.dispatchEvent(new Event('tandem:session-expired'));
    const fallback = response.status === 502 ? 'The server is not responding. Please try again in a moment.' : 'Something went wrong. Please try again.';
    throw new ApiError(data?.error ?? fallback, response.status, data?.fields);
  }
  return data;
}
