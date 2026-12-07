import { apiClient } from './apiClient';

export const homeworkService = {
  async getHomework(studentId = null) {
    const endpoint = studentId
      ? `/homework/list.php?studentId=${encodeURIComponent(studentId)}`
      : '/homework/list.php';
    return apiClient.request({
      endpoint,
      method: 'GET'
    });
  },

  async submitHomework(submissionData) {
    return apiClient.request({
      endpoint: '/homework/submit.php',
      method: 'POST',
      data: submissionData
    });
  }
};
