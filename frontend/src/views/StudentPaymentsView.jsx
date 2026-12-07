import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Save,
  Plus,
  Trash2,
  Eye,
  Download,
  ImageDown,
  Printer,
  Receipt,
  CreditCard,
  History,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RotateCcw,
  Ban,
  BookOpen,
  User,
  Phone,
  ShieldCheck
} from 'lucide-react';
import { PageHeader } from '../components/ui/PageHeader';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';
import { useApp } from '../context/useApp';
import { useAuth } from '../context/AuthContext';
import { PaymentService, EnrollmentService } from '../services/api';
import { exportReceiptToSinglePagePdf, exportReceiptToJpg } from '../services/pdfGenerator';
import { getOfficialStudentId } from '../utils/studentId';
import { getStudentAvatarUrl, DEFAULT_STUDENT_AVATAR } from '../constants/avatars';
import { EccPaymentReceipt } from '../components/payments/EccPaymentReceipt';
import { ReceiptPreviewModal } from '../components/payments/ReceiptPreviewModal';
import { PaymentSuccessModal } from '../components/payments/PaymentSuccessModal';
import {
  STUDY_SESSION_OPTIONS,
  deriveStudySessionFromClass,
  formatStudySessionLabel,
  isEndTimeAfterStartTime
} from '../utils/studySession';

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

const buildDefaultFeeRows = (tuitionAmount = 100) => [
  { id: 'row-tuition', key: 'tuition', descriptionEn: 'Tuition Fee', descriptionKh: 'ថ្លៃសិក្សា', quantity: 1, unitPrice: Number(tuitionAmount) || 0 },
  { id: 'row-book', key: 'book', descriptionEn: 'Book Fee', descriptionKh: 'ថ្លៃសៀវភៅ', quantity: 1, unitPrice: 0 },
  { id: 'row-reg', key: 'registration', descriptionEn: 'Registration Fee', descriptionKh: 'ថ្លៃចុះឈ្មោះ', quantity: 1, unitPrice: 0 },
  { id: 'row-other', key: 'other', descriptionEn: 'Other Fees', descriptionKh: 'ផ្សេងៗ', quantity: 1, unitPrice: 0 }
];

export const StudentPaymentsView = () => {
  const { studentId } = useParams();
  const [searchParams] = useSearchParams();
  const classIdParam = searchParams.get('classId');
  const sectionParam = searchParams.get('section');
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();

  const { students = [], classes = [], syncStudentPaymentStatus, addToast } = useApp();
  const { user: authUser, role: authRole } = useAuth();
  const canConfirmPayments = authRole === 'admin';

  // Resolve student from AppContext or fallback
  const student = useMemo(() => {
    const found = students.find((s) => s.id === studentId || s.studentId === studentId || s.student_id === studentId);
    if (found) return found;
    return {
      id: studentId,
      studentId,
      name: 'Loading Student...',
      khmerName: '',
      gender: '',
      grade: '',
      guardianName: '',
      guardianPhone: '',
      avatar: DEFAULT_STUDENT_AVATAR,
      status: 'Active'
    };
  }, [students, studentId]);

  const officialId = getOfficialStudentId(student);

  // Live backend data
  const [paymentData, setPaymentData] = useState(null);
  const [studentEnrollments, setStudentEnrollments] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Class / Study Group Selection State (existing class, custom label, or blank)
  const [classSelectionMode, setClassSelectionMode] = useState('enrollment'); // 'enrollment' | 'custom' | 'none'
  const [selectedClassId, setSelectedClassId] = useState(classIdParam || '');
  const [customClassLabel, setCustomClassLabel] = useState('');
  const [classAliasOverride, setClassAliasOverride] = useState('');
  // Custom-only Study Session controls (used ONLY when classSelectionMode === 'custom')
  const [customSessionKey, setCustomSessionKey] = useState('Morning');
  const [customStartTime, setCustomStartTime] = useState('08:00');
  const [customEndTime, setCustomEndTime] = useState('10:00');

  // Editable Draft Fee Breakdown Table (Record Scores style)
  const [feeRows, setFeeRows] = useState(() => buildDefaultFeeRows(100));
  const [discount, setDiscount] = useState('0');
  const [savedFeeSignature, setSavedFeeSignature] = useState('');
  const [isFeeSaveModalOpen, setIsFeeSaveModalOpen] = useState(false);
  const [feeChangeReason, setFeeChangeReason] = useState('');
  const [isSavingFees, setIsSavingFees] = useState(false);

  // Payment Information Form State
  const [paymentDate, setPaymentDate] = useState(getTodayPhnomPenh);
  const [payerName, setPayerName] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [currency, setCurrency] = useState('USD');
  const [exchangeRate, setExchangeRate] = useState('4100');
  const [amountReceived, setAmountReceived] = useState('');
  const [referenceNo, setReferenceNo] = useState('');
  const [studyPeriodLabel, setStudyPeriodLabel] = useState('');
  const [studyPeriodStart, setStudyPeriodStart] = useState('');
  const [studyPeriodEnd, setStudyPeriodEnd] = useState('');
  const [nextPaymentDate, setNextPaymentDate] = useState('');
  const [note, setNote] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(createIdempotencyKey);
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Receipt Preview, Success Modal, Direct PDF Export & Reversal Modal
  const [latestSavedReceipt, setLatestSavedReceipt] = useState(null);
  const [successReceipt, setSuccessReceipt] = useState(null);
  const [previewReceipt, setPreviewReceipt] = useState(null);
  const [directExportReceipt, setDirectExportReceipt] = useState(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isExportingJpg, setIsExportingJpg] = useState(false);
  const [receiptToReverse, setReceiptToReverse] = useState(null);
  const [reversalReason, setReversalReason] = useState('');
  const [isReversing, setIsReversing] = useState(false);

  const directReceiptRef = useRef(null);
  const historySectionRef = useRef(null);

  // Build available classes list with student's enrolled classes prioritized
  const enrolledClassIds = useMemo(() => {
    const set = new Set();
    studentEnrollments.forEach((e) => {
      if (e.class_id) set.add(e.class_id);
      if (e.classId) set.add(e.classId);
    });
    classes.forEach((c) => {
      const ids = Array.isArray(c.enrolledStudentIds) ? c.enrolledStudentIds : [];
      if (ids.includes(student.id) || ids.includes(student.studentId)) {
        set.add(c.id);
      }
    });
    if (student.classId) set.add(student.classId);
    return set;
  }, [studentEnrollments, classes, student.id, student.studentId, student.classId]);

  const activeClasses = useMemo(
    () => classes.filter((c) => c.status !== 'Archived'),
    [classes]
  );

  const enrolledClasses = useMemo(
    () => activeClasses.filter((c) => enrolledClassIds.has(c.id)),
    [activeClasses, enrolledClassIds]
  );

  const otherClasses = useMemo(
    () => activeClasses.filter((c) => !enrolledClassIds.has(c.id)),
    [activeClasses, enrolledClassIds]
  );

  // Load real student payment summary + enrollments from MySQL
  const fetchFinancialsData = useCallback(async () => {
    if (!studentId) return;
    const [payRes, enrRes] = await Promise.all([
      PaymentService.getStudentPayments(studentId),
      EnrollmentService.getByStudentId(studentId).catch(() => ({ data: [] }))
    ]);
    return { payRes, enrRes };
  }, [studentId]);

  const applyFinancialsResponse = useCallback((payRes, enrRes) => {
    if (payRes?.data) {
      const data = payRes.data;
      setPaymentData(data);

      // Load student's PERSISTED agreed charges from MySQL (never regenerate from class defaults)
      let loadedRows;
      if (Array.isArray(data.feeItems) && data.feeItems.length > 0) {
        loadedRows = data.feeItems.map((it, idx) => ({
          id: `saved-row-${idx}-${it.key || 'item'}`,
          key: it.key || 'custom',
          descriptionEn: it.descriptionEn || '',
          descriptionKh: it.descriptionKh || '',
          quantity: Number(it.quantity ?? 1),
          unitPrice: Number(it.unitPrice ?? it.amount ?? 0)
        }));
      } else {
        loadedRows = [
          { id: 'row-tuition', key: 'tuition', descriptionEn: 'Tuition Fee', descriptionKh: 'ថ្លៃសិក្សា', quantity: 1, unitPrice: Number(data.tuitionFee ?? data.totalTuition ?? 100) },
          { id: 'row-book', key: 'book', descriptionEn: 'Book Fee', descriptionKh: 'ថ្លៃសៀវភៅ', quantity: 1, unitPrice: Number(data.bookFee ?? 0) },
          { id: 'row-reg', key: 'registration', descriptionEn: 'Registration Fee', descriptionKh: 'ថ្លៃចុះឈ្មោះ', quantity: 1, unitPrice: Number(data.registrationFee ?? 0) },
          { id: 'row-other', key: 'other', descriptionEn: 'Other Fees', descriptionKh: 'ផ្សេងៗ', quantity: 1, unitPrice: Number(data.otherFee ?? 0) }
        ];
      }
      const loadedDisc = String(Number(data.discount ?? 0));
      setFeeRows(loadedRows);
      setDiscount(loadedDisc);
      setSavedFeeSignature(JSON.stringify({ rows: loadedRows.map((r) => ({ d: r.descriptionEn, k: r.descriptionKh, q: Number(r.quantity), u: Number(r.unitPrice) })), disc: Number(loadedDisc) }));

      const rem = Number(data.outstandingBalance ?? 0);
      setAmountReceived(rem > 0 ? rem.toFixed(2) : '');
      setPayerName((prev) => prev || data.guardianName || data.studentName || student.guardianName || student.name || '');

      const completedList = (data.history || []).filter((tx) => tx.status !== 'Reversed');
      setLatestSavedReceipt(completedList.length > 0 ? completedList[0] : null);
    }
    if (Array.isArray(enrRes?.data)) {
      setStudentEnrollments(enrRes.data);
    }
  }, [student.guardianName, student.name]);

  const loadStudentFinancials = useCallback(async () => {
    if (!studentId) return;
    setIsLoading(true);
    setLoadError('');
    try {
      const result = await fetchFinancialsData();
      if (result) applyFinancialsResponse(result.payRes, result.enrRes);
    } catch (err) {
      const msg = err?.response?.data?.error || err?.message || 'Could not load student payment records.';
      setLoadError(msg);
      addToast?.({ type: 'error', title: 'Load Error', message: msg });
    } finally {
      setIsLoading(false);
    }
  }, [studentId, fetchFinancialsData, applyFinancialsResponse, addToast]);

  useEffect(() => {
    let cancelled = false;
    fetchFinancialsData()
      .then((result) => {
        if (!cancelled && result) {
          applyFinancialsResponse(result.payRes, result.enrRes);
          setLoadError('');
        }
      })
      .catch((err) => {
        if (!cancelled) {
          const msg = err?.response?.data?.error || err?.message || 'Could not load student payment records.';
          setLoadError(msg);
          addToast?.({ type: 'error', title: 'Load Error', message: msg });
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchFinancialsData, applyFinancialsResponse, addToast]);

  // Effective selected class ID derived cleanly (falls back to ?classId or student's first enrolled class)
  const effectiveSelectedClassId = useMemo(() => {
    if (selectedClassId && activeClasses.some((c) => c.id === selectedClassId)) {
      return selectedClassId;
    }
    if (classIdParam && activeClasses.some((c) => c.id === classIdParam)) {
      return classIdParam;
    }
    return enrolledClasses[0]?.id || '';
  }, [selectedClassId, activeClasses, classIdParam, enrolledClasses]);

  // Scroll to history if navigated with ?section=history
  useEffect(() => {
    if (sectionParam === 'history' && !isLoading) {
      setTimeout(() => {
        historySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 200);
    }
  }, [sectionParam, isLoading]);

  // Resolve final receipt class label & Study Session without ever modifying official enrollments
  const resolvedClassContext = useMemo(() => {
    if (classSelectionMode === 'none') {
      return {
        classId: null,
        classSource: 'none',
        classLevel: '',
        studySessionEn: '',
        studySessionDisplay: t('classes.not_configured', 'Not configured'),
        studySessionConfigured: false
      };
    }
    if (classSelectionMode === 'custom') {
      const validRange = isEndTimeAfterStartTime(customStartTime, customEndTime);
      const labelEn = validRange ? formatStudySessionLabel(customSessionKey, customStartTime, customEndTime, 'en') : '';
      const labelDisplay = validRange
        ? formatStudySessionLabel(customSessionKey, customStartTime, customEndTime, i18n.language)
        : t('classes.invalid_time_range', 'End time must be later than start time');
      return {
        classId: null,
        classSource: 'custom',
        classLevel: customClassLabel.trim(),
        studySessionEn: labelEn,
        studySessionDisplay: labelDisplay,
        studySessionConfigured: validRange
      };
    }
    const cls = activeClasses.find((c) => c.id === effectiveSelectedClassId);
    const defaultLabel = cls
      ? (cls.code ? `${cls.name} (${cls.code})` : cls.name)
      : (student.className || student.grade || '');
    const derived = deriveStudySessionFromClass(cls, i18n.language);
    return {
      classId: cls?.id || null,
      classSource: 'enrollment',
      classLevel: classAliasOverride.trim() || defaultLabel,
      studySessionEn: derived.configured ? derived.labelEn : '',
      studySessionDisplay: derived.configured ? derived.label : t('classes.not_configured', 'Not configured'),
      studySessionConfigured: derived.configured
    };
  }, [
    classSelectionMode,
    customClassLabel,
    customSessionKey,
    customStartTime,
    customEndTime,
    classAliasOverride,
    activeClasses,
    effectiveSelectedClassId,
    student.className,
    student.grade,
    i18n.language,
    t
  ]);

  // Financial Calculations (live draft preview; server remains authoritative on save)
  const feeTotals = useMemo(() => {
    const computedRows = feeRows.map((row) => {
      const qty = Math.max(0, parseInt(row.quantity, 10) || 0);
      const unitCents = Math.max(0, Math.round((parseFloat(row.unitPrice) || 0) * 100));
      const rowCents = qty * unitCents;
      return {
        ...row,
        quantity: qty,
        unitPrice: unitCents / 100,
        amount: rowCents / 100,
        _cents: rowCents
      };
    });

    const totalChargesCents = computedRows.reduce((sum, r) => sum + r._cents, 0);
    const bookCents = computedRows.filter((r) => r.key === 'book').reduce((sum, r) => sum + r._cents, 0);
    const regCents = computedRows.filter((r) => r.key === 'registration').reduce((sum, r) => sum + r._cents, 0);
    const otherCents = computedRows.filter((r) => r.key !== 'tuition' && r.key !== 'book' && r.key !== 'registration').reduce((sum, r) => sum + r._cents, 0);

    const discountCents = Math.max(0, Math.round((parseFloat(discount) || 0) * 100));
    const netPayableCents = Math.max(0, totalChargesCents - discountCents);
    const previouslyPaidCents = Math.round(Number(paymentData?.totalPaid ?? 0) * 100);
    const persistedDueCents = Math.round(Number(paymentData?.totalTuition ?? (netPayableCents / 100)) * 100);
    const effectiveTotalPayableCents = previouslyPaidCents > 0 ? persistedDueCents : netPayableCents;

    const rawNow = parseFloat(amountReceived) || 0;
    const rate = parseFloat(exchangeRate) || 0;
    const nowUsdCents = currency === 'KHR'
      ? (rate > 0 ? Math.round((rawNow / rate) * 100) : 0)
      : Math.max(0, Math.round(rawNow * 100));

    const currentBalanceCents = Math.max(0, effectiveTotalPayableCents - previouslyPaidCents);
    const projectedBalanceCents = Math.max(0, currentBalanceCents - nowUsdCents);

    let projectedStatus = 'Unpaid';
    if (projectedBalanceCents <= 0 && effectiveTotalPayableCents > 0) projectedStatus = 'Paid';
    else if (previouslyPaidCents + nowUsdCents > 0) projectedStatus = 'Partial';

    return {
      computedRows,
      totalCharges: totalChargesCents / 100,
      discountAmount: discountCents / 100,
      netPayable: effectiveTotalPayableCents / 100,
      previouslyPaid: previouslyPaidCents / 100,
      currentBalance: currentBalanceCents / 100,
      amountNowUsd: nowUsdCents / 100,
      projectedBalance: projectedBalanceCents / 100,
      projectedStatus,
      bookFee: bookCents / 100,
      registrationFee: regCents / 100,
      otherFee: otherCents / 100
    };
  }, [feeRows, discount, paymentData, amountReceived, currency, exchangeRate]);

  // Draft Fee Table Row Handlers
  const handleUpdateFeeRow = (id, field, value) => {
    setFeeRows((prev) => prev.map((r) => (r.id === id ? { ...r, [field]: value } : r)));
  };

  const handleAddCustomFeeRow = () => {
    setFeeRows((prev) => [
      ...prev,
      {
        id: `row-custom-${Date.now()}-${prev.length}`,
        key: 'custom',
        descriptionEn: '',
        descriptionKh: '',
        quantity: 1,
        unitPrice: 0
      }
    ]);
  };

  const handleDeleteFeeRow = (id) => {
    if (feeRows.length <= 1) return;
    setFeeRows((prev) => prev.filter((r) => r.id !== id));
  };

  const currentFeeSignature = useMemo(() => {
    return JSON.stringify({
      rows: feeRows.map((r) => ({ d: r.descriptionEn, k: r.descriptionKh, q: Number(r.quantity) || 0, u: Number(r.unitPrice) || 0 })),
      disc: Number(discount) || 0
    });
  }, [feeRows, discount]);

  const hasUnsavedFeeChanges = Boolean(savedFeeSignature && currentFeeSignature !== savedFeeSignature);

  // ACTION A — Save Fee Changes (updates student's agreed charges ONLY; never creates a payment or receipt)
  const handleConfirmSaveFeeChanges = async (e) => {
    e.preventDefault();
    if (!feeChangeReason.trim() || isSavingFees) return;
    setIsSavingFees(true);
    try {
      const res = await PaymentService.updateStudentFees({
        studentId: student.id,
        feeItems: feeTotals.computedRows.map((r) => ({
          key: r.key,
          descriptionEn: r.descriptionEn,
          descriptionKh: r.descriptionKh,
          quantity: r.quantity,
          unitPrice: r.unitPrice,
          amount: r.amount
        })),
        discount: feeTotals.discountAmount,
        reason: feeChangeReason.trim()
      });
      if (!res?.success) {
        throw new Error(res?.error || 'Could not save fee changes.');
      }
      addToast?.({
        type: 'success',
        title: 'Fee Changes Saved',
        message: res.message || 'Student agreed charges updated in database (no payment or receipt created).'
      });
      setIsFeeSaveModalOpen(false);
      setFeeChangeReason('');
      await loadStudentFinancials();
      if (res.data?.paymentStatus) {
        syncStudentPaymentStatus?.(student.id, res.data.paymentStatus);
      }
    } catch (err) {
      addToast?.({
        type: 'error',
        title: 'Save Fee Changes Failed',
        message: err?.response?.data?.error || err?.message || 'Could not update student fee charges.'
      });
    } finally {
      setIsSavingFees(false);
    }
  };

  // ACTION B — Submit & Save Payment to MySQL & Issue Official Receipt
  const handleSubmitPayment = async (e) => {
    if (e) e.preventDefault();
    if (isSaving) return;
    setFormError('');

    if (hasUnsavedFeeChanges) {
      const msg = 'You have unsaved fee changes. Please click "Save Fee Changes" first so student charges are persisted before recording a payment.';
      setFormError(msg);
      addToast?.({ type: 'warning', title: 'Save Fee Changes First', message: msg });
      return;
    }

    if (!canConfirmPayments) {
      const msg = 'Unauthorized: Only administrators can record and confirm tuition payments.';
      setFormError(msg);
      addToast?.({ type: 'error', title: 'Permission Denied', message: msg });
      return;
    }

    const amt = parseFloat(amountReceived);
    if (isNaN(amt) || amt <= 0) {
      const msg = 'Please enter a valid Amount Received greater than zero.';
      setFormError(msg);
      addToast?.({ type: 'error', title: 'Invalid Amount', message: msg });
      return;
    }

    let rateNum = null;
    if (currency === 'KHR') {
      rateNum = parseFloat(exchangeRate);
      if (isNaN(rateNum) || rateNum <= 0) {
        const msg = 'Please enter a valid positive exchange rate (KHR per $1 USD).';
        setFormError(msg);
        return;
      }
    }

    if (feeTotals.currentBalance > 0 && feeTotals.amountNowUsd > feeTotals.currentBalance + 0.001) {
      const msg = `Payment ($${feeTotals.amountNowUsd.toFixed(2)}) exceeds the remaining balance of $${feeTotals.currentBalance.toFixed(2)}.`;
      setFormError(msg);
      addToast?.({ type: 'error', title: 'Overpayment Blocked', message: msg });
      return;
    }

    if (classSelectionMode === 'custom' && !isEndTimeAfterStartTime(customStartTime, customEndTime)) {
      const msg = 'Custom Study Session end time must be strictly later than start time.';
      setFormError(msg);
      addToast?.({ type: 'error', title: 'Invalid Schedule Time', message: msg });
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        studentId: student.id,
        amount: amt,
        currency,
        exchangeRate: rateNum,
        paymentMethod,
        paymentDate: paymentDate || getTodayPhnomPenh(),
        payerName: payerName.trim() || student.guardianName || student.name,
        referenceNo: referenceNo.trim(),
        note: note.trim() || 'Tuition payment',
        studyPeriodLabel: studyPeriodLabel.trim(),
        studyPeriodStart: studyPeriodStart || null,
        studyPeriodEnd: studyPeriodEnd || null,
        nextPaymentDate: nextPaymentDate || null,
        classId: resolvedClassContext.classId,
        classSource: resolvedClassContext.classSource,
        classLevel: resolvedClassContext.classLevel,
        studySession: resolvedClassContext.studySessionEn,
        bookFee: feeTotals.bookFee,
        registrationFee: feeTotals.registrationFee,
        otherFee: feeTotals.otherFee,
        discount: feeTotals.discountAmount,
        feeItems: feeTotals.computedRows.map((r) => ({
          key: r.key,
          descriptionEn: r.descriptionEn,
          descriptionKh: r.descriptionKh,
          quantity: r.quantity,
          unitPrice: r.unitPrice,
          amount: r.amount
        })),
        idempotencyKey,
        recordedBy: authUser?.name || authUser?.username || 'Admin'
      };

      const res = await PaymentService.recordPayment(payload);
      if (!res?.success) {
        throw new Error(res?.error || 'Could not save payment.');
      }

      const issuedReceipt = res.data?.receipt || res.data;
      setLatestSavedReceipt(issuedReceipt);
      setSuccessReceipt(issuedReceipt);

      addToast?.({
        type: 'success',
        title: 'Payment Recorded',
        message: res.message || `Receipt ${issuedReceipt?.receiptNo || ''} issued successfully.`
      });

      // Refresh authoritative student payment summary from MySQL
      const refreshed = await PaymentService.getStudentPayments(student.id);
      if (refreshed?.data) {
        setPaymentData(refreshed.data);
        syncStudentPaymentStatus?.(student.id, refreshed.data.paymentStatus);
        const rem = Number(refreshed.data.outstandingBalance ?? 0);
        setAmountReceived(rem > 0 ? rem.toFixed(2) : '');
      }

      setReferenceNo('');
      setNote('');
      setIdempotencyKey(createIdempotencyKey());
    } catch (err) {
      const msg = err?.response?.data?.error || err?.message || 'Failed to save payment.';
      setFormError(msg);
      addToast?.({ type: 'error', title: 'Payment Failed', message: msg });
    } finally {
      setIsSaving(false);
    }
  };

  // Direct Single-Page A4 PDF Download (reuses EccPaymentReceipt 1:1)
  const handleDownloadPdf = async (receiptObj) => {
    const target = receiptObj || latestSavedReceipt;
    if (!target || isExportingPdf) return;
    try {
      setIsExportingPdf(true);
      setDirectExportReceipt(target);
      await new Promise((r) => setTimeout(r, 120));
      if (!directReceiptRef.current) throw new Error('Receipt export template not ready.');
      const { filename } = await exportReceiptToSinglePagePdf(directReceiptRef.current, target);
      addToast?.({
        type: 'success',
        title: 'Receipt PDF Downloaded',
        message: `${filename} (1 A4 page) downloaded successfully.`
      });
    } catch (err) {
      addToast?.({ type: 'error', title: 'PDF Export Failed', message: err?.message || 'Could not export receipt PDF.' });
    } finally {
      setIsExportingPdf(false);
    }
  };

  // Direct High-Resolution A4 JPG Download (2480x3508 px, 97% quality)
  const handleDownloadJpg = async (receiptObj) => {
    const target = receiptObj || latestSavedReceipt;
    if (!target || isExportingJpg) return;
    try {
      setIsExportingJpg(true);
      setDirectExportReceipt(target);
      await new Promise((r) => setTimeout(r, 120));
      if (!directReceiptRef.current) throw new Error('Receipt export template not ready.');
      const { filename } = await exportReceiptToJpg(directReceiptRef.current, target);
      addToast?.({
        type: 'success',
        title: 'Receipt JPG Downloaded',
        message: `${filename} downloaded successfully.`
      });
    } catch (err) {
      addToast?.({ type: 'error', title: 'JPG Export Failed', message: err?.message || 'Could not export receipt JPG.' });
    } finally {
      setIsExportingJpg(false);
    }
  };

  const handlePrintReceipt = (receiptObj) => {
    const target = receiptObj || latestSavedReceipt;
    if (!target) return;
    setPreviewReceipt(target);
    setTimeout(() => window.print(), 250);
  };

  // Authorized Void / Reversal Handler (Audit-safe — never physically deletes)
  const handleConfirmReverse = async (e) => {
    e.preventDefault();
    if (!receiptToReverse || !reversalReason.trim()) return;
    setIsReversing(true);
    try {
      const res = await PaymentService.reversePayment(receiptToReverse.id || receiptToReverse.paymentId, reversalReason.trim());
      if (!res?.success) throw new Error(res?.error || 'Reversal failed.');
      addToast?.({
        type: 'success',
        title: 'Payment Reversed',
        message: `Receipt ${receiptToReverse.receiptNo} marked as Reversed and balances recalculated.`
      });
      setReceiptToReverse(null);
      setReversalReason('');
      await loadStudentFinancials();
      const refreshed = await PaymentService.getStudentPayments(student.id);
      if (refreshed?.data) {
        syncStudentPaymentStatus?.(student.id, refreshed.data.paymentStatus);
      }
    } catch (err) {
      addToast?.({ type: 'error', title: 'Reversal Failed', message: err?.response?.data?.error || err?.message });
    } finally {
      setIsReversing(false);
    }
  };

  const handleBack = () => {
    if (classIdParam) {
      navigate(`/admin/classes/${classIdParam}/students`);
    } else {
      navigate('/admin/students');
    }
  };

  const displayName = paymentData?.studentName || student.name;
  const displayKhmerName = paymentData?.khmerName || student.khmerName;
  const displayGender = paymentData?.gender || student.gender || '—';
  const displayGuardian = paymentData?.guardianName || student.guardianName || '—';
  const displayPhone = paymentData?.guardianPhone || student.guardianPhone || '—';
  const currentPaymentStatus = paymentData?.paymentStatus || student.paymentStatus || student.tuitionStatus || 'Unpaid';

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-6 max-w-7xl mx-auto pb-12"
    >
      {/* 1. PAGE HEADER & TOP-RIGHT ACTION BAR (RECORD SCORES PATTERN) */}
      <PageHeader
        title={`Record Payment: ${displayName}`}
        subtitle={`Official ID: ${officialId} • Current Status: ${currentPaymentStatus} • Official ECC Tuition Billing & Receipt`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleBack}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#29364D] bg-white dark:bg-[#1E293B] hover:bg-slate-50 dark:hover:bg-[#29364D] text-slate-700 dark:text-[#CBD5E1] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft size={14} />
            <span>{classIdParam ? t('classes.back_to_class', 'Back to Class') : t('students.back_to_students', 'Back to Students')}</span>
          </button>

          <button
            type="button"
            onClick={() => historySectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#29364D] bg-white dark:bg-[#1E293B] hover:bg-slate-50 text-slate-700 dark:text-[#CBD5E1] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <History size={14} className="text-indigo-600 dark:text-indigo-400" />
            <span>Payment History</span>
          </button>

          <button
            type="button"
            disabled={!latestSavedReceipt}
            onClick={() => setPreviewReceipt(latestSavedReceipt)}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#29364D] bg-white dark:bg-[#1E293B] hover:bg-slate-50 text-slate-700 dark:text-[#CBD5E1] text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
          >
            <Eye size={14} className="text-indigo-600 dark:text-indigo-400" />
            <span>Preview Receipt</span>
          </button>

          <button
            type="button"
            disabled={!latestSavedReceipt || isExportingPdf}
            onClick={() => handleDownloadPdf(latestSavedReceipt)}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#29364D] bg-white dark:bg-[#1E293B] hover:bg-slate-50 text-slate-700 dark:text-[#CBD5E1] text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
          >
            {isExportingPdf ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} className="text-emerald-600" />}
            <span>{isExportingPdf ? 'Generating PDF...' : 'Download PDF'}</span>
          </button>

          <button
            type="button"
            disabled={!latestSavedReceipt || isExportingJpg}
            onClick={() => handleDownloadJpg(latestSavedReceipt)}
            title="Download JPG (ទាញយករូបភាព JPG)"
            className="px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
          >
            {isExportingJpg ? <Loader2 size={14} className="animate-spin" /> : <ImageDown size={14} />}
            <span>{isExportingJpg ? 'Generating JPG...' : 'Download JPG'}</span>
          </button>

          <button
            type="button"
            disabled={!latestSavedReceipt}
            onClick={() => handlePrintReceipt(latestSavedReceipt)}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#29364D] bg-white dark:bg-[#1E293B] hover:bg-slate-50 text-slate-700 dark:text-[#CBD5E1] text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
          >
            <Printer size={14} />
            <span>Print Receipt</span>
          </button>

          {canConfirmPayments && (
            <button
              type="button"
              onClick={handleSubmitPayment}
              disabled={isSaving || feeTotals.currentBalance <= 0}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs disabled:opacity-50 cursor-pointer"
            >
              {isSaving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              <span>{isSaving ? 'Saving...' : 'Save Payment'}</span>
            </button>
          )}
        </div>
      </PageHeader>

      {loadError && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
          <AlertCircle size={15} />
          <span>{loadError}</span>
        </div>
      )}

      {/* 2. STUDENT PROFILE HEADER CARD */}
      <div className="p-4 sm:p-5 bg-white dark:bg-[#111C32] rounded-2xl border border-slate-200 dark:border-[#29364D] shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <img
            src={getStudentAvatarUrl(student.avatar)}
            alt={displayName}
            className="w-16 h-16 rounded-2xl object-cover border-2 border-indigo-100 dark:border-[#29364D] bg-slate-100"
            onError={(e) => {
              e.currentTarget.src = DEFAULT_STUDENT_AVATAR;
            }}
          />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">{displayName}</h2>
              {displayKhmerName && (
                <span className="font-siemreap text-sm font-semibold text-indigo-600 dark:text-indigo-400">
                  ({displayKhmerName})
                </span>
              )}
              <span className="font-mono text-xs px-2.5 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold border border-indigo-200/70 dark:border-indigo-800">
                ID: {officialId}
              </span>
              <StatusBadge status={currentPaymentStatus} size="sm" />
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-[#94A3B8]">
              <span className="flex items-center gap-1"><User size={12} /> Gender: <strong className="text-slate-700 dark:text-slate-200">{displayGender}</strong></span>
              <span className="flex items-center gap-1"><BookOpen size={12} /> Class: <strong className="text-slate-700 dark:text-slate-200">{enrolledClasses.map((c) => c.name).join(', ') || student.className || 'Not Assigned'}</strong></span>
              <span className="flex items-center gap-1"><Phone size={12} /> Guardian: <strong className="text-slate-700 dark:text-slate-200">{displayGuardian} ({displayPhone})</strong></span>
            </div>
          </div>
        </div>

        {latestSavedReceipt && (
          <div className="px-3.5 py-2 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/50 text-xs">
            <span className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400 block">Latest Saved Receipt</span>
            <span className="font-mono font-bold text-emerald-900 dark:text-emerald-200">{latestSavedReceipt.receiptNo}</span>
            <span className="text-emerald-700 dark:text-emerald-400 ml-2">({latestSavedReceipt.paymentDate})</span>
          </div>
        )}
      </div>

      {/* 3. SEVEN PAYMENT SUMMARY CARDS (RECORD SCORES STYLE) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        <div className="p-3.5 rounded-xl bg-white dark:bg-[#111C32] border border-slate-200 dark:border-[#29364D] shadow-2xs">
          <span className="text-[10px] font-bold uppercase text-slate-400 block">Total Charges</span>
          <p className="text-base font-bold text-slate-900 dark:text-white mt-1 font-mono">${feeTotals.totalCharges.toFixed(2)}</p>
        </div>

        <div className="p-3.5 rounded-xl bg-white dark:bg-[#111C32] border border-slate-200 dark:border-[#29364D] shadow-2xs">
          <span className="text-[10px] font-bold uppercase text-slate-400 block">Discount</span>
          <p className="text-base font-bold text-amber-600 dark:text-amber-400 mt-1 font-mono">-${feeTotals.discountAmount.toFixed(2)}</p>
        </div>

        <div className="p-3.5 rounded-xl bg-white dark:bg-[#111C32] border border-slate-200 dark:border-[#29364D] shadow-2xs">
          <span className="text-[10px] font-bold uppercase text-slate-400 block">Net Payable</span>
          <p className="text-base font-bold text-indigo-700 dark:text-indigo-400 mt-1 font-mono">${feeTotals.netPayable.toFixed(2)}</p>
        </div>

        <div className="p-3.5 rounded-xl bg-white dark:bg-[#111C32] border border-slate-200 dark:border-[#29364D] shadow-2xs">
          <span className="text-[10px] font-bold uppercase text-slate-400 block">Previously Paid</span>
          <p className="text-base font-bold text-emerald-600 dark:text-emerald-400 mt-1 font-mono">${feeTotals.previouslyPaid.toFixed(2)}</p>
        </div>

        <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 shadow-2xs">
          <span className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400 block">Received Now</span>
          <p className="text-base font-bold text-emerald-700 dark:text-emerald-300 mt-1 font-mono">${feeTotals.amountNowUsd.toFixed(2)}</p>
        </div>

        <div className="p-3.5 rounded-xl bg-white dark:bg-[#111C32] border border-slate-200 dark:border-[#29364D] shadow-2xs">
          <span className="text-[10px] font-bold uppercase text-slate-400 block">Remaining Due</span>
          <p className={`text-base font-bold mt-1 font-mono ${feeTotals.projectedBalance > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-700 dark:text-slate-200'}`}>
            ${feeTotals.projectedBalance.toFixed(2)}
          </p>
        </div>

        <div className="p-3.5 rounded-xl bg-white dark:bg-[#111C32] border border-slate-200 dark:border-[#29364D] shadow-2xs flex flex-col justify-between">
          <span className="text-[10px] font-bold uppercase text-slate-400 block">Payment Status</span>
          <div className="mt-1 flex items-center gap-1.5 flex-wrap">
            <StatusBadge status={feeTotals.projectedStatus} size="sm" />
          </div>
        </div>
      </div>

      {/* 4. CLASS / STUDY GROUP SELECTION (EXISTING CLASS OR CUSTOM LABEL E.G. Team4) */}
      <div className="p-4 sm:p-5 bg-white dark:bg-[#111C32] rounded-2xl border border-slate-200 dark:border-[#29364D] shadow-xs space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <BookOpen size={16} className="text-indigo-600 dark:text-indigo-400" />
              <span>Class / Study Group for Receipt (កម្រិតសិក្សា / ក្រុមសិក្សា)</span>
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] mt-0.5">
              Select the student&apos;s enrolled class, or choose &quot;Custom Class / Study Group&quot; (e.g. Team4). This only labels the receipt and never modifies official enrollments.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#1E293B] text-slate-700 dark:text-slate-200 font-semibold text-[11px]">
            Receipt Label: <strong className="text-indigo-700 dark:text-indigo-400">{resolvedClassContext.classLevel || '— (Blank)'}</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1] mb-1">
              Class / Study Group Selection
            </label>
            <select
              value={
                classSelectionMode === 'custom'
                  ? '__CUSTOM__'
                  : classSelectionMode === 'none'
                    ? '__NONE__'
                    : effectiveSelectedClassId
              }
              onChange={(e) => {
                const val = e.target.value;
                if (val === '__CUSTOM__') {
                  setClassSelectionMode('custom');
                } else if (val === '__NONE__') {
                  setClassSelectionMode('none');
                } else {
                  setClassSelectionMode('enrollment');
                  setSelectedClassId(val);
                }
              }}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white text-xs font-medium cursor-pointer"
            >
              {enrolledClasses.length > 0 && (
                <optgroup label="Student's Enrolled Classes">
                  {enrolledClasses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}{c.code ? ` (${c.code})` : ''} — Enrolled
                    </option>
                  ))}
                </optgroup>
              )}
              {otherClasses.length > 0 && (
                <optgroup label="Other Active ECC Classes">
                  {otherClasses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}{c.code ? ` (${c.code})` : ''}
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label="Receipt Custom Options">
                <option value="__CUSTOM__">Custom Class / Study Group (Editable Text)</option>
                <option value="__NONE__">Blank / No Class Label</option>
              </optgroup>
            </select>
          </div>

          {classSelectionMode === 'custom' ? (
            <div>
              <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1] mb-1">
                Custom Class / Study Group Label *
              </label>
              <input
                type="text"
                placeholder="e.g. Team4, English Alphabet A, Special Conversation Group"
                value={customClassLabel}
                onChange={(e) => setCustomClassLabel(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white text-xs font-semibold"
              />
            </div>
          ) : classSelectionMode === 'enrollment' ? (
            <div>
              <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1] mb-1">
                Optional Study-Group Alias (Receipt Only)
              </label>
              <input
                type="text"
                placeholder="Optional override e.g. Team4 (leave blank to use class name)"
                value={classAliasOverride}
                onChange={(e) => setClassAliasOverride(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white text-xs"
              />
            </div>
          ) : (
            <div className="flex items-end pb-2 text-slate-400 italic">
              Class / Study Group will remain blank on this receipt.
            </div>
          )}

          {classSelectionMode === 'custom' ? (
            <div className="space-y-2">
              <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1]">
                Study Session (វេនសិក្សា — Custom Receipt Only)
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                <select
                  value={customSessionKey}
                  onChange={(e) => {
                    const key = e.target.value;
                    setCustomSessionKey(key);
                    const meta = STUDY_SESSION_OPTIONS.find((s) => s.key === key);
                    if (meta) {
                      setCustomStartTime(meta.defaultStart24);
                      setCustomEndTime(meta.defaultEnd24);
                    }
                  }}
                  className="px-2 py-2 rounded-lg border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white text-xs font-medium cursor-pointer"
                >
                  {STUDY_SESSION_OPTIONS.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {i18n.language === 'km' ? opt.labelKh : opt.labelEn}
                    </option>
                  ))}
                </select>
                <input
                  type="time"
                  value={customStartTime}
                  onChange={(e) => setCustomStartTime(e.target.value)}
                  className="px-2 py-2 rounded-lg border border-slate-300 dark:border-[#29364D] bg-white dark:bg-[#1E293B] font-mono text-xs"
                  title="Start Time"
                />
                <input
                  type="time"
                  value={customEndTime}
                  onChange={(e) => setCustomEndTime(e.target.value)}
                  className="px-2 py-2 rounded-lg border border-slate-300 dark:border-[#29364D] bg-white dark:bg-[#1E293B] font-mono text-xs"
                  title="End Time"
                />
              </div>
              {!isEndTimeAfterStartTime(customStartTime, customEndTime) && (
                <p className="text-[10px] text-rose-600 font-semibold">End time must be later than start time.</p>
              )}
            </div>
          ) : (
            <div>
              <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1] mb-1">
                Study Session (វេនសិក្សា)
              </label>
              <input
                type="text"
                readOnly
                aria-readonly="true"
                value={resolvedClassContext.studySessionDisplay}
                className={`w-full px-3 py-2 rounded-lg border text-xs font-semibold cursor-not-allowed ${
                  resolvedClassContext.studySessionConfigured
                    ? 'border-slate-200 dark:border-[#29364D] bg-slate-100 dark:bg-[#0E1729] text-slate-800 dark:text-slate-200'
                    : 'border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 italic'
                }`}
              />
              <p className="text-[10px] text-slate-400 mt-1">
                Auto-loaded from selected class schedule in database.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* 5. EDITABLE FEE BREAKDOWN TABLE (RECORD SCORES STYLE) */}
      <div className="bg-white dark:bg-[#111C32] rounded-2xl border border-slate-200 dark:border-[#29364D] shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-[#29364D] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <Receipt size={16} className="text-indigo-600 dark:text-indigo-400" />
              <span>Editable Fee Breakdown (តារាងតម្លៃសិក្សា)</span>
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
              Draft mode: add, edit, or delete unsaved rows. Subsequent installments never duplicate previously billed tuition.
            </p>
          </div>
          {canConfirmPayments && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleAddCustomFeeRow}
                className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-[#1E293B] hover:bg-slate-200 dark:hover:bg-[#29364D] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[#29364D] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus size={14} />
                <span>Add Custom Row</span>
              </button>
              <button
                type="button"
                disabled={!hasUnsavedFeeChanges}
                onClick={() => {
                  setFeeChangeReason('');
                  setIsFeeSaveModalOpen(true);
                }}
                className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs disabled:opacity-40 cursor-pointer"
              >
                <Save size={13} />
                <span>Save Fee Changes</span>
              </button>
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 dark:bg-[#1E293B] border-b border-slate-200 dark:border-[#29364D] text-slate-500 dark:text-[#94A3B8] uppercase text-[10px] font-bold">
              <tr>
                <th className="py-2.5 px-3 w-12 text-center">No.</th>
                <th className="py-2.5 px-3">Fee Description (English)</th>
                <th className="py-2.5 px-3">Khmer Description (បរិយាយ)</th>
                <th className="py-2.5 px-3 w-20 text-center">Qty</th>
                <th className="py-2.5 px-3 w-28 text-right">Unit Price ($)</th>
                <th className="py-2.5 px-3 w-28 text-right">Amount ($)</th>
                <th className="py-2.5 px-3 w-16 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#29364D]">
              {feeTotals.computedRows.map((row, idx) => (
                <tr key={row.id} className="hover:bg-slate-50/60 dark:hover:bg-[#1E293B]/40">
                  <td className="py-2 px-3 text-center font-bold text-slate-500">{idx + 1}</td>
                  <td className="py-2 px-3">
                    <input
                      type="text"
                      value={row.descriptionEn}
                      onChange={(e) => handleUpdateFeeRow(row.id, 'descriptionEn', e.target.value)}
                      placeholder="English fee description"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white text-xs"
                    />
                  </td>
                  <td className="py-2 px-3">
                    <input
                      type="text"
                      value={row.descriptionKh}
                      onChange={(e) => handleUpdateFeeRow(row.id, 'descriptionKh', e.target.value)}
                      placeholder="បរិយាយជាភាសាខ្មែរ"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white text-xs font-siemreap"
                    />
                  </td>
                  <td className="py-2 px-3">
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={row.quantity}
                      onChange={(e) => handleUpdateFeeRow(row.id, 'quantity', e.target.value)}
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-center font-mono text-xs"
                    />
                  </td>
                  <td className="py-2 px-3">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={row.unitPrice}
                      onChange={(e) => handleUpdateFeeRow(row.id, 'unitPrice', e.target.value)}
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-right font-mono text-xs"
                    />
                  </td>
                  <td className="py-2 px-3 text-right font-mono font-bold text-slate-800 dark:text-slate-100">
                    ${row.amount.toFixed(2)}
                  </td>
                  <td className="py-2 px-3 text-center">
                    <button
                      type="button"
                      disabled={feeRows.length <= 1}
                      onClick={() => handleDeleteFeeRow(row.id)}
                      title="Delete unsaved row"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-30 cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-slate-50/80 dark:bg-[#0E1729] border-t border-slate-200 dark:border-[#29364D] text-xs">
              <tr>
                <td colSpan={5} className="py-2.5 px-3 text-right font-bold text-slate-700 dark:text-slate-300">
                  Discount ($ USD) / បញ្ចុះតម្លៃ:
                </td>
                <td className="py-2.5 px-3">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                    className="w-full px-2 py-1 rounded-lg border border-slate-300 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-right font-mono font-bold text-amber-600 text-xs"
                  />
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* 6. PAYMENT INFORMATION FORM */}
      <form
        onSubmit={handleSubmitPayment}
        className="p-4 sm:p-5 bg-white dark:bg-[#111C32] rounded-2xl border border-slate-200 dark:border-[#29364D] shadow-xs space-y-4 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-[#29364D]">
          <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <CreditCard size={16} className="text-emerald-600 dark:text-emerald-400" />
            <span>Payment Information & Confirmation</span>
          </h3>
          {feeTotals.currentBalance > 0 && (
            <button
              type="button"
              onClick={() => {
                setCurrency('USD');
                setAmountReceived(feeTotals.currentBalance.toFixed(2));
              }}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              Fill Remaining Balance (${feeTotals.currentBalance.toFixed(2)})
            </button>
          )}
        </div>

        {formError && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <AlertCircle size={15} className="shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1] mb-1">Payment Date *</label>
            <input
              type="date"
              required
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-xs"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1] mb-1">Payer Name (អ្នកបង់ប្រាក់)</label>
            <input
              type="text"
              placeholder="Guardian or student name"
              value={payerName}
              onChange={(e) => setPayerName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-xs"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1] mb-1">Payment Method *</label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-xs cursor-pointer"
            >
              <option value="Cash">Cash (សាច់ប្រាក់)</option>
              <option value="ABA Pay / KHQR">ABA Pay / KHQR</option>
              <option value="Bank Transfer">Bank Transfer (ផ្ទេរប្រាក់)</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1] mb-1">Currency *</label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-xs cursor-pointer"
            >
              <option value="USD">USD ($) — ដុល្លារ</option>
              <option value="KHR">KHR (៛) — ប្រាក់រៀល</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1] mb-1">
              Amount Received ({currency === 'KHR' ? '៛ KHR' : '$ USD'}) *
            </label>
            <input
              type="number"
              step={currency === 'KHR' ? '100' : '0.01'}
              min="0.01"
              required
              value={amountReceived}
              onChange={(e) => setAmountReceived(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-[#1E293B] font-mono font-bold text-emerald-700 dark:text-emerald-300 text-xs"
            />
          </div>

          {currency === 'KHR' && (
            <div>
              <label className="block font-semibold text-amber-800 dark:text-amber-300 mb-1">
                Exchange Rate (KHR per $1) *
              </label>
              <input
                type="number"
                min="1"
                step="1"
                required
                value={exchangeRate}
                onChange={(e) => setExchangeRate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-[#1E293B] font-mono text-xs"
              />
            </div>
          )}

          <div>
            <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1] mb-1">Transaction Reference</label>
            <input
              type="text"
              placeholder="ABA Txn ID / Bank Slip #"
              value={referenceNo}
              onChange={(e) => setReferenceNo(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-xs"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1] mb-1">Study Period Label</label>
            <input
              type="text"
              placeholder="e.g. Term 4 / Dec 2026"
              value={studyPeriodLabel}
              onChange={(e) => setStudyPeriodLabel(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-xs"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1] mb-1">Study Period Start</label>
            <input
              type="date"
              value={studyPeriodStart}
              onChange={(e) => setStudyPeriodStart(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-xs"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1] mb-1">Study Period End</label>
            <input
              type="date"
              value={studyPeriodEnd}
              onChange={(e) => setStudyPeriodEnd(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-xs"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1] mb-1">Next Payment Due Date</label>
            <input
              type="date"
              value={nextPaymentDate}
              onChange={(e) => setNextPaymentDate(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-xs"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1] mb-1">Note / Remarks</label>
            <input
              type="text"
              placeholder="Optional payment note or installment details"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-xs"
            />
          </div>
        </div>

        {paymentMethod !== 'Cash' && (
          <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300 text-[11px] flex items-center gap-2">
            <ShieldCheck size={14} className="shrink-0" />
            <span>
              Staff Verification Required: Confirm that the <strong>{paymentMethod}</strong> funds have actually arrived in ECC&apos;s bank account before saving.
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-[#29364D]">
          <button
            type="button"
            onClick={() => {
              setFeeRows(buildDefaultFeeRows(Number(paymentData?.totalTuition ?? 100)));
              setDiscount('0');
              setFormError('');
              setIdempotencyKey(createIdempotencyKey());
            }}
            className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-[#29364D] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1E293B] font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw size={13} />
            <span>Reset Draft</span>
          </button>

          {canConfirmPayments && (
            <button
              type="submit"
              disabled={isSaving || feeTotals.currentBalance <= 0}
              className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1.5 shadow-xs disabled:opacity-50 cursor-pointer"
            >
              {isSaving ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
              <span>{isSaving ? 'Recording Payment...' : 'Save Payment & Issue Receipt'}</span>
            </button>
          )}
        </div>
      </form>

      {/* 7. COMPLETE PAYMENT HISTORY TABLE */}
      <div ref={historySectionRef} className="bg-white dark:bg-[#111C32] rounded-2xl border border-slate-200 dark:border-[#29364D] shadow-xs overflow-hidden">
        <div className="p-4 bg-slate-50 dark:bg-[#0E1729] border-b border-slate-200 dark:border-[#29364D] flex items-center justify-between">
          <div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <History size={16} className="text-indigo-600 dark:text-indigo-400" />
              <span>Payment History & Official Receipts</span>
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
              Immutable saved receipts. Reprinting preserves the exact class label and balance recorded at payment time.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500">
            {paymentData?.history?.length || 0} Records
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/80 dark:bg-[#1E293B] border-b border-slate-200 dark:border-[#29364D] text-slate-500 uppercase text-[10px] font-bold">
              <tr>
                <th className="py-2.5 px-3">Receipt Number</th>
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Student</th>
                <th className="py-2.5 px-3">Class / Study Group</th>
                <th className="py-2.5 px-3">Amount Paid</th>
                <th className="py-2.5 px-3">Method</th>
                <th className="py-2.5 px-3">Balance After</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#29364D]">
              {isLoading ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-400">
                    Loading payment history from MySQL...
                  </td>
                </tr>
              ) : !paymentData?.history || paymentData.history.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-400">
                    No payments recorded yet.
                  </td>
                </tr>
              ) : (
                paymentData.history.map((tx) => {
                  const isReversed = tx.status === 'Reversed';
                  const isKhrTx = String(tx.currency || 'USD').toUpperCase() === 'KHR';
                  return (
                    <tr key={tx.id} className={`hover:bg-slate-50/60 dark:hover:bg-[#1E293B]/50 ${isReversed ? 'opacity-60 line-through' : ''}`}>
                      <td className="py-2.5 px-3 font-mono font-bold text-indigo-700 dark:text-indigo-400 whitespace-nowrap">
                        {tx.receiptNo}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">{tx.paymentDate}</td>
                      <td className="py-2.5 px-3 font-semibold whitespace-nowrap">{tx.studentName || displayName}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="font-medium text-slate-800 dark:text-slate-200">{tx.classLevel || '—'}</span>
                        {tx.classSource === 'custom' && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                            Custom
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                        {isKhrTx
                          ? `${Math.round(Number(tx.amountPaid || 0)).toLocaleString()} ៛`
                          : `$${Number(tx.amountPaid || 0).toFixed(2)}`}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">{tx.paymentMethod}</td>
                      <td className="py-2.5 px-3 font-mono font-semibold whitespace-nowrap">
                        ${Number(tx.balanceAfter ?? 0).toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <StatusBadge status={isReversed ? 'Inactive' : (tx.paymentStatusAfter || 'Paid')} size="sm" />
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        {!isReversed && (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setPreviewReceipt(tx)}
                              title="View Receipt"
                              className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 cursor-pointer"
                            >
                              <Eye size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownloadPdf(tx)}
                              disabled={isExportingPdf}
                              title="Download PDF"
                              className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 cursor-pointer disabled:opacity-50"
                            >
                              <Download size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownloadJpg(tx)}
                              disabled={isExportingJpg}
                              title="Download JPG (ទាញយករូបភាព JPG)"
                              className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/50 cursor-pointer disabled:opacity-50"
                            >
                              <ImageDown size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePrintReceipt(tx)}
                              title="Print Receipt"
                              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                            >
                              <Printer size={14} />
                            </button>
                            {canConfirmPayments && (
                              <button
                                type="button"
                                onClick={() => {
                                  setReceiptToReverse(tx);
                                  setReversalReason('');
                                }}
                                title="Void / Reverse Payment (Audit Trail)"
                                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                              >
                                <Ban size={14} />
                              </button>
                            )}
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

      {/* ACTION A CONFIRMATION MODAL — SAVE FEE CHANGES (WITH MANDATORY AUDIT REASON) */}
      <Modal
        isOpen={isFeeSaveModalOpen}
        onClose={() => setIsFeeSaveModalOpen(false)}
        title="Confirm Save Fee Changes"
        description="Updates this student's agreed charges in MySQL and logs an audit entry. Does NOT create a payment or issue a receipt."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleConfirmSaveFeeChanges} className="space-y-4 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#1E293B] border border-slate-200 dark:border-[#29364D] space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-500">New Total Charges:</span>
              <strong className="font-mono">${feeTotals.totalCharges.toFixed(2)}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Discount:</span>
              <strong className="font-mono text-amber-600">-${feeTotals.discountAmount.toFixed(2)}</strong>
            </div>
            <div className="flex justify-between border-t border-slate-200 dark:border-[#29364D] pt-1">
              <span className="font-bold text-slate-700 dark:text-slate-200">New Net Payable:</span>
              <strong className="font-mono text-indigo-700 dark:text-indigo-400">${Math.max(0, feeTotals.totalCharges - feeTotals.discountAmount).toFixed(2)}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Previously Paid:</span>
              <strong className="font-mono text-emerald-600">${feeTotals.previouslyPaid.toFixed(2)}</strong>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
              Mandatory Reason for Fee Adjustment *
            </label>
            <textarea
              rows={3}
              required
              placeholder="e.g. Sibling discount approved, tuition adjusted from $120 to $100..."
              value={feeChangeReason}
              onChange={(e) => setFeeChangeReason(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-xs"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsFeeSaveModalOpen(false)}
              className="px-3.5 py-2 rounded-lg text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSavingFees || !feeChangeReason.trim()}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold disabled:opacity-50 cursor-pointer"
            >
              {isSavingFees ? 'Saving...' : 'Save Fee Changes'}
            </button>
          </div>
        </form>
      </Modal>

      {/* AUTHORIZED VOID / REVERSAL CONFIRMATION MODAL */}
      <Modal
        isOpen={Boolean(receiptToReverse)}
        onClose={() => setReceiptToReverse(null)}
        title={`Void / Reverse Receipt ${receiptToReverse?.receiptNo || ''}`}
        description="Finalized receipts are never deleted. Reversing preserves full audit history and recalculates the student's balance."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleConfirmReverse} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
              Mandatory Reason for Reversal *
            </label>
            <textarea
              rows={3}
              required
              placeholder="e.g. Incorrect amount entered, duplicate transfer, or bank reversal..."
              value={reversalReason}
              onChange={(e) => setReversalReason(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-xs"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReceiptToReverse(null)}
              className="px-3.5 py-2 rounded-lg text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isReversing || !reversalReason.trim()}
              className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold disabled:opacity-50 cursor-pointer"
            >
              {isReversing ? 'Reversing...' : 'Confirm Reversal'}
            </button>
          </div>
        </form>
      </Modal>

      {/* PAYMENT RECORDED SUCCESSFULLY MODAL */}
      <PaymentSuccessModal
        isOpen={Boolean(successReceipt)}
        receipt={successReceipt}
        isExportingPdf={isExportingPdf}
        isExportingJpg={isExportingJpg}
        onPreviewReceipt={() => {
          const rec = successReceipt;
          setSuccessReceipt(null);
          setPreviewReceipt(rec);
        }}
        onDownloadPdf={() => handleDownloadPdf(successReceipt)}
        onDownloadJpg={() => handleDownloadJpg(successReceipt)}
        onPrintReceipt={() => {
          const rec = successReceipt;
          setSuccessReceipt(null);
          handlePrintReceipt(rec);
        }}
        onViewHistory={() => {
          setSuccessReceipt(null);
          historySectionRef.current?.scrollIntoView({ behavior: 'smooth' });
        }}
        onClose={() => setSuccessReceipt(null)}
      />

      {/* OFFICIAL RECEIPT PREVIEW MODAL */}
      <ReceiptPreviewModal
        isOpen={Boolean(previewReceipt)}
        receipt={previewReceipt}
        onClose={() => setPreviewReceipt(null)}
      />

      {/* OFF-SCREEN 1:1 A4 TARGET FOR DIRECT PDF EXPORT */}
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
          <EccPaymentReceipt ref={directReceiptRef} receipt={directExportReceipt} id="ecc-payment-receipt-page-direct" />
        </div>
      )}
    </motion.div>
  );
};
