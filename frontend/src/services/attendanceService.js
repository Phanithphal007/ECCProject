import { apiClient } from './apiClient';
import {
  evaluateAttendanceStatus,
  hasAttendanceRecord as checkHasRecord,
  getExistingAttendanceRecord,
  getUniqueAttendanceKey,
  getCambodiaTime
} from '../utils/attendanceSchedule';

export const attendanceService = {
  /**
   * Get attendance for a single student (supports optional class filter)
   */
  async getAttendance(studentId = 'STU-1020', classId = null) {
    const classParam = classId ? `&class_id=${encodeURIComponent(classId)}` : '';
    return apiClient.request({
      endpoint: `/attendance.php?action=student&student_id=${encodeURIComponent(studentId)}${classParam}`,
      method: 'GET'
    });
  },

  async getStudentAttendance(studentId, classId = null) {
    return this.getAttendance(studentId, classId);
  },

  /**
   * Get attendance records or structured session for a specific class (optional date filter)
   */
  async getClassAttendance(classId, date = null) {
    const dateParam = date ? `&date=${encodeURIComponent(date)}` : '';
    return apiClient.request({
      endpoint: `/attendance.php?class_id=${encodeURIComponent(classId)}${dateParam}`,
      method: 'GET'
    });
  },

  /**
   * Check whether an attendance record already exists for class on date
   */
  async hasAttendanceRecord(classId, date = null, attendanceRecords = []) {
    const targetDate = date || getCambodiaTime().dateString;
    return checkHasRecord(classId, targetDate, attendanceRecords);
  },

  /**
   * Evaluates if attendance can currently be tracked based on schedule & Cambodia time
   */
  async canTrackAttendance(classObj, date = null, currentTime = null, attendanceRecords = []) {
    if (!classObj) return { canTrack: false, reason: 'Class not found', status: 'INVALID_CLASS' };

    const evaluation = evaluateAttendanceStatus(classObj, date, currentTime, attendanceRecords);
    return {
      canTrack: evaluation.canTrack,
      canEdit: evaluation.canEdit,
      status: evaluation.status,
      reason: evaluation.message,
      isLocked: evaluation.isLocked,
      evaluation
    };
  },

  /**
   * Evaluates the complete attendance status for a class on a date
   */
  async getAttendanceStatus(classObj, date = null, currentTime = null, attendanceRecords = []) {
    if (!classObj) return null;
    return evaluateAttendanceStatus(classObj, date, currentTime, attendanceRecords);
  },

  /**
   * Save attendance records for a class on a specific date with duplicate prevention.
   */
  async saveClassAttendance(classId, date, records, recordedBy = 'Teacher Sophea', options = {}) {
    return apiClient.request({
      endpoint: '/attendance.php',
      method: 'POST',
      data: {
        class_id: classId,
        attendance_date: date,
        records: records.map((r) => ({
          student_id: r.studentId || r.id,
          status: r.status || r.attendanceStatus || 'Present',
          remarks: r.remarks || ''
        })),
        recorded_by: recordedBy,
        admin_override: options.admin_override || options.adminOverride || false,
        override_reason: options.override_reason || options.overrideReason || ''
      }
    });
  },

  /**
   * Save batch attendance payload directly to MySQL
   */
  async saveBatch(payload) {
    return apiClient.request({
      endpoint: '/attendance.php',
      method: 'POST',
      data: payload
    });
  },

  /**
   * Update existing attendance record preserving original record/session ID
   */
  async updateClassAttendance(recordIdOrKey, records, updatedBy = 'Teacher Sophea') {
    return apiClient.request({
      endpoint: '/attendance.php',
      method: 'PUT',
      data: {
        record_id: recordIdOrKey,
        records: records.map((r) => ({
          student_id: r.studentId || r.id,
          status: r.status || r.attendanceStatus || 'Present',
          remarks: r.remarks || ''
        })),
        updated_by: updatedBy
      }
    });
  }
};
