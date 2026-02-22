// ---------------------------------------------------------------------------
// Django API client
// Every request attaches the current Supabase access token so Django can
// verify the user. Django is the sole authorization gate.
//
// The access token is supplied by the AuthProvider (via setAccessToken)
// which gets it from onAuthStateChange — the single source of truth.
// ---------------------------------------------------------------------------

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:8000";

let _accessToken: string | null = null;

/** Called by AuthProvider whenever the session changes. */
export function setAccessToken(token: string | null) {
  _accessToken = token;
}

type RequestOptions = Omit<RequestInit, "headers"> & {
  headers?: Record<string, string>;
};

const DEFAULT_TIMEOUT_MS = 15_000;

/**
 * Fetch wrapper that automatically injects the Supabase JWT into the
 * Authorization header so Django can authenticate the request.
 *
 * Includes a default 15-second timeout so requests never hang
 * indefinitely (e.g. when the API server is slow validating tokens
 * against Supabase).
 */
async function authFetch(
  path: string,
  options: RequestOptions = {},
): Promise<Response> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...options.headers,
  };

  if (_accessToken) {
    headers["Authorization"] = `Bearer ${_accessToken}`;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

  const callerSignal = options.signal;
  if (callerSignal) {
    if (callerSignal.aborted) {
      controller.abort();
    } else {
      callerSignal.addEventListener("abort", () => controller.abort(), {
        once: true,
      });
    }
  }

  const url = `${API_BASE_URL}${path}`;
  try {
    return await fetch(url, { ...options, headers, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

// ---------------------------------------------------------------------------
// Convenience helpers
// ---------------------------------------------------------------------------

export const api = {
  get: (path: string, options?: RequestOptions) =>
    authFetch(path, { ...options, method: "GET" }),

  post: (path: string, body?: unknown, options?: RequestOptions) =>
    authFetch(path, {
      ...options,
      method: "POST",
      body: body ? JSON.stringify(body) : undefined,
    }),

  put: (path: string, body?: unknown, options?: RequestOptions) =>
    authFetch(path, {
      ...options,
      method: "PUT",
      body: body ? JSON.stringify(body) : undefined,
    }),

  patch: (path: string, body?: unknown, options?: RequestOptions) =>
    authFetch(path, {
      ...options,
      method: "PATCH",
      body: body ? JSON.stringify(body) : undefined,
    }),

  delete: (path: string, options?: RequestOptions) =>
    authFetch(path, { ...options, method: "DELETE" }),
};
