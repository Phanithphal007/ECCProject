import { apiClient } from './apiClient';

export const teacherService = {
  async getTeachers() {
    const res = await apiClient.request({
      endpoint: '/teachers/list.php',
      method: 'GET'
    });
    return Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
  },

  async getTeacherById(teacherId) {
    const res = await apiClient.request({
      endpoint: `/teachers/detail.php?id=${encodeURIComponent(teacherId)}`,
      method: 'GET'
    });
    return (res?.data && typeof res.data === 'object' && !Array.isArray(res.data)) ? res.data : res;
  }
};
