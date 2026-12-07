import { apiClient } from './apiClient';

export const paymentService = {
  async getPaymentHistory(studentId = null) {
    const endpoint = studentId
      ? `/payments.php?student_id=${encodeURIComponent(studentId)}`
      : '/payments.php?action=transactions';
    return apiClient.request({
      endpoint,
      method: 'GET'
    });
  },

  async getTuitionFees(studentId = null) {
    const endpoint = studentId
      ? `/payments.php?student_id=${encodeURIComponent(studentId)}`
      : '/payments.php';
    return apiClient.request({
      endpoint,
      method: 'GET'
    });
  },

  async recordPayment(paymentData) {
    return apiClient.request({
      endpoint: '/payments.php',
      method: 'POST',
      data: paymentData
    });
  }
};
