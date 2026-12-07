import { apiClient } from './apiClient';

export const courseService = {
  /**
   * Get all English Courses with prices
   */
  async getCourses() {
    const res = await apiClient.request({
      endpoint: '/courses/list.php',
      method: 'GET'
    });
    return Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
  },

  /**
   * Get Course by ID or Slug
   */
  async getCourseById(idOrSlug) {
    const res = await apiClient.request({
      endpoint: `/courses/detail.php?id=${encodeURIComponent(idOrSlug)}`,
      method: 'GET'
    });
    return (res?.data && typeof res.data === 'object' && !Array.isArray(res.data)) ? res.data : res;
  },

  /**
   * Get Featured Courses for Home Landing Page
   */
  async getFeaturedCourses() {
    const res = await apiClient.request({
      endpoint: '/courses/featured.php',
      method: 'GET'
    });
    return Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
  },

  /**
   * Submit an Enrollment Inquiry for a Course
   */
  async submitEnrollmentInquiry(inquiryData) {
    const res = await apiClient.request({
      endpoint: '/courses/inquiry.php',
      method: 'POST',
      data: inquiryData
    });

    if (res?.data && typeof res.data === 'object' && res.data.success !== undefined) {
      return res.data;
    }
    return res;
  }
};
