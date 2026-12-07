import { apiClient } from './apiClient';

const STORAGE_KEY_USER = 'ecc_auth_user';
const STORAGE_KEY_TOKEN = 'ecc_auth_token';

export const authService = {
  /**
   * Login with email/phone & password
   */
  async login(credentials) {
    const res = await apiClient.request({
      endpoint: '/auth/login.php',
      method: 'POST',
      data: credentials
    });

    const user = res?.data?.user || res?.user;
    const token = res?.data?.token || res?.token;
    if (res && res.success && user) {
      if (token) localStorage.setItem(STORAGE_KEY_TOKEN, token);
      localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(user));
      localStorage.setItem('edumanage-role', user.role);
      return {
        success: true,
        user,
        token,
        message: res.message || res?.data?.message || `Welcome back, ${user.name}!`
      };
    }

    throw new Error(res?.error || res?.message || 'Login failed.');
  },

  /**
   * Fast Demo Login for quick testing each role
   */
  async demoLogin(targetRole) {
    const res = await apiClient.request({
      endpoint: '/auth/demo-login.php',
      method: 'POST',
      data: { role: targetRole }
    });

    const user = res?.data?.user || res?.user;
    const token = res?.data?.token || res?.token;
    if (res && res.success && user) {
      if (token) localStorage.setItem(STORAGE_KEY_TOKEN, token);
      localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(user));
      localStorage.setItem('edumanage-role', user.role);
      return {
        success: true,
        user,
        token,
        message: res.message || res?.data?.message || `Logged in as ${user.roleLabel || user.role} (${user.name})`
      };
    }

    throw new Error(res?.error || res?.message || 'Demo login failed.');
  },

  /**
   * Public Registration (strictly allows Parent or General User only)
   */
  async register(registrationData) {
    const { role } = registrationData;

    // Safety rule: Public registration must NOT allow users to register as Admin or Student
    if (role === 'admin' || role === 'student') {
      throw new Error('Administrative and Student accounts cannot be created via public registration.');
    }

    const res = await apiClient.request({
      endpoint: '/auth/register.php',
      method: 'POST',
      data: registrationData
    });

    const user = res?.data?.user || res?.user;
    const token = res?.data?.token || res?.token;
    if (res && res.success && user) {
      if (token) localStorage.setItem(STORAGE_KEY_TOKEN, token);
      localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(user));
      localStorage.setItem('edumanage-role', user.role);
      return {
        success: true,
        user,
        token,
        message: res.message || res?.data?.message || 'Account registered successfully.'
      };
    }

    throw new Error(res?.error || res?.message || 'Registration failed.');
  },

  /**
   * Verify and restore active user session from backend
   */
  async getMe() {
    const token = localStorage.getItem(STORAGE_KEY_TOKEN);
    if (!token) {
      this.clearSession();
      return null;
    }

    try {
      const res = await apiClient.request({
        endpoint: '/auth/me.php',
        method: 'GET'
      });

      const user = res?.data?.user || res?.user;
      if (res && res.success && user) {
        localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(user));
        localStorage.setItem('edumanage-role', user.role);
        return user;
      }

      this.clearSession();
      return null;
    } catch {
      this.clearSession();
      return null;
    }
  },

  /**
   * Forgot Password request
   */
  async forgotPassword(email) {
    return apiClient.request({
      endpoint: '/auth/forgot-password.php',
      method: 'POST',
      data: { email }
    });
  },

  /**
   * Verify OTP
   */
  async verifyOtp(email, otp) {
    return apiClient.request({
      endpoint: '/auth/verify-otp.php',
      method: 'POST',
      data: { email, otp }
    });
  },

  /**
   * Reset Password with verified resetToken
   */
  async resetPassword(email, newPassword, resetToken = '') {
    return apiClient.request({
      endpoint: '/auth/reset-password.php',
      method: 'POST',
      data: { email, newPassword, resetToken }
    });
  },

  /**
   * Get currently cached user from localStorage
   */
  getCurrentUser() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_USER);
      if (stored) return JSON.parse(stored);
    } catch {
      // fallback
    }
    return null;
  },

  /**
   * Clear local session storage
   */
  clearSession() {
    localStorage.removeItem(STORAGE_KEY_USER);
    localStorage.removeItem(STORAGE_KEY_TOKEN);
    localStorage.removeItem('edumanage-role');
  },

  /**
   * Destroy user session and revoke token on backend
   */
  async logout() {
    try {
      await apiClient.request({
        endpoint: '/auth/logout.php',
        method: 'POST'
      });
    } catch {
      // Ignore network errors on logout
    } finally {
      this.clearSession();
    }
  }
};
