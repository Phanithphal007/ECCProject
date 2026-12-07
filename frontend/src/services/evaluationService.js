import { apiClient } from './apiClient';

export const evaluationService = {
  async getEvaluations(studentId = null) {
    const endpoint = studentId
      ? `/evaluations/list.php?studentId=${encodeURIComponent(studentId)}`
      : '/evaluations/list.php';
    return apiClient.request({
      endpoint,
      method: 'GET'
    });
  },

  async getEvaluationById(evaluationId) {
    return apiClient.request({
      endpoint: `/evaluations/detail.php?id=${encodeURIComponent(evaluationId)}`,
      method: 'GET'
    });
  }
};
