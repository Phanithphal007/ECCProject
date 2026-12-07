import { apiClient } from './apiClient.js';

export const subjectService = {
  /**
   * Get all English subjects
   */
  async getSubjects() {
    return apiClient.request({
      endpoint: '/subjects.php',
      method: 'GET'
    });
  },

  /**
   * Get subject by ID
   */
  async getSubjectById(subjectId) {
    return apiClient.request({
      endpoint: `/subjects.php?id=${encodeURIComponent(subjectId)}`,
      method: 'GET'
    });
  },

  /**
   * Get next auto-generated subject code from backend API
   */
  async getNextCode() {
    return apiClient.request({
      endpoint: '/subjects.php?action=next-code',
      method: 'GET'
    });
  },

  /**
   * Create a new subject with duplicate code validation
   */
  async createSubject(subjectData) {
    return apiClient.request({
      endpoint: '/subjects.php',
      method: 'POST',
      data: subjectData
    });
  },

  /**
   * Update an existing subject with duplicate code validation
   */
  async updateSubject(subjectId, updatedData) {
    return apiClient.request({
      endpoint: `/subjects.php?id=${encodeURIComponent(subjectId)}`,
      method: 'PUT',
      data: { id: subjectId, ...updatedData }
    });
  },

  /**
   * Archive subject (changes status to Archived)
   */
  async archiveSubject(subjectId) {
    return apiClient.request({
      endpoint: `/subjects.php?id=${encodeURIComponent(subjectId)}`,
      method: 'PUT',
      data: { id: subjectId, status: 'Archived' }
    });
  },

  /**
   * Delete subject only if no associated classes exist
   */
  async deleteSubject(subjectId) {
    return apiClient.request({
      endpoint: `/subjects.php?id=${encodeURIComponent(subjectId)}`,
      method: 'DELETE'
    });
  },

  /**
   * Get all classes associated with a specific subject
   */
  async getSubjectClasses(subjectId) {
    return apiClient.request({
      endpoint: `/classes.php?subject_id=${encodeURIComponent(subjectId)}`,
      method: 'GET'
    });
  }
};
