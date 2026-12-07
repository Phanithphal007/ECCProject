import { useState, useMemo, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Users, 
  UserCheck, 
  UserX, 
  Clock, 
  BookOpen, 
  CalendarClock, 
  Plus, 
  Search, 
  X, 
  Filter, 
  RotateCcw, 
  Mail, 
  Phone, 
  MapPin, 
  Building2, 
  Briefcase, 
  GraduationCap, 
  MoreVertical, 
  Eye, 
  Edit2, 
  Trash2, 
  Power, 
  Check, 
  ChevronRight, 
  AlertCircle,
  ExternalLink,
  Layers
} from 'lucide-react';
import { PageHeader } from '../components/ui/PageHeader';
import { StatisticCard } from '../components/ui/StatisticCard';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { TeacherScheduleDetailModal } from '../components/schedules/TeacherScheduleDetailModal';
import { TeacherAvailabilityModal } from '../components/schedules/TeacherAvailabilityModal';
import { TeachingScheduleModal } from '../components/schedules/TeachingScheduleModal';
import { calculateTeacherWeeklyHours } from '../utils/scheduleUtils';
import { useApp } from '../context/useApp';

export const TeachersView = () => {
  const { t } = useTranslation();
  const { 
    teachers = [], 
    addTeacher,
    updateTeacher,
    deleteTeacher,
    classes = [], 
    addToast, 
    navigateToTeacherSchedules 
  } = useApp();

  // Search & Filter States
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [specializationFilter, setSpecializationFilter] = useState('all');
  const [levelFilter, setLevelFilter] = useState('all');

  // Dropdown menu state
  const [openDropdownId, setOpenDropdownId] = useState(null);
  const dropdownRef = useRef(null);

  // Close dropdown on click outside or Escape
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

  // Modal States
  const [isAddTeacherOpen, setIsAddTeacherOpen] = useState(false);
  const [isEditTeacherOpen, setIsEditTeacherOpen] = useState(false);
  const [isViewDetailsOpen, setIsViewDetailsOpen] = useState(false);
  const [teacherToDelete, setTeacherToDelete] = useState(null);
  const [activeTeacher, setActiveTeacher] = useState(null);

  // Schedule modal states (Preserved from existing architecture)
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [selectedTeacherId, setSelectedTeacherId] = useState(null);
  const [isAvailabilityOpen, setIsAvailabilityOpen] = useState(false);
  const [availabilityTeacherId, setAvailabilityTeacherId] = useState(null);
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [scheduleTeacherId, setScheduleTeacherId] = useState(null);

  // Form states for Add / Edit
  const initialTeacherForm = {
    name: '',
    khmerName: '',
    role: 'Primary English Teacher',
    email: '',
    phone: '',
    specialization: 'English Language Teaching',
    grades: 'Grade 3, 4',
    office: 'Main Faculty Office',
    status: 'Active',
    avatar: ''
  };
  const [teacherFormData, setTeacherFormData] = useState(initialTeacherForm);
  const [formErrors, setFormErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Schedule Handlers
  const handleOpenDetailModal = (teacherId) => {
    setSelectedTeacherId(teacherId);
    setIsDetailModalOpen(true);
    setOpenDropdownId(null);
  };

  const handleOpenAvailabilityModal = (teacherId) => {
    setAvailabilityTeacherId(teacherId);
    setIsAvailabilityOpen(true);
  };

  const handleOpenScheduleModal = (_schedule = null, teacherId = null) => {
    const targetId = teacherId || (typeof _schedule === 'string' ? _schedule : null);
    setScheduleTeacherId(targetId);
    setIsScheduleModalOpen(true);
  };

  // Derive unique specializations for filter dropdown
  const uniqueSpecializations = useMemo(() => {
    const set = new Set();
    teachers.forEach((t) => {
      if (t.specialization && typeof t.specialization === 'string') {
        set.add(t.specialization.trim());
      }
    });
    return Array.from(set).sort();
  }, [teachers]);

  // Dynamic Statistics
  const stats = useMemo(() => {
    const total = teachers.length;
    const active = teachers.filter((t) => t.status === 'Active').length;
    const onLeaveOrInactive = total - active;
    
    // Total classes assigned to teachers
    const assignedClassesCount = (classes || []).filter(
      (c) => c.status === 'Active' && (c.teacherId || c.teacher)
    ).length;

    // Total weekly hours
    const totalWeeklyTeachingHours = teachers.reduce((sum, t) => {
      const hrs = parseFloat(calculateTeacherWeeklyHours(t.id, classes)) || 0;
      return sum + hrs;
    }, 0).toFixed(1);

    return {
      total,
      active,
      onLeaveOrInactive,
      assignedClassesCount,
      totalWeeklyTeachingHours
    };
  }, [teachers, classes]);

  // Filtered teachers list
  const filteredTeachers = useMemo(() => {
    return teachers.filter((tch) => {
      // 1. Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const nameMatch = (tch.name || '').toLowerCase().includes(q);
        const khmerMatch = (tch.khmer_name || tch.khmerName || '').toLowerCase().includes(q);
        const emailMatch = (tch.email || '').toLowerCase().includes(q);
        const phoneMatch = (tch.phone || '').toLowerCase().includes(q);
        const roleMatch = (tch.role || '').toLowerCase().includes(q);
        const specMatch = (tch.specialization || '').toLowerCase().includes(q);
        const officeMatch = (tch.office || '').toLowerCase().includes(q);
        if (!nameMatch && !khmerMatch && !emailMatch && !phoneMatch && !roleMatch && !specMatch && !officeMatch) {
          return false;
        }
      }

      // 2. Status Filter
      if (statusFilter !== 'all') {
        if (statusFilter === 'Active' && tch.status !== 'Active') return false;
        if (statusFilter === 'On Leave' && tch.status !== 'On Leave') return false;
        if (statusFilter === 'Inactive' && (tch.status === 'Active' || tch.status === 'On Leave')) return false;
      }

      // 3. Specialization Filter
      if (specializationFilter !== 'all') {
        if (tch.specialization !== specializationFilter) return false;
      }

      // 4. Teaching Level / Grade Filter
      if (levelFilter !== 'all') {
        const gradesStr = `${tch.grades || ''} ${tch.specialization || ''}`.toLowerCase();
        if (levelFilter === 'primary' && !gradesStr.includes('primary') && !gradesStr.match(/grade [1-6]/)) {
          return false;
        }
        if (levelFilter === 'secondary' && !gradesStr.includes('secondary') && !gradesStr.match(/grade (7|8|9|10|11|12)/)) {
          return false;
        }
        if (levelFilter === 'ielts' && !gradesStr.includes('ielts') && !gradesStr.includes('toefl') && !gradesStr.includes('esl') && !gradesStr.includes('adult')) {
          return false;
        }
      }

      return true;
    });
  }, [teachers, searchQuery, statusFilter, specializationFilter, levelFilter]);

  const hasActiveFilters = searchQuery.trim() !== '' || statusFilter !== 'all' || specializationFilter !== 'all' || levelFilter !== 'all';

  const clearFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setSpecializationFilter('all');
    setLevelFilter('all');
  };

  // Open Add Teacher Modal
  const handleOpenAddModal = () => {
    setTeacherFormData(initialTeacherForm);
    setFormErrors({});
    setIsAddTeacherOpen(true);
  };

  // Open Edit Teacher Modal
  const handleOpenEditModal = (teacher) => {
    setActiveTeacher(teacher);
    setTeacherFormData({
      name: teacher.name || '',
      khmerName: teacher.khmer_name || teacher.khmerName || '',
      role: teacher.role || 'Primary English Teacher',
      email: teacher.email || '',
      phone: teacher.phone || '',
      specialization: teacher.specialization || 'English Language Teaching',
      grades: teacher.grades || 'Grade 3, 4',
      office: teacher.office || 'Main Faculty Office',
      status: teacher.status || 'Active',
      avatar: teacher.avatar || ''
    });
    setFormErrors({});
    setIsEditTeacherOpen(true);
    setOpenDropdownId(null);
  };

  // Open Details Modal
  const handleOpenViewDetails = (teacher) => {
    setActiveTeacher(teacher);
    setIsViewDetailsOpen(true);
    setOpenDropdownId(null);
  };

  // Validation
  const validateForm = () => {
    const errors = {};
    if (!teacherFormData.name.trim()) {
      errors.name = 'Full name (English) is required.';
    }
    if (!teacherFormData.email.trim()) {
      errors.email = 'Email address is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(teacherFormData.email.trim())) {
      errors.email = 'Please enter a valid email address.';
    }
    if (!teacherFormData.role.trim()) {
      errors.role = 'Role / Position title is required.';
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Add Teacher Handler
  const handleAddTeacherSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    setIsSubmitting(true);
    try {
      const defaultAvatar = teacherFormData.avatar || 
        `https://ui-avatars.com/api/?name=${encodeURIComponent(teacherFormData.name.trim())}&background=4f46e5&color=fff&size=150`;

      const teacherObj = {
        name: teacherFormData.name.trim(),
        khmer_name: teacherFormData.khmerName.trim() || null,
        khmerName: teacherFormData.khmerName.trim() || null,
        role: teacherFormData.role.trim(),
        email: teacherFormData.email.trim().toLowerCase(),
        phone: teacherFormData.phone.trim() || '+855 12 000 000',
        specialization: teacherFormData.specialization.trim() || 'English Language Teaching',
        grades: teacherFormData.grades.trim() || 'Grade 3, 4',
        office: teacherFormData.office.trim() || 'Main Faculty Office',
        status: teacherFormData.status || 'Active',
        avatar: defaultAvatar
      };

      if (typeof addTeacher === 'function') {
        await addTeacher(teacherObj);
      }
      setIsAddTeacherOpen(false);
      setTeacherFormData(initialTeacherForm);
    } catch (err) {
      console.error('Error adding teacher:', err);
      if (typeof addToast === 'function') {
        addToast({
          type: 'error',
          title: 'Failed to Add Teacher',
          message: err.message || 'An error occurred while creating teacher.'
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // Edit Teacher Handler
  const handleEditTeacherSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm() || !activeTeacher) return;

    setIsSubmitting(true);
    try {
      const updatedFields = {
        name: teacherFormData.name.trim(),
        khmer_name: teacherFormData.khmerName.trim() || null,
        khmerName: teacherFormData.khmerName.trim() || null,
        role: teacherFormData.role.trim(),
        email: teacherFormData.email.trim().toLowerCase(),
        phone: teacherFormData.phone.trim(),
        specialization: teacherFormData.specialization.trim(),
        grades: teacherFormData.grades.trim(),
        office: teacherFormData.office.trim(),
        status: teacherFormData.status,
        avatar: teacherFormData.avatar || activeTeacher.avatar
      };

      if (typeof updateTeacher === 'function') {
        await updateTeacher(activeTeacher.id, updatedFields);
      }
      setIsEditTeacherOpen(false);
      setActiveTeacher(null);
    } catch (err) {
      console.error('Error updating teacher:', err);
      if (typeof addToast === 'function') {
        addToast({
          type: 'error',
          title: 'Update Failed',
          message: err.message || 'Could not update teacher details.'
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // Toggle Active/Inactive Quick Action
  const handleToggleStatus = async (teacher) => {
    setOpenDropdownId(null);
    const newStatus = teacher.status === 'Active' ? 'Inactive' : 'Active';
    try {
      if (typeof updateTeacher === 'function') {
        await updateTeacher(teacher.id, { status: newStatus });
      }
    } catch (err) {
      console.error('Error toggling teacher status:', err);
    }
  };

  // Delete Confirmation Handler
  const handleDeleteConfirm = async () => {
    if (!teacherToDelete) return;
    try {
      if (typeof deleteTeacher === 'function') {
        await deleteTeacher(teacherToDelete.id);
      }
      setTeacherToDelete(null);
    } catch (err) {
      console.error('Error deleting teacher:', err);
      if (typeof addToast === 'function') {
        addToast({
          type: 'error',
          title: 'Delete Failed',
          message: err.message || 'Failed to remove teacher.'
        });
      }
    }
  };

  // Helper for Status Badge styling
  const renderStatusBadge = (status) => {
    const raw = String(status || '').trim().toLowerCase();
    if (raw === 'active') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          Active
        </span>
      );
    }
    if (raw === 'on leave' || raw === 'leave') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
          On Leave
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">
        <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
        Inactive
      </span>
    );
  };

  // Status Ring helper
  const getAvatarStatusRing = (status) => {
    const raw = String(status || '').trim().toLowerCase();
    if (raw === 'active') {
      return 'ring-2 ring-emerald-500 ring-offset-2 ring-offset-white dark:ring-offset-[#111C32]';
    }
    if (raw === 'on leave' || raw === 'leave') {
      return 'ring-2 ring-amber-500 ring-offset-2 ring-offset-white dark:ring-offset-[#111C32]';
    }
    return 'ring-2 ring-slate-400 ring-offset-2 ring-offset-white dark:ring-offset-[#111C32]';
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-6 max-w-7xl mx-auto pb-12"
    >
      {/* 1. Breadcrumb & Page Header */}
      <div className="bg-white dark:bg-[#111C32] p-6 rounded-2xl border border-slate-200/80 dark:border-[#29364D] shadow-xs">
        <nav className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mb-2">
          <Link to="/admin" className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors">
            Dashboard
          </Link>
          <ChevronRight size={13} className="text-slate-400" />
          <span className="font-semibold text-slate-700 dark:text-slate-300">
            {t('teachers.title', 'Teachers & Staff')}
          </span>
        </nav>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {t('teachers.title', 'Teachers & Staff')}
              </h1>
              <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800">
                {teachers.length} Faculty Members
              </span>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              {t('teachers.subtitle', 'Cambodian national educators and international English teachers.')}
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              onClick={() => navigateToTeacherSchedules()}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-slate-700 dark:text-[#CBD5E1] hover:bg-slate-50 dark:hover:bg-[#29364D] hover:text-indigo-600 dark:hover:text-indigo-400 text-xs font-semibold shadow-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <CalendarClock size={16} className="text-indigo-600 dark:text-indigo-400" />
              <span>{t('schedules.title', 'Teacher Schedules')}</span>
            </button>
            <button
              onClick={handleOpenAddModal}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Plus size={16} />
              <span>{t('teachers.add_button', 'Add Teacher / Staff')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. Dynamic Real-Data Statistics Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
        <StatisticCard
          icon={Users}
          title="Total Teachers"
          value={stats.total}
          subtitle="Registered faculty roster"
          color="indigo"
        />
        <StatisticCard
          icon={UserCheck}
          title="Active Teachers"
          value={stats.active}
          subtitle="Currently teaching"
          color="emerald"
        />
        <StatisticCard
          icon={Clock}
          title="Leave / Inactive"
          value={stats.onLeaveOrInactive}
          subtitle="On leave or inactive"
          color="amber"
        />
        <StatisticCard
          icon={BookOpen}
          title="Classes Assigned"
          value={stats.assignedClassesCount}
          subtitle="Active cohort classes"
          color="blue"
        />
        <StatisticCard
          icon={CalendarClock}
          title="Weekly Hours"
          value={`${stats.totalWeeklyTeachingHours}h`}
          subtitle="Total teaching load / wk"
          color="indigo"
        />
      </div>

      {/* 3. Modern Filter & Search Controls Bar */}
      <div className="p-4 sm:p-5 bg-white dark:bg-[#111C32] rounded-2xl border border-slate-200/80 dark:border-[#29364D] shadow-xs space-y-3">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3.5 top-3 text-slate-400 dark:text-slate-500 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by teacher name, Khmer name, email, phone, or specialization..."
              className="w-full pl-10 pr-9 py-2 rounded-xl bg-slate-50 dark:bg-[#1E293B] border border-slate-200 dark:border-[#29364D] text-xs sm:text-sm text-slate-900 dark:text-[#F8FAFC] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white dark:focus:bg-[#1E293B] transition-all"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-2.5 p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-full hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                title="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Results Badge */}
          <div className="flex items-center gap-2 shrink-0 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              Showing {filteredTeachers.length} of {teachers.length}
            </span>
            <span>educators</span>
          </div>
        </div>

        {/* Filter Dropdowns Row */}
        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100 dark:border-[#1E293B]">
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 font-semibold mr-1">
            <Filter size={14} className="text-indigo-600 dark:text-indigo-400" />
            <span>Filters:</span>
          </div>

          {/* Status Dropdown */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#1E293B] border border-slate-200 dark:border-[#29364D] text-xs font-semibold text-slate-700 dark:text-[#CBD5E1] focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all cursor-pointer"
          >
            <option value="all">All Statuses</option>
            <option value="Active">Active</option>
            <option value="On Leave">On Leave</option>
            <option value="Inactive">Inactive</option>
          </select>

          {/* Specialization Filter */}
          <select
            value={specializationFilter}
            onChange={(e) => setSpecializationFilter(e.target.value)}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#1E293B] border border-slate-200 dark:border-[#29364D] text-xs font-semibold text-slate-700 dark:text-[#CBD5E1] focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all cursor-pointer max-w-[220px] truncate"
          >
            <option value="all">All Specializations</option>
            {uniqueSpecializations.map((spec) => (
              <option key={spec} value={spec}>{spec}</option>
            ))}
          </select>

          {/* Level / Grade Filter */}
          <select
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#1E293B] border border-slate-200 dark:border-[#29364D] text-xs font-semibold text-slate-700 dark:text-[#CBD5E1] focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all cursor-pointer"
          >
            <option value="all">All Teaching Levels</option>
            <option value="primary">Primary (Grades 1–6)</option>
            <option value="secondary">Secondary (Grades 7–12)</option>
            <option value="ielts">ESL / IELTS / Adult</option>
          </select>

          {/* Clear Filters Button */}
          {hasActiveFilters && (
            <button
              onClick={clearFilters}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ml-auto"
            >
              <RotateCcw size={13} />
              <span>Clear Filters</span>
            </button>
          )}
        </div>
      </div>

      {/* 4. Teacher Profile Cards Grid */}
      {filteredTeachers.length === 0 ? (
        <EmptyState
          icon={Users}
          title={hasActiveFilters ? "No educators match your filters" : "No teachers registered"}
          description={
            hasActiveFilters 
              ? "Try adjusting your search query, status, or specialization filters to find what you're looking for." 
              : "Start by onboarding your first educator to assign classes and configure timetables."
          }
          actionLabel={hasActiveFilters ? "Clear All Filters" : "Add Teacher / Staff"}
          onAction={hasActiveFilters ? clearFilters : handleOpenAddModal}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredTeachers.map((tch) => {
            const weeklyHours = calculateTeacherWeeklyHours(tch.id, classes);
            const teacherClasses = classes.filter(
              (c) => (c.teacherId === tch.id || c.teacher === tch.name || c.teacher === tch.id) && c.status === 'Active'
            );
            const assignedCohortCount = teacherClasses.length > 0 ? teacherClasses.length : (tch.assignedClasses || tch.assigned_classes || 0);
            const khmerName = tch.khmer_name || tch.khmerName;
            const isMenuOpen = openDropdownId === tch.id;

            return (
              <div
                key={tch.id}
                className="group relative p-5 rounded-2xl bg-white dark:bg-[#111C32] border border-slate-200/80 dark:border-[#29364D] shadow-xs hover:shadow-md transition-all duration-200 flex flex-col justify-between"
              >
                <div>
                  {/* Card Header: Avatar with Status Indicator Ring, Status Badge & 3-Dot Menu */}
                  <div className="flex items-start justify-between gap-3 mb-3.5">
                    <div className="relative">
                      <img
                        src={tch.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(tch.name)}&background=4f46e5&color=fff`}
                        alt={tch.name}
                        className={`w-13 h-13 rounded-2xl object-cover ${getAvatarStatusRing(tch.status)}`}
                      />
                      <span
                        className={`absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full border-2 border-white dark:border-[#111C32] ${
                          tch.status === 'Active' ? 'bg-emerald-500' : tch.status === 'On Leave' ? 'bg-amber-500' : 'bg-slate-400'
                        }`}
                      />
                    </div>

                    <div className="flex items-center gap-1.5">
                      {renderStatusBadge(tch.status)}

                      {/* 3-Dot Action Menu */}
                      <div className="relative" ref={isMenuOpen ? dropdownRef : null}>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenDropdownId(isMenuOpen ? null : tch.id);
                          }}
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          aria-label="Actions menu"
                        >
                          <MoreVertical size={16} />
                        </button>

                        <AnimatePresence>
                          {isMenuOpen && (
                            <motion.div
                              initial={{ opacity: 0, scale: 0.95, y: -4 }}
                              animate={{ opacity: 1, scale: 1, y: 0 }}
                              exit={{ opacity: 0, scale: 0.95, y: -4 }}
                              transition={{ duration: 0.12 }}
                              className="absolute right-0 top-9 w-48 rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-[#29364D] shadow-xl py-1.5 z-30 text-xs"
                            >
                              <button
                                type="button"
                                onClick={() => handleOpenViewDetails(tch)}
                                className="w-full px-3 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2.5 transition-colors cursor-pointer"
                              >
                                <Eye size={14} className="text-indigo-600 dark:text-indigo-400" />
                                <span>View Profile</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleOpenEditModal(tch)}
                                className="w-full px-3 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2.5 transition-colors cursor-pointer"
                              >
                                <Edit2 size={14} className="text-slate-500 dark:text-slate-400" />
                                <span>Edit Teacher</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleOpenDetailModal(tch.id)}
                                className="w-full px-3 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2.5 transition-colors cursor-pointer"
                              >
                                <CalendarClock size={14} className="text-indigo-600 dark:text-indigo-400" />
                                <span>Schedule & Hours</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleToggleStatus(tch)}
                                className="w-full px-3 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2.5 transition-colors cursor-pointer"
                              >
                                <Power size={14} className={tch.status === 'Active' ? "text-amber-500" : "text-emerald-500"} />
                                <span>{tch.status === 'Active' ? 'Deactivate Teacher' : 'Activate Teacher'}</span>
                              </button>

                              <div className="my-1 border-t border-slate-100 dark:border-[#29364D]" />

                              <button
                                type="button"
                                onClick={() => {
                                  setOpenDropdownId(null);
                                  setTeacherToDelete(tch);
                                }}
                                className="w-full px-3 py-2 text-left text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2.5 transition-colors cursor-pointer"
                              >
                                <Trash2 size={14} />
                                <span>Delete Teacher</span>
                              </button>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    </div>
                  </div>

                  {/* Teacher Names & Position */}
                  <div className="space-y-0.5">
                    <h3 
                      onClick={() => handleOpenViewDetails(tch)}
                      className="font-bold text-base text-slate-900 dark:text-[#F8FAFC] group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors cursor-pointer truncate"
                      title={tch.name}
                    >
                      {tch.name}
                    </h3>
                    {khmerName && (
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400 font-khmer">
                        {khmerName}
                      </p>
                    )}
                    <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 pt-0.5">
                      {tch.role || 'English Faculty Educator'}
                    </p>
                  </div>

                  {/* Specialization & Location Tags */}
                  <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                    {tch.specialization && (
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#1E293B] text-slate-600 dark:text-[#CBD5E1] border border-slate-200/60 dark:border-[#29364D] truncate max-w-full">
                        {tch.specialization}
                      </span>
                    )}
                    {tch.office && (
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#1E293B] text-slate-500 dark:text-slate-400 border border-slate-200/60 dark:border-[#29364D] truncate">
                        {tch.office}
                      </span>
                    )}
                  </div>

                  {/* Contact Information */}
                  <div className="mt-3.5 space-y-1.5 py-3 border-y border-slate-100 dark:border-[#1E293B] text-xs">
                    <div className="flex items-center gap-2 text-slate-600 dark:text-[#CBD5E1]">
                      <Mail size={13} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                      <a 
                        href={`mailto:${tch.email}`}
                        className="truncate hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                        title={tch.email}
                      >
                        {tch.email}
                      </a>
                    </div>
                    {tch.phone && (
                      <div className="flex items-center gap-2 text-slate-600 dark:text-[#CBD5E1]">
                        <Phone size={13} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                        <a 
                          href={`tel:${tch.phone}`}
                          className="font-mono hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                        >
                          {tch.phone}
                        </a>
                      </div>
                    )}
                  </div>

                  {/* Teaching Workload Metrics */}
                  <div className="grid grid-cols-2 gap-2 mt-3 p-2.5 rounded-xl bg-slate-50 dark:bg-[#1E293B]/70 border border-slate-100 dark:border-[#29364D]">
                    <div className="flex items-center gap-2">
                      <div className="p-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 shrink-0">
                        <BookOpen size={13} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[10px] text-slate-400 dark:text-slate-500 font-medium">Classes</p>
                        <p className="text-xs font-bold text-slate-800 dark:text-[#F8FAFC]">
                          {assignedCohortCount} Active
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 shrink-0">
                        <Clock size={13} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[10px] text-slate-400 dark:text-slate-500 font-medium">Teaching Load</p>
                        <p className="text-xs font-bold text-slate-800 dark:text-[#F8FAFC]">
                          {weeklyHours} hrs/wk
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card Footer: Quick Schedule Button */}
                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-[#1E293B]">
                  <button
                    type="button"
                    onClick={() => handleOpenDetailModal(tch.id)}
                    className="w-full min-h-[38px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-[#29364D] bg-slate-50 dark:bg-[#1E293B] hover:bg-indigo-50 dark:hover:bg-indigo-950/50 hover:border-indigo-200 dark:hover:border-indigo-800 text-slate-700 hover:text-indigo-600 dark:text-[#CBD5E1] dark:hover:text-indigo-400 font-semibold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <CalendarClock size={14} className="text-indigo-600 dark:text-indigo-400" />
                    <span>{t('schedules.schedule_and_availability', 'Schedule & Hours')}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 5. Add Teacher Modal */}
      <Modal
        isOpen={isAddTeacherOpen}
        onClose={() => setIsAddTeacherOpen(false)}
        title={t('teachers.add_button', 'Add Teacher / Staff')}
        description="Register a new Cambodian national or international educator in the faculty roster."
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleAddTeacherSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1] mb-1">
                Full Name (English) *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Teacher Vanna Rath"
                value={teacherFormData.name}
                onChange={(e) => setTeacherFormData({ ...teacherFormData, name: e.target.value })}
                className={`w-full min-h-[42px] px-3 py-2 rounded-xl border ${
                  formErrors.name ? 'border-rose-400 bg-rose-50/20' : 'border-slate-300 dark:border-[#29364D]'
                } bg-white dark:bg-[#1E293B] text-slate-900 dark:text-[#F8FAFC] text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500`}
              />
              {formErrors.name && (
                <p className="text-[11px] text-rose-500 mt-1">{formErrors.name}</p>
              )}
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1] mb-1">
                Khmer Name (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. រ័ត្ន វណ្ណា"
                value={teacherFormData.khmerName}
                onChange={(e) => setTeacherFormData({ ...teacherFormData, khmerName: e.target.value })}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-slate-900 dark:text-[#F8FAFC] text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 font-khmer"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1] mb-1">
                Role / Position Title *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Primary English Teacher"
                value={teacherFormData.role}
                onChange={(e) => setTeacherFormData({ ...teacherFormData, role: e.target.value })}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-slate-900 dark:text-[#F8FAFC] text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1] mb-1">
                Status
              </label>
              <select
                value={teacherFormData.status}
                onChange={(e) => setTeacherFormData({ ...teacherFormData, status: e.target.value })}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-slate-900 dark:text-[#F8FAFC] text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="Active">Active</option>
                <option value="On Leave">On Leave</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1] mb-1">
                Email Address *
              </label>
              <input
                type="email"
                required
                placeholder="teacher@edumanage.kh"
                value={teacherFormData.email}
                onChange={(e) => setTeacherFormData({ ...teacherFormData, email: e.target.value })}
                className={`w-full min-h-[42px] px-3 py-2 rounded-xl border ${
                  formErrors.email ? 'border-rose-400 bg-rose-50/20' : 'border-slate-300 dark:border-[#29364D]'
                } bg-white dark:bg-[#1E293B] text-slate-900 dark:text-[#F8FAFC] text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500`}
              />
              {formErrors.email && (
                <p className="text-[11px] text-rose-500 mt-1">{formErrors.email}</p>
              )}
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1] mb-1">
                Phone Number
              </label>
              <input
                type="text"
                placeholder="+855 12 000 000"
                value={teacherFormData.phone}
                onChange={(e) => setTeacherFormData({ ...teacherFormData, phone: e.target.value })}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-slate-900 dark:text-[#F8FAFC] text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1] mb-1">
                Specialization / Subject Focus
              </label>
              <input
                type="text"
                placeholder="e.g. English Grammar & Phonetics"
                value={teacherFormData.specialization}
                onChange={(e) => setTeacherFormData({ ...teacherFormData, specialization: e.target.value })}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-slate-900 dark:text-[#F8FAFC] text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1] mb-1">
                Target Grades / Teaching Levels
              </label>
              <input
                type="text"
                placeholder="e.g. Grade 3, Grade 4"
                value={teacherFormData.grades}
                onChange={(e) => setTeacherFormData({ ...teacherFormData, grades: e.target.value })}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-slate-900 dark:text-[#F8FAFC] text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1] mb-1">
                Office / Campus Location
              </label>
              <input
                type="text"
                placeholder="e.g. Main Faculty Office, Room 204"
                value={teacherFormData.office}
                onChange={(e) => setTeacherFormData({ ...teacherFormData, office: e.target.value })}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-slate-900 dark:text-[#F8FAFC] text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1] mb-1">
                Avatar Image URL (Optional)
              </label>
              <input
                type="url"
                placeholder="https://... (Leave blank for auto-generated avatar)"
                value={teacherFormData.avatar}
                onChange={(e) => setTeacherFormData({ ...teacherFormData, avatar: e.target.value })}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-slate-900 dark:text-[#F8FAFC] text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="pt-4 flex flex-col-reverse sm:flex-row justify-end gap-2.5 border-t border-slate-100 dark:border-[#1E293B]">
            <button
              type="button"
              onClick={() => setIsAddTeacherOpen(false)}
              className="min-h-[42px] px-4 py-2 rounded-xl text-slate-600 dark:text-[#94A3B8] font-semibold hover:bg-slate-100 dark:hover:bg-[#1E293B] transition-colors cursor-pointer"
            >
              {t('common.cancel', 'Cancel')}
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="min-h-[42px] px-6 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-semibold shadow-xs transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              {isSubmitting ? (
                <span>Saving...</span>
              ) : (
                <>
                  <Check size={16} />
                  <span>{t('common.save', 'Save Teacher')}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </Modal>

      {/* 6. Edit Teacher Modal */}
      <Modal
        isOpen={isEditTeacherOpen}
        onClose={() => setIsEditTeacherOpen(false)}
        title="Edit Teacher Profile"
        description="Update contact information, roles, and faculty assignments."
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleEditTeacherSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1] mb-1">
                Full Name (English) *
              </label>
              <input
                type="text"
                required
                value={teacherFormData.name}
                onChange={(e) => setTeacherFormData({ ...teacherFormData, name: e.target.value })}
                className={`w-full min-h-[42px] px-3 py-2 rounded-xl border ${
                  formErrors.name ? 'border-rose-400 bg-rose-50/20' : 'border-slate-300 dark:border-[#29364D]'
                } bg-white dark:bg-[#1E293B] text-slate-900 dark:text-[#F8FAFC] text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500`}
              />
              {formErrors.name && (
                <p className="text-[11px] text-rose-500 mt-1">{formErrors.name}</p>
              )}
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1] mb-1">
                Khmer Name (Optional)
              </label>
              <input
                type="text"
                value={teacherFormData.khmerName}
                onChange={(e) => setTeacherFormData({ ...teacherFormData, khmerName: e.target.value })}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-slate-900 dark:text-[#F8FAFC] text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 font-khmer"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1] mb-1">
                Role / Position Title *
              </label>
              <input
                type="text"
                required
                value={teacherFormData.role}
                onChange={(e) => setTeacherFormData({ ...teacherFormData, role: e.target.value })}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-slate-900 dark:text-[#F8FAFC] text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1] mb-1">
                Status
              </label>
              <select
                value={teacherFormData.status}
                onChange={(e) => setTeacherFormData({ ...teacherFormData, status: e.target.value })}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-slate-900 dark:text-[#F8FAFC] text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="Active">Active</option>
                <option value="On Leave">On Leave</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1] mb-1">
                Email Address *
              </label>
              <input
                type="email"
                required
                value={teacherFormData.email}
                onChange={(e) => setTeacherFormData({ ...teacherFormData, email: e.target.value })}
                className={`w-full min-h-[42px] px-3 py-2 rounded-xl border ${
                  formErrors.email ? 'border-rose-400 bg-rose-50/20' : 'border-slate-300 dark:border-[#29364D]'
                } bg-white dark:bg-[#1E293B] text-slate-900 dark:text-[#F8FAFC] text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500`}
              />
              {formErrors.email && (
                <p className="text-[11px] text-rose-500 mt-1">{formErrors.email}</p>
              )}
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1] mb-1">
                Phone Number
              </label>
              <input
                type="text"
                value={teacherFormData.phone}
                onChange={(e) => setTeacherFormData({ ...teacherFormData, phone: e.target.value })}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-slate-900 dark:text-[#F8FAFC] text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1] mb-1">
                Specialization / Subject Focus
              </label>
              <input
                type="text"
                value={teacherFormData.specialization}
                onChange={(e) => setTeacherFormData({ ...teacherFormData, specialization: e.target.value })}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-slate-900 dark:text-[#F8FAFC] text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1] mb-1">
                Target Grades / Teaching Levels
              </label>
              <input
                type="text"
                value={teacherFormData.grades}
                onChange={(e) => setTeacherFormData({ ...teacherFormData, grades: e.target.value })}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-slate-900 dark:text-[#F8FAFC] text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1] mb-1">
                Office / Campus Location
              </label>
              <input
                type="text"
                value={teacherFormData.office}
                onChange={(e) => setTeacherFormData({ ...teacherFormData, office: e.target.value })}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-slate-900 dark:text-[#F8FAFC] text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1] mb-1">
                Avatar Image URL
              </label>
              <input
                type="url"
                value={teacherFormData.avatar}
                onChange={(e) => setTeacherFormData({ ...teacherFormData, avatar: e.target.value })}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-slate-900 dark:text-[#F8FAFC] text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="pt-4 flex flex-col-reverse sm:flex-row justify-end gap-2.5 border-t border-slate-100 dark:border-[#1E293B]">
            <button
              type="button"
              onClick={() => setIsEditTeacherOpen(false)}
              className="min-h-[42px] px-4 py-2 rounded-xl text-slate-600 dark:text-[#94A3B8] font-semibold hover:bg-slate-100 dark:hover:bg-[#1E293B] transition-colors cursor-pointer"
            >
              {t('common.cancel', 'Cancel')}
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="min-h-[42px] px-6 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-semibold shadow-xs transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              {isSubmitting ? (
                <span>Saving...</span>
              ) : (
                <>
                  <Check size={16} />
                  <span>Save Changes</span>
                </>
              )}
            </button>
          </div>
        </form>
      </Modal>

      {/* 7. View Teacher Details Modal */}
      <Modal
        isOpen={isViewDetailsOpen}
        onClose={() => setIsViewDetailsOpen(false)}
        title="Teacher Faculty Profile"
        description="Comprehensive educator profile, contact details, and teaching workload."
        maxWidth="max-w-2xl"
      >
        {activeTeacher && (() => {
          const weeklyHours = calculateTeacherWeeklyHours(activeTeacher.id, classes);
          const assignedCohortList = classes.filter(
            (c) => (c.teacherId === activeTeacher.id || c.teacher === activeTeacher.name || c.teacher === activeTeacher.id) && c.status === 'Active'
          );
          const khmerName = activeTeacher.khmer_name || activeTeacher.khmerName;

          return (
            <div className="space-y-5 text-xs">
              {/* Profile Header Banner */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#1E293B]/70 border border-slate-200/80 dark:border-[#29364D] flex flex-col sm:flex-row items-center sm:items-start gap-4">
                <div className="relative shrink-0">
                  <img
                    src={activeTeacher.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(activeTeacher.name)}&background=4f46e5&color=fff`}
                    alt={activeTeacher.name}
                    className={`w-18 h-18 rounded-2xl object-cover ${getAvatarStatusRing(activeTeacher.status)}`}
                  />
                  <span
                    className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full border-2 border-white dark:border-[#1E293B] ${
                      activeTeacher.status === 'Active' ? 'bg-emerald-500' : activeTeacher.status === 'On Leave' ? 'bg-amber-500' : 'bg-slate-400'
                    }`}
                  />
                </div>
                <div className="flex-1 text-center sm:text-left min-w-0">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="text-lg font-bold text-slate-900 dark:text-white truncate">
                        {activeTeacher.name}
                      </h3>
                      {khmerName && (
                        <p className="text-sm font-medium text-slate-500 dark:text-slate-400 font-khmer">
                          {khmerName}
                        </p>
                      )}
                    </div>
                    <div>
                      {renderStatusBadge(activeTeacher.status)}
                    </div>
                  </div>
                  <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 mt-1">
                    {activeTeacher.role || 'English Faculty Educator'}
                  </p>
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mt-2">
                    {activeTeacher.specialization && (
                      <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-md bg-white dark:bg-[#111C32] text-slate-700 dark:text-[#CBD5E1] border border-slate-200 dark:border-[#29364D]">
                        {activeTeacher.specialization}
                      </span>
                    )}
                    {activeTeacher.office && (
                      <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-md bg-white dark:bg-[#111C32] text-slate-700 dark:text-[#CBD5E1] border border-slate-200 dark:border-[#29364D]">
                        {activeTeacher.office}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Contact Information Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#29364D] bg-white dark:bg-[#111C32] space-y-1">
                  <p className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                    Email Address
                  </p>
                  <div className="flex items-center gap-2 text-slate-800 dark:text-[#CBD5E1] font-medium">
                    <Mail size={14} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <a href={`mailto:${activeTeacher.email}`} className="truncate hover:text-indigo-600 dark:hover:text-indigo-400">
                      {activeTeacher.email}
                    </a>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#29364D] bg-white dark:bg-[#111C32] space-y-1">
                  <p className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                    Phone Contact
                  </p>
                  <div className="flex items-center gap-2 text-slate-800 dark:text-[#CBD5E1] font-medium">
                    <Phone size={14} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <a href={`tel:${activeTeacher.phone}`} className="font-mono hover:text-indigo-600 dark:hover:text-indigo-400">
                      {activeTeacher.phone || 'N/A'}
                    </a>
                  </div>
                </div>
              </div>

              {/* Workload Summary Box */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/50 flex items-center gap-3">
                  <div className="p-2 rounded-xl bg-white dark:bg-[#111C32] text-indigo-600 dark:text-indigo-400 shadow-xs">
                    <BookOpen size={18} />
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Active Cohort Classes</p>
                    <p className="text-base font-bold text-slate-900 dark:text-white">
                      {assignedCohortList.length} Classes
                    </p>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-100 dark:border-emerald-900/50 flex items-center gap-3">
                  <div className="p-2 rounded-xl bg-white dark:bg-[#111C32] text-emerald-600 dark:text-emerald-400 shadow-xs">
                    <Clock size={18} />
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Weekly Teaching Hours</p>
                    <p className="text-base font-bold text-slate-900 dark:text-white">
                      {weeklyHours} hrs / week
                    </p>
                  </div>
                </div>
              </div>

              {/* Assigned Classes List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-slate-800 dark:text-white text-xs uppercase tracking-wider flex items-center gap-1.5">
                    <Layers size={13} className="text-indigo-600 dark:text-indigo-400" />
                    <span>Assigned Classes ({assignedCohortList.length})</span>
                  </h4>
                </div>

                {assignedCohortList.length === 0 ? (
                  <p className="text-xs text-slate-400 dark:text-slate-500 italic p-3 rounded-xl border border-dashed border-slate-200 dark:border-[#29364D] text-center">
                    No active class cohorts currently assigned to this educator.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {assignedCohortList.map((cls) => (
                      <div
                        key={cls.id}
                        className="p-3 rounded-xl border border-slate-200 dark:border-[#29364D] bg-white dark:bg-[#111C32] flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 dark:text-white truncate">
                            {cls.name}
                          </p>
                          <p className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5">
                            {cls.days || 'Flexible Days'} • {cls.time || 'Schedule TBA'} • {cls.room || cls.studentLocation || 'Main Centre'}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-semibold text-[11px]">
                            {cls.gradeLevel || cls.grade || 'General'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Modal Actions */}
              <div className="pt-4 flex flex-col sm:flex-row justify-between items-center gap-2.5 border-t border-slate-100 dark:border-[#1E293B]">
                <button
                  type="button"
                  onClick={() => {
                    setIsViewDetailsOpen(false);
                    handleOpenDetailModal(activeTeacher.id);
                  }}
                  className="w-full sm:w-auto min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 dark:border-[#29364D] bg-slate-50 dark:bg-[#1E293B] hover:bg-slate-100 text-indigo-600 dark:text-indigo-400 font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <CalendarClock size={15} />
                  <span>View Timetable & Hours</span>
                </button>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => {
                      setIsViewDetailsOpen(false);
                      handleOpenEditModal(activeTeacher);
                    }}
                    className="flex-1 sm:flex-none min-h-[40px] px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <Edit2 size={14} />
                    <span>Edit Profile</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsViewDetailsOpen(false)}
                    className="flex-1 sm:flex-none min-h-[40px] px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs shadow-xs transition-colors cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* 8. Delete Confirmation Dialog */}
      <ConfirmDialog
        isOpen={Boolean(teacherToDelete)}
        onClose={() => setTeacherToDelete(null)}
        onConfirm={handleDeleteConfirm}
        title="Delete Teacher Record?"
        description={`Are you sure you want to delete ${teacherToDelete?.name}? This action cannot be undone and will unassign the teacher from active classes and timetables.`}
        confirmLabel="Delete Teacher"
        confirmVariant="danger"
      />

      {/* 9. Preserved Schedule & Availability Modals */}
      <TeacherScheduleDetailModal
        isOpen={isDetailModalOpen}
        onClose={() => setIsDetailModalOpen(false)}
        teacherId={selectedTeacherId}
        onOpenAvailabilityModal={handleOpenAvailabilityModal}
        onOpenScheduleModal={handleOpenScheduleModal}
      />

      <TeacherAvailabilityModal
        isOpen={isAvailabilityOpen}
        onClose={() => setIsAvailabilityOpen(false)}
        teacherId={availabilityTeacherId}
      />

      <TeachingScheduleModal
        isOpen={isScheduleModalOpen}
        onClose={() => setIsScheduleModalOpen(false)}
        initialTeacherId={scheduleTeacherId}
      />
    </motion.div>
  );
};
