import { useState, useMemo, useRef, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Users, 
  UserCheck, 
  UserMinus, 
  GraduationCap, 
  Search, 
  Download, 
  Upload, 
  Printer, 
  Plus, 
  Edit2, 
  Archive, 
  Trash2, 
  Eye, 
  Award,
  ChevronLeft, 
  ChevronRight, 
  ArrowUpDown, 
  RotateCcw, 
  CheckSquare, 
  Square, 
  MinusSquare,
  AlertCircle,
  X,
  Layers,
  Sparkles,
  MoreHorizontal,
  CreditCard,
  Receipt,
  FileText,
  Activity,
  Phone
} from 'lucide-react';
import { useApp } from '../context/useApp';
import { StatusBadge } from '../components/ui/StatusBadge';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EvaluationPreviewModal } from '../components/evaluation/EvaluationPreviewModal';
import StudentProfilePhotoUpload from '../components/StudentProfilePhotoUpload';
import { getStudentThumbnailUrl, DEFAULT_STUDENT_AVATAR } from '../constants/avatars';
import { formatGrade, formatStudentName, formatAttendanceRate, toKhmerDigits } from '../utils/formatters';
import { getOfficialStudentId } from '../utils/studentId';
import { OFFICIAL_INSTITUTION } from '../constants/institution';

const ALL_GRADES = [
  'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6',
  'Grade 7', 'Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'
];

export const StudentsView = () => {
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { 
    students, 
    studentsLoading,
    studentsError,
    refreshStudents,
    classes = [], 
    subjects = [],
    setSelectedStudent, 
    setIsAddStudentOpen, 
    registerAndEnrollStudent,
    updateStudent,
    archiveStudent,
    deleteStudent,
    bulkUpdateStudentStatus,
    bulkAssignStudentClass,
    bulkArchiveStudents,
    addToast 
  } = useApp();

  // Search & Filter States
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('All');
  const [subjectFilter, setSubjectFilter] = useState('All');
  const [genderFilter, setGenderFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [attendanceFilter, setAttendanceFilter] = useState('All');
  const [tuitionFilter, setTuitionFilter] = useState('All');
  const [evalFilter, setEvalFilter] = useState('All');

  // Sorting state
  const [sortField, setSortField] = useState('name');
  const [sortDirection, setSortDirection] = useState('asc'); // 'asc' | 'desc'

  // Selection & Bulk Actions
  const [selectedIds, setSelectedIds] = useState([]);
  const [isBulkAssignOpen, setIsBulkAssignOpen] = useState(false);
  const [isBulkStatusOpen, setIsBulkStatusOpen] = useState(false);
  const [isBulkArchiveConfirmOpen, setIsBulkArchiveConfirmOpen] = useState(false);
  const [targetClassId, setTargetClassId] = useState('');
  const [targetStatus, setTargetStatus] = useState('Active');

  // Dropdown menu state
  const [openDropdownId, setOpenDropdownId] = useState(null);
  const dropdownRef = useRef(null);

  // Single Item Modals
  const [studentToEdit, setStudentToEdit] = useState(null);
  const [studentToArchive, setStudentToArchive] = useState(null);
  const [studentToDelete, setStudentToDelete] = useState(null);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importDataText, setImportDataText] = useState('');

  // Evaluation Report PDF Modal
  const [studentForReport, setStudentForReport] = useState(null);
  const [isReportOpen, setIsReportOpen] = useState(false);

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const printRef = useRef(null);

  // Close row dropdown on outside click or escape
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setOpenDropdownId(null);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setOpenDropdownId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // 6 Statistics Cards Calculated Dynamically from MySQL Data
  const stats = useMemo(() => {
    const total = students.length;
    const active = students.filter(s => s.status === 'Active').length;
    const inactive = students.filter(s => s.status === 'Inactive' || s.status === 'Archived' || s.status === 'Withdrawn').length;
    
    // Total Enrollments: active students enrolled in a class
    const totalEnrollments = students.filter(s => s.status === 'Active' && (s.classId || s.className)).length;
    
    // Average Attendance %
    const studentsWithAttendance = students.filter(s => typeof s.attendanceRate === 'number' && !isNaN(s.attendanceRate));
    const avgAttendance = studentsWithAttendance.length > 0
      ? Math.round(studentsWithAttendance.reduce((acc, s) => acc + s.attendanceRate, 0) / studentsWithAttendance.length)
      : 0;

    // Outstanding Payments: Unpaid, Partial, or Overdue
    const outstandingPayments = students.filter(s => {
      const p = s.paymentStatus || s.tuitionStatus || 'Unpaid';
      return ['Unpaid', 'Partial', 'Overdue'].includes(p);
    }).length;

    return { total, active, inactive, totalEnrollments, avgAttendance, outstandingPayments };
  }, [students]);

  // Check if any filter is active
  const isFiltered = useMemo(() => {
    return (
      search.trim() !== '' ||
      classFilter !== 'All' ||
      subjectFilter !== 'All' ||
      genderFilter !== 'All' ||
      statusFilter !== 'All' ||
      attendanceFilter !== 'All' ||
      tuitionFilter !== 'All' ||
      evalFilter !== 'All'
    );
  }, [search, classFilter, subjectFilter, genderFilter, statusFilter, attendanceFilter, tuitionFilter, evalFilter]);

  const handleResetFilters = () => {
    setSearch('');
    setClassFilter('All');
    setSubjectFilter('All');
    setGenderFilter('All');
    setStatusFilter('All');
    setAttendanceFilter('All');
    setTuitionFilter('All');
    setEvalFilter('All');
    setCurrentPage(1);
  };

  // Filter Logic
  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      const q = search.trim().toLowerCase();
      if (q) {
        const officialId = getOfficialStudentId(s).toLowerCase();
        const matchName = s.name && s.name.toLowerCase().includes(q);
        const matchKhmer = s.khmerName && s.khmerName.includes(q);
        const matchId = (s.id && String(s.id).toLowerCase().includes(q)) || 
                        (s.studentId && String(s.studentId).toLowerCase().includes(q)) || 
                        officialId.includes(q);
        const matchGuardian = s.guardianName && s.guardianName.toLowerCase().includes(q);
        const matchPhone = (s.guardianPhone && s.guardianPhone.includes(q)) || (s.studentPhone && s.studentPhone.includes(q));
        if (!matchName && !matchKhmer && !matchId && !matchGuardian && !matchPhone) {
          return false;
        }
      }

      if (classFilter !== 'All' && s.className !== classFilter) return false;
      if (subjectFilter !== 'All') {
        const matchesSubj = (s.subject && s.subject === subjectFilter) || 
                            (s.className && s.className.toLowerCase().includes(subjectFilter.toLowerCase()));
        if (!matchesSubj) return false;
      }
      if (genderFilter !== 'All' && s.gender !== genderFilter) return false;
      if (statusFilter !== 'All') {
        if (statusFilter === 'Inactive') {
          if (!['Inactive', 'Withdrawn', 'Archived'].includes(s.status)) return false;
        } else if (s.status !== statusFilter) {
          return false;
        }
      }
      
      if (attendanceFilter !== 'All') {
        const rate = s.attendanceRate || 0;
        if (attendanceFilter === 'Present' && rate < 90) return false;
        if (attendanceFilter === 'Late' && (rate < 80 || rate >= 90)) return false;
        if (attendanceFilter === 'Absent' && rate >= 80) return false;
        if (attendanceFilter === 'Excused' && s.attendanceStatus !== 'Excused') return false;
      }

      const currentPayment = s.paymentStatus || s.tuitionStatus || 'Unpaid';
      if (tuitionFilter !== 'All' && currentPayment !== tuitionFilter) return false;
      if (evalFilter !== 'All') {
        if (evalFilter === 'Needs Evaluation') {
          if (s.evaluationStatus === 'Evaluated') return false;
        } else if (s.evaluationStatus !== evalFilter) {
          return false;
        }
      }

      return true;
    });
  }, [students, search, classFilter, subjectFilter, genderFilter, statusFilter, attendanceFilter, tuitionFilter, evalFilter]);

  // Sorting
  const sortedStudents = useMemo(() => {
    const list = [...filteredStudents];
    list.sort((a, b) => {
      let valA = a[sortField] || '';
      let valB = b[sortField] || '';

      if (sortField === 'name') {
        valA = lang === 'km' ? (a.khmerName || a.name) : a.name;
        valB = lang === 'km' ? (b.khmerName || b.name) : b.name;
      } else if (sortField === 'grade') {
        const matchA = (a.grade || '').match(/\d+/);
        const matchB = (b.grade || '').match(/\d+/);
        valA = matchA ? parseInt(matchA[0], 10) : 0;
        valB = matchB ? parseInt(matchB[0], 10) : 0;
      } else if (sortField === 'attendanceRate') {
        valA = a.attendanceRate || 0;
        valB = b.attendanceRate || 0;
      }

      if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
      if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });
    return list;
  }, [filteredStudents, sortField, sortDirection, lang]);

  // Pagination
  const totalItems = sortedStudents.length;
  const totalPages = Math.ceil(totalItems / pageSize) || 1;
  const paginatedStudents = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedStudents.slice(start, start + pageSize);
  }, [sortedStudents, currentPage, pageSize]);

  // Sort toggle handler
  const handleSort = (field) => {
    if (sortField === field) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  // Selection handlers
  const handleToggleSelectAllOnPage = () => {
    if (isAllOnPageSelected) {
      const pageIds = new Set(paginatedStudents.map(s => s.id));
      setSelectedIds(prev => prev.filter(id => !pageIds.has(id)));
    } else {
      const pageIds = paginatedStudents.map(s => s.id);
      setSelectedIds(prev => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const handleSelectRow = (id) => {
    setSelectedIds(prev => 
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const isAllOnPageSelected = paginatedStudents.length > 0 && paginatedStudents.every(s => selectedIds.includes(s.id));
  const isSomeOnPageSelected = paginatedStudents.some(s => selectedIds.includes(s.id)) && !isAllOnPageSelected;

  // CSV Export (UTF-8 with BOM for Khmer Excel compatibility)
  const exportStudentsToCSV = (studentsToExport, filename = 'ECC_Student_Roster.csv') => {
    const headers = [
      'Student ID',
      'English Name',
      'Khmer Name',
      'Gender',
      'Grade',
      'Class',
      'Teacher',
      'Parent/Guardian',
      'Guardian Phone',
      'Attendance Rate (%)',
      'Tuition Status',
      'Evaluation Status',
      'Status'
    ];

    const rows = studentsToExport.map(s => [
      `"${getOfficialStudentId(s)}"`,
      `"${(s.name || '').replace(/"/g, '""')}"`,
      `"${(s.khmerName || '').replace(/"/g, '""')}"`,
      `"${s.gender || ''}"`,
      `"${s.grade || ''}"`,
      `"${(s.className || '').replace(/"/g, '""')}"`,
      `"${(s.teacher || '').replace(/"/g, '""')}"`,
      `"${(s.guardianName || '').replace(/"/g, '""')}"`,
      `"${s.guardianPhone || ''}"`,
      `"${s.attendanceRate || 0}"`,
      `"${s.tuitionStatus || s.paymentStatus || 'Unpaid'}"`,
      `"${s.evaluationStatus || ''}"`,
      `"${s.status || ''}"`
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    addToast({
      type: 'success',
      title: t('students.export_toast_title', 'CSV Export Complete'),
      message: t('students.export_toast_msg', 'Student roster successfully exported with Khmer UTF-8 encoding.')
    });
  };

  const handlePrint = () => {
    window.print();
  };

  // Open Evaluation Report
  const handleOpenEvaluationReport = (student) => {
    setStudentForReport(student);
    setIsReportOpen(true);
    setOpenDropdownId(null);
  };

  // Single Delete Confirm
  const handleDeleteConfirm = () => {
    if (!studentToDelete) return;
    deleteStudent(studentToDelete.id);
    setSelectedIds(prev => prev.filter(id => id !== studentToDelete.id));
    setStudentToDelete(null);
  };

  // Single Archive Confirm
  const handleArchiveConfirm = () => {
    if (!studentToArchive) return;
    archiveStudent(studentToArchive.id);
    setSelectedIds(prev => prev.filter(id => id !== studentToArchive.id));
    setStudentToArchive(null);
  };

  // Bulk Archive Confirm
  const handleBulkArchiveConfirm = () => {
    bulkArchiveStudents(selectedIds);
    setSelectedIds([]);
    setIsBulkArchiveConfirmOpen(false);
  };

  // Bulk Assign Submit
  const handleBulkAssignSubmit = (e) => {
    e.preventDefault();
    const target = classes.find(c => c.id === targetClassId);
    if (!target) return;
    bulkAssignStudentClass(selectedIds, target);
    setIsBulkAssignOpen(false);
    setSelectedIds([]);
  };

  // Bulk Status Submit
  const handleBulkStatusSubmit = (e) => {
    e.preventDefault();
    bulkUpdateStudentStatus(selectedIds, targetStatus);
    setIsBulkStatusOpen(false);
    setSelectedIds([]);
  };

  // CSV/JSON Data Import Handler (Persists directly to MySQL)
  const handleImportSubmit = async (e) => {
    e.preventDefault();
    if (!importDataText.trim()) return;

    try {
      const lines = importDataText.trim().split('\n').filter((l) => l.trim() !== '');
      const parsedLearners = [];
      const fallbackActiveClass = classes.find((c) => c.status === 'Active') || classes[0];

      lines.forEach((line) => {
        const parts = line.split(',').map(p => p.trim());
        if (parts.length >= 2 && parts[0].toLowerCase() !== 'name') {
          const name = parts[0];
          const khmerName = parts[1] || '';
          const gender = parts[2] === 'Female' ? 'Female' : 'Male';
          const grade = parts[3] || fallbackActiveClass?.gradeLevel || 'Grade 4';
          const rawClassName = parts[4] || '';
          const matchedClass = classes.find(
            (c) => c.name.toLowerCase() === rawClassName.toLowerCase() || c.code?.toLowerCase() === rawClassName.toLowerCase()
          ) || classes.find((c) => c.gradeLevel === grade && c.status === 'Active') || fallbackActiveClass;

          const guardianName = parts[5] || '';
          const guardianPhone = parts[6] || '';

          parsedLearners.push({
            name,
            khmerName,
            gender,
            grade: matchedClass?.gradeLevel || grade,
            classId: matchedClass?.id,
            className: matchedClass?.name || rawClassName,
            guardianName,
            guardianPhone,
            tuitionStatus: 'Unpaid',
            paymentStatus: 'Unpaid',
            status: 'Active',
            avatar: DEFAULT_STUDENT_AVATAR
          });
        }
      });

      if (parsedLearners.length === 0) {
        addToast({
          type: 'error',
          title: 'Import Failed',
          message: 'Please follow the format: Name, Khmer Name, Gender, Grade, Class, Guardian, Phone'
        });
        return;
      }

      if (!fallbackActiveClass?.id) {
        addToast({
          type: 'error',
          title: 'No Active Class Available',
          message: 'Please create an active English Class before importing students.'
        });
        return;
      }

      let importedCount = 0;
      for (const learner of parsedLearners) {
        await registerAndEnrollStudent(learner, learner.classId || fallbackActiveClass.id);
        importedCount += 1;
      }

      addToast({
        type: 'success',
        title: t('students.import_modal_title', 'Import Successful'),
        message: `Successfully registered and enrolled ${importedCount} student(s) in database.`
      });
      setIsImportModalOpen(false);
      setImportDataText('');
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Import Error',
        message: err?.response?.data?.error || err?.message || 'Could not import all student records.'
      });
    }
  };

  const numDisplay = (val) => (lang === 'km' ? toKhmerDigits(val) : val);

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12 print:p-0 print:m-0">
      {/* Printable Document Header (visible only on @media print) */}
      <div className="hidden print:block mb-6 border-b-2 border-slate-900 pb-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900" style={{ fontFamily: '"Moul", serif' }}>
              {OFFICIAL_INSTITUTION.khmerName}
            </h2>
            <h1 className="text-xl font-bold uppercase tracking-wider text-slate-900 mt-0.5">
              {OFFICIAL_INSTITUTION.englishName} ({OFFICIAL_INSTITUTION.shortName})
            </h1>
            <p className="text-xs font-medium text-slate-700">
              {OFFICIAL_INSTITUTION.department}
            </p>
            <p className="text-sm font-semibold text-slate-700 mt-1">
              Official Student Enrollment & Academic Roster (Grade 1–12)
            </p>
          </div>
          <div className="text-right text-xs text-slate-600">
            <p>Date: {new Date().toLocaleDateString()}</p>
            <p>Total Records: {filteredStudents.length}</p>
          </div>
        </div>
      </div>

      {/* 1. Page Header with Breadcrumbs & Primary Actions */}
      <div className="print:hidden bg-white dark:bg-[#111C32] p-6 rounded-2xl border border-slate-200/80 dark:border-[#29364D] shadow-xs">
        {/* Breadcrumb Navigation */}
        <nav className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mb-2">
          <Link to="/admin" className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors">
            Dashboard
          </Link>
          <ChevronRight size={13} className="text-slate-400" />
          <span className="font-semibold text-slate-700 dark:text-slate-300">
            {t('students.title', 'Student Management')}
          </span>
        </nav>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {t('students.title', 'Student Management')}
              </h1>
              <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800">
                {students.length} Total Learners
              </span>
              <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800">
                {stats.active} Active
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-2xl leading-relaxed">
              {t('students.subtitle', 'Manage student profiles, enrollment, academic performance, and payments.')}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => exportStudentsToCSV(filteredStudents, `ECC_Students_${new Date().toISOString().slice(0, 10)}.csv`)}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-[#29364D] text-slate-700 dark:text-[#CBD5E1] hover:bg-slate-50 dark:hover:bg-[#29364D] hover:text-indigo-600 dark:hover:text-indigo-400 text-xs font-semibold shadow-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              title={t('students.export_csv', 'Export CSV')}
            >
              <Download size={14} className="text-slate-500 dark:text-slate-400" />
              <span>{t('students.export_csv', 'Export CSV')}</span>
            </button>

            <button
              onClick={() => setIsImportModalOpen(true)}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-[#29364D] text-slate-700 dark:text-[#CBD5E1] hover:bg-slate-50 dark:hover:bg-[#29364D] hover:text-indigo-600 dark:hover:text-indigo-400 text-xs font-semibold shadow-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              title={t('students.import_students', 'Import')}
            >
              <Upload size={14} className="text-slate-500 dark:text-slate-400" />
              <span>{t('students.import_students', 'Import')}</span>
            </button>

            <button
              onClick={handlePrint}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-[#29364D] text-slate-700 dark:text-[#CBD5E1] hover:bg-slate-50 dark:hover:bg-[#29364D] hover:text-indigo-600 dark:hover:text-indigo-400 text-xs font-semibold shadow-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              title={t('students.print_roster', 'Print')}
            >
              <Printer size={14} className="text-slate-500 dark:text-slate-400" />
              <span>{t('students.print_roster', 'Print')}</span>
            </button>

            <button
              onClick={() => setIsAddStudentOpen(true)}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <Plus size={15} />
              <span>{t('students.register_student', 'Register New Student')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* API Error Alert Banner (Never disguise failed API requests as empty data) */}
      {studentsError && (
        <div className="print:hidden p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-rose-800 dark:text-rose-200 text-xs">
            <AlertCircle size={18} className="text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-sm">Failed to Load Student Roster</p>
              <p className="mt-0.5 text-rose-700 dark:text-rose-300">{studentsError}</p>
            </div>
          </div>
          <button
            onClick={() => refreshStudents()}
            className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1.5 self-start sm:self-center cursor-pointer shrink-0"
          >
            <RotateCcw size={13} />
            <span>Retry Sync</span>
          </button>
        </div>
      )}

      {/* 2. Modern 6 Statistics Cards (Real MySQL Data) */}
      <div className="print:hidden grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {/* Card 1: Total Students */}
        <div className="bg-white dark:bg-[#111C32] p-4 rounded-2xl border border-slate-200/80 dark:border-[#29364D] shadow-xs hover:border-indigo-300 dark:hover:border-indigo-600 transition-all">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t('students.stat_total', 'Total Students')}
            </span>
            <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
              <Users size={16} />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              {numDisplay(stats.total)}
            </span>
            <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 px-1.5 py-0.5 rounded-md">
              100%
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Official student roster</p>
        </div>

        {/* Card 2: Active Students */}
        <div className="bg-white dark:bg-[#111C32] p-4 rounded-2xl border border-slate-200/80 dark:border-[#29364D] shadow-xs hover:border-emerald-300 dark:hover:border-emerald-600 transition-all">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t('students.stat_active', 'Active Students')}
            </span>
            <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
              <UserCheck size={16} />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              {numDisplay(stats.active)}
            </span>
            <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-1.5 py-0.5 rounded-md">
              {numDisplay(stats.total > 0 ? Math.round((stats.active / stats.total) * 100) : 0)}%
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Currently in session</p>
        </div>

        {/* Card 3: Inactive Students */}
        <div className="bg-white dark:bg-[#111C32] p-4 rounded-2xl border border-slate-200/80 dark:border-[#29364D] shadow-xs hover:border-amber-300 dark:hover:border-amber-600 transition-all">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t('students.stat_inactive', 'Inactive Students')}
            </span>
            <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400">
              <UserMinus size={16} />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              {numDisplay(stats.inactive)}
            </span>
            <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 px-1.5 py-0.5 rounded-md">
              {numDisplay(stats.total > 0 ? Math.round((stats.inactive / stats.total) * 100) : 0)}%
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Archived or withdrawn</p>
        </div>

        {/* Card 4: Total Enrollments */}
        <div className="bg-white dark:bg-[#111C32] p-4 rounded-2xl border border-slate-200/80 dark:border-[#29364D] shadow-xs hover:border-blue-300 dark:hover:border-blue-600 transition-all">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Enrollments
            </span>
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
              <GraduationCap size={16} />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              {numDisplay(stats.totalEnrollments)}
            </span>
            <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 px-1.5 py-0.5 rounded-md">
              {classes.length} Classes
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Classroom placements</p>
        </div>

        {/* Card 5: Average Attendance */}
        <div className="bg-white dark:bg-[#111C32] p-4 rounded-2xl border border-slate-200/80 dark:border-[#29364D] shadow-xs hover:border-emerald-300 dark:hover:border-emerald-600 transition-all">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Avg Attendance
            </span>
            <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
              <Activity size={16} />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 tracking-tight">
              {numDisplay(stats.avgAttendance)}%
            </span>
            <span className={`text-[11px] font-semibold px-1.5 py-0.5 rounded-md ${
              stats.avgAttendance >= 90 ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600' : 'bg-amber-50 dark:bg-amber-950/60 text-amber-600'
            }`}>
              {stats.avgAttendance >= 90 ? 'High' : 'Moderate'}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Across all cohorts</p>
        </div>

        {/* Card 6: Outstanding Payments */}
        <div className="bg-white dark:bg-[#111C32] p-4 rounded-2xl border border-slate-200/80 dark:border-[#29364D] shadow-xs hover:border-rose-300 dark:hover:border-rose-600 transition-all">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Outstanding Due
            </span>
            <div className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400">
              <CreditCard size={16} />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 tracking-tight">
              {numDisplay(stats.outstandingPayments)}
            </span>
            <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60 px-1.5 py-0.5 rounded-md">
              Unpaid
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Pending tuition dues</p>
        </div>
      </div>

      {/* 3. Search & 7 Filter Controls Toolbar */}
      <div className="print:hidden bg-white dark:bg-[#111C32] p-5 rounded-2xl border border-slate-200/80 dark:border-[#29364D] shadow-xs space-y-4">
        {/* Top search & Reset button */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              placeholder={t('students.search_placeholder', 'Search by student name (Khmer/English), official ID, phone, or guardian...')}
              className="w-full pl-10 pr-9 py-2.5 rounded-xl border border-slate-200 dark:border-[#29364D] text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all placeholder:text-slate-400 bg-slate-50/50 dark:bg-[#1E293B] text-slate-800 dark:text-white"
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 cursor-pointer"
              >
                <X size={15} />
              </button>
            )}
          </div>

          {isFiltered && (
            <button
              onClick={handleResetFilters}
              className="px-3.5 py-2.5 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/40 border border-rose-200/60 dark:border-rose-900/50 flex items-center gap-1.5 transition-colors self-start md:self-auto cursor-pointer"
            >
              <RotateCcw size={14} />
              <span>{t('students.reset_filters_btn', 'Reset Filters')}</span>
            </button>
          )}
        </div>

        {/* 7 Filter Dropdowns Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 pt-2 border-t border-slate-100 dark:border-[#29364D]">
          {/* 1. Class */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
              {t('students.filter_class', 'Class')}
            </label>
            <select
              value={classFilter}
              onChange={(e) => { setClassFilter(e.target.value); setCurrentPage(1); }}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
            >
              <option value="All">{t('students.filter_all_classes', 'All Classes')}</option>
              {classes.map(c => (
                <option key={c.id} value={c.name}>{c.name}</option>
              ))}
            </select>
          </div>

          {/* 2. Subject / Course */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
              {t('students.filter_subject', 'Subject')}
            </label>
            <select
              value={subjectFilter}
              onChange={(e) => { setSubjectFilter(e.target.value); setCurrentPage(1); }}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
            >
              <option value="All">{t('students.filter_all_subjects', 'All Subjects')}</option>
              {subjects.map(s => (
                <option key={s.id} value={s.name}>{s.name}</option>
              ))}
            </select>
          </div>

          {/* 3. Gender */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
              {t('students.filter_gender', 'Gender')}
            </label>
            <select
              value={genderFilter}
              onChange={(e) => { setGenderFilter(e.target.value); setCurrentPage(1); }}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
            >
              <option value="All">{t('students.filter_all_genders', 'All Genders')}</option>
              <option value="Male">{t('common.male', 'Male')}</option>
              <option value="Female">{t('common.female', 'Female')}</option>
            </select>
          </div>

          {/* 4. Student Status */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
              {t('students.filter_status', 'Status')}
            </label>
            <select
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setCurrentPage(1); }}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
            >
              <option value="All">{t('students.filter_all_statuses', 'All Statuses')}</option>
              <option value="Active">{t('common.active', 'Active')}</option>
              <option value="Inactive">{t('common.inactive', 'Inactive')}</option>
              <option value="Archived">{t('common.archived', 'Archived')}</option>
              <option value="Probation">{t('common.probation', 'Probation')}</option>
              <option value="Graduated">{t('common.graduated', 'Graduated')}</option>
              <option value="Withdrawn">{t('common.withdrawn', 'Withdrawn')}</option>
            </select>
          </div>

          {/* 5. Attendance */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
              {t('students.filter_attendance', 'Attendance')}
            </label>
            <select
              value={attendanceFilter}
              onChange={(e) => { setAttendanceFilter(e.target.value); setCurrentPage(1); }}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
            >
              <option value="All">{t('students.filter_all_attendance', 'All Attendance')}</option>
              <option value="Present">{t('common.present', 'Present')} (&ge;90%)</option>
              <option value="Late">{t('common.late', 'Late')} (80-89%)</option>
              <option value="Absent">{t('common.absent', 'Absent')} (&lt;80%)</option>
              <option value="Excused">{t('common.excused', 'Excused')}</option>
            </select>
          </div>

          {/* 6. Payment Status */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
              {t('students.payment_status', 'Payment Status')}
            </label>
            <select
              value={tuitionFilter}
              onChange={(e) => { setTuitionFilter(e.target.value); setCurrentPage(1); }}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
            >
              <option value="All">{t('students.filter_all_tuition', 'All Payments')}</option>
              <option value="Paid">{t('common.paid', 'Paid')}</option>
              <option value="Partial">{t('common.partial', 'Partial')}</option>
              <option value="Unpaid">{t('common.unpaid', 'Unpaid')}</option>
              <option value="Overdue">Overdue</option>
            </select>
          </div>

          {/* 7. Evaluation Status */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
              {t('students.filter_eval', 'Evaluation')}
            </label>
            <select
              value={evalFilter}
              onChange={(e) => { setEvalFilter(e.target.value); setCurrentPage(1); }}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
            >
              <option value="All">{t('students.filter_all_eval', 'All Evaluations')}</option>
              <option value="Evaluated">{t('common.evaluated', 'Evaluated')}</option>
              <option value="Needs Evaluation">{t('common.needs_evaluation', 'Needs Evaluation')}</option>
            </select>
          </div>
        </div>
      </div>

      {/* Floating Bulk Actions Bar */}
      <AnimatePresence>
        {selectedIds.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 15 }}
            transition={{ duration: 0.15 }}
            className="print:hidden sticky top-4 z-30 bg-slate-900 text-white px-5 py-3 rounded-2xl shadow-xl flex items-center justify-between gap-3 flex-wrap border border-slate-800"
          >
            <div className="flex items-center gap-2.5">
              <span className="p-1 rounded-md bg-indigo-500/20 text-indigo-300">
                <CheckSquare size={16} />
              </span>
              <span className="text-xs font-semibold">
                {t('students.bulk_selected_count', { count: numDisplay(selectedIds.length) })}
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap text-xs">
              <button
                onClick={() => setIsBulkAssignOpen(true)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Layers size={13} />
                <span>{t('students.bulk_assign_class', 'Assign Class')}</span>
              </button>

              <button
                onClick={() => setIsBulkStatusOpen(true)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Sparkles size={13} />
                <span>{t('students.bulk_change_status', 'Change Status')}</span>
              </button>

              <button
                onClick={() => {
                  const selectedStudents = students.filter(s => selectedIds.includes(s.id));
                  exportStudentsToCSV(selectedStudents, `ECC_Selected_Students_${selectedIds.length}.csv`);
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Download size={13} />
                <span>{t('students.bulk_export', 'Export Selected')}</span>
              </button>

              <button
                onClick={handlePrint}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Printer size={13} />
                <span>{t('students.bulk_print', 'Print')}</span>
              </button>

              <button
                onClick={() => setIsBulkArchiveConfirmOpen(true)}
                className="px-3 py-1.5 rounded-lg bg-amber-600/20 hover:bg-amber-600/30 text-amber-300 border border-amber-500/40 font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Archive size={13} />
                <span>{t('students.bulk_archive', 'Archive')}</span>
              </button>

              <button
                onClick={() => setSelectedIds([])}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                title={t('common.deselect_all', 'Deselect All')}
              >
                <X size={15} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 4. Modern Student Table (10 Columns) */}
      <div className="bg-white dark:bg-[#111C32] rounded-2xl border border-slate-200/80 dark:border-[#29364D] shadow-xs overflow-hidden" ref={printRef}>
        {/* Desktop & Tablet Table (Hidden on mobile phones) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50/90 dark:bg-[#1E293B]/80 border-b border-slate-200 dark:border-[#29364D] text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider text-[11px]">
              <tr>
                {/* 1. Checkbox */}
                <th className="py-3.5 px-4 w-10 text-center print:hidden">
                  <button
                    type="button"
                    onClick={handleToggleSelectAllOnPage}
                    className="text-slate-400 hover:text-indigo-600 transition-colors p-0.5 cursor-pointer"
                    aria-label="Select all rows on page"
                  >
                    {isAllOnPageSelected ? (
                      <CheckSquare size={17} className="text-indigo-600" />
                    ) : isSomeOnPageSelected ? (
                      <MinusSquare size={17} className="text-indigo-600" />
                    ) : (
                      <Square size={17} />
                    )}
                  </button>
                </th>

                {/* 2. Student Info */}
                <th className="py-3.5 px-4 cursor-pointer select-none hover:text-slate-900 dark:hover:text-white" onClick={() => handleSort('name')}>
                  <div className="flex items-center gap-1.5">
                    <span>{t('students.col_student_info', 'Student Info')}</span>
                    <ArrowUpDown size={12} className="opacity-60" />
                  </div>
                </th>

                {/* 3. Grade & Class */}
                <th className="py-3.5 px-4 cursor-pointer select-none hover:text-slate-900 dark:hover:text-white" onClick={() => handleSort('grade')}>
                  <div className="flex items-center gap-1.5">
                    <span>{t('students.col_grade_class', 'Grade & Class')}</span>
                    <ArrowUpDown size={12} className="opacity-60" />
                  </div>
                </th>

                {/* 4. Teacher */}
                <th className="py-3.5 px-4">
                  {t('students.col_teacher', 'Lead Teacher')}
                </th>

                {/* 5. Parent / Guardian */}
                <th className="py-3.5 px-4">
                  {t('students.col_parent_guardian', 'Parent / Guardian')}
                </th>

                {/* 6. Attendance */}
                <th className="py-3.5 px-4 cursor-pointer select-none hover:text-slate-900 dark:hover:text-white" onClick={() => handleSort('attendanceRate')}>
                  <div className="flex items-center gap-1.5">
                    <span>{t('students.col_attendance', 'Attendance')}</span>
                    <ArrowUpDown size={12} className="opacity-60" />
                  </div>
                </th>

                {/* 7. Payment Status */}
                <th className="py-3.5 px-4">
                  {t('students.payment_status', 'Payment Status')}
                </th>

                {/* 8. Score / Grade */}
                <th className="py-3.5 px-4">
                  Score / Grade
                </th>

                {/* 9. Student Status */}
                <th className="py-3.5 px-4">
                  {t('students.filter_status', 'Status')}
                </th>

                {/* 10. Actions */}
                <th className="py-3.5 px-4 text-right print:hidden">
                  {t('students.col_action', 'Actions')}
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 dark:divide-[#29364D]">
              {studentsLoading && students.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-14 text-center">
                    <div className="w-8 h-8 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-2.5" />
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Loading student roster from database...</p>
                  </td>
                </tr>
              ) : paginatedStudents.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-14 text-center">
                    <div className="max-w-sm mx-auto space-y-2">
                      <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 mx-auto flex items-center justify-center">
                        <Users size={22} />
                      </div>
                      <p className="font-bold text-slate-800 dark:text-slate-200 text-sm">
                        {t('students.no_students_found', 'No Students Found')}
                      </p>
                      <p className="text-xs text-slate-400">
                        {t('students.adjust_search_hint', 'No student records match the active search query and filter criteria.')}
                      </p>
                      {isFiltered && (
                        <button
                          onClick={handleResetFilters}
                          className="mt-3 px-3.5 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 font-semibold text-xs hover:bg-indigo-100 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <RotateCcw size={13} />
                          <span>{t('students.reset_filters_btn', 'Reset Filters')}</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedStudents.map((student) => {
                  const isSelected = selectedIds.includes(student.id);
                  const displayName = formatStudentName(student, lang);
                  const displayGrade = formatGrade(student.grade, lang);
                  const officialId = getOfficialStudentId(student);
                  const isMenuOpen = openDropdownId === student.id;

                  // Resolve real score summary
                  const isScoreComplete = Boolean(student.scoreSummary?.isComplete || (student.scoreSummary?.hasScore && student.scoreSummary?.grade));
                  const isScoreIncomplete = student.scoreSummary?.status === 'Incomplete' || student.scoreSummary?.scoreText === 'Incomplete';
                  const scoreText = student.scoreSummary?.scoreText || (student.recentScore ? `${student.recentScore}/100` : '');
                  const letterGrade = isScoreComplete ? (student.scoreSummary?.grade || 'B') : '';

                  return (
                    <tr
                      key={student.id}
                      onClick={() => handleSelectRow(student.id)}
                      className={`transition-colors hover:bg-slate-50/80 dark:hover:bg-[#1E293B]/40 cursor-pointer ${
                        isSelected ? 'bg-indigo-50/40 dark:bg-indigo-950/30' : ''
                      }`}
                    >
                      {/* 1. Checkbox */}
                      <td 
                        className="py-3 px-4 text-center print:hidden"
                        onClick={(e) => { e.stopPropagation(); handleSelectRow(student.id); }}
                      >
                        <button type="button" className="text-slate-400 hover:text-indigo-600 p-0.5 cursor-pointer">
                          {isSelected ? (
                            <CheckSquare size={16} className="text-indigo-600" />
                          ) : (
                            <Square size={16} />
                          )}
                        </button>
                      </td>

                      {/* 2. Student Info */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <img
                            src={getStudentThumbnailUrl(student.avatar, 100, 100)}
                            alt={student.name}
                            className="w-10 h-10 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0 bg-slate-100 dark:bg-slate-800"
                            onError={(e) => {
                              e.currentTarget.src = DEFAULT_STUDENT_AVATAR;
                            }}
                          />
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 dark:text-white leading-tight">
                              {displayName}
                            </p>
                            {student.khmerName && lang !== 'km' && (
                              <p className="text-[11px] text-slate-400 font-khmer mt-0.5 truncate">
                                {student.khmerName}
                              </p>
                            )}
                            <p className="text-[11px] text-slate-400 font-mono mt-0.5">
                              ID: {officialId} • {student.gender === 'Male' ? t('common.male', 'Male') : t('common.female', 'Female')}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* 3. Grade & Class */}
                      <td className="py-3 px-4">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {displayGrade}
                        </span>
                        <p className="text-[11px] text-indigo-600 dark:text-indigo-400 font-medium mt-0.5">
                          {student.className || 'Unassigned'}
                        </p>
                      </td>

                      {/* 4. Teacher */}
                      <td className="py-3 px-4 font-medium text-slate-700 dark:text-slate-300">
                        {student.teacher || 'Unassigned'}
                      </td>

                      {/* 5. Parent / Guardian */}
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-800 dark:text-slate-200">{student.guardianName || '—'}</p>
                        {student.guardianPhone ? (
                          <a
                            href={`tel:${student.guardianPhone}`}
                            onClick={(e) => e.stopPropagation()}
                            className="text-[11px] text-indigo-600 dark:text-indigo-400 font-mono hover:underline inline-flex items-center gap-1 mt-0.5"
                          >
                            <Phone size={10} />
                            <span>{student.guardianPhone}</span>
                          </a>
                        ) : (
                          <span className="text-[11px] text-slate-400 font-mono">—</span>
                        )}
                      </td>

                      {/* 6. Attendance */}
                      <td className="py-3 px-4">
                        <div className="space-y-1 w-28">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-800 dark:text-slate-200">
                              {formatAttendanceRate(student.attendanceRate, lang)}
                            </span>
                            <span className={`text-[10px] font-semibold px-1 rounded ${
                              student.attendanceRate >= 90 ? 'text-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-300' :
                              student.attendanceRate >= 80 ? 'text-amber-700 bg-amber-50 dark:bg-amber-950/60 dark:text-amber-300' :
                              'text-rose-700 bg-rose-50 dark:bg-rose-950/60 dark:text-rose-300'
                            }`}>
                              {student.attendanceRate >= 90 ? t('common.present', 'Present') : student.attendanceRate >= 80 ? t('common.late', 'Late') : t('common.absent', 'Absent')}
                            </span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                student.attendanceRate >= 90
                                  ? 'bg-emerald-500'
                                  : student.attendanceRate >= 80
                                  ? 'bg-amber-500'
                                  : 'bg-rose-500'
                              }`}
                              style={{ width: `${student.attendanceRate || 0}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      {/* 7. Payment Status */}
                      <td className="py-3 px-4">
                        <StatusBadge status={student.paymentStatus || student.tuitionStatus || 'Unpaid'} size="sm" />
                      </td>

                      {/* 8. Score / Grade */}
                      <td className="py-3 px-4">
                        {isScoreComplete ? (
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-xs text-indigo-600 dark:text-indigo-400">
                              {scoreText}
                            </span>
                            {letterGrade && (
                              <span
                                className={`inline-flex items-center justify-center w-5 h-5 rounded text-[10px] font-extrabold text-white shadow-2xs ${
                                  letterGrade === 'A'
                                    ? 'bg-emerald-500'
                                    : letterGrade === 'B'
                                    ? 'bg-blue-500'
                                    : letterGrade === 'C'
                                    ? 'bg-amber-500'
                                    : letterGrade === 'D'
                                    ? 'bg-orange-500'
                                    : 'bg-rose-500'
                                }`}
                              >
                                {letterGrade}
                              </span>
                            )}
                          </div>
                        ) : isScoreIncomplete ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800">
                            Incomplete
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-400 border border-slate-200/60 dark:border-slate-700">
                            Not Recorded
                          </span>
                        )}
                      </td>

                      {/* 9. Student Status */}
                      <td className="py-3 px-4">
                        <StatusBadge status={student.status} size="sm" />
                      </td>

                      {/* 10. Actions (Quick Actions + Dropdown Menu) */}
                      <td 
                        className="py-3 px-4 text-right print:hidden relative" 
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-end gap-1">
                          {/* Quick View Profile */}
                          <button
                            onClick={() => setSelectedStudent(student)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                            title={t('students.action_view_profile', 'View Profile')}
                          >
                            <Eye size={15} />
                          </button>

                          {/* Quick Edit */}
                          <button
                            onClick={() => setStudentToEdit({ ...student, _previousClassId: student.classId || '' })}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                            title={t('students.action_edit', 'Edit Student')}
                          >
                            <Edit2 size={15} />
                          </button>

                          {/* Three-Dot Dropdown Toggle */}
                          <div className="relative">
                            <button
                              onClick={() => setOpenDropdownId(isMenuOpen ? null : student.id)}
                              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                isMenuOpen
                                  ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400'
                                  : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                              }`}
                              title="More Actions"
                            >
                              <MoreHorizontal size={15} />
                            </button>

                            {/* Dropdown Menu */}
                            {isMenuOpen && (
                              <div
                                ref={dropdownRef}
                                className="absolute right-0 top-full mt-1.5 z-40 w-52 bg-white dark:bg-[#1E293B] rounded-xl shadow-xl border border-slate-200 dark:border-[#29364D] p-1.5 space-y-0.5 text-left text-xs"
                              >
                                <button
                                  onClick={() => {
                                    setSelectedStudent(student);
                                    setOpenDropdownId(null);
                                  }}
                                  className="w-full px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-2 text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
                                >
                                  <Eye size={14} className="text-indigo-600 dark:text-indigo-400" />
                                  <span>View Profile Drawer</span>
                                </button>

                                <button
                                  onClick={() => {
                                    setStudentToEdit({ ...student, _previousClassId: student.classId || '' });
                                    setOpenDropdownId(null);
                                  }}
                                  className="w-full px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-2 text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
                                >
                                  <Edit2 size={14} className="text-indigo-600 dark:text-indigo-400" />
                                  <span>Edit Student Details</span>
                                </button>

                                <button
                                  onClick={() => {
                                    setOpenDropdownId(null);
                                    navigate(`/admin/students/${student.id}/scores`);
                                  }}
                                  className="w-full px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-2 text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
                                >
                                  <Award size={14} className="text-emerald-600 dark:text-emerald-400" />
                                  <span>Record / View Scores</span>
                                </button>

                                <button
                                  onClick={() => {
                                    setSelectedStudent({ ...student, _initialTab: 'attendance' });
                                    setOpenDropdownId(null);
                                  }}
                                  className="w-full px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-2 text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
                                >
                                  <Activity size={14} className="text-blue-600 dark:text-blue-400" />
                                  <span>View Attendance</span>
                                </button>

                                <button
                                  onClick={() => {
                                    setOpenDropdownId(null);
                                    navigate(`/admin/students/${student.id}/payments`);
                                  }}
                                  className="w-full px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-2 text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
                                >
                                  <CreditCard size={14} className="text-emerald-600 dark:text-emerald-400" />
                                  <span>Record Payment</span>
                                </button>

                                <button
                                  onClick={() => {
                                    setOpenDropdownId(null);
                                    navigate(`/admin/students/${student.id}/payments?section=history`);
                                  }}
                                  className="w-full px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-2 text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
                                >
                                  <Receipt size={14} className="text-amber-600 dark:text-amber-400" />
                                  <span>View Receipts</span>
                                </button>

                                <button
                                  onClick={() => handleOpenEvaluationReport(student)}
                                  className="w-full px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-2 text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
                                >
                                  <FileText size={14} className="text-indigo-600 dark:text-indigo-400" />
                                  <span>Generate Evaluation PDF</span>
                                </button>

                                <div className="my-1 border-t border-slate-100 dark:border-slate-700" />

                                <button
                                  onClick={() => {
                                    setStudentToArchive(student);
                                    setOpenDropdownId(null);
                                  }}
                                  className="w-full px-2.5 py-1.5 rounded-lg hover:bg-amber-50 dark:hover:bg-amber-950/40 flex items-center gap-2 text-amber-700 dark:text-amber-400 font-medium cursor-pointer"
                                >
                                  <Archive size={14} />
                                  <span>Archive Student</span>
                                </button>

                                <button
                                  onClick={() => {
                                    setStudentToDelete(student);
                                    setOpenDropdownId(null);
                                  }}
                                  className="w-full px-2.5 py-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2 text-rose-600 dark:text-rose-400 font-medium cursor-pointer"
                                >
                                  <Trash2 size={14} />
                                  <span>Delete Student</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Dedicated Mobile Responsive Cards (< md) */}
        <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800 p-2 sm:p-3 space-y-3">
          {paginatedStudents.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              {t('students.no_students_found', 'No Students Found')}
            </div>
          ) : (
            paginatedStudents.map((student) => {
              const isSelected = selectedIds.includes(student.id);
              const displayName = formatStudentName(student, lang);
              const displayGrade = formatGrade(student.grade, lang);
              const officialId = getOfficialStudentId(student);
              const isScoreComplete = Boolean(student.scoreSummary?.isComplete || (student.scoreSummary?.hasScore && student.scoreSummary?.grade));
              const isScoreIncomplete = student.scoreSummary?.status === 'Incomplete' || student.scoreSummary?.scoreText === 'Incomplete';
              const scoreText = student.scoreSummary?.scoreText || (student.recentScore ? `${student.recentScore}/100` : '');
              const letterGrade = isScoreComplete ? (student.scoreSummary?.grade || 'B') : '';

              return (
                <div
                  key={`mobile-${student.id}`}
                  onClick={() => handleSelectRow(student.id)}
                  className={`p-4 rounded-2xl border transition-all ${
                    isSelected
                      ? 'bg-indigo-50/60 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700'
                      : 'bg-white dark:bg-[#1E293B]/60 border-slate-200 dark:border-slate-700/80 shadow-2xs'
                  }`}
                >
                  {/* Card Top: Avatar, Name & ID, Status */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectRow(student.id);
                        }}
                        className="w-9 h-9 flex items-center justify-center -ml-1 text-slate-400 hover:text-indigo-600 shrink-0"
                      >
                        {isSelected ? (
                          <CheckSquare size={18} className="text-indigo-600" />
                        ) : (
                          <Square size={18} />
                        )}
                      </button>
                      <img
                        src={getStudentThumbnailUrl(student.avatar, 100, 100)}
                        alt={student.name}
                        className="w-10 h-10 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0 bg-slate-100 dark:bg-slate-800"
                        onError={(e) => {
                          e.currentTarget.src = DEFAULT_STUDENT_AVATAR;
                        }}
                      />
                      <div className="min-w-0 flex-1">
                        <h4 className="font-bold text-sm text-slate-900 dark:text-white truncate">
                          {displayName}
                        </h4>
                        <p className="text-[11px] text-slate-400 font-mono mt-0.5">
                          ID: {officialId} • {student.gender === 'Male' ? t('common.male', 'Male') : t('common.female', 'Female')}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <StatusBadge status={student.paymentStatus || student.tuitionStatus || 'Unpaid'} size="sm" />
                      <StatusBadge status={student.status} size="sm" />
                    </div>
                  </div>

                  {/* Card Middle: Grade, Class, Teacher */}
                  <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-700/60 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">Grade & Class</span>
                      <p className="font-semibold text-slate-800 dark:text-slate-200 truncate mt-0.5">
                        {displayGrade} — {student.className || 'Unassigned'}
                      </p>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">Lead Teacher</span>
                      <p className="font-semibold text-slate-800 dark:text-slate-200 truncate mt-0.5">
                        {student.teacher || 'Unassigned'}
                      </p>
                    </div>
                  </div>

                  {/* Card Bottom: Parent Phone, Attendance & Score */}
                  <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-700/60 flex items-center justify-between text-xs gap-2 flex-wrap">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">Parent / Phone</span>
                      <p className="font-medium text-slate-700 dark:text-slate-300 mt-0.5">
                        {student.guardianName || '—'}
                        {student.guardianPhone ? (
                          <>
                            {' '}•{' '}
                            <a
                              href={`tel:${student.guardianPhone}`}
                              onClick={(e) => e.stopPropagation()}
                              className="text-indigo-600 dark:text-indigo-400 font-mono underline"
                            >
                              {student.guardianPhone}
                            </a>
                          </>
                        ) : null}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">Attendance & Score</span>
                      <div className="flex items-center gap-1.5 justify-end mt-0.5">
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          {formatAttendanceRate(student.attendanceRate, lang)}
                        </span>
                        {isScoreComplete ? (
                          <span className="text-[10px] px-1.5 py-0.5 rounded font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800">
                            {scoreText} {letterGrade && `(${letterGrade})`}
                          </span>
                        ) : isScoreIncomplete ? (
                          <span className="text-[10px] px-1.5 py-0.5 rounded font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800">
                            Incomplete
                          </span>
                        ) : (
                          <span className="text-[10px] px-1.5 py-0.5 rounded font-semibold bg-slate-100 dark:bg-slate-800 text-slate-400">
                            Not Recorded
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons Toolbar with min 44px tap targets */}
                  <div
                    className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-700/60 grid grid-cols-2 xs:grid-cols-4 gap-1.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      onClick={() => setSelectedStudent(student)}
                      className="min-h-[44px] py-2 px-2 rounded-xl text-xs font-semibold bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Eye size={15} />
                      <span>Profile</span>
                    </button>
                    <button
                      onClick={() => setStudentToEdit({ ...student, _previousClassId: student.classId || '' })}
                      className="min-h-[44px] py-2 px-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Edit2 size={15} />
                      <span>Edit</span>
                    </button>
                    <button
                      onClick={() => handleOpenEvaluationReport(student)}
                      className="min-h-[44px] py-2 px-2 rounded-xl text-xs font-semibold bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <FileText size={15} />
                      <span>Report</span>
                    </button>
                    <button
                      onClick={() => setStudentToDelete(student)}
                      className="min-h-[44px] py-2 px-2 rounded-xl text-xs font-semibold bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-700 dark:text-rose-300 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Trash2 size={15} />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* 5. Pagination & Rows-Per-Page Footer */}
        <div className="print:hidden p-4 bg-slate-50/80 dark:bg-[#0E1729] border-t border-slate-200 dark:border-[#29364D] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          {/* Rows Per Page & Showing count */}
          <div className="flex items-center gap-4 flex-wrap">
            <div className="flex items-center gap-2">
              <span className="text-slate-600 dark:text-slate-300 font-medium">{t('students.rows_per_page', 'Rows per page:')}</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1E293B] text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
            </div>

            <div>
              {t('students.showing_range', {
                start: numDisplay(totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1),
                end: numDisplay(Math.min(currentPage * pageSize, totalItems)),
                total: numDisplay(totalItems)
              })}
            </div>
          </div>

          {/* Page Buttons */}
          {totalPages > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                disabled={currentPage === 1}
                className="p-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1E293B] disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                aria-label={t('common.previous', 'Previous')}
                title={t('common.previous', 'Previous')}
              >
                <ChevronLeft size={15} />
              </button>

              {Array.from({ length: totalPages }).map((_, i) => {
                const pageNum = i + 1;
                if (
                  totalPages > 7 &&
                  pageNum !== 1 &&
                  pageNum !== totalPages &&
                  Math.abs(pageNum - currentPage) > 1
                ) {
                  if (pageNum === 2 || pageNum === totalPages - 1) {
                    return <span key={pageNum} className="px-1 text-slate-400">...</span>;
                  }
                  return null;
                }

                return (
                  <button
                    key={pageNum}
                    onClick={() => setCurrentPage(pageNum)}
                    className={`w-8 h-8 rounded-lg font-semibold text-xs transition-colors cursor-pointer ${
                      currentPage === pageNum
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-white dark:bg-[#1E293B] border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                    }`}
                  >
                    {numDisplay(pageNum)}
                  </button>
                );
              })}

              <button
                onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                disabled={currentPage === totalPages}
                className="p-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1E293B] disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                aria-label={t('common.next', 'Next')}
                title={t('common.next', 'Next')}
              >
                <ChevronRight size={15} />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Evaluation Preview Modal */}
      <EvaluationPreviewModal
        isOpen={isReportOpen}
        onClose={() => {
          setIsReportOpen(false);
          setStudentForReport(null);
        }}
        student={studentForReport}
        leadTeacher={studentForReport?.teacher || 'Teacher Sophea Heng'}
      />

      {/* Edit Student Modal */}
      <AnimatePresence>
        {studentToEdit && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setStudentToEdit(null)}
              className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              className="relative w-full max-w-lg bg-white dark:bg-[#111C32] rounded-2xl shadow-xl border border-slate-200 dark:border-[#29364D] overflow-hidden z-10 my-8"
            >
              <div className="p-5 border-b border-slate-100 dark:border-[#29364D] flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
                    <Edit2 size={18} />
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-slate-900 dark:text-white">
                      {t('students.modal_edit_title', 'Edit Student Profile')}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t('students.modal_edit_sub', 'Update personal, guardian, and roster details in database.')}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setStudentToEdit(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await updateStudent(studentToEdit.id, {
                      ...studentToEdit,
                      previousClassId: studentToEdit._previousClassId || null
                    });
                    setStudentToEdit(null);
                  } catch {
                    // Keep modal open if save failed
                  }
                }}
                className="p-5 space-y-4 max-h-[70vh] overflow-y-auto text-xs"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t('students.form_english_name', 'Full English Name')} *
                    </label>
                    <input
                      type="text"
                      value={studentToEdit.name || ''}
                      onChange={(e) => setStudentToEdit({ ...studentToEdit, name: e.target.value })}
                      required
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t('students.form_khmer_name', 'Khmer Name (Optional)')}
                    </label>
                    <input
                      type="text"
                      value={studentToEdit.khmerName || ''}
                      onChange={(e) => setStudentToEdit({ ...studentToEdit, khmerName: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t('students.form_gender', 'Gender')}
                    </label>
                    <select
                      value={studentToEdit.gender || 'Male'}
                      onChange={(e) => setStudentToEdit({ ...studentToEdit, gender: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                    >
                      <option value="Male">{t('common.male', 'Male')}</option>
                      <option value="Female">{t('common.female', 'Female')}</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t('students.form_grade_level', 'Grade Level')}
                    </label>
                    <select
                      value={studentToEdit.grade || 'Grade 1'}
                      onChange={(e) => setStudentToEdit({ ...studentToEdit, grade: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                    >
                      {ALL_GRADES.map(g => (
                        <option key={g} value={g}>{formatGrade(g, lang)}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t('students.enrollment_status', 'Status')}
                    </label>
                    <select
                      value={studentToEdit.status || 'Active'}
                      onChange={(e) => setStudentToEdit({ ...studentToEdit, status: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                    >
                      <option value="Active">{t('common.active', 'Active')}</option>
                      <option value="Probation">{t('common.probation', 'Probation')}</option>
                      <option value="Graduated">{t('common.graduated', 'Graduated')}</option>
                      <option value="Withdrawn">{t('common.withdrawn', 'Withdrawn')}</option>
                      <option value="Archived">{t('common.archived', 'Archived')}</option>
                    </select>
                  </div>
                </div>

                {/* Profile Photo Upload */}
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#1E293B]/70 border border-slate-200 dark:border-[#29364D]">
                  <StudentProfilePhotoUpload
                    value={studentToEdit.avatar || null}
                    onChange={(newAvatar) => setStudentToEdit({ ...studentToEdit, avatar: newAvatar })}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t('students.col_grade_class', 'Assigned Class')}
                    </label>
                    <select
                      value={studentToEdit.classId || ''}
                      onChange={(e) => {
                        const selCls = classes.find((c) => c.id === e.target.value);
                        setStudentToEdit({
                          ...studentToEdit,
                          classId: e.target.value,
                          className: selCls?.name || '',
                          teacher: selCls?.teacher || studentToEdit.teacher || '',
                          grade: selCls?.gradeLevel || studentToEdit.grade
                        });
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                    >
                      <option value="">-- Select English Class --</option>
                      {classes.filter((c) => c.status !== 'Archived').map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.code} • {c.gradeLevel})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t('students.payment_status', 'Payment Status')}
                    </label>
                    <select
                      value={studentToEdit.paymentStatus || studentToEdit.tuitionStatus || 'Unpaid'}
                      onChange={(e) => setStudentToEdit({ ...studentToEdit, paymentStatus: e.target.value, tuitionStatus: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                    >
                      <option value="Paid">{t('common.paid', 'Paid')}</option>
                      <option value="Partial">{t('common.partial', 'Partial')}</option>
                      <option value="Unpaid">{t('common.unpaid', 'Unpaid')}</option>
                      <option value="Overdue">Overdue</option>
                    </select>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#1E293B]/70 border border-slate-200 dark:border-[#29364D] space-y-3">
                  <p className="font-semibold text-slate-800 dark:text-white text-[11px] uppercase tracking-wider">
                    {t('students.form_guardian_section', 'Guardian / Contact Information')}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-600 dark:text-slate-300 mb-1">{t('students.form_guardian_name', 'Guardian Name')}</label>
                      <input
                        type="text"
                        value={studentToEdit.guardianName || ''}
                        onChange={(e) => setStudentToEdit({ ...studentToEdit, guardianName: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#111C32] border border-slate-300 dark:border-slate-600 text-xs focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-600 dark:text-slate-300 mb-1">{t('students.form_guardian_phone', 'Guardian Phone')}</label>
                      <input
                        type="text"
                        value={studentToEdit.guardianPhone || ''}
                        onChange={(e) => setStudentToEdit({ ...studentToEdit, guardianPhone: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#111C32] border border-slate-300 dark:border-slate-600 text-xs focus:outline-none font-mono"
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setStudentToEdit(null)}
                    className="px-4 py-2 rounded-xl text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold cursor-pointer"
                  >
                    {t('common.cancel', 'Cancel')}
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold shadow-xs cursor-pointer"
                  >
                    {t('common.save', 'Save Changes')}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Import Students Modal */}
      <AnimatePresence>
        {isImportModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsImportModalOpen(false)}
              className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              className="relative w-full max-w-lg bg-white dark:bg-[#111C32] rounded-2xl shadow-xl border border-slate-200 dark:border-[#29364D] overflow-hidden z-10 my-8"
            >
              <div className="p-5 border-b border-slate-100 dark:border-[#29364D] flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
                    <Upload size={18} />
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-slate-900 dark:text-white">
                      {t('students.import_modal_title', 'Import Student Roster')}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t('students.import_modal_sub', 'Paste comma-separated student records to bulk register.')}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setIsImportModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleImportSubmit} className="p-5 space-y-4 text-xs">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-semibold text-slate-700 dark:text-slate-300">
                      {t('students.import_paste_label', 'Paste CSV Rows')}
                    </label>
                    <span className="text-[11px] text-slate-400">
                      Format: Name, Khmer Name, Gender, Grade, Class, Guardian, Phone
                    </span>
                  </div>
                  <textarea
                    rows={6}
                    value={importDataText}
                    onChange={(e) => setImportDataText(e.target.value)}
                    placeholder="Sok Pisey, សុខ ពិសី, Female, Grade 4, Grade 4 Cohort A, Sok Dara, +855 12 345 678"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white font-mono text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300 flex items-start gap-2">
                  <AlertCircle size={15} className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                  <p className="text-[11px] leading-relaxed">
                    Lines must be comma-separated: <strong>Name, Khmer Name, Gender, Grade, Class, Guardian Name, Phone</strong>.
                  </p>
                </div>

                <div className="pt-2 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsImportModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold cursor-pointer"
                  >
                    {t('common.cancel', 'Cancel')}
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold shadow-xs cursor-pointer"
                  >
                    {t('students.import_btn', 'Import Students')}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Bulk Assign to Class Modal */}
      <AnimatePresence>
        {isBulkAssignOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsBulkAssignOpen(false)}
              className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="relative w-full max-w-md bg-white dark:bg-[#111C32] rounded-2xl shadow-xl border border-slate-200 dark:border-[#29364D] p-6 z-10 space-y-4"
            >
              <h3 className="font-bold text-base text-slate-900 dark:text-white">
                {t('students.bulk_assign_title', 'Bulk Class Assignment')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('students.bulk_assign_desc', { count: numDisplay(selectedIds.length) })}
              </p>

              <form onSubmit={handleBulkAssignSubmit} className="space-y-4 pt-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('students.select_target_class', 'Select Target Class')}
                  </label>
                  <select
                    value={targetClassId}
                    onChange={(e) => setTargetClassId(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1E293B] text-xs text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                  >
                    <option value="">-- {t('students.select_target_class', 'Select Class')} --</option>
                    {classes.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({formatGrade(c.gradeLevel, lang)} - {c.teacher})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsBulkAssignOpen(false)}
                    className="px-4 py-2 rounded-xl text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer"
                  >
                    {t('common.cancel', 'Cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={!targetClassId}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-semibold shadow-xs cursor-pointer"
                  >
                    {t('common.confirm', 'Assign')}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Bulk Change Status Modal */}
      <AnimatePresence>
        {isBulkStatusOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsBulkStatusOpen(false)}
              className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="relative w-full max-w-md bg-white dark:bg-[#111C32] rounded-2xl shadow-xl border border-slate-200 dark:border-[#29364D] p-6 z-10 space-y-4"
            >
              <h3 className="font-bold text-base text-slate-900 dark:text-white">
                {t('students.bulk_change_status_title', 'Bulk Status Update')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('students.bulk_selected_count', { count: numDisplay(selectedIds.length) })}
              </p>

              <form onSubmit={handleBulkStatusSubmit} className="space-y-4 pt-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('students.select_target_status', 'Select Target Status')}
                  </label>
                  <select
                    value={targetStatus}
                    onChange={(e) => setTargetStatus(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1E293B] text-xs text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                  >
                    <option value="Active">{t('common.active', 'Active')}</option>
                    <option value="Inactive">{t('common.inactive', 'Inactive')}</option>
                    <option value="Archived">{t('common.archived', 'Archived')}</option>
                    <option value="Probation">{t('common.probation', 'Probation')}</option>
                    <option value="Graduated">{t('common.graduated', 'Graduated')}</option>
                    <option value="Withdrawn">{t('common.withdrawn', 'Withdrawn')}</option>
                  </select>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsBulkStatusOpen(false)}
                    className="px-4 py-2 rounded-xl text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer"
                  >
                    {t('common.cancel', 'Cancel')}
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs cursor-pointer"
                  >
                    {t('common.confirm', 'Update Status')}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Single Archive Confirm Dialog */}
      <ConfirmDialog
        isOpen={!!studentToArchive}
        onClose={() => setStudentToArchive(null)}
        onConfirm={handleArchiveConfirm}
        title={t('students.archive_confirm_title', 'Archive Student')}
        description={
          studentToArchive 
            ? t('students.archive_confirm_msg', { name: formatStudentName(studentToArchive, lang) })
            : ''
        }
        confirmLabel={t('students.archive_btn', 'Archive')}
        confirmVariant="primary"
      />

      {/* Bulk Archive Confirm Dialog */}
      <ConfirmDialog
        isOpen={isBulkArchiveConfirmOpen}
        onClose={() => setIsBulkArchiveConfirmOpen(false)}
        onConfirm={handleBulkArchiveConfirm}
        title={t('students.bulk_archive_confirm_title', 'Archive Selected Students')}
        description={t('students.bulk_archive_confirm_msg', { count: numDisplay(selectedIds.length) })}
        confirmLabel={t('students.bulk_archive', 'Archive Selected')}
        confirmVariant="primary"
      />

      {/* Single Delete Confirm Dialog */}
      <ConfirmDialog
        isOpen={!!studentToDelete}
        onClose={() => setStudentToDelete(null)}
        onConfirm={handleDeleteConfirm}
        title={t('students.delete_confirm_title', 'Permanently Delete Student')}
        description={
          studentToDelete 
            ? t('students.delete_confirm_msg', { 
                name: formatStudentName(studentToDelete, lang),
                id: getOfficialStudentId(studentToDelete)
              })
            : ''
        }
        confirmLabel={t('students.delete_btn', 'Delete Permanently')}
        confirmVariant="danger"
      />
    </div>
  );
};
