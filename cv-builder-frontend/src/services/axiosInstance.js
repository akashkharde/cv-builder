import axios from "axios";

const getStore = () => {
  try { return require("../Redux/store").store; } catch { return null; }
};

const axiosInstance = axios.create({
  baseURL: process.env.REACT_APP_API_BASE_URL || process.env.API_BASE_URL || "http://localhost:8000/api",
  headers: { "Content-Type": "application/json" },
  withCredentials: true,
});

axiosInstance.interceptors.request.use(
  (config) => {
    const token = getStore()?.getState().auth.accessToken;
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
  },
  (error) => Promise.reject(error)
);

let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach(prom => error ? prom.reject(error) : prom.resolve(token));
  failedQueue = [];
};

axiosInstance.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const isAuthRoute = originalRequest.url?.includes('/auth/refresh') || originalRequest.url?.includes('/auth/login');

    if (error.response?.status !== 401 || originalRequest._retry || isAuthRoute) {
      return Promise.reject(error);
    }

    if (isRefreshing) {
      return new Promise((resolve, reject) => { failedQueue.push({ resolve, reject }); })
        .then(token => {
          originalRequest.headers.Authorization = `Bearer ${token}`;
          return axiosInstance(originalRequest);
        }).catch(err => Promise.reject(err));
    }

    originalRequest._retry = true;
    isRefreshing = true;

    try {
      const resp = await axiosInstance.post("/auth/refresh");
      const token = resp?.data?.data?.accessToken;
      if (token) {
        const store = getStore();
        if (store) {
          const { setAccessToken } = require("../Redux/slices/authSlice");
          store.dispatch(setAccessToken(token));
          originalRequest.headers.Authorization = `Bearer ${token}`;
        }
      }
      processQueue(null, token);
      return axiosInstance(originalRequest);
    } catch (refreshError) {
      processQueue(refreshError, null);
      const store = getStore();
      if (store) {
        const { clearAuth } = require("../Redux/slices/authSlice");
        store.dispatch(clearAuth());
      }
      return Promise.reject(refreshError);
    } finally {
      isRefreshing = false;
    }
  }
);

export default axiosInstance;
