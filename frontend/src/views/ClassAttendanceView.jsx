import { useState, useMemo, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Calendar,
  Users,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldCheck,
  Save,
  Search,
  Filter,
  Download,
  Printer,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  CalendarCheck,
  MapPin,
  AlertCircle,
  History,
  Lock,
  CalendarOff,
  RotateCcw,
  Loader2,
  ShieldAlert
} from 'lucide-react';
import { useApp } from '../context/useApp';
import { attendanceService } from '../services/attendanceService';
import { apiClient } from '../services/apiClient';
import {
  formatGrade,
  formatStudentName,
  formatAttendanceRate,
  toKhmerDigits,
  formatSubjectName,
  formatSchedule,
  formatScheduleDays,
  formatScheduleTime
} from '../utils/formatters';
import { getOfficialStudentId } from '../utils/studentId';
import {
  evaluateAttendanceStatus,
  getCambodiaTime,
  CAMBODIA_TIMEZONE
} from '../utils/attendanceSchedule';

export const ClassAttendanceView = () => {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const navigate = useNavigate();
  const { classId: routeClassId } = useParams();
  const [searchParams] = useSearchParams();
  const queryClassId = searchParams.get('classId');

  const {
    classes = [],
    selectedClassId,
    setSelectedClassId,
    students = [],
    subjects = [],
    teachers = [],
    attendanceRecords = [],
    saveClassAttendance,
    addToast,
    userRole = 'admin'
  } = useApp();

  const [isAdminOverride, setIsAdminOverride] = useState(false);

  const activeClassId = routeClassId || queryClassId || selectedClassId;

  // Sync selectedClassId in context if URL has a classId
  useEffect(() => {
    if (activeClassId && activeClassId !== selectedClassId && setSelectedClassId) {
      setSelectedClassId(activeClassId);
    }
  }, [activeClassId, selectedClassId, setSelectedClassId]);

  // Active Class Resolution
  const currentClass = useMemo(() => {
    if (activeClassId) {
      const found = classes.find((c) => c.id === activeClassId);
      if (found) return found;
    }
    return (
      classes.find((c) => c.id === selectedClassId) ||
      classes[0] ||
      null
    );
  }, [classes, activeClassId, selectedClassId]);

  const handleClassChange = (newClassId) => {
    if (setSelectedClassId) {
      setSelectedClassId(newClassId);
    }
    if (routeClassId) {
      navigate(`/admin/classes/${newClassId}/attendance`);
    } else {
      navigate(`/admin/attendance?classId=${newClassId}`);
    }
  };

  const handleBackToClasses = () => {
    navigate('/admin/classes');
  };

  const handleGoToClassStudents = () => {
    if (currentClass) {
      navigate(`/admin/classes/${currentClass.id}/students`);
    }
  };

  // English Subject resolution
  const currentSubject = useMemo(() => {
    if (!currentClass) return null;
    return subjects.find((s) => s.id === currentClass.subjectId) || null;
  }, [currentClass, subjects]);

  // Assigned Teacher resolution
  const currentTeacher = useMemo(() => {
    if (!currentClass) return null;
    return teachers.find((t) => t.id === currentClass.teacherId || t.name === currentClass.teacher) || null;
  }, [currentClass, teachers]);

  // Enrolled students in THIS class only (Requirement 2 & 8)
  const enrolledStudents = useMemo(() => {
    if (!currentClass || !Array.isArray(currentClass.enrolledStudentIds)) return [];
    return students.filter((s) => currentClass.enrolledStudentIds.includes(s.id));
  }, [currentClass, students]);

  // View mode: 'sheet' (Daily Marking) vs 'history' (History & Summaries)
  const [activeTab, setActiveTab] = useState('sheet');

  // Selected Date state: defaults strictly to today in Cambodia (YYYY-MM-DD)
  const cambodiaToday = useMemo(() => getCambodiaTime().dateString, []);
  const [selectedDate, setSelectedDate] = useState(() => getCambodiaTime().dateString);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [isSaving, setIsSaving] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  // Backend authoritative attendance data from MySQL
  const [backendAttendanceData, setBackendAttendanceData] = useState(null);
  const [isLoadingAttendance, setIsLoadingAttendance] = useState(false);
  const [attendanceLoadError, setAttendanceLoadError] = useState(null);

  // History summaries from MySQL
  const [historySessions, setHistorySessions] = useState([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);

  // Daily roster state: map studentId -> { status: 'Present'|'Absent'|'Late'|'Excused', remarks: '' }
  const [sheetData, setSheetData] = useState({});

  // Unified roster: MySQL-loaded students merged with context fallback
  const displayStudents = useMemo(() => {
    if (backendAttendanceData?.students && backendAttendanceData.students.length > 0) {
      return backendAttendanceData.students.map((bs) => {
        const match = enrolledStudents.find((e) => e.id === bs.id);
        return {
          ...bs,
          avatar: bs.avatar || match?.avatar || null,
          phone: bs.phone || match?.phone || '',
          khmerName: bs.khmerName || match?.khmerName || '',
          grade: bs.grade || match?.grade || currentClass?.gradeLevel || '',
          attendanceRate: bs.attendanceRate ?? match?.attendanceRate ?? 100
        };
      });
    }
    return enrolledStudents;
  }, [backendAttendanceData, enrolledStudents, currentClass]);

  // Is attendance for (class, date) already persisted in MySQL?
  const isRecordedInDb = Boolean(backendAttendanceData?.isRecorded);

  // Intelligent schedule status and daily lock for currentClass on selectedDate
  const attStatus = useMemo(() => {
    if (!currentClass) return null;
    const synthRecords = isRecordedInDb
      ? [
          {
            classId: currentClass.id,
            date: selectedDate,
            recordedBy: backendAttendanceData?.recordedBy,
            updatedAt: backendAttendanceData?.recordedAt
          }
        ]
      : attendanceRecords;
    return evaluateAttendanceStatus(currentClass, selectedDate, null, synthRecords);
  }, [currentClass, selectedDate, isRecordedInDb, backendAttendanceData, attendanceRecords]);

  // Is selected date today in Cambodia timezone
  const isToday = useMemo(() => {
    const cambodiaNow = getCambodiaTime();
    return selectedDate === cambodiaNow.dateString;
  }, [selectedDate]);

  // Reset admin override when date or class changes
  useEffect(() => {
    setIsAdminOverride(false);
  }, [selectedDate, currentClass?.id]);

  // Evaluates whether attendance submission is permitted
  const canSubmit = useMemo(() => {
    // 1. Explicit Admin schedule override
    if (isAdminOverride && userRole === 'admin') {
      return true;
    }

    // 2. Already recorded in MySQL
    if (isRecordedInDb) {
      // If today and window closed, allow viewing, forbid re-saving without admin override
      if (isToday && attStatus?.status === 'EXPIRED') {
        return false;
      }
      return true;
    }

    // 3. Today's attendance: ONLY allowed when window is AVAILABLE (start time <= now <= end time on scheduled day)
    if (isToday) {
      return attStatus?.status === 'AVAILABLE';
    }

    // 4. Future scheduled dates
    if (attStatus?.status === 'SCHEDULED_FUTURE') {
      return true;
    }

    // 5. Past unrecorded dates
    if (attStatus?.status === 'PAST_UNRECORDED') {
      return true;
    }

    return false;
  }, [isRecordedInDb, isToday, attStatus?.status, isAdminOverride, userRole]);

  // Fetch authoritative attendance sheet from MySQL on class or date change
  useEffect(() => {
    let isMounted = true;
    if (!currentClass?.id || !selectedDate) return;

    const fetchSheet = async () => {
      setIsLoadingAttendance(true);
      setAttendanceLoadError(null);
      try {
        const res = await attendanceService.getClassAttendance(currentClass.id, selectedDate);
        if (!isMounted) return;

        const sheet = res?.data || res;
        setBackendAttendanceData(sheet);

        const initial = {};
        const studentList = (sheet?.students && sheet.students.length > 0)
          ? sheet.students
          : enrolledStudents;

        studentList.forEach((st) => {
          initial[st.id] = {
            status: st.status || 'Present',
            remarks: st.remarks || ''
          };
        });

        setSheetData(initial);
        setHasUnsavedChanges(false);
      } catch (err) {
        if (!isMounted) return;
        console.error('Failed to load attendance sheet:', err);
        setAttendanceLoadError(err.message || 'Failed to load attendance');
        const initial = {};
        enrolledStudents.forEach((st) => {
          initial[st.id] = { status: 'Present', remarks: '' };
        });
        setSheetData(initial);
        setHasUnsavedChanges(false);
      } finally {
        if (isMounted) setIsLoadingAttendance(false);
      }
    };

    fetchSheet();

    return () => {
      isMounted = false;
    };
  }, [currentClass?.id, selectedDate, enrolledStudents]);

  // Fetch attendance history from MySQL when switching to History tab
  useEffect(() => {
    if (activeTab !== 'history' || !currentClass?.id) return;
    let isMounted = true;

    const fetchHistory = async () => {
      setIsLoadingHistory(true);
      try {
        const res = await apiClient.request({
          endpoint: `/attendance.php?action=history&class_id=${encodeURIComponent(currentClass.id)}`,
          method: 'GET'
        });
        if (!isMounted) return;
        const data = res?.data || res;
        if (data?.data && Array.isArray(data.data)) {
          setHistorySessions(data.data);
        } else if (data?.history && Array.isArray(data.history)) {
          setHistorySessions(data.history);
        }
      } catch (err) {
        console.warn('Could not load history from MySQL:', err);
      } finally {
        if (isMounted) setIsLoadingHistory(false);
      }
    };

    fetchHistory();

    return () => {
      isMounted = false;
    };
  }, [activeTab, currentClass?.id]);

  // Quick Date Navigation across past, today, and future dates
  const isNextDateDisabled = false;
  const isTodaySelected = selectedDate === cambodiaToday;

  const shiftDate = (days) => {
    const [y, m, d] = selectedDate.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d);
    dateObj.setDate(dateObj.getDate() + days);
    const yyyy = dateObj.getFullYear();
    const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
    const dd = String(dateObj.getDate()).padStart(2, '0');
    const nextStr = `${yyyy}-${mm}-${dd}`;
    setSelectedDate(nextStr);
    if (activeTab === 'history') setActiveTab('sheet');
  };

  const setDateToToday = () => {
    setSelectedDate(cambodiaToday);
    if (activeTab === 'history') setActiveTab('sheet');
  };

  // Status updates
  const handleStatusChange = (studentId, newStatus) => {
    if (!canSubmit) return;
    setSheetData((prev) => ({
      ...prev,
      [studentId]: {
        ...(prev[studentId] || { remarks: '' }),
        status: newStatus
      }
    }));
    setHasUnsavedChanges(true);
  };

  const handleRemarksChange = (studentId, remarks) => {
    if (!canSubmit) return;
    setSheetData((prev) => ({
      ...prev,
      [studentId]: {
        ...(prev[studentId] || { status: 'Present' }),
        remarks
      }
    }));
    setHasUnsavedChanges(true);
  };

  // Bulk actions
  const handleMarkAll = (status) => {
    if (!canSubmit) return;
    setSheetData((prev) => {
      const next = { ...prev };
      displayStudents.forEach((st) => {
        next[st.id] = {
          ...(next[st.id] || { remarks: '' }),
          status
        };
      });
      return next;
    });
    setHasUnsavedChanges(true);
  };

  // Discard local changes and revert to loaded MySQL state
  const handleDiscardChanges = () => {
    const initial = {};
    displayStudents.forEach((st) => {
      initial[st.id] = {
        status: st.status || 'Present',
        remarks: st.remarks || ''
      };
    });
    setSheetData(initial);
    setHasUnsavedChanges(false);
  };

  // Attendance Statistics Calculation based on active roster
  const stats = useMemo(() => {
    const total = displayStudents.length;
    let present = 0;
    let absent = 0;
    let late = 0;
    let excused = 0;

    displayStudents.forEach((st) => {
      const s = sheetData[st.id]?.status || 'Present';
      if (s === 'Present') present++;
      else if (s === 'Absent') absent++;
      else if (s === 'Late') late++;
      else if (s === 'Excused') excused++;
    });

    const effectiveAttended = present + (late * 0.8) + (excused * 0.9);
    const rate = total > 0 ? ((effectiveAttended / total) * 100).toFixed(1) : '100.0';

    return {
      total,
      present,
      absent,
      late,
      excused,
      rate
    };
  }, [displayStudents, sheetData]);

  // Filtered student list for table
  const filteredStudents = useMemo(() => {
    return displayStudents.filter((st) => {
      const record = sheetData[st.id] || { status: 'Present', remarks: '' };
      
      // Status filter
      if (statusFilter !== 'All' && record.status !== statusFilter) {
        return false;
      }

      // Search term
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const matchesName = st.name.toLowerCase().includes(q);
        const matchesKhmer = st.khmerName ? st.khmerName.includes(q) : false;
        const matchesId = st.id.toLowerCase().includes(q);
        return matchesName || matchesKhmer || matchesId;
      }

      return true;
    });
  }, [displayStudents, sheetData, statusFilter, searchTerm]);

  // Save Attendance to MySQL with automatic reload and duplicate prevention
  const handleSaveAttendance = async () => {
    if (!currentClass || displayStudents.length === 0 || isSaving) return;

    if (!canSubmit) {
      addToast({
        type: 'warning',
        title: 'Attendance Window Closed',
        message: attStatus?.message || 'Attendance cannot be recorded outside the scheduled time window.'
      });
      return;
    }

    try {
      setIsSaving(true);

      const recordsToSave = displayStudents.map((st) => ({
        studentId: st.id,
        status: sheetData[st.id]?.status || 'Present',
        remarks: sheetData[st.id]?.remarks || ''
      }));

      const teacherName = currentTeacher?.name || currentClass.teacher || 'Admin Sophea';

      // 1. Persist to MySQL database via AppContext
      await saveClassAttendance(
        currentClass.id,
        selectedDate,
        recordsToSave,
        teacherName,
        {
          admin_override: isAdminOverride,
          override_reason: isAdminOverride ? 'Admin manual schedule override' : ''
        }
      );

      // 2. Re-fetch authoritative fresh data from MySQL
      const freshRes = await attendanceService.getClassAttendance(currentClass.id, selectedDate);
      const freshSheet = freshRes?.data || freshRes;
      if (freshSheet) {
        setBackendAttendanceData(freshSheet);
        const freshInitial = {};
        (freshSheet.students || displayStudents).forEach((st) => {
          freshInitial[st.id] = {
            status: st.status || 'Present',
            remarks: st.remarks || ''
          };
        });
        setSheetData(freshInitial);
      }

      setHasUnsavedChanges(false);

      addToast({
        type: 'success',
        title: isRecordedInDb ? 'Attendance Updated' : t('attendance.toast_saved_title', 'Attendance Saved'),
        message: isRecordedInDb
          ? `Existing attendance record for ${currentClass.name} on ${selectedDate} was successfully updated in MySQL.`
          : t('attendance.toast_saved_msg', {
              class: currentClass.name,
              date: lang === 'km' ? toKhmerDigits(selectedDate) : selectedDate
            })
      });
    } catch (err) {
      console.error('Failed to save attendance:', err);
      addToast({
        type: 'error',
        title: 'Save Failed',
        message: err.message || 'Could not record attendance. Please try again.'
      });
    } finally {
      setIsSaving(false);
    }
  };

  // Requirement 5: Attendance History Data
  const classHistorySessions = useMemo(() => {
    if (!currentClass) return [];
    
    // Group records by date
    const dateMap = {};
    attendanceRecords
      .filter((a) => a.classId === currentClass.id)
      .forEach((rec) => {
        if (!dateMap[rec.date]) {
          dateMap[rec.date] = {
            date: rec.date,
            total: 0,
            present: 0,
            absent: 0,
            late: 0,
            excused: 0,
            recordedBy: rec.recordedBy || 'Teacher Sophea',
            lastUpdated: rec.updatedAt || rec.date
          };
        }
        dateMap[rec.date].total++;
        if (rec.status === 'Present') dateMap[rec.date].present++;
        else if (rec.status === 'Absent') dateMap[rec.date].absent++;
        else if (rec.status === 'Late') dateMap[rec.date].late++;
        else if (rec.status === 'Excused') dateMap[rec.date].excused++;
      });

    const list = Object.values(dateMap).sort((a, b) => b.date.localeCompare(a.date));
    list.forEach((item) => {
      const eff = item.present + (item.late * 0.8) + (item.excused * 0.9);
      item.rate = item.total > 0 ? ((eff / item.total) * 100).toFixed(1) : '100.0';
    });

    return list;
  }, [currentClass, attendanceRecords]);

  // Combined History sessions: prefer MySQL API history over in-memory
  const displayHistorySessions = useMemo(() => {
    if (historySessions && historySessions.length > 0) return historySessions;
    return classHistorySessions;
  }, [historySessions, classHistorySessions]);

  // Student historical performance in this class
  const studentHistoryStats = useMemo(() => {
    if (!currentClass) return [];

    return enrolledStudents.map((st) => {
      const studentRecords = attendanceRecords.filter(
        (a) => a.classId === currentClass.id && a.studentId === st.id
      );

      const totalSessions = studentRecords.length;
      let present = 0;
      let absent = 0;
      let late = 0;
      let excused = 0;

      studentRecords.forEach((r) => {
        if (r.status === 'Present') present++;
        else if (r.status === 'Absent') absent++;
        else if (r.status === 'Late') late++;
        else if (r.status === 'Excused') excused++;
      });

      const eff = present + (late * 0.8) + (excused * 0.9);
      const rate = totalSessions > 0 ? ((eff / totalSessions) * 100).toFixed(1) : '100.0';

      return {
        student: st,
        totalSessions,
        present,
        absent,
        late,
        excused,
        rate
      };
    });
  }, [currentClass, enrolledStudents, attendanceRecords]);

  // Export CSV
  const handleExportCsv = () => {
    if (!currentClass || displayStudents.length === 0) return;

    const headers = ['Student ID', 'Student Name', 'Grade', 'Date', 'Status', 'Remarks', 'Class Code', 'Class Name'];
    const rows = displayStudents.map((st) => [
      st.id,
      `"${st.name}"`,
      `"${st.grade || currentClass.gradeLevel || ''}"`,
      selectedDate,
      sheetData[st.id]?.status || 'Present',
      `"${sheetData[st.id]?.remarks || ''}"`,
      currentClass.code,
      `"${currentClass.name}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `ECC_Attendance_${currentClass.code}_${selectedDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    addToast({
      type: 'success',
      title: 'CSV Export Completed',
      message: `Exported attendance sheet for ${currentClass.name}.`
    });
  };

  // Direct print
  const handlePrint = () => {
    window.print();
  };

  const numDisplay = (val) => (lang === 'km' ? toKhmerDigits(val) : val);

  if (!currentClass) {
    return (
      <div className="p-8 text-center bg-white rounded-2xl border border-slate-200">
        <AlertCircle size={40} className="mx-auto text-amber-500 mb-2" />
        <h3 className="text-base font-bold text-slate-800">Class Not Found</h3>
        <p className="text-xs text-slate-500 mt-1">The requested class could not be found or has been removed.</p>
        <button
          onClick={handleBackToClasses}
          className="mt-4 px-4 py-2 rounded-xl bg-indigo-600 text-white font-semibold text-xs cursor-pointer hover:bg-indigo-700 transition-colors"
        >
          {t('attendance.back_to_classes')}
        </button>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-6 max-w-7xl mx-auto pb-16"
    >
      {/* ================= A. TOP HEADER & BREADCRUMBS ================= */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          {/* Breadcrumbs */}
          <div className="flex items-center gap-2 text-xs text-slate-500 mb-1.5 font-medium">
            <button
              onClick={handleBackToClasses}
              className="hover:text-indigo-600 transition-colors flex items-center gap-1 cursor-pointer"
            >
              <ArrowLeft size={13} />
              <span>{t('attendance.back_to_classes')}</span>
            </button>
            <span>/</span>
            <span className="text-slate-700 font-semibold truncate max-w-xs">{currentClass.name}</span>
            <span>/</span>
            <span className="text-indigo-600 font-bold">{t('attendance.track_attendance')}</span>
          </div>

          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200 shadow-xs">
              <Calendar size={22} className="stroke-[2.2]" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5 flex-wrap">
                <span>{currentClass.name}</span>
                <span className="px-2 py-0.5 text-xs font-bold rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200">
                  {currentClass.code}
                </span>
                <span className="px-2 py-0.5 text-xs font-bold rounded-md bg-slate-100 text-slate-700">
                  {formatGrade(currentClass.gradeLevel, lang)}
                </span>
              </h1>
              <p className="text-xs text-slate-500 mt-1 flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {currentSubject ? formatSubjectName(currentSubject, lang) : currentClass.subjectName}
                </span>
                <span>•</span>
                <span className="font-medium text-slate-800 dark:text-slate-300">
                  {currentTeacher?.name || currentClass.teacher}
                </span>
                <span>•</span>
                <span className="flex items-center gap-1 text-slate-600 dark:text-slate-400">
                  <Clock size={12} className="text-indigo-600 shrink-0" />
                  <span>{formatScheduleDays(currentClass.days)} ({formatScheduleTime(currentClass.time || currentClass.schedule)})</span>
                </span>
                <span>•</span>
                <span className="flex items-center gap-1 text-slate-600 dark:text-slate-400">
                  <MapPin size={12} className="text-slate-400 shrink-0" />
                  <span>{currentClass.studentLocation || currentClass.room}</span>
                </span>
              </p>
            </div>
          </div>
        </div>

        {/* Header Right Actions */}
        <div className="flex items-center gap-2 flex-wrap self-start sm:self-auto">
          <button
            onClick={handleGoToClassStudents}
            className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:text-indigo-600 hover:border-indigo-300 font-semibold text-xs shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Users size={14} />
            <span>{t('attendance.view_students')} ({numDisplay(displayStudents.length)})</span>
          </button>

          <button
            onClick={handleExportCsv}
            className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:text-emerald-600 hover:border-emerald-300 font-semibold text-xs shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
            title={t('attendance.export_csv')}
          >
            <Download size={14} />
            <span>{t('attendance.export_csv')}</span>
          </button>

          <button
            onClick={handlePrint}
            className="p-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-indigo-600 hover:border-indigo-300 shadow-xs transition-colors cursor-pointer print:hidden"
            title={t('attendance.print_sheet')}
          >
            <Printer size={15} />
          </button>
        </div>
      </div>

      {/* ================= B. ATTENDANCE MANAGEMENT CONTROL TOOLBAR ================= */}
      <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#111C32] border border-slate-200/90 dark:border-[#29364D] shadow-xs transition-colors">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 sm:gap-4 flex-wrap xl:flex-nowrap">
          {/* SECTION A — Class Selection */}
          <div className="flex items-center gap-2.5 min-w-0 w-full sm:w-auto">
            <label htmlFor="attendance-class-select" className="text-xs font-bold text-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0">
              Class:
            </label>
            <div className="relative flex-1 sm:flex-initial w-full sm:w-[220px] md:w-[240px]">
              <select
                id="attendance-class-select"
                value={currentClass.id}
                onChange={(e) => handleClassChange(e.target.value)}
                className="w-full h-9 pl-3 pr-8 text-xs font-bold text-slate-800 dark:text-white bg-slate-50 dark:bg-[#1E293B] border border-slate-200 dark:border-[#29364D] rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-[#4338CA] cursor-pointer shadow-2xs appearance-none truncate"
              >
                {classes.map((cls) => (
                  <option key={cls.id} value={cls.id} className="dark:bg-[#111C32]">
                    {cls.name} ({cls.code})
                  </option>
                ))}
              </select>
              <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            </div>
          </div>

          {/* SECTION B — Attendance View */}
          <div className="flex items-center justify-start sm:justify-center w-full sm:w-auto shrink-0 overflow-x-auto">
            <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#1E293B] border border-slate-200 dark:border-[#29364D] shadow-2xs w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setActiveTab('sheet')}
                className={`flex-1 sm:flex-initial px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  activeTab === 'sheet'
                    ? 'bg-[#EEF2FF] dark:bg-indigo-950/70 text-[#4338CA] dark:text-indigo-300 border border-indigo-200/90 dark:border-indigo-800 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-transparent'
                }`}
              >
                <CalendarCheck size={14} className={activeTab === 'sheet' ? 'text-[#4338CA] dark:text-indigo-400' : ''} />
                <span>{lang === 'km' ? t('attendance.tab_daily_sheet') : 'Daily Attendance'}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('history')}
                className={`flex-1 sm:flex-initial px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  activeTab === 'history'
                    ? 'bg-[#EEF2FF] dark:bg-indigo-950/70 text-[#4338CA] dark:text-indigo-300 border border-indigo-200/90 dark:border-indigo-800 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-transparent'
                }`}
              >
                <History size={14} className={activeTab === 'history' ? 'text-[#4338CA] dark:text-indigo-400' : ''} />
                <span>{lang === 'km' ? t('attendance.tab_history') : 'Attendance History & Summaries'}</span>
              </button>
            </div>
          </div>

          {/* SECTION C — Attendance Date */}
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap justify-start lg:justify-end w-full sm:w-auto shrink-0">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0">
              {t('attendance.attendance_date', 'Attendance Date:')}
            </span>

            {/* Date Control Group with Today Button */}
            <div className="flex items-center gap-2">
              <div className="flex items-center rounded-xl border border-slate-200 dark:border-[#29364D] bg-slate-50 dark:bg-[#1E293B] p-0.5 shadow-2xs">
                <button
                  type="button"
                  onClick={() => shiftDate(-1)}
                  className="w-8 h-8 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-[#4338CA] dark:hover:text-indigo-400 hover:bg-white dark:hover:bg-[#111C32] rounded-lg transition-colors cursor-pointer"
                  title={t('attendance.prev_day', 'Previous Day')}
                  aria-label="Previous Day"
                >
                  <ChevronLeft size={16} />
                </button>

                <div className="relative flex items-center px-2 py-1 gap-1.5 bg-white dark:bg-[#111C32] rounded-lg border border-slate-200/80 dark:border-[#29364D] mx-0.5 shadow-2xs">
                  <Calendar size={13} className="text-[#4338CA] dark:text-indigo-400 shrink-0 pointer-events-none" />
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => {
                      if (e.target.value) {
                        setSelectedDate(e.target.value);
                        if (activeTab === 'history') setActiveTab('sheet');
                      }
                    }}
                    className="text-xs font-bold text-slate-800 dark:text-white bg-transparent border-0 focus:outline-hidden cursor-pointer"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => shiftDate(1)}
                  className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-[#4338CA] dark:hover:text-indigo-400 hover:bg-white dark:hover:bg-[#111C32] transition-colors cursor-pointer"
                  title={t('attendance.next_day', 'Next Day')}
                  aria-label="Next Day"
                >
                  <ChevronRight size={16} />
                </button>
              </div>

              {/* Compact Today Button */}
              <button
                type="button"
                onClick={setDateToToday}
                className={`px-3 h-8.5 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center justify-center shrink-0 ${
                  isTodaySelected
                    ? 'bg-[#4338CA] text-white border-[#4338CA] shadow-xs'
                    : 'bg-white dark:bg-[#111C32] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-[#29364D] hover:bg-slate-50 dark:hover:bg-[#1E293B] hover:border-slate-300'
                }`}
                title={t('attendance.today', 'Today')}
              >
                <span>{t('attendance.today', 'Today')}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ================= C. ATTENDANCE STATISTICS (REQUIREMENT 3) ================= */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {/* Card 1: Total Enrolled */}
        <div className="p-3.5 rounded-2xl bg-white border border-slate-200/90 shadow-xs">
          <span className="text-[11px] font-semibold text-slate-500 block mb-1">
            {t('attendance.stat_total_students')}
          </span>
          <div className="text-2xl font-extrabold text-slate-900">{numDisplay(stats.total)}</div>
          <span className="text-[10px] text-slate-400 mt-0.5 block">{t('attendance.overall_class_rate')}</span>
        </div>

        {/* Card 2: Present */}
        <div className="p-3.5 rounded-2xl bg-white border border-slate-200/90 shadow-xs">
          <span className="text-[11px] font-semibold text-emerald-700 block mb-1">
            {t('attendance.stat_present')}
          </span>
          <div className="text-2xl font-extrabold text-emerald-600 flex items-center justify-between">
            <span>{numDisplay(stats.present)}</span>
            <CheckCircle2 size={18} className="text-emerald-500" />
          </div>
          <span className="text-[10px] text-emerald-700/80 font-medium mt-0.5 block">
            {stats.total > 0 ? numDisplay(Math.round((stats.present / stats.total) * 100)) : 100}% of roster
          </span>
        </div>

        {/* Card 3: Late */}
        <div className="p-3.5 rounded-2xl bg-white border border-slate-200/90 shadow-xs">
          <span className="text-[11px] font-semibold text-amber-700 block mb-1">
            {t('attendance.stat_late')}
          </span>
          <div className="text-2xl font-extrabold text-amber-600 flex items-center justify-between">
            <span>{numDisplay(stats.late)}</span>
            <Clock size={18} className="text-amber-500" />
          </div>
          <span className="text-[10px] text-amber-700/80 font-medium mt-0.5 block">
            {stats.total > 0 ? numDisplay(Math.round((stats.late / stats.total) * 100)) : 0}% of roster
          </span>
        </div>

        {/* Card 4: Excused */}
        <div className="p-3.5 rounded-2xl bg-white border border-slate-200/90 shadow-xs">
          <span className="text-[11px] font-semibold text-sky-700 block mb-1">
            {t('attendance.stat_excused')}
          </span>
          <div className="text-2xl font-extrabold text-sky-600 flex items-center justify-between">
            <span>{numDisplay(stats.excused)}</span>
            <ShieldCheck size={18} className="text-sky-500" />
          </div>
          <span className="text-[10px] text-sky-700/80 font-medium mt-0.5 block">
            Approved leaves
          </span>
        </div>

        {/* Card 5: Absent */}
        <div className="p-3.5 rounded-2xl bg-white border border-slate-200/90 shadow-xs">
          <span className="text-[11px] font-semibold text-rose-700 block mb-1">
            {t('attendance.stat_absent')}
          </span>
          <div className="text-2xl font-extrabold text-rose-600 flex items-center justify-between">
            <span>{numDisplay(stats.absent)}</span>
            <XCircle size={18} className="text-rose-500" />
          </div>
          <span className="text-[10px] text-rose-700/80 font-medium mt-0.5 block">
            SMS notification
          </span>
        </div>

        {/* Card 6: Effective Rate */}
        <div className="p-3.5 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white shadow-xs">
          <span className="text-[11px] font-semibold text-emerald-100 block mb-1">
            {t('attendance.stat_rate')}
          </span>
          <div className="text-2xl font-black">{formatAttendanceRate(stats.rate, lang)}</div>
          <div className="w-full bg-white/20 h-1.5 rounded-full mt-1.5 overflow-hidden">
            <div
              className="bg-white h-full rounded-full transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(0, stats.rate))}%` }}
            />
          </div>
        </div>
      </div>

      {/* ================= D. TAB 1: DAILY ATTENDANCE SHEET (REQUIREMENT 4) ================= */}
      {activeTab === 'sheet' && (
        <div className="p-5 rounded-2xl bg-white border border-slate-200/90 shadow-xs space-y-4">
          {/* Audit banner & schedule status notification */}
          {isLoadingAttendance ? (
            <div className="flex items-center gap-2.5 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
              <Loader2 size={16} className="animate-spin text-indigo-600 shrink-0" />
              <span>Loading attendance records from MySQL for {selectedDate}...</span>
            </div>
          ) : isRecordedInDb ? (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs">
                <div className="flex items-center gap-2.5 text-emerald-900 dark:text-emerald-200">
                  <CheckCircle2 size={18} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <div>
                    <div className="font-bold flex items-center gap-2 flex-wrap">
                      <span>Attendance Recorded in MySQL</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-200/80 dark:bg-emerald-900/80 text-emerald-900 dark:text-emerald-200">
                        Saved in Database
                      </span>
                      {isToday && attStatus?.status === 'EXPIRED' && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-200/80 dark:bg-rose-900/80 text-rose-900 dark:text-rose-200">
                          Window Closed (Read-Only)
                        </span>
                      )}
                    </div>
                    <span className="text-emerald-700 dark:text-emerald-300 block text-[11px] mt-0.5">
                      Originally recorded by <strong>{backendAttendanceData?.recordedBy || attStatus?.recordedBy || 'Teacher'}</strong> ({backendAttendanceData?.recordedAt || attStatus?.recordedAt || selectedDate}). {isToday && attStatus?.status === 'EXPIRED' ? 'Historical attendance records are preserved and viewable.' : 'Any updates will update this record without creating duplicates.'}
                    </span>
                  </div>
                </div>

                <span className="text-emerald-800 dark:text-emerald-300 font-semibold text-[11px] shrink-0 self-start sm:self-auto bg-emerald-100 dark:bg-emerald-900/40 px-2.5 py-1 rounded-lg">
                  {displayStudents.length} Students Tracked
                </span>
              </div>

              {isToday && attStatus?.status === 'EXPIRED' && userRole === 'admin' && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                  <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200">
                    <ShieldAlert size={16} className="text-amber-600 shrink-0" />
                    <span>
                      <strong>Administrator Schedule Override:</strong> Authorizes updating recorded attendance outside the regular schedule window ({attStatus?.schedule?.startTime} – {attStatus?.schedule?.endTime}). This action is logged to the security audit.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsAdminOverride(!isAdminOverride)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold shrink-0 transition-colors cursor-pointer ${
                      isAdminOverride
                        ? 'bg-amber-600 hover:bg-amber-700 text-white shadow-xs'
                        : 'bg-white dark:bg-[#1E293B] text-amber-800 dark:text-amber-300 border border-amber-300 hover:bg-amber-100'
                    }`}
                  >
                    {isAdminOverride ? 'Override Enabled' : 'Enable Admin Override'}
                  </button>
                </div>
              )}
            </div>
          ) : isToday && attStatus?.status === 'EXPIRED' ? (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs">
                <div className="flex items-center gap-2.5 text-rose-900 dark:text-rose-200">
                  <Lock size={18} className="text-rose-600 dark:text-rose-400 shrink-0" />
                  <div>
                    <div className="font-bold flex items-center gap-2 flex-wrap">
                      <span>Attendance Window Closed ({attStatus?.schedule?.startTime} – {attStatus?.schedule?.endTime})</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-200/80 dark:bg-rose-900/80 text-rose-900 dark:text-rose-200">
                        Window Closed
                      </span>
                    </div>
                    <span className="text-rose-700 dark:text-rose-300 block text-[11px] mt-0.5">
                      The scheduled attendance window for <strong>{currentClass.name}</strong> on {selectedDate} closed at {attStatus?.schedule?.endTime} (Cambodia Time). Attendance submissions are locked.
                    </span>
                  </div>
                </div>
                <span className="text-rose-800 dark:text-rose-300 font-semibold text-[11px] shrink-0 self-start sm:self-auto bg-rose-100 dark:bg-rose-900/40 px-2.5 py-1 rounded-lg">
                  Closed at {attStatus?.schedule?.endTime}
                </span>
              </div>

              {userRole === 'admin' && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                  <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200">
                    <ShieldAlert size={16} className="text-amber-600 shrink-0" />
                    <span>
                      <strong>Administrator Schedule Override:</strong> Authorizes recording attendance after the window has closed. This action is logged to the security audit.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsAdminOverride(!isAdminOverride)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold shrink-0 transition-colors cursor-pointer ${
                      isAdminOverride
                        ? 'bg-amber-600 hover:bg-amber-700 text-white shadow-xs'
                        : 'bg-white dark:bg-[#1E293B] text-amber-800 dark:text-amber-300 border border-amber-300 hover:bg-amber-100'
                    }`}
                  >
                    {isAdminOverride ? 'Override Enabled' : 'Enable Admin Override'}
                  </button>
                </div>
              )}
            </div>
          ) : isToday && attStatus?.status === 'NOT_STARTED' ? (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs">
                <div className="flex items-center gap-2.5 text-amber-900 dark:text-amber-200">
                  <Clock size={18} className="text-amber-600 dark:text-amber-400 shrink-0" />
                  <div>
                    <div className="font-bold flex items-center gap-2 flex-wrap">
                      <span>Attendance Window Not Yet Open ({attStatus?.schedule?.startTime} – {attStatus?.schedule?.endTime})</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-200/80 dark:bg-amber-900/80 text-amber-900 dark:text-amber-200">
                        Not Started
                      </span>
                    </div>
                    <span className="text-amber-700 dark:text-amber-300 block text-[11px] mt-0.5">
                      This class is scheduled to begin at <strong>{attStatus?.schedule?.startTime}</strong> (Cambodia Time). Attendance tracking will open at {attStatus?.schedule?.startTime}.
                    </span>
                  </div>
                </div>
                <span className="text-amber-800 dark:text-amber-300 font-semibold text-[11px] shrink-0 self-start sm:self-auto bg-amber-100 dark:bg-amber-900/40 px-2.5 py-1 rounded-lg">
                  Opens at {attStatus?.schedule?.startTime}
                </span>
              </div>

              {userRole === 'admin' && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                  <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200">
                    <ShieldAlert size={16} className="text-amber-600 shrink-0" />
                    <span>
                      <strong>Administrator Schedule Override:</strong> Authorizes early attendance recording before class start. This action is logged to the security audit.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsAdminOverride(!isAdminOverride)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold shrink-0 transition-colors cursor-pointer ${
                      isAdminOverride
                        ? 'bg-amber-600 hover:bg-amber-700 text-white shadow-xs'
                        : 'bg-white dark:bg-[#1E293B] text-amber-800 dark:text-amber-300 border border-amber-300 hover:bg-amber-100'
                    }`}
                  >
                    {isAdminOverride ? 'Override Enabled' : 'Enable Admin Override'}
                  </button>
                </div>
              )}
            </div>
          ) : attStatus?.status === 'SCHEDULED_FUTURE' ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-xs">
              <div className="flex items-center gap-2.5 text-indigo-900 dark:text-indigo-200">
                <Clock size={18} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                <div>
                  <div className="font-bold flex items-center gap-2">
                    <span>Future Scheduled Session ({selectedDate})</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-200/80 dark:bg-indigo-900/80 text-indigo-900 dark:text-indigo-200">
                      Upcoming Date
                    </span>
                  </div>
                  <span className="text-indigo-700 dark:text-indigo-300 block text-[11px] mt-0.5">
                    Class is scheduled on {attStatus.schedule?.weekday}. You can mark and submit attendance for this upcoming session.
                  </span>
                </div>
              </div>
              <span className="text-indigo-800 dark:text-indigo-300 font-semibold text-[11px] shrink-0 self-start sm:self-auto bg-indigo-100 dark:bg-indigo-900/40 px-2.5 py-1 rounded-lg">
                Ready for Submission
              </span>
            </div>
          ) : attStatus?.status === 'NO_CLASS_TODAY' ? (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-100 dark:bg-[#1E293B] border border-slate-200 dark:border-[#29364D] text-xs">
                <div className="flex items-center gap-2.5 text-slate-800 dark:text-[#CBD5E1]">
                  <CalendarOff size={18} className="text-slate-500 shrink-0" />
                  <div>
                    <div className="font-bold flex items-center gap-2 flex-wrap">
                      <span>No Class Scheduled ({attStatus.schedule?.weekday || selectedDate})</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-200 dark:bg-[#29364D] text-slate-700 dark:text-slate-300">
                        Non-Scheduled Day
                      </span>
                    </div>
                    <span className="text-slate-600 dark:text-slate-400 block text-[11px] mt-0.5">
                      {currentClass.name} is not normally scheduled on <strong>{attStatus.schedule?.weekday}</strong>. Normal schedule: <strong>{attStatus.schedule?.days}</strong>.
                    </span>
                  </div>
                </div>
                <span className="text-slate-600 dark:text-slate-400 font-semibold text-[11px] shrink-0 self-start sm:self-auto bg-slate-200/70 dark:bg-[#29364D] px-2.5 py-1 rounded-lg">
                  No Session
                </span>
              </div>

              {userRole === 'admin' && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                  <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200">
                    <ShieldAlert size={16} className="text-amber-600 shrink-0" />
                    <span>
                      <strong>Administrator Schedule Override:</strong> Authorizes recording attendance on a non-scheduled day. This action is logged to the security audit.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsAdminOverride(!isAdminOverride)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold shrink-0 transition-colors cursor-pointer ${
                      isAdminOverride
                        ? 'bg-amber-600 hover:bg-amber-700 text-white shadow-xs'
                        : 'bg-white dark:bg-[#1E293B] text-amber-800 dark:text-amber-300 border border-amber-300 hover:bg-amber-100'
                    }`}
                  >
                    {isAdminOverride ? 'Override Enabled' : 'Enable Admin Override'}
                  </button>
                </div>
              )}
            </div>
          ) : attStatus?.status === 'PAST_UNRECORDED' ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs">
              <div className="flex items-center gap-2.5 text-amber-900 dark:text-amber-200">
                <AlertCircle size={18} className="text-amber-600 dark:text-amber-400 shrink-0" />
                <div>
                  <div className="font-bold flex items-center gap-2">
                    <span>Attendance Not Recorded for Past Date ({selectedDate})</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-200/80 dark:bg-amber-900/80 text-amber-900 dark:text-amber-200">
                      Pending Record
                    </span>
                  </div>
                  <span className="text-amber-700 dark:text-amber-300 block text-[11px] mt-0.5">
                    No attendance was submitted for this date yet. You can record and submit retrospective attendance now.
                  </span>
                </div>
              </div>
              <span className="text-amber-800 dark:text-amber-300 font-semibold text-[11px] shrink-0 self-start sm:self-auto bg-amber-100 dark:bg-amber-900/40 px-2.5 py-1 rounded-lg">
                Pending Submission
              </span>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs">
              <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200">
                <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                <span>
                  <strong>Attendance Window Open:</strong> {selectedDate} ({attStatus?.schedule?.startTime} – {attStatus?.schedule?.endTime} Cambodia Time) • Window closes at {attStatus?.schedule?.endTime}
                </span>
              </div>
              <span className="text-emerald-700 dark:text-emerald-300 font-semibold text-[11px]">
                Ready to Record
              </span>
            </div>
          )}

          {/* Roster Controls: Bulk Mark, Search, Filter */}
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 pt-1">
            {/* Search */}
            <div className="relative flex-1 max-w-md">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={t('attendance.search_student_placeholder')}
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-800 text-xs placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600"
              />
            </div>

            {/* Quick Bulk Actions */}
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                disabled={!canSubmit}
                onClick={() => handleMarkAll('Present')}
                className={`px-3 py-1.5 rounded-lg border font-bold text-xs flex items-center gap-1 transition-colors ${
                  !canSubmit
                    ? 'bg-slate-100 dark:bg-[#1E293B] text-slate-400 dark:text-slate-500 border-slate-200 dark:border-[#29364D] cursor-not-allowed opacity-60'
                    : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border-emerald-200 cursor-pointer'
                }`}
                title={!canSubmit ? (attStatus?.tooltip || 'Attendance window closed') : undefined}
              >
                <CheckCircle2 size={13} />
                <span>{t('attendance.mark_all_present', 'Mark All Present')}</span>
              </button>

              <button
                type="button"
                disabled={!canSubmit}
                onClick={() => handleMarkAll('Absent')}
                className={`px-3 py-1.5 rounded-lg border font-bold text-xs flex items-center gap-1 transition-colors ${
                  !canSubmit
                    ? 'bg-slate-100 dark:bg-[#1E293B] text-slate-400 dark:text-slate-500 border-slate-200 dark:border-[#29364D] cursor-not-allowed opacity-60'
                    : 'bg-rose-50 text-rose-700 hover:bg-rose-100 border-rose-200 cursor-pointer'
                }`}
                title={!canSubmit ? (attStatus?.tooltip || 'Attendance window closed') : undefined}
              >
                <XCircle size={13} />
                <span>{t('attendance.mark_all_absent', 'Mark All Absent')}</span>
              </button>

              {/* Status Filter */}
              <div className="flex items-center gap-1 text-xs">
                <Filter size={13} className="text-slate-400" />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 bg-white font-medium focus:outline-hidden"
                >
                  <option value="All">{t('attendance.filter_all')}</option>
                  <option value="Present">{t('attendance.status_present')}</option>
                  <option value="Late">{t('attendance.status_late')}</option>
                  <option value="Excused">{t('attendance.status_excused')}</option>
                  <option value="Absent">{t('attendance.status_absent')}</option>
                </select>
              </div>
            </div>
          </div>

          {/* Table Container (Desktop: md+) */}
          <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-100 dark:border-[#29364D]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 dark:bg-[#0E1729] border-b border-slate-200 dark:border-[#29364D] text-slate-600 dark:text-[#94A3B8] font-bold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-3.5 w-12 text-center">{t('attendance.col_photo')}</th>
                  <th className="py-3 px-3.5">{t('attendance.col_student_name')}</th>
                  <th className="py-3 px-3.5">{t('attendance.col_student_id')}</th>
                  <th className="py-3 px-3.5 min-w-[280px]">{t('attendance.col_status')}</th>
                  <th className="py-3 px-3.5 min-w-[200px]">{t('attendance.col_remarks')}</th>
                  <th className="py-3 px-3.5 text-right">{t('attendance.col_attendance_rate')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#29364D] text-slate-800 dark:text-[#CBD5E1]">
                {isLoadingAttendance ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400 dark:text-[#64748B]">
                      <Loader2 size={24} className="mx-auto text-indigo-600 animate-spin mb-2" />
                      <p className="font-semibold text-xs">Loading class roster and attendance records from MySQL...</p>
                    </td>
                  </tr>
                ) : filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400 dark:text-[#64748B]">
                      <Users size={32} className="mx-auto text-slate-300 dark:text-slate-600 mb-2" />
                      <p className="font-semibold text-xs">No students match current search/filter.</p>
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((st) => {
                    const studentRecord = sheetData[st.id] || { status: 'Present', remarks: '' };
                    const currentStatus = studentRecord.status;

                    return (
                      <tr
                        key={st.id}
                        className={`hover:bg-slate-50/70 dark:hover:bg-[#1E293B]/60 transition-colors ${
                          currentStatus === 'Absent'
                            ? 'bg-rose-50/30 dark:bg-rose-950/20'
                            : currentStatus === 'Late'
                            ? 'bg-amber-50/20 dark:bg-amber-950/20'
                            : currentStatus === 'Excused'
                            ? 'bg-sky-50/20 dark:bg-sky-950/20'
                            : ''
                        }`}
                      >
                        {/* 1. Photo */}
                        <td className="py-3 px-3.5 text-center">
                          <img
                            src={st.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(st.name)}&background=e0e7ff&color=4338ca`}
                            alt={st.name}
                            className="w-9 h-9 rounded-full object-cover mx-auto ring-1 ring-slate-200 dark:ring-slate-700 shadow-xs"
                          />
                        </td>

                        {/* 2. Student Name */}
                        <td className="py-3 px-3.5">
                          <div className="font-bold text-slate-900 dark:text-[#F8FAFC] text-sm">
                            {formatStudentName(st, lang)}
                          </div>
                          <div className="text-[11px] text-slate-400 dark:text-[#94A3B8] mt-0.5 flex items-center gap-1.5">
                            <span>{formatGrade(st.grade, lang)}</span>
                            <span>•</span>
                            <span>{st.gender === 'Female' ? 'ស្រី' : 'ប្រុស'}</span>
                          </div>
                        </td>

                        {/* 3. Student ID */}
                        <td className="py-3 px-3.5">
                          <span className="font-mono text-slate-600 dark:text-[#CBD5E1] bg-slate-100 dark:bg-[#1E293B] px-2 py-0.5 rounded text-[11px] font-semibold border border-slate-200 dark:border-[#29364D]">
                            {st.id}
                          </span>
                        </td>

                        {/* 4. Interactive Attendance Controls */}
                        <td className="py-3 px-3.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {/* Present */}
                            <button
                              type="button"
                              disabled={!canSubmit}
                              onClick={() => handleStatusChange(st.id, 'Present')}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                                !canSubmit
                                  ? currentStatus === 'Present'
                                    ? 'bg-emerald-600 text-white opacity-80 cursor-not-allowed'
                                    : 'bg-slate-100 dark:bg-[#1E293B] text-slate-400 dark:text-slate-500 cursor-not-allowed opacity-50'
                                  : currentStatus === 'Present'
                                  ? 'bg-emerald-600 text-white shadow-xs ring-2 ring-emerald-500/20 cursor-pointer'
                                  : 'bg-slate-100 dark:bg-[#1E293B] text-slate-600 dark:text-[#CBD5E1] hover:bg-emerald-50 hover:text-emerald-700 cursor-pointer'
                              }`}
                            >
                              <CheckCircle2 size={13} />
                              <span>{t('attendance.status_present')}</span>
                            </button>

                            {/* Late */}
                            <button
                              type="button"
                              disabled={!canSubmit}
                              onClick={() => handleStatusChange(st.id, 'Late')}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                                !canSubmit
                                  ? currentStatus === 'Late'
                                    ? 'bg-amber-600 text-white opacity-80 cursor-not-allowed'
                                    : 'bg-slate-100 dark:bg-[#1E293B] text-slate-400 dark:text-slate-500 cursor-not-allowed opacity-50'
                                  : currentStatus === 'Late'
                                  ? 'bg-amber-600 text-white shadow-xs ring-2 ring-amber-500/20 cursor-pointer'
                                  : 'bg-slate-100 dark:bg-[#1E293B] text-slate-600 dark:text-[#CBD5E1] hover:bg-amber-50 hover:text-amber-700 cursor-pointer'
                              }`}
                            >
                              <Clock size={13} />
                              <span>{t('attendance.status_late')}</span>
                            </button>

                            {/* Excused */}
                            <button
                              type="button"
                              disabled={!canSubmit}
                              onClick={() => handleStatusChange(st.id, 'Excused')}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                                !canSubmit
                                  ? currentStatus === 'Excused'
                                    ? 'bg-sky-600 text-white opacity-80 cursor-not-allowed'
                                    : 'bg-slate-100 dark:bg-[#1E293B] text-slate-400 dark:text-slate-500 cursor-not-allowed opacity-50'
                                  : currentStatus === 'Excused'
                                  ? 'bg-sky-600 text-white shadow-xs ring-2 ring-sky-500/20 cursor-pointer'
                                  : 'bg-slate-100 dark:bg-[#1E293B] text-slate-600 dark:text-[#CBD5E1] hover:bg-sky-50 hover:text-sky-700 cursor-pointer'
                              }`}
                            >
                              <ShieldCheck size={13} />
                              <span>{t('attendance.status_excused')}</span>
                            </button>

                            {/* Absent */}
                            <button
                              type="button"
                              disabled={!canSubmit}
                              onClick={() => handleStatusChange(st.id, 'Absent')}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                                !canSubmit
                                  ? currentStatus === 'Absent'
                                    ? 'bg-rose-600 text-white opacity-80 cursor-not-allowed'
                                    : 'bg-slate-100 dark:bg-[#1E293B] text-slate-400 dark:text-slate-500 cursor-not-allowed opacity-50'
                                  : currentStatus === 'Absent'
                                  ? 'bg-rose-600 text-white shadow-xs ring-2 ring-rose-500/20 cursor-pointer'
                                  : 'bg-slate-100 dark:bg-[#1E293B] text-slate-600 dark:text-[#CBD5E1] hover:bg-rose-50 hover:text-rose-700 cursor-pointer'
                              }`}
                            >
                              <XCircle size={13} />
                              <span>{t('attendance.status_absent')}</span>
                            </button>
                          </div>
                        </td>

                        {/* 5. Remarks */}
                        <td className="py-3 px-3.5">
                          <input
                            type="text"
                            disabled={!canSubmit}
                            value={studentRecord.remarks}
                            onChange={(e) => handleRemarksChange(st.id, e.target.value)}
                            placeholder={t('attendance.remarks_placeholder')}
                            className={`w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-slate-800 dark:text-[#F8FAFC] placeholder:text-slate-400 focus:outline-hidden focus:ring-1 focus:ring-indigo-500 ${
                              !canSubmit ? 'bg-slate-50 dark:bg-[#152033] text-slate-500 cursor-not-allowed' : ''
                            }`}
                          />
                        </td>

                        {/* 6. Running Attendance Rate */}
                        <td className="py-3 px-3.5 text-right font-semibold">
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                              (st.attendanceRate || 100) >= 90
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                : (st.attendanceRate || 100) >= 80
                                ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                                : 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                            }`}
                          >
                            {formatAttendanceRate(st.attendanceRate || 100, lang)}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile Attendance Roll-Call Card List (<md) */}
          <div className="block md:hidden divide-y divide-slate-100 dark:divide-[#29364D]">
            {isLoadingAttendance ? (
              <div className="py-10 text-center text-slate-400 dark:text-[#64748B]">
                <Loader2 size={24} className="mx-auto text-indigo-600 animate-spin mb-2" />
                <p className="font-semibold text-xs">Loading class roster and attendance records from MySQL...</p>
              </div>
            ) : filteredStudents.length === 0 ? (
              <div className="py-10 text-center text-slate-400 dark:text-[#64748B]">
                <Users size={32} className="mx-auto text-slate-300 dark:text-slate-600 mb-2" />
                <p className="font-semibold text-xs">No students match current search/filter.</p>
              </div>
            ) : (
              filteredStudents.map((st) => {
                const studentRecord = sheetData[st.id] || { status: 'Present', remarks: '' };
                const currentStatus = studentRecord.status;

                return (
                  <div
                    key={st.id}
                    className={`p-4 space-y-3 transition-colors ${
                      currentStatus === 'Absent'
                        ? 'bg-rose-50/20 dark:bg-rose-950/20'
                        : currentStatus === 'Late'
                        ? 'bg-amber-50/15 dark:bg-amber-950/20'
                        : currentStatus === 'Excused'
                        ? 'bg-sky-50/15 dark:bg-sky-950/20'
                        : 'bg-white dark:bg-[#111C32]'
                    }`}
                  >
                    {/* Student Top Row */}
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={st.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(st.name)}&background=e0e7ff&color=4338ca`}
                          alt={st.name}
                          className="w-10 h-10 rounded-full object-cover shrink-0 ring-1 ring-slate-200 dark:ring-slate-700 shadow-xs"
                        />
                        <div className="min-w-0">
                          <h4 className="font-bold text-sm text-slate-900 dark:text-[#F8FAFC] truncate">
                            {formatStudentName(st, lang)}
                          </h4>
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-400 dark:text-[#94A3B8]">
                            <span className="font-mono">{st.id}</span>
                            <span>•</span>
                            <span>{st.gender === 'Female' ? 'ស្រី' : 'ប្រុស'}</span>
                          </div>
                        </div>
                      </div>

                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                          (st.attendanceRate || 100) >= 90
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                            : (st.attendanceRate || 100) >= 80
                            ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                            : 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                        }`}
                      >
                        {formatAttendanceRate(st.attendanceRate || 100, lang)}
                      </span>
                    </div>

                    {/* 4 Interactive Status Buttons with 44px Touch Target */}
                    <div className="grid grid-cols-2 xs:grid-cols-4 gap-2">
                      <button
                        type="button"
                        disabled={!canSubmit}
                        onClick={() => handleStatusChange(st.id, 'Present')}
                        className={`min-h-[44px] px-2 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                          !canSubmit
                            ? currentStatus === 'Present'
                              ? 'bg-emerald-600 text-white opacity-80 cursor-not-allowed'
                              : 'bg-slate-100 dark:bg-[#1E293B] text-slate-400 dark:text-slate-500 cursor-not-allowed opacity-50'
                            : currentStatus === 'Present'
                            ? 'bg-emerald-600 text-white shadow-xs ring-2 ring-emerald-500/30 cursor-pointer'
                            : 'bg-slate-100 dark:bg-[#1E293B] text-slate-600 dark:text-[#CBD5E1] hover:bg-emerald-50 hover:text-emerald-700 cursor-pointer'
                        }`}
                      >
                        <CheckCircle2 size={15} />
                        <span>{t('attendance.status_present')}</span>
                      </button>

                      <button
                        type="button"
                        disabled={!canSubmit}
                        onClick={() => handleStatusChange(st.id, 'Late')}
                        className={`min-h-[44px] px-2 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                          !canSubmit
                            ? currentStatus === 'Late'
                              ? 'bg-amber-600 text-white opacity-80 cursor-not-allowed'
                              : 'bg-slate-100 dark:bg-[#1E293B] text-slate-400 dark:text-slate-500 cursor-not-allowed opacity-50'
                            : currentStatus === 'Late'
                            ? 'bg-amber-600 text-white shadow-xs ring-2 ring-amber-500/30 cursor-pointer'
                            : 'bg-slate-100 dark:bg-[#1E293B] text-slate-600 dark:text-[#CBD5E1] hover:bg-amber-50 hover:text-amber-700 cursor-pointer'
                        }`}
                      >
                        <Clock size={15} />
                        <span>{t('attendance.status_late')}</span>
                      </button>

                      <button
                        type="button"
                        disabled={!canSubmit}
                        onClick={() => handleStatusChange(st.id, 'Excused')}
                        className={`min-h-[44px] px-2 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                          !canSubmit
                            ? currentStatus === 'Excused'
                              ? 'bg-sky-600 text-white opacity-80 cursor-not-allowed'
                              : 'bg-slate-100 dark:bg-[#1E293B] text-slate-400 dark:text-slate-500 cursor-not-allowed opacity-50'
                            : currentStatus === 'Excused'
                            ? 'bg-sky-600 text-white shadow-xs ring-2 ring-sky-500/30 cursor-pointer'
                            : 'bg-slate-100 dark:bg-[#1E293B] text-slate-600 dark:text-[#CBD5E1] hover:bg-sky-50 hover:text-sky-700 cursor-pointer'
                        }`}
                      >
                        <ShieldCheck size={15} />
                        <span>{t('attendance.status_excused')}</span>
                      </button>

                      <button
                        type="button"
                        disabled={!canSubmit}
                        onClick={() => handleStatusChange(st.id, 'Absent')}
                        className={`min-h-[44px] px-2 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                          !canSubmit
                            ? currentStatus === 'Absent'
                              ? 'bg-rose-600 text-white opacity-80 cursor-not-allowed'
                              : 'bg-slate-100 dark:bg-[#1E293B] text-slate-400 dark:text-slate-500 cursor-not-allowed opacity-50'
                            : currentStatus === 'Absent'
                            ? 'bg-rose-600 text-white shadow-xs ring-2 ring-rose-500/30 cursor-pointer'
                            : 'bg-slate-100 dark:bg-[#1E293B] text-slate-600 dark:text-[#CBD5E1] hover:bg-rose-50 hover:text-rose-700 cursor-pointer'
                        }`}
                      >
                        <XCircle size={15} />
                        <span>{t('attendance.status_absent')}</span>
                      </button>
                    </div>

                    {/* Remarks Input */}
                    <input
                      type="text"
                      disabled={!canSubmit}
                      value={studentRecord.remarks}
                      onChange={(e) => handleRemarksChange(st.id, e.target.value)}
                      placeholder={t('attendance.remarks_placeholder')}
                      className={`w-full min-h-[40px] px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364D] bg-slate-50 dark:bg-[#1E293B] text-slate-800 dark:text-[#F8FAFC] placeholder:text-slate-400 focus:outline-hidden focus:ring-1 focus:ring-indigo-500 ${
                        !canSubmit ? 'bg-slate-100 dark:bg-[#152033] text-slate-500 cursor-not-allowed' : ''
                      }`}
                    />
                  </div>
                );
              })
            )}
          </div>

          {/* Bottom Floating/Sticky Save Action Bar */}
          <div className="pt-4 border-t border-slate-100 dark:border-[#29364D] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
            <div className="flex items-center justify-center sm:justify-start gap-3 text-xs text-slate-500 dark:text-[#94A3B8] flex-wrap">
              <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-bold">
                <CheckCircle2 size={14} /> {numDisplay(stats.present)} {t('attendance.status_present')}
              </span>
              <span>•</span>
              <span className="flex items-center gap-1 text-amber-700 dark:text-amber-400 font-bold">
                <Clock size={14} /> {numDisplay(stats.late)} {t('attendance.status_late')}
              </span>
              <span>•</span>
              <span className="flex items-center gap-1 text-sky-700 dark:text-sky-400 font-bold">
                <ShieldCheck size={14} /> {numDisplay(stats.excused)} {t('attendance.status_excused')}
              </span>
              <span>•</span>
              <span className="flex items-center gap-1 text-rose-700 dark:text-rose-400 font-bold">
                <XCircle size={14} /> {numDisplay(stats.absent)} {t('attendance.status_absent')}
              </span>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-3 w-full sm:w-auto">
              {hasUnsavedChanges && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-amber-600 dark:text-amber-400 font-semibold animate-pulse">
                    Unsaved changes
                  </span>
                  <button
                    type="button"
                    onClick={handleDiscardChanges}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer transition-colors flex items-center gap-1"
                  >
                    <RotateCcw size={12} />
                    <span>Discard</span>
                  </button>
                </div>
              )}

              <button
                type="button"
                disabled={!canSubmit || isSaving || displayStudents.length === 0}
                onClick={handleSaveAttendance}
                title={!canSubmit ? (attStatus?.tooltip || 'Attendance window is closed') : undefined}
                className={`w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-xl text-white font-bold text-xs shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  !canSubmit
                    ? 'bg-slate-400 hover:bg-slate-400 shadow-none'
                    : isRecordedInDb
                    ? 'bg-amber-600 hover:bg-amber-700 shadow-amber-600/20'
                    : 'bg-indigo-600 hover:bg-indigo-700 shadow-indigo-600/20'
                }`}
              >
                {isSaving ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    <span>{t('attendance.saving', 'Saving to MySQL...')}</span>
                  </>
                ) : !canSubmit ? (
                  <>
                    <Lock size={15} />
                    <span>
                      {attStatus?.status === 'NOT_STARTED'
                        ? 'Not Yet Open'
                        : attStatus?.status === 'EXPIRED'
                        ? 'Window Closed'
                        : 'Attendance Locked'}
                    </span>
                  </>
                ) : (
                  <>
                    <Save size={15} />
                    <span>
                      {isRecordedInDb
                        ? 'Update Saved Record'
                        : t('attendance.save_attendance_btn', 'Save Attendance')}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= E. TAB 2: ATTENDANCE HISTORY & SUMMARIES (REQUIREMENT 5) ================= */}
      {activeTab === 'history' && (
        <div className="space-y-6">
          {/* Daily Sessions Log */}
          <div className="p-5 rounded-2xl bg-white border border-slate-200/90 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                  <History size={16} className="text-indigo-600" />
                  <span>{t('attendance.history_title')}</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">{t('attendance.history_subtitle')}</p>
              </div>

              <span className="text-xs font-semibold text-slate-500">
                {t('attendance.sessions_held')}: <strong>{numDisplay(displayHistorySessions.length)}</strong>
              </span>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-100">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Roster Total</th>
                    <th className="py-3 px-4 text-emerald-700">Present</th>
                    <th className="py-3 px-4 text-amber-700">Late</th>
                    <th className="py-3 px-4 text-sky-700">Excused</th>
                    <th className="py-3 px-4 text-rose-700">Absent</th>
                    <th className="py-3 px-4">Attendance Rate</th>
                    <th className="py-3 px-4">Recorded By</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-800">
                  {isLoadingHistory ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-slate-400 font-medium">
                        <div className="flex items-center justify-center gap-2">
                          <Loader2 size={16} className="animate-spin text-indigo-600" />
                          <span>Loading attendance history from MySQL...</span>
                        </div>
                      </td>
                    </tr>
                  ) : displayHistorySessions.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-slate-400 font-medium">
                        {t('attendance.no_history_records')}
                      </td>
                    </tr>
                  ) : (
                    displayHistorySessions.map((session) => (
                      <tr key={session.date} className="hover:bg-slate-50 transition-colors">
                        <td className="py-3 px-4 font-bold text-slate-900">
                          {lang === 'km' ? toKhmerDigits(session.date) : session.date}
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-600">{numDisplay(session.total)}</td>
                        <td className="py-3 px-4 font-bold text-emerald-600">{numDisplay(session.present)}</td>
                        <td className="py-3 px-4 font-bold text-amber-600">{numDisplay(session.late)}</td>
                        <td className="py-3 px-4 font-bold text-sky-600">{numDisplay(session.excused)}</td>
                        <td className="py-3 px-4 font-bold text-rose-600">{numDisplay(session.absent)}</td>
                        <td className="py-3 px-4 font-extrabold text-indigo-700">
                          {formatAttendanceRate(session.rate, lang)}
                        </td>
                        <td className="py-3 px-4 text-slate-500">{session.recordedBy}</td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedDate(session.date);
                              setActiveTab('sheet');
                            }}
                            className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-semibold text-xs transition-colors cursor-pointer"
                          >
                            Load / Edit
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Student Breakdown Table (Requirement 5: Student attendance percentage) */}
          <div className="p-5 rounded-2xl bg-white border border-slate-200/90 shadow-xs space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <Users size={16} className="text-emerald-600" />
                <span>Student Cohort Attendance Percentage</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Detailed record of present, absent, and excused sessions for each enrolled student.
              </p>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-100">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                    <th className="py-3 px-4">Student</th>
                    <th className="py-3 px-4">Student ID</th>
                    <th className="py-3 px-4">Sessions Held</th>
                    <th className="py-3 px-4 text-emerald-700">Present</th>
                    <th className="py-3 px-4 text-amber-700">Late</th>
                    <th className="py-3 px-4 text-sky-700">Excused</th>
                    <th className="py-3 px-4 text-rose-700">Absent</th>
                    <th className="py-3 px-4">Cohort Rate</th>
                    <th className="py-3 px-4 text-right">Standing</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-800">
                  {studentHistoryStats.map((item) => {
                    const isGood = Number(item.rate) >= 80;
                    return (
                      <tr key={item.student.id} className="hover:bg-slate-50 transition-colors">
                        <td className="py-3 px-4 font-bold text-slate-900">
                          {formatStudentName(item.student, lang)}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600">{getOfficialStudentId(item.student)}</td>
                        <td className="py-3 px-4 font-medium text-slate-600">{numDisplay(item.totalSessions)}</td>
                        <td className="py-3 px-4 font-bold text-emerald-600">{numDisplay(item.present)}</td>
                        <td className="py-3 px-4 font-bold text-amber-600">{numDisplay(item.late)}</td>
                        <td className="py-3 px-4 font-bold text-sky-600">{numDisplay(item.excused)}</td>
                        <td className="py-3 px-4 font-bold text-rose-600">{numDisplay(item.absent)}</td>
                        <td className="py-3 px-4 font-extrabold text-indigo-700">
                          {formatAttendanceRate(item.rate, lang)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                              isGood
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border border-rose-200'
                            }`}
                          >
                            {isGood ? t('attendance.good_standing') : t('attendance.attendance_warning')}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
};
