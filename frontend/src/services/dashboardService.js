import { apiClient } from './apiClient';

export const dashboardService = {
  async getAdminStats() {
    return apiClient.request({
      endpoint: '/dashboard.php',
      method: 'GET'
    });
  }
};
