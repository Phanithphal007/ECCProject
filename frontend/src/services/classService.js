import { apiClient } from './apiClient';

export const classService = {
  /**
   * Get next unique auto-generated class code (CLS-001, CLS-002, ...)
   */
  async getNextCode() {
    return apiClient.request({
      endpoint: '/classes.php?action=next-code',
      method: 'GET'
    });
  },

  /**
   * Get all classes
   */
  async getClasses() {
    return apiClient.request({
      endpoint: '/classes.php',
      method: 'GET'
    });
  },

  /**
   * Get a class by its ID
   */
  async getClassById(classId) {
    return apiClient.request({
      endpoint: `/classes.php?id=${encodeURIComponent(classId)}`,
      method: 'GET'
    });
  },

  /**
   * Get all students enrolled in a specific class
   */
  async getClassStudents(classId) {
    return apiClient.request({
      endpoint: `/enrollments.php?class_id=${encodeURIComponent(classId)}`,
      method: 'GET'
    });
  },

  /**
   * Enroll students into a class
   */
  async enrollStudents(classId, studentIds) {
    return apiClient.request({
      endpoint: '/enrollments.php',
      method: 'POST',
      data: { class_id: classId, student_ids: studentIds }
    });
  },

  /**
   * Remove a student from a class
   */
  async removeStudent(classId, studentId) {
    return apiClient.request({
      endpoint: `/enrollments.php?class_id=${encodeURIComponent(classId)}&student_id=${encodeURIComponent(studentId)}`,
      method: 'DELETE'
    });
  },

  /**
   * Delete or archive a class
   */
  async deleteClass(classId) {
    return apiClient.request({
      endpoint: `/classes.php?id=${encodeURIComponent(classId)}`,
      method: 'DELETE'
    });
  }
};
