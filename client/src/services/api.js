import axios from 'axios';

const PRODUCTION_API_URL = 'http://18.234.31.235:5000/api';

function resolveApiBaseUrl() {
  const raw = (import.meta.env.VITE_API_URL || '').trim();
  if (raw) {
    const withoutTrailingSlash = raw.replace(/\/+$/, '');
    return withoutTrailingSlash.endsWith('/api')
      ? withoutTrailingSlash
      : `${withoutTrailingSlash}/api`;
  }
  return import.meta.env.PROD ? PRODUCTION_API_URL : '/api';
}

const API_BASE_URL = resolveApiBaseUrl();

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
});

let accessTokenMemory = localStorage.getItem('fixnear_access_token') || null;
let refreshPromise = null;

export function setAccessToken(token) {
  accessTokenMemory = token;
  if (token) {
    localStorage.setItem('fixnear_access_token', token);
  } else {
    localStorage.removeItem('fixnear_access_token');
  }
}

export function getAccessToken() {
  return accessTokenMemory;
}

api.interceptors.request.use((config) => {
  if (config.url && config.url.startsWith('/api/')) {
    config.url = config.url.slice(4);
  }
  if (accessTokenMemory) {
    config.headers.Authorization = `Bearer ${accessTokenMemory}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    if (
      error.response?.status === 401 &&
      !originalRequest?._retry &&
      !originalRequest?.url?.includes('/auth/login') &&
      !originalRequest?.url?.includes('/auth/refresh')
    ) {
      originalRequest._retry = true;
      try {
        if (!refreshPromise) {
          refreshPromise = axios
            .post(`${API_BASE_URL}/auth/refresh`, {}, { withCredentials: true })
            .then((res) => {
              const newToken = res.data?.data?.accessToken;
              setAccessToken(newToken || null);
              return newToken;
            })
            .finally(() => {
              refreshPromise = null;
            });
        }
        const newToken = await refreshPromise;
        if (newToken) {
          originalRequest.headers.Authorization = `Bearer ${newToken}`;
          return api(originalRequest);
        }
      } catch {
        setAccessToken(null);
      }
    }
    return Promise.reject(error);
  }
);

export default api;
