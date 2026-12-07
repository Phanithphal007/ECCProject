import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppContext } from './context';
import { useAuth } from './AuthContext';
import { 
  apiClient,
  AttendanceService, 
  StudentService, 
  EnrollmentService, 
  ScheduleService, 
  SubjectService, 
  ClassService,
  PortalService
} from '../services/api';
import { authService } from '../services/authService';
import { generateProposedStudentId, generateSixDigitStudentId, getOfficialStudentId } from '../utils/studentId';
import { subjectService } from '../services/subjectService';
import { detectScheduleConflict } from '../utils/scheduleUtils';

let toastCounter = 1000;
let studentCounter = 9000;
let classCounter = 500;
let subjectCounter = 100;
let availabilityCounter = 200;
let scheduleCounter = 200;

const getInitialRouteState = () => {
  if (typeof window === 'undefined') return { tab: 'dashboard', classId: 'CLS-G1-ALP' };
  const path = window.location.pathname;
  const matchClassAttendance = path.match(/\/admin\/classes\/([^/]+)\/attendance/);
  if (matchClassAttendance) {
    return { tab: 'class-attendance', classId: matchClassAttendance[1] };
  }
  const matchClassStudents = path.match(/\/admin\/classes\/([^/]+)\/students/);
  if (matchClassStudents) {
    return { tab: 'class-students', classId: matchClassStudents[1] };
  }
  if (path.includes('/admin/subjects') || path.includes('/subjects')) {
    return { tab: 'subjects', classId: 'CLS-G1-ALP' };
  }
  if (path.includes('/admin/schedules') || path.includes('/teacher-schedules')) {
    return { tab: 'teacher-schedules', classId: 'CLS-G1-ALP' };
  }
  if (path.includes('/admin/classes') || path.includes('/classes')) {
    return { tab: 'classes', classId: 'CLS-G1-ALP' };
  }
  return { tab: 'dashboard', classId: 'CLS-G1-ALP' };
};

export const AppProvider = ({ children }) => {
  const navigate = useNavigate();
  const { user: authContextUser, isAuthenticated } = useAuth();
  const initialRoute = getInitialRouteState();
  const [activeTab, setActiveTabState] = useState(initialRoute.tab);
  const [selectedClassId, setSelectedClassId] = useState(initialRoute.classId);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  
  // Data states directly loaded from MySQL
  const [students, setStudents] = useState([]);
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [studentsError, setStudentsError] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [classes, setClasses] = useState([]);
  const [attendanceRecords, setAttendanceRecords] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [teacherAvailability, setTeacherAvailability] = useState([]);
  const [teacherSchedules, setTeacherSchedules] = useState([]);
  const [teachingPeriods, setTeachingPeriods] = useState([]);
  const [periodTeachers, setPeriodTeachers] = useState([]);
  const [scheduleFilterTeacherId, setScheduleFilterTeacherId] = useState('ALL');
  const [notifications, setNotifications] = useState([]);
  const [invoices, setInvoices] = useState([]);
  
  // Interactive modal states
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [isAddStudentOpen, setIsAddStudentOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  
  // Toasts
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback((toast) => {
    toastCounter += 1;
    const id = `toast-${toastCounter}`;
    const newToast = { id, type: 'info', duration: 4000, ...toast };
    setToasts((prev) => [...prev, newToast]);

    setTimeout(() => {
      removeToast(id);
    }, newToast.duration || 4000);
  }, [removeToast]);

  // Role-based portal states (admin | parent | student)
  const [userRole, setUserRole] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('edumanage-role') || 'admin';
    }
    return 'admin';
  });

  const [parentSelectedChildId, setParentSelectedChildId] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('edumanage-parent-child') || 'STU-1020';
    }
    return 'STU-1020';
  });

  const getStoredUser = () => {
    try {
      const stored = localStorage.getItem('ecc_auth_user');
      if (stored) return JSON.parse(stored);
    } catch {}
    return null;
  };
  const activeAuthUser = authContextUser || getStoredUser();

  useEffect(() => {
    if (!authContextUser?.role) return;
    const mappedRole = (authContextUser.role === 'admin' || authContextUser.role === 'teacher')
      ? 'admin'
      : authContextUser.role;
    setUserRole(mappedRole);
  }, [authContextUser?.role]);

  const portalUsers = {
    admin: activeAuthUser?.role === 'admin' ? activeAuthUser : {
      id: 'USR-ADMIN-01',
      name: 'Sophea Heng',
      role: 'admin',
      title: 'Academic Director / Administrator'
    },
    parent: activeAuthUser?.role === 'parent' ? activeAuthUser : {
      id: 'USR-PARENT-01',
      name: 'Kalyan Meas',
      role: 'parent',
      title: 'Parent / Guardian',
      linkedChildrenIds: ['STU-1020', 'STU-1021']
    },
    student: activeAuthUser?.role === 'student' ? activeAuthUser : {
      id: 'STU-1020',
      studentId: '201020',
      name: 'Dara Sok',
      role: 'student',
      title: 'Grade 5 Primary Student'
    }
  };

  const [announcements, setAnnouncements] = useState([]);
  const [portalHomework, setPortalHomework] = useState([]);

  const switchRole = useCallback((newRole) => {
    setUserRole(newRole);
    if (typeof window !== 'undefined') {
      localStorage.setItem('edumanage-role', newRole);
    }
    if (newRole === 'admin') {
      setActiveTabState('dashboard');
    } else if (newRole === 'parent') {
      setActiveTabState('parent-overview');
    } else if (newRole === 'student') {
      setActiveTabState('student-overview');
    }
  }, []);

  const setParentChild = useCallback((childId) => {
    setParentSelectedChildId(childId);
    if (typeof window !== 'undefined') {
      localStorage.setItem('edumanage-parent-child', childId);
    }
  }, []);

  const submitStudentHomework = useCallback(async (homeworkId, submissionData) => {
    // 1. Optimistic UI update
    setPortalHomework((prev) =>
      prev.map((hw) => {
        if (hw.id === homeworkId) {
          return {
            ...hw,
            status: 'Submitted',
            submissionStatus: 'Submitted',
            submittedAt: new Date().toISOString(),
            submissionText: submissionData?.text || 'Submitted online',
            submissionFileName: submissionData?.fileName || 'assignment_submission.pdf'
          };
        }
        return hw;
      })
    );

    // 2. Persist to real MySQL database
    try {
      const resolvedSid = activeAuthUser?.studentId || activeAuthUser?.student_id || 'STU-1020';
      const res = await PortalService.submitHomework({
        homeworkId,
        studentId: resolvedSid,
        notes: submissionData?.text || 'Submitted online',
        fileName: submissionData?.fileName || 'assignment_submission.pdf'
      });
      addToast({
        type: 'success',
        title: 'Assignment Submitted & Saved',
        message: 'Your work has been submitted to your teacher and saved in the database.'
      });
      return res;
    } catch (err) {
      console.error('Homework submission API error:', err);
      addToast({
        type: 'error',
        title: 'Submission Failed',
        message: err?.response?.data?.error || err?.message || 'Could not save homework submission to server.'
      });
      throw err;
    }
  }, [addToast, activeAuthUser?.studentId, activeAuthUser?.student_id]);


  // Global keyboard shortcut for Command Palette (Ctrl+K / Cmd+K)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const markNotificationRead = (id) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, unread: false } : n))
    );
  };

  const markAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
    addToast({
      type: 'success',
      title: 'Notifications Cleared',
      message: 'All notifications marked as read'
    });
  };

  const refreshStudents = useCallback(async () => {
    setStudentsLoading(true);
    setStudentsError(null);
    try {
      const res = await StudentService.getAll();
      if (res && res.success === false) {
        throw new Error(res.error || 'Failed to load students from server.');
      }
      const list = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
      setStudents(list);
      return list;
    } catch (err) {
      const msg = err?.response?.data?.error || err?.message || 'Unable to load student records from the server.';
      console.warn('Could not refresh students from MySQL:', err);
      setStudentsError(msg);
      return [];
    } finally {
      setStudentsLoading(false);
    }
  }, []);

  const updateStudentScore = useCallback((studentId, scoreData) => {
    if (!studentId || !scoreData) return;
    setStudents((prev) =>
      prev.map((s) => {
        if (s.id === studentId || s.studentId === studentId) {
          const isComplete = Boolean(scoreData.isComplete || scoreData.status === 'Evaluated' || (scoreData.totalScore !== null && scoreData.totalScore !== undefined && scoreData.grade));
          const totalObtained = isComplete ? Number(scoreData.totalScore ?? scoreData.totalObtained ?? scoreData.metrics?.totalObtained ?? 0) : null;
          const totalMax = Number(scoreData.maxScore ?? scoreData.totalMax ?? scoreData.metrics?.totalMax ?? 100);
          const percentage = (isComplete && totalMax > 0) ? Number(((totalObtained / totalMax) * 100).toFixed(2)) : null;
          let grade = isComplete ? (scoreData.grade || scoreData.metrics?.grade) : null;
          if (isComplete && (!grade || grade === '-')) {
            if (percentage >= 90) grade = 'A';
            else if (percentage >= 80) grade = 'B';
            else if (percentage >= 70) grade = 'C';
            else if (percentage >= 60) grade = 'D';
            else grade = 'F';
          }
          const hasAnyEntered = Boolean(scoreData.hasAnyEntered || scoreData.metrics?.hasAnyEntered);
          const status = scoreData.status || (isComplete ? 'Evaluated' : (hasAnyEntered ? 'Incomplete' : 'Pending'));
          const scoreText = isComplete ? `${totalObtained}/${totalMax}` : (status === 'Incomplete' ? 'Incomplete' : 'Not Recorded');

          const scoreSummary = {
            hasScore: isComplete,
            isComplete,
            scoreId: scoreData.id,
            classId: scoreData.classId || s.classId,
            periodId: scoreData.periodId,
            periodName: scoreData.periodName,
            totalObtained,
            totalMax,
            percentage,
            grade,
            status,
            scoreText
          };

          return {
            ...s,
            scoreSummary,
            evaluationStatus: status,
            scoreText,
            scoreGrade: grade,
            scorePercentage: percentage
          };
        }
        return s;
      })
    );
  }, []);

  const addStudent = (studentData) => {
    studentCounter += 1;
    const numericCode = studentData.studentId || generateProposedStudentId(students);
    const newId = `STU-${numericCode}`;
    const student = {
      id: newId,
      studentId: numericCode,
      studentCode: numericCode,
      student_code: numericCode,
      status: 'Active',
      joinDate: '2026-11-03',
      attendanceRate: 100,
      tuitionStatus: 'Paid',
      avatar: studentData.avatar || null,
      ...studentData
    };
    setStudents((prev) => [student, ...prev]);
    setIsAddStudentOpen(false);
    addToast({
      type: 'success',
      title: 'Student Registered',
      message: `${student.name} enrolled into ${student.grade}.`
    });
  };

  const syncStudentPaymentStatus = useCallback((studentId, paymentStatus) => {
    if (!studentId || !paymentStatus) return;
    setStudents((prev) =>
      prev.map((s) =>
        s.id === studentId || s.studentId === studentId
          ? { ...s, paymentStatus, tuitionStatus: paymentStatus }
          : s
      )
    );
  }, []);

  const updateStudentStatus = (id, newStatus) => {
    setStudents((prev) =>
      prev.map((s) => (s.id === id ? { ...s, status: newStatus } : s))
    );
    addToast({
      type: 'info',
      title: 'Status Updated',
      message: `Student status changed to ${newStatus}`
    });
  };

  const updateStudent = (id, studentData) => {
    const paymentStatus = studentData.paymentStatus || studentData.tuitionStatus;
    const normalizedData = {
      ...studentData,
      ...(paymentStatus ? { tuitionStatus: paymentStatus, paymentStatus } : {})
    };
    setStudents((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...normalizedData } : s))
    );
    try {
      StudentService.update(id, normalizedData).catch(() => {});
    } catch {
      // offline fallback
    }
    addToast({
      type: 'success',
      title: 'Student Updated',
      message: 'Student details have been saved.'
    });
  };

  const registerAndEnrollStudent = async (studentData, classId) => {
    const numericCode = studentData.studentId || studentData.studentCode || generateProposedStudentId(students);
    const newId = studentData.id || `STU-${numericCode}`;
    const resolvedPayment = studentData.paymentStatus || studentData.tuitionStatus || 'Unpaid';
    
    let createdStudent = {
      id: newId,
      studentId: numericCode,
      studentCode: numericCode,
      student_code: numericCode,
      status: studentData.status || 'Active',
      joinDate: studentData.joinDate || new Date().toISOString().slice(0, 10),
      attendanceRate: 100,
      tuitionStatus: resolvedPayment,
      paymentStatus: resolvedPayment,
      avatar: studentData.avatar || null,
      ...studentData
    };

    try {
      const res = await StudentService.create({
        ...createdStudent,
        id: newId,
        studentId: numericCode,
        classId,
        tuitionStatus: resolvedPayment,
        paymentStatus: resolvedPayment
      });
      if (res && res.data) {
        createdStudent = { ...createdStudent, ...res.data };
      }
    } catch (err) {
      console.warn('Student creation API error:', err);
      addToast({
        type: 'error',
        title: 'Registration Error',
        message: err.response?.data?.error || err.message || 'Server registration failed.'
      });
      throw err;
    }

    setStudents((prev) => [createdStudent, ...prev.filter((s) => s.id !== createdStudent.id)]);
    // Refresh students from backend to ensure state synchronization
    refreshStudents().catch(() => {});

    if (classId) {
      setClasses((prev) =>
        prev.map((c) => {
          if (c.id !== classId) return c;
          const currentList = Array.isArray(c.enrolledStudentIds) ? c.enrolledStudentIds : [];
          if (currentList.includes(createdStudent.id)) return c;
          const combined = [...currentList, createdStudent.id];
          return {
            ...c,
            enrolledStudentIds: combined,
            enrolled: combined.length
          };
        })
      );
    }

    const confirmedOfficialId = createdStudent.student_id || createdStudent.studentId || createdStudent.studentCode || createdStudent.id;
    addToast({
      type: 'success',
      title: 'Student Registered',
      message: `${createdStudent.name} registered and enrolled successfully with official ID ${confirmedOfficialId}.`
    });

    // Refresh student list from MySQL to ensure all calculated fields (balance, enrollment, template) are synchronized
    refreshStudents().catch(() => {});

    return createdStudent;
  };

  const archiveStudent = (id) => {
    setStudents((prev) =>
      prev.map((s) => (s.id === id ? { ...s, status: 'Archived' } : s))
    );
    StudentService.archive(id).catch((err) => console.warn('Archive student API failed:', err));
    addToast({
      type: 'info',
      title: 'Student Archived',
      message: 'Student has been safely archived. Historical records are preserved.'
    });
  };

  const deleteStudent = (id) => {
    setStudents((prev) => prev.filter((s) => s.id !== id));
    // Also remove from any class enrollments
    setClasses((prev) =>
      prev.map((c) => ({
        ...c,
        enrolledStudentIds: Array.isArray(c.enrolledStudentIds)
          ? c.enrolledStudentIds.filter((sid) => sid !== id)
          : []
      }))
    );
    StudentService.delete(id).catch((err) => console.warn('Delete student API failed:', err));
    addToast({
      type: 'warning',
      title: 'Student Deleted',
      message: 'Student record has been permanently removed.'
    });
  };

  // Bulk Operations
  const bulkUpdateStudentStatus = (studentIds, newStatus) => {
    if (!studentIds || studentIds.length === 0) return;
    setStudents((prev) =>
      prev.map((s) => (studentIds.includes(s.id) ? { ...s, status: newStatus } : s))
    );
    StudentService.bulkUpdateStatus(studentIds, newStatus).catch((err) => console.warn('Bulk status API failed:', err));
    addToast({
      type: 'success',
      title: 'Bulk Status Updated',
      message: `Updated status for ${studentIds.length} student(s) to ${newStatus}.`
    });
  };

  const bulkAssignStudentClass = (studentIds, targetClass) => {
    if (!studentIds || studentIds.length === 0 || !targetClass) return;
    // Update student's className & teacher
    setStudents((prev) =>
      prev.map((s) =>
        studentIds.includes(s.id)
          ? {
              ...s,
              className: targetClass.name,
              teacher: targetClass.teacher,
              grade: targetClass.gradeLevel || s.grade
            }
          : s
      )
    );
    // Update target class enrollments
    enrollStudentsInClass(targetClass.id, studentIds);
    StudentService.bulkAssignClass(studentIds, targetClass.id).catch((err) => console.warn('Bulk assign API failed:', err));
  };

  const bulkArchiveStudents = (studentIds) => {
    if (!studentIds || studentIds.length === 0) return;
    setStudents((prev) =>
      prev.map((s) => (studentIds.includes(s.id) ? { ...s, status: 'Archived' } : s))
    );
    addToast({
      type: 'info',
      title: 'Bulk Students Archived',
      message: `Archived ${studentIds.length} student(s). Historical records are preserved.`
    });
  };

  const bulkDeleteStudents = (studentIds) => {
    if (!studentIds || studentIds.length === 0) return;
    setStudents((prev) => prev.filter((s) => !studentIds.includes(s.id)));
    setClasses((prev) =>
      prev.map((c) => ({
        ...c,
        enrolledStudentIds: Array.isArray(c.enrolledStudentIds)
          ? c.enrolledStudentIds.filter((sid) => !studentIds.includes(sid))
          : []
      }))
    );
    addToast({
      type: 'warning',
      title: 'Bulk Students Deleted',
      message: `Permanently removed ${studentIds.length} student record(s).`
    });
  };

  // Subject Management
  const addSubject = async (subjectData) => {
    let createdSubject = null;
    try {
      const res = await SubjectService.create(subjectData);
      if (res && res.data) {
        createdSubject = res.data;
      }
    } catch (err) {
      console.warn('Backend subject creation failed or offline, falling back:', err?.message);
    }

    if (!createdSubject) {
      subjectCounter += 1;
      createdSubject = {
        id: `SUB-${Date.now().toString().slice(-4)}`,
        code: subjectData.code || `ENG-${String(subjectCounter).padStart(3, '0')}`,
        status: subjectData.status || 'Active',
        skills: Array.isArray(subjectData.skills) ? subjectData.skills : [],
        grades: subjectData.grades || 'Grade 1 - 12',
        ...subjectData
      };
    }

    setSubjects((prev) => [createdSubject, ...prev.filter((s) => s.id !== createdSubject.id)]);

    addToast({
      type: 'success',
      title: 'Subject Created',
      message: `${createdSubject.name} (${createdSubject.code}) has been added successfully.`
    });
    return createdSubject;
  };

  const updateSubject = async (id, updatedData) => {
    // Preserve existing subject code strictly
    const { code: _ignoredCode, ...safeUpdateData } = updatedData;

    setSubjects((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...safeUpdateData } : s))
    );

    try {
      await SubjectService.update(id, safeUpdateData);
    } catch {
      // Local state already updated
    }

    addToast({
      type: 'info',
      title: 'Subject Updated',
      message: 'Subject details have been saved.'
    });
    return true;
  };

  // Navigation & URL Routing sync
  const setActiveTab = (tab) => {
    setActiveTabState(tab);
    if (tab === 'dashboard') {
      window.history.pushState(null, '', '/');
    } else if (tab === 'subjects') {
      window.history.pushState(null, '', '/admin/subjects');
    } else if (tab === 'classes') {
      window.history.pushState(null, '', '/admin/classes');
    } else if (tab !== 'class-students' && tab !== 'class-attendance') {
      window.history.pushState(null, '', `/admin/${tab}`);
    }
  };

  const navigateToClassStudents = (classId) => {
    setSelectedClassId(classId);
    setActiveTabState('class-students');
    window.history.pushState(null, '', `/admin/classes/${classId}/students`);
  };

  const navigateToClassAttendance = (classId) => {
    setSelectedClassId(classId);
    setActiveTabState('class-attendance');
    window.history.pushState(null, '', `/admin/classes/${classId}/attendance`);
  };

  const navigateToSubjects = () => {
    setActiveTabState('subjects');
    window.history.pushState(null, '', '/admin/subjects');
  };

  const navigateToClasses = () => {
    setActiveTabState('classes');
    window.history.pushState(null, '', '/admin/classes');
  };

  const saveClassAttendance = useCallback(async (classId, date, records, recordedBy = 'Teacher Sophea', options = {}) => {
    // 1. Send to MySQL backend API
    const res = await AttendanceService.saveBatch({
      class_id: classId,
      attendance_date: date,
      records: records.map(r => ({
        student_id: r.studentId || r.id,
        status: r.status || r.attendanceStatus || 'Present',
        remarks: r.remarks || ''
      })),
      recorded_by: recordedBy,
      admin_override: options.admin_override || options.adminOverride || false,
      override_reason: options.override_reason || options.overrideReason || ''
    });

    const isSuccess = res?.data?.success ?? res?.success;
    if (!isSuccess) {
      throw new Error(res?.data?.error || res?.error || 'Failed to save attendance in MySQL database.');
    }

    const now = new Date().toISOString().replace('T', ' ').substring(0, 19);
    const sessionId = `SESS-${classId}-${date}`;
    const attendanceKey = `${classId}_${date}`;
    
    // Strict duplicate prevention for (classId, studentId, date) in memory cache
    setAttendanceRecords((prev) => {
      const updated = [...prev];
      records.forEach((rec) => {
        const studentId = rec.studentId || rec.id;
        const status = rec.status || rec.attendanceStatus || 'Present';
        const remarks = rec.remarks || '';
        
        const existingIdx = updated.findIndex(
          (a) => (a.classId === classId || a.class_id === classId) && 
                 (a.studentId === studentId || a.student_id === studentId) && 
                 (a.date === date || a.attendance_date === date)
        );
        
        if (existingIdx >= 0) {
          updated[existingIdx] = {
            ...updated[existingIdx],
            sessionId,
            attendanceKey,
            classId,
            studentId,
            date,
            status,
            remarks,
            recordedBy,
            updatedAt: now,
          };
        } else {
          updated.push({
            id: `ATT-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            sessionId,
            attendanceKey,
            classId,
            studentId,
            date,
            status,
            remarks,
            recordedBy,
            recordedAt: now,
            updatedAt: now,
          });
        }
      });
      return updated;
    });

    // Refresh students in background so newly calculated attendance rates reflect immediately
    refreshStudents().catch(() => {});

    return res?.data || res;
  }, [refreshStudents]);

  useEffect(() => {
    const handlePopState = () => {
      const route = getInitialRouteState();
      setActiveTabState(route.tab);
      if (route.classId) setSelectedClassId(route.classId);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const deleteSubject = (id) => {
    // Check if any classes reference this subject
    const associatedClasses = classes.filter((c) => c.subjectId === id);
    if (associatedClasses.length > 0) {
      addToast({
        type: 'error',
        title: 'Cannot Delete Subject',
        message: `Subject is currently associated with ${associatedClasses.length} class(es). Please reassign or remove affected classes first.`
      });
      return false;
    }

    setSubjects((prev) => prev.filter((s) => s.id !== id));
    try {
      SubjectService.delete(id).catch(() => {});
      subjectService.deleteSubject(id);
    } catch {
      // Local state already updated
    }

    addToast({
      type: 'warning',
      title: 'Subject Deleted',
      message: 'Subject has been safely removed.'
    });
    return true;
  };

  // Teacher Management API Actions
  const addTeacher = async (teacherData) => {
    try {
      const res = await apiClient.post('/teachers.php', teacherData);
      const created = res?.data || teacherData;
      setTeachers((prev) => [created, ...prev]);
      addToast({
        type: 'success',
        title: 'Teacher Created',
        message: `Teacher ${teacherData.name} has been added.`
      });
      return created;
    } catch (err) {
      console.warn('Teacher API fallback:', err);
      setTeachers((prev) => [teacherData, ...prev]);
      return teacherData;
    }
  };

  const updateTeacher = async (id, updatedData) => {
    try {
      const res = await apiClient.put(`/teachers.php?id=${id}`, updatedData);
      const updated = res?.data || updatedData;
      setTeachers((prev) => prev.map((t) => (t.id === id ? { ...t, ...updated } : t)));
      addToast({
        type: 'success',
        title: 'Teacher Updated',
        message: 'Teacher details saved.'
      });
    } catch (err) {
      console.warn('Teacher update fallback:', err);
      setTeachers((prev) => prev.map((t) => (t.id === id ? { ...t, ...updatedData } : t)));
    }
  };

  const deleteTeacher = async (id) => {
    try {
      await apiClient.delete(`/teachers.php?id=${id}`);
      addToast({
        type: 'warning',
        title: 'Teacher Deleted',
        message: 'Teacher record removed.'
      });
    } catch (err) {
      console.warn('Teacher delete fallback:', err);
    }
    setTeachers((prev) => prev.filter((t) => t.id !== id));
  };

  // Class Management
  const addClass = async (classData) => {
    let createdFromApi = null;
    try {
      const res = await ClassService.create(classData);
      if (res && res.data) {
        createdFromApi = res.data;
      }
    } catch (e) {
      console.warn('Backend class creation API fallback:', e);
    }

    classCounter += 1;
    const finalCode = createdFromApi?.code || classData.code || `CLS-${String(classCounter).padStart(3, '0')}`;
    const finalId = createdFromApi?.id || classData.id || `CLS-${Date.now().toString().slice(-4)}`;

    const newClass = {
      enrolledStudentIds: [],
      enrolled: 0,
      presentToday: 0,
      capacity: 25,
      status: 'Active',
      academicYear: '2026-2027',
      ...classData,
      ...(createdFromApi || {}),
      code: finalCode,
      id: finalId
    };

    setClasses((prev) => [newClass, ...prev]);

    // If a valid teacher assignment is provided, automatically record the teaching schedule
    const tId = (newClass.teacherId || '').trim();
    if (tId && tId !== 'TCH-NONE') {
      const newSch = {
        id: `SCH-${newClass.id}`,
        classId: newClass.id,
        className: newClass.name,
        teacherId: tId,
        teacherName: newClass.teacher,
        periodId: newClass.periodId || '',
        days: newClass.days,
        startTime: newClass.startTime,
        endTime: newClass.endTime,
        effectiveStartDate: '2026-09-01',
        effectiveEndDate: '2027-06-30',
        academicYear: newClass.academicYear || '2026-2027',
        location: newClass.studentLocation,
        status: 'Scheduled'
      };
      setTeacherSchedules((prev) => [newSch, ...prev]);
    }

    addToast({
      type: 'success',
      title: 'Class Created',
      message: `${newClass.name} has been created successfully with code ${newClass.code}.`
    });
    return newClass;
  };

  const updateClass = (id, updatedData) => {
    // Preserve original class code permanently
    const existingClass = classes.find((c) => c.id === id);
    const safeData = {
      ...updatedData,
      code: existingClass?.code || updatedData.code
    };

    setClasses((prev) =>
      prev.map((c) => (c.id === id ? { ...c, ...safeData } : c))
    );

    try {
      ClassService.update(id, safeData).catch(() => {});
    } catch {
      // Local state already updated
    }

    // Keep teacher schedule synchronized with class changes
    setTeacherSchedules((prev) => {
      const exists = prev.some((s) => s.classId === id);
      const tId = (updatedData.teacherId || '').trim();

      if (exists) {
        return prev.map((sch) => {
          if (sch.classId === id) {
            return {
              ...sch,
              teacherId: updatedData.teacherId !== undefined ? tId : sch.teacherId,
              teacherName: updatedData.teacher !== undefined ? updatedData.teacher : sch.teacherName,
              periodId: updatedData.periodId !== undefined ? updatedData.periodId : sch.periodId,
              days: updatedData.days !== undefined ? updatedData.days : sch.days,
              startTime: updatedData.startTime !== undefined ? updatedData.startTime : sch.startTime,
              endTime: updatedData.endTime !== undefined ? updatedData.endTime : sch.endTime,
              location: updatedData.studentLocation !== undefined ? updatedData.studentLocation : sch.location,
              status: updatedData.status === 'Archived' ? 'Cancelled' : sch.status
            };
          }
          return sch;
        });
      } else if (tId && tId !== 'TCH-NONE') {
        // Create new schedule entry if not previously present
        const clsObj = classes.find((c) => c.id === id);
        const newSch = {
          id: `SCH-${id}`,
          classId: id,
          className: updatedData.name || clsObj?.name || 'Class',
          teacherId: tId,
          teacherName: updatedData.teacher || '',
          periodId: updatedData.periodId || clsObj?.periodId || '',
          days: updatedData.days || clsObj?.days || 'Monday – Friday',
          startTime: updatedData.startTime || clsObj?.startTime || '08:00 AM',
          endTime: updatedData.endTime || clsObj?.endTime || '09:30 AM',
          effectiveStartDate: '2026-09-01',
          effectiveEndDate: '2027-06-30',
          academicYear: updatedData.academicYear || clsObj?.academicYear || '2026-2027',
          location: updatedData.studentLocation || clsObj?.studentLocation || "Student's Home",
          status: 'Scheduled'
        };
        return [newSch, ...prev];
      }
      return prev;
    });

    addToast({
      type: 'info',
      title: 'Class Updated',
      message: 'Class details have been saved.'
    });
  };

  const deleteClass = (id) => {
    setClasses((prev) => prev.filter((c) => c.id !== id));
    try {
      ClassService.delete(id).catch(() => {});
    } catch {
      // Local state already updated
    }
    addToast({
      type: 'warning',
      title: 'Class Deleted',
      message: 'Class cohort has been removed.'
    });
  };

  const archiveClass = (id) => {
    setClasses((prev) =>
      prev.map((c) => (c.id === id ? { ...c, status: 'Archived' } : c))
    );
    try {
      ClassService.update(id, { status: 'Archived' }).catch(() => {});
    } catch {
      // Local state already updated
    }
    addToast({
      type: 'info',
      title: 'Class Archived',
      message: 'Class cohort has been safely moved to archives. Student records and grades are preserved.'
    });
  };

  const archiveSubject = (id) => {
    let nextStatus = 'Archived';
    setSubjects((prev) =>
      prev.map((s) => {
        if (s.id === id) {
          nextStatus = s.status === 'Archived' ? 'Active' : 'Archived';
          return { ...s, status: nextStatus };
        }
        return s;
      })
    );

    try {
      subjectService.archiveSubject(id);
    } catch {
      // Local state already updated
    }

    addToast({
      type: nextStatus === 'Archived' ? 'info' : 'success',
      title: nextStatus === 'Archived' ? 'Subject Archived' : 'Subject Restored',
      message: nextStatus === 'Archived' 
        ? 'Subject has been safely moved to archives.' 
        : 'Subject status has been restored to Active.'
    });
  };

  // Enrollment Management (with duplicate prevention & MySQL persistence)
  const enrollStudentsInClass = (classId, studentIdsToEnroll) => {
    if (!classId || !studentIdsToEnroll || studentIdsToEnroll.length === 0) return;
    
    setClasses((prev) =>
      prev.map((c) => {
        if (c.id !== classId) return c;
        const currentList = Array.isArray(c.enrolledStudentIds) ? c.enrolledStudentIds : [];
        const combined = Array.from(new Set([...currentList, ...studentIdsToEnroll]));
        return {
          ...c,
          enrolledStudentIds: combined,
          enrolled: combined.length
        };
      })
    );

    EnrollmentService.enrollStudents(classId, studentIdsToEnroll)
      .then(() => ClassService.getAll())
      .then((res) => {
        const list = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
        if (list.length > 0) setClasses(list);
      })
      .catch((err) => console.warn('Could not persist enrollment:', err));

    addToast({
      type: 'success',
      title: 'Enrollment Updated',
      message: `Enrolled ${studentIdsToEnroll.length} student(s) successfully.`
    });
  };

  const removeStudentFromClass = (classId, studentIdToRemove) => {
    setClasses((prev) =>
      prev.map((c) => {
        if (c.id !== classId) return c;
        const currentList = Array.isArray(c.enrolledStudentIds) ? c.enrolledStudentIds : [];
        const filtered = currentList.filter((id) => id !== studentIdToRemove);
        return {
          ...c,
          enrolledStudentIds: filtered,
          enrolled: filtered.length
        };
      })
    );

    EnrollmentService.removeStudent(classId, studentIdToRemove)
      .then(() => ClassService.getAll())
      .then((res) => {
        const list = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
        if (list.length > 0) setClasses(list);
      })
      .catch((err) => console.warn('Could not remove student from class in MySQL:', err));

    addToast({
      type: 'info',
      title: 'Student Unenrolled',
      message: 'Student has been removed from this class cohort.'
    });
  };

  // Public catalog fetch (Teachers, Subjects, Classes, Announcements, Homework)
  useEffect(() => {
    apiClient.get('/teachers.php')
      .then((res) => {
        const list = Array.isArray(res) ? res : (res?.data || []);
        setTeachers(list);
      })
      .catch((err) => console.warn('Could not load teachers from MySQL:', err));

    SubjectService.getAll()
      .then((res) => {
        const list = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
        setSubjects(list);
      })
      .catch((err) => console.warn('Could not load subjects:', err));

    ClassService.getAll()
      .then((res) => {
        const list = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
        setClasses(list);
      })
      .catch((err) => console.warn('Could not load classes:', err));

    PortalService.getAnnouncements()
      .then((res) => {
        const list = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
        setAnnouncements(list);
      })
      .catch((err) => console.warn('Could not load announcements:', err));

    apiClient.get('/homework.php')
      .then((res) => {
        const list = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
        setPortalHomework(list);
      })
      .catch((err) => console.warn('Could not load homework:', err));
  }, [authContextUser?.id]);

  // Protected Staff Data fetch: automatically runs on mount AND re-runs immediately when Admin/Teacher logs in
  useEffect(() => {
    const resolvedRole = authContextUser?.role || activeAuthUser?.role;
    const hasToken = typeof window !== 'undefined' && Boolean(localStorage.getItem('ecc_auth_token'));
    const isStaffSession = (isAuthenticated || hasToken) && (resolvedRole === 'admin' || resolvedRole === 'teacher');

    if (!isStaffSession) {
      return;
    }

    // 1. Fetch Students from MySQL (including latest assessment scores & enrollments)
    refreshStudents();

    // 2. Fetch Teaching Periods from MySQL
    ScheduleService.getPeriods()
      .then((res) => {
        const list = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
        setTeachingPeriods(list);

        const allPeriodTeachers = [];
        list.forEach((period) => {
          if (Array.isArray(period.assignedTeachers)) {
            period.assignedTeachers.forEach((t) => {
              allPeriodTeachers.push({
                id: `PT-${period.id}-${t.id}`,
                periodId: period.id,
                teacherId: t.id,
                assignedDays: t.assignedDays || period.days || 'Monday – Friday',
                status: t.assignmentStatus || 'Active'
              });
            });
          }
        });
        setPeriodTeachers(allPeriodTeachers);
      })
      .catch((err) => console.warn('Could not load teaching periods:', err));

    // 3. Fetch Teacher Availability
    ScheduleService.getAvailability()
      .then((res) => {
        const list = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
        setTeacherAvailability(list);
      })
      .catch((err) => console.warn('Could not load teacher availability:', err));

    // 4. Fetch Teaching Schedules
    ScheduleService.getTeachingSchedules()
      .then((res) => {
        const list = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
        setTeacherSchedules(list);
      })
      .catch((err) => console.warn('Could not load teacher schedules:', err));

    // 5. Fetch Invoices (Admin only)
    if (resolvedRole === 'admin') {
      apiClient.get('/payments.php')
        .then((res) => {
          const list = Array.isArray(res?.data?.invoices) ? res.data.invoices : (Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []));
          setInvoices(list);
        })
        .catch((err) => console.warn('Could not load invoices:', err));
    }
  }, [isAuthenticated, authContextUser?.id, authContextUser?.role, refreshStudents]);

  // Synchronize Parent & Student portal data from MySQL
  useEffect(() => {
    const resolvedRole = authContextUser?.role || userRole;
    const hasToken = typeof window !== 'undefined' && Boolean(localStorage.getItem('ecc_auth_token'));
    if (!isAuthenticated && !hasToken) return;

    if (resolvedRole === 'parent') {
      const parentId = authContextUser?.id || portalUsers.parent.id;
      PortalService.getParentData(parentId, parentSelectedChildId)
        .then((res) => {
          const data = res?.data || res;
          if (data?.students && Array.isArray(data.students)) {
            setStudents((prev) => {
              if (prev.length === 0) return data.students;
              const map = new Map(prev.map((s) => [s.id, s]));
              data.students.forEach((s) => {
                map.set(s.id, { ...(map.get(s.id) || {}), ...s });
              });
              return Array.from(map.values());
            });
            const allInvoices = data.students.flatMap((s) => s.invoices || []);
            if (allInvoices.length > 0) {
              setInvoices((prev) => {
                const invMap = new Map(prev.map((i) => [i.id, i]));
                allInvoices.forEach((i) => invMap.set(i.id, i));
                return Array.from(invMap.values());
              });
            }
            const allHw = data.students.flatMap((s) => s.homework || []);
            if (allHw.length > 0) {
              setPortalHomework((prev) => {
                const hwMap = new Map(prev.map((h) => [h.id, h]));
                allHw.forEach((h) => hwMap.set(h.id, { ...(hwMap.get(h.id) || {}), ...h }));
                return Array.from(hwMap.values());
              });
            }
            const allAtt = data.students.flatMap((s) => s.attendance || []);
            if (allAtt.length > 0) {
              setAttendanceRecords((prev) => {
                const attMap = new Map(prev.map((a) => [a.id || `${a.studentId}-${a.date}`, a]));
                allAtt.forEach((a) => attMap.set(a.id || `${a.studentId}-${a.date}`, a));
                return Array.from(attMap.values());
              });
            }
          }
        })
        .catch(() => {});
    } else if (resolvedRole === 'student') {
      const studentTargetId = authContextUser?.studentId || authContextUser?.student_id || authContextUser?.id || portalUsers.student.id;
      PortalService.getStudentData(studentTargetId)
        .then((res) => {
          const data = res?.data || res;
          if (data?.student) {
            setStudents((prev) => {
              if (prev.length === 0) return [data.student];
              const exists = prev.some((s) => s.id === data.student.id);
              return exists
                ? prev.map((s) => (s.id === data.student.id ? { ...s, ...data.student } : s))
                : [data.student, ...prev];
            });
          }
          if (data?.homework && Array.isArray(data.homework) && data.homework.length > 0) {
            setPortalHomework((prev) => {
              const hwMap = new Map(prev.map((h) => [h.id, h]));
              data.homework.forEach((h) => hwMap.set(h.id, { ...(hwMap.get(h.id) || {}), ...h }));
              return Array.from(hwMap.values());
            });
          }
          if (data?.attendance && Array.isArray(data.attendance) && data.attendance.length > 0) {
            setAttendanceRecords((prev) => {
              const attMap = new Map(prev.map((a) => [a.id || `${a.studentId}-${a.date}`, a]));
              data.attendance.forEach((a) => attMap.set(a.id || `${a.studentId}-${a.date}`, a));
              return Array.from(attMap.values());
            });
          }
        })
        .catch(() => {});
    }
  }, [isAuthenticated, authContextUser?.id, authContextUser?.role, userRole, parentSelectedChildId]);

  const navigateToTeacherSchedules = (teacherId = null) => {
    if (teacherId) setScheduleFilterTeacherId(teacherId);
    setActiveTab('teacher-schedules');
  };

  const checkScheduleConflict = useCallback((params) => {
    return detectScheduleConflict({
      ...params,
      teacherAvailability,
      teacherSchedules,
      classes,
      teachers
    });
  }, [teacherAvailability, teacherSchedules, classes, teachers]);

  const addTeacherAvailability = async (data) => {
    availabilityCounter += 1;
    const newSlot = {
      id: `AVL-${availabilityCounter}`,
      ...data
    };
    setTeacherAvailability((prev) => [...prev, newSlot]);
    try {
      await ScheduleService.saveAvailability(newSlot);
    } catch {
      // offline fallback
    }
    addToast({
      type: 'success',
      title: 'Availability Added',
      message: `Availability slot saved for ${data.dayOfWeek}.`
    });
    return newSlot;
  };

  const updateTeacherAvailability = async (id, data) => {
    setTeacherAvailability((prev) =>
      prev.map((slot) => (slot.id === id ? { ...slot, ...data } : slot))
    );
    try {
      await ScheduleService.updateAvailability(id, data);
    } catch {
      // offline fallback
    }
    addToast({
      type: 'info',
      title: 'Availability Updated',
      message: 'Teacher availability hours updated.'
    });
  };

  const deleteTeacherAvailability = async (id) => {
    setTeacherAvailability((prev) => prev.filter((slot) => slot.id !== id));
    try {
      await ScheduleService.deleteAvailability(id);
    } catch {
      // offline fallback
    }
    addToast({
      type: 'warning',
      title: 'Availability Slot Removed',
      message: 'Availability slot deleted successfully.'
    });
  };

  const saveBatchTeacherAvailability = async (teacherId, slots) => {
    setTeacherAvailability((prev) => {
      const otherTeachers = prev.filter((s) => s.teacherId !== teacherId);
      const newSlotsWithIds = slots.map((s, idx) => ({
        id: s.id || `AVL-B-${Date.now()}-${idx}`,
        teacherId,
        ...s
      }));
      return [...otherTeachers, ...newSlotsWithIds];
    });

    try {
      await ScheduleService.saveBatchAvailability({ teacher_id: teacherId, slots });
    } catch {
      // offline fallback
    }

    addToast({
      type: 'success',
      title: 'Weekly Availability Configured',
      message: `Updated weekly availability for teacher.`
    });
  };

  const addTeachingSchedule = async (scheduleData) => {
    scheduleCounter += 1;
    const newSchedule = {
      id: `SCH-${scheduleCounter}`,
      ...scheduleData
    };
    setTeacherSchedules((prev) => [newSchedule, ...prev]);

    // Synchronize class assignment if classId is specified
    if (scheduleData.classId) {
      setClasses((prev) =>
        prev.map((c) => {
          if (c.id !== scheduleData.classId) return c;
          return {
            ...c,
            teacherId: scheduleData.teacherId || c.teacherId,
            periodId: scheduleData.periodId !== undefined ? scheduleData.periodId : c.periodId
          };
        })
      );
    }

    try {
      await ScheduleService.assignSchedule(newSchedule);
    } catch {
      // offline fallback
    }
    addToast({
      type: 'success',
      title: 'Schedule Assigned',
      message: `Teaching schedule assigned successfully.`
    });
    return newSchedule;
  };

  const updateTeachingSchedule = async (id, updatedData) => {
    setTeacherSchedules((prev) =>
      prev.map((sch) => (sch.id === id ? { ...sch, ...updatedData } : sch))
    );

    if (updatedData.classId) {
      setClasses((prev) =>
        prev.map((c) => {
          if (c.id !== updatedData.classId) return c;
          return {
            ...c,
            teacherId: updatedData.teacherId !== undefined ? updatedData.teacherId : c.teacherId,
            periodId: updatedData.periodId !== undefined ? updatedData.periodId : c.periodId
          };
        })
      );
    }

    try {
      await ScheduleService.updateSchedule(id, updatedData);
    } catch {
      // offline fallback
    }
    addToast({
      type: 'info',
      title: 'Schedule Updated',
      message: 'Teaching schedule updated successfully.'
    });
  };

  const deleteTeachingSchedule = async (id) => {
    setTeacherSchedules((prev) => prev.filter((sch) => sch.id !== id));
    try {
      await ScheduleService.deleteSchedule(id);
    } catch {
      // offline fallback
    }
    addToast({
      type: 'warning',
      title: 'Schedule Deleted',
      message: 'Teaching schedule assignment has been removed.'
    });
  };

  const reloadTeachingPeriods = async () => {
    try {
      const res = await ScheduleService.getPeriods();
      const list = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
      setTeachingPeriods(list);

      const allPeriodTeachers = [];
      list.forEach((period) => {
        if (Array.isArray(period.assignedTeachers)) {
          period.assignedTeachers.forEach((t) => {
            allPeriodTeachers.push({
              id: `PT-${period.id}-${t.id}`,
              periodId: period.id,
              teacherId: t.id,
              assignedDays: t.assignedDays || period.days || 'Monday – Friday',
              status: t.assignmentStatus || 'Active'
            });
          });
        }
      });
      setPeriodTeachers(allPeriodTeachers);
      return list;
    } catch (err) {
      console.warn('Could not reload teaching periods:', err);
      throw err;
    }
  };

  const addTeachingPeriod = async (periodData) => {
    try {
      const res = await ScheduleService.createPeriod(periodData);
      await reloadTeachingPeriods();
      addToast({
        type: 'success',
        title: 'Teaching Period Created',
        message: `Period '${periodData.name}' created successfully.`
      });
      return res?.data;
    } catch (err) {
      const errMsg = err?.response?.data?.error || err?.message || 'Failed to create teaching period.';
      addToast({
        type: 'error',
        title: 'Error Creating Period',
        message: errMsg
      });
      throw err;
    }
  };

  const updateTeachingPeriod = async (id, updatedData) => {
    try {
      await ScheduleService.updatePeriod(id, updatedData);
      await reloadTeachingPeriods();
      addToast({
        type: 'info',
        title: 'Teaching Period Updated',
        message: 'Teaching period settings updated.'
      });
    } catch (err) {
      const errMsg = err?.response?.data?.error || err?.message || 'Failed to update teaching period.';
      addToast({
        type: 'error',
        title: 'Error Updating Period',
        message: errMsg
      });
      throw err;
    }
  };

  const deleteTeachingPeriod = async (id) => {
    try {
      await ScheduleService.deletePeriod(id);
      await reloadTeachingPeriods();
      addToast({
        type: 'warning',
        title: 'Period Deleted',
        message: 'Teaching period removed successfully.'
      });
    } catch (err) {
      const errMsg = err?.response?.data?.error || err?.message || 'Failed to delete teaching period.';
      addToast({
        type: 'error',
        title: 'Cannot Delete Period',
        message: errMsg
      });
      throw err;
    }
  };

  const assignTeachersToPeriod = async (periodId, teachersData, assignedDays = 'Monday – Friday') => {
    try {
      await ScheduleService.assignPeriodTeachers({
        periodId,
        teachers: teachersData,
        assignedDays
      });
      await reloadTeachingPeriods();
      addToast({
        type: 'success',
        title: 'Teachers Assigned',
        message: 'Updated teacher assignments for this period.'
      });
    } catch (err) {
      const errMsg = err?.response?.data?.error || err?.message || 'Failed to assign teachers.';
      addToast({
        type: 'error',
        title: 'Assignment Failed',
        message: errMsg
      });
      throw err;
    }
  };

  const removeTeacherFromPeriod = async (periodId, teacherId) => {
    try {
      await ScheduleService.removePeriodTeacher(periodId, teacherId);
      await reloadTeachingPeriods();
      addToast({
        type: 'info',
        title: 'Teacher Assignment Removed',
        message: 'Teacher unassigned from period successfully.'
      });
    } catch (err) {
      const errMsg = err?.response?.data?.error || err?.message || 'Failed to remove teacher from period.';
      addToast({
        type: 'error',
        title: 'Removal Failed',
        message: errMsg
      });
      throw err;
    }
  };

  const assignClassesToPeriod = async (periodId, classIds) => {
    try {
      await ScheduleService.assignPeriodClasses({ periodId, classIds });
      await reloadTeachingPeriods();
      const clsRes = await ClassService.getAll();
      const clsList = Array.isArray(clsRes?.data) ? clsRes.data : (Array.isArray(clsRes) ? clsRes : []);
      setClasses(clsList);
      addToast({
        type: 'success',
        title: 'Classes Assigned',
        message: 'Classes assigned to teaching period successfully.'
      });
    } catch (err) {
      const errMsg = err?.response?.data?.error || err?.message || 'Failed to assign classes to period.';
      addToast({
        type: 'error',
        title: 'Assignment Failed',
        message: errMsg
      });
      throw err;
    }
  };

  const removeClassFromPeriod = async (periodId, classId) => {
    try {
      await ScheduleService.removePeriodClass(periodId, classId);
      await reloadTeachingPeriods();
      const clsRes = await ClassService.getAll();
      const clsList = Array.isArray(clsRes?.data) ? clsRes.data : (Array.isArray(clsRes) ? clsRes : []);
      setClasses(clsList);
      addToast({
        type: 'info',
        title: 'Class Unassigned',
        message: 'Class unassigned from teaching period successfully.'
      });
    } catch (err) {
      const errMsg = err?.response?.data?.error || err?.message || 'Failed to unassign class from period.';
      addToast({
        type: 'error',
        title: 'Unassign Failed',
        message: errMsg
      });
      throw err;
    }
  };

  const togglePeriodStatus = async (id, newStatus) => {
    try {
      await ScheduleService.togglePeriodStatus(id, newStatus);
      await reloadTeachingPeriods();
      addToast({
        type: 'success',
        title: 'Status Updated',
        message: `Teaching period is now ${newStatus}.`
      });
    } catch (err) {
      const errMsg = err?.response?.data?.error || err?.message || 'Failed to update period status.';
      addToast({
        type: 'error',
        title: 'Status Update Failed',
        message: errMsg
      });
      throw err;
    }
  };

  return (
    <AppContext.Provider
      value={{
        activeTab,
        setActiveTab,
        sidebarCollapsed,
        setSidebarCollapsed,
        mobileMenuOpen,
        setMobileMenuOpen,
        students,
        setStudents,
        studentsLoading,
        studentsError,
        subjects,
        setSubjects,
        classes,
        setClasses,
        teachers,
        setTeachers,
        addTeacher,
        updateTeacher,
        deleteTeacher,
        announcements,
        setAnnouncements,
        notifications,
        markNotificationRead,
        markAllNotificationsRead,
        invoices,
        setInvoices,
        selectedStudent,
        setSelectedStudent,
        selectedClassId,
        setSelectedClassId,
        navigateToClassStudents,
        navigateToClassAttendance,
        navigateToSubjects,
        navigateToClasses,
        attendanceRecords,
        saveClassAttendance,
        isAddStudentOpen,
        setIsAddStudentOpen,
        isCommandPaletteOpen,
        setIsCommandPaletteOpen,
        toasts,
        addToast,
        removeToast,
        addStudent,
        updateStudent,
        refreshStudents,
        updateStudentScore,
        archiveStudent,
        deleteStudent,
        bulkUpdateStudentStatus,
        bulkAssignStudentClass,
        bulkArchiveStudents,
        bulkDeleteStudents,
        updateStudentStatus,
        syncStudentPaymentStatus,
        addSubject,
        updateSubject,
        deleteSubject,
        addClass,
        updateClass,
        archiveClass,
        deleteClass,
        archiveSubject,
        enrollStudentsInClass,
        removeStudentFromClass,
        registerAndEnrollStudent,
        teacherAvailability,
        setTeacherAvailability,
        teacherSchedules,
        setTeacherSchedules,
        teachingPeriods,
        setTeachingPeriods,
        periodTeachers,
        setPeriodTeachers,
        scheduleFilterTeacherId,
        setScheduleFilterTeacherId,
        navigateToTeacherSchedules,
        checkScheduleConflict,
        addTeacherAvailability,
        updateTeacherAvailability,
        deleteTeacherAvailability,
        saveBatchTeacherAvailability,
        addTeachingSchedule,
        updateTeachingSchedule,
        deleteTeachingSchedule,
        addTeachingPeriod,
        updateTeachingPeriod,
        deleteTeachingPeriod,
        reloadTeachingPeriods,
        assignTeachersToPeriod,
        removeTeacherFromPeriod,
        assignClassesToPeriod,
        removeClassFromPeriod,
        togglePeriodStatus,
        // Role-based portal features
        userRole,
        switchRole,
        logout: () => authService.logout(),
        portalUsers,
        currentUser: portalUsers[userRole] || portalUsers.admin,
        parentSelectedChildId,
        setParentChild,
        portalHomework,
        submitStudentHomework
      }}
    >

      {children}
    </AppContext.Provider>
  );
};
