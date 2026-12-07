import axios from 'axios';

const configuredApi = import.meta.env.VITE_API_URL;
const defaultApi = 'http://localhost:5000/api';
const useDevProxy = import.meta.env.DEV && (!configuredApi || configuredApi === defaultApi);
const API_BASE = useDevProxy ? '/api' : configuredApi || defaultApi;

const api = axios.create({
  baseURL: API_BASE,
  timeout: 20000,
});

api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem('gf_session_token') || localStorage.getItem('gf_session_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      sessionStorage.removeItem('gf_session_token');
      localStorage.removeItem('gf_session_token');
    }
    return Promise.reject(err);
  }
);

export default api;
