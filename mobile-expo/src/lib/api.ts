import axios from 'axios';
import Constants from 'expo-constants';
import { getToken } from './tokenStore';

/** The port `php artisan serve` is started on. */
const API_PORT = 8000;

/**
 * Where the API lives.
 *
 * `EXPO_PUBLIC_API_URL` wins when it is set — that is how a real build points
 * at a real server, and how anyone with a non-standard local setup overrides
 * this.
 *
 * Otherwise the address is derived from the dev server. Expo reports `hostUri`
 * as whatever address this client used to reach Metro: `192.168.1.43:8082` for
 * a phone on the Wi-Fi, `localhost:8082` for the browser target. The API is on
 * the same machine, so the host is already correct and only the port differs.
 *
 * This exists because the alternative — a LAN IP written into `.env` by hand —
 * goes stale every time the network changes, and the symptom is every request
 * hanging with nothing to say why.
 *
 * Not derivable in two cases, both of which need the explicit variable:
 * a production build (there is no dev server) and `expo start --tunnel` (the
 * host is an exp.direct address that does not serve the API).
 */
function resolveBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL;
  if (configured) return configured;

  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  if (host) return `http://${host}:${API_PORT}/api`;

  // Last resort: the web target on the same machine as the API.
  return `http://127.0.0.1:${API_PORT}/api`;
}

export const apiBaseUrl = resolveBaseUrl();

if (__DEV__) {
  // Printed in the Metro terminal on startup. When requests hang, the first
  // question is always "which address is it actually calling?" — this answers
  // it without a debugger.
  console.log(`[api] ${apiBaseUrl}`);
}

export const api = axios.create({
  baseURL: apiBaseUrl,
  headers: { Accept: 'application/json' },
});

api.interceptors.request.use(async (config) => {
  const token = await getToken();
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let unauthorizedHandler: (() => Promise<void>) | null = null;
export function onUnauthorized(handler: (() => Promise<void>) | null) { unauthorizedHandler = handler; }
api.interceptors.response.use((response) => response, async (error) => {
  // A rejected OTP is not an expired session; a 403 is a permission failure.
  if (error.response?.status === 401 && error.config?.headers?.Authorization === `Bearer ${await getToken()}`) {
    await unauthorizedHandler?.();
  }
  return Promise.reject(error);
});
