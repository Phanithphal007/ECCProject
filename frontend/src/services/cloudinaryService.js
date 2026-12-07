/**
 * ECC EduManage — Cloudinary Client Upload Service
 * 
 * Secure direct client-to-Cloudinary upload over HTTPS:
 * 1. Obtains signed upload authorization from PHP backend (RoleMiddleware staff-authorized).
 * 2. Uploads binary directly to Cloudinary via multipart POST (bypasses hosting server payload limits).
 * 3. Never requires or exposes the Cloudinary API Secret in frontend source or public bundles.
 */

import axios from 'axios';
import { apiClient } from './apiClient';

export const CLOUDINARY_CLOUD_NAME = 'myh5lrg3';
export const CLOUDINARY_DEFAULT_FOLDER = 'ecc_students';
export const MAX_PHOTO_SIZE_BYTES = 5 * 1024 * 1024; // 5MB
export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/**
 * Validates a file before upload
 */
export const validateStudentPhotoFile = (file) => {
  if (!file) {
    return { valid: false, error: 'No file selected' };
  }
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return { valid: false, error: 'Only JPG, PNG, and WebP image formats are supported.' };
  }
  if (file.size > MAX_PHOTO_SIZE_BYTES) {
    return { valid: false, error: 'Image size exceeds the 5MB limit. Please choose a smaller image.' };
  }
  return { valid: true, error: null };
};

/**
 * Safely extracts the upload signature payload from wrapped or unwrapped API responses
 */
const extractSignaturePayload = (res) => {
  if (!res) return null;
  // Case A: Unwrapped apiClient response: { success: true, data: { signature, apiKey, ... } }
  if (res.success && res.data && typeof res.data === 'object' && res.data.signature) {
    return res.data;
  }
  // Case B: Raw Axios response: { data: { success: true, data: { signature, apiKey, ... } } }
  if (res.data?.success && res.data.data && typeof res.data.data === 'object' && res.data.data.signature) {
    return res.data.data;
  }
  // Case C: Direct payload: { signature, apiKey, timestamp, ... }
  if (res.signature && (res.apiKey || res.api_key)) {
    return res;
  }
  // Case D: { data: { signature, apiKey, timestamp, ... } }
  if (res.data?.signature && (res.data?.apiKey || res.data?.api_key)) {
    return res.data;
  }
  return null;
};

/**
 * Requests signed upload authorization from the backend.
 * Tries POST and GET across supported endpoints (/students.php?action=upload-signature and /cloudinary/sign.php).
 */
export const getCloudinaryUploadSignature = async () => {
  const attempts = [
    { method: 'post', url: '/students.php?action=upload-signature' },
    { method: 'get', url: '/students.php?action=upload-signature' },
    { method: 'post', url: '/cloudinary/sign.php' },
    { method: 'get', url: '/cloudinary/sign.php' },
  ];

  let lastError = null;

  for (const attempt of attempts) {
    try {
      const res = attempt.method === 'post'
        ? await apiClient.post(attempt.url)
        : await apiClient.get(attempt.url);

      const payload = extractSignaturePayload(res);
      if (payload) {
        return payload;
      }
      if (res?.error) {
        lastError = new Error(res.error);
      }
    } catch (err) {
      const errorMsg = err?.response?.data?.error || err?.response?.data?.message || err?.message;
      lastError = new Error(errorMsg);
      // If the backend explicitly returned a 400 Bad Request (e.g. unconfigured credentials) or 403 Forbidden, stop immediately and report it
      if (err?.response?.status === 400 || err?.response?.status === 403) {
        throw lastError;
      }
    }
  }

  throw lastError || new Error('Unable to obtain signed authorization from the server.');
};

/**
 * Uploads a student profile photo directly to Cloudinary
 * 
 * @param {File} file - The image file from the input
 * @param {Function} [onProgress] - Optional progress callback receiving (0-100)
 * @returns {Promise<{ url: string, publicId: string, width: number, height: number, format: string }>}
 */
export const uploadStudentPhoto = async (file, onProgress = null) => {
  // 1. Client-side validation
  const validation = validateStudentPhotoFile(file);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  // 2. Fetch signed authorization
  const auth = await getCloudinaryUploadSignature();
  const cloudName = auth.cloudName || auth.cloud_name || CLOUDINARY_CLOUD_NAME;
  const apiKey = auth.apiKey || auth.api_key;
  const timestamp = auth.timestamp;
  const signature = auth.signature;
  const folder = auth.folder || CLOUDINARY_DEFAULT_FOLDER;
  const tags = auth.tags;
  const transformation = auth.transformation;
  const uploadUrl = auth.uploadUrl || auth.upload_url || `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`;

  if (!apiKey || !signature || !timestamp) {
    throw new Error('Incomplete upload authorization received from backend.');
  }

  // 3. Assemble multipart payload matching the signed parameters
  const formData = new FormData();
  formData.append('file', file);
  formData.append('api_key', String(apiKey));
  formData.append('timestamp', String(timestamp));
  formData.append('signature', String(signature));
  if (folder) {
    formData.append('folder', String(folder));
  }
  if (tags) {
    formData.append('tags', String(tags));
  }
  if (transformation) {
    formData.append('transformation', String(transformation));
  }

  // 4. Direct HTTPS POST to Cloudinary without internal application auth headers
  // Note: Do not hardcode Content-Type header so the browser/Axios automatically appends the multipart boundary delimiter
  const response = await axios.post(uploadUrl, formData, {
    onUploadProgress: (progressEvent) => {
      if (onProgress && progressEvent.total) {
        const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
        onProgress(Math.min(100, Math.max(0, percent)));
      }
    }
  });

  const data = response.data;
  const secureUrl = data?.secure_url || data?.url;
  if (!secureUrl) {
    throw new Error('Cloudinary did not return a secure URL for the uploaded photo.');
  }

  return {
    url: secureUrl,
    publicId: data?.public_id,
    width: data?.width,
    height: data?.height,
    format: data?.format
  };
};
