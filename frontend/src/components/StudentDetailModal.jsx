import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, 
  Mail, 
  Phone, 
  FileText,
  Send,
  Receipt,
  CreditCard,
  PlusCircle,
  CheckCircle2,
  Clock,
  Calendar,
  GraduationCap,
  User,
  BookOpen,
  Award,
  Activity,
  XCircle,
  ShieldCheck,
  RotateCcw,
  CalendarOff,
  Filter,
  Loader2,
  Eye,
  Download,
  ImageDown,
  Printer,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  ExternalLink
} from 'lucide-react';
import { useApp } from '../context/useApp';
import { useAuth } from '../context/AuthContext';
import { StatusBadge } from './ui/StatusBadge';
import { formatGrade, formatStudentName, formatAttendanceRate } from '../utils/formatters';
import { getOfficialStudentId } from '../utils/studentId';
import { getStudentAvatarUrl, DEFAULT_STUDENT_AVATAR } from '../constants/avatars';
import { PaymentService, EnrollmentService } from '../services/api';
import { scoreService, calculateScoreMetrics } from '../services/scoreService';
import { attendanceService } from '../services/attendanceService';
import { exportReceiptToSinglePagePdf, exportReceiptToJpg } from '../services/pdfGenerator';
import { EccPaymentReceipt } from './payments/EccPaymentReceipt';
import { ReceiptPreviewModal } from './payments/ReceiptPreviewModal';
import { PaymentSuccessModal } from './payments/PaymentSuccessModal';
import { deriveStudySessionFromClass } from '../utils/studySession';

const getTodayPhnomPenh = () => {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Phnom_Penh' }).format(new Date());
  } catch {
    return new Date().toISOString().split('T')[0];
  }
};

const createIdempotencyKey = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `PAY-${crypto.randomUUID()}`;
  }
  return `PAY-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
};

export const StudentDetailModal = () => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { selectedStudent, setSelectedStudent, updateStudentStatus, syncStudentPaymentStatus, addToast, classes = [] } = useApp();
  const { user: authUser, role: authRole } = useAuth();
  const canConfirmPayments = authRole === 'admin';
  
  // Tab State: 'overview' | 'enrollment' | 'academic' | 'attendance' | 'tuition' | 'guardian'
  const [activeTab, setActiveTab] = useState('overview');

  // Real Database Payment State
  const [paymentData, setPaymentData] = useState(null);
  const [loadingPayment, setLoadingPayment] = useState(false);
  const [isRecordModalOpen, setIsRecordModalOpen] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('Cash');
  const [payDate, setPayDate] = useState(getTodayPhnomPenh());
  const [payCurrency, setPayCurrency] = useState('USD');
  const [payExchangeRate, setPayExchangeRate] = useState('4100');
  const [payPayerName, setPayPayerName] = useState('');
  const [payReferenceNo, setPayReferenceNo] = useState('');
  const [payNote, setPayNote] = useState('');
  const [payStudyPeriodLabel, setPayStudyPeriodLabel] = useState('');
  const [payStudyPeriodStart, setPayStudyPeriodStart] = useState('');
  const [payStudyPeriodEnd, setPayStudyPeriodEnd] = useState('');
  const [payNextPaymentDate, setPayNextPaymentDate] = useState('');
  const [showFeeBreakdown, setShowFeeBreakdown] = useState(false);
  const [payBookFee, setPayBookFee] = useState('0');
  const [payRegistrationFee, setPayRegistrationFee] = useState('0');
  const [payOtherFee, setPayOtherFee] = useState('0');
  const [payDiscount, setPayDiscount] = useState('0');
  const [payIdempotencyKey, setPayIdempotencyKey] = useState(createIdempotencyKey);
  const [payFormError, setPayFormError] = useState('');
  const [submittingPay, setSubmittingPay] = useState(false);

  // Official Receipt Modals & Direct PDF Export State
  const [successReceipt, setSuccessReceipt] = useState(null);
  const [previewReceipt, setPreviewReceipt] = useState(null);
  const [directExportReceipt, setDirectExportReceipt] = useState(null);
  const [isExportingReceiptPdf, setIsExportingReceiptPdf] = useState(false);
  const [isExportingReceiptJpg, setIsExportingReceiptJpg] = useState(false);
  const directReceiptRef = useRef(null);
  const paymentHistoryRef = useRef(null);

  // Real Database Score / Assessment State
  const [scoreRecord, setScoreRecord] = useState(null);
  const [loadingScores, setLoadingScores] = useState(false);

  // Real Database Class Enrollments State
  const [studentEnrollments, setStudentEnrollments] = useState(null);
  const [loadingEnrollments, setLoadingEnrollments] = useState(false);

  // Real Database Attendance History State
  const [attendanceData, setAttendanceData] = useState(null);
  const [loadingAttendance, setLoadingAttendance] = useState(false);
  const [attendanceClassFilter, setAttendanceClassFilter] = useState('All');

  // Initialize or restore active tab based on selectedStudent._initialTab / _openRecordPayment / _focusSection
  useEffect(() => {
    if (selectedStudent?._initialTab) {
      setActiveTab(selectedStudent._initialTab);
    } else {
      setActiveTab('overview');
    }
    setPayFormError('');
    setSuccessReceipt(null);
    setPreviewReceipt(null);
    if (selectedStudent?._openRecordPayment && canConfirmPayments) {
      setIsRecordModalOpen(true);
      setPayIdempotencyKey(createIdempotencyKey());
      setPayDate(getTodayPhnomPenh());
      setPayPayerName(selectedStudent.guardianName || selectedStudent.name || '');
    } else {
      setIsRecordModalOpen(false);
    }
    if (selectedStudent?._focusSection === 'history') {
      setTimeout(() => {
        paymentHistoryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 250);
    }
  }, [selectedStudent, canConfirmPayments]);

  const fetchStudentAttendance = useCallback((studentId) => {
    if (!studentId) return;
    setLoadingAttendance(true);
    attendanceService.getAttendance(studentId)
      .then((res) => {
        const payload = res?.data || res;
        setAttendanceData(payload);
      })
      .catch((err) => {
        console.warn('Could not load student attendance history:', err);
        setAttendanceData(null);
      })
      .finally(() => {
        setLoadingAttendance(false);
      });
  }, []);

  useEffect(() => {
    if (!selectedStudent?.id) {
      setPaymentData(null);
      setScoreRecord(null);
      setStudentEnrollments(null);
      setAttendanceData(null);
      return;
    }
    let isMounted = true;
    setLoadingPayment(true);
    setLoadingScores(true);
    setLoadingEnrollments(true);

    EnrollmentService.getByStudentId(selectedStudent.id)
      .then((res) => {
        if (isMounted && res?.data) {
          setStudentEnrollments(res.data);
        }
      })
      .catch((err) => {
        console.warn('Could not load student enrollments:', err);
        if (isMounted) setStudentEnrollments(null);
      })
      .finally(() => {
        if (isMounted) setLoadingEnrollments(false);
      });

    PaymentService.getStudentPayments(selectedStudent.id)
      .then((res) => {
        if (isMounted && res?.data) {
          setPaymentData(res.data);
        }
      })
      .catch((err) => {
        console.warn('Could not load student payments:', err);
      })
      .finally(() => {
        if (isMounted) setLoadingPayment(false);
      });

    scoreService.getStudentScores(selectedStudent.id)
      .then((res) => {
        if (isMounted) {
          setScoreRecord(res?.data || null);
        }
      })
      .catch((err) => {
        console.warn('Could not load student scores:', err);
        if (isMounted) setScoreRecord(null);
      })
      .finally(() => {
        if (isMounted) setLoadingScores(false);
      });

    // Fetch authoritative live attendance records from MySQL
    fetchStudentAttendance(selectedStudent.id);

    return () => { isMounted = false; };
  }, [selectedStudent?.id, fetchStudentAttendance]);

  const handleRefreshAttendance = () => {
    if (!selectedStudent?.id) return;
    fetchStudentAttendance(selectedStudent.id);
    addToast({
      type: 'info',
      title: 'Attendance Refreshed',
      message: 'Student attendance records reloaded from database.'
    });
  };

  // Dynamically resolve student's active enrolled class(es)
  const enrolledClassesList = useMemo(() => {
    if (!selectedStudent) return [];

    // 1. From real database enrollments if available
    if (Array.isArray(studentEnrollments) && studentEnrollments.length > 0) {
      const dbClasses = studentEnrollments
        .map((e) => e.class_name || e.className || e.name)
        .filter(Boolean);
      if (dbClasses.length > 0) return [...new Set(dbClasses)];
    }

    // 2. From AppContext active classes
    if (Array.isArray(classes) && classes.length > 0) {
      const activeEnrolled = classes
        .filter((c) => {
          if (c.status === 'Archived') return false;
          const ids = Array.isArray(c.enrolledStudentIds) ? c.enrolledStudentIds : [];
          return ids.includes(selectedStudent.id) || ids.includes(selectedStudent.studentId);
        })
        .map((c) => c.name)
        .filter(Boolean);
      if (activeEnrolled.length > 0) return [...new Set(activeEnrolled)];
    }

    // 3. Fallback: check if student has classId
    if (selectedStudent.classId && Array.isArray(classes)) {
      const cls = classes.find((c) => c.id === selectedStudent.classId);
      if (cls?.name) return [cls.name];
    }

    // 4. Fallback: check if student has className
    if (selectedStudent.className) {
      return [selectedStudent.className];
    }

    return [];
  }, [selectedStudent, studentEnrollments, classes]);

  const assessmentItems = useMemo(() => {
    if (scoreRecord && Array.isArray(scoreRecord.items) && scoreRecord.items.length > 0) {
      return scoreRecord.items;
    }
    return [];
  }, [scoreRecord]);

  const scoreMetrics = useMemo(() => {
    if (assessmentItems.length === 0) {
      return { totalMax: 100, totalObtained: null, partialObtained: 0, percentage: null, grade: null, isComplete: false, hasAnyEntered: false };
    }
    return calculateScoreMetrics(assessmentItems);
  }, [assessmentItems]);

  const totalMax = scoreRecord?.max_score ? Number(scoreRecord.max_score) : scoreMetrics.totalMax;
  const isComplete = scoreMetrics.isComplete || (scoreRecord?.total_score !== null && scoreRecord?.total_score !== undefined && scoreRecord?.status === 'Evaluated');
  const totalEarned = isComplete ? (scoreRecord?.total_score !== null && scoreRecord?.total_score !== undefined ? Number(scoreRecord.total_score) : scoreMetrics.totalObtained) : null;
  const percentage = isComplete ? (scoreRecord?.percentage !== null && scoreRecord?.percentage !== undefined ? Number(scoreRecord.percentage) : scoreMetrics.percentage) : null;
  const finalGrade = isComplete ? (scoreRecord?.grade || scoreMetrics.grade) : null;

  const openRecordPaymentForm = () => {
    if (!canConfirmPayments) {
      addToast({ type: 'error', title: 'Permission Required', message: 'Only authorized administrators can confirm and record payments.' });
      return;
    }
    const nextOpen = !isRecordModalOpen;
    setIsRecordModalOpen(nextOpen);
    setPayFormError('');
    if (nextOpen) {
      const rem = Number(paymentData?.outstandingBalance ?? 0);
      setPayAmount(rem > 0 ? rem.toFixed(2) : '');
      setPayDate(getTodayPhnomPenh());
      setPayCurrency('USD');
      setPayPayerName(selectedStudent?.guardianName || selectedStudent?.name || '');
      setPayReferenceNo('');
      setPayNote('');
      setPayBookFee('0');
      setPayRegistrationFee('0');
      setPayOtherFee('0');
      setPayDiscount('0');
      setShowFeeBreakdown(false);
      setPayIdempotencyKey(createIdempotencyKey());
    }
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    if (submittingPay) return;
    setPayFormError('');

    if (!canConfirmPayments) {
      const msg = 'Unauthorized: Only administrators can record and confirm payments.';
      setPayFormError(msg);
      addToast({ type: 'error', title: 'Access Denied', message: msg });
      return;
    }

    const amt = parseFloat(payAmount);
    if (isNaN(amt) || amt <= 0) {
      const msg = 'Please enter a valid payment amount greater than zero.';
      setPayFormError(msg);
      addToast({ type: 'error', title: 'Invalid Amount', message: msg });
      return;
    }

    let rateNum = null;
    let usdEquivalent = amt;
    if (payCurrency === 'KHR') {
      rateNum = parseFloat(payExchangeRate);
      if (isNaN(rateNum) || rateNum <= 0) {
        const msg = 'Please enter a valid positive exchange rate (KHR per $1 USD).';
        setPayFormError(msg);
        addToast({ type: 'error', title: 'Exchange Rate Required', message: msg });
        return;
      }
      usdEquivalent = Math.round((amt / rateNum) * 100) / 100;
    }

    const outstanding = Number(paymentData?.outstandingBalance ?? 0);
    if (outstanding > 0 && usdEquivalent > outstanding + 0.001) {
      const msg = `Payment exceeds the remaining balance of $${outstanding.toFixed(2)}.`;
      setPayFormError(msg);
      addToast({ type: 'error', title: 'Overpayment Blocked', message: msg });
      return;
    }

    const primaryClass = enrolledClassesList[0] || selectedStudent.className || '';
    const matchedClassObj = classes.find((c) => c.name === primaryClass || c.id === selectedStudent.classId);

    setSubmittingPay(true);
    try {
      const res = await PaymentService.recordPayment({
        studentId: selectedStudent.id,
        amount: amt,
        currency: payCurrency,
        exchangeRate: rateNum,
        paymentMethod: payMethod,
        paymentDate: payDate || getTodayPhnomPenh(),
        payerName: payPayerName.trim() || selectedStudent.guardianName || selectedStudent.name,
        referenceNo: payReferenceNo.trim(),
        note: payNote.trim() || 'Tuition payment',
        studyPeriodLabel: payStudyPeriodLabel.trim(),
        studyPeriodStart: payStudyPeriodStart || null,
        studyPeriodEnd: payStudyPeriodEnd || null,
        nextPaymentDate: payNextPaymentDate || null,
        classId: matchedClassObj?.id || null,
        classSource: matchedClassObj ? 'enrollment' : 'none',
        classLevel: primaryClass ? `${selectedStudent.grade || ''} — ${primaryClass}`.replace(/^ — /, '') : (selectedStudent.grade || ''),
        studySession: deriveStudySessionFromClass(matchedClassObj, 'en').labelEn || '',
        bookFee: parseFloat(payBookFee) || 0,
        registrationFee: parseFloat(payRegistrationFee) || 0,
        otherFee: parseFloat(payOtherFee) || 0,
        discount: parseFloat(payDiscount) || 0,
        idempotencyKey: payIdempotencyKey,
        recordedBy: authUser?.name || authUser?.username || 'Admin'
      });

      if (!res?.success) {
        throw new Error(res?.error || 'Payment could not be recorded.');
      }

      const issuedReceipt = res.data?.receipt || res.data;
      addToast({
        type: 'success',
        title: 'Payment Recorded',
        message: res.message || `Receipt ${issuedReceipt?.receiptNo || ''} issued successfully.`
      });

      const updated = await PaymentService.getStudentPayments(selectedStudent.id);
      if (updated?.data) {
        setPaymentData(updated.data);
        const nextStatus = updated.data.paymentStatus;
        syncStudentPaymentStatus?.(selectedStudent.id, nextStatus);
        setSelectedStudent({
          ...selectedStudent,
          tuitionStatus: nextStatus,
          paymentStatus: nextStatus
        });
      }

      setIsRecordModalOpen(false);
      setPayAmount('');
      setPayReferenceNo('');
      setPayNote('');
      setPayIdempotencyKey(createIdempotencyKey());
      if (issuedReceipt) {
        setSuccessReceipt(issuedReceipt);
      }
    } catch (err) {
      const errMsg = err?.response?.data?.error || err?.message || 'Payment failed to save.';
      setPayFormError(errMsg);
      addToast({ type: 'error', title: 'Payment Failed', message: errMsg });
    } finally {
      setSubmittingPay(false);
    }
  };

  // Direct Single-Page PDF export from Payment History or Success Modal
  const handleDirectDownloadReceiptPdf = async (receiptObj) => {
    if (!receiptObj || isExportingReceiptPdf) return;
    try {
      setIsExportingReceiptPdf(true);
      setDirectExportReceipt(receiptObj);
      await new Promise((r) => setTimeout(r, 120));
      if (!directReceiptRef.current) {
        throw new Error('Receipt print template not ready.');
      }
      const { filename } = await exportReceiptToSinglePagePdf(directReceiptRef.current, receiptObj);
      addToast({
        type: 'success',
        title: 'Receipt PDF Downloaded',
        message: `${filename} (1 A4 page) downloaded successfully.`
      });
    } catch (err) {
      console.error('Direct receipt PDF error:', err);
      addToast({
        type: 'error',
        title: 'PDF Export Error',
        message: err?.message || 'Could not export receipt PDF.'
      });
    } finally {
      setIsExportingReceiptPdf(false);
    }
  };

  // Direct High-Resolution JPG export from Payment History or Success Modal
  const handleDirectDownloadReceiptJpg = async (receiptObj) => {
    if (!receiptObj || isExportingReceiptJpg) return;
    try {
      setIsExportingReceiptJpg(true);
      setDirectExportReceipt(receiptObj);
      await new Promise((r) => setTimeout(r, 120));
      if (!directReceiptRef.current) {
        throw new Error('Receipt print template not ready.');
      }
      const { filename } = await exportReceiptToJpg(directReceiptRef.current, receiptObj);
      addToast({
        type: 'success',
        title: 'Receipt JPG Downloaded',
        message: `${filename} downloaded successfully.`
      });
    } catch (err) {
      console.error('Direct receipt JPG error:', err);
      addToast({
        type: 'error',
        title: 'JPG Export Error',
        message: err?.message || 'Could not export receipt JPG.'
      });
    } finally {
      setIsExportingReceiptJpg(false);
    }
  };

  const handleDirectPrintReceipt = (receiptObj) => {
    if (!receiptObj) return;
    setPreviewReceipt(receiptObj);
    setTimeout(() => {
      window.print();
    }, 250);
  };

  const handleStatusChange = (newStatus) => {
    if (!selectedStudent?.id) return;
    updateStudentStatus(selectedStudent.id, newStatus);
    setSelectedStudent({ ...selectedStudent, status: newStatus });
  };

  // Available classes in attendance records
  const attendanceClassOptions = useMemo(() => {
    if (!selectedStudent) return [];
    const list = [];
    const seen = new Set();
    if (Array.isArray(attendanceData?.records)) {
      attendanceData.records.forEach((r) => {
        if (r.classId && !seen.has(r.classId)) {
          seen.add(r.classId);
          list.push({ id: r.classId, name: r.className || r.classId });
        }
      });
    }
    return list;
  }, [selectedStudent, attendanceData]);

  // Filtered records based on attendanceClassFilter
  const filteredAttendanceRecords = useMemo(() => {
    if (!selectedStudent) return [];
    const records = Array.isArray(attendanceData?.records) ? attendanceData.records : [];
    if (attendanceClassFilter === 'All') return records;
    return records.filter((r) => r.classId === attendanceClassFilter);
  }, [selectedStudent, attendanceData, attendanceClassFilter]);

  // Summary metrics for current filter
  const currentAttendanceSummary = useMemo(() => {
    if (!selectedStudent) {
      return {
        total: 0,
        totalSessions: 0,
        present: 0,
        late: 0,
        absent: 0,
        excused: 0,
        attendanceRate: 100.0
      };
    }
    if (attendanceClassFilter === 'All' && attendanceData?.summary) {
      return attendanceData.summary;
    }
    const recs = filteredAttendanceRecords;
    const total = recs.length;
    let present = 0, late = 0, absent = 0, excused = 0;
    recs.forEach((r) => {
      const st = r.status;
      if (st === 'Present') present++;
      else if (st === 'Late') late++;
      else if (st === 'Absent') absent++;
      else if (st === 'Excused') excused++;
    });
    const rate = total > 0 ? Math.round(((present + (late * 0.8) + (excused * 0.9)) / total) * 100 * 10) / 10 : 100.0;
    return {
      total,
      totalSessions: total,
      present,
      late,
      absent,
      excused,
      attendanceRate: rate
    };
  }, [selectedStudent, filteredAttendanceRecords, attendanceClassFilter, attendanceData?.summary]);

  const attendanceRate = currentAttendanceSummary?.attendanceRate ?? (selectedStudent?.attendanceRate ?? 100);
  const officialId = selectedStudent ? getOfficialStudentId(selectedStudent) : '';

  const tabs = [
    { id: 'overview', label: t('students.detail_profile_tab', 'Overview'), icon: User },
    { id: 'enrollment', label: t('students.detail_enrollment', 'Enrollment & Classes'), icon: BookOpen },
    { id: 'academic', label: t('students.detail_academic_tab', 'Academic Scores'), icon: Award },
    { id: 'attendance', label: t('students.col_attendance', 'Attendance'), icon: Activity },
    { id: 'tuition', label: t('financials.title', 'Tuition & Payments'), icon: CreditCard },
    { id: 'guardian', label: t('students.detail_guardian_tab', 'Guardian'), icon: Phone }
  ];

  return (
    <AnimatePresence>
      {selectedStudent && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedStudent(null)}
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs transition-opacity"
          />

          {/* Slide-over Profile Drawer */}
          <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 280 }}
            className="w-screen max-w-2xl bg-white dark:bg-[#111C32] shadow-2xl border-l border-slate-200 dark:border-[#29364D] flex flex-col h-full overflow-hidden"
          >
            {/* Drawer Header Banner */}
            <div className="p-6 bg-slate-50 dark:bg-[#0E1729] border-b border-slate-200 dark:border-[#29364D] relative shrink-0">
              <button
                onClick={() => setSelectedStudent(null)}
                className="absolute top-5 right-5 p-2 rounded-xl text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-[#1E293B] transition-colors cursor-pointer"
                aria-label="Close drawer"
              >
                <X size={18} />
              </button>

              <div className="flex items-start gap-4 pr-10">
                <img
                  src={getStudentAvatarUrl(selectedStudent.avatar)}
                  alt={selectedStudent.name}
                  className="w-16 h-16 rounded-2xl object-cover border-2 border-white dark:border-[#29364D] shadow-sm bg-slate-100 dark:bg-slate-800 shrink-0"
                  onError={(e) => {
                    e.currentTarget.src = DEFAULT_STUDENT_AVATAR;
                  }}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-xl font-bold text-slate-900 dark:text-[#F8FAFC] tracking-tight">
                      {formatStudentName(selectedStudent, i18n.language)}
                    </h3>
                    <span className="font-mono text-xs px-2.5 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold border border-indigo-200/60 dark:border-indigo-800">
                      {officialId}
                    </span>
                    <StatusBadge status={selectedStudent.status} size="sm" />
                  </div>
                  
                  {selectedStudent.khmerName && (
                    <p className="text-xs text-indigo-600 dark:text-indigo-400 font-medium mt-0.5 font-khmer">
                      {selectedStudent.khmerName}
                    </p>
                  )}

                  <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-1 flex items-center gap-2 flex-wrap">
                    <span>{formatGrade(selectedStudent.grade, i18n.language)}</span>
                    <span>•</span>
                    <span>{selectedStudent.className || 'General Cohort'}</span>
                    <span>•</span>
                    <span>{t('common.lead_teacher')}: <strong className="text-slate-700 dark:text-[#F8FAFC]">{selectedStudent.teacher || 'Assigned Faculty'}</strong></span>
                  </p>
                </div>
              </div>

              {/* Quick KPIs Summary Bar */}
              <div className="grid grid-cols-4 gap-2 mt-5 pt-4 border-t border-slate-200/80 dark:border-[#29364D] text-center">
                <div className="p-2 rounded-xl bg-white/70 dark:bg-[#1E293B]/50 border border-slate-200/60 dark:border-[#29364D]">
                  <p className="text-[10px] text-slate-400 dark:text-[#94A3B8] uppercase font-bold tracking-wider">
                    {t('students.detail_label_grade', 'Grade')}
                  </p>
                  <p className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC] mt-0.5 truncate">
                    {formatGrade(selectedStudent.grade, i18n.language)}
                  </p>
                </div>

                <div className="p-2 rounded-xl bg-white/70 dark:bg-[#1E293B]/50 border border-slate-200/60 dark:border-[#29364D]">
                  <p className="text-[10px] text-slate-400 dark:text-[#94A3B8] uppercase font-bold tracking-wider">
                    {t('common.score', 'Score')}
                  </p>
                  <p className="text-sm font-bold text-indigo-600 dark:text-indigo-400 mt-0.5">
                    {scoreRecord?.total_score ? `${scoreRecord.total_score}/${scoreRecord.max_score || 100}` : (selectedStudent.recentScore || '—')}
                  </p>
                </div>

                <div className="p-2 rounded-xl bg-white/70 dark:bg-[#1E293B]/50 border border-slate-200/60 dark:border-[#29364D]">
                  <p className="text-[10px] text-slate-400 dark:text-[#94A3B8] uppercase font-bold tracking-wider">
                    {t('students.detail_label_attendance', 'Attendance')}
                  </p>
                  <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {formatAttendanceRate(attendanceRate, i18n.language)}
                  </p>
                </div>

                <div className="p-2 rounded-xl bg-white/70 dark:bg-[#1E293B]/50 border border-slate-200/60 dark:border-[#29364D]">
                  <p className="text-[10px] text-slate-400 dark:text-[#94A3B8] uppercase font-bold tracking-wider">
                    {t('students.payment_status', 'Payment')}
                  </p>
                  <div className="mt-0.5">
                    <StatusBadge status={paymentData?.paymentStatus || selectedStudent.paymentStatus || selectedStudent.tuitionStatus || 'Unpaid'} size="sm" />
                  </div>
                </div>
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex border-b border-slate-200 dark:border-[#29364D] px-4 bg-white dark:bg-[#111C32] overflow-x-auto scrollbar-thin shrink-0">
              {tabs.map((tab) => {
                const IconComponent = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    data-tab={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`py-3 px-3.5 text-xs font-semibold border-b-2 transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${
                      isActive
                        ? 'border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400'
                        : 'border-transparent text-slate-500 dark:text-[#94A3B8] hover:text-slate-800 dark:hover:text-[#F8FAFC]'
                    }`}
                  >
                    <IconComponent size={14} className={isActive ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400'} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Drawer Body Scroll Area */}
            <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs bg-white dark:bg-[#111C32]">
              {/* TAB 1: OVERVIEW & PERSONAL INFO */}
              {activeTab === 'overview' && (
                <div className="space-y-4">
                  {/* Summary Callout Banner */}
                  <div data-testid="student-summary-row" className="p-4 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/50 flex flex-wrap items-center justify-between gap-3 leading-relaxed">
                    <div className="text-xs">
                      <span className="font-semibold text-slate-700 dark:text-[#CBD5E1]">{t('students.detail_label_name')}: </span>
                      <span className="font-bold text-indigo-900 dark:text-indigo-300">
                        {i18n.language === 'km' ? (selectedStudent.khmerName || selectedStudent.name) : selectedStudent.name}
                      </span>
                    </div>

                    <div className="text-xs flex items-center gap-1.5 flex-wrap">
                      <span className="font-semibold text-slate-700 dark:text-[#CBD5E1]">
                        {t('students.detail_label_class', 'Class')}:{' '}
                      </span>
                      {enrolledClassesList.length === 0 ? (
                        <span className="font-bold text-slate-400 dark:text-slate-500 italic">
                          {t('classes.not_assigned', 'Not Assigned')}
                        </span>
                      ) : enrolledClassesList.length === 1 ? (
                        <span className="font-bold text-indigo-900 dark:text-indigo-300">
                          {enrolledClassesList[0]}
                        </span>
                      ) : (
                        <div className="inline-flex items-center gap-1.5 flex-wrap">
                          {enrolledClassesList.map((clsName, idx) => (
                            <span
                              key={idx}
                              className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-indigo-100/90 dark:bg-indigo-900/40 text-indigo-900 dark:text-indigo-200 border border-indigo-200/80 dark:border-indigo-800/60"
                            >
                              {clsName}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="text-xs">
                      <span className="font-semibold text-slate-700 dark:text-[#CBD5E1]">{t('students.detail_label_level')}: </span>
                      <span className="font-bold text-indigo-900 dark:text-indigo-300">{selectedStudent.englishLevel || 'General English'}</span>
                    </div>

                    <div className="text-xs">
                      <span className="font-semibold text-slate-700 dark:text-[#CBD5E1]">{t('students.detail_label_attendance')}: </span>
                      <span className="font-bold text-emerald-700 dark:text-emerald-400">{attendanceRate >= 80 ? t('common.present') : t('common.absent')}</span>
                    </div>
                  </div>

                  {/* Personal & Contact Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#1E293B]/70 border border-slate-200 dark:border-[#29364D] space-y-3">
                      <p className="text-[11px] font-bold text-slate-400 dark:text-[#94A3B8] uppercase tracking-wider">
                        {t('students.detail_contact_info', 'Contact & Identity')}
                      </p>
                      <div className="flex items-center gap-2.5 text-slate-700 dark:text-[#CBD5E1]">
                        <User size={14} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                        <span>Official ID: <strong className="font-mono">{officialId}</strong></span>
                      </div>
                      <div className="flex items-center gap-2.5 text-slate-700 dark:text-[#CBD5E1]">
                        <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 w-3.5 text-center">⚧</span>
                        <span>Gender: <strong className="font-semibold">{selectedStudent.gender || 'Not specified'}</strong></span>
                      </div>
                      <div className="flex items-center gap-2.5 text-slate-700 dark:text-[#CBD5E1]">
                        <Phone size={14} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                        <span>Phone: <a href={`tel:${selectedStudent.studentPhone || selectedStudent.guardianPhone}`} className="hover:underline font-mono text-indigo-600 dark:text-indigo-400">{selectedStudent.studentPhone || selectedStudent.guardianPhone || '—'}</a></span>
                      </div>
                      <div className="flex items-center gap-2.5 text-slate-700 dark:text-[#CBD5E1]">
                        <Mail size={14} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                        <span className="truncate">{selectedStudent.email || `${officialId.toLowerCase()}@ecc.edu.kh`}</span>
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#1E293B]/70 border border-slate-200 dark:border-[#29364D] space-y-3">
                      <p className="text-[11px] font-bold text-slate-400 dark:text-[#94A3B8] uppercase tracking-wider">
                        {t('students.detail_enrollment', 'Enrollment Snapshot')}
                      </p>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-600 dark:text-[#CBD5E1]">Payment Status:</span>
                        <StatusBadge status={paymentData?.paymentStatus || selectedStudent.paymentStatus || selectedStudent.tuitionStatus || 'Unpaid'} size="sm" />
                      </div>
                      <div className="flex items-center justify-between text-slate-700 dark:text-[#CBD5E1]">
                        <span>Academic Program:</span>
                        <span className="font-semibold text-slate-900 dark:text-[#F8FAFC]">{formatGrade(selectedStudent.grade, i18n.language)}</span>
                      </div>
                      <div className="flex items-center justify-between text-slate-700 dark:text-[#CBD5E1]">
                        <span>Registered Date:</span>
                        <span className="font-medium text-slate-600 dark:text-slate-400">{selectedStudent.joinDate || '2026-01-15'}</span>
                      </div>
                      <div className="flex items-center justify-between text-slate-700 dark:text-[#CBD5E1]">
                        <span>Lead Instructor:</span>
                        <span className="font-semibold text-indigo-700 dark:text-indigo-400">{selectedStudent.teacher || 'Teacher Sophea'}</span>
                      </div>
                    </div>
                  </div>

                  {/* Academic Remarks */}
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#1E293B]/70 border border-slate-200 dark:border-[#29364D]">
                    <p className="font-bold text-slate-800 dark:text-[#F8FAFC] mb-1.5 flex items-center gap-1.5">
                      <FileText size={15} className="text-indigo-600 dark:text-indigo-400" />
                      <span>{t('students.detail_academic_remarks', 'Academic Remarks & Teacher Notes')}</span>
                    </p>
                    <p className="text-slate-600 dark:text-[#94A3B8] leading-relaxed">
                      {selectedStudent.notes || `Student actively attends class sessions, demonstrates disciplined study habits, and is making consistent academic progress in ${selectedStudent.grade || 'Primary'} curriculum.`}
                    </p>
                  </div>

                  {/* Status Toggle Bar */}
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#1E293B]/70 border border-slate-200 dark:border-[#29364D] flex items-center justify-between">
                    <div>
                      <p className="font-bold text-slate-800 dark:text-[#F8FAFC]">{t('students.detail_roster_status', 'Roster Status')}</p>
                      <p className="text-slate-500 dark:text-[#94A3B8] text-[11px] mt-0.5">Toggle student operational standing in database</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleStatusChange('Active')}
                        className={`px-3.5 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                          selectedStudent.status === 'Active'
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'bg-slate-200 dark:bg-[#1E293B] text-slate-700 dark:text-[#CBD5E1] hover:bg-slate-300'
                        }`}
                      >
                        {t('common.active')}
                      </button>
                      <button
                        onClick={() => handleStatusChange('At-Risk')}
                        className={`px-3.5 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                          selectedStudent.status === 'At-Risk'
                            ? 'bg-rose-600 text-white shadow-xs'
                            : 'bg-slate-200 dark:bg-[#1E293B] text-slate-700 dark:text-[#CBD5E1] hover:bg-slate-300'
                        }`}
                      >
                        {t('common.at_risk')}
                      </button>
                      <button
                        onClick={() => handleStatusChange('Inactive')}
                        className={`px-3.5 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                          selectedStudent.status === 'Inactive'
                            ? 'bg-slate-700 text-white shadow-xs'
                            : 'bg-slate-200 dark:bg-[#1E293B] text-slate-700 dark:text-[#CBD5E1] hover:bg-slate-300'
                        }`}
                      >
                        {t('common.inactive')}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: ENROLLMENT & CLASSES */}
              {activeTab === 'enrollment' && (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#1E293B]/70 border border-slate-200 dark:border-[#29364D] flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-slate-900 dark:text-[#F8FAFC]">Enrolled Academic Classes</h4>
                      <p className="text-slate-500 dark:text-[#94A3B8] text-[11px] mt-0.5">Live records synchronized from MySQL database</p>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold border border-indigo-200/60 dark:border-indigo-800">
                      {enrolledClassesList.length} Active Class{enrolledClassesList.length !== 1 ? 'es' : ''}
                    </span>
                  </div>

                  {loadingEnrollments ? (
                    <div className="p-8 text-center text-slate-400">Loading enrollment records...</div>
                  ) : enrolledClassesList.length === 0 ? (
                    <div className="p-8 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">
                      <GraduationCap size={28} className="mx-auto text-slate-400 mb-2" />
                      <p className="font-semibold">No active class enrollments found.</p>
                      <p className="text-[11px] text-slate-400 mt-1">Assign student to a cohort or course from the student table.</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {enrolledClassesList.map((clsName, idx) => {
                        const matchedClass = classes.find(c => c.name === clsName);
                        return (
                          <div key={idx} className="p-4 rounded-xl bg-white dark:bg-[#1E293B]/60 border border-slate-200 dark:border-[#29364D] shadow-xs flex items-center justify-between gap-4">
                            <div className="flex items-center gap-3">
                              <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 shrink-0">
                                <BookOpen size={18} />
                              </div>
                              <div>
                                <h5 className="font-bold text-slate-900 dark:text-white text-sm">{clsName}</h5>
                                <p className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5">
                                  {matchedClass?.gradeLevel || selectedStudent.grade} • Teacher: <strong className="text-slate-700 dark:text-slate-200">{matchedClass?.teacher || selectedStudent.teacher}</strong>
                                </p>
                              </div>
                            </div>
                            <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                              Enrolled
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: ACADEMIC SCORES (5 CATEGORIES) */}
              {activeTab === 'academic' && (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#1E293B]/70 border border-slate-200 dark:border-[#29364D] flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-slate-800 dark:text-[#F8FAFC]">{t('students.detail_eval_status', 'Evaluation Status')}</p>
                      <p className="text-slate-500 dark:text-[#94A3B8] text-xs mt-0.5">{t('students.detail_eval_sub', 'Official ECC English assessment breakdown')}</p>
                    </div>
                    <StatusBadge status={scoreRecord?.status || selectedStudent.evaluationStatus || 'Evaluated'} />
                  </div>

                  {/* 5-Category Assessment Table */}
                  <div className="rounded-xl border border-slate-200 dark:border-[#29364D] overflow-hidden shadow-2xs bg-white dark:bg-[#111C32]">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead className="bg-slate-50 dark:bg-[#1E293B] border-b border-slate-200 dark:border-[#29364D] text-slate-600 dark:text-[#94A3B8] font-bold uppercase tracking-wider text-[11px]">
                          <tr>
                            <th className="py-2.5 px-3 text-center w-12 border-r border-slate-200 dark:border-[#29364D]">
                              {i18n.language === 'km' ? 'ល.រ' : 'No.'}
                            </th>
                            <th className="py-2.5 px-4 border-r border-slate-200 dark:border-[#29364D]">
                              {i18n.language === 'km' ? 'មុខវិជ្ជា / ការវាយតម្លៃ' : 'Assessment / Category Name'}
                            </th>
                            <th className="py-2.5 px-3 text-center w-24 border-r border-slate-200 dark:border-[#29364D]">
                              {i18n.language === 'km' ? 'ពិន្ទុអតិបរមា' : 'Max Score'}
                            </th>
                            <th className="py-2.5 px-3 text-center w-24 border-r border-slate-200 dark:border-[#29364D]">
                              {i18n.language === 'km' ? 'ពិន្ទុទទួលបាន' : 'Obtained'}
                            </th>
                            <th className="py-2.5 px-3 text-center w-24 border-r border-slate-200 dark:border-[#29364D]">
                              {i18n.language === 'km' ? 'ភាគរយ' : 'Percentage'}
                            </th>
                            <th className="py-2.5 px-3 text-center w-24">
                              {i18n.language === 'km' ? 'និទ្ទេស' : 'Individual Grade'}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-[#29364D]">
                          {loadingScores ? (
                            <tr>
                              <td colSpan={6} className="py-8 text-center text-slate-400 dark:text-slate-500">
                                {i18n.language === 'km' ? 'កំពុងផ្ទុកពិន្ទុ...' : 'Loading assessment scores from MySQL...'}
                              </td>
                            </tr>
                          ) : assessmentItems.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="py-8 text-center text-slate-400 dark:text-slate-500">
                                {i18n.language === 'km' ? 'មិនមានទិន្នន័យពិន្ទុវាយតម្លៃទេ' : 'No assessment records found for this student.'}
                              </td>
                            </tr>
                          ) : (
                            assessmentItems.map((item, idx) => {
                              const max = Number(item.maxScore ?? item.max_score ?? 0);
                              const rawObt = item.obtainedScore ?? item.obtained_score;
                              const isEntered = rawObt !== null && rawObt !== undefined && rawObt !== '' && !isNaN(Number(rawObt));
                              const obt = isEntered ? Number(rawObt) : null;
                              const ratio = (isEntered && max > 0) ? (obt / max) * 100 : 0;
                              let itemGrade = '—';
                              if (isEntered) {
                                if (ratio >= 90) itemGrade = 'A';
                                else if (ratio >= 80) itemGrade = 'B';
                                else if (ratio >= 70) itemGrade = 'C';
                                else if (ratio >= 60) itemGrade = 'D';
                                else itemGrade = 'F';
                              }
                              const noDisplay = i18n.language === 'km'
                                ? (['១','២','៣','៤','៥','៦','៧','៨','៩','១០'][idx] || (idx + 1))
                                : (idx + 1);
                              const displayName = i18n.language === 'km'
                                ? (item.nameKhmer || item.name_khmer || item.name)
                                : (item.name || item.nameKhmer || item.name_khmer);

                              return (
                                <tr key={item.id || idx} className="hover:bg-slate-50/70 dark:hover:bg-[#1E293B]/50 transition-colors">
                                  <td className="py-2.5 px-3 text-center font-bold text-slate-600 dark:text-[#CBD5E1] border-r border-slate-100 dark:border-[#29364D]">
                                    {noDisplay}
                                  </td>
                                  <td className="py-2.5 px-4 font-semibold text-slate-800 dark:text-[#F8FAFC] border-r border-slate-100 dark:border-[#29364D]">
                                    {displayName}
                                  </td>
                                  <td className="py-2.5 px-3 text-center font-bold text-slate-600 dark:text-[#CBD5E1] border-r border-slate-100 dark:border-[#29364D]">
                                    {max}
                                  </td>
                                  <td className="py-2.5 px-3 text-center font-bold text-indigo-600 dark:text-indigo-400 border-r border-slate-100 dark:border-[#29364D]">
                                    {isEntered ? obt : '—'}
                                  </td>
                                  <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-700 dark:text-slate-300 border-r border-slate-100 dark:border-[#29364D]">
                                    {isEntered ? `${ratio.toFixed(1)}%` : <span className="text-slate-400 font-normal">Not Recorded</span>}
                                  </td>
                                  <td className="py-2.5 px-3 text-center">
                                    {isEntered ? (
                                      <span className={`inline-flex items-center justify-center w-6 h-6 rounded-md font-bold text-xs ${
                                        itemGrade === 'A' ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800' :
                                        itemGrade === 'B' ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800' :
                                        itemGrade === 'C' ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800' :
                                        itemGrade === 'D' ? 'bg-orange-50 dark:bg-orange-950/40 text-orange-600 dark:text-orange-400 border border-orange-200 dark:border-orange-800' :
                                        'bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800'
                                      }`}>
                                        {itemGrade}
                                      </span>
                                    ) : (
                                      <span className="text-slate-400 font-normal">—</span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                        {assessmentItems.length > 0 && (
                          <tfoot className="bg-slate-50 dark:bg-[#0E1729] border-t-2 border-slate-200 dark:border-[#29364D] font-bold">
                            <tr>
                              <td colSpan={2} className="py-3 px-4 text-right text-slate-700 dark:text-[#CBD5E1] border-r border-slate-200 dark:border-[#29364D]">
                                <span className="uppercase text-[11px] tracking-wider">
                                  {i18n.language === 'km' ? 'ពិន្ទុសរុប និងនិទ្ទេសរួម' : 'Calculated Overall Totals'}:
                                </span>
                              </td>
                              <td className="py-3 px-3 text-center text-slate-800 dark:text-white border-r border-slate-200 dark:border-[#29364D] text-xs">
                                <span className="text-[10px] text-slate-400 block font-normal">{i18n.language === 'km' ? 'អតិបរមា' : 'Max'}</span>
                                <span>{totalMax}</span>
                              </td>
                              <td className="py-3 px-3 text-center text-indigo-600 dark:text-indigo-400 border-r border-slate-200 dark:border-[#29364D] text-sm font-extrabold">
                                <span className="text-[10px] text-slate-400 block font-normal">{i18n.language === 'km' ? 'ទទួលបាន' : 'Earned'}</span>
                                <span>{isComplete ? totalEarned : (scoreMetrics.hasAnyEntered ? `Part: ${scoreMetrics.partialObtained}` : '—')}</span>
                              </td>
                              <td className="py-3 px-3 text-center text-slate-800 dark:text-white border-r border-slate-200 dark:border-[#29364D] text-sm font-bold font-mono">
                                <span className="text-[10px] text-slate-400 block font-normal">{i18n.language === 'km' ? 'ភាគរយ' : 'Percent'}</span>
                                <span>{isComplete ? `${percentage}%` : '—'}</span>
                              </td>
                              <td className="py-3 px-3 text-center">
                                <span className="text-[10px] text-slate-400 block font-normal">{i18n.language === 'km' ? 'និទ្ទេសរួម' : 'Overall Grade'}</span>
                                {isComplete ? (
                                  <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg font-bold text-xs bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 shadow-2xs">
                                    {finalGrade}
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center justify-center px-2 py-0.5 rounded text-[11px] font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800">
                                    {scoreMetrics.hasAnyEntered ? (i18n.language === 'km' ? 'មិនទាន់ពេញលេញ' : 'Incomplete') : (i18n.language === 'km' ? 'មិនទាន់កត់ត្រា' : 'Not Recorded')}
                                  </span>
                                )}
                              </td>
                            </tr>
                          </tfoot>
                        )}
                      </table>
                    </div>
                  </div>

                  {/* Calculated Metric Pills */}
                  {assessmentItems.length > 0 && (
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#1E293B]/70 border border-slate-200 dark:border-[#29364D] flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-1.5 text-slate-600 dark:text-[#CBD5E1]">
                        <span className="font-semibold text-slate-500 dark:text-[#94A3B8]">
                          {i18n.language === 'km' ? 'ពិន្ទុអតិបរមាសរុប' : 'Total Maximum'}:
                        </span>
                        <strong className="text-slate-800 dark:text-[#F8FAFC]">{totalMax}</strong>
                      </div>

                      <div className="flex items-center gap-1.5 text-slate-600 dark:text-[#CBD5E1]">
                        <span className="font-semibold text-slate-500 dark:text-[#94A3B8]">
                          {i18n.language === 'km' ? 'ពិន្ទុទទួលបានសរុប' : 'Earned Score'}:
                        </span>
                        <strong className="text-indigo-600 dark:text-indigo-400 text-sm">
                          {isComplete ? `${totalEarned} / ${totalMax}` : (scoreMetrics.hasAnyEntered ? `Part: ${scoreMetrics.partialObtained} / ${totalMax}` : '—')}
                        </strong>
                        <span className="text-slate-400 font-medium">
                          {isComplete ? `(${percentage}%)` : (scoreMetrics.hasAnyEntered ? '(Incomplete)' : '(Not Recorded)')}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 text-slate-600 dark:text-[#CBD5E1]">
                        <span className="font-semibold text-slate-500 dark:text-[#94A3B8]">
                          {i18n.language === 'km' ? 'និទ្ទេសរួម' : 'Overall Final Grade'}:
                        </span>
                        <strong className="text-emerald-600 dark:text-emerald-400 text-sm font-bold">
                          {isComplete ? finalGrade : (scoreMetrics.hasAnyEntered ? (i18n.language === 'km' ? 'មិនទាន់ពេញលេញ' : 'Incomplete') : '—')}
                        </strong>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: ATTENDANCE HISTORY */}
              {activeTab === 'attendance' && (
                <div className="space-y-4">
                  {/* Top Bar: Class Filter & Live Refresh */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-[#1E293B]/70 border border-slate-200 dark:border-[#29364D]">
                    <div className="flex items-center gap-2">
                      <Activity size={16} className="text-indigo-600 dark:text-indigo-400" />
                      <span className="font-bold text-slate-800 dark:text-white text-xs">
                        Classroom Attendance Register
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300">
                        {currentAttendanceSummary.totalSessions} Sessions
                      </span>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-auto">
                      {/* Multi-class filter */}
                      {attendanceClassOptions.length > 1 && (
                        <div className="flex items-center gap-1.5">
                          <Filter size={13} className="text-slate-400" />
                          <select
                            value={attendanceClassFilter}
                            onChange={(e) => setAttendanceClassFilter(e.target.value)}
                            className="text-xs px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                          >
                            <option value="All">All Enrolled Classes</option>
                            {attendanceClassOptions.map((opt) => (
                              <option key={opt.id} value={opt.id}>{opt.name}</option>
                            ))}
                          </select>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={handleRefreshAttendance}
                        disabled={loadingAttendance}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer disabled:opacity-50"
                        title="Refresh attendance records from MySQL"
                      >
                        <RotateCcw size={14} className={loadingAttendance ? 'animate-spin text-indigo-600' : ''} />
                      </button>
                    </div>
                  </div>

                  {/* Attendance Rate & Progress Bar */}
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#1E293B]/70 border border-slate-200 dark:border-[#29364D] space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-bold text-slate-900 dark:text-white">Overall Attendance Rate</h4>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {currentAttendanceSummary.totalSessions > 0
                            ? `Calculated from ${currentAttendanceSummary.totalSessions} recorded sessions in MySQL`
                            : 'No classroom session registers recorded yet'}
                        </p>
                      </div>
                      <span className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                        {formatAttendanceRate(attendanceRate, i18n.language)}
                      </span>
                    </div>

                    {/* Progress Bar */}
                    <div className="w-full h-3 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          attendanceRate >= 90
                            ? 'bg-emerald-500'
                            : attendanceRate >= 80
                            ? 'bg-amber-500'
                            : 'bg-rose-500'
                        }`}
                        style={{ width: `${Math.min(100, Math.max(0, attendanceRate))}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                      <span>
                        Status:{' '}
                        <strong className="text-slate-800 dark:text-slate-200">
                          {currentAttendanceSummary.totalSessions === 0
                            ? 'No Records Yet'
                            : attendanceRate >= 90
                            ? 'Excellent Regularity (≥90%)'
                            : attendanceRate >= 80
                            ? 'Moderate Regularity (80–89%)'
                            : 'Attendance Attention Needed (<80%)'}
                        </strong>
                      </span>
                      <span>Target: &ge; 90%</span>
                    </div>
                  </div>

                  {/* 4 Attendance Breakdown Metric Cards */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-800/60 text-center">
                      <div className="flex items-center justify-center gap-1 text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 size={14} />
                        <span className="text-[10px] font-bold uppercase tracking-wider block">Present</span>
                      </div>
                      <p className="text-lg font-bold text-emerald-800 dark:text-emerald-300 mt-1">
                        {currentAttendanceSummary.present} <span className="text-xs font-normal text-slate-500 dark:text-slate-400">Days</span>
                      </p>
                    </div>

                    <div className="p-3.5 rounded-xl bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-800/60 text-center">
                      <div className="flex items-center justify-center gap-1 text-amber-700 dark:text-amber-400">
                        <Clock size={14} />
                        <span className="text-[10px] font-bold uppercase tracking-wider block">Late</span>
                      </div>
                      <p className="text-lg font-bold text-amber-800 dark:text-amber-300 mt-1">
                        {currentAttendanceSummary.late} <span className="text-xs font-normal text-slate-500 dark:text-slate-400">Days</span>
                      </p>
                    </div>

                    <div className="p-3.5 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200/60 dark:border-indigo-800/60 text-center">
                      <div className="flex items-center justify-center gap-1 text-indigo-700 dark:text-indigo-400">
                        <ShieldCheck size={14} />
                        <span className="text-[10px] font-bold uppercase tracking-wider block">Excused</span>
                      </div>
                      <p className="text-lg font-bold text-indigo-800 dark:text-indigo-300 mt-1">
                        {currentAttendanceSummary.excused} <span className="text-xs font-normal text-slate-500 dark:text-slate-400">Days</span>
                      </p>
                    </div>

                    <div className="p-3.5 rounded-xl bg-rose-50/60 dark:bg-rose-950/30 border border-rose-200/60 dark:border-rose-800/60 text-center">
                      <div className="flex items-center justify-center gap-1 text-rose-700 dark:text-rose-400">
                        <XCircle size={14} />
                        <span className="text-[10px] font-bold uppercase tracking-wider block">Absent</span>
                      </div>
                      <p className="text-lg font-bold text-rose-800 dark:text-rose-300 mt-1">
                        {currentAttendanceSummary.absent} <span className="text-xs font-normal text-slate-500 dark:text-slate-400">Days</span>
                      </p>
                    </div>
                  </div>

                  {/* Attendance Log Table */}
                  <div className="rounded-xl border border-slate-200 dark:border-[#29364D] overflow-hidden bg-white dark:bg-[#1E293B]">
                    <div className="p-3.5 bg-slate-50/80 dark:bg-[#1E293B]/90 border-b border-slate-200 dark:border-[#29364D] flex items-center justify-between">
                      <h5 className="font-bold text-slate-800 dark:text-white flex items-center gap-2 text-xs">
                        <Calendar size={14} className="text-indigo-600 dark:text-indigo-400" />
                        <span>Attendance History Records</span>
                      </h5>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                        {filteredAttendanceRecords.length} recorded
                      </span>
                    </div>

                    {loadingAttendance ? (
                      <div className="p-8 text-center text-slate-400 flex flex-col items-center justify-center gap-2">
                        <Loader2 size={20} className="animate-spin text-indigo-600" />
                        <span>Loading saved attendance records from MySQL...</span>
                      </div>
                    ) : filteredAttendanceRecords.length === 0 ? (
                      <div className="p-8 text-center text-slate-500 dark:text-slate-400 flex flex-col items-center justify-center gap-2">
                        <CalendarOff size={28} className="text-slate-400 mb-1" />
                        <p className="font-semibold text-slate-700 dark:text-slate-300">No attendance records found yet.</p>
                        <p className="text-[11px] text-slate-400 max-w-sm">
                          Attendance recorded in classroom sessions or the attendance manager will appear here in real time.
                        </p>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50/50 dark:bg-slate-800/40 border-b border-slate-200 dark:border-[#29364D] text-slate-500 dark:text-slate-400 font-semibold">
                            <tr>
                              <th className="py-2.5 px-3.5">Date</th>
                              <th className="py-2.5 px-3.5">Class Cohort</th>
                              <th className="py-2.5 px-3.5">Status</th>
                              <th className="py-2.5 px-3.5">Remarks</th>
                              <th className="py-2.5 px-3.5">Recorded By</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-[#29364D]">
                            {filteredAttendanceRecords.map((rec) => {
                              const st = rec.status;
                              return (
                                <tr key={rec.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors">
                                  <td className="py-2.5 px-3.5 font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
                                    <div className="flex items-center gap-1.5">
                                      <Calendar size={13} className="text-slate-400" />
                                      <span className="font-mono">{rec.date}</span>
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-3.5 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                    <span className="font-semibold">{rec.className || rec.classId}</span>
                                    {rec.classCode && rec.classCode !== rec.className && (
                                      <span className="text-[10px] text-slate-400 ml-1.5 font-mono">({rec.classCode})</span>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-3.5 whitespace-nowrap">
                                    {st === 'Present' ? (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                        <CheckCircle2 size={11} /> Present
                                      </span>
                                    ) : st === 'Late' ? (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                                        <Clock size={11} /> Late
                                      </span>
                                    ) : st === 'Excused' ? (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-100 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                                        <ShieldCheck size={11} /> Excused
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                                        <XCircle size={11} /> Absent
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-3.5 text-slate-600 dark:text-slate-400 max-w-[200px] truncate">
                                    {rec.remarks ? (
                                      <span title={rec.remarks}>{rec.remarks}</span>
                                    ) : (
                                      <span className="text-slate-300 dark:text-slate-600">—</span>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-3.5 text-slate-500 dark:text-slate-400 whitespace-nowrap text-[11px]">
                                    {rec.recordedBy || 'Teacher'}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 5: TUITION & PAYMENTS */}
              {activeTab === 'tuition' && (
                <div className="space-y-4">
                  {/* 4 Financial KPI Summary Cards */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#1E293B]/70 border border-slate-200 dark:border-[#29364D]">
                      <span className="text-[10px] font-bold uppercase text-slate-400 dark:text-[#94A3B8] tracking-wider block">
                        {t('financials.total_tuition', 'Total Tuition')}
                      </span>
                      <p className="text-lg font-bold text-slate-900 dark:text-[#F8FAFC] mt-1">
                        ${Number(paymentData?.totalTuition ?? 0).toFixed(2)}
                      </p>
                      <span className="text-[10px] text-slate-400">
                        {loadingPayment ? 'Loading...' : 'Current Term'}
                      </span>
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#1E293B]/70 border border-slate-200 dark:border-[#29364D]">
                      <span className="text-[10px] font-bold uppercase text-slate-400 dark:text-[#94A3B8] tracking-wider block">
                        {t('financials.total_paid', 'Total Paid')}
                      </span>
                      <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                        ${Number(paymentData?.totalPaid ?? 0).toFixed(2)}
                      </p>
                      <span className="text-[10px] text-emerald-600 font-semibold">
                        {Number(paymentData?.totalTuition || 0) > 0
                          ? Math.min(100, Math.round((Number(paymentData?.totalPaid || 0) / Number(paymentData.totalTuition)) * 100))
                          : 0}% Paid
                      </span>
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#1E293B]/70 border border-slate-200 dark:border-[#29364D]">
                      <span className="text-[10px] font-bold uppercase text-slate-400 dark:text-[#94A3B8] tracking-wider block">
                        {t('financials.balance_due', 'Balance Due')}
                      </span>
                      <p className={`text-lg font-bold mt-1 ${
                        Number(paymentData?.outstandingBalance ?? 0) > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-700 dark:text-[#CBD5E1]'
                      }`}>
                        ${Number(paymentData?.outstandingBalance ?? 0).toFixed(2)}
                      </p>
                      <span className="text-[10px] text-slate-400">
                        {Number(paymentData?.outstandingBalance ?? 0) <= 0 ? 'Fully settled' : 'Outstanding'}
                      </span>
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#1E293B]/70 border border-slate-200 dark:border-[#29364D] flex flex-col justify-between">
                      <span className="text-[10px] font-bold uppercase text-slate-400 dark:text-[#94A3B8] tracking-wider block">
                        {t('students.payment_status', 'Payment Status')}
                      </span>
                      <div className="mt-1">
                        <StatusBadge status={paymentData?.paymentStatus || selectedStudent.paymentStatus || selectedStudent.tuitionStatus || 'Unpaid'} size="md" />
                      </div>
                    </div>
                  </div>

                  {/* Last Payment Date & Record Action Header */}
                  <div className="p-3.5 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/50 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-slate-700 dark:text-[#CBD5E1]">
                      <Clock size={15} className="text-indigo-600 dark:text-indigo-400" />
                      <span>
                        <strong>Last Payment Date:</strong> {paymentData?.lastPaymentDate || 'No payments recorded yet.'}
                      </span>
                    </div>

                    {canConfirmPayments && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const targetId = selectedStudent.id;
                            setSelectedStudent(null);
                            navigate(`/admin/students/${targetId}/payments`);
                          }}
                          className="px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-[#111C32] hover:bg-indigo-50 dark:hover:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-semibold text-xs transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer"
                        >
                          <ExternalLink size={13} />
                          <span>Manage Payments</span>
                        </button>
                        <button
                          type="button"
                          onClick={openRecordPaymentForm}
                          disabled={Number(paymentData?.outstandingBalance ?? 0) <= 0 && !isRecordModalOpen}
                          className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
                        >
                          <PlusCircle size={14} />
                          <span>{isRecordModalOpen ? 'Cancel Payment' : 'Record Payment'}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Inline Record Tuition Payment Form */}
                  {isRecordModalOpen && canConfirmPayments && (
                    <form onSubmit={handleRecordPayment} className="p-4 rounded-xl bg-white dark:bg-[#1E293B] border-2 border-indigo-200 dark:border-indigo-800 space-y-3 shadow-md">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-bold text-slate-800 dark:text-[#F8FAFC] flex items-center gap-1.5">
                          <CreditCard size={14} className="text-indigo-600 dark:text-indigo-400" />
                          <span>Record Tuition Payment — {selectedStudent.name}</span>
                        </p>
                        {Number(paymentData?.outstandingBalance ?? 0) > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setPayCurrency('USD');
                              setPayAmount(Number(paymentData.outstandingBalance).toFixed(2));
                            }}
                            className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                          >
                            Fill Full Balance (${Number(paymentData.outstandingBalance).toFixed(2)})
                          </button>
                        )}
                      </div>

                      {payFormError && (
                        <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 flex items-center gap-2 text-xs">
                          <AlertCircle size={14} className="shrink-0" />
                          <span>{payFormError}</span>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {/* Amount Received */}
                        <div>
                          <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">
                            Amount Received ({payCurrency === 'KHR' ? '៛ KHR' : '$ USD'}) *
                          </label>
                          <div className="relative">
                            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold">
                              {payCurrency === 'KHR' ? '៛' : '$'}
                            </span>
                            <input
                              type="number"
                              step={payCurrency === 'KHR' ? '100' : '0.01'}
                              min="0.01"
                              required
                              value={payAmount}
                              onChange={(e) => setPayAmount(e.target.value)}
                              className="w-full pl-6 pr-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#111C32] text-slate-900 dark:text-white font-bold text-xs"
                            />
                          </div>
                        </div>

                        {/* Currency */}
                        <div>
                          <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">
                            Currency *
                          </label>
                          <select
                            value={payCurrency}
                            onChange={(e) => setPayCurrency(e.target.value)}
                            className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#111C32] text-slate-900 dark:text-white text-xs cursor-pointer"
                          >
                            <option value="USD">USD ($) — ដុល្លារ</option>
                            <option value="KHR">KHR (៛) — ប្រាក់រៀល</option>
                          </select>
                        </div>

                        {/* Payment Method */}
                        <div>
                          <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">
                            Payment Method *
                          </label>
                          <select
                            value={payMethod}
                            onChange={(e) => setPayMethod(e.target.value)}
                            className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#111C32] text-slate-900 dark:text-white text-xs cursor-pointer"
                          >
                            <option value="Cash">Cash (សាច់ប្រាក់)</option>
                            <option value="ABA Pay / KHQR">ABA Pay / KHQR</option>
                            <option value="Bank Transfer">Bank Transfer (ផ្ទេរប្រាក់)</option>
                          </select>
                        </div>

                        {/* Conditional Exchange Rate when KHR selected */}
                        {payCurrency === 'KHR' && (
                          <div className="sm:col-span-3 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 flex flex-wrap items-center gap-3">
                            <div className="flex-1 min-w-[180px]">
                              <label className="block text-amber-900 dark:text-amber-300 font-semibold mb-1">
                                Exchange Rate (KHR per $1 USD) *
                              </label>
                              <input
                                type="number"
                                min="1"
                                step="1"
                                required
                                value={payExchangeRate}
                                onChange={(e) => setPayExchangeRate(e.target.value)}
                                className="w-full px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-[#111C32] text-slate-900 dark:text-white font-mono text-xs"
                              />
                            </div>
                            <div className="text-[11px] text-amber-800 dark:text-amber-300 font-semibold pt-4">
                              Equivalent: $
                              {Number(payExchangeRate) > 0 && Number(payAmount) > 0
                                ? (Number(payAmount) / Number(payExchangeRate)).toFixed(2)
                                : '0.00'}{' '}
                              USD
                            </div>
                          </div>
                        )}

                        {/* Payment Date */}
                        <div>
                          <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">
                            Payment Date *
                          </label>
                          <input
                            type="date"
                            required
                            value={payDate}
                            onChange={(e) => setPayDate(e.target.value)}
                            className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#111C32] text-slate-900 dark:text-white text-xs"
                          />
                        </div>

                        {/* Payer Name */}
                        <div>
                          <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">
                            Payer Name (អ្នកបង់ប្រាក់)
                          </label>
                          <input
                            type="text"
                            placeholder="Guardian or student name"
                            value={payPayerName}
                            onChange={(e) => setPayPayerName(e.target.value)}
                            className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#111C32] text-slate-900 dark:text-white text-xs"
                          />
                        </div>

                        {/* Transaction Reference */}
                        <div>
                          <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">
                            Transaction Reference
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. ABA Txn ID / Slip #"
                            value={payReferenceNo}
                            onChange={(e) => setPayReferenceNo(e.target.value)}
                            className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#111C32] text-slate-900 dark:text-white text-xs"
                          />
                        </div>

                        {/* Study Period Label */}
                        <div>
                          <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">
                            Study Period (វគ្គ/ខែសិក្សា)
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. Term 4 / Dec 2026"
                            value={payStudyPeriodLabel}
                            onChange={(e) => setPayStudyPeriodLabel(e.target.value)}
                            className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#111C32] text-slate-900 dark:text-white text-xs"
                          />
                        </div>

                        {/* Study Period Start & End */}
                        <div>
                          <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">
                            Period Start Date
                          </label>
                          <input
                            type="date"
                            value={payStudyPeriodStart}
                            onChange={(e) => setPayStudyPeriodStart(e.target.value)}
                            className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#111C32] text-slate-900 dark:text-white text-xs"
                          />
                        </div>

                        <div>
                          <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">
                            Period End / Next Due Date
                          </label>
                          <input
                            type="date"
                            value={payNextPaymentDate}
                            onChange={(e) => {
                              setPayNextPaymentDate(e.target.value);
                              if (!payStudyPeriodEnd) setPayStudyPeriodEnd(e.target.value);
                            }}
                            className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#111C32] text-slate-900 dark:text-white text-xs"
                          />
                        </div>

                        {/* Note */}
                        <div className="sm:col-span-3">
                          <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1">
                            Note / Remarks
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. Tuition installment payment"
                            value={payNote}
                            onChange={(e) => setPayNote(e.target.value)}
                            className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#111C32] text-slate-900 dark:text-white text-xs"
                          />
                        </div>
                      </div>

                      {/* Collapsible Fee Breakdown (Book, Registration, Other, Discount) */}
                      <div>
                        <button
                          type="button"
                          onClick={() => setShowFeeBreakdown(!showFeeBreakdown)}
                          className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 flex items-center gap-1 cursor-pointer"
                        >
                          {showFeeBreakdown ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                          <span>Optional Fee Breakdown (Book / Registration / Other / Discount)</span>
                        </button>
                        {showFeeBreakdown && (
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-2 p-2.5 rounded-lg bg-slate-50 dark:bg-[#111C32] border border-slate-200 dark:border-[#29364D]">
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-500 mb-1">Book Fee ($)</label>
                              <input type="number" step="0.01" min="0" value={payBookFee} onChange={(e) => setPayBookFee(e.target.value)} className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1E293B] text-xs" />
                            </div>
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-500 mb-1">Registration ($)</label>
                              <input type="number" step="0.01" min="0" value={payRegistrationFee} onChange={(e) => setPayRegistrationFee(e.target.value)} className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1E293B] text-xs" />
                            </div>
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-500 mb-1">Other Fees ($)</label>
                              <input type="number" step="0.01" min="0" value={payOtherFee} onChange={(e) => setPayOtherFee(e.target.value)} className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1E293B] text-xs" />
                            </div>
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-500 mb-1">Discount ($)</label>
                              <input type="number" step="0.01" min="0" value={payDiscount} onChange={(e) => setPayDiscount(e.target.value)} className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1E293B] text-xs" />
                            </div>
                          </div>
                        )}
                      </div>

                      {payMethod !== 'Cash' && (
                        <p className="text-[11px] text-amber-700 dark:text-amber-400 bg-amber-50/70 dark:bg-amber-950/30 px-2.5 py-1.5 rounded-lg border border-amber-200/70 dark:border-amber-800/50">
                          Staff Verification: Only submit after confirming the {payMethod} transfer has been received in ECC&apos;s account.
                        </p>
                      )}

                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setIsRecordModalOpen(false)}
                          className="px-3 py-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={submittingPay}
                          className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shadow-xs"
                        >
                          {submittingPay ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />}
                          <span>{submittingPay ? 'Recording...' : 'Submit Payment'}</span>
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Payment History Table */}
                  <div ref={paymentHistoryRef} className="rounded-xl border border-slate-200 dark:border-[#29364D] overflow-hidden">
                    <div className="p-3 bg-slate-50 dark:bg-[#0E1729] border-b border-slate-200 dark:border-[#29364D] font-bold text-slate-800 dark:text-[#F8FAFC] flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <Receipt size={14} className="text-indigo-600 dark:text-indigo-400" />
                        <span>Payment History & Official Receipts</span>
                      </span>
                      <span className="text-[11px] text-slate-400 font-normal">
                        {paymentData?.history?.length || 0} Transactions
                      </span>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50/80 dark:bg-[#1E293B]/80 border-b border-slate-200 dark:border-[#29364D] text-slate-500 uppercase text-[10px] font-semibold">
                          <tr>
                            <th className="py-2.5 px-2.5">Receipt No</th>
                            <th className="py-2.5 px-2.5">Date</th>
                            <th className="py-2.5 px-2.5">Paid</th>
                            <th className="py-2.5 px-2.5">Method</th>
                            <th className="py-2.5 px-2.5">Status</th>
                            <th className="py-2.5 px-2.5">Balance After</th>
                            <th className="py-2.5 px-2.5">Recorded By</th>
                            <th className="py-2.5 px-2.5 text-right">Receipt</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-[#29364D]">
                          {!paymentData?.history || paymentData.history.length === 0 ? (
                            <tr>
                              <td colSpan={8} className="py-8 text-center text-slate-400 dark:text-slate-500">
                                No payments recorded yet.
                              </td>
                            </tr>
                          ) : (
                            paymentData.history.map((tx) => {
                              const isReversed = tx.status === 'Reversed';
                              const isKhrTx = String(tx.currency || 'USD').toUpperCase() === 'KHR';
                              return (
                                <tr key={tx.id} className={`hover:bg-slate-50/70 dark:hover:bg-[#1E293B]/50 transition-colors ${isReversed ? 'opacity-60 line-through' : ''}`}>
                                  <td className="py-2 px-2.5 font-mono font-bold text-indigo-700 dark:text-indigo-400 whitespace-nowrap">
                                    {tx.receiptNo}
                                  </td>
                                  <td className="py-2 px-2.5 text-slate-700 dark:text-[#CBD5E1] whitespace-nowrap">
                                    {tx.paymentDate}
                                  </td>
                                  <td className="py-2 px-2.5 font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                                    {isKhrTx
                                      ? `${Math.round(Number(tx.amountPaid || tx.amount || 0)).toLocaleString()} ៛`
                                      : `$${Number(tx.amountPaid || tx.amount || 0).toFixed(2)}`}
                                  </td>
                                  <td className="py-2 px-2.5 text-slate-600 dark:text-[#94A3B8] whitespace-nowrap">
                                    <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#0E1729] border border-slate-200 dark:border-[#29364D] text-[10px] font-medium">
                                      {tx.paymentMethod}
                                    </span>
                                  </td>
                                  <td className="py-2 px-2.5 whitespace-nowrap">
                                    <StatusBadge status={isReversed ? 'Inactive' : (tx.paymentStatusAfter || tx.paymentStatus || 'Paid')} size="sm" />
                                  </td>
                                  <td className="py-2 px-2.5 font-mono font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                    ${Number(tx.balanceAfter ?? 0).toFixed(2)}
                                  </td>
                                  <td className="py-2 px-2.5 text-slate-500 dark:text-[#94A3B8] whitespace-nowrap">
                                    {tx.recordedBy || '—'}
                                  </td>
                                  <td className="py-2 px-2.5 text-right whitespace-nowrap">
                                    {!isReversed && (
                                      <div className="inline-flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => setPreviewReceipt(tx)}
                                          title="Preview Receipt"
                                          className="p-1 rounded-md text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 cursor-pointer"
                                        >
                                          <Eye size={13} />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleDirectDownloadReceiptPdf(tx)}
                                          disabled={isExportingReceiptPdf}
                                          title="Download Receipt PDF"
                                          className="p-1 rounded-md text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 cursor-pointer disabled:opacity-50"
                                        >
                                          <Download size={13} />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleDirectDownloadReceiptJpg(tx)}
                                          disabled={isExportingReceiptJpg}
                                          title="Download JPG (ទាញយករូបភាព JPG)"
                                          className="p-1 rounded-md text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 cursor-pointer disabled:opacity-50"
                                        >
                                          <ImageDown size={13} />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleDirectPrintReceipt(tx)}
                                          title="Print Receipt"
                                          className="p-1 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                                        >
                                          <Printer size={13} />
                                        </button>
                                      </div>
                                    )}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 6: GUARDIAN & PARENT */}
              {activeTab === 'guardian' && (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#1E293B]/70 border border-slate-200 dark:border-[#29364D] flex items-center justify-between">
                    <div>
                      <p className="font-bold text-slate-900 dark:text-[#F8FAFC] text-sm">
                        {selectedStudent.guardianName || 'Parent / Guardian'}
                      </p>
                      <p className="text-slate-500 dark:text-[#94A3B8] text-xs mt-0.5">
                        {t('common.phone')}: <a href={`tel:${selectedStudent.guardianPhone}`} className="font-mono text-indigo-600 dark:text-indigo-400 hover:underline">{selectedStudent.guardianPhone || '+855 12 000 000'}</a>
                      </p>
                    </div>
                    <button
                      onClick={() => {
                        addToast({
                          type: 'success',
                          title: t('students.sms_dispatched_title', 'SMS Dispatched'),
                          message: t('students.sms_dispatched_msg', 'Notification SMS queued to parent contact.')
                        });
                      }}
                      className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                    >
                      <Send size={13} />
                      <span>{t('students.send_sms', 'Send SMS')}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#1E293B]/70 border border-slate-200 dark:border-[#29364D] space-y-1.5">
                      <span className="text-[10px] font-bold uppercase text-slate-400">Emergency Phone</span>
                      <p className="font-semibold text-slate-800 dark:text-white font-mono">{selectedStudent.guardianPhone || '+855 12 345 678'}</p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#1E293B]/70 border border-slate-200 dark:border-[#29364D] space-y-1.5">
                      <span className="text-[10px] font-bold uppercase text-slate-400">Communication Language</span>
                      <p className="font-semibold text-slate-800 dark:text-white">Khmer & English</p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Drawer Footer Actions */}
            <div className="p-4 bg-slate-50 dark:bg-[#0E1729] border-t border-slate-200 dark:border-[#29364D] flex items-center justify-between shrink-0">
              <span className="text-[11px] text-slate-400">
                ECC EduManage Student ID: <strong className="font-mono text-slate-700 dark:text-slate-300">{officialId}</strong>
              </span>
              <button
                onClick={() => setSelectedStudent(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-200 dark:bg-[#1E293B] hover:bg-slate-300 dark:hover:bg-[#29364D] text-slate-800 dark:text-[#F8FAFC] transition-colors cursor-pointer"
              >
                {t('common.close', 'Close')}
              </button>
            </div>
          </motion.div>
        </div>
      </div>
      )}

      {/* Payment Recorded Successfully Confirmation Modal */}
      <PaymentSuccessModal
        isOpen={Boolean(successReceipt)}
        receipt={successReceipt}
        isExportingPdf={isExportingReceiptPdf}
        isExportingJpg={isExportingReceiptJpg}
        onPreviewReceipt={() => {
          const rec = successReceipt;
          setSuccessReceipt(null);
          setPreviewReceipt(rec);
        }}
        onDownloadPdf={() => handleDirectDownloadReceiptPdf(successReceipt)}
        onDownloadJpg={() => handleDirectDownloadReceiptJpg(successReceipt)}
        onPrintReceipt={() => {
          const rec = successReceipt;
          setSuccessReceipt(null);
          handleDirectPrintReceipt(rec);
        }}
        onViewHistory={() => {
          setSuccessReceipt(null);
          setActiveTab('tuition');
          setTimeout(() => {
            paymentHistoryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 150);
        }}
        onClose={() => setSuccessReceipt(null)}
      />

      {/* Official ECC Tuition Payment Receipt Preview / PDF / Print Modal */}
      <ReceiptPreviewModal
        isOpen={Boolean(previewReceipt)}
        receipt={previewReceipt}
        onClose={() => setPreviewReceipt(null)}
      />

      {/* Off-Screen 1:1 A4 Target for Direct Receipt PDF Download */}
      {directExportReceipt && (
        <div
          style={{
            position: 'fixed',
            left: '-9999px',
            top: 0,
            width: '210mm',
            background: '#ffffff',
            pointerEvents: 'none'
          }}
        >
          <EccPaymentReceipt ref={directReceiptRef} receipt={directExportReceipt} id="ecc-payment-receipt-direct" />
        </div>
      )}
    </AnimatePresence>
  );
};
