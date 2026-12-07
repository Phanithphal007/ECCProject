import { apiClient } from './apiClient';

export const parentService = {
  async getParentProfile(parentId = null) {
    const endpoint = parentId ? `/portal.php?action=parent&id=${encodeURIComponent(parentId)}` : '/portal.php?action=parent';
    const res = await apiClient.request({ endpoint, method: 'GET' });
    return res?.data?.parent || res?.parent || null;
  },

  async getChildren(parentId = null) {
    const endpoint = parentId ? `/portal.php?action=parent&id=${encodeURIComponent(parentId)}` : '/portal.php?action=parent';
    const res = await apiClient.request({ endpoint, method: 'GET' });
    return res?.data?.students || res?.students || [];
  },

  async getChildDetails(childId) {
    const res = await apiClient.request({
      endpoint: `/portal.php?action=student&studentId=${encodeURIComponent(childId)}`,
      method: 'GET'
    });
    return res?.data || res;
  },

  async getParentDashboard(parentId = null) {
    const endpoint = parentId ? `/portal.php?action=parent&id=${encodeURIComponent(parentId)}` : '/portal.php?action=parent';
    return apiClient.request({
      endpoint,
      method: 'GET'
    });
  }
};
