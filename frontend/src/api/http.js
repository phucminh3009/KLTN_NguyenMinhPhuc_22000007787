import axios from "axios";
import { clearAuth, getToken } from "../app/auth";

const apiBase =
  import.meta.env.VITE_API_BASE_URL?.trim() ||
  "http://localhost:5000/api";

export const http = axios.create({
  baseURL: apiBase,
  timeout: 15000,
});

http.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

http.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error?.response?.status === 401) {
      clearAuth();
    }
    return Promise.reject(error);
  }
);
