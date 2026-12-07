/**
 * ECC EduManage Centralized API Client
 * 
 * Direct PDO / MySQL backend communication layer.
 * Configuration via environment variables:
 * - VITE_API_BASE_URL (default: 'http://localhost/ECCProjec/backend/api')
 */
import axios from 'axios';

export const getDefaultApiBaseUrl = () => {
  const isBrowser = typeof window !== 'undefined' && window.location;
  const isLocalHost = isBrowser && (
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    window.location.port === '5173'
  );
  const isDev = Boolean(import.meta.env?.DEV) && isLocalHost;

  // 1. In Local Development: Use localhost backend
  if (isDev) {
    return import.meta.env?.VITE_API_BASE_URL || 'http://localhost/ECCProjec/backend/api';
  }

  // 2. In Production: Use configured production API URL
  const configuredProdUrl = import.meta.env?.VITE_API_BASE_URL || import.meta.env?.VITE_API_URL;
  if (configuredProdUrl && !configuredProdUrl.includes('localhost') && !configuredProdUrl.includes('127.0.0.1')) {
    return configuredProdUrl;
  }

  // 3. Fallback resolution for InfinityFree or custom domain
  if (isBrowser) {
    const origin = window.location.origin;
    if (window.location.hostname.includes('englishforcommunicationcentre.ct.ws')) {
      return 'https://englishforcommunicationcentre.ct.ws/edumanage-api/api';
    }
    return `${origin}/edumanage-api/api`;
  }

  return 'https://englishforcommunicationcentre.ct.ws/edumanage-api/api';
};

export const API_BASE_URL = getDefaultApiBaseUrl();

const axiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'application/json'
  }
});

// Request Interceptor: attach Bearer + X-Auth-Token and tunnel PUT/PATCH/DELETE over POST for shared hosting compatibility
axiosInstance.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('ecc_auth_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
      config.headers['X-Auth-Token'] = token;
    }

    const method = (config.method || 'get').toLowerCase();
    if (method === 'put' || method === 'patch' || method === 'delete') {
      const upperMethod = method.toUpperCase();
      config.headers['X-HTTP-Method-Override'] = upperMethod;
      const separator = (config.url || '').includes('?') ? '&' : '?';
      config.url = `${config.url || ''}${separator}_method=${upperMethod}`;
      config.method = 'post';
    }
    return config;
  },
  (error) => Promise.reject(error)
);

export const apiClient = {
  /**
   * Generic request wrapper connecting directly to MySQL backend
   */
  async request({ endpoint, method = 'GET', data = null }) {
    try {
      const response = await axiosInstance({
        url: endpoint,
        method,
        data
      });
      return response.data;
    } catch (error) {
      console.warn(`[API Client Error] ${method} ${endpoint}:`, error.message);
      if (error.response?.data) {
        return error.response.data;
      }
      throw error;
    }
  },

  async get(endpoint, config = {}) {
    const res = await axiosInstance.get(endpoint, config);
    return res.data;
  },

  async post(endpoint, data = null, config = {}) {
    const res = await axiosInstance.post(endpoint, data, config);
    return res.data;
  },

  async put(endpoint, data = null, config = {}) {
    const res = await axiosInstance.put(endpoint, data, config);
    return res.data;
  },

  async delete(endpoint, config = {}) {
    const res = await axiosInstance.delete(endpoint, config);
    return res.data;
  },

  async patch(endpoint, data = null, config = {}) {
    const res = await axiosInstance.patch(endpoint, data, config);
    return res.data;
  },

  axios: axiosInstance,
  interceptors: axiosInstance.interceptors
};

