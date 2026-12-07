import { apiClient } from './apiClient';

export const studentService = {
  async getStudentProfile(studentId = null) {
    const endpoint = studentId
      ? `/portal.php?action=student&studentId=${encodeURIComponent(studentId)}`
      : '/portal.php?action=student';
    const res = await apiClient.request({ endpoint, method: 'GET' });
    return res?.data?.profile || res?.profile || null;
  },

  async getStudentDashboard(studentId = null) {
    const endpoint = studentId
      ? `/portal.php?action=student&studentId=${encodeURIComponent(studentId)}`
      : '/portal.php?action=student';
    const res = await apiClient.request({ endpoint, method: 'GET' });
    const data = res?.data || res || {};
    return {
      student: data.profile || null,
      enrolledClasses: data.classes || [],
      attendanceRate: data.profile?.attendanceRate || 100,
      pendingHomeworkCount: Array.isArray(data.homework) ? data.homework.filter((h) => h.status === 'Pending').length : 0,
      pendingHomework: Array.isArray(data.homework) ? data.homework : [],
      recentScore: data.recentScore || (data.scores?.[0] ? `${data.scores[0].obtainedScore || 0}/${data.scores[0].maxScore || 100}` : 'N/A'),
      announcements: data.announcements || []
    };
  },

  async getStudentClasses(studentId = null) {
    const endpoint = studentId
      ? `/portal.php?action=student&studentId=${encodeURIComponent(studentId)}`
      : '/portal.php?action=student';
    const res = await apiClient.request({ endpoint, method: 'GET' });
    return res?.data?.classes || res?.classes || [];
  },

  async getStudentTimetable(studentId = null) {
    const endpoint = studentId
      ? `/portal.php?action=student&studentId=${encodeURIComponent(studentId)}`
      : '/portal.php?action=student';
    const res = await apiClient.request({ endpoint, method: 'GET' });
    return res?.data?.classes || res?.classes || [];
  }
};
